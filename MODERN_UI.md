# Surfcast — modern glass UI: traps & contracts

Why-only. Feature behaviour lives in code + tests; CSS invariants are enforced by
`scripts/check-ui-contracts.js` (CI: `.github/workflows/check.yml`) and the docs budget
by `scripts/check-docs.js`. If a fact can be checked, put it in a script, not here.

## `background/ui_css.ts` does string surgery on `front/surfcast.css`

The required CSS forms (`:host{` first, `.R` all-before-display, `.LH{`, the 3-part
`/*#find*/` section, no lowercase/attribute/`#id` selectors in the UI section) are
checked mechanically. Why: `ui_css.ts` locates rules by `indexOf`, `parseFindCSS_`
splits the find section by line, and the legacy non-ShadowDOM path prefix-rewrites
`\.[A-Z]…` selectors. `PixelData` (`typings/surfcast.d.ts`) mirrors `.item{height}` and
`#bar` metrics in `front/vomnibar.html` plus the `.Omnibar` width in `surfcast.css` —
change both sides together (checked).

## CSS cache epoch trap

Stored `innerCSS` is keyed by extension version + the `;cN` suffix on `StyleCacheId_`
(`background/ui_css.ts`). On MV3 `installation_` is null, so the cache is never rebuilt
on reload — **bump `cN` whenever `surfcast.css` changes**, or same-version rebuilds keep
serving the old UI.

## Themes & mode tints

Theme palettes live in `themeVarSets_` (`background/ui_css.ts`); picking a tile rewrites
the `theme-*` token in `vomnibarOptions.styles`. The HUD mode tint (`.M` in
`front/surfcast.css`, applied by `applyHudMode_` in `content/hud.ts`) is derived there
too: one shared colour from the theme's `ihsBorder` accent mixed toward the HUD
background — insert and visual modes intentionally share it (`modeVarsFor_`). The fixed
`--sc-mode-*` values in CSS are only the pre-JS fallback. No custom-CSS editor:
`mergeCSS` has no `userDefinedCss` merge — built-in themes only.

## Liquid Glass (web approximation)

Modelled on Apple's Regular Liquid Glass variant (WWDC25): edge lensing, not blur
scatter. CSS cannot refract a backdrop (no portable displacement; do not add SVG
`url()` filters — Chrome-only, repaint risk), so rims are inset specular hairlines in
`surfcast.css` / `vomnibar.html` / `help_dialog.html` and panels lean on translucency.

- Glass is only the floating layer above page content (hints, HUD, which-key, find bar,
  Vomnibar panel, help dialog); content on glass uses flat fills, never a second glass
  layer. Tint stays selective (mode HUD, active hint).
- The Vomnibar is an iframe, so its `backdrop-filter` cannot blur the host page —
  simulated translucency is all that exists there. In-page surfaces are Shadow-DOM
  overlays, so their blur is real.
- `prefers-reduced-transparency` / `prefers-contrast: more` drop the blur and veil the
  fills. Those media blocks must stay *before* `forced-colors`: the Firefox
  high-contrast string surgery in `ui_css.ts` assumes `forced-colors` is last.
- No enter animations on `.WK`/`.LH`: both are rebuilt per keystroke.

## Naming: deliberately not renamed

Visible name is Surfcast, but wire/compat identifiers stay: `surfcast://` scheme,
`#SurfcastUI`, `__Surfcast__`, `front/surfcast.css`. Renaming breaks existing mappings,
settings imports, and host-extension injection. Settings exports carry
`"name": "Surfcast"`; legacy `"Surfcast"`/`"Surfcast++"` imports still work.

## Coexisting copy (`dist-chrome/`)

Upstream's `key` in `manifest.json` pins the official Web Store ID, so `dist/` collides
with official Vimium C. `scripts/make-dist-chrome.sh` builds the personal-ID copy
(production rebuild, key stripped, invalid `chrome://` optional entries deleted) and
prints the load-unpacked steps.

## Known limitations

- The `#filtered` Vomnibar mode (Firefox `d` option) intentionally drops the shadow.
- MV2/legacy compat surface is retained pending an explicit Tier-2 decision (raise the
  MinCVer floor, drop the MV2 path) — tracked as issue #1.
