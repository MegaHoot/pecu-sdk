// SPDX-License-Identifier: Apache-2.0
// Copyright 2017-2026 Pecu Novus Network / MegaHoot Technologies

/**
 * Minimal, dependency-free Keccak-256 (the Ethereum variant, NOT NIST SHA3-256).
 * Used for function selectors, event topics and GUID checks. Not optimised for
 * bulk hashing — it is only ever run on short ABI signatures and payloads.
 */

const MASK = (1n << 64n) - 1n;

const RC: readonly bigint[] = [
  0x0000000000000001n,
  0x0000000000008082n,
  0x800000000000808an,
  0x8000000080008000n,
  0x000000000000808bn,
  0x0000000080000001n,
  0x8000000080008081n,
  0x8000000000008009n,
  0x000000000000008an,
  0x0000000000000088n,
  0x0000000080008009n,
  0x000000008000000an,
  0x000000008000808bn,
  0x800000000000008bn,
  0x8000000000008089n,
  0x8000000000008003n,
  0x8000000000008002n,
  0x8000000000000080n,
  0x000000000000800an,
  0x800000008000000an,
  0x8000000080008081n,
  0x8000000000008080n,
  0x0000000080000001n,
  0x8000000080008008n,
];

const RHO = [
  1, 3, 6, 10, 15, 21, 28, 36, 45, 55, 2, 14, 27, 41, 56, 8, 25, 43, 62, 18, 39,
  61, 20, 44,
];
const PI = [
  10, 7, 11, 17, 18, 3, 5, 16, 8, 21, 24, 4, 15, 23, 19, 13, 12, 2, 20, 14, 22,
  9, 6, 1,
];

function rotl(x: bigint, n: number): bigint {
  const b = BigInt(n);
  return ((x << b) | (x >> (64n - b))) & MASK;
}

function keccakF(s: bigint[]): void {
  const c = new Array<bigint>(5).fill(0n);
  for (let round = 0; round < 24; round++) {
    // θ
    for (let x = 0; x < 5; x++) {
      c[x] = s[x]! ^ s[x + 5]! ^ s[x + 10]! ^ s[x + 15]! ^ s[x + 20]!;
    }
    for (let x = 0; x < 5; x++) {
      const d = c[(x + 4) % 5]! ^ rotl(c[(x + 1) % 5]!, 1);
      for (let y = 0; y < 25; y += 5) s[y + x] = s[y + x]! ^ d;
    }
    // ρ and π
    let cur = s[1]!;
    for (let i = 0; i < 24; i++) {
      const j = PI[i]!;
      const tmp = s[j]!;
      s[j] = rotl(cur, RHO[i]!);
      cur = tmp;
    }
    // χ
    for (let y = 0; y < 25; y += 5) {
      const row = s.slice(y, y + 5);
      for (let x = 0; x < 5; x++) {
        s[y + x] = row[x]! ^ (~row[(x + 1) % 5]! & MASK & row[(x + 2) % 5]!);
      }
    }
    // ι
    s[0] = s[0]! ^ RC[round]!;
  }
}

/** Keccak-256 over raw bytes. */
export function keccak256Bytes(input: Uint8Array): Uint8Array {
  const rate = 136;
  const padLen = rate - (input.length % rate);
  const msg = new Uint8Array(input.length + padLen);
  msg.set(input);
  msg[input.length] = msg[input.length]! ^ 0x01;
  msg[msg.length - 1] = msg[msg.length - 1]! ^ 0x80;

  const s = new Array<bigint>(25).fill(0n);
  for (let off = 0; off < msg.length; off += rate) {
    for (let i = 0; i < rate / 8; i++) {
      let lane = 0n;
      for (let b = 7; b >= 0; b--)
        lane = (lane << 8n) | BigInt(msg[off + i * 8 + b]!);
      s[i] = s[i]! ^ lane;
    }
    keccakF(s);
  }

  const out = new Uint8Array(32);
  for (let i = 0; i < 4; i++) {
    let lane = s[i]!;
    for (let b = 0; b < 8; b++) {
      out[i * 8 + b] = Number(lane & 0xffn);
      lane >>= 8n;
    }
  }
  return out;
}

/** Keccak-256 of a UTF-8 string or 0x-hex bytes, returned as 0x-hex. */
export function keccak256(input: string | Uint8Array): string {
  let bytes: Uint8Array;
  if (input instanceof Uint8Array) bytes = input;
  else if (/^0x([0-9a-fA-F]{2})*$/.test(input)) bytes = hexToBytes(input);
  else bytes = new TextEncoder().encode(input);
  return bytesToHex(keccak256Bytes(bytes));
}

/** Keccak-256 of a UTF-8 string, always treated as text (never as hex). */
export function keccak256Text(text: string): string {
  return bytesToHex(keccak256Bytes(new TextEncoder().encode(text)));
}

export function hexToBytes(hex: string): Uint8Array {
  const h = hex.startsWith("0x") || hex.startsWith("0X") ? hex.slice(2) : hex;
  if (h.length % 2 !== 0 || /[^0-9a-fA-F]/.test(h)) {
    throw new Error(`Invalid hex string: ${hex}`);
  }
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++)
    out[i] = parseInt(h.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  let s = "0x";
  for (const b of bytes) s += b.toString(16).padStart(2, "0");
  return s;
}
