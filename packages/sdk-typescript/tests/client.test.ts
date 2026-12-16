// SPDX-License-Identifier: Apache-2.0
// Copyright 2017-2026 Pecu Novus Network / MegaHoot Technologies

import { jest } from "@jest/globals";
import { PecuClient, PecuRpcError } from "../src/client.js";

// Mock fetch globally
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockFetch: any = jest.fn();
(globalThis as any).fetch = mockFetch;

function mockRpc<T>(result: T) {
  mockFetch.mockResolvedValueOnce({
    json: async () => ({ jsonrpc: "2.0", result, id: 1 }),
  });
}

function mockRpcError(code: number, message: string) {
  mockFetch.mockResolvedValueOnce({
    json: async () => ({ jsonrpc: "2.0", error: { code, message }, id: 1 }),
  });
}

describe("PecuClient", () => {
  let client: PecuClient;

  beforeEach(() => {
    client = new PecuClient({ rpcUrl: "http://localhost:8545", retries: 0 });
    mockFetch.mockClear();
  });

  // ── Construction ─────────────────────────────────────────────────────

  test("uses default rpcUrl", () => {
    const c = new PecuClient();
    expect((c as any).rpcUrl).toBe("http://localhost:8545");
  });

  test("accepts custom rpcUrl", () => {
    const c = new PecuClient({ rpcUrl: "http://node.pecunovus.com:8545" });
    expect((c as any).rpcUrl).toBe("http://node.pecunovus.com:8545");
  });

  // ── EVM methods ──────────────────────────────────────────────────────

  test("ethChainId returns hex chain ID", async () => {
    mockRpc("0x19FAFB7");
    expect(await client.ethChainId()).toBe("0x19FAFB7");
  });

  test("blockNumber converts hex to decimal", async () => {
    mockRpc("0xa");
    expect(await client.blockNumber()).toBe(10);
  });

  test("getBlockByNumber sends correct params", async () => {
    mockRpc(null);
    await client.getBlockByNumber("latest");
    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.method).toBe("eth_getBlockByNumber");
    expect(body.params[0]).toBe("latest");
  });

  test("getTransactionCount returns nonce as number", async () => {
    mockRpc("0x5");
    expect(await client.getTransactionCount("0xABC")).toBe(5);
  });

  // ── ERC-20 methods ───────────────────────────────────────────────────

  test("erc20BalanceOf returns bigint", async () => {
    mockRpc("1000000000000000000");
    const bal = await client.erc20BalanceOf("0xContract", "0xAlice");
    expect(bal).toBe(1000000000000000000n);
  });

  test("erc20Transfer sends amount as string", async () => {
    mockRpc(true);
    await client.erc20Transfer("0xC", "0xA", "0xB", 500n);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.params[3]).toBe("500");
  });

  test("erc20Allowance returns bigint", async () => {
    mockRpc("250");
    expect(await client.erc20Allowance("0xC", "0xOwner", "0xSpender")).toBe(
      250n,
    );
  });

  // ── Pecu native methods ──────────────────────────────────────────────

  test("getNetworkInfo returns network object", async () => {
    mockRpc({ network: "Pecu Novus Mainnet", chainId: 27272727 });
    const info = await client.getNetworkInfo();
    expect(info.chainId).toBe(27272727);
  });

  test("createWallet returns wallet with evmAddress", async () => {
    mockRpc({ walletId: "abc", evmAddress: "0x123", pecuAddress: "5Huec" });
    const wallet = await client.createWallet();
    expect(wallet.evmAddress).toBe("0x123");
  });

  test("sendTransaction passes amount as string", async () => {
    mockRpc({ txHash: "0xhash", status: "pending" });
    await client.sendTransaction("0xA", "0xB", 1000n);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.params[2]).toBe("1000");
  });

  test("getBalance returns balance object", async () => {
    mockRpc({
      address: "0xA",
      balance_raw: "1000",
      balance_pecu: "0.001",
      unit: "PECU",
    });
    const bal = await client.getBalance("0xA");
    expect(bal.unit).toBe("PECU");
  });

  // ── PNP16 methods ────────────────────────────────────────────────────

  test("deployToken passes all params", async () => {
    mockRpc({ contractAddress: "0xToken", status: "deployed" });
    await client.deployToken(
      "MyToken",
      "MTK",
      18,
      1000000n,
      "0xCreator",
      "DAK_123",
    );
    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.method).toBe("pnp16_deployToken");
    expect(body.params[0]).toBe("MyToken");
    expect(body.params[3]).toBe("1000000");
  });

  test("mintTokens sends amount as string", async () => {
    mockRpc({ success: true, newSupply: "2000000" });
    await client.mintTokens("0xC", "0xTo", 1000000n);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.params[2]).toBe("1000000");
  });

  // ── Escrow methods ───────────────────────────────────────────────────

  test("createEscrow sends amount as string", async () => {
    mockRpc({ escrowId: "esc-1", status: "locked" });
    await client.createEscrow("0xA", "0xB", 5000n, 9999999999);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.params[2]).toBe("5000");
  });

  test("releaseEscrow sends early flag", async () => {
    mockRpc({ released: true, status: "Released" });
    await client.releaseEscrow("esc-1", true);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.params[1]).toBe(true);
  });

  // ── Transfer Cards ───────────────────────────────────────────────────

  test("createTransferCard sends amount as string", async () => {
    mockRpc({ cardId: "c1", redemptionKey: "key123" });
    await client.createTransferCard(
      "0xIssuer",
      1000n,
      null,
      null,
      "EventGiveaway",
    );
    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.params[1]).toBe("1000");
  });

  test("redeemTransferCard sends key and redeemer", async () => {
    mockRpc({ redeemed: true, amount: "1000" });
    await client.redeemTransferCard("key123", "0xUser");
    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.params[0]).toBe("key123");
    expect(body.params[1]).toBe("0xUser");
  });

  // ── Error handling ───────────────────────────────────────────────────

  test("throws PecuRpcError on RPC error response", async () => {
    mockRpcError(-32602, "Token not found");
    await expect(client.getToken("0xBadContract")).rejects.toThrow(
      PecuRpcError,
    );
  });

  test("PecuRpcError contains code and method", async () => {
    mockRpcError(-32000, "Insufficient balance");
    try {
      await client.sendTransaction("0xBroke", "0xB", 99999999n);
    } catch (e) {
      expect(e).toBeInstanceOf(PecuRpcError);
      expect((e as PecuRpcError).code).toBe(-32000);
      expect((e as PecuRpcError).method).toBe("pecu_sendTransaction");
    }
  });

  // ── toRaw / fromRaw ──────────────────────────────────────────────────

  test("toRaw converts 1 PECU correctly", () => {
    expect(PecuClient.toRaw(1)).toBe(1_000_000_000_000_000n);
  });

  test("toRaw converts fractional PECU", () => {
    expect(PecuClient.toRaw("0.5")).toBe(500_000_000_000_000n);
  });

  test("fromRaw converts raw back to display", () => {
    expect(PecuClient.fromRaw(1_000_000_000_000_000n)).toBe("1");
  });

  test("toRaw and fromRaw are inverse operations", () => {
    const raw = PecuClient.toRaw("123.456");
    expect(PecuClient.fromRaw(raw)).toBe("123.456");
  });
});
