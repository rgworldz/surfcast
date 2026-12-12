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

console.log(failures ? `\n${failures} contract failure(s)` : "\nall UI contracts satisfied");
process.exit(failures ? 1 : 0);
