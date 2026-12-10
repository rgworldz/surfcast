<a name="readme"></a><h2 align="center">
  <img src="icons/icon128.png" width="32" height="32" alt="" />
  <span style="color: #2f508e;">Surf</span><span style="color: #a55e18;">cast</span>
</h2>

> **Surfcast** — keyboard-driven browsing for Chromium-based browsers,
> with a modern glass-material UI (Raycast/Floe-inspired). Open the
> launcher, jump to tabs and pages, follow links, and run commands
> without touching the mouse.

[![Apache-2.0 license](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE.txt)

## Features

- **Glass Vomnibar launcher** — fuzzy-find open tabs, bookmarks, history and URLs from one frosted-glass palette (`o`). Clicking outside dismisses it; `Esc` closes it too.
- **Link hints** — press `f` and type the labels to follow links/buttons, or act on them (copy URL, open in new tab, hover, download…).
- **Leader keys with which-key hints** — multi-key sequences such as a `<space>` leader (see [Leader profile](#leader-key-profile)). Pausing on a prefix shows a glass hint panel listing the next keys and actions.
- **Themes** — a dozen launcher palettes (Catppuccin, One Dark, Tokyo Night, Nord, Dracula, Vaporwave…) picked in Options → Appearance; picking a tile saves instantly. In-page surfaces (link hints, HUD, find bar) follow the theme via CSS variables.
- **Tab groups** — `toggleTabGroup` command groups the current tab (title/color configurable), pinned tabs excluded.
- **Find mode, visual mode, marks, exclusions, per-site key mappings, custom search engines** (`surfcast://` internal pages such as `surfcast://options` typed in the launcher).

## Screenshots

![Vomnibar launcher](images/vomnibar-launcher.jpg)

*The Vomnibar launcher — fuzzy-find tabs, bookmarks, history and URLs from one glass palette (`o`); number badges jump straight to a result.*

**Themes** — a dozen palettes, picked in Settings → Appearance:

<table>
  <tr>
    <td><img src="images/theme-solarized.jpg" alt="Solarized theme"></td>
    <td><img src="images/theme-nord.jpg" alt="Nord theme"></td>
  </tr>
  <tr>
    <td>Solarized</td>
    <td>Nord</td>
  </tr>
  <tr>
    <td><img src="images/theme-gruvbox.jpg" alt="Gruvbox theme"></td>
    <td><img src="images/theme-latte.jpg" alt="Latte theme"></td>
  </tr>
  <tr>
    <td>Gruvbox</td>
    <td>Latte</td>
  </tr>
</table>

![Leader key hints](images/leader-which-key.png)

*Leader keys with which-key hints — pausing on `<space>` lists the next key and its action.*

## Install (unpacked, for Chromium-based browsers)

1. Build (see [Build](#build)) or use the prepared `dist/` copy.
2. Open your browser's extensions page and enable **Developer mode**.
3. **Load unpacked** → select the `dist/` folder.
4. Make sure only **one** Surfcast install is enabled — two installs of the same code will fight over every keypress. If you load it again later, remove the old card first; each install has separate settings storage.
5. After updating files in `dist/`, click **Reload** on the card and hard-refresh (Cmd+R) already-open tabs.

## Usage basics

| Keys | Action |
|------|--------|
| `o` | Open the Vomnibar launcher |
| `t` | Tab selection (all tabs, via `Vomnibar.activateTabSelection`) |
| `f` | Link hints |
| `/` | Find in page |
| `i` | Insert mode (pass keys to the page) |
| `Esc` | Close launcher / cancel mode |
| `?` | Help dialog |

Key mappings are fully customizable in Options → Key mappings (multi-key sequences supported, e.g. `map <space>o Vomnibar.activate`).

## Leader key profile

[`examples/leader-profile.json`](examples/leader-profile.json) defines a `<space>` leader scheme: `<space>t` all tabs, `<space>o` launcher, `<space>g…` site-tab jumps, `<space>gg` toggle tab group. Import via Options → Import settings — **warning:** import resets every other non-default setting not in the file, so export a backup first. Details in [`examples/README.md`](examples/README.md).

## Build

Requires Node.js 17+ and npm.

```sh
npm ci
BUILD_BTypes=1 BUILD_MinCVer=102 BUILD_NeedCommit=1 npx gulp dist   # MV3 Chromium build -> dist/
```

The resulting `dist/` is a standard MV3 unpacked build for Chromium-based browsers — load it as described under [Install](#install-unpacked-for-chromium-based-browsers). See [MODERN_UI.md](MODERN_UI.md) for the redesign notes, design tokens and internal architecture.

## Privacy

Surfcast runs entirely locally: no server, no analytics, no browsing data leaves the browser except settings you explicitly enable sync for. See [PRIVACY-POLICY.md](PRIVACY-POLICY.md).

## License

Apache-2.0 for code from 2023 onwards; MIT for earlier code. See [LICENSE.txt](LICENSE.txt) for the full text and original copyright holders.

> Surfcast is a fork built on open-source code licensed as above.
> Internal pages use the `surfcast://` scheme (typed in the launcher);
> the legacy `vimium://` prefix is still accepted as an alias so older
> bookmarks/settings keep working.
