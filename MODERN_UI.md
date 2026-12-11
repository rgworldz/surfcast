# Surfcast — Modern Glass UI

**Surfcast** is a modernized, glass-material fork of Surfcast, in the spirit
of Raycast / Floe launchers: translucent blurred surfaces, floating rounded
panels, pill controls, soft layered shadows and a violet accent — rebuilt on
top of the Surfcast engine (keyboard handling, link hints, omnibar completion,
settings) so every existing command, mapping and option keeps working.
Based on Surfcast by Gong Dahan (Apache-2.0, see `LICENSE.txt`).

Its user-visible name is **Surfcast** everywhere: extension name
(`_locales/*/messages.json` `name`, `short_name` in `manifest.json`), page
titles, Options/popup/help-dialog branding, HUD/log strings, settings-file
exports, and all locales under `_locales/` and `i18n/`.

Deliberately **not** renamed (wire/compatibility identifiers — renaming them
would break existing user mappings, settings files from other extensions, or
injection into host extensions):

- the `surfcast://` URL scheme (`surfcast://options`, `surfcast://status …`),
- external-message fields `from` / id-response `name` (`"Surfcast"`),
- `#SurfcastUI` (legacy DOM id) and `__Surfcast__` (injected getter name),
- internal filenames such as `front/surfcast.css`.

Settings files exported by Surfcast carry `"name": "Surfcast"`; importing
still accepts legacy `"Surfcast"` / `"Surfcast++"` files
(`pages/options_ext.ts`).

## What changed (visual surfaces only)

| Surface | File(s) | Before | Now |
|---|---|---|---|
| Vomnibar (`o`, `O`, `b`, `t`, …) | `front/vomnibar.html`, `front/surfcast.css` (`.Omnibar`), `typings/surfcast.d.ts` (`PixelData`) | Full-width white box, dashed divider, flat blue selection | Centered 832px floating glass launcher: 18px radius, blur + saturation, tight contact shadow, inset search field with focus ring, 52px rows with favicon tiles, pill labels, accent selection, entrance animation |
| Link hints (`f`, `F`, `gf`, …) | `front/surfcast.css` (`.LH`, `.IH`, `.MC`, `.MH`) | Yellow gradient rectangles | Dark glass pills (blurred, white text, soft shadow) matching the HUD/which-key panels; matched prefix characters turn amber (`.MC`), the active candidate flips to a solid amber pill (`.MH`), input-hint overlay uses the violet accent |
| HUD / tips | `front/surfcast.css` (`.HUD`) | Grey tab anchored to bottom edge | Dark glass pill (`blur(16px)`) with 12px radius and deep shadow, readable on any page |
| Find bar (`/`, `n`, `N`) | `front/surfcast.css` (`/*#find*/` section) | White strip, orange selection | Dark glass pill matching the HUD, amber `/` marker and caret, softer amber `::selection` |
| Help dialog (`?`) | `front/help_dialog.html` | Solid white 8px box, grey `<kbd>` | Blurred glass panel, 16px radius, layered shadow, modern key-cap pills; dark variant via `.D` |
| Options / popup | `pages/options.css` (+ `pages/action.html` via shared CSS) | Flat grey panels, 2px radii | Ambient gradient backdrop (light & dark), glass footer bar with `backdrop-filter`, 8–10px radii, violet focus rings, primary Save button, rounded scrollbars, `prefers-reduced-motion` support |
| Frame flash / visual selection | `front/surfcast.css` (`.Flash`, `.Sel`, `.Frame`) | Hard blue/orange box shadows | Accent glow rings with translucent fill |

Dark mode is not a separate theme: the Vomnibar redefines the same CSS
variables under `#dark` (toggled by the existing auto-dark / `dark` vomnibar
style token), in-page surfaces use the existing `.D` class, and Options uses
`prefers-color-scheme` / `html.dark` — exactly as before.

## Design tokens

Vomnibar tokens live on `body` in `front/vomnibar.html` and are redefined in
`<style id="dark">`:

```
--vc-accent        #5e5ce6 (light) / #a5a0ff (dark)
--vc-bg            translucent white/dark gradient
--vc-blur          blur(30px) saturate(1.9)
--vc-ink / --vc-muted
--vc-field / --vc-line / --vc-tile
--vc-sel / --vc-hover / --vc-match
--vc-shadow        tight contact shadow (must fit the 9-12px iframe padding; a large blur would be hard-clipped at the iframe edge)
```

Options tokens are the existing `--vc-*` variables in `pages/options.css`
(values updated in place, names unchanged), so themes built on them survive.

## Geometry contract (do not change one side only)

The Vomnibar iframe size is computed in TypeScript from `PixelData`
(`typings/surfcast.d.ts`), while the same numbers are hard-coded in
`front/vomnibar.html` CSS. They were changed together:

| Constant | Old | New | CSS mirror in `front/vomnibar.html` |
|---|---|---|---|
| `InputBar` | 54 | 60 | `#bar` height 40px + 10px top/bottom padding + 1px border |
| `Item` | 44 | 52 | `.item{height:52px}` (6px pad + 24px title + 16px url + 6px pad) |
| `LastItemDelta` | 46−Item | 26 | `.b{height:78px}` — the last item's extra 24px strip holds footer hints (`.b::after`, text via `--vc-foot` CSS var set in `vomnibar.ts` from runtime OS: `⌘↵` on macOS, `⌃↵` elsewhere); only counted when the list is non-empty, so the empty state is unaffected |
| `MaxWidthInPixel` | 1944 | 832 | `.Omnibar` width in `front/surfcast.css`: `min(80vw + 24px, 832px)` |
| margins / `FrameTop` | 9 / 10 / 24, 64 | unchanged | `html{padding:9px 12px 10px}` in `vomnibar.html` (padding, not body margin, so it cannot collapse at the iframe edge), `.Omnibar{top:64px}` |

Users can still override all sizes in Options → Vomnibar (`vomnibarOptions`
`sizes`); the defaults in `background/settings.ts` are derived from
`PixelData`, so they follow automatically. **Existing installs keep their
stored sizes** — reset the Vomnibar sizes in Options (or reinstall) to get
the new defaults.

## Contracts preserved (the engine depends on these)

Rebuilding the look was deliberately constrained so the TypeScript engine
needs no changes:

* `front/surfcast.css` still starts with `:host{…}`, then the `:host:before/
  :after` rule, then `.R{…all:initial;display:block…}` — `background/ui_css.ts`
  does string surgery (`indexOf("all:")`, `indexOf("display:")`, the
  `#SurfcastUI` prefix path) that assumes this order.
* `.LH{` still exists verbatim as the first link-hint rule and still uses
  `border:0.01px` (DPI patch token) and `box-shadow:0 3px 5px …`.
* No `#id`/attribute/lowercase-class selectors were added to the UI section
  of `surfcast.css` (the legacy non-ShadowDOM path prefix-rewrites
  `\.[A-Z]…` selectors).
* The `/*#find*/` section keeps its exact 3-part line structure:
  line 1 = `::selection` (find `c`), line 2 = selectable-page CSS (find `s`),
  rest = find-bar inner CSS (find `i`) — see `parseFindCSS_` in
  `background/ui_css.ts`.
* `front/vomnibar.html` keeps `data-version="1.73"`, the same element ids
  (`#bar #input #toolbar #toggle-dark #close #list #template`), the same
  `<style id>` set (`high-contrast`, `dark`, `time`, `filtered`) that
  `vomnibar.ts:onStyleUpdate_` enables/disables by token, the `{{…}}`
  template placeholders, and the `.tab/.math/…{d:path(...)}` rules that
  `front/vomnibar.ts` parses for legacy browsers.
* All class names used by the engine (`.R .HM .LH .IH .HUD .HL .UI .Find
  .Flash .Sel .Omnibar .O2 .DLG .PO .D .MC .MH .BH .One`, help-dialog ids,
  options-page ids/classes) are unchanged.

## Customizing

* **Vomnibar style tokens** (Options → Vomnibar styles, unchanged):
  `dark`, `mono-url`, `time`, `absolute-time`, `absolute-num-time`, plus
  `key=value` tokens such as `wheel-speed=`.
* **Theme presets**: tokens `theme-mocha` (Catppuccin Mocha), `theme-latte`
  (Catppuccin Latte), `theme-onedark`, `theme-tokyonight`, `theme-osaka-jade`,
  `theme-nord`, `theme-gruvbox`, `theme-rose-pine` (Dawn/light),
  `theme-kanagawa`, `theme-everforest` (Omarchy palettes), `theme-solarized`
  (yellow), `theme-ayu` (orange), `theme-dracula` (pink) select whole
  `--vc-*` palettes in `front/vomnibar.html` (blocks after `#dark`, so they
  win over `dark` when both are present). Pick via the theme tiles in the
  Appearance pane (INTERFACE group; FIND is functional: Search + Vomnibar).
  In-page surfaces (link hints, HUD, which-key, find bar) follow the same
  theme: `front/surfcast.css` reads `--sc-*` variables (defaults on `:host`)
  and `background/ui_css.ts` appends the active theme's `:host{...}`
  overrides to `innerCSS` on every merge, re-broadcast live when
  `vomnibarOptions` changes. `examples/themes/*.css` kept as palette
  reference.
* **Custom CSS field removed**: Surfcast's Options no longer exposes
  upstream's `userDefinedCss` editor (pane, live-preview binding, and
  onSave cleanup removed from `pages/`). The setting remains in the schema
  and `background/ui_css.ts` still merges it if present in storage/imports,
  but there is no UI to edit it — the built-in glass theme is the look.
* **Sizes**: Options → Vomnibar `sizes` still overrides every metric above.

## Options page: Apple-style sidebar

`pages/options.html`/`options.css` were overhauled to a macOS System
Settings layout (inspired by Floe's settings): fixed glass sidebar with a
**Search settings** field, grouped nav sections (Keys / Find / Interface /
System) with plain-glyph items, and **true category panes** — selecting a
sidebar item shows only that category's rows (plus an About hero pane),
instead of scrolling one bundled page. There is deliberately no
"All Settings" view; sidebar search is the cross-pane path. Rows carry
`data-pane` attributes in the markup (assigned per `<tr>` of `#wrapper`,
with matching pane-head rows); `activatePane_` in `pages/options_wnd.ts`
toggles row visibility, deep links (`#keyMappings`, `#vomnibarOptions`, …)
resolve their pane via `paneOf_` inside the existing `onHash_` flow, and
sidebar search filters rows across panes (clearing restores the pane).
Scoped to `body:not(.dialog-ui)`; the small popup variant keeps the legacy
all-rows layout. Grouped-card styling: fixed table layout with percentage
`<colgroup>` widths (18/53/29 — px/`calc()` widths on `<col>` misresolve in
Chrome when rows are hidden), panel backgrounds per row, hairline
separators, radius on first/last row of each pane. JS normalizes two table
quirks on init: `rowspan` attributes are removed (a span would land on the
next *visible* row when panes hide rows, shifting its cells a column
right and creating a phantom column), and control cells in rows without a
help cell get `colspan=2` so card backgrounds align. All upstream JS hooks
are preserved (`data-model`, `data-i`, `.caption`, `.help-inner`, IDs, the
exclusion `<template>`); other JS additions are the active-section tracker
(All view only), search filtering, About version/browser fill, and the
theme picker. Bottom bar is a flat toolbar: caption meta left, primary
filled Save (dirty) / ghost No changes (clean), Import as a segmented
split-button group (button + chevron select, JS contract unchanged),
Export beside it.

**Theme picker**: tiles in the Appearance pane rewrite the
`theme-*` token inside `vomnibarOptions.styles` (other tokens preserved,
invalid JSON left untouched), fire `input` to dirty the option, and sync
active state on load/manual edits. `Default` tile = no theme token.

Responsive: ≤1180px sidebar narrows to 212px; ≤860px it becomes a top bar
with horizontally scrolling nav, help column hides, footer drops its help
text. Nav labels are hardcoded English (sidebar-only; field labels remain
fully localized via `data-i`).

## Build, load, preview

```sh
npm ci
npm run debug        # gulp local2 -> dist/ (unpacked extension)
# then chrome://extensions -> Developer mode -> Load unpacked -> ./dist
```

(Production builds: `npm run chrome` / `npm run mv3-firefox` as before.)

Visual preview without loading the extension (renders the real
`front/vomnibar.html` CSS in an iframe with mock suggestions, plus HUD /
find / link-hint samples using the real `front/surfcast.css`):

```sh
python3 -m http.server 8000
# open http://localhost:8000/docs/modern-ui-preview.html
#(i) the page has Light/Dark toggle buttons for the Vomnibar mock.
```

## Tested in Chromium browsers

Surfcast was deployed and tested in Chromium-based browsers (headless, fresh
profiles) via `--load-extension`: the service worker + offscreen page start,
Options opens as “Surfcast”, pressing `f` shows link hints,
and pressing `o` opens the glass Vomnibar.

One deployment gotcha: `manifest.json` contains the upstream `key`, which
pins the extension ID to the official Surfcast Web Store ID
(`hfjbmagddngcpeloejdejnfgbamkjaeg`). If official Surfcast is already
installed in the target profile, that ID collides. For a personal build that
should coexist as its own extension, use the prepared `dist-chrome/` copy
(production build with `key`/`update_url` removed; it loads with its own ID,
currently `kmfdpkfblmciffgngodabbnffihimkcg` from that path — note the ID is
derived from the absolute path, so moving the folder changes it and resets
extension storage):

```sh
rm -rf dist .build && npm run rebuild   # production/minified (~1.0MB vs 2.3MB debug)
rm -rf dist-chrome && cp -R dist dist-chrome
rm -rf dist-chrome/.build dist-chrome/MODERN_UI.md dist-chrome/.snapshot.sh
python3 - <<'PY'
import json
p = 'dist-chrome/manifest.json'; m = json.load(open(p))
for k in ('key', 'update_url'): m.pop(k, None)
# Some Chromium browsers reject chrome:// schemes in optional host permissions
for f in ('optional_host_permissions', 'optional_permissions'):
    if m.get(f):
        kept = [x for x in m[f] if not x.startswith('chrome://') and x != 'downloads.shelf']
        if kept: m[f] = kept
        else: del m[f]
json.dump(m, open(p, 'w'), indent=2)
PY
# Browser -> chrome://extensions -> Developer mode
# -> Load unpacked -> select dist-chrome/   (disable official Surfcast first,
#    or both content scripts will fight on every page)
# After replacing dist-chrome/ files, click "Reload" on the Surfcast card in
# chrome://extensions and reload already-open tabs: unpacked extensions cache
# their manifest/content scripts, so stale tabs otherwise mix old and new files.
```

## Configurable leader key + auto-save

`leaderKey` (default `<space>`, Options → Key mappings, synced to content
scripts as `fgCache.L`) prefixes the built-in leader defaults in
`defaultKeyMappings_()`; `leaderKey_()` validates it (one stroke, never
`<esc>`/digit/`-`) and falls back to `<space>`. Explicit user
`map <space>…` lines are unaffected. Changing it re-runs the keyMappings
hook, which republishes the FSM and which-key labels. Options edits
auto-save ~0.7s after the last change (debounced in `createNewOption_`'s
`onUpdated`, via `saveOptions_(skipConfirm=true)`; the Save button and
Ctrl/Cmd+Enter still save immediately, and a failed save stays dirty).

## Which-key leader hints

Pressing a multi-key prefix (e.g. the `<space>` leader, or `g`) shows a
glass which-key popup at the bottom-right listing
the next available keys and their actions — like Neovim’s which-key in the
LazyVim screenshot. Implementation:

- `background/key_mappings.ts` builds a sequence→label dictionary from the
  effective command registry (`keyHintLabels_`: custom mappings + built-in
  defaults; `Vomnibar.activateTabSelection` is labelled from its `keyword=`
  argument, common commands have friendly names, the rest are humanized) and
  broadcasts it with the key FSM (`h` field on `kBgReq.keyFSM`/`init`).
- `content/which_key.ts` renders the panel (`.WK` styles in
  `front/surfcast.css`). Rows are derived from the labels dictionary, **not**
  the FSM child keys: the FSM sent to content is pruned (leaf entries that
  duplicate top-level commands are removed; pending sequences fall back to a
  full-sequence background lookup), so it is incomplete by design.
- `content/key_handler.ts` shows the popup whenever a prefix is pending
  (hidden on execute/cancel via the existing `esc()` path, auto-hides after
  `KeySequenceTimeout`), capped at 14 rows with groups listed last.

Note: a sequence cannot be both a command and a prefix in Surfcast’s FSM
(one overwrites the other, logged as “Inactive suffixes”) — use a dedicated
group key (e.g. `<space>g…`, with `<space>tt`-style double-letter for the
group’s default action if needed).

## Tab groups (`toggleTabGroup`, new command)

`toggleTabGroup [title=…] [color=…]` groups the current tab (title defaults
to the tab’s host minus `www.`, color defaults to purple) or ungroups it if
already grouped. Plumbing, mirroring `togglePinTab`: appended to the
`kBgCmd` enum before `END`, `BgCmdOptions`/`BgCmdInfoMap`/`CmdNameIds`
entries, `Info` array + handler at the end of `set_bgC_` in
`background/all_commands.ts`, `background/tab_commands.ts` implementation
(`Tabs_.group` promise / `Tabs_.ungroup` callback styles differ — vendored
types in `typings/base/base.d.ts` spell both out; `tabGroups` permission was
already in the manifest), `availableCommands_` + which-key label, help
group entry, and an `i18n/{en,zh,zh_TW,fr,sk}/help_dialog.json` description
(the `NormalizedNames` type is keyed to the *zh* help-dialog dict).

**Enum-append warning**: `kBgCmd`/`kFgCmd` are const enums whose values are
also array indices (the `Info` array and `set_bgC_` handlers). New commands
must be appended just before `END` and appended to both arrays in the same
position, or every following command shifts.

The leader profile (`examples/leader-profile.json`, documented in
`examples/README.md`) binds it to `<space>gg` — **not** `<space>tg`: the
same-line `<space>t` already means “all tabs”, and a command+prefix
collision would silently drop one of them.

## Single-match tab jump

`Vomnibar.activateTabSelection keyword="…"` (used by `<leader>v<key>`
site-tab mappings, which the `<leader>vA` recorder saves with
`keyword="<origin>"`) normally opens the tab list pre-filtered by the
keyword. If **exactly one** tab matches (same escaped-regex matching
against URL/title as the tab completer, incognito-filtered like it) and
that tab is not the current one, `showVomnibar` now jumps straight to
it (`selectTab` + window focus) without opening the omnibar. Zero
matches, multiple matches, or only-the-current-tab matches fall through
to the omnibar list unchanged.

Shortcuts recorded during the brief exact-page period were saved as
`map <leader>v<key> focusOrLaunch url="<page>" reuse="reuse-in-cur-wnd"`,
which bypasses `showVomnibar` entirely and always switches straight to
that exact tab — never the omnibar list, however many tabs of the site
are open. `migrateRecorderLines_` rewrites those lines to the site-tabs
form (`keyword="<origin>"`) *before* `populateKeyMap_` parses them, so
the live key FSM uses the migrated form in the same load that persists
the rewrite (`upgradeKeyMappings`); persisting alone left the running
FSM switching until the next service-worker restart. The recorder now
also replaces its own previous line for the same `<leader>v<key>`
sequence in place instead of rejecting it as a conflict with itself.

## Leader-m tab actions (built-in)

The `<leader>m` group is baked into the defaults (leader = configured
`leaderKey`): `mh` `moveTabToFirst`, `ml` `moveTabToLast` (new
`moveTab` aliases with `$count: ±1e6`, clamped in the handler),
`mx` `removeTab` (close current only), `mX` `closeOtherTabs`,
`mL`/`mR` `closeTabsOnLeft/Right`, `mu` `restoreTab` (undo the most
recent close only), `mU` `restoreAllTabs` (`restoreTab` alias with
`{ all: true }`: loops `getRecentlyClosed` restoring only *tabs* whose
`windowId` is the current window — closed windows and other windows'
tabs are skipped, so no new browser window is opened — capped at
500). The 3-stroke builtin exemption in
`populateKeyMap_` (previously only `<leader>vA`) also covers
`<leader>m…`; user mappings still override built-ins.

## Roadmap

- **which-key++**: icons in the hint-label table + a `whichKeyHint`
  on/off setting.
- **Onboarding**: dismissible welcome banner on first install
  (`#installed` hash).
- **Options live preview**: embedded Vomnibar preview with mock
  suggestions in the Appearance/Vomnibar panes.
- **Search engines GUI** and **key-mappings editor upgrades** —
  deliberately deferred (2026-12-10): both stay as power-user code
  editors for now (like VS Code's keybindings.json). A future search
  engines GUI must round-trip the upstream format losslessly
  (aliases, `blank=` fallbacks, continuations, sed keys) behind a
  hidden textarea source of truth, as the Vomnibar GUI does.

## Known limitations

* `backdrop-filter` inside the Vomnibar *iframe* cannot blur the host page
  (the iframe is a separate browsing context); translucency there is a
  simulated glass (alpha gradient over the page showing through the
  transparent iframe). In-page surfaces (HUD, find, hints, help) are
  Shadow-DOM overlays on the host page, so their blur is real.
* The `#filtered` Vomnibar mode (Firefox `d` option) intentionally drops the
  shadow, as before.
* Forced-colors mode disables blur/shadows/radii via the existing media
  queries.
