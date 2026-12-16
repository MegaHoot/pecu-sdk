# Pecu Novus SDK Monorepo

> Official client SDKs for the [Pecu Novus](https://pecunovus.com) blockchain JSON-RPC API.
> TypeScript · Python · Go — all in one repo.

[![CI](https://github.com/MegaHoot/pecu-sdk/actions/workflows/ci.yml/badge.svg)](https://github.com/MegaHoot/pecu-sdk/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@pecunovus/sdk?label=%40pecunovus%2Fsdk)](https://www.npmjs.com/package/@pecunovus/sdk)
[![PyPI](https://img.shields.io/pypi/v/pecu-sdk)](https://pypi.org/project/pecu-sdk/)
[![Go](https://pkg.go.dev/badge/github.com/MegaHoot/pecu-sdk-go/pecu.svg)](https://pkg.go.dev/github.com/MegaHoot/pecu-sdk-go/pecu)
[![License: Apache 2.0](https://img.shields.io/badge/License-Apache_2.0-green)](LICENSE)
[![Chain ID: 27272727](https://img.shields.io/badge/Chain_ID-27272727-blue)]()

---

## Packages

| Package | Language | Registry | Version |
|---------|----------|----------|---------|
| [`packages/sdk-typescript`](./packages/sdk-typescript) | TypeScript / JS | npm | `@pecunovus/sdk` |
| [`packages/sdk-python`](./packages/sdk-python) | Python 3.9+ | PyPI | `pecu-sdk` |
| [`packages/sdk-go`](./packages/sdk-go) | Go 1.21+ | pkg.go.dev | `pecu-sdk-go` |

All three SDKs cover identical API surface — **45+ RPC methods**, zero external dependencies (Python and Go), full type safety.

---

## Quick Install

**TypeScript / JavaScript**
```bash
npm install @pecunovus/sdk
```

**Python**
```bash
pip install pecu-sdk
```

**Go**
```bash
go get github.com/MegaHoot/pecu-sdk-go
```

---

## Quick Start

**TypeScript**
```ts
import { PecuClient } from "@pecunovus/sdk";

const client = new PecuClient({ rpcUrl: "http://localhost:8545" });
const wallet = await client.createWallet();
const balance = await client.getBalance(wallet.evmAddress);
const tx = await client.sendTransaction(wallet.evmAddress, "0xRecipient", PecuClient.toRaw(100));
```

**Python**
```python
from pecu_sdk import PecuClient

client = PecuClient("http://localhost:8545")
wallet = client.create_wallet()
balance = client.get_balance(wallet["evmAddress"])
tx = client.send_transaction(wallet["evmAddress"], "0xRecipient", PecuClient.to_raw(100))
```

**Go**
```go
import "github.com/MegaHoot/pecu-sdk-go/pecu"

client := pecu.NewClient("http://localhost:8545")
wallet, _ := client.CreateWallet(ctx)
balance, _ := client.GetBalance(ctx, wallet.EvmAddress)
tx, _ := client.SendTransaction(ctx, wallet.EvmAddress, "0xRecipient", pecu.ToRaw(100), "")
```

---

## RPC Coverage

| Namespace | Methods | Description |
|-----------|---------|-------------|
| `eth_*` | 15 | EVM / MetaMask-compatible |
| `erc20_*` | 6 | Full ERC-20 interface |
| `pecu_*` | 12 | Native Pecu operations |
| `pnp16_*` | 6 | PNP16 token deployment |
| `escrow_*` / `transfercard_*` | 7 | MVault escrow & Transfer Cards |
| `css_*` / `gak_*` / `dak_*` | 6 | Cold Storage, Access Keys |

---

## LayerZero V2 (omnichain) — TypeScript

`@pecunovus/sdk` speaks LayerZero V2 to the EndpointV2 / OApp / OFT contracts deployed on Pecu, with no added dependencies (built-in keccak-256, ABI coder and Type 3 options builder).

```ts
import { PecuClient, Options, LZ_EID } from "@pecunovus/sdk";

const pecu = new PecuClient({ rpcUrl: "https://mainnet.pecunovus.net" });
const lz = pecu.layerZero({ localEid: PECU_EID, endpointAddress: PECU_ENDPOINT_V2 });

// 1. Approve if the OFT is an adapter (returns null for native OFTs)
const approveTx = await lz.getRequiredApproval(OFT, sender, amountLD);

// 2. Quote: peer check → dust removal → quoteOFT → slippage → quoteSend
const prepared = await lz.prepareOFTSend({
  oft: OFT, dstEid: LZ_EID.ETHEREUM, to: recipient, amountLD,
  extraOptions: Options.newOptions().addExecutorLzReceiveOption(65_000).toHex(),
  slippageBps: 50,
});

// 3. Unsigned tx → sign with any EVM signer → broadcast on Pecu
const tx = lz.buildSendTx(OFT, prepared, sender, sender);
const hash = await pecu.sendRawTransaction(await signer.signTransaction(tx));

// 4. Track delivery via LayerZero Scan
const [sent] = await lz.getOFTSentFromTx(hash);           // guid, amounts
const messages = await lz.waitForDelivery(hash);          // polls to DELIVERED / FAILED / …
```

| Area | Methods |
|------|---------|
| EndpointV2 | `getLocalEid`, `isSupportedEid`, `getSendLibrary`, `getReceiveLibrary`, `outboundNonce`, `inboundNonce`, `quoteMessage` |
| OApp | `getPeer`, `isPeerSet`, `getOAppEndpoint`, `getOAppVersion`, `getEnforcedOptions`, `combineOptions` |
| OFT / OFTAdapter | `getOFTToken`, `isApprovalRequired`, `getSharedDecimals`, `getDecimalConversionRate`, `getOFTVersion`, `quoteOFT`, `quoteSend`, `prepareOFTSend`, `buildSendTx`, `buildApproveTx`, `getRequiredApproval` |
| Events | `LayerZeroClient.parseOFTSent`, `parseOFTReceived`, `parsePacketSent`, `getOFTSentFromTx`, `getOFTReceivedLogs` |
| Scan | `getMessagesByTx`, `getMessageByGuid`, `getMessagesByOApp`, `getMessagesByWallet`, `waitForDelivery` |
| Utilities | `Options` (lzReceive, nativeDrop, compose, ordered, DVN precrime), `addressToBytes32`, `bytes32ToAddress`, `removeDust`, `encodeFunctionData`, `encodeAbi` / `decodeAbi`, `keccak256` |

New EVM primitives on `PecuClient`: `ethCall`, `sendRawTransaction`, `getEvmTransactionReceipt`, `getLogs`.

> The SDK never holds keys: write methods return unsigned transactions. Pecu's EID and EndpointV2 address are deployment-specific and passed via config.

---

## Development

```bash
git clone https://github.com/MegaHoot/pecu-sdk
cd pecu-sdk

# Install TypeScript deps
cd packages/sdk-typescript && npm install && cd ../..

# Run all tests
./scripts/test.sh

# Build all packages
./scripts/build.sh

# Lint + format check
./scripts/lint.sh

# Auto-fix formatting
./scripts/lint.sh --fix
```

---

## Release

```bash
# Bump version across all packages
./scripts/version.sh patch    # 3.0.0 → 3.0.1

# Commit and tag
git add -A && git commit -m "chore: release v3.0.1"
git tag v3.0.1 && git push origin main --tags

# The release.yml workflow publishes to npm, PyPI, and pkg.go.dev automatically.

# Or publish manually:
./scripts/publish.sh             # all
./scripts/publish.sh ts          # npm only
./scripts/publish.sh py          # PyPI only
./scripts/publish.sh go          # Go tag only
./scripts/publish.sh --dry-run   # simulate
```

---

## Test Results

| SDK | Tests | Python versions | Go versions |
|-----|-------|-----------------|-------------|
| TypeScript | Jest suite | — | — |
| Python | **73 passing** | 3.9, 3.10, 3.11, 3.12 | — |
| Go | **21 passing** | — | 1.21, 1.22 |

---

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for the full guide.
Auto-format runs on every PR — Prettier (TS), Ruff (Python), gofmt (Go).

## Security

See [SECURITY.md](./SECURITY.md). Report vulnerabilities to **security@pecunovus.com**.

## License

Apache License 2.0 — © 2017–2026 Pecu Novus Network / MegaHoot Technologies.
See [LICENSE](./LICENSE) and [NOTICE](./NOTICE).
