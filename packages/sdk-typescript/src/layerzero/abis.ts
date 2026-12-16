// SPDX-License-Identifier: Apache-2.0
// Copyright 2017-2026 Pecu Novus Network / MegaHoot Technologies

/**
 * Canonical LayerZero V2 signatures used by the SDK. Selectors and topics are
 * derived from these at runtime, so this file is the single source of truth.
 */

export const SEND_PARAM = "(uint32,bytes32,uint256,uint256,bytes,bytes,bytes)";
export const MESSAGING_FEE = "(uint256,uint256)";
export const MESSAGING_PARAMS = "(uint32,bytes32,bytes,bytes,bool)";

export const OFT = {
  quoteOFT: `quoteOFT(${SEND_PARAM})`,
  quoteOFTOutputs: [
    "(uint256,uint256)",
    "(int256,string)[]",
    "(uint256,uint256)",
  ],
  quoteSend: `quoteSend(${SEND_PARAM},bool)`,
  send: `send(${SEND_PARAM},${MESSAGING_FEE},address)`,
  token: "token()",
  approvalRequired: "approvalRequired()",
  sharedDecimals: "sharedDecimals()",
  decimalConversionRate: "decimalConversionRate()",
  oftVersion: "oftVersion()",
} as const;

export const OAPP = {
  peers: "peers(uint32)",
  endpoint: "endpoint()",
  oAppVersion: "oAppVersion()",
  enforcedOptions: "enforcedOptions(uint32,uint16)",
  combineOptions: "combineOptions(uint32,uint16,bytes)",
  owner: "owner()",
} as const;

export const ENDPOINT = {
  eid: "eid()",
  isSupportedEid: "isSupportedEid(uint32)",
  getSendLibrary: "getSendLibrary(address,uint32)",
  getReceiveLibrary: "getReceiveLibrary(address,uint32)",
  outboundNonce: "outboundNonce(address,uint32,bytes32)",
  inboundNonce: "inboundNonce(address,uint32,bytes32)",
  quote: `quote(${MESSAGING_PARAMS},address)`,
  lzToken: "lzToken()",
  nativeToken: "nativeToken()",
} as const;

export const ERC20 = {
  approve: "approve(address,uint256)",
  allowance: "allowance(address,address)",
  balanceOf: "balanceOf(address)",
  decimals: "decimals()",
} as const;

export const EVENTS = {
  OFTSent: "OFTSent(bytes32,uint32,address,uint256,uint256)",
  OFTReceived: "OFTReceived(bytes32,uint32,address,uint256)",
  PacketSent: "PacketSent(bytes,bytes,address)",
  PeerSet: "PeerSet(uint32,bytes32)",
} as const;

/** OApp message types used by OFT enforced options. */
export const OFT_MSG_TYPE = {
  SEND: 1,
  SEND_AND_CALL: 2,
} as const;

/**
 * Well-known LayerZero V2 mainnet Endpoint IDs for common counterpart chains.
 * The Pecu Novus EID is deployment-specific — pass it via `LayerZeroConfig`
 * or read it with `getLocalEid()`.
 */
export const LZ_EID = {
  ETHEREUM: 30101,
  BSC: 30102,
  AVALANCHE: 30106,
  POLYGON: 30109,
  ARBITRUM: 30110,
  OPTIMISM: 30111,
  SOLANA: 30168,
  BASE: 30184,
} as const;
