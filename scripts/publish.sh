#!/usr/bin/env bash
# scripts/publish.sh
# Publish all SDK packages to their respective registries.
#
#   NPM:    @pecunovus/sdk       → registry.npmjs.org
#   PyPI:   pecu-sdk             → pypi.org
#   Go:     pecu-sdk-go          → pkg.go.dev (via git tag)
#
# Prerequisites:
#   NPM  — NPM_TOKEN env var set
#   PyPI — PYPI_TOKEN env var set (or ~/.pypirc configured)
#   Go   — git tag pushed (go proxy fetches automatically)
#
# Usage:
#   ./scripts/publish.sh                    # publish all
#   ./scripts/publish.sh ts                 # npm only
#   ./scripts/publish.sh py                 # pypi only
#   ./scripts/publish.sh go v3.0.1         # go tag + push
#   ./scripts/publish.sh --dry-run          # dry run all

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TARGET="${1:-all}"
DRY_RUN=false
[[ "${*}" == *"--dry-run"* ]] && DRY_RUN=true

GREEN='\033[0;32m'
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
NC='\033[0m'

log()  { echo -e "${CYAN}▶ $*${NC}"; }
ok()   { echo -e "${GREEN}✅ $*${NC}"; }
warn() { echo -e "${YELLOW}⚠  $*${NC}"; }
dry()  { $DRY_RUN && echo -e "${YELLOW}[DRY RUN] Would run: $*${NC}" || eval "$*"; }

# Read version from root package.json
VERSION=$(node -p "require('$ROOT/package.json').version" 2>/dev/null || echo "3.0.0")
log "Publishing version: v$VERSION"

publish_npm() {
  log "Publishing @pecunovus/sdk to npm..."
  cd "$ROOT/packages/sdk-typescript"
  npm install --silent
  npm run build

  if [ -z "${NPM_TOKEN:-}" ]; then
    warn "NPM_TOKEN not set — skipping npm publish"
    return
  fi

  echo "//registry.npmjs.org/:_authToken=${NPM_TOKEN}" > .npmrc

  if $DRY_RUN; then
    npm publish --dry-run --access public
  else
    npm publish --access public
  fi
  rm -f .npmrc
  ok "@pecunovus/sdk v$VERSION published to npm"
}

publish_pypi() {
  log "Publishing pecu-sdk to PyPI..."
  cd "$ROOT/packages/sdk-python"

  python3 -m pip install --quiet build twine

  # Update version in pyproject.toml
  sed -i "s/^version = .*/version = \"$VERSION\"/" pyproject.toml

  rm -rf dist/
  python3 -m build

  if [ -z "${PYPI_TOKEN:-}" ]; then
    warn "PYPI_TOKEN not set — skipping PyPI publish"
    return
  fi

  if $DRY_RUN; then
    python3 -m twine check dist/*
    warn "[DRY RUN] Would upload to PyPI"
  else
    python3 -m twine upload \
      --username __token__ \
      --password "$PYPI_TOKEN" \
      dist/*
  fi
  ok "pecu-sdk v$VERSION published to PyPI"
}

publish_go() {
  log "Publishing pecu-sdk-go to pkg.go.dev..."
  cd "$ROOT"

  GO_TAG="sdk-go/v$VERSION"
  # For top-level module, use: TAG="v$VERSION"

  if $DRY_RUN; then
    warn "[DRY RUN] Would run: git tag $GO_TAG && git push origin $GO_TAG"
    return
  fi

  git tag "$GO_TAG"
  git push origin "$GO_TAG"
  ok "pecu-sdk-go $GO_TAG pushed — pkg.go.dev will index automatically within ~1 hour"
  echo "  Check: https://pkg.go.dev/github.com/MegaHoot/pecu-sdk-go/pecu"
}

case "$TARGET" in
  ts|npm)        publish_npm ;;
  py|pypi)       publish_pypi ;;
  go|golang)     publish_go ;;
  all|--dry-run)
    publish_npm
    publish_pypi
    publish_go
    echo ""
    ok "All packages published (v$VERSION)."
    ;;
  *)
    echo "Usage: ./scripts/publish.sh [all|ts|py|go] [--dry-run]"
    exit 1
    ;;
esac
