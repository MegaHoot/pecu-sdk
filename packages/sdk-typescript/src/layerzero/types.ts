// SPDX-License-Identifier: Apache-2.0
// Copyright 2017-2026 Pecu Novus Network / MegaHoot Technologies

// ─── Config ────────────────────────────────────────────────────────────────

export interface LayerZeroConfig {
  /**
   * LayerZero Endpoint ID of the Pecu Novus deployment (the value returned by
   * `EndpointV2.eid()`). Optional — if omitted it is read from the endpoint
   * on first use via `getLocalEid()`.
   */
  localEid?: number;
  /** EndpointV2 address on Pecu. Optional — OApps expose it via `endpoint()`. */
  endpointAddress?: string;
  /**
   * LayerZero Scan API base URL used by message tracking.
   * Default: https://scan.layerzero-api.com/v1 (mainnet).
   * Testnet: https://scan-testnet.layerzero-api.com/v1
   */
  scanApiUrl?: string;
  /** Timeout for Scan API requests in ms. Default 10000. */
  scanTimeout?: number;
}

// ─── OFT structs (mirror IOFT.sol) ─────────────────────────────────────────

/** IOFT.SendParam */
export interface SendParam {
  dstEid: number;
  /** Recipient as bytes32 (use `addressToBytes32` for EVM addresses). */
  to: string;
  amountLD: bigint;
  minAmountLD: bigint;
  /** Type 3 options hex. Use "0x" to rely on enforced options only. */
  extraOptions: string;
  composeMsg: string;
  oftCmd: string;
}

/** MessagingFee */
export interface MessagingFee {
  nativeFee: bigint;
  lzTokenFee: bigint;
}

/** MessagingReceipt */
export interface MessagingReceipt {
  guid: string;
  nonce: bigint;
  fee: MessagingFee;
}

/** IOFT.OFTLimit */
export interface OFTLimit {
  minAmountLD: bigint;
  maxAmountLD: bigint;
}

/** IOFT.OFTFeeDetail */
export interface OFTFeeDetail {
  feeAmountLD: bigint;
  description: string;
}

/** IOFT.OFTReceipt */
export interface OFTReceipt {
  amountSentLD: bigint;
  amountReceivedLD: bigint;
}

export interface OFTQuote {
  limit: OFTLimit;
  feeDetails: OFTFeeDetail[];
  receipt: OFTReceipt;
}

// ─── Transactions ──────────────────────────────────────────────────────────

/**
 * Unsigned EVM transaction request. Sign it with any EVM signer (ethers,
 * viem, MetaMask, hardware wallet) and broadcast the result with
 * `PecuClient.sendRawTransaction`.
 */
export interface EvmTxRequest {
  to: string;
  data: string;
  /** Hex wei-equivalent value (native fee for `send`). */
  value: string;
  from?: string;
  chainId?: number;
}

export interface PreparedOFTSend {
  sendParam: SendParam;
  fee: MessagingFee;
  quote: OFTQuote;
  /** Dust-free amount actually being sent (local decimals). */
  amountLD: bigint;
}

export interface PrepareOFTSendOptions {
  oft: string;
  dstEid: number;
  /** Recipient: 20-byte EVM address or 32-byte (non-EVM) hex. */
  to: string;
  amountLD: bigint;
  /**
   * Max acceptable shortfall vs. quoted received amount, in basis points.
   * Default 50 (0.5%). Ignored when `minAmountLD` is given.
   */
  slippageBps?: number;
  minAmountLD?: bigint;
  /** Type 3 options hex or an `Options` hex. Default "0x" (enforced options only). */
  extraOptions?: string;
  composeMsg?: string;
  oftCmd?: string;
  payInLzToken?: boolean;
}

// ─── Events ────────────────────────────────────────────────────────────────

export interface EvmLog {
  address: string;
  topics: string[];
  data: string;
  blockNumber?: string;
  transactionHash?: string;
  logIndex?: string;
}

export interface OFTSentEvent {
  oft: string;
  guid: string;
  dstEid: number;
  fromAddress: string;
  amountSentLD: bigint;
  amountReceivedLD: bigint;
}

export interface OFTReceivedEvent {
  oft: string;
  guid: string;
  srcEid: number;
  toAddress: string;
  amountReceivedLD: bigint;
}

export interface PacketSentEvent {
  endpoint: string;
  encodedPayload: string;
  options: string;
  sendLibrary: string;
  /** Decoded from the packet header */
  nonce: bigint;
  srcEid: number;
  sender: string;
  dstEid: number;
  receiver: string;
  guid: string;
  message: string;
}

// ─── LayerZero Scan ────────────────────────────────────────────────────────

export type LzMessageStatus =
  | "INFLIGHT"
  | "CONFIRMING"
  | "DELIVERED"
  | "FAILED"
  | "BLOCKED"
  | "PAYLOAD_STORED"
  | "APPLICATION_BURNED"
  | "APPLICATION_SKIPPED"
  | "UNRESOLVABLE_COMMAND"
  | "MALFORMED_COMMAND"
  | (string & {});

/** Subset of the Scan API message object that the SDK relies on. */
export interface LzScanMessage {
  pathway: {
    srcEid: number;
    dstEid: number;
    sender: { address: string; chain?: string; id?: string };
    receiver: { address: string; chain?: string; id?: string };
    id?: string;
    nonce?: number;
  };
  source: {
    status: string;
    tx?: { txHash: string; blockNumber?: string | number };
  };
  destination: {
    status: string;
    tx?: { txHash: string; blockNumber?: string | number };
  };
  guid: string;
  status: { name: LzMessageStatus; message?: string };
  created?: string;
  updated?: string;
  [key: string]: unknown;
}
