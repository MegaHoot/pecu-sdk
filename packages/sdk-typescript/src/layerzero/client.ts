// SPDX-License-Identifier: Apache-2.0
// Copyright 2017-2026 Pecu Novus Network / MegaHoot Technologies

import type { PecuClient } from "../client.js";
import type { EvmTransactionReceipt } from "../types.js";
import {
  decodeAbi,
  encodeFunctionData,
  eventTopic,
  type AbiValue,
} from "./abi.js";
import { ENDPOINT, ERC20, EVENTS, OAPP, OFT } from "./abis.js";
import { bytesToHex, hexToBytes } from "./keccak.js";
import type {
  EvmLog,
  EvmTxRequest,
  LayerZeroConfig,
  LzScanMessage,
  MessagingFee,
  OFTQuote,
  OFTReceivedEvent,
  OFTSentEvent,
  PacketSentEvent,
  PrepareOFTSendOptions,
  PreparedOFTSend,
  SendParam,
} from "./types.js";

export const DEFAULT_SCAN_API = "https://scan.layerzero-api.com/v1";

const ZERO_BYTES32 = "0x" + "0".repeat(64);

/** Terminal LayerZero Scan statuses — polling stops when one is reached. */
export const LZ_TERMINAL_STATUSES = new Set([
  "DELIVERED",
  "FAILED",
  "BLOCKED",
  "PAYLOAD_STORED",
  "APPLICATION_BURNED",
  "APPLICATION_SKIPPED",
  "UNRESOLVABLE_COMMAND",
  "MALFORMED_COMMAND",
]);

export class LayerZeroError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LayerZeroError";
  }
}

// ─── Address helpers ───────────────────────────────────────────────────────

/** Left-pads a 20-byte EVM address to bytes32. Passes 32-byte hex through. */
export function addressToBytes32(address: string): string {
  const b = hexToBytes(address);
  if (b.length === 32) return bytesToHex(b);
  if (b.length !== 20)
    throw new LayerZeroError(
      `Expected 20- or 32-byte address, got ${b.length} bytes`,
    );
  return "0x" + "0".repeat(24) + address.slice(2).toLowerCase();
}

/** Takes the low 20 bytes of a bytes32 as an EVM address. */
export function bytes32ToAddress(b32: string): string {
  const b = hexToBytes(b32);
  if (b.length !== 32) throw new LayerZeroError("Expected bytes32");
  return bytesToHex(b.slice(12));
}

/** Removes dust below the OFT's shared-decimals precision. */
export function removeDust(
  amountLD: bigint,
  decimalConversionRate: bigint,
): bigint {
  if (decimalConversionRate <= 0n) return amountLD;
  return (amountLD / decimalConversionRate) * decimalConversionRate;
}

function sendParamTuple(p: SendParam): AbiValue[] {
  return [
    p.dstEid,
    addressToBytes32(p.to),
    p.amountLD,
    p.minAmountLD,
    p.extraOptions,
    p.composeMsg,
    p.oftCmd,
  ];
}

function hex(n: bigint): string {
  return "0x" + n.toString(16);
}

// ─── Client ────────────────────────────────────────────────────────────────

/**
 * LayerZero V2 support for Pecu Novus.
 *
 * Talks to EndpointV2, OApp and OFT / OFTAdapter contracts deployed on Pecu
 * through the node's standard `eth_call` / `eth_sendRawTransaction` RPC, and
 * tracks cross-chain delivery through the LayerZero Scan API.
 *
 * Write paths (`buildSendTx`, `buildApproveTx`) return **unsigned** EVM
 * transactions: sign them with your EVM signer of choice and broadcast with
 * `PecuClient.sendRawTransaction`.
 *
 * @example
 * ```ts
 * const pecu = new PecuClient({ rpcUrl: "https://mainnet.pecunovus.net" });
 * const lz = pecu.layerZero({ localEid: PECU_EID });
 *
 * const prepared = await lz.prepareOFTSend({
 *   oft: OFT_ADDRESS, dstEid: LZ_EID.ETHEREUM, to: recipient, amountLD: 10n ** 18n,
 *   extraOptions: Options.newOptions().addExecutorLzReceiveOption(65_000n).toHex(),
 * });
 * const tx = lz.buildSendTx(OFT_ADDRESS, prepared, sender);
 * const signed = await signer.signTransaction(tx);
 * const hash = await pecu.sendRawTransaction(signed);
 * const msg = await lz.waitForDelivery(hash);
 * ```
 */
export class LayerZeroClient {
  private localEid: number | undefined;
  private readonly endpointAddress: string | undefined;
  private readonly scanApiUrl: string;
  private readonly scanTimeout: number;

  constructor(
    private readonly pecu: PecuClient,
    config: LayerZeroConfig = {},
  ) {
    this.localEid = config.localEid;
    this.endpointAddress = config.endpointAddress;
    this.scanApiUrl = (config.scanApiUrl ?? DEFAULT_SCAN_API).replace(
      /\/+$/,
      "",
    );
    this.scanTimeout = config.scanTimeout ?? 10_000;
  }

  // ── Low-level contract read ────────────────────────────────────────────

  /** eth_call a view function by canonical signature and decode its outputs. */
  async read(
    to: string,
    signature: string,
    args: AbiValue[],
    outputs: string[],
  ): Promise<AbiValue[]> {
    const data = encodeFunctionData(signature, args);
    const result = await this.pecu.ethCall({ to, data });
    if (!result || result === "0x") {
      throw new LayerZeroError(
        `${signature} on ${to} returned no data (contract missing or call reverted)`,
      );
    }
    return decodeAbi(outputs, result);
  }

  private requireEndpoint(addr?: string): string {
    const e = addr ?? this.endpointAddress;
    if (!e)
      throw new LayerZeroError(
        "No EndpointV2 address — pass endpointAddress in config or as an argument",
      );
    return e;
  }

  // ── EndpointV2 ─────────────────────────────────────────────────────────

  /** Pecu's LayerZero EID (config value, else read from EndpointV2.eid()). */
  async getLocalEid(endpoint?: string): Promise<number> {
    if (this.localEid !== undefined) return this.localEid;
    const [eid] = await this.read(
      this.requireEndpoint(endpoint),
      ENDPOINT.eid,
      [],
      ["uint32"],
    );
    this.localEid = Number(eid);
    return this.localEid;
  }

  async isSupportedEid(eid: number, endpoint?: string): Promise<boolean> {
    const [ok] = await this.read(
      this.requireEndpoint(endpoint),
      ENDPOINT.isSupportedEid,
      [eid],
      ["bool"],
    );
    return ok as boolean;
  }

  async getSendLibrary(
    oapp: string,
    dstEid: number,
    endpoint?: string,
  ): Promise<string> {
    const [lib] = await this.read(
      this.requireEndpoint(endpoint),
      ENDPOINT.getSendLibrary,
      [oapp, dstEid],
      ["address"],
    );
    return lib as string;
  }

  async getReceiveLibrary(
    oapp: string,
    srcEid: number,
    endpoint?: string,
  ): Promise<{ lib: string; isDefault: boolean }> {
    const [lib, isDefault] = await this.read(
      this.requireEndpoint(endpoint),
      ENDPOINT.getReceiveLibrary,
      [oapp, srcEid],
      ["address", "bool"],
    );
    return { lib: lib as string, isDefault: isDefault as boolean };
  }

  async outboundNonce(
    sender: string,
    dstEid: number,
    receiver: string,
    endpoint?: string,
  ): Promise<bigint> {
    const [n] = await this.read(
      this.requireEndpoint(endpoint),
      ENDPOINT.outboundNonce,
      [sender, dstEid, addressToBytes32(receiver)],
      ["uint64"],
    );
    return n as bigint;
  }

  async inboundNonce(
    receiver: string,
    srcEid: number,
    sender: string,
    endpoint?: string,
  ): Promise<bigint> {
    const [n] = await this.read(
      this.requireEndpoint(endpoint),
      ENDPOINT.inboundNonce,
      [receiver, srcEid, addressToBytes32(sender)],
      ["uint64"],
    );
    return n as bigint;
  }

  /** Raw EndpointV2.quote for a generic OApp message sent by `sender`. */
  async quoteMessage(
    params: {
      dstEid: number;
      receiver: string;
      message: string;
      options: string;
      payInLzToken?: boolean;
    },
    sender: string,
    endpoint?: string,
  ): Promise<MessagingFee> {
    const [fee] = await this.read(
      this.requireEndpoint(endpoint),
      ENDPOINT.quote,
      [
        [
          params.dstEid,
          addressToBytes32(params.receiver),
          params.message,
          params.options,
          params.payInLzToken ?? false,
        ],
        sender,
      ],
      ["(uint256,uint256)"],
    );
    const [nativeFee, lzTokenFee] = fee as bigint[];
    return { nativeFee: nativeFee!, lzTokenFee: lzTokenFee! };
  }

  // ── OApp ───────────────────────────────────────────────────────────────

  /** Peer (bytes32) configured on `oapp` for `eid`; zero bytes32 if unset. */
  async getPeer(oapp: string, eid: number): Promise<string> {
    const [peer] = await this.read(oapp, OAPP.peers, [eid], ["bytes32"]);
    return peer as string;
  }

  async isPeerSet(oapp: string, eid: number): Promise<boolean> {
    return (await this.getPeer(oapp, eid)) !== ZERO_BYTES32;
  }

  async getOAppEndpoint(oapp: string): Promise<string> {
    const [e] = await this.read(oapp, OAPP.endpoint, [], ["address"]);
    return e as string;
  }

  async getOAppVersion(
    oapp: string,
  ): Promise<{ senderVersion: bigint; receiverVersion: bigint }> {
    const [s, r] = await this.read(
      oapp,
      OAPP.oAppVersion,
      [],
      ["uint64", "uint64"],
    );
    return { senderVersion: s as bigint, receiverVersion: r as bigint };
  }

  async getEnforcedOptions(
    oapp: string,
    eid: number,
    msgType: number,
  ): Promise<string> {
    const [opts] = await this.read(
      oapp,
      OAPP.enforcedOptions,
      [eid, msgType],
      ["bytes"],
    );
    return opts as string;
  }

  async combineOptions(
    oapp: string,
    eid: number,
    msgType: number,
    extraOptions: string,
  ): Promise<string> {
    const [opts] = await this.read(
      oapp,
      OAPP.combineOptions,
      [eid, msgType, extraOptions],
      ["bytes"],
    );
    return opts as string;
  }

  // ── OFT / OFTAdapter ───────────────────────────────────────────────────

  /** Underlying ERC-20 (the OFT itself for a native OFT, the wrapped token for an adapter). */
  async getOFTToken(oft: string): Promise<string> {
    const [t] = await this.read(oft, OFT.token, [], ["address"]);
    return t as string;
  }

  /** True for OFTAdapter-style contracts that need an ERC-20 approval before send. */
  async isApprovalRequired(oft: string): Promise<boolean> {
    const [r] = await this.read(oft, OFT.approvalRequired, [], ["bool"]);
    return r as boolean;
  }

  async getSharedDecimals(oft: string): Promise<number> {
    const [d] = await this.read(oft, OFT.sharedDecimals, [], ["uint8"]);
    return Number(d);
  }

  async getDecimalConversionRate(oft: string): Promise<bigint> {
    const [r] = await this.read(
      oft,
      OFT.decimalConversionRate,
      [],
      ["uint256"],
    );
    return r as bigint;
  }

  async getOFTVersion(
    oft: string,
  ): Promise<{ interfaceId: string; version: bigint }> {
    const [id, v] = await this.read(
      oft,
      OFT.oftVersion,
      [],
      ["bytes4", "uint64"],
    );
    return { interfaceId: id as string, version: v as bigint };
  }

  async quoteOFT(oft: string, sendParam: SendParam): Promise<OFTQuote> {
    const [limit, details, receipt] = await this.read(
      oft,
      OFT.quoteOFT,
      [sendParamTuple(sendParam)],
      [...OFT.quoteOFTOutputs],
    );
    const [minAmountLD, maxAmountLD] = limit as bigint[];
    const [amountSentLD, amountReceivedLD] = receipt as bigint[];
    return {
      limit: { minAmountLD: minAmountLD!, maxAmountLD: maxAmountLD! },
      feeDetails: (details as AbiValue[][]).map(
        ([feeAmountLD, description]) => ({
          feeAmountLD: feeAmountLD as bigint,
          description: description as string,
        }),
      ),
      receipt: {
        amountSentLD: amountSentLD!,
        amountReceivedLD: amountReceivedLD!,
      },
    };
  }

  async quoteSend(
    oft: string,
    sendParam: SendParam,
    payInLzToken = false,
  ): Promise<MessagingFee> {
    const [fee] = await this.read(
      oft,
      OFT.quoteSend,
      [sendParamTuple(sendParam), payInLzToken],
      ["(uint256,uint256)"],
    );
    const [nativeFee, lzTokenFee] = fee as bigint[];
    return { nativeFee: nativeFee!, lzTokenFee: lzTokenFee! };
  }

  /**
   * One-call preparation of an OFT transfer: checks the peer, strips dust,
   * runs quoteOFT for the received amount, applies slippage and quotes the
   * LayerZero fee.
   */
  async prepareOFTSend(opts: PrepareOFTSendOptions): Promise<PreparedOFTSend> {
    if (!(await this.isPeerSet(opts.oft, opts.dstEid))) {
      throw new LayerZeroError(
        `OFT ${opts.oft} has no peer for EID ${opts.dstEid}`,
      );
    }
    const rate = await this.getDecimalConversionRate(opts.oft);
    const amountLD = removeDust(opts.amountLD, rate);
    if (amountLD === 0n)
      throw new LayerZeroError("Amount is zero after removing dust");

    const base: SendParam = {
      dstEid: opts.dstEid,
      to: addressToBytes32(opts.to),
      amountLD,
      minAmountLD: 0n,
      extraOptions: opts.extraOptions ?? "0x",
      composeMsg: opts.composeMsg ?? "0x",
      oftCmd: opts.oftCmd ?? "0x",
    };

    const quote = await this.quoteOFT(opts.oft, base);
    if (
      amountLD < quote.limit.minAmountLD ||
      amountLD > quote.limit.maxAmountLD
    ) {
      throw new LayerZeroError(
        `Amount ${amountLD} outside OFT limits [${quote.limit.minAmountLD}, ${quote.limit.maxAmountLD}]`,
      );
    }

    const bps = BigInt(opts.slippageBps ?? 50);
    if (bps < 0n || bps > 10_000n)
      throw new LayerZeroError("slippageBps must be 0–10000");
    const minAmountLD =
      opts.minAmountLD ??
      removeDust(
        (quote.receipt.amountReceivedLD * (10_000n - bps)) / 10_000n,
        rate,
      );

    const sendParam: SendParam = { ...base, minAmountLD };
    const fee = await this.quoteSend(
      opts.oft,
      sendParam,
      opts.payInLzToken ?? false,
    );
    return { sendParam, fee, quote, amountLD };
  }

  /** Unsigned `OFT.send` transaction. `value` = native fee. */
  buildSendTx(
    oft: string,
    prepared: Pick<PreparedOFTSend, "sendParam" | "fee">,
    refundAddress: string,
    from?: string,
  ): EvmTxRequest {
    const data = encodeFunctionData(OFT.send, [
      sendParamTuple(prepared.sendParam),
      [prepared.fee.nativeFee, prepared.fee.lzTokenFee],
      refundAddress,
    ]);
    const tx: EvmTxRequest = {
      to: oft,
      data,
      value: hex(prepared.fee.nativeFee),
    };
    if (from) tx.from = from;
    return tx;
  }

  /** Unsigned ERC-20 approve(spender, amount) — needed before sending through an OFTAdapter. */
  buildApproveTx(
    token: string,
    spender: string,
    amount: bigint,
    from?: string,
  ): EvmTxRequest {
    const tx: EvmTxRequest = {
      to: token,
      data: encodeFunctionData(ERC20.approve, [spender, amount]),
      value: "0x0",
    };
    if (from) tx.from = from;
    return tx;
  }

  /**
   * Returns an approve tx if `owner` must approve the OFTAdapter for
   * `amountLD`, otherwise null (native OFT or sufficient allowance).
   */
  async getRequiredApproval(
    oft: string,
    owner: string,
    amountLD: bigint,
  ): Promise<EvmTxRequest | null> {
    if (!(await this.isApprovalRequired(oft))) return null;
    const token = await this.getOFTToken(oft);
    const [allowance] = await this.read(
      token,
      ERC20.allowance,
      [owner, oft],
      ["uint256"],
    );
    if ((allowance as bigint) >= amountLD) return null;
    return this.buildApproveTx(token, oft, amountLD, owner);
  }

  /** Estimates gas for an unsigned tx via eth_estimateGas. */
  async estimateGas(tx: EvmTxRequest): Promise<bigint> {
    const req: Record<string, string> = {
      to: tx.to,
      data: tx.data,
      value: tx.value,
    };
    if (tx.from) req.from = tx.from;
    return BigInt(await this.pecu.estimateGas(req));
  }

  // ── Receipt / log parsing ──────────────────────────────────────────────

  static readonly topics = {
    OFTSent: eventTopic(EVENTS.OFTSent),
    OFTReceived: eventTopic(EVENTS.OFTReceived),
    PacketSent: eventTopic(EVENTS.PacketSent),
    PeerSet: eventTopic(EVENTS.PeerSet),
  };

  static parseOFTSent(logs: EvmLog[]): OFTSentEvent[] {
    return logs
      .filter(
        (l) =>
          l.topics[0]?.toLowerCase() === LayerZeroClient.topics.OFTSent &&
          l.topics.length >= 3,
      )
      .map((l) => {
        const [dstEid, sent, received] = decodeAbi(
          ["uint32", "uint256", "uint256"],
          l.data,
        );
        return {
          oft: l.address.toLowerCase(),
          guid: l.topics[1]!.toLowerCase(),
          dstEid: Number(dstEid),
          fromAddress: bytes32ToAddress(l.topics[2]!),
          amountSentLD: sent as bigint,
          amountReceivedLD: received as bigint,
        };
      });
  }

  static parseOFTReceived(logs: EvmLog[]): OFTReceivedEvent[] {
    return logs
      .filter(
        (l) =>
          l.topics[0]?.toLowerCase() === LayerZeroClient.topics.OFTReceived &&
          l.topics.length >= 3,
      )
      .map((l) => {
        const [srcEid, received] = decodeAbi(["uint32", "uint256"], l.data);
        return {
          oft: l.address.toLowerCase(),
          guid: l.topics[1]!.toLowerCase(),
          srcEid: Number(srcEid),
          toAddress: bytes32ToAddress(l.topics[2]!),
          amountReceivedLD: received as bigint,
        };
      });
  }

  /** Parses EndpointV2 PacketSent logs, decoding the V1 packet header. */
  static parsePacketSent(logs: EvmLog[]): PacketSentEvent[] {
    return logs
      .filter(
        (l) => l.topics[0]?.toLowerCase() === LayerZeroClient.topics.PacketSent,
      )
      .map((l) => {
        const [encodedPayload, options, sendLibrary] = decodeAbi(
          ["bytes", "bytes", "address"],
          l.data,
        );
        const p = hexToBytes(encodedPayload as string);
        // PacketV1Codec: version(1) nonce(8) srcEid(4) sender(32) dstEid(4) receiver(32) guid(32) message
        if (p.length < 113)
          throw new LayerZeroError("PacketSent payload too short");
        const num = (from: number, len: number) =>
          p.slice(from, from + len).reduce((n, b) => (n << 8n) | BigInt(b), 0n);
        return {
          endpoint: l.address.toLowerCase(),
          encodedPayload: encodedPayload as string,
          options: options as string,
          sendLibrary: sendLibrary as string,
          nonce: num(1, 8),
          srcEid: Number(num(9, 4)),
          sender: bytesToHex(p.slice(13, 45)),
          dstEid: Number(num(45, 4)),
          receiver: bytesToHex(p.slice(49, 81)),
          guid: bytesToHex(p.slice(81, 113)),
          message: bytesToHex(p.slice(113)),
        };
      });
  }

  /** Fetches the Pecu receipt for `txHash` and extracts OFTSent events. */
  async getOFTSentFromTx(txHash: string): Promise<OFTSentEvent[]> {
    const receipt: EvmTransactionReceipt | null =
      await this.pecu.getEvmTransactionReceipt(txHash);
    if (!receipt) throw new LayerZeroError(`No receipt for ${txHash} yet`);
    return LayerZeroClient.parseOFTSent(receipt.logs);
  }

  /** Historical OFTReceived events for an OFT on Pecu (inbound transfers). */
  async getOFTReceivedLogs(
    oft: string,
    fromBlock: string | number = "earliest",
    toBlock: string | number = "latest",
  ) {
    const fmt = (b: string | number) =>
      typeof b === "number" ? hex(BigInt(b)) : b;
    const logs = await this.pecu.getLogs({
      address: oft,
      topics: [LayerZeroClient.topics.OFTReceived],
      fromBlock: fmt(fromBlock),
      toBlock: fmt(toBlock),
    });
    return LayerZeroClient.parseOFTReceived(logs);
  }

  // ── LayerZero Scan ─────────────────────────────────────────────────────

  private async scanGet(path: string): Promise<LzScanMessage[]> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.scanTimeout);
    try {
      const res = await fetch(`${this.scanApiUrl}${path}`, {
        signal: controller.signal,
      });
      if (res.status === 404) return [];
      if (!res.ok)
        throw new LayerZeroError(`LayerZero Scan ${path} → HTTP ${res.status}`);
      const body = (await res.json()) as { data?: LzScanMessage[] };
      return body.data ?? [];
    } finally {
      clearTimeout(timer);
    }
  }

  getMessagesByTx(txHash: string): Promise<LzScanMessage[]> {
    return this.scanGet(`/messages/tx/${txHash}`);
  }

  getMessageByGuid(guid: string): Promise<LzScanMessage[]> {
    return this.scanGet(`/messages/guid/${guid}`);
  }

  getMessagesByOApp(eid: number, oapp: string): Promise<LzScanMessage[]> {
    return this.scanGet(`/messages/oapp/${eid}/${oapp}`);
  }

  getMessagesByWallet(address: string): Promise<LzScanMessage[]> {
    return this.scanGet(`/messages/wallet/${address}`);
  }

  /**
   * Polls LayerZero Scan until every message from `txHash` reaches a terminal
   * status, or `timeoutMs` elapses. Returns the final message list; throws if
   * the timeout is hit first.
   */
  async waitForDelivery(
    txHash: string,
    {
      intervalMs = 5_000,
      timeoutMs = 600_000,
    }: { intervalMs?: number; timeoutMs?: number } = {},
  ): Promise<LzScanMessage[]> {
    const deadline = Date.now() + timeoutMs;
    let last: LzScanMessage[] = [];
    for (;;) {
      last = await this.getMessagesByTx(txHash);
      if (
        last.length > 0 &&
        last.every((m) => LZ_TERMINAL_STATUSES.has(m.status?.name))
      )
        return last;
      if (Date.now() + intervalMs > deadline) {
        const s = last.map((m) => m.status?.name).join(", ") || "not indexed";
        throw new LayerZeroError(
          `Timed out waiting for ${txHash} (status: ${s})`,
        );
      }
      await new Promise((r) => setTimeout(r, intervalMs));
    }
  }
}
