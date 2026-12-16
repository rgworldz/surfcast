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
- **Themes** — a dozen launcher palettes (Catppuccin, One Dark, Tokyo Night, Nord, Dracula…) picked in Options → Appearance; picking a tile saves instantly. In-page surfaces (link hints, HUD, find bar) follow the theme via CSS variables.
- **Tab groups** — `toggleTabGroup` command groups the current tab (title/color configurable), pinned tabs excluded.
- **Find mode, visual mode, marks, exclusions, per-site key mappings, custom search engines** (`surfcast://` internal pages such as `surfcast://options` typed in the launcher).

## Screenshots

![Surfcast launcher](images/surfcast-launcher.jpg)

*The Surfcast launcher — fuzzy-find tabs, bookmarks, history and URLs in one place (`o`); number badges jump straight to a result.*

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

![Settings page](images/settings-search.jpg)

*Settings — modern looks, auto-saves as you type (no Save button), follows your OS light/dark theme, with themes and a structured key-mapping editor.*

## Install (unpacked, for Chromium-based browsers)

### 1. Prerequisites

You need **Node.js 18 or newer (LTS recommended)** — it includes `npm`, and that is the only tool required to build; all build dependencies are pure JavaScript, so no compiler or native toolchain is needed. **Git** is optional (only if you clone instead of downloading a ZIP).

| OS | Install Node.js (+ Git) |
|---|---|
| macOS | [nodejs.org installer](https://nodejs.org/), or with Homebrew: `brew install node git` |
| Windows | [nodejs.org installer](https://nodejs.org/) (LTS), or `winget install OpenJS.NodeJS.LTS Git.Git` — use PowerShell for the commands below |
| Linux | Debian/Ubuntu: `sudo apt update && sudo apt install -y nodejs npm git` · Fedora: `sudo dnf install -y nodejs npm git` · Arch: `sudo pacman -S nodejs npm git` — if your distro's Node is older than 18, use the nodejs.org installer, NodeSource, or [nvm](https://github.com/nvm-sh/nvm) instead |

Verify with `node --version` and `npm --version`.

### 2. Get the code and build

```sh
git clone https://github.com/rgworldz/surfcast.git
cd surfcast
npm install
npm run build
```

The same commands work on macOS/Linux terminals and in Windows PowerShell. This produces a standard MV3 unpacked build in `dist/`. (Maintainers: the release variant is `npx gulp dist` with the `BUILD_BTypes` / `BUILD_MinCVer` / `BUILD_NeedCommit` environment variables set — in PowerShell, `$env:BUILD_BTypes="1"` etc. See [MODERN_UI.md](MODERN_UI.md) for the glass UI design notes and known limitations.)

### 3. Load unpacked in your browser

1. Open your browser's extensions page and enable **Developer mode**.
2. **Load unpacked** → select the `dist/` folder.
3. After updating files in `dist/`, click **Reload** on the card and hard-refresh already-open tabs.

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

The built-in leader shortcuts (`<leader>o` launcher, `<leader>t` all tabs, `<leader>b` bookmarks, `<leader>H` clear history, `<leader>R` reload all tabs, `<leader>S` settings, `<leader>c` copy screenshot, `<leader>C` region screenshot (drag to select/move/resize with the mouse or trackpad, Enter copies, Shift+Enter saves the file), `<leader>d` delete all marks, `<leader>vA` add-a-site shortcut) use the **Leader key** setting in Options → Key mappings — default `<space>`, changeable to any single key (e.g. `,` or `<c-/>`) with the Leader pill: click it (or its `×`) and press the chord (e.g. Ctrl+Space → `<c-space>`; the pill shows a “Type Shortcut” waiting state until you press it, Esc/`↺` cancels) — edits auto-save. Changing it moves the built-in defaults and re-prefixes your own `map <space>…` lines in Custom key mappings to the new leader. Settings edits **auto-save** shortly after you stop typing (the save shortcut — `⌘⏎` on macOS, `Ctrl+Enter` elsewhere — still saves immediately). Site shortcuts (`<leader>v<key>`, saved by `<leader>vA` on a page): opens that site's tabs — jumps straight to the tab if only one is open, otherwise shows the tab list to choose from. `<leader>m` is the tab-actions group: `mh`/`ml` move the tab to the first/last position, `mx` closes it, `mX` closes all others, `mL`/`mR` close tabs left/right of it, `mu` restores the last closed tab.

[`examples/leader-profile.json`](examples/leader-profile.json) defines a `<space>` leader scheme: `<space>t` all tabs, `<space>o` launcher, `<space>g…` site-tab jumps, `<space>gg` toggle tab group. Import via Options → Import settings — **warning:** import resets every other non-default setting not in the file, so export a backup first. Details in [`examples/README.md`](examples/README.md).

## Settings sync

Options → Advanced → Settings sync: Off or Sync folder. Folder sync keeps `Surfcast/surfcast-settings.json` inside a folder you pick (iCloud Drive, Google Drive for Desktop, Dropbox, …) current; that folder's own client handles the transfer. Pick a dedicated folder without system files (e.g. a new empty folder, created with New Folder in the picker itself) — Chrome's picker rejects folders containing system files, including the iCloud Drive root, so use a subfolder inside it. Surfcast then creates its `Surfcast/` subfolder and settings file inside the folder you picked, by itself. The provider choice is per-device and never written into the sync file or exports; on first connect, if the file already has settings, Surfcast asks before overwriting either side.

## Privacy

Surfcast runs entirely locally: no server, no analytics, no browsing data leaves the browser except settings you explicitly enable sync for. See [PRIVACY-POLICY.md](PRIVACY-POLICY.md).

## License

Apache-2.0 for code from 2023 onwards; MIT for earlier code. See [LICENSE.txt](LICENSE.txt) for the full text and original copyright holders.

> Surfcast is a fork built on open-source code licensed as above.
> Internal pages use the `surfcast://` scheme (typed in the launcher);
> the legacy `vimium://` prefix is still accepted as an alias so older
> bookmarks/settings keep working.
