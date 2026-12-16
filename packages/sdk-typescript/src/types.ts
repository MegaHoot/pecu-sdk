// SPDX-License-Identifier: Apache-2.0
// Copyright 2017-2026 Pecu Novus Network / MegaHoot Technologies

// ─── Core RPC ──────────────────────────────────────────────────────────────

export interface RpcRequest {
  jsonrpc: "2.0";
  method: string;
  params: unknown[];
  id: number;
}

export interface RpcResponse<T = unknown> {
  jsonrpc: "2.0";
  result?: T;
  error?: { code: number; message: string };
  id: number;
}

// ─── Network ───────────────────────────────────────────────────────────────

export interface NetworkInfo {
  network: string;
  version: string;
  chainId: number;
  consensus: string;
  tps: string;
  maxSupply: string;
  carbonNeutral: boolean;
  evmCompatible: boolean;
  protocols: string[];
  launched: string;
  maintainer: string;
}

export interface ChainStats {
  block_height: number;
  total_transactions: number;
  total_burned: string;
  mempool_size: number;
  total_accounts: number;
}

// ─── Wallet ────────────────────────────────────────────────────────────────

export interface Wallet {
  walletId: string;
  evmAddress: string;
  pecuAddress: string;
  publicKey: string;
  createdAt: number;
}

export interface WalletInfo {
  walletId: string;
  evmAddress: string;
  pecuAddress: string;
  balance: string;
  validatorNodeId: string | null;
  coldStorageKeys: number;
}

export interface Balance {
  address: string;
  balance_raw: string;
  balance_pecu: string;
  unit: string;
}

// ─── Transactions ──────────────────────────────────────────────────────────

export interface TransactionReceipt {
  txHash: string;
  status: string;
}

export interface Transaction {
  hash: string;
  from: string;
  to: string;
  value: string;
  gas: string;
  nonce: string;
  input: string;
  blockNumber: string | null;
  timestamp: number;
  type: string;
  note: string | null;
  isEscrow: boolean;
  escrowReleaseDate: number | null;
  senderConfirmed: boolean;
  receiverConfirmed: boolean;
}

// ─── Block ─────────────────────────────────────────────────────────────────

export interface Block {
  number: string;
  hash: string;
  parentHash: string;
  stateRoot: string;
  transactionsRoot: string;
  miner: string;
  timestamp: string;
  transactions: string[];
  gasUsed: string;
  gasLimit: string;
  extraData: string;
  potProof: {
    output: string;
    delay: number;
    sequenceCount: number;
  };
}

// ─── Tokens ────────────────────────────────────────────────────────────────

export interface DeployedToken {
  contractAddress: string;
  name: string;
  symbol: string;
  decimals: number;
  initialSupply: string;
  standard: string;
  status: string;
}

export interface TokenInfo {
  contractAddress: string;
  name: string;
  symbol: string;
  decimals: number;
  totalSupply: string;
  creator: string;
  createdAt: number;
  isPublic: boolean;
  ledgerCount: number;
}

export interface TokenSummary {
  contractAddress: string;
  name: string;
  symbol: string;
  standard: string;
  total_supply: string;
  decimals: number;
}

// ─── Validators ────────────────────────────────────────────────────────────

export interface Validator {
  nodeId: string;
  walletAddress: string;
  stake: string;
  uptimeSeconds: number;
  blocksValidated: number;
  isOnline: boolean;
  isLead: boolean;
  totalRewardsEarned: string;
  selectionWeight: number;
}

export interface ValidatorRegistration {
  nodeId: string;
  walletAddress: string;
  stake: string;
  status: string;
}

// ─── Halving / Vesting ─────────────────────────────────────────────────────

export interface HalvingEntry {
  year: number;
  maxAnnualRewardPecu: number;
}

export interface HalvingSchedule {
  schedule: HalvingEntry[];
  currentMaxAnnual: number;
  note: string;
}

export interface VestingEntry {
  releaseYear: number;
  amountMillionPecu: number;
}

// ─── Escrow ────────────────────────────────────────────────────────────────

export interface EscrowContract {
  escrowId: string;
  escrowKey: string;
  onChainHash: string;
  sender: string;
  receiver: string;
  amount: string;
  releaseDate: number;
  status: string;
}

export interface EscrowResult {
  released: boolean;
  status: string;
}

// ─── Transfer Cards ────────────────────────────────────────────────────────

export type TransferCardUseCase =
  | "EventGiveaway"
  | "GiftingDigitalAssets"
  | "TokenLaunch"
  | "MarketingCampaign"
  | string;

export interface TransferCard {
  cardId: string;
  redemptionKey: string;
  amount: string;
  expiresAt: number | null;
  isValid: boolean;
}

export interface TransferCardRedemption {
  redeemed: boolean;
  amount: string;
}

// ─── Cold Storage ──────────────────────────────────────────────────────────

export interface ColdStorageResult {
  storageKey: string;
  amount: string;
}

// ─── Access Keys ───────────────────────────────────────────────────────────

export interface GakSession {
  keyId: string;
  connected: boolean;
}

export interface DakRegistration {
  dakId: string;
  developerName: string;
  isKycVerified: boolean;
  isActive: boolean;
  note: string;
}

// ─── Tokenomics ────────────────────────────────────────────────────────────

export interface Tokenomics {
  maxSupply: string;
  initialSupply: string;
  circulatingSupply: string;
  totalBurned: string;
  gasFeeRate: string;
  burnMechanism: string;
  validatorRewardRange: string;
  dailyValidatorCap: string;
  annualValidatorCap: string;
  halvingFrequency: string;
  nextHalving: string;
  allocationBreakdown: Record<string, string>;
  vestingSchedule: VestingEntry[];
}

// ─── Mine ──────────────────────────────────────────────────────────────────

export interface MinedBlock {
  blockHash: string;
  height: number;
  txCount: number;
  validator: string;
  status: string;
}

// ─── EVM primitives (eth_call / receipts / logs) ───────────────────────────

export interface EvmCallRequest {
  to: string;
  data: string;
  from?: string;
  value?: string;
  gas?: string;
}

export interface EvmLogFilter {
  address?: string | string[];
  topics?: (string | string[] | null)[];
  fromBlock?: string;
  toBlock?: string;
  blockHash?: string;
}

export interface EvmTransactionReceipt {
  transactionHash: string;
  blockHash?: string;
  blockNumber?: string;
  from?: string;
  to?: string | null;
  /** "0x1" success, "0x0" reverted */
  status?: string;
  gasUsed?: string;
  contractAddress?: string | null;
  logs: {
    address: string;
    topics: string[];
    data: string;
    blockNumber?: string;
    transactionHash?: string;
    logIndex?: string;
  }[];
}
