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
check("PixelData.MaxWidthInPixel mirrors .Omnibar width",
    pixel("MaxWidthInPixel") !== null && cssNum(/\.Omnibar\{[^}]*width:min\(80vw \+ 24px,(\d+)px/) === pixel("MaxWidthInPixel"),
    "front/surfcast.css vs typings/surfcast.d.ts");
check("PixelData.InputBar mirrors #bar height+padding (40+10+10)",
    pixel("InputBar") === 60 && /#bar\{[^}]*height:40px/.test(vomnibarHtml), "front/vomnibar.html");
check("bookm/omni modes show a subtle current/new-tab hint at the search bar's right side",
    (() => { const v = read("front/vomnibar.ts");
      return v.includes("open in current tab") && v.includes("open in new tab")
        && v.includes("hintEl.hidden") && vomnibarHtml.includes('id="hint"')
        && /#hint\{[^}]*opacity:\.75[^}]*right:52px/.test(vomnibarHtml); })(),
    "front/vomnibar.ts footHint_ right-side #hint overlay (b/B/o/O modes, empty query only)");

for (const enumName of ["kBgCmd", "kFgCmd"]) {
  const m = messagesDts.match(new RegExp("declare const enum " + enumName + " \\{([^}]+)\\}"));
  const members = m ? m[1].split(",").map(s => s.trim()).filter(Boolean)
      .flatMap(s => s.split("\n").map(x => x.trim())).filter(s => /^[A-Za-z_]/.test(s)) : [];
  const names = members.map(s => s.split(/\s+/)[0]).filter(s => s !== "ENDS");
  check(enumName + " END is last (append-only enums)", names[names.length - 1] === "END",
      "last members: " + names.slice(-3).join(","));
}
check("StyleCacheId_ carries a ;cN epoch", /";c\d+"/.test(uiCss) || /;c\d+"/.test(uiCss),
    "bump cN when surfcast.css changes or storage-cached innerCSS goes stale");
const epoch = (uiCss.match(/";c(\d+)"/) || [])[1];
check("StyleCacheId_ epoch >= c5 (no regression to a stale-cache era)",
    epoch !== undefined && +epoch >= 5, "found ;c" + epoch);
const verifySrc = read("scripts/verify.js");
const pkgScripts = (JSON.parse(read("package.json")).scripts || {});
check("harness entrypoints: scripts/verify.js runs every CI gate, package.json wires verify+snapshot",
    ["scripts/check-ui-contracts.js", "scripts/check-docs.js", "tests/unit/leader-key-recorder.js"]
      .every(s => verifySrc.includes(s))
    && verifySrc.includes('"tsc"') && verifySrc.includes('"rebuild"') && verifySrc.includes("--quick")
    && pkgScripts.verify === "node scripts/verify.js"
    && pkgScripts.snapshot === "node scripts/snapshot.js",
    "scripts/verify.js gate list drifted from .github/workflows/check.yml or package.json wiring");
check("version fields in sync (package.json == manifest.json version/version_name)",
    (() => {
      const v = JSON.parse(read("package.json")).version;
      const m = JSON.parse(read("manifest.json"));
      return /^\d+\.\d+\.\d+$/.test(v) && m.version === v && m.version_name === v;
    })(),
    "bump package.json + manifest.json together on major changes (AGENTS.md Build & verify)");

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
for (const m of vomnibarHtml.matchAll(/<style id="(theme-[a-z-]+)">([\s\S]*?)<\/style>/g)) {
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
check("Default palette ships both light and dark variants (25 tokens, contrasting hudBg)",
    lightVals.length === 25 && darkVals.length === 25
    && (luminance(lightVals[19]) || 0) > .6 && (luminance(darkVals[19]) || 1) <= .6,
    `light: ${lightVals.length} tokens, dark: ${darkVals.length} tokens`);
check("Default palette and D class follow the effective (theme or auto) mode",
    uiCss.includes("effectiveDark_() ? defaultDarkVals_ : defaultLightVals_")
    && /setMediaState_[\s\S]*?themeLight_\(\)[\s\S]*?reloadCSS_\(MergeAction\.rebuildAndBroadcast\)/.test(uiCss),
    "background/ui_css.ts themeVarsBlock_ + setMediaState_");
check("paired theme families follow the OS appearance (resolver wired into in-page + Vomnibar styles)",
    uiCss.includes("themePairs_") && uiCss.includes("resolveThemeStyles_") && uiCss.includes("mediaDark_()")
    && uiCss.includes("mediaResolved_mv3")
    && read("background/tools.ts").includes("resolveThemeStyles_(finalStyles)")
    && read("background/all_commands.ts").includes("resolveThemeStyles_(styles")
    && read("pages/options_wnd.ts").includes('matchMedia("(prefers-color-scheme: dark)")'),
    "background/ui_css.ts themePairs_/mediaDark_ + background/tools.ts vomnibarOptions hook + pages/options_wnd.ts picker sync");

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
check("search-engine picker card+dialog present (#searchUrl hidden source of truth)",
    read("pages/options.html").includes('id="seCard"')
    && read("pages/options.html").includes('id="seDialog"')
    && /id="searchUrl"[^>]*hidden/.test(read("pages/options.html")),
    "pages/options.html #seCard/#seDialog");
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
        && w.includes('"km-favicon"') && w.includes("favicons?domain=")
        && w.includes("site.appendChild(img)") && w.includes("createTextNode(info.name)")
        && !w.includes("prettyArgs_") && optionsCss.includes(".km-site {")
        && optionsCss.includes(".km-favicon {")
        && !optionsCss.includes("margin-left: -36%")
        && kmPane.includes('colspan="2"') && !kmPane.includes("Custom key mappings</td>")
        && !optionsCss.includes(".km-row-child"); })(),
    "pages/options_wnd.ts logo+site-name label before keys, editor cell spans caption+control columns");
check("key-mappings render Leader/Other sections (global Add lands in Other; Leader section has its own add button)",
    (() => { const w = read("pages/options_wnd.ts"), h = read("pages/options.html");
      return w.includes("leaderIdx_") && w.includes("otherIdx_")
        && w.includes('renderSection_("Leader mappings", leaderIdx_, [["+ Add leader mapping", "add-leader"]])')
        && w.includes('renderSection_("Other mappings", otherIdx_, [["+ Add mapping", "add-other"], ["+ Unmap a key", "add-unmap"]], true)')
        && w.includes('"add-leader"') && w.includes('lastLeaderToken_ || "<space>"')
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
check("folder-sync IDB handle store names match in background and Options (surfcast-sync/handles/folder)",
    (() => { const sy = read("background/sync.ts"), w = read("pages/options_wnd.ts");
      const names = ['"surfcast-sync"', '"handles"', '"folder"'];
      return names.every(n => sy.includes(n) && w.includes(n)); })(),
    "background/sync.ts idbHandle_ + pages/options_wnd.ts idbFolder_ must share DB/store/key literals");
check("folder-sync UI + kPgReq handler index-aligned (enum/PgReq/handler counts match)",
    (() => { const w = read("pages/options_wnd.ts"), h = read("pages/options.html")
      , pm = read("background/page_messages.d.ts"), ph = read("background/page_handlers.ts"), sy = read("background/sync.ts");
      const handlers = (ph.match(/\*\* kPgReq\./g) || []).length
      const reqs = (pm.match(/\[kPgReq\.\w+\]:/g) || []).length
      return handlers === reqs && pm.includes("[kPgReq.folderSync]")
        && ph.includes("kPgReq.folderSync") && sy.includes("folderSyncNow_")
        && w.includes("showDirectoryPicker") && w.includes("syncProviderSel")
        && h.includes('id="syncProviderSel"') && h.includes('id="folderSyncNowBtn"'); })(),
    "background/page_messages.d.ts + page_handlers.ts folderSync at the same appended index; pages UI picker");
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
