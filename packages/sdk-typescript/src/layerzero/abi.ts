// SPDX-License-Identifier: Apache-2.0
// Copyright 2017-2026 Pecu Novus Network / MegaHoot Technologies

/**
 * Minimal Solidity ABI coder — just enough for LayerZero V2 OApp / OFT /
 * EndpointV2 calls without pulling in ethers or viem.
 *
 * Types are written as canonical Solidity type strings, e.g.
 *   "uint32", "bytes32", "address", "bytes", "string", "bool",
 *   "(uint32,bytes32,uint256)", "(int256,string)[]"
 *
 * Value conventions:
 *   uintN / intN  → bigint | number | decimal or 0x string   (decoded as bigint)
 *   address       → 0x-prefixed 20-byte hex                  (decoded lowercase)
 *   bool          → boolean
 *   bytesN        → 0x hex of exactly N bytes                (decoded as 0x hex)
 *   bytes         → 0x hex                                   (decoded as 0x hex)
 *   string        → string
 *   tuple         → array of component values, in order
 *   T[]           → array
 */

import { bytesToHex, hexToBytes, keccak256Text } from "./keccak.js";

export type AbiValue = bigint | number | string | boolean | AbiValue[];

type ParsedType =
  | { kind: "uint" | "int"; bits: number }
  | { kind: "address" | "bool" | "bytes" | "string" }
  | { kind: "fixedBytes"; size: number }
  | { kind: "tuple"; components: ParsedType[] }
  | { kind: "array"; inner: ParsedType };

// ─── Type parsing ──────────────────────────────────────────────────────────

/** Splits "a,(b,c),d[]" at top-level commas. */
export function splitTypes(list: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of list) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

export function parseType(t: string): ParsedType {
  t = t.trim();
  if (t.endsWith("[]"))
    return { kind: "array", inner: parseType(t.slice(0, -2)) };
  if (t.startsWith("(") && t.endsWith(")")) {
    return {
      kind: "tuple",
      components: splitTypes(t.slice(1, -1)).map(parseType),
    };
  }
  if (t === "address" || t === "bool" || t === "bytes" || t === "string")
    return { kind: t };
  let m = /^(u?int)(\d*)$/.exec(t);
  if (m) {
    const bits = m[2] ? Number(m[2]) : 256;
    if (bits % 8 !== 0 || bits < 8 || bits > 256)
      throw new Error(`Bad int type: ${t}`);
    return { kind: m[1] === "uint" ? "uint" : "int", bits };
  }
  m = /^bytes(\d+)$/.exec(t);
  if (m) {
    const size = Number(m[1]);
    if (size < 1 || size > 32) throw new Error(`Bad bytesN type: ${t}`);
    return { kind: "fixedBytes", size };
  }
  throw new Error(`Unsupported ABI type: ${t}`);
}

function isDynamic(t: ParsedType): boolean {
  if (t.kind === "bytes" || t.kind === "string" || t.kind === "array")
    return true;
  if (t.kind === "tuple") return t.components.some(isDynamic);
  return false;
}

function headSize(t: ParsedType): number {
  if (t.kind === "tuple" && !isDynamic(t)) {
    return t.components.reduce((n, c) => n + headSize(c), 0);
  }
  return 32;
}

// ─── Encoding ──────────────────────────────────────────────────────────────

const WORD = 32;

function toBigInt(v: AbiValue): bigint {
  if (typeof v === "bigint") return v;
  if (typeof v === "number") {
    if (!Number.isSafeInteger(v)) throw new Error(`Unsafe integer: ${v}`);
    return BigInt(v);
  }
  if (typeof v === "string") return BigInt(v);
  throw new Error(`Expected integer, got ${typeof v}`);
}

function word(n: bigint): Uint8Array {
  const out = new Uint8Array(WORD);
  let x = n;
  for (let i = WORD - 1; i >= 0; i--) {
    out[i] = Number(x & 0xffn);
    x >>= 8n;
  }
  return out;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const len = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(len);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

function padRight(b: Uint8Array): Uint8Array {
  const len = Math.ceil(b.length / WORD) * WORD;
  const out = new Uint8Array(len);
  out.set(b);
  return out;
}

function encodeValue(t: ParsedType, v: AbiValue): Uint8Array {
  switch (t.kind) {
    case "uint": {
      const n = toBigInt(v);
      if (n < 0n || n >= 1n << BigInt(t.bits))
        throw new Error(`uint${t.bits} out of range: ${n}`);
      return word(n);
    }
    case "int": {
      const n = toBigInt(v);
      const lim = 1n << BigInt(t.bits - 1);
      if (n < -lim || n >= lim)
        throw new Error(`int${t.bits} out of range: ${n}`);
      return word(n < 0n ? (1n << 256n) + n : n);
    }
    case "bool":
      if (typeof v !== "boolean")
        throw new Error(`Expected bool, got ${typeof v}`);
      return word(v ? 1n : 0n);
    case "address": {
      if (typeof v !== "string" || !/^0x[0-9a-fA-F]{40}$/.test(v)) {
        throw new Error(`Invalid address: ${String(v)}`);
      }
      return word(BigInt(v));
    }
    case "fixedBytes": {
      if (typeof v !== "string")
        throw new Error(`Expected hex for bytes${t.size}`);
      const b = hexToBytes(v);
      if (b.length !== t.size)
        throw new Error(
          `bytes${t.size} must be ${t.size} bytes, got ${b.length}`,
        );
      return padRight(b);
    }
    case "bytes":
    case "string": {
      if (typeof v !== "string")
        throw new Error(`Expected string for ${t.kind}`);
      const b =
        t.kind === "bytes" ? hexToBytes(v) : new TextEncoder().encode(v);
      return concat([word(BigInt(b.length)), padRight(b)]);
    }
    case "tuple": {
      if (!Array.isArray(v) || v.length !== t.components.length) {
        throw new Error(`Tuple expects ${t.components.length} values`);
      }
      return encodeSequence(t.components, v);
    }
    case "array": {
      if (!Array.isArray(v)) throw new Error("Expected array");
      return concat([
        word(BigInt(v.length)),
        encodeSequence(
          v.map(() => t.inner),
          v,
        ),
      ]);
    }
  }
}

function encodeSequence(types: ParsedType[], values: AbiValue[]): Uint8Array {
  const heads: Uint8Array[] = [];
  const tails: Uint8Array[] = [];
  let headLen = types.reduce((n, t) => n + headSize(t), 0);
  types.forEach((t, i) => {
    const enc = encodeValue(t, values[i]!);
    if (isDynamic(t)) {
      heads.push(word(BigInt(headLen)));
      tails.push(enc);
      headLen += enc.length;
    } else heads.push(enc);
  });
  return concat([...heads, ...tails]);
}

/** ABI-encodes `values` as the given list of types. Returns 0x hex. */
export function encodeAbi(types: string[], values: AbiValue[]): string {
  if (types.length !== values.length) {
    throw new Error(
      `encodeAbi: ${types.length} types but ${values.length} values`,
    );
  }
  return bytesToHex(encodeSequence(types.map(parseType), values));
}

// ─── Decoding ──────────────────────────────────────────────────────────────

function readWord(data: Uint8Array, off: number): bigint {
  if (off + WORD > data.length) throw new Error("ABI decode: data too short");
  let n = 0n;
  for (let i = 0; i < WORD; i++) n = (n << 8n) | BigInt(data[off + i]!);
  return n;
}

function decodeValue(t: ParsedType, data: Uint8Array, off: number): AbiValue {
  switch (t.kind) {
    case "uint":
      return readWord(data, off) & ((1n << BigInt(t.bits)) - 1n);
    case "int": {
      const raw = readWord(data, off) & ((1n << BigInt(t.bits)) - 1n);
      return raw >= 1n << BigInt(t.bits - 1)
        ? raw - (1n << BigInt(t.bits))
        : raw;
    }
    case "bool":
      return readWord(data, off) !== 0n;
    case "address":
      return (
        "0x" + readWord(data, off).toString(16).padStart(64, "0").slice(24)
      );
    case "fixedBytes":
      return bytesToHex(data.slice(off, off + t.size));
    case "bytes":
    case "string": {
      const len = Number(readWord(data, off));
      const b = data.slice(off + WORD, off + WORD + len);
      if (b.length !== len) throw new Error("ABI decode: bytes out of range");
      return t.kind === "bytes" ? bytesToHex(b) : new TextDecoder().decode(b);
    }
    case "tuple":
      return decodeSequence(t.components, data, off);
    case "array": {
      const len = Number(readWord(data, off));
      return decodeSequence(
        new Array<ParsedType>(len).fill(t.inner),
        data,
        off + WORD,
      );
    }
  }
}

function decodeSequence(
  types: ParsedType[],
  data: Uint8Array,
  base: number,
): AbiValue[] {
  const out: AbiValue[] = [];
  let off = base;
  for (const t of types) {
    if (isDynamic(t))
      out.push(decodeValue(t, data, base + Number(readWord(data, off))));
    else out.push(decodeValue(t, data, off));
    off += headSize(t);
  }
  return out;
}

/** Decodes ABI-encoded `data` (0x hex) as the given list of types. */
export function decodeAbi(types: string[], data: string): AbiValue[] {
  return decodeSequence(types.map(parseType), hexToBytes(data), 0);
}

// ─── Functions & events ────────────────────────────────────────────────────

/** Parses "name(type,type)" into its parts. */
function parseSignature(sig: string): { name: string; inputs: string[] } {
  const i = sig.indexOf("(");
  if (i < 0 || !sig.endsWith(")")) throw new Error(`Bad signature: ${sig}`);
  return { name: sig.slice(0, i), inputs: splitTypes(sig.slice(i + 1, -1)) };
}

/** 4-byte function selector for a canonical signature, e.g. "peers(uint32)". */
export function functionSelector(signature: string): string {
  return keccak256Text(signature).slice(0, 10);
}

/** 32-byte event topic for a canonical signature. */
export function eventTopic(signature: string): string {
  return keccak256Text(signature);
}

/** Builds calldata for `signature` with the given argument values. */
export function encodeFunctionData(
  signature: string,
  args: AbiValue[] = [],
): string {
  const { inputs } = parseSignature(signature);
  return functionSelector(signature) + encodeAbi(inputs, args).slice(2);
}
