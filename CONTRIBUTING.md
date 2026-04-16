# Contributing to Pecu Novus SDK

Thank you for contributing! This is a monorepo containing three SDKs —
TypeScript, Python, and Go — all licensed under **Apache 2.0**.

---

## Getting Started

```bash
git clone https://github.com/MegaHoot/pecu-sdk
cd pecu-sdk

# Install Node deps (TypeScript SDK)
cd packages/sdk-typescript && npm install && cd ../..

# Install Python test deps
pip install pytest pytest-cov ruff mypy

# Verify Go setup
go version  # 1.21+

# Run all tests
./scripts/test.sh

# Build all
./scripts/build.sh
```

---

## Workflow

```bash
# 1. Fork and clone
git clone https://github.com/YOUR_USERNAME/pecu-sdk

# 2. Create a feature branch
git checkout -b feat/my-new-method

# 3. Make changes in the relevant package(s)

# 4. Run tests
./scripts/test.sh

# 5. Lint
./scripts/lint.sh

# 6. Commit (Conventional Commits)
git commit -m "feat(ts): add pecu_getStakingRewards method"

# 7. Push and open a PR
git push origin feat/my-new-method
```

Auto-format runs automatically when you open a PR — Prettier, Ruff, and gofmt
will commit any fixes for you.

---

## Commit Message Format

```
type(scope): short description

Types: feat | fix | docs | test | refactor | perf | chore | style
Scope: ts | py | go | ci | scripts | docs | all

Examples:
  feat(ts): add erc20_transferFrom method
  fix(py): handle URLError on retry correctly
  docs(all): update README quick-start examples
  chore(ci): bump actions/setup-node to v5
```

---

## Adding a New RPC Method

Every new RPC method must be added to **all three SDKs** in a single PR.

**TypeScript** (`packages/sdk-typescript/src/client.ts`):
```ts
/** Description of what this method does. */
myNewMethod(param1: string, param2: bigint): Promise<ReturnType> {
  return this.call("pecu_myNewMethod", [param1, param2.toString()]);
}
```

**Python** (`packages/sdk-python/pecu_sdk/client.py`):
```python
def my_new_method(self, param1: str, param2: int) -> dict:
    """Description of what this method does."""
    return self.call("pecu_myNewMethod", [param1, str(param2)])
```

**Go** (`packages/sdk-go/pecu/client.go`):
```go
// MyNewMethod description of what this method does.
func (c *Client) MyNewMethod(ctx context.Context, param1 string, param2 *big.Int) (*ReturnType, error) {
    var result ReturnType
    return &result, c.Call(ctx, "pecu_myNewMethod", &result, param1, param2.String())
}
```

Then add corresponding types (TypeScript `types.ts`, Go `types.go`) and tests in all three.

---

## Testing Standards

- All new methods must have at least one test in each SDK
- Tests must not make real network calls — use mocks
- Tests must be deterministic and pass in CI

```bash
# Run with coverage
./scripts/test.sh ts    # TypeScript + coverage report
./scripts/test.sh py    # Python (73+ tests)
./scripts/test.sh go    # Go with -race detector
```

---

## Versioning

This monorepo uses a unified version number across all three SDKs.
To bump the version:

```bash
./scripts/version.sh patch   # 3.0.0 → 3.0.1
./scripts/version.sh minor   # 3.0.0 → 3.1.0
./scripts/version.sh major   # 3.0.0 → 4.0.0
```

This updates `package.json`, `pyproject.toml`, and `__init__.py` atomically.

---

## Release Process

Releases are triggered by pushing a semver tag:

```bash
./scripts/version.sh patch
git add -A
git commit -m "chore: release v3.0.1"
git tag v3.0.1
git push origin main --tags
```

The `release.yml` workflow then publishes:
- `@pecunovus/sdk` → npm
- `pecu-sdk` → PyPI
- `pecu-sdk-go` → pkg.go.dev (via git tag)
- GitHub Release with changelog extract

---

## License

By contributing, you confirm that your contributions are submitted under
the **Apache License 2.0** and that you have the right to do so.

© 2017–2026 Pecu Novus Network / MegaHoot Technologies
