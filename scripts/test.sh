#!/usr/bin/env bash
# scripts/test.sh
# Run tests for all SDK packages in the monorepo.
#
# Usage:
#   ./scripts/test.sh            # test all
#   ./scripts/test.sh ts         # TypeScript only
#   ./scripts/test.sh py         # Python only
#   ./scripts/test.sh go         # Go only
#   ./scripts/test.sh go -race   # Go with race detector

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TARGET="${1:-all}"
EXTRA_ARGS="${@:2}"

GREEN='\033[0;32m'
RED='\033[0;31m'
CYAN='\033[0;36m'
NC='\033[0m'

log()  { echo -e "${CYAN}▶ $*${NC}"; }
ok()   { echo -e "${GREEN}✅ $*${NC}"; }
fail() { echo -e "${RED}❌ $*${NC}"; exit 1; }

FAILED=()

test_typescript() {
  log "Testing TypeScript SDK..."
  cd "$ROOT/packages/sdk-typescript"
  npm install --silent
  if npm run test -- --passWithNoTests $EXTRA_ARGS; then
    ok "TypeScript: all tests passed"
  else
    FAILED+=("TypeScript")
  fi
}

test_python() {
  log "Testing Python SDK..."
  cd "$ROOT/packages/sdk-python"
  if PYTHONPATH=. python3 -m pytest tests/ -v $EXTRA_ARGS; then
    ok "Python: all tests passed"
  else
    FAILED+=("Python")
  fi
}

test_go() {
  log "Testing Go SDK..."
  cd "$ROOT/packages/sdk-go"
  if go test ./pecu/ -v $EXTRA_ARGS; then
    ok "Go: all tests passed"
  else
    FAILED+=("Go")
  fi
}

case "$TARGET" in
  ts|typescript) test_typescript ;;
  py|python)     test_python ;;
  go|golang)     test_go ;;
  all)
    test_typescript
    test_python
    test_go

    echo ""
    if [ ${#FAILED[@]} -eq 0 ]; then
      ok "All SDK tests passed."
    else
      fail "Failed: ${FAILED[*]}"
    fi
    ;;
  *)
    echo "Unknown target: $TARGET. Use: all | ts | py | go"
    exit 1
    ;;
esac
