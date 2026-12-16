# Changelog

All notable changes to the Pecu Novus SDK monorepo are documented here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.0.0/)
Versioning: [Semantic Versioning](https://semver.org/)

---

## [Unreleased]

### Added
- **TypeScript:** LayerZero V2 (omnichain) compatibility — `PecuClient.layerZero()` returns a `LayerZeroClient` for EndpointV2, OApp and OFT/OFTAdapter contracts on Pecu: reads, `quoteOFT`/`quoteSend`, `prepareOFTSend`, unsigned `send`/`approve` tx builders, OFTSent/OFTReceived/PacketSent parsing, and LayerZero Scan tracking (`waitForDelivery`).
- **TypeScript:** `Options` Type 3 builder (byte-compatible with LayerZero `OptionsBuilder`), dependency-free `keccak256` and ABI coder, `LZ_EID` constants.
- **TypeScript:** EVM primitives `ethCall`, `sendRawTransaction`, `getEvmTransactionReceipt`, `getLogs`.

### Fixed
- **TypeScript:** `toRaw()` failed strict type-checking (`noUncheckedIndexedAccess`), which broke `tsc`.
- **TypeScript:** test suite could not run under ESM Jest (`jest` global undefined); tests now import from `@jest/globals`.

---

## [3.0.0] — 2026-04-16

### Added

**Monorepo structure**
- Unified monorepo for TypeScript, Python, and Go SDKs
- Root `package.json` with npm workspaces
- `scripts/build.sh` — build all packages
- `scripts/test.sh` — test all packages with parallel matrix
- `scripts/lint.sh` — lint and auto-fix all packages
- `scripts/publish.sh` — publish to npm, PyPI, pkg.go.dev
- `scripts/version.sh` — atomic version bump across all packages

**TypeScript SDK (`@pecunovus/sdk`)**
- Full `PecuClient` class with 45+ typed methods
- EVM methods: `eth_chainId`, `eth_blockNumber`, `eth_getBalance`, `getBlockByNumber`, `getTransactionByHash`, etc.
- ERC-20 interface: `erc20Transfer`, `erc20Approve`, `erc20Allowance`, `erc20TransferFrom`, `erc20TotalSupply`
- Native Pecu: `createWallet`, `sendTransaction`, `getBalance`, `registerValidator`, `mineBlock`, `getTokenomics`
- PNP16 tokens: `deployToken`, `mintTokens`, `burnTokens`, `transferTokens`, `listTokens`
- MVault escrow: `createEscrow`, `releaseEscrow`, `cancelEscrow`, `listEscrows`
- Transfer Cards: `createTransferCard`, `redeemTransferCard`
- Cold Storage: `moveToColdStorage`, `redeemColdStorage`
- Access Keys: `gakConnect`, `gakDisconnect`, `dakRegister`, `dakVerifyKyc`
- `PecuClient.toRaw()` / `PecuClient.fromRaw()` unit conversion helpers
- `PecuRpcError` typed error class with `code` and `method` fields
- Retry logic with configurable `retries` and `timeout`
- Full TypeScript types in `types.ts`

**Python SDK (`pecu-sdk`)**
- Full `PecuClient` class — zero external dependencies (stdlib only)
- All 45+ methods with identical API surface as TypeScript
- `PecuClient.to_raw()` / `PecuClient.from_raw()` with `Decimal` precision
- `PecuRpcError` with `code`, `method`, `rpc_message` fields
- Retry logic — RPC errors not retried, network errors retried
- 73 passing unit tests using `unittest.mock`
- Supports Python 3.9, 3.10, 3.11, 3.12

**Go SDK (`pecu-sdk-go`)**
- Full `Client` struct — zero external dependencies (stdlib only)
- All 45+ methods returning typed structs
- `ToRaw(float64) *big.Int` / `FromRaw(*big.Int) float64` helpers
- `*RPCError` typed error with `Code`, `Message`, `Method`
- Thread-safe atomic request ID counter
- Context-aware — all methods accept `context.Context`
- 21 passing tests using `net/http/httptest`

**CI / GitHub Actions**
- `ci.yml` — parallel test matrix: TypeScript, Python (3.9–3.12), Go (1.21–1.22)
- `release.yml` — publishes to npm, PyPI, pkg.go.dev on semver tag
- `fmt.yml` — auto-formats PRs with Prettier + Ruff + gofmt

**Open Source**
- Apache 2.0 `LICENSE` and `NOTICE` (full attribution)
- `CONTRIBUTING.md` with monorepo workflow, adding-new-methods guide
- `SECURITY.md` with responsible disclosure policy
- `CHANGELOG.md` (this file)
- `.github/CODEOWNERS` — auto-assign reviewers by package
- `.github/pull_request_template.md`
- `.github/ISSUE_TEMPLATE/bug_report.md`
- `.github/ISSUE_TEMPLATE/feature_request.md`
- `.github/dependabot.yml` — weekly updates for npm, pip, Go, Actions
- `.changeset/config.json` — Changesets for structured release notes
- `.gitignore` covering Node, Python, Go, IDE, secrets
