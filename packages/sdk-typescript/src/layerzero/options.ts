// SPDX-License-Identifier: Apache-2.0
// Copyright 2017-2026 Pecu Novus Network / MegaHoot Technologies

/**
 * LayerZero V2 "Type 3" message options builder.
 *
 * Byte-for-byte compatible with LayerZero's Solidity `OptionsBuilder` and the
 * `Options` class in `@layerzerolabs/lz-v2-utilities`, so options produced here
 * can be passed as `extraOptions` to OFT/OApp `send`/`quote` calls or set as
 * enforced options.
 *
 * @example
 * ```ts
 * const extraOptions = Options.newOptions()
 *   .addExecutorLzReceiveOption(200_000n)
 *   .toHex(); // 0x00030100110100000000000000000000000000030d40
 * ```
 */

import { bytesToHex, hexToBytes } from "./keccak.js";

export const OPTIONS_TYPE_3 = 3;

export const WorkerId = {
  EXECUTOR: 1,
  DVN: 2,
} as const;

export const ExecutorOptionType = {
  LZ_RECEIVE: 1,
  NATIVE_DROP: 2,
  LZ_COMPOSE: 3,
  ORDERED: 4,
} as const;

export const DVNOptionType = {
  PRECRIME: 1,
} as const;

const UINT128_MAX = (1n << 128n) - 1n;

function uintBytes(value: bigint | number, size: number): Uint8Array {
  let n = BigInt(value);
  if (n < 0n || n >= 1n << BigInt(size * 8)) {
    throw new Error(`Value ${n} does not fit in uint${size * 8}`);
  }
  const out = new Uint8Array(size);
  for (let i = size - 1; i >= 0; i--) {
    out[i] = Number(n & 0xffn);
    n >>= 8n;
  }
  return out;
}

function u128(v: bigint | number): Uint8Array {
  if (BigInt(v) > UINT128_MAX) throw new Error("uint128 overflow");
  return uintBytes(v, 16);
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

export class Options {
  private constructor(private readonly buf: Uint8Array) {}

  /** Starts an empty Type 3 options blob (0x0003). */
  static newOptions(): Options {
    return new Options(uintBytes(OPTIONS_TYPE_3, 2));
  }

  /** Wraps an existing Type 3 options hex string so more options can be appended. */
  static fromOptions(hex: string): Options {
    const b = hexToBytes(hex);
    if (b.length < 2 || ((b[0]! << 8) | b[1]!) !== OPTIONS_TYPE_3) {
      throw new Error("Only Type 3 options are supported");
    }
    return new Options(b);
  }

  private addExecutorOption(optionType: number, option: Uint8Array): Options {
    return new Options(
      concat([
        this.buf,
        uintBytes(WorkerId.EXECUTOR, 1),
        uintBytes(option.length + 1, 2),
        uintBytes(optionType, 1),
        option,
      ]),
    );
  }

  /** Gas (and optional msg.value) for `lzReceive` on the destination chain. */
  addExecutorLzReceiveOption(
    gas: bigint | number,
    value: bigint | number = 0n,
  ): Options {
    const opt =
      BigInt(value) === 0n ? u128(gas) : concat([u128(gas), u128(value)]);
    return this.addExecutorOption(ExecutorOptionType.LZ_RECEIVE, opt);
  }

  /** Airdrops `amount` of destination native gas to `receiver` (bytes32 or 20-byte address). */
  addExecutorNativeDropOption(
    amount: bigint | number,
    receiver: string,
  ): Options {
    const r = hexToBytes(receiver);
    const r32 =
      r.length === 32
        ? r
        : r.length === 20
          ? concat([new Uint8Array(12), r])
          : null;
    if (!r32)
      throw new Error(
        "Native drop receiver must be a 20- or 32-byte hex value",
      );
    return this.addExecutorOption(
      ExecutorOptionType.NATIVE_DROP,
      concat([u128(amount), r32]),
    );
  }

  /** Gas (and optional value) for `lzCompose` call at `index`. */
  addExecutorComposeOption(
    index: number,
    gas: bigint | number,
    value: bigint | number = 0n,
  ): Options {
    const head = concat([uintBytes(index, 2), u128(gas)]);
    const opt = BigInt(value) === 0n ? head : concat([head, u128(value)]);
    return this.addExecutorOption(ExecutorOptionType.LZ_COMPOSE, opt);
  }

  /** Requests ordered (nonce-sequential) execution on the destination. */
  addExecutorOrderedExecutionOption(): Options {
    return this.addExecutorOption(
      ExecutorOptionType.ORDERED,
      new Uint8Array(0),
    );
  }

  /** Adds a DVN PreCrime option for the DVN at `dvnIdx`. */
  addDVNPreCrimeOption(dvnIdx: number): Options {
    return new Options(
      concat([
        this.buf,
        uintBytes(WorkerId.DVN, 1),
        uintBytes(2, 2), // dvnIdx (1) + optionType (1) + empty option
        uintBytes(dvnIdx, 1),
        uintBytes(DVNOptionType.PRECRIME, 1),
      ]),
    );
  }

  toBytes(): Uint8Array {
    return this.buf.slice();
  }

  toHex(): string {
    return bytesToHex(this.buf);
  }
}
