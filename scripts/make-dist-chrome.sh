#!/usr/bin/env bash
# Build the coexisting dist-chrome/ copy (own extension ID, no upstream key).
# Why: dist/manifest.json carries upstream's `key`, pinning the official Web
# Store ID; loading dist/ beside official Vimium C collides in Chrome.
# The chrome:// optional-permission entries must be DELETED (not remapped to a
# fallback scheme) or the manifest is invalid.
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf dist .build
npm run rebuild
# Incremental gulp copy skips "unchanged" outputs, so a truncated file from an
# interrupted build persists forever; pages/define.js is legitimately empty
# (dead-code elimination). Fail before replacing a known-good dist-chrome/.
bad=$(find dist -type f -size 0 ! -path 'dist/pages/define.js' | head -20)
if [ -n "$bad" ]; then
  echo "empty build artifacts (truncated build?):" >&2
  echo "$bad" >&2
  exit 1
fi
rm -rf dist-chrome
cp -R dist dist-chrome
rm -rf dist-chrome/.build dist-chrome/MODERN_UI.md dist-chrome/.snapshot.sh
python3 - <<'PY'
import json
p = 'dist-chrome/manifest.json'; m = json.load(open(p))
for k in ('key', 'update_url'): m.pop(k, None)
for f in ('optional_host_permissions', 'optional_permissions'):
    if m.get(f):
        kept = [x for x in m[f] if not x.startswith('chrome://') and x != 'downloads.shelf']
        if kept: m[f] = kept
        else: del m[f]
json.dump(m, open(p, 'w'), indent=2)
PY
echo "dist-chrome ready: load unpacked in chrome://extensions (disable official Vimium C first, or both content scripts fight on every page)"
