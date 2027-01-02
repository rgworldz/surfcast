#!/usr/bin/env node
// Mechanical contracts for front/surfcast.css + geometry mirrors, previously prose-only
// in MODERN_UI.md. background/ui_css.ts does string surgery on this CSS; breaking these
// invariants silently corrupts the injected UI. Run: node scripts/check-ui-contracts.js
"use strict";
const fs = require("fs");
let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : " -- " + detail}`);
  if (!ok) { failures++; }
};
const read = (p) => fs.readFileSync(p, "utf8");
const css = read("front/surfcast.css");
const uiCss = read("background/ui_css.ts");
const surfcastDts = read("typings/surfcast.d.ts");
const vomnibarHtml = read("front/vomnibar.html");
const messagesDts = read("typings/messages.d.ts");

const findAt = css.indexOf("/*#find*/");
const ui = findAt >= 0 ? css.slice(0, findAt) : css;
const find = findAt >= 0 ? css.slice(findAt + "/*#find*/".length).trim() : "";
const findLines = find.split("\n");

check("css starts with :host{", css.startsWith(":host{"), "ui_css.ts string surgery assumes this");
const rAt = ui.indexOf(".R{");
const rSeg = rAt >= 0 ? ui.slice(rAt, ui.indexOf("}", rAt)) : "";
check(".R keeps all:initial before display:block",
    rSeg.includes("all:initial") && rSeg.indexOf("all:") < rSeg.indexOf("display:"),
    rSeg.slice(0, 80));
const lhAt = ui.indexOf(".LH{");
const lhSeg = lhAt >= 0 ? ui.slice(lhAt, ui.indexOf("}", lhAt)) : "";
check(".LH first rule verbatim (0.01px DPI token + shadow)",
    lhSeg.includes("border:0.01px") && lhSeg.includes("box-shadow:0 3px"), lhSeg.slice(0, 80));
check("find section line 1 is ::selection", /^\s*::selection/.test(findLines[0] || ""), findLines[0]);
check("find section line 2 is the selectable-page rule",
    (findLines[1] || "").includes("user-select: auto"), findLines[1]);
check("find section rest contains the find-input rule (#i caret)",
    find.includes("#i{caret-color:"), "parseFindCSS_ expects a 3-part find section");
check("ui section has no lowercase-class selectors", !/^\.[a-z]/m.test(ui), "legacy prefix-rewrite breaks on these");
check("ui section has no attribute selectors", !ui.includes("["), "legacy prefix-rewrite breaks on these");
check("ui section has no lowercase #id selectors", !/^#[a-z]/m.test(ui), "legacy prefix-rewrite breaks on these");
check("Liquid Glass a11y media precede forced-colors (FF HC string surgery keeps forced-colors last)",
    ui.indexOf("prefers-reduced-transparency:reduce") > 0
    && ui.indexOf("prefers-reduced-transparency:reduce") < ui.indexOf("@media(forced-colors:active)")
    && ui.indexOf("prefers-contrast:more") > 0
    && ui.indexOf("prefers-contrast:more") < ui.indexOf("@media(forced-colors:active)"),
    "surfcast.css media order vs ui_css.ts Firefox forced-colors path");
check("find container HUD pill suppressed (single .r pill, no duplicate outline)",
    ui.includes(".HUD:has(>.Find):after{background:transparent")
    && ui.indexOf(".HUD:has(>.Find)") > ui.indexOf("prefers-contrast:more")
    && ui.indexOf(".HUD:has(>.Find)") < ui.indexOf("@media(forced-colors:active)"),
    "surfcast.css .HUD:has(>.Find):after placement");
check("Vomnibar + find bar honour reduced transparency/contrast",
    vomnibarHtml.includes("prefers-reduced-transparency") && css.includes("prefers-reduced-transparency:reduce){.r{")
    && (css.match(/\.LH\.MH\{background:linear-gradient\(var\(--sc-active-a\)/g) || []).length >= 2,
    "vomnibar.html + surfcast.css find section + active-hint veil exemption");

const pixel = (name) => {
  const m = surfcastDts.match(new RegExp(name + "\\s*=\\s*(\\d+)"));
  return m ? +m[1] : null;
};
const cssNum = (re) => {
  const m = ui.match(re);
  return m ? +m[1] : null;
};
check("PixelData.Item mirrors .item height",
    pixel("Item") !== null && pixel("Item") === +((vomnibarHtml.match(/\.item\{[^}]*height:(\d+)px/) || [])[1] || -1),
    "front/vomnibar.html vs typings/surfcast.d.ts");
check("Leader popup and Help Dialog share Vomnibar Liquid Glass (blur(28px), sheen, 78% translucent base, 18px, catchlight .24)",
    (() => { const wk = (ui.match(/^\.WK\{[^}]*\}/m) || [""])[0];
      const hd = read("front/help_dialog.html");
      const hdRule = (hd.match(/^#HDlg \{[\s\S]*?\n\}/m) || [""])[0];
      return wk.includes("linear-gradient(180deg,rgba(255,255,255,.10),transparent 45%,rgba(0,0,0,.10) 100%),color-mix(in srgb,var(--sc-panel-bg) 78%,transparent)")
        && wk.includes("backdrop-filter:blur(28px) saturate(180%)") && wk.includes("-webkit-backdrop-filter:blur(28px) saturate(180%)")
        && wk.includes("border:1px solid rgba(255,255,255,.14)") && wk.includes("border-radius:18px")
        && wk.includes("box-shadow:inset 0 1px 0 rgba(255,255,255,.24)") && !wk.includes("0 24px 60px")
        && !wk.includes("clip-path") && !wk.includes("drop-shadow")
        && hdRule.includes("linear-gradient(180deg, rgba(255,255,255,.10), transparent 45%, rgba(0,0,0,.10) 100%)")
        && hdRule.includes("color-mix(in srgb, var(--sc-panel-bg,") && hdRule.includes(") 78%, transparent)")
        && hdRule.includes("backdrop-filter: blur(28px) saturate(180%)") && hdRule.includes("-webkit-backdrop-filter: blur(28px) saturate(180%)")
        && hdRule.includes("border-radius: 18px") && hdRule.includes("box-shadow: inset 0 1px 0 rgba(255,255,255,.24)")
        && hd.includes(".H:not(.D)>#HDlg") && hd.includes(") 68%, transparent)")
        && !hd.includes("0 24px 60px") && !hd.includes("clip-path") && !hd.includes("drop-shadow"); })(),
    "front/surfcast.css .WK + front/help_dialog.html #HDlg: no opaque navy, no outer shadow, no clip-path/filter");
check("Glass keycaps use fg 8% fill + 1px rim + inset .18 + accent text; filter is a recessed well",
    (() => { const hd = read("front/help_dialog.html");
      const wk = (ui.match(/^\.WKK\{[^}]*\}/m) || [""])[0];
      const key = (hd.match(/^\.HelpKey \{[\s\S]*?\n\}/m) || [""])[0];
      const dkey = (hd.match(/^\.D \.HelpKey \{[\s\S]*?\n\}/m) || [""])[0];
      const filt = (hd.match(/^#helpFilter \{[\s\S]*?\n\}/m) || [""])[0];
      const foc = (hd.match(/^#helpFilter:focus \{[\s\S]*?\n\}/m) || [""])[0];
      return wk.includes("background:color-mix(in srgb,var(--sc-panel-ink) 8%,transparent)")
        && wk.includes("border:1px solid rgba(255,255,255,.14)") && wk.includes("border-radius:8px")
        && wk.includes("box-shadow:inset 0 1px 0 rgba(255,255,255,.18)") && wk.includes("color:var(--sc-wk-key)") && !wk.includes("currentColor")
        && key.includes("background: color-mix(in srgb, var(--sc-panel-ink, #1c1c22) 8%, transparent)")
        && key.includes("border: 1px solid rgba(255,255,255,.14)") && key.includes("border-radius: 8px")
        && key.includes("box-shadow: inset 0 1px 0 rgba(255,255,255,.18)") && key.includes("color: var(--sc-wk-key, #b06f0a)")
        && dkey.includes("color: var(--sc-wk-key, #ffd964)")
        && filt.includes("background: color-mix(in srgb, var(--sc-panel-bg, rgba(28,28,34,.68)) 35%, rgba(0,0,0,.20))")
        && filt.includes("box-shadow: inset 0 1px 2px rgba(0,0,0,.30)")
        && foc.includes("outline: none") && foc.includes("0 0 0 2px color-mix(in srgb, var(--sc-wk-title, #5e5ce6) 35%, transparent)")
        && !hd.includes("border-bottom: 2px solid"); })(),
    "front/surfcast.css .WKK + front/help_dialog.html .HelpKey/#helpFilter");
check("Vomnibar glass base is theme-tinted (color-mix of --vc-bg-solid, no neutral hardcode) and .Omnibar carries the rounding",
    !vomnibarHtml.includes("clip-path") && !vomnibarHtml.includes("drop-shadow")
    && !/(^|[;\n])\s*filter:/m.test(vomnibarHtml) && !/(^|[;\n])\s*-webkit-filter:/m.test(vomnibarHtml)
    && !vomnibarHtml.includes("--vc-bg:rgba(16,16,20,.58)")
    && /^html\{[^}]*background-image:linear-gradient\(rgba\(0,0,0,0\),rgba\(0,0,0,0\)\);/m.test(vomnibarHtml)
    && /--vc-blur:blur\(20px\) saturate\(180%\);/.test(vomnibarHtml)
    && !vomnibarHtml.includes("--vc-shadow") && !/^\tbody\{[^}]*box-shadow:/m.test(vomnibarHtml)
    && /^body\{[^}]*border:1px solid var\(--vc-border\);[^}]*border-radius:14px;/m.test(vomnibarHtml)
    && !/^body\{[^}]*border-top:/m.test(vomnibarHtml)
    && !/^body\{[^}]*box-shadow:/m.test(vomnibarHtml)
    && (vomnibarHtml.match(/^\t--vc-border:/gm) || []).length === 20
    && !vomnibarHtml.includes("box-shadow:inset 0 1px 0 rgba(255,255,255,.10)")
        && (vomnibarHtml.match(/--vc-bg:color-mix\(in srgb,var\(--vc-bg-solid\) 78%,transparent\);/g) || []).length === 20
    && /^\.Omnibar\{[^}]*background:transparent;border:none;border-radius:18px;[^}]*overflow:hidden;/m.test(ui)
    && !/^\.Omnibar\{[^}]*box-shadow/m.test(ui)
    && !/^\.Omnibar\{[^}]*clip-path/m.test(ui),
    "front/vomnibar.html all 19 --vc-bg blocks derive from --vc-bg-solid (78% dark + light) + .Omnibar rounding");
check("PixelData.MaxWidthInPixel mirrors .Omnibar width",
    pixel("MaxWidthInPixel") !== null && cssNum(/\.Omnibar\{[^}]*width:min\(80vw \+ 24px,(\d+)px/) === pixel("MaxWidthInPixel"),
    "front/surfcast.css vs typings/surfcast.d.ts");
check("PixelData.InputBar mirrors #bar height+padding (40+12+12)",
    pixel("InputBar") === 64 && /#bar\{[^}]*height:40px/.test(vomnibarHtml) && /#bar\{[^}]*padding:12px 18px/.test(vomnibarHtml), "front/vomnibar.html");
check("#input has no bottom divider line and carries the pre-type placeholder hint",
    (() => { const inputRule = (vomnibarHtml.match(/^#input\{[^}]*\}/m) || [""])[0]
        , focusRule = (vomnibarHtml.match(/^#input:focus\{[^}]*\}/m) || [""])[0]
        , phRule = (vomnibarHtml.match(/^#input::placeholder\{[^}]*\}/m) || [""])[0];
      return inputRule.includes("border:0") && !inputRule.includes("border-bottom")
        && !focusRule.includes("border-bottom-color") && !focusRule.includes("0 1px 0 0")
        && phRule.includes("color:var(--vc-muted)") && phRule.includes("opacity:1")
        && !vomnibarHtml.includes("body.dark #input")
        && !inputRule.includes("data:image/svg+xml")
        && /^#leadIcon\{[^}]*align-items:center[^}]*color:var\(--vc-muted\)/m.test(vomnibarHtml)
        && /#leadIcon \.btn_svg\{[^}]*height:20px;width:20px/m.test(vomnibarHtml)
        && /id="leadIcon"[^>]*aria-hidden="true"/.test(vomnibarHtml)
        && /<span id="leadIcon"[\s\S]*?<\/span>\s*<input[^>]*id="input"/.test(vomnibarHtml)
        && /<input[^>]*id="input"[^>]*placeholder="Search or type URL…"/.test(vomnibarHtml)
        && (read("front/vomnibar.ts").match(/a\.input_ && \(a\.input_\.placeholder = a\.mode_\.o === "bookm"/g) || []).length === 2
        && read("front/vomnibar.ts").includes('a.mode_.o === "tab" ? "Search tab or switch to tab…" : "Search or type URL…"')
        && read("front/vomnibar.ts").includes('a.input_ && (a.input_.placeholder = "Search or type URL…")'); })(),
    "front/vomnibar.html #input + front/vomnibar.ts activate_/reset_/onHidden_ (no divider; bookm/tab placeholders, null-guarded)");
check("shortcut hints live only in the bottom footer as plain inline text (no pill/keycap badges)",
    (() => { const v = read("front/vomnibar.ts");
      const foot = (vomnibarHtml.match(/^\.b>#foot\{[^}]*\}/m) || [""])[0];
      const kbd = (vomnibarHtml.match(/^#foot kbd\{[^}]*\}/m) || [""])[0];
      return !vomnibarHtml.includes('id="hint"') && !/#hint\{/.test(vomnibarHtml)
        && !v.includes("hintEl.hidden") && !v.includes('id="hint"')
        && v.includes(".b > #foot") && vomnibarHtml.includes('id="foot"')
        && foot.includes("color:var(--vc-muted)") && foot.includes("font-weight:400")
        && !foot.includes("background") && !foot.includes("border") && !foot.includes("border-radius")
        && kbd.includes("color:var(--vc-ink)") && kbd.includes("font-weight:700")
        && !kbd.includes("background") && !kbd.includes("border") && !kbd.includes("border-radius") && !kbd.includes("box-shadow") && !kbd.includes("padding"); })(),
    "front/vomnibar.ts footHint_ + front/vomnibar.html .b>#foot/#foot kbd (plain text, no badges)");

for (const enumName of ["kBgCmd", "kFgCmd"]) {
  const m = messagesDts.match(new RegExp("declare const enum " + enumName + " \\{([^}]+)\\}"));
  const members = m ? m[1].split(",").map(s => s.trim()).filter(Boolean)
      .flatMap(s => s.split("\n").map(x => x.trim())).filter(s => /^[A-Za-z_]/.test(s)) : [];
  const names = members.map(s => s.split(/\s+/)[0]).filter(s => s !== "ENDS");
  check(enumName + " END is last (append-only enums)", names[names.length - 1] === "END",
      "last members: " + names.slice(-3).join(","));
}
check("mono stacks lead with JetBrainsMono Nerd Font + Symbols Nerd Font fallback",
    (() => {
        const nerdLead = /font-family:\s*"JetBrainsMono Nerd Font"\s*,\s*"Symbols Nerd Font"/g
        const count = (p) => (read(p).match(nerdLead) || []).length
        // Negative scan over every .css/.html under front/, pages/, content/ — not just
        // the five known files — so a 6th file with a leading-Menlo stack fails too.
        const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
            e.isDirectory() ? walk(dir + "/" + e.name)
            : /\.(css|html)$/.test(e.name) ? [dir + "/" + e.name] : [])
        const anyLeadingSystemMono = walk("front").concat(walk("pages"), walk("content"))
            .some((p) => /font-family:\s*(Menlo|ui-monospace)/.test(read(p)))
        return count("front/surfcast.css") === 1 && count("front/vomnibar.html") === 1
            && count("front/help_dialog.html") === 1 && count("pages/options.css") === 7
            && count("pages/action.html") === 1 && !anyLeadingSystemMono;
    })(),
    "front/surfcast.css (.WKK) + front/vomnibar.html (.mono-url) + front/help_dialog.html (.HelpKeys) + pages/options.css (7 stacks) + pages/action.html (#helpText kbd): Nerd Font first, system mono fallback after");
check("StyleCacheId_ carries a ;cN epoch", /";c\d+"/.test(uiCss) || /;c\d+"/.test(uiCss),
    "bump cN when surfcast.css changes or storage-cached innerCSS goes stale");
const epoch = (uiCss.match(/";c(\d+)"/) || [])[1];
check("StyleCacheId_ epoch >= c5 (no regression to a stale-cache era)",
    epoch !== undefined && +epoch >= 5, "found ;c" + epoch);
const verifySrc = read("scripts/verify.js");
const pkgScripts = (JSON.parse(read("package.json")).scripts || {});
check("CI runs full verify including the production rebuild; harness runs tests and typecheck",
    ["scripts/check-ui-contracts.js", "scripts/check-docs.js", "tests/unit/leader-key-recorder.js"]
      .every(s => verifySrc.includes(s))
    && verifySrc.includes('"tsc"') && verifySrc.includes('"rebuild"') && verifySrc.includes("--quick")
    && /^\s*- run: npm run verify *$/m.test(read(".github/workflows/check.yml"))
    && pkgScripts.verify === "node scripts/verify.js"
    && pkgScripts.snapshot === "node scripts/snapshot.js",
    "CI must use npm run verify without --quick; check scripts/verify.js and package.json wiring");
check("version fields in sync (package.json == manifest.json version/version_name)",
    (() => {
      const v = JSON.parse(read("package.json")).version;
      const m = JSON.parse(read("manifest.json"));
      return /^\d+\.\d+\.\d+$/.test(v) && m.version === v && m.version_name === v;
    })(),
    "bump package.json + manifest.json together on major changes (AGENTS.md Build & verify)");
check("store description (every _locales/*/messages.json) fits the Web Store 132-char limit",
    (() => {
      const dir = "_locales";
      return fs.readdirSync(dir).filter(d => fs.statSync(dir + "/" + d).isDirectory())
        .every(d => (JSON.parse(read(dir + "/" + d + "/messages.json")).description.message || "").length <= 132);
    })(),
    "CWS upload rejects a description over 132 characters (manifest description is __MSG_description__)");
check("manifest has no unrecognized keys (keywords is a Web Store dashboard field, not a manifest field)",
    (() => { const m = JSON.parse(read("manifest.json")); return !("keywords" in m); })(),
    "manifest.json: Chrome warns 'Unrecognized manifest key keywords'; store keywords belong in the Web Store listing, package.json keywords are the npm-side metadata");
check("manifest declares no unused permissions (notifications, favicon, downloads.shelf, topSites)",
    (() => {
      const m = JSON.parse(read("manifest.json")), v2 = JSON.parse(read("manifest.v2.json"));
      const all = [...(m.permissions || []), ...(m.optional_permissions || []),
        ...((v2["permissions[]"] || []).concat(v2["optional_permissions[]"] || []).filter(p => !p.startsWith("-")))];
      return all.every(p => !["notifications", "favicon", "downloads.shelf", "topSites"].includes(p));
    })(),
    "Web Store rejects unused permissions: keep notifications, favicon, downloads.shelf and topSites out of the manifests unless the code calls them");
check("new-tab launcher is search-only: gear button in the toolbar, no dial, no quick launches, no topSites; Esc exits to the default new-tab page",
    (() => {
      const m = JSON.parse(read("manifest.json")), v2 = JSON.parse(read("manifest.v2.json")),
          v = read("front/vomnibar.ts"), h = read("front/vomnibar.html");
      const hideAt = v.indexOf("if (a.topLevel_ && !a.doEnter_) {");
      return !(m.permissions || []).includes("topSites")
        && !(v2["permissions[]"] || []).includes("topSites")
        && !read("gulpfile.js").includes("topSites")
        && !v.includes("initDial_") && !v.includes("dialMap_") && !v.includes("parseQuickLaunch_")
        && !v.includes("topSites") && !v.includes("quickLaunch")
        && v.includes("syncModeHint_")
        && !h.includes('id="dial"') && !h.includes('id="modes"') && !h.includes('id="launcherFoot"')
        && !read("background/settings.ts").includes("quickLaunch")
        && !read("background/index.d.ts").includes("quickLaunch")
        && !read("pages/options.html").includes("quickLaunch")
        && !read("pages/options_wnd.ts").includes("quickLaunch")
        && !read("pages/options.css").includes("ql-row")
        /* Esc / close must leave the launcher (background navigates to
           chrome://new-tab-page); staying put read as "Esc is broken". */
        && hideAt >= 0 && v.slice(hideAt, hideAt + 260).includes("nt: true")
        && !v.slice(hideAt, hideAt + 260).includes('el.value = ""')
        /* onStyleUpdate_ rebuilds body.className from scratch; without the
           top-level re-add, body.top-level-gated gear stays hidden from the
           first omni_init onward. */
        && v.includes('Vomnibar_.topLevel_ && (newClassName += " top-level")')
        /* Self-activation passes no engines; empty mode_.e gates every
           background engine out, so the empty query paints nothing. */
        && v.includes("if (a.topLevel_ && !a.mode_.e) { a.mode_.e = SugType2.Full }")
        && v.includes("engines: CompletersNS.SugType.Full")
        /* Gear in the toolbar (next to close, hidden until top-level) opens
           Surfcast settings; wired in init_() like #close. The CSS gate
           (not just the element) is pinned: without it the gear shows on
           every vomnibar instance. */
        && h.includes('id="settings"') && h.includes('id="settings" title="Surfcast settings" hidden')
        && h.includes("#settings{display:none;}") && h.includes("body.top-level #settings{display:inline-flex;}")
        && v.includes('(document.getElementById("settings") as HTMLElement).onclick')
        && v.includes("chrome.runtime.openOptionsPage");
    })(),
    "front/vomnibar.ts/html: no dial/quickLaunch/topSites, gear #settings wired in init_() + top-level class preserved in onStyleUpdate_ + Full engines default + Esc exits via nt");
check("homepage_url present and matches the HomePage_ default; wiki/help redirects are absolute upstream (surfcast://home and surfcast://wiki/* docs links)",
    (() => {
      const hp = JSON.parse(read("manifest.json")).homepage_url || "";
      return /^https?:\/\/[^/\s]+/.test(hp) && read("background/store.ts").includes(`HomePage_: "${hp}"`)
        && read("background/normalize_urls.ts").includes("https://github.com/gdh1995/vimium-c/wiki");
    })(),
    "manifest.json homepage_url feeds CONST_.HomePage_ (background/settings.ts); without it surfcast://home links resolve to a bogus extension-relative path (ERR_FILE_NOT_FOUND). The fork wiki is empty, so wiki/help redirects must stay absolute upstream URLs");
check("“Remap keys and commands” opens the help popup, not an external page (remapCommandsHelp wired to showHelp)",
    read("pages/options.html").includes('id="remapCommandsHelp"')
    && !read("pages/options.html").includes("surfcast://home#custom-key-mappings")
    && read("pages/options_ext.ts").includes('("#remapCommandsHelp").onclick = showHelp'),
    "pages/options.html #remapCommandsHelp (data-delay) + pages/options_ext.ts onclick=showHelp must open the help dialog like #showCommands");
check("which-key label for goToRoot reads “Go To Root/Homepage” (hintLabelsPretty_ override)",
    read("background/key_mappings.ts").includes('"goToRoot": "Go To Root/Homepage"'),
    "background/key_mappings.ts hintLabelsPretty_ must override the humanized “Go To Root” fallback for goToRoot");
check("Marks.list command shows available marks (registry mode=list + enumeration + panel)",
    read("background/key_mappings.ts").includes('"Marks.list"')
    && read("background/tools.ts").includes("list_ (this: void, url: string, incognito: boolean)")
    && read("content/marks.ts").includes("showMarksList_")
    && read("content/which_key.ts").includes("showListPanel"),
    "Marks.list must alias marksActivate with mode:list, enumerate Marks_.list_() in background/tools.ts, and render via showListPanel in content");
check("Marks.activate goto/create prompts show available mark keys in the panel (bg attaches list, content renders it)",
    read("background/frame_commands.ts").includes("options.list = Marks_.list_")
    && read("content/marks.ts").includes("options.a === kMarkAction.goto || options.a === kMarkAction.create"),
    "background/frame_commands.ts marksActivate_ must attach Marks_.list_() for the goto/create prompts; content/marks.ts activate() must showListPanel(entries) instead of the bare HUD when marks exist");
check("captureTab copy is bound to <leader>c and region screenshot to <leader>C in the built-in defaults; no <leader>s download binding (leader which-key box)",
    !read("background/key_mappings.ts").includes("${leader}s")
    && read("background/key_mappings.ts").includes("${leaderKey_()}c")
    && read("background/key_mappings.ts").includes('safer_({ copy: true })')
    && read("background/key_mappings.ts").includes("${leaderKey_()}C")
    && read("background/key_mappings.ts").includes("safer_({ copy: true, region: true })")
    && read("background/frame_commands.ts").includes("kFgCmd.captureRegion")
    && read("content/screenshot.ts").includes("activate_")
    && read("content/commands.ts").includes("kFgCmd.captureRegion"),
    "background/key_mappings.ts parseKeyMappings_ must register `${leader}c` as captureTab {copy:true} and `${leader}C` as captureTab {copy:true, region:true} programmatically (option tokens in the paired defaults string break the key/command stride), background/frame_commands.ts must forward region captures as kFgCmd.captureRegion, and defaultKeyMappings_ must not bind `${leader}s` to captureTab");
check("recent-sessions completions skip closed tabs without a URL (getRecentSessions_ guard)",
    (() => { const s = read("background/browsing_data_manager.ts");
      const at = s.indexOf("getRecentSessions_");
      return at >= 0 && s.slice(at, at + 4000).includes("if (!url) { continue }")
        && s.includes("if (!a || a.length >= 400"); })(),
    "background/browsing_data_manager.ts getRecentSessions_ must skip session entries whose tab url is undefined (no tabs permission), otherwise Vomnibar history completions crash in UrlDecoder_.decodeURL_ and the launcher never renders");
check("live searchUrl change refreshes the default engine",
    read("background/settings.ts").includes('map.get("~") === cur'),
    "background/settings.ts searchUrl hook must detect when parseSearchEngines_ skipped '~' and rebuild via the searchEngines hook (live engine switch otherwise keeps the old default)");
check("<leader>d deletes all marks (Marks.clearAll registered programmatically at the leader root)",
    read("background/key_mappings.ts").includes("${leaderKey_()}d")
    && read("background/key_mappings.ts").includes('"Marks.clearAll"')
    && read("background/all_commands.ts").includes("Marks_.clear_(localUrl, true)"),
    "background/key_mappings.ts parseKeyMappings_ must register `${leader}d` as Marks.clearAll and background/all_commands.ts clearMarks must clear local(this site)+global together");
check("site recorder saves the whole exact page URL and no origin migration rewrites it (focusOrLaunch form)",
    read("background/request_handlers.ts").includes('focusOrLaunch url="${pageUrl}"')
    && read("background/all_commands.ts").includes("pageUrl = url")
    && !read("background/key_mappings.ts").includes("migrateRecorderLines_"),
    "background/request_handlers.ts recorder must save `focusOrLaunch url=\"<full page URL>\" reuse=\"reuse-in-cur-wnd\"`, background/all_commands.ts must resolve the full tab URL, and background/key_mappings.ts must not migrate recorder lines back to the origin");
check("filter-mode hint labels derive from link text (assignTextLabels_ in hint_filters)",
    read("content/hint_filters.ts").includes("assignTextLabels_"),
    "content/hint_filters.ts initFilterEngine must assign text-derived labels in filter mode");
check("text labels stay short and are typed label-first (home-row suffix + labelSeq_ in hint_filters)",
    (() => { const s = read("content/hint_filters.ts");
      return s.includes("kLabelSuffix") && s.includes("labelSeq_") && s.includes("labelDead_"); })(),
    "assignTextLabels_ must cap labels at stem+home-row suffix (never extend into link text) and matchHintsByKey must narrow by label prefix with dead-end fall-back to text filtering");
check("dist build stays lightweight (_clean_build drops transpiled intermediates from dist/)",
    read("gulpfile.js").includes("_clean_build") && read("gulpfile.js").includes('cleanByPath([".build/**"'),
    "gulpfile.js dist task must end with _clean_build so Chrome doesn't count dist/.build toward extension size");

// Light/dark theming: a theme's in-page palette (index 19 = hudBg) and its
// Vomnibar color-scheme must agree, or the D class and the palette disagree.
// The Default palette has no theme token, so it ships both variants.
const colorVals = (s) => (s.match(/#[\da-f]{3,8}\b|rgba?\([^)]*\)/gi) || []);
const luminance = (color) => {
  const hex = /^#([\da-f]{3,8})$/i.exec(color || "");
  const rgb = /rgba?\((\d+),(\d+),(\d+)/.exec(color || "");
  let r, g, b;
  if (hex) {
    let h = hex[1];
    h.length <= 4 && (h = h.split("").map(c => c + c).join(""));
    r = parseInt(h.slice(0, 2), 16); g = parseInt(h.slice(2, 4), 16); b = parseInt(h.slice(4, 6), 16);
  } else if (rgb) {
    r = +rgb[1]; g = +rgb[2]; b = +rgb[3];
  } else {
    return null;
  }
  return (r * 299 + g * 587 + b * 114) / 255000;
};
const themeSetAt = uiCss.indexOf("const themeVarSets_");
const themeSetBlock = themeSetAt >= 0 ? uiCss.slice(themeSetAt, uiCss.indexOf("const themeVarNames_", themeSetAt)) : "";
const themePalettes = {};
for (const m of themeSetBlock.matchAll(/"([^"]+)":\s*\[([^\]]*)\]/g)) {
  themePalettes[m[1]] = colorVals(m[2]);
}
const vomnibarSchemes = {};
for (const m of vomnibarHtml.matchAll(/<style id="(theme-[a-z0-9-]+)">([\s\S]*?)<\/style>/g)) {
  const scheme = (m[2].match(/color-scheme:(dark|light)/) || [])[1];
  scheme && (vomnibarSchemes[m[1]] = scheme);
}
const themeMismatches = Object.keys(themePalettes).filter((t) => {
  const lum = luminance(themePalettes[t][19]);
  return lum === null || !vomnibarSchemes[t] || (vomnibarSchemes[t] === "light") !== (lum > .6);
});
check("in-page theme lightness matches the Vomnibar color-scheme (light theme => light D class)",
    Object.keys(themePalettes).length >= 10 && themeMismatches.length === 0,
    "mismatched: " + themeMismatches.join(", ") + " (ui_css.ts hudBg vs front/vomnibar.html color-scheme)");
const defaultVals = (name) => {
  const at = uiCss.indexOf("const " + name);
  const line = at >= 0 ? uiCss.slice(at, uiCss.indexOf("\n", at)) : "";
  return colorVals(line);
};
const lightVals = defaultVals("defaultLightVals_"), darkVals = defaultVals("defaultDarkVals_");
check("Light Vomnibar blocks use a dark-ink selection fill (white .12 is invisible on a light panel)",
    (() => { const blocks = [...vomnibarHtml.matchAll(/<style(?: id="([^"]+)")?>([\s\S]*?)<\/style>/g)];
      const inkFill = "--vc-sel:color-mix(in srgb,var(--vc-ink) 14%,transparent)";
      const whiteFill = "--vc-sel:rgba(255,255,255,.12)";
      for (const [, id, body] of blocks) {
        if (!body.includes("--vc-sel:")) { continue }
        const light = !!id && body.includes("color-scheme:light") || !id;
        if (light && !body.includes(inkFill)) { return false }
        if (!light && !body.includes(whiteFill)) { return false }
      }
      return (vomnibarHtml.match(/--vc-sel:color-mix\(in srgb,var\(--vc-ink\) 14%,transparent\);/g) || []).length === 6
        && (vomnibarHtml.match(/--vc-sel:rgba\(255,255,255,\.12\);/g) || []).length === 14; })(),
    "front/vomnibar.html: base + 5 light themes derive --vc-sel from --vc-ink; 14 dark blocks keep the white veil");
check("Default palette ships both light and dark variants (25 tokens, contrasting hudBg)",
    lightVals.length === 25 && darkVals.length === 25
    && (luminance(lightVals[19]) || 0) > .6 && (luminance(darkVals[19]) || 1) <= .6,
    `light: ${lightVals.length} tokens, dark: ${darkVals.length} tokens`);
check("Default palette and D class follow the effective (theme or auto) mode",
    uiCss.includes("dark ? defaultDarkVals_ : defaultLightVals_")
    && /setMediaState_[\s\S]*?themeLight_\(\)[\s\S]*?reloadCSS_\(MergeAction\.rebuildAndBroadcast\)/.test(uiCss),
    "background/ui_css.ts themeVarsBlock_ + setMediaState_");
check("paired theme families follow the OS within the family (ui_css resolution + Options highlight)",
    uiCss.includes("themePairs_") && uiCss.includes("pairedThemeToken_")
    && read("pages/options_wnd.ts").includes("pairedDark_"),
    "background/ui_css.ts selectedThemeToken_/setMediaState_ must resolve Gruvbox/Solarized/Latte-Mocha pairs by OS appearance; pages/options_wnd.ts sync must highlight the resolved variant");
check("Retro 82 Light is a paired light variant (palette, Vomnibar block, Options tile, pair maps)",
    uiCss.includes('"theme-retro-82-light":')
    && uiCss.includes('"theme-retro-82": "theme-retro-82-light"')
    && vomnibarHtml.includes('<style id="theme-retro-82-light">')
    && /<style id="theme-retro-82-light">[\s\S]*?color-scheme:light;/.test(vomnibarHtml)
    && read("pages/options.html").includes('data-theme="theme-retro-82-light"')
    && read("pages/options_wnd.ts").includes('"theme-retro-82-light": "theme-retro-82-light"'),
    "theme-retro-82-light must mirror the dark palette in cream/charcoal and pair with theme-retro-82 in themePairs_ + pairedDark_/pairedLight_");
check("CSS rebuild fires when the baked palette key changes, not only on payload change (builtVarsKey_)",
    read("background/ui_css.ts").includes("builtVarsKey_"),
    "background/ui_css.ts themeVarsBlock_ must record builtVarsKey_ and setMediaState_ must rebuild when varsKeyNow !== builtVarsKey_ (first light resolution leaves the d payload at \"\")");

const optionsCss = read("pages/options.css");
check("options textareas cannot be drag-resized (resize:none on textarea)",
    /textarea\s*\{[^}]*resize:\s*none/.test(optionsCss), "pages/options.css textarea rule");
check("no data-auto-resize relic links/handlers in Options",
    !read("pages/options.html").includes("data-auto-resize")
    && !read("pages/options_wnd.ts").includes("data-auto-resize"),
    "fixed-size boxes with internal scroll replace auto-resize");
check("main Options page has no Save button (auto-save only)",
    !read("pages/options.html").includes('id="saveOptions"'),
    "post-save bookkeeping lives in markSaved_() in options_defs.ts");
check("Options landing pane defaults to Search (not keymappings)",
    read("pages/options_wnd.ts").includes('activatePane_("search")')
    && !read("pages/options_wnd.ts").includes('activatePane_("keymappings")'),
    "pages/options_wnd.ts no-hash fallback");
check("sidebar groups are General/Keys/System (General first) with Launcher label (no Find/Interface/Vomnibar)",
    (() => { const h = read("pages/options.html");
      return h.indexOf(">General<") >= 0 && h.indexOf(">General<") < h.indexOf(">Keys<"); })()
    && !/>Find</.test(read("pages/options.html"))
    && !/>Interface</.test(read("pages/options.html"))
    && !/<span>Vomnibar</.test(read("pages/options.html")),
    "pages/options.html sidebar nav (data-pane ids stay vomnibar/search for compat)");
check("autoDarkMode=2 (OS-follow) handled at early init in async_bg",
    read("pages/async_bg.ts").includes("toggleDark_(2)"),
    "value 2 must set neither .dark nor .no-dark so prefers-color-scheme governs");
check("mode HUD hidden in fullscreen (fullscreenchange guard in hud.ts)",
    read("content/hud.ts").includes("fullscreenchange")
    && read("content/hud.ts").includes("inFullscreen_()"),
    "content/hud.ts hudShow suppression");
check("search pane links to browser search-engine settings (no in-page picker card)",
    (() => { const h = read("pages/options.html"), w = read("pages/options_wnd.ts");
      return !h.includes('id="seCard"') && !h.includes('id="seDialog"')
        && !h.includes("id=\"searchUrl\"")
        && (h.match(/id="browserSettingsSearch"/g) || []).length === 1
        && h.includes('id="browserSearchSettings"')
        && w.includes('"#browserSearchSettings"')
        && w.includes('"#browserSettingsSearch"'); })(),
    "pages/options.html: no #seCard/#seDialog picker; keep one #browserSettingsSearch plus #browserSearchSettings, bound in pages/options_wnd.ts");
check("key-mappings GUI present (structured rows over hidden textarea)",
    read("pages/options.html").includes('id="kmGui"')
    && read("pages/options_wnd.ts").includes("kmRows"),
    "pages/options.html #kmGui + pages/options_wnd.ts structured editor");
check("key-mappings GUI has no Raw/Expand/Collapse buttons (structured-only)",
    !read("pages/options.html").includes("kmExpandAll")
    && !read("pages/options.html").includes("data-km-mode"),
    "structured rows only; textarea stays hidden source of truth");
check("key-mappings site rows label the website before the key, args untouched",
    (() => { const w = read("pages/options_wnd.ts"), h = read("pages/options.html");
      const kmPane = h.slice(h.indexOf('id="paneKeymappings"'), h.indexOf('id="kmGui"'));
      return w.includes("siteInfoOf_") && w.includes('"km-site"')
        && !w.includes("km-favicon") && !w.includes("_favicon") && !w.includes("google.com/s2")
        && w.includes("createTextNode(info.name)")
        && !w.includes("prettyArgs_") && optionsCss.includes(".km-site {")
        && !optionsCss.includes(".km-favicon {")
        && !optionsCss.includes("margin-left: -36%")
        && kmPane.includes('colspan="2"') && !kmPane.includes("Custom key mappings</td>")
        && !optionsCss.includes(".km-row-child"); })(),
    "pages/options_wnd.ts site-name label before keys (no favicon retrieval), editor cell spans caption+control columns");
check("key-mappings render Leader/Other sections (global Add lands in Other; Leader section has its own add button)",
    (() => { const w = read("pages/options_wnd.ts"), h = read("pages/options.html");
      return w.includes("leaderIdx_") && w.includes("otherIdx_")
        && w.includes('renderSection_("Leader mappings", leaderIdx_, [["+ Add leader mapping", "add-leader"]])')
        && w.includes('renderSection_("Other mappings", otherIdx_, [["+ Add mapping", "add-other"], ["+ Unmap a key", "add-unmap"]], true)')
        && w.includes('"add-leader"') && w.includes('lastLeaderToken_ || "s"')
        && w.includes("card.appendChild(addBtn_)") && !h.includes('id="kmAdd"')
        && w.includes("r.keys.startsWith(leaderToken_)")
        && w.includes('sec.className = "km-section"') && w.includes('card.className = "km-rows"')
        && h.includes('<div id="kmRows"></div>')
        && optionsCss.includes(".km-section-head") && optionsCss.includes("#kmRows:empty"); })(),
    "pages/options_wnd.ts section partition by leader-token prefix; per-section cards in pages/options.css");
check("key-mappings GUI has structured unmap rows (upstream remap = unmap old + map new)",
    (() => { const w = read("pages/options_wnd.ts"), h = read("pages/options.html");
      return w.includes('{ kind: "unmap", keys: parts[1] }')
        && w.includes("`unmap ${r.keys}`")
        && w.includes('kind: "unmap", keys: ""')
        && w.includes('r.kind === "unmap" ? r.keys.trim()')
        && w.includes('mkChip("unmap", "km-chip")')
        && w.includes('"add-unmap"') && !h.includes('id="kmAddUnmap"'); })(),
    "pages/options_wnd.ts plain-unmap parse/serialize/render + in-card add-unmap button");
check("kPgReq page request handlers match the PgReq map",
    (() => { const pm = read("background/page_messages.d.ts"), ph = read("background/page_handlers.ts");
      const handlers = (ph.match(/\*\* kPgReq\./g) || []).length
      const reqs = (pm.match(/\[kPgReq\.\w+\]:/g) || []).length
      return handlers === reqs; })(),
    "background/page_messages.d.ts PgReq entries and background/page_handlers.ts handlers must have the same count");
check("options narrow layout hides nav groups + clears the top bar, km empty state styled",
    /@media \(max-width: 860px\)[\s\S]*?\.nav-group \{\s+display: none/.test(optionsCss)
    && optionsCss.includes("margin-top: 164px")
    && optionsCss.includes("#kmRows:empty::after"),
    "pages/options.css responsive sidebar + key-mappings empty state");
check("action popup footer wraps (meta line above buttons, nothing clipped at 495px)",
    (() => { const a = read("pages/action.html");
      return a.includes("flex-wrap: wrap") && a.includes("#exclusionAddButton, #saveOptions")
        && !a.includes("height: 36px"); })(),
    "pages/action.html popup layout");
check("sidebar nav anchors target pane heads (click lands on the heading, not a deep control)",
    (() => { const h = read("pages/options.html");
      return /href="#paneSearch"/.test(h) && /id="paneSearch"/.test(h)
        && /href="#paneBehavior"/.test(h) && /id="paneBehavior"/.test(h)
        && !/nav-item" href="#smoothScroll"/.test(h); })(),
    "pages/options.html nav hrefs -> pane-head ids");
check("options.html has no td[rowspan] (init strips them; following rows need own caption cells)",
    !/<td[^>]*\browspan\b/.test(read("pages/options.html")),
    "a following row without its own caption cell lands its control in the caption column");
check("Options checkboxes expose the native label+input (no aria-hidden ancestor of the focused input)",
  (() => {
    const h = read("pages/options.html");
    if (/<input\b[^>]*\baria-hidden="true"/.test(h)) { return false }
    for (const m of h.matchAll(/<label\b[^>]*\baria-hidden="true"[^>]*>([\s\S]*?)<\/label>/g)) {
      if (/<(?:input|select|textarea|button)\b/.test(m[1])) { return false }
    }
    return !/<span\b[^>]*\brole="checkbox"/.test(h);
  })(),
  "pages/options.html: don't mark checkbox labels/inputs aria-hidden or proxy them with role=checkbox spans — Chrome blocks aria-hidden on focused descendants");
check("extend_click hook does not forward blocked unload registrations (Permissions-Policy violation blamed on injected script)",
    (() => { const s = read("content/extend_click.ts"), s2 = read("content/extend_click_sc.ts");
      return s.includes('allowsFeature("unload")') && s.includes('type === "unload" && UnloadBlocked')
        && s2.includes('allowsFeature("unload")') && s2.includes('type === "unload" && UnloadBlocked'); })(),
    "content/extend_click.ts hooks.addEventListener unload guard");
check("MV3 Chrome manifest strips chrome:// optional host permissions (invalid scheme errors)",
    read("gulpfile.js").includes('mv3 && (browser & BrowserType.Chrome)'),
    "gulpfile.js manifest transform");
check("leader change auto-rewrites custom mappings below to the new leader",
    (() => { const w = read("pages/options_wnd.ts"), b = read("background/key_mappings.ts");
      return w.includes("lastLeaderToken_") && w.includes("isValidLeaderKeyOption_")
        && b.includes("repairJunkLeaderLines_"); })(),
    "pages/options_wnd.ts leader-change rewrite of custom mappings below");
check("Launcher layout Extended/Compact: compact flag plumbs settings -> payload -> iframe gate + GUI segmented control",
    (() => { const s = read("background/settings.ts"), t = read("background/tools.ts")
        , d = read("typings/surfcast.d.ts"), st = read("background/store.ts")
        , v = read("front/vomnibar.ts"), h = read("pages/options.html"), w = read("pages/options_wnd.ts")
      return s.includes("compact: false") && d.includes('y: ["compact", boolean]')
        && st.includes('t: "", y: false') && t.includes("payload.y = newCompact")
        && t.includes("y: newCompact") && t.includes("options.compact = newCompact")
        && v.includes("compact_: false") && v.includes("delta.y != null && (Vomnibar_.compact_ = delta.y)")
        && v.includes('const hideList = a.compact_ && !["tab", "layout", "delete"].includes(a.mode_.o)')
        && v.includes('Layout/delete modes are exempt too')
        && v.includes('a.mode_.o === "tab" ? "Search tab or switch to tab…" : "Search or type URL…"')
        && v.includes('hideList ? (list.textContent = "") : a.renderItems_')
        && h.includes('id="vgLayout"') && h.includes('data-layout="extended"') && h.includes('data-layout="compact"')
        && w.includes('$$("#vgLayout button")') && w.includes('obj["compact"] ='); })(),
    "background/settings.ts + tools.ts + typings + front/vomnibar.ts + pages/options.html/options_wnd.ts");
check("Live theme switch repaints the initialized vomnibar (updateOptions_ applies styles unconditionally)",
    (() => { const v = read("front/vomnibar.ts");
      const fn = (v.match(/updateOptions_ \(delta[\s\S]*?\n  \},/) || [""])[0];
      return fn.includes('styles != null && Vomnibar_.onStyleUpdate_') && !fn.includes('if (!Vomnibar_.init_)')
        && fn.includes('delta.c != null && Vomnibar_.onCss_(delta.c)'); })(),
    "front/vomnibar.ts updateOptions_: a !init_ gate dropped omni_updateOptions `t` after first init, so theme switches only took effect on reload");
check("leader key is a recorder pill (formatted shortcut, Record Shortcut waiting state, clear segment)",
    (() => { const h = read("pages/options.html"), d = read("pages/options_defs.ts");
      return h.includes('id="leaderKeyRecord"') && h.includes('id="leaderKeyHint"')
        && h.includes('id="leaderKeyClear"') && h.includes('id="leaderKeyField"') && !h.includes('id="leaderKeyType"')
        && d.includes("macOS may have intercepted")
        && /id="leaderKey"[^>]*data-model="Text"/.test(h)
        && d.includes("leaderKeyFromEvent_") && d.includes("formatLeaderKey_")
        && d.includes('"Type Shortcut"') && d.includes("↺") && d.includes("Waiting for you to press a shortcut")
        && d.includes("before Chrome saw it") && d.includes("onLeaderKeyup_"); })(),
    "pages/options.html #leaderKeyField/#leaderKeyRecord/#leaderKeyClear + recorder in pages/options_defs.ts");

console.log(failures ? `\n${failures} contract failure(s)` : "\nall UI contracts satisfied");
process.exit(failures ? 1 : 0);
