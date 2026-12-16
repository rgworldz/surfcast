# Surfcast — agent router

Thin pointers only. Behaviour lives in code + tests; enforced rules live in scripts.
Never add dated session-summary or archive files to git — git log + issues are the record
(enforced by `scripts/check-docs.js`).

## Build & verify

- Typecheck: `npm run tsc` · Debug build: `npm run debug` → `dist/`
- Production: `npm run rebuild`; coexisting copy: `scripts/make-dist-chrome.sh` · Keep the shipped extension lightweight, not bloated: no new runtime deps/assets without need; `dist/` ships runtime files only (`_clean_build` drops intermediates).
- Verify (CI runs all gates + rebuild; `--quick` skips rebuild locally): `npm run verify [-- --quick]`
  · Snapshot (git SHA/diff, env, gate results → gitignored `.snapshot/`): `npm run snapshot`
- Major changes: bump `package.json` + `manifest.json` versions together
  (minor for feature sets) → `check-ui-contracts.js` version-sync check.
- Production build is the real gate: `npm run rebuild` (gulp + custom mangler) rejects
  TS the debug `npm run tsc` accepts, e.g. `let`/`const` inside loops captured by a
  closure. Never pipe a build into `| tail` — it hides the exit code.
- After rebuilding: Reload the extension card, then hard-refresh open tabs
  (tabs keep the old content script otherwise).

## Traps (each points at its enforcer or owner)

- `front/surfcast.css` shape (`:host{` first, `.R` all/display order, verbatim `.LH{`,
  3-part `/*#find*/` section, no lowercase/attribute/#id selectors): `ui_css.ts` string
  surgery breaks silently → `check-ui-contracts.js`.
- `PixelData` (typings/surfcast.d.ts) ↔ CSS numbers in `front/vomnibar.html` +
  `front/surfcast.css`: change both sides together → `check-ui-contracts.js`.
- CSS cache: bump `;cN` on `StyleCacheId_` in `background/ui_css.ts` when
  `surfcast.css` changes (MV3 never rebuilds cached `innerCSS` on reload).
- New bg/fg/page commands: append before `END` in `kBgCmd`/`kFgCmd`
  (typings/messages.d.ts) AND at the same index in the `Info` arrays + `set_bgC_`
  handlers; page requests likewise append in `kPgReq` + the `PgReq` map
  (`background/page_messages.d.ts`) and the handler array
  (`background/page_handlers.ts`), or every following command shifts →
  `check-ui-contracts.js` (END-last + counts; index alignment is manual).
- HUD mode tint: `applyHudMode_`/`hudModeClass_` in `content/hud.ts`;
  colours derived per theme in `modeVarsFor_` (`background/ui_css.ts`) — do not hardcode.
- Theme tokens/palettes: `themeVarSets_`/`themeVarsBlock_` in `background/ui_css.ts`;
  user reference in `examples/README.md`.
- Leader defaults: `defaultKeyMappings_()` in `background/key_mappings.ts`;
  built-in bindings are additive over upstream Vimium C (verify with
  `git diff origin/master -- background/key_mappings.ts`). Recorder pill:
  hidden `#leaderKey` input is the source of truth (`leaderKeyFromEvent_` in
  `pages/options_defs.ts`).
- Folder-sync handle: picked-folder handle lives in IndexedDB
  (`surfcast-sync`/`handles`/`folder`), duplicated in `background/sync.ts`
  (`idbHandle_`) and `pages/options_wnd.ts` (`idbFolder_`) — literals must match
  → `check-ui-contracts.js`. (chrome.storage cannot hold handles; the picker
  needs a user gesture, so it lives in Options.)
- Do not rename wire identifiers: `surfcast://`, `#SurfcastUI`, `__Surfcast__`,
  `front/surfcast.css` (see MODERN_UI.md "Naming").

## Docs budget

Tracked markdown ≤700 LOC total, `MODERN_UI.md` ≤120 lines, this file ≤60 lines —
`scripts/check-docs.js`. New facts go into code, types, or a check script, not prose.
User-facing docs that stay: `README.md` (install/usage), `PRIVACY-POLICY.md`,
`LICENSE.txt`, `.github/ISSUE_TEMPLATE/`, `examples/README.md`.
