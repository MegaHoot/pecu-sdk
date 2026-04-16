#!/usr/bin/env bash
# scripts/build.sh
# Build all SDK packages in the monorepo.
#
# Usage:
#   ./scripts/build.sh           # build all
#   ./scripts/build.sh ts        # TypeScript only
#   ./scripts/build.sh py        # Python only
#   ./scripts/build.sh go        # Go only

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TARGET="${1:-all}"

GREEN='\033[0;32m'
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
NC='\033[0m'

log()  { echo -e "${CYAN}▶ $*${NC}"; }
ok()   { echo -e "${GREEN}✅ $*${NC}"; }
warn() { echo -e "${YELLOW}⚠  $*${NC}"; }

build_typescript() {
  log "Building TypeScript SDK..."
  cd "$ROOT/packages/sdk-typescript"
  npm install --silent
  npm run clean 2>/dev/null || true
  npm run build
  ok "TypeScript built → packages/sdk-typescript/dist/"
}

build_python() {
  log "Building Python SDK (wheel + sdist)..."
  cd "$ROOT/packages/sdk-python"
  python3 -m pip install --quiet hatchling build 2>/dev/null || true
  python3 -m build --outdir dist/
  ok "Python built → packages/sdk-python/dist/"
}

build_go() {
  log "Building Go SDK..."
  cd "$ROOT/packages/sdk-go"
  go build ./pecu/
  ok "Go built (library — no binary output for SDK packages)"
}

case "$TARGET" in
  ts|typescript) build_typescript ;;
  py|python)     build_python ;;
  go|golang)     build_go ;;
  all)
    build_typescript
    build_python
    build_go
    echo ""
    ok "All SDKs built successfully."
    ;;
  *)
    echo "Unknown target: $TARGET. Use: all | ts | py | go"
    exit 1
    ;;
esac
