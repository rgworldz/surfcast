# Surfcast — modern glass UI: traps & contracts

Traps/why only. Feature behaviour lives in code + tests; the CSS invariants below are
enforced by `scripts/check-ui-contracts.js` (CI: `.github/workflows/check.yml`), and the
docs budget by `scripts/check-docs.js`. If a fact can be checked, it belongs in a script,
not here.

## `background/ui_css.ts` does string surgery on `front/surfcast.css`

- File must start with `:host{`, followed by `:host:before,:host:after{display:none…}`.
- `.R{…}` keeps `all:initial` before `display:` (`indexOf("all:")` / `indexOf("display:")`).
- `.LH{` stays the first link-hint rule, verbatim: `border:0.01px` (DPI token) and
  `box-shadow:0 3px 5px …`.
- No `#id`, attribute, or lowercase-class selectors in the UI section (the legacy
  non-ShadowDOM path prefix-rewrites `\.[A-Z]…` selectors).
- The `/*#find*/` section keeps its exact 3-part line structure for `parseFindCSS_`:
  line 1 `::selection`, line 2 selectable-page CSS, rest = find-bar CSS.

## Geometry mirror (TS ↔ CSS, changed together or not at all)

`PixelData` in `typings/surfcast.d.ts` mirrors hard-coded CSS numbers:
`Item` ↔ `.item{height}` in `front/vomnibar.html`, `InputBar` ↔ `#bar` (40px + 10px×2),
`MaxWidthInPixel` ↔ `.Omnibar` width in `front/surfcast.css`. Verified mechanically.

## CSS cache epoch trap

Stored `innerCSS` is keyed by extension version + the `;cN` suffix on `StyleCacheId_`
in `background/ui_css.ts`. On MV3 `installation_` is null, so the cache is never rebuilt
on reload — **bump `cN` whenever `surfcast.css` changes**, or same-version rebuilds keep
serving the old UI. Already-open tabs also keep the old content script: reload the
extension card and hard-refresh tabs after rebuilding.

## Themes & mode tints

Theme palettes live in `themeVarSets_` (`background/ui_css.ts`); picking a tile rewrites
the `theme-*` token in `vomnibarOptions.styles`. The HUD mode tint (`.M` in
`front/surfcast.css`, applied by `applyHudMode_` in `content/hud.ts`) is derived there
too: one shared colour from the theme's main `ihsBorder` accent, mixed toward the theme
HUD background — insert and visual modes intentionally use the same tint (see
`modeVarsFor_`). The fixed `--sc-mode-*` values in CSS are only a pre-JS fallback. Surfcast's Options has no custom-CSS editor; the
built-in glass theme is the look (`userDefinedCss` still merges if present in storage).

## Enum append trap

`kBgCmd`/`kFgCmd` const-enum values are also array indices into the `Info` arrays and
`set_bgC_` handlers. New commands must be appended just before `END`, in the same
position in both arrays, or every following command shifts. (`END` last is checked.)

## Naming: deliberately not renamed

User-visible name is Surfcast everywhere, but wire/compat identifiers stay:
`surfcast://` scheme, `#SurfcastUI`, `__Surfcast__`, `front/surfcast.css`. Renaming them
breaks existing mappings, settings imports, and host-extension injection. Settings
exports carry `"name": "Surfcast"`; legacy `"Surfcast"`/`"Surfcast++"` imports still work.

## Shipping a copy that coexists with official Vimium C (`dist-chrome/`)

`manifest.json` contains upstream's `key`, pinning the official Web Store ID
(`hfjbmagddngcpeloejdejnfgbamkjaeg`); loading `dist/` beside official Vimium C collides.
For a personal build with its own ID:

```sh
rm -rf dist .build && npm run rebuild
rm -rf dist-chrome && cp -R dist dist-chrome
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
```

Then: chrome://extensions → Developer mode → Load unpacked → `dist-chrome/`
(disable official Vimium C first, or both content scripts fight on every page).

## Known limitations

- `backdrop-filter` inside the Vomnibar *iframe* cannot blur the host page; its glass is
  simulated translucency. In-page surfaces are Shadow-DOM overlays, so their blur is real.
- The `#filtered` Vomnibar mode (Firefox `d` option) intentionally drops the shadow.
- Forced-colors mode disables blur/shadows/radii via existing media queries.
