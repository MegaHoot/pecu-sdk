// SPDX-License-Identifier: Apache-2.0
// Copyright 2017-2026 Pecu Novus Network / MegaHoot Technologies

import type {
  Balance,
  Block,
  ChainStats,
  ColdStorageResult,
  DakRegistration,
  DeployedToken,
  EscrowContract,
  EscrowResult,
  GakSession,
  HalvingSchedule,
  MinedBlock,
  NetworkInfo,
  TokenInfo,
  TokenSummary,
  Tokenomics,
  Transaction,
  TransactionReceipt,
  TransferCard,
  TransferCardRedemption,
  TransferCardUseCase,
  ValidatorRegistration,
  Validator,
  VestingEntry,
  Wallet,
  WalletInfo,
  RpcResponse,
  EvmCallRequest,
  EvmLogFilter,
  EvmTransactionReceipt,
} from "./types.js";
import type { EvmLog } from "./layerzero/types.js";
import type { LayerZeroConfig } from "./layerzero/types.js";
import { LayerZeroClient } from "./layerzero/client.js";

// ─── Configuration ─────────────────────────────────────────────────────────

export interface PecuClientConfig {
  /** RPC endpoint URL. Default: http://localhost:8545 */
  rpcUrl?: string;
  /** Request timeout in milliseconds. Default: 10000 */
  timeout?: number;
  /** Number of retries on network error. Default: 2 */
  retries?: number;
}

// ─── Error ─────────────────────────────────────────────────────────────────

export class PecuRpcError extends Error {
  constructor(
    public readonly code: number,
    message: string,
    public readonly method: string
  ) {
    super(`[${method}] RPC error ${code}: ${message}`);
    this.name = "PecuRpcError";
  }
}

// ─── PecuClient ────────────────────────────────────────────────────────────

/**
 * Pecu Novus JSON-RPC client.
 *
 * Covers all 45+ RPC methods across:
 *   eth_*          EVM / MetaMask-compatible
 *   erc20_*        ERC-20 token interface
 *   pecu_*         Native Pecu operations
 *   pnp16_*        PNP16 token deployment & management
 *   escrow_*       MVault escrow contracts
 *   transfercard_* Transfer Card creation & redemption
 *   css_*          Cold Storage System
 *   gak_*          General Access Key (wallet↔app sessions)
 *   dak_*          Development Access Key (KYC developer registration)
 *
 * @example
 * ```ts
 * const client = new PecuClient({ rpcUrl: "http://localhost:8545" });
 * const wallet = await client.createWallet();
 * const balance = await client.getBalance(wallet.evmAddress);
 * ```
 */
export class PecuClient {
  private readonly rpcUrl: string;
  private readonly timeout: number;
  private readonly retries: number;
  private requestId = 1;

  constructor(config: PecuClientConfig = {}) {
    this.rpcUrl = config.rpcUrl ?? "http://localhost:8545";
    this.timeout = config.timeout ?? 10_000;
    this.retries = config.retries ?? 2;
  }

  // ── Raw RPC call ───────────────────────────────────────────────────────

  async call<T>(method: string, params: unknown[] = []): Promise<T> {
    const id = this.requestId++;
    const body = JSON.stringify({ jsonrpc: "2.0", method, params, id });

    let lastError: Error | undefined;

    for (let attempt = 0; attempt <= this.retries; attempt++) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), this.timeout);

        const res = await fetch(this.rpcUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
          signal: controller.signal,
        });

        clearTimeout(timer);

        const data = (await res.json()) as RpcResponse<T>;

        if (data.error) {
          throw new PecuRpcError(data.error.code, data.error.message, method);
        }

        return data.result as T;
      } catch (err) {
        lastError = err as Error;
        if (err instanceof PecuRpcError) throw err; // don't retry RPC errors
        if (attempt < this.retries) {
          await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
        }
      }
    }

    throw lastError;
  }

  // ═══════════════════════════════════════════════════════════════════════
  // EVM / Ethereum-compatible methods
  // ═══════════════════════════════════════════════════════════════════════

  /** Returns the chain ID as a hex string (e.g. "0x19FAFB7" = 27272727) */
  ethChainId(): Promise<string> {
    return this.call("eth_chainId");
  }

  /** Returns the network version string */
  netVersion(): Promise<string> {
    return this.call("net_version");
  }

  /** Returns the latest block number as a hex string */
  ethBlockNumber(): Promise<string> {
    return this.call("eth_blockNumber");
  }

  /** Returns the latest block number as a decimal integer */
  async blockNumber(): Promise<number> {
    const hex = await this.ethBlockNumber();
    return parseInt(hex, 16);
  }

  /** Returns the raw PECU balance for an address as a hex string */
  ethGetBalance(address: string, tag = "latest"): Promise<string> {
    return this.call("eth_getBalance", [address, tag]);
  }

  /** Returns the transaction count (nonce) for an address */
  async getTransactionCount(address: string, tag = "latest"): Promise<number> {
    const hex = await this.call<string>("eth_getTransactionCount", [
      address,
      tag,
    ]);
    return parseInt(hex, 16);
  }

  /** Returns a block by number. Pass "latest" for the most recent block. */
  getBlockByNumber(
    blockNumber: string | number | "latest",
    full = false
  ): Promise<Block | null> {
    const tag =
      typeof blockNumber === "number"
        ? `0x${blockNumber.toString(16)}`
        : blockNumber;
    return this.call("eth_getBlockByNumber", [tag, full]);
  }

  /** Returns a block by hash */
  getBlockByHash(hash: string, full = false): Promise<Block | null> {
    return this.call("eth_getBlockByHash", [hash, full]);
  }

  /** Returns a transaction by hash */
  getTransactionByHash(hash: string): Promise<Transaction | null> {
    return this.call("eth_getTransactionByHash", [hash]);
  }

  /** Returns the current gas price */
  gasPrice(): Promise<string> {
    return this.call("eth_gasPrice");
  }

  /** Estimates gas for a transaction */
  estimateGas(tx: Record<string, string>): Promise<string> {
    return this.call("eth_estimateGas", [tx]);
  }

  /** Returns whether the node is syncing */
  syncing(): Promise<boolean> {
    return this.call("eth_syncing");
  }

  /** Returns the client version string */
  clientVersion(): Promise<string> {
    return this.call("web3_clientVersion");
  }

  /** Executes a read-only contract call (eth_call). Returns the raw 0x result. */
  ethCall(tx: EvmCallRequest, tag = "latest"): Promise<string> {
    return this.call("eth_call", [tx, tag]);
  }

  /** Broadcasts a signed EVM transaction. Returns the transaction hash. */
  sendRawTransaction(signedTx: string): Promise<string> {
    return this.call("eth_sendRawTransaction", [signedTx]);
  }

  /** Returns the EVM receipt (status + logs) for a transaction, or null if pending. */
  getEvmTransactionReceipt(hash: string): Promise<EvmTransactionReceipt | null> {
    return this.call("eth_getTransactionReceipt", [hash]);
  }

  /** Returns logs matching a filter (eth_getLogs). */
  getLogs(filter: EvmLogFilter): Promise<EvmLog[]> {
    return this.call("eth_getLogs", [filter]);
  }

  // ═══════════════════════════════════════════════════════════════════════
  // LayerZero V2 (omnichain)
  // ═══════════════════════════════════════════════════════════════════════

  /**
   * Returns a LayerZero V2 helper bound to this client, for OFT/OApp
   * contracts deployed on Pecu. See `LayerZeroClient`.
   */
  layerZero(config: LayerZeroConfig = {}): LayerZeroClient {
    return new LayerZeroClient(this, config);
  }

  // ═══════════════════════════════════════════════════════════════════════
  // ERC-20 token methods
  // ═══════════════════════════════════════════════════════════════════════

  /** Returns the token balance of an address */
  async erc20BalanceOf(contract: string, address: string): Promise<bigint> {
    const raw = await this.call<string>("erc20_balanceOf", [contract, address]);
    return BigInt(raw);
  }

  /** Transfers tokens from one address to another */
  erc20Transfer(
    contract: string,
    from: string,
    to: string,
    amount: bigint
  ): Promise<boolean> {
    return this.call("erc20_transfer", [contract, from, to, amount.toString()]);
  }

  /** Approves a spender for a given token amount */
  erc20Approve(
    contract: string,
    owner: string,
    spender: string,
    amount: bigint
  ): Promise<boolean> {
    return this.call("erc20_approve", [
      contract,
      owner,
      spender,
      amount.toString(),
    ]);
  }

  /** Returns the allowance for a spender */
  async erc20Allowance(
    contract: string,
    owner: string,
    spender: string
  ): Promise<bigint> {
    const raw = await this.call<string>("erc20_allowance", [
      contract,
      owner,
      spender,
    ]);
    return BigInt(raw);
  }

  /** Transfers tokens on behalf of an owner (requires prior approval) */
  erc20TransferFrom(
    contract: string,
    spender: string,
    from: string,
    to: string,
    amount: bigint
  ): Promise<boolean> {
    return this.call("erc20_transferFrom", [
      contract,
      spender,
      from,
      to,
      amount.toString(),
    ]);
  }

  /** Returns the total supply of a token */
  async erc20TotalSupply(contract: string): Promise<bigint> {
    const raw = await this.call<string>("erc20_totalSupply", [contract]);
    return BigInt(raw);
  }

  // ═══════════════════════════════════════════════════════════════════════
  // Pecu Novus native methods
  // ═══════════════════════════════════════════════════════════════════════

  /** Returns full network info including consensus, TPS, protocols */
  getNetworkInfo(): Promise<NetworkInfo> {
    return this.call("pecu_getNetworkInfo");
  }

  /** Returns chain statistics */
  getChainStats(): Promise<ChainStats> {
    return this.call("pecu_getChainStats");
  }

  /**
   * Sends a PECU transaction.
   * @param from  Sender EVM address
   * @param to    Receiver EVM address
   * @param amount Amount in raw units (multiply PECU by 10^15)
   * @param note  Optional on-chain note (permanent)
   */
  sendTransaction(
    from: string,
    to: string,
    amount: bigint,
    note?: string
  ): Promise<TransactionReceipt> {
    return this.call("pecu_sendTransaction", [
      from,
      to,
      amount.toString(),
      note ?? null,
    ]);
  }

  /**
   * Returns the PECU balance for an address.
   * Includes raw units and display-formatted PECU string.
   */
  getBalance(address: string): Promise<Balance> {
    return this.call("pecu_getBalance", [address]);
  }

  /** Creates a new Pecu wallet and returns keypair info */
  createWallet(): Promise<Wallet> {
    return this.call("pecu_createWallet");
  }

  /** Returns wallet info for an existing address */
  getWallet(address: string): Promise<WalletInfo> {
    return this.call("pecu_getWallet", [address]);
  }

  /** Returns all registered validators with weights and status */
  getValidators(): Promise<Validator[]> {
    return this.call("pecu_getValidators");
  }

  /**
   * Registers a validator node.
   * One validator per wallet address — enforced by the network.
   */
  registerValidator(
    address: string,
    stake: bigint
  ): Promise<ValidatorRegistration> {
    return this.call("pecu_registerValidator", [address, stake.toString()]);
  }

  /** Returns the official PECU halving schedule */
  getHalvingSchedule(): Promise<HalvingSchedule> {
    return this.call("pecu_getHalvingSchedule");
  }

  /** Returns the official PECU vesting/lockup schedule */
  getVestingSchedule(): Promise<VestingEntry[]> {
    return this.call("pecu_getVestingSchedule");
  }

  /** Mines a new block from pending mempool transactions */
  mineBlock(): Promise<MinedBlock> {
    return this.call("pecu_mineBlock");
  }

  /** Returns full tokenomics summary */
  getTokenomics(): Promise<Tokenomics> {
    return this.call("pecu_getTokenomics");
  }

  // ═══════════════════════════════════════════════════════════════════════
  // PNP16 token methods
  // ═══════════════════════════════════════════════════════════════════════

  /**
   * Deploys a new PNP16 / ERC-20 compatible token.
   * Requires a valid DAK (Development Access Key).
   */
  deployToken(
    name: string,
    symbol: string,
    decimals: number,
    initialSupply: bigint,
    creator: string,
    dak: string
  ): Promise<DeployedToken> {
    return this.call("pnp16_deployToken", [
      name,
      symbol,
      decimals,
      initialSupply.toString(),
      creator,
      dak,
    ]);
  }

  /** Returns all deployed tokens on the network */
  listTokens(): Promise<TokenSummary[]> {
    return this.call("pnp16_listTokens");
  }

  /** Returns details for a specific token contract */
  getToken(contractAddress: string): Promise<TokenInfo> {
    return this.call("pnp16_getToken", [contractAddress]);
  }

  /** Mints new tokens to a recipient address */
  mintTokens(
    contract: string,
    to: string,
    amount: bigint
  ): Promise<{ success: boolean; newSupply: string }> {
    return this.call("pnp16_mint", [contract, to, amount.toString()]);
  }

  /** Burns tokens from an address */
  burnTokens(
    contract: string,
    from: string,
    amount: bigint
  ): Promise<{ success: boolean; newSupply: string }> {
    return this.call("pnp16_burn", [contract, from, amount.toString()]);
  }

  /** Transfers PNP16 tokens */
  transferTokens(
    contract: string,
    from: string,
    to: string,
    amount: bigint
  ): Promise<boolean> {
    return this.call("pnp16_transfer", [
      contract,
      from,
      to,
      amount.toString(),
    ]);
  }

  // ═══════════════════════════════════════════════════════════════════════
  // Escrow / MVault methods
  // ═══════════════════════════════════════════════════════════════════════

  /**
   * Creates a new MVault escrow contract.
   * Funds are locked until releaseDate or manually released by sender.
   */
  createEscrow(
    sender: string,
    receiver: string,
    amount: bigint,
    releaseDate: number,
    note?: string,
    agreement?: string
  ): Promise<EscrowContract> {
    return this.call("escrow_create", [
      sender,
      receiver,
      amount.toString(),
      releaseDate,
      note ?? null,
      agreement ?? null,
    ]);
  }

  /**
   * Releases an escrow.
   * @param escrowId The escrow ID
   * @param early    true = sender early-releases, false = auto-check release date
   */
  releaseEscrow(escrowId: string, early = false): Promise<EscrowResult> {
    return this.call("escrow_release", [escrowId, early]);
  }

  /** Cancels an escrow (sender only, before release) */
  cancelEscrow(escrowId: string): Promise<EscrowResult> {
    return this.call("escrow_cancel", [escrowId]);
  }

  /** Returns escrow details by ID */
  getEscrow(escrowId: string): Promise<EscrowContract> {
    return this.call("escrow_get", [escrowId]);
  }

  /** Lists all pending escrows for a given address (sender or receiver) */
  listEscrows(address: string): Promise<EscrowContract[]> {
    return this.call("escrow_listByAddress", [address]);
  }

  // ═══════════════════════════════════════════════════════════════════════
  // Transfer Card methods
  // ═══════════════════════════════════════════════════════════════════════

  /**
   * Creates a Transfer Card — a redeemable digital asset voucher.
   * Cards can be digital or physical and expire optionally.
   */
  createTransferCard(
    issuer: string,
    amount: bigint,
    tokenContract: string | null,
    expiresAt: number | null,
    useCase: TransferCardUseCase
  ): Promise<TransferCard> {
    return this.call("transfercard_create", [
      issuer,
      amount.toString(),
      tokenContract,
      expiresAt,
      useCase,
    ]);
  }

  /** Redeems a Transfer Card using its unique redemption key */
  redeemTransferCard(
    redemptionKey: string,
    redeemer: string
  ): Promise<TransferCardRedemption> {
    return this.call("transfercard_redeem", [redemptionKey, redeemer]);
  }

  // ═══════════════════════════════════════════════════════════════════════
  // Cold Storage System (CSS)
  // ═══════════════════════════════════════════════════════════════════════

  /**
   * Moves PECU to cold storage (offline).
   * Returns a unique storage key needed to redeem later.
   */
  moveToColdStorage(
    address: string,
    amount: bigint
  ): Promise<ColdStorageResult> {
    return this.call("css_moveToColdStorage", [address, amount.toString()]);
  }

  /** Redeems assets from cold storage back to the wallet */
  redeemColdStorage(
    address: string,
    storageKey: string
  ): Promise<{ redeemed: boolean }> {
    return this.call("css_redeemColdStorage", [address, storageKey]);
  }

  // ═══════════════════════════════════════════════════════════════════════
  // General Access Key (GAK)
  // ═══════════════════════════════════════════════════════════════════════

  /**
   * Connects a wallet to an application via a General Access Key.
   * @param ttlSeconds Optional session lifetime in seconds
   */
  gakConnect(
    address: string,
    appId: string,
    ttlSeconds?: number
  ): Promise<GakSession> {
    return this.call("gak_connect", [address, appId, ttlSeconds ?? null]);
  }

  /** Disconnects a wallet from an application */
  gakDisconnect(address: string, appId: string): Promise<{ disconnected: boolean }> {
    return this.call("gak_disconnect", [address, appId]);
  }

  // ═══════════════════════════════════════════════════════════════════════
  // Development Access Key (DAK)
  // ═══════════════════════════════════════════════════════════════════════

  /**
   * Registers a new Development Access Key.
   * KYC verification required to activate — call dakVerifyKyc after.
   */
  dakRegister(
    developerName: string,
    email: string
  ): Promise<DakRegistration> {
    return this.call("dak_register", [developerName, email]);
  }

  /** Marks a DAK as KYC-verified and activates it */
  dakVerifyKyc(dakId: string): Promise<DakRegistration> {
    return this.call("dak_verifyKyc", [dakId]);
  }

  // ═══════════════════════════════════════════════════════════════════════
  // Convenience helpers
  // ═══════════════════════════════════════════════════════════════════════

  /**
   * Converts a PECU display amount (e.g. 100.5) to raw units (bigint).
   * PECU has 15 decimal places.
   */
  static toRaw(pecu: number | string): bigint {
    const DECIMALS = 15n;
    const UNIT = 10n ** DECIMALS;
    const [whole, frac = ""] = String(pecu).split(".");
    const fracPadded = frac.padEnd(15, "0").slice(0, 15);
    return BigInt(whole ?? "0") * UNIT + BigInt(fracPadded);
  }

  /**
   * Converts raw units (bigint) back to a PECU display string.
   */
  static fromRaw(raw: bigint): string {
    const UNIT = 10n ** 15n;
    const whole = raw / UNIT;
    const frac = (raw % UNIT).toString().padStart(15, "0").replace(/0+$/, "");
    return frac ? `${whole}.${frac}` : `${whole}`;
  }
}
