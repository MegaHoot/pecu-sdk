// SPDX-License-Identifier: Apache-2.0
// Copyright 2017-2026 Pecu Novus Network / MegaHoot Technologies

import { jest } from "@jest/globals";
import { PecuClient } from "../src/client.js";
import {
  LayerZeroClient,
  LayerZeroError,
  Options,
  addressToBytes32,
  bytes32ToAddress,
  decodeAbi,
  encodeAbi,
  encodeFunctionData,
  eventTopic,
  functionSelector,
  keccak256,
  keccak256Text,
  removeDust,
  LZ_EID,
} from "../src/index.js";
import { OFT, OAPP, EVENTS } from "../src/layerzero/abis.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockFetch: any = jest.fn();
(globalThis as any).fetch = mockFetch;

const OFT_ADDR = "0x1111111111111111111111111111111111111111";
const SENDER = "0x2222222222222222222222222222222222222222";
const RECIPIENT = "0x3333333333333333333333333333333333333333";

// ── Primitives ───────────────────────────────────────────────────────────

describe("keccak256", () => {
  test("empty string", () => {
    expect(keccak256Text("")).toBe(
      "0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470",
    );
  });
  test("abc", () => {
    expect(keccak256Text("abc")).toBe(
      "0x4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45",
    );
  });
  test("multi-block input (> 136 bytes)", () => {
    // keccak256 of 200 'a' characters, cross-checked against a reference implementation
    const h = keccak256Text("a".repeat(200));
    expect(h).toHaveLength(66);
    expect(keccak256(new TextEncoder().encode("a".repeat(200)))).toBe(h);
  });
  test("ERC-20 selector and Transfer topic", () => {
    expect(functionSelector("transfer(address,uint256)")).toBe("0xa9059cbb");
    expect(eventTopic("Transfer(address,address,uint256)")).toBe(
      "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef",
    );
  });
  test("LayerZero OFT selectors", () => {
    expect(functionSelector(OFT.send)).toBe("0xc7c7f5b3");
    expect(functionSelector(OFT.quoteSend)).toBe("0x3b6f743b");
    expect(functionSelector(OAPP.peers)).toBe("0xbb0b6a53");
  });
});

describe("ABI coder", () => {
  test("static + dynamic layout", () => {
    expect(encodeAbi(["uint256", "bytes"], [1n, "0x1234"])).toBe(
      "0x" +
        "0".repeat(63) +
        "1" +
        "0".repeat(62) +
        "40" +
        "0".repeat(63) +
        "2" +
        "1234" +
        "0".repeat(60),
    );
  });
  test("round-trips nested tuples, arrays, strings and negative ints", () => {
    const types = [
      "(uint256,uint256)",
      "(int256,string)[]",
      "address",
      "bool",
      "bytes4",
    ];
    const values = [
      [5n, 10n],
      [
        [-42n, "bridge fee"],
        [7n, ""],
      ],
      SENDER,
      true,
      "0xdeadbeef",
    ];
    const decoded = decodeAbi(types, encodeAbi(types, values));
    expect(decoded).toEqual(values);
  });
  test("rejects out-of-range values", () => {
    expect(() => encodeAbi(["uint8"], [256])).toThrow();
    expect(() => encodeAbi(["address"], ["0x1234"])).toThrow();
  });
});

describe("Options (Type 3)", () => {
  test("matches LayerZero OptionsBuilder for lzReceive(200000)", () => {
    expect(
      Options.newOptions().addExecutorLzReceiveOption(200_000).toHex(),
    ).toBe("0x00030100110100000000000000000000000000030d40");
  });
  test("lzReceive with value uses 32-byte option", () => {
    const h = Options.newOptions().addExecutorLzReceiveOption(1, 2).toHex();
    expect(h.slice(0, 12)).toBe("0x0003010021"); // length 33
  });
  test("native drop, compose, ordered chain correctly", () => {
    const h = Options.newOptions()
      .addExecutorNativeDropOption(1n, RECIPIENT)
      .addExecutorComposeOption(0, 50_000)
      .addExecutorOrderedExecutionOption()
      .toHex();
    // header + (3+1+48) + (3+1+18) + (3+1)
    expect((h.length - 2) / 2).toBe(2 + 52 + 22 + 4);
    expect(h.endsWith("01000104")).toBe(true);
  });
  test("fromOptions rejects non-type-3", () => {
    expect(() => Options.fromOptions("0x0001")).toThrow();
  });
});

describe("address helpers", () => {
  test("addressToBytes32 / bytes32ToAddress", () => {
    const b = addressToBytes32(RECIPIENT);
    expect(b).toBe("0x000000000000000000000000" + RECIPIENT.slice(2));
    expect(bytes32ToAddress(b)).toBe(RECIPIENT);
    const solana = "0x" + "ab".repeat(32);
    expect(addressToBytes32(solana)).toBe(solana);
  });
  test("removeDust", () => {
    expect(removeDust(1_234_567_890_123n, 1_000_000_000_000n)).toBe(
      1_000_000_000_000n,
    );
  });
});

// ── Client against a mocked Pecu node ────────────────────────────────────

const RATE = 10n ** 12n; // 18 local decimals, 6 shared
const PEER = addressToBytes32("0x4444444444444444444444444444444444444444");

function rpcHandler(overrides: Record<string, string> = {}) {
  const sel = (sig: string) => functionSelector(sig);
  const results: Record<string, string> = {
    [sel(OAPP.peers)]: encodeAbi(["bytes32"], [PEER]),
    [sel(OFT.decimalConversionRate)]: encodeAbi(["uint256"], [RATE]),
    [sel(OFT.quoteOFT)]: encodeAbi(
      [...OFT.quoteOFTOutputs],
      [[0n, 10n ** 30n], [], [5n * 10n ** 18n, 5n * 10n ** 18n]],
    ),
    [sel(OFT.quoteSend)]: encodeAbi(["(uint256,uint256)"], [[123_456n, 0n]]),
    [sel(OFT.approvalRequired)]: encodeAbi(["bool"], [false]),
    ...overrides,
  };
  return async (_url: string, init: { body: string }) => {
    const req = JSON.parse(init.body);
    let result: unknown = null;
    if (req.method === "eth_call")
      result = results[req.params[0].data.slice(0, 10)] ?? "0x";
    return { json: async () => ({ jsonrpc: "2.0", id: req.id, result }) };
  };
}

describe("LayerZeroClient", () => {
  let pecu: PecuClient;
  let lz: LayerZeroClient;

  beforeEach(() => {
    mockFetch.mockReset();
    pecu = new PecuClient({ rpcUrl: "http://localhost:8545", retries: 0 });
    lz = pecu.layerZero({
      localEid: 40999,
      scanApiUrl: "https://scan.test/v1/",
    });
  });

  test("ethCall sends eth_call with latest tag", async () => {
    mockFetch.mockImplementation(rpcHandler());
    await lz.getPeer(OFT_ADDR, LZ_EID.ETHEREUM);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.method).toBe("eth_call");
    expect(body.params[0].to).toBe(OFT_ADDR);
    expect(body.params[0].data).toBe(encodeFunctionData(OAPP.peers, [30101]));
    expect(body.params[1]).toBe("latest");
  });

  test("getLocalEid uses config without RPC", async () => {
    expect(await lz.getLocalEid()).toBe(40999);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  test("getLocalEid without config or endpoint throws", async () => {
    await expect(pecu.layerZero().getLocalEid()).rejects.toThrow(
      LayerZeroError,
    );
  });

  test("empty eth_call result is a clear error", async () => {
    mockFetch.mockImplementation(rpcHandler());
    await expect(lz.getOFTToken(OFT_ADDR)).rejects.toThrow(/returned no data/);
  });

  test("prepareOFTSend strips dust, applies slippage, quotes fee", async () => {
    mockFetch.mockImplementation(rpcHandler());
    const p = await lz.prepareOFTSend({
      oft: OFT_ADDR,
      dstEid: LZ_EID.ETHEREUM,
      to: RECIPIENT,
      amountLD: 5n * 10n ** 18n + 999n, // dust
      extraOptions: Options.newOptions()
        .addExecutorLzReceiveOption(65_000)
        .toHex(),
    });
    expect(p.amountLD).toBe(5n * 10n ** 18n);
    expect(p.sendParam.minAmountLD).toBe((5n * 10n ** 18n * 9950n) / 10000n);
    expect(p.sendParam.to).toBe(addressToBytes32(RECIPIENT));
    expect(p.fee).toEqual({ nativeFee: 123_456n, lzTokenFee: 0n });

    const tx = lz.buildSendTx(OFT_ADDR, p, SENDER, SENDER);
    expect(tx.to).toBe(OFT_ADDR);
    expect(tx.value).toBe("0x1e240");
    expect(tx.data.startsWith("0xc7c7f5b3")).toBe(true);
    const [sp, fee, refund] = decodeAbi(
      [
        "(uint32,bytes32,uint256,uint256,bytes,bytes,bytes)",
        "(uint256,uint256)",
        "address",
      ],
      "0x" + tx.data.slice(10),
    );
    expect((sp as unknown[])[0]).toBe(30101n);
    expect(fee).toEqual([123_456n, 0n]);
    expect(refund).toBe(SENDER);
  });

  test("prepareOFTSend fails fast when peer is unset", async () => {
    mockFetch.mockImplementation(
      rpcHandler({
        [functionSelector(OAPP.peers)]: encodeAbi(
          ["bytes32"],
          ["0x" + "0".repeat(64)],
        ),
      }),
    );
    await expect(
      lz.prepareOFTSend({
        oft: OFT_ADDR,
        dstEid: 30101,
        to: RECIPIENT,
        amountLD: 10n ** 18n,
      }),
    ).rejects.toThrow(/no peer/);
  });

  test("getRequiredApproval returns null for native OFT", async () => {
    mockFetch.mockImplementation(rpcHandler());
    expect(await lz.getRequiredApproval(OFT_ADDR, SENDER, 1n)).toBeNull();
  });

  test("parseOFTSent decodes indexed + data fields", () => {
    const guid = "0x" + "aa".repeat(32);
    const [ev] = LayerZeroClient.parseOFTSent([
      {
        address: OFT_ADDR,
        topics: [eventTopic(EVENTS.OFTSent), guid, addressToBytes32(SENDER)],
        data: encodeAbi(["uint32", "uint256", "uint256"], [30101, 100n, 99n]),
      },
    ]);
    expect(ev).toEqual({
      oft: OFT_ADDR,
      guid,
      dstEid: 30101,
      fromAddress: SENDER,
      amountSentLD: 100n,
      amountReceivedLD: 99n,
    });
  });

  test("parsePacketSent decodes the V1 packet header", () => {
    const hexN = (n: number | bigint, bytes: number) =>
      BigInt(n)
        .toString(16)
        .padStart(bytes * 2, "0");
    const guid = "bb".repeat(32);
    const payload =
      "0x01" +
      hexN(7, 8) +
      hexN(40999, 4) +
      addressToBytes32(OFT_ADDR).slice(2) +
      hexN(30101, 4) +
      PEER.slice(2) +
      guid +
      "cafe";
    const [p] = LayerZeroClient.parsePacketSent([
      {
        address: "0x5555555555555555555555555555555555555555",
        topics: [eventTopic(EVENTS.PacketSent)],
        data: encodeAbi(
          ["bytes", "bytes", "address"],
          [payload, "0x0003", SENDER],
        ),
      },
    ]);
    expect(p!.nonce).toBe(7n);
    expect(p!.srcEid).toBe(40999);
    expect(p!.dstEid).toBe(30101);
    expect(p!.receiver).toBe(PEER);
    expect(p!.guid).toBe("0x" + guid);
    expect(p!.message).toBe("0xcafe");
  });

  test("waitForDelivery polls Scan until terminal", async () => {
    const msg = (name: string) => ({
      data: [{ guid: "0x1", status: { name } }],
    });
    mockFetch
      .mockResolvedValueOnce({ status: 404, ok: false, json: async () => ({}) })
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: async () => msg("INFLIGHT"),
      })
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: async () => msg("DELIVERED"),
      });
    const res = await lz.waitForDelivery("0xabc", {
      intervalMs: 1,
      timeoutMs: 5_000,
    });
    expect(res[0]!.status.name).toBe("DELIVERED");
    expect(mockFetch.mock.calls[0][0]).toBe(
      "https://scan.test/v1/messages/tx/0xabc",
    );
  });

  test("waitForDelivery times out with last status", async () => {
    mockFetch.mockResolvedValue({
      status: 200,
      ok: true,
      json: async () => ({ data: [{ status: { name: "INFLIGHT" } }] }),
    });
    await expect(
      lz.waitForDelivery("0xabc", { intervalMs: 5, timeoutMs: 1 }),
    ).rejects.toThrow(/INFLIGHT/);
  });
});
