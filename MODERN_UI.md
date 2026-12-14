# Surfcast — modern glass UI: traps & contracts

Traps/why only. Feature behaviour lives in code + tests; the CSS invariants below are
enforced by `scripts/check-ui-contracts.js` (CI: `.github/workflows/check.yml`), and the
docs budget by `scripts/check-docs.js`. If a fact can be checked, it belongs in a script,
not here.

## `background/ui_css.ts` does string surgery on `front/surfcast.css`

Exact required forms (`:host{` first, `.R` all-before-display order, verbatim `.LH{`
with the `0.01px` DPI token, 3-part `/*#find*/` section) are checked in
`check-ui-contracts.js`. Why they matter: `ui_css.ts` locates rules by `indexOf`
and `parseFindCSS_` splits the find section by line; the legacy non-ShadowDOM
path prefix-rewrites `\.[A-Z]…` selectors, hence no `#id`/attribute/lowercase
selectors in the UI section.

## Geometry mirror (TS ↔ CSS, changed together or not at all)

`PixelData` (`typings/surfcast.d.ts`) mirrors `.item{height}` + `#bar` metrics in
`front/vomnibar.html` and `.Omnibar` width in `front/surfcast.css` — checked mechanically.

## CSS cache epoch trap

Stored `innerCSS` is keyed by extension version + the `;cN` suffix on `StyleCacheId_`
in `background/ui_css.ts`. On MV3 `installation_` is null, so the cache is never rebuilt
on reload — **bump `cN` whenever `surfcast.css` changes**, or same-version rebuilds keep
serving the old UI.

## Themes & mode tints

Theme palettes live in `themeVarSets_` (`background/ui_css.ts`); picking a tile rewrites
the `theme-*` token in `vomnibarOptions.styles`. The HUD mode tint (`.M` in
`front/surfcast.css`, applied by `applyHudMode_` in `content/hud.ts`) is derived there
too: one shared colour from the theme's main `ihsBorder` accent, mixed toward the theme
HUD background — insert and visual modes intentionally use the same tint (see
`modeVarsFor_`). The fixed `--sc-mode-*` values in CSS are only a pre-JS fallback.
There is no custom-CSS editor and no `userDefinedCss` merge — built-in themes only.

## Liquid Glass (web approximation)

Modelled on Apple's Regular Liquid Glass variant (WWDC25 "Meet Liquid Glass"):
edge lensing, not just blur scatter. CSS cannot refract a backdrop (no portable
displacement; do not add SVG `url()` filters — Chrome-only, repaint risk), so
the rim is simulated with inset specular hairlines in `surfcast.css` /
`vomnibar.html` / `help_dialog.html`, and panels lean on translucency.
The Vomnibar coincidence to know: it is an iframe, so its `backdrop-filter`
cannot blur the host page — simulated translucency is all that exists there.

- Glass is only the floating layer above page content (hints, HUD, which-key,
  find bar, Vomnibar panel, help dialog); content on glass uses flat fills,
  never a second glass layer. Tint stays selective (mode HUD, active hint).
- `prefers-reduced-transparency` / `prefers-contrast: more` drop the backdrop
  blur and veil/solid-token the fills (presence checked in
  `check-ui-contracts.js`). Ordering trap: those media blocks must stay
  *before* `forced-colors` in `surfcast.css` — the Firefox high-contrast
  string surgery in `ui_css.ts` assumes `forced-colors` is last.
- No enter animations on `.WK`/`.LH`: both are rebuilt per keystroke.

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
Personal build with its own ID: `scripts/make-dist-chrome.sh` (production rebuild +
manifest strip; `chrome://` optional entries are deleted, not remapped — see
`scripts/make-dist-chrome.sh` and the gulp manifest transform in `gulpfile.js`).
Then chrome://extensions → Developer mode → Load unpacked → `dist-chrome/`
(disable official Vimium C first, or both content scripts fight on every page).

## Known limitations

- `backdrop-filter` inside the Vomnibar *iframe* cannot blur the host page; its glass is
  simulated translucency. In-page surfaces are Shadow-DOM overlays, so their blur is real.
- The `#filtered` Vomnibar mode (Firefox `d` option) intentionally drops the shadow.
- Forced-colors mode disables blur/shadows/radii via existing media queries.
- MV2/legacy-browser compat surface is retained pending an explicit Tier-2
  decision (raise MinCVer floor, drop MV2 path) — tracked as issue #1.
