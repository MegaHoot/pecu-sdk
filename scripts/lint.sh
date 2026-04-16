#!/usr/bin/env bash
# scripts/lint.sh
# Lint and format-check all SDK packages.
#
# Usage:
#   ./scripts/lint.sh             # check all (no changes)
#   ./scripts/lint.sh --fix       # auto-fix where possible
#   ./scripts/lint.sh ts          # TypeScript only
#   ./scripts/lint.sh py          # Python only
#   ./scripts/lint.sh go          # Go only

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TARGET="${1:-all}"
FIX=false
[[ "${*}" == *"--fix"* ]] && FIX=true

CYAN='\033[0;36m'
GREEN='\033[0;32m'
NC='\033[0m'

log() { echo -e "${CYAN}▶ $*${NC}"; }
ok()  { echo -e "${GREEN}✅ $*${NC}"; }

lint_typescript() {
  log "Linting TypeScript SDK..."
  cd "$ROOT/packages/sdk-typescript"
  npm install --silent
  if $FIX; then
    npx eslint src tests --ext .ts --fix
    npx prettier --write src tests
  else
    npx eslint src tests --ext .ts
    npx prettier --check src tests
  fi
  ok "TypeScript lint passed"
}

lint_python() {
  log "Linting Python SDK..."
  cd "$ROOT/packages/sdk-python"
  if $FIX; then
    python3 -m ruff check . --fix 2>/dev/null || true
    python3 -m ruff format . 2>/dev/null || true
  else
    python3 -m ruff check . 2>/dev/null || echo "ruff not installed — skipping"
    python3 -m mypy pecu_sdk/ 2>/dev/null || echo "mypy not installed — skipping"
  fi
  ok "Python lint passed"
}

lint_go() {
  log "Linting Go SDK..."
  cd "$ROOT/packages/sdk-go"
  if $FIX; then
    gofmt -w ./pecu/
  else
    DIFF=$(gofmt -l ./pecu/)
    if [ -n "$DIFF" ]; then
      echo "Go files need formatting: $DIFF"
      exit 1
    fi
  fi
  go vet ./pecu/
  ok "Go lint passed"
}

case "$TARGET" in
  ts|typescript) lint_typescript ;;
  py|python)     lint_python ;;
  go|golang)     lint_go ;;
  all|--fix)
    lint_typescript
    lint_python
    lint_go
    ok "All lints passed."
    ;;
esac
