#!/usr/bin/env bash
# scripts/version.sh
# Bump version across ALL packages atomically (root, TypeScript, Python, Go).
#
# Usage:
#   ./scripts/version.sh patch     # 3.0.0 → 3.0.1
#   ./scripts/version.sh minor     # 3.0.0 → 3.1.0
#   ./scripts/version.sh major     # 3.0.0 → 4.0.0
#   ./scripts/version.sh 3.2.1     # explicit version

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BUMP="${1:-patch}"

GREEN='\033[0;32m'
CYAN='\033[0;36m'
NC='\033[0m'

log() { echo -e "${CYAN}▶ $*${NC}"; }
ok()  { echo -e "${GREEN}✅ $*${NC}"; }

# Read current version
CURRENT=$(node -p "require('$ROOT/package.json').version")
log "Current version: $CURRENT"

# Calculate new version
IFS='.' read -r MAJOR MINOR PATCH <<< "$CURRENT"
case "$BUMP" in
  major)   NEW="$((MAJOR + 1)).0.0" ;;
  minor)   NEW="$MAJOR.$((MINOR + 1)).0" ;;
  patch)   NEW="$MAJOR.$MINOR.$((PATCH + 1))" ;;
  [0-9]*.*.*) NEW="$BUMP" ;;
  *)
    echo "Invalid bump type: $BUMP. Use: major | minor | patch | x.y.z"
    exit 1
    ;;
esac

log "New version: $NEW"

# ── Root package.json ────────────────────────────────────────────────────
log "Updating root package.json..."
node -e "
  const fs = require('fs');
  const p = '$ROOT/package.json';
  const pkg = JSON.parse(fs.readFileSync(p, 'utf8'));
  pkg.version = '$NEW';
  fs.writeFileSync(p, JSON.stringify(pkg, null, 2) + '\n');
"

# ── TypeScript package.json ──────────────────────────────────────────────
log "Updating packages/sdk-typescript/package.json..."
node -e "
  const fs = require('fs');
  const p = '$ROOT/packages/sdk-typescript/package.json';
  const pkg = JSON.parse(fs.readFileSync(p, 'utf8'));
  pkg.version = '$NEW';
  fs.writeFileSync(p, JSON.stringify(pkg, null, 2) + '\n');
"

# ── Python pyproject.toml ────────────────────────────────────────────────
log "Updating packages/sdk-python/pyproject.toml..."
sed -i "s/^version = \".*\"/version = \"$NEW\"/" "$ROOT/packages/sdk-python/pyproject.toml"

# ── Python __init__.py ───────────────────────────────────────────────────
log "Updating packages/sdk-python/pecu_sdk/__init__.py..."
sed -i "s/__version__ = \".*\"/__version__ = \"$NEW\"/" "$ROOT/packages/sdk-python/pecu_sdk/__init__.py"

# ── Go go.mod — no version in go.mod, version is via git tags ────────────
log "Go version is managed via git tags (sdk-go/v$NEW)"

# ── Update CHANGELOG.md ──────────────────────────────────────────────────
DATE=$(date +%Y-%m-%d)
log "Prepending CHANGELOG.md entry..."
CHANGELOG="$ROOT/CHANGELOG.md"
ENTRY="## [$NEW] — $DATE\n\n### Changed\n- Version bump: $CURRENT → $NEW\n"
# Insert after the first line (title)
sed -i "2i\\\\n$ENTRY" "$CHANGELOG" 2>/dev/null || true

ok "Version bumped: $CURRENT → $NEW"
echo ""
echo "Next steps:"
echo "  git add -A"
echo "  git commit -m 'chore: release v$NEW'"
echo "  git tag v$NEW"
echo "  git push origin main --tags"
echo "  ./scripts/publish.sh"
