#!/usr/bin/env bash
# Build the Chrome Web Store upload package: production Chrome dist with
# upstream's `key`/`update_url` stripped and agent docs left out. CWS owns the
# item's ID, so a package carrying upstream Vimium C's key is rejected with
# "key field value in the manifest doesn't match the current item".
# Output: surfcast-<version>.zip at the repo root. Run on a clean tree so the
# package embeds a real commit (BUILD_NeedCommit=1).
set -euo pipefail
cd "$(dirname "$0")/.."
if ! git diff-index --quiet HEAD --; then
  echo "uncommitted changes: commit first so the package carries a clean commit" >&2
  exit 1
fi
gulp_bin=./node_modules/.bin/gulp
[ -x "$gulp_bin" ] || gulp_bin=gulp
BUILD_BTypes=1 BUILD_MinCVer=${BUILD_MinCVer:-102} BUILD_NeedCommit=1 "$gulp_bin" dist
# Incremental gulp copy can skip "unchanged" outputs, so a truncated file from
# an interrupted build persists; pages/define.js is legitimately empty.
bad=$(find dist -type f -size 0 ! -path 'dist/pages/define.js' | head -20)
if [ -n "$bad" ]; then
  echo "empty build artifacts (truncated build?):" >&2
  echo "$bad" >&2
  exit 1
fi
node -e "
const fs = require('fs'), p = 'dist/manifest.json', m = JSON.parse(fs.readFileSync(p, 'utf8'));
for (const k of ['key', 'update_url']) delete m[k];
fs.writeFileSync(p, JSON.stringify(m, null, 2) + '\n');
"
rm -f dist/AGENTS.md dist/MODERN_UI.md dist/WORKFLOW.md
ver=$(node -p "require('./dist/manifest.json').version")
IN_DIST=1 ./scripts/make.sh "surfcast-$ver.zip"
