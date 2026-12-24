# Surfcast examples

## Theme presets (`themes/`)

Pick a theme with the tile picker in Options → Appearance (or add its token to `vomnibarOptions.styles` by hand, e.g.
`"styles": "mono-url theme-mocha"`).

Tokens: `theme-mocha`, `theme-latte` (Catppuccin), `theme-onedark`,
`theme-tokyonight`, `theme-osaka-jade`, `theme-nord`, `theme-gruvbox`,
`theme-gruvbox-light`, `theme-rose-pine` (Dawn/light), `theme-kanagawa`,
`theme-everforest`, `theme-solarized` (yellow), `theme-solarized-light`,
`theme-ayu` (orange), `theme-dracula` (pink), `theme-mahsuri` (blood red),
`theme-retro-82` (navy/amber), `theme-retro-82-light` (cream/charcoal/amber).
The six before Mahsuri use the palettes shipped with Omarchy (Osaka Jade
from `omacom/omarchy-osaka-jade-theme`); Mahsuri mirrors the Scene theme
`rg8/mahsuri`, Retro 82 mirrors the Scene theme `omarchy/retro-82` (dark
variant only — the light variant is derived from the dark palette and
paired with it, so either tile follows the OS within the family). Theme blocks sit after the
built-in `dark` block in
`front/vomnibar.html`, so a theme wins over `dark` when both are present.

In-page surfaces (link hints, HUD, which-key, find bar) follow the selected
theme automatically via CSS variables injected by the background (see
`themeVarsBlock_` in `background/ui_css.ts`). The `*.css` files here mirror
those palettes and are kept for reference.

## Leader-key profile (`leader-profile.json`)

Import via Options → Import settings. The `<space>` leader scheme:

| Keys | Action |
|------|--------|
| `<space>t` | Tab selection (all tabs) |
| `<space>o` | Vomnibar |
| `<space>b` | Bookmarks: lists bookmark folders on open; typed queries also match folders by name or by containing a matching bookmark (shown above the bookmarks, `folder · N bookmarks`); Enter on a folder drills into it (`/path` search), ⌘↵ on macOS / ⌃↵ elsewhere opens all bookmarks in the folder in new tab(s) (the footer hint shows the OS-correct glyph for the selected row) |
| `<space>gA` | Add a site shortcut: on the current site, type a name + Enter to bind it to that site's tabs — one open tab jumps straight there, several open as a list to choose from (saved to Key mappings; already-used keys are rejected with a warning) |
| `<space>S` | Surfcast settings (Options page; also a built-in default) |
| `<space>gg` | Toggle tab group (`toggleTabGroup`, new in Surfcast) |
| `<space>gx` / `gy` / `gi` / `gt` / `gu` / `gm` | Tabs matching X / YouTube / Gemini / Coinglass / Gum / Mindpillar |
| `gox` `goy` `gogi` `got` `gogu` `gomi` | Same sites (original aliases) |

Tab-group title defaults to the tab's host (sans `www.`); use
`toggleTabGroup title="My group" color="blue"` in a mapping to override
(colors: grey, blue, red, yellow, green, pink, purple, cyan, orange;
default purple). Pinned tabs cannot be grouped.

Note: `<space>tg` was considered for tab-group but is impossible alongside
`<space>t` — a sequence cannot be both a command and a prefix in the key
FSM — so `<space>gg` is used instead.

**Warning**: settings import resets every other non-default setting that
is not in the file. Export a backup of your current settings first.
