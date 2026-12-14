#!/usr/bin/env node
// Docs-bloat policy: agent-facing text must stay thin, linked, and out of plan/archive
// folders. Git history and the issue tracker are the archive; code + tests own behaviour.
// Also keeps the docs honest: the router links every surviving agent doc, the privacy
// policy covers every manifest permission, and theme tokens match code/styles/docs.
// Run: node scripts/check-docs.js   (also run in CI, see .github/workflows/check.yml)
"use strict";
const fs = require("fs");
const { execSync } = require("child_process");
let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : " -- " + detail}`);
  if (!ok) { failures++; }
};
let files;
try {
  files = execSync("git ls-files", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).split("\n").filter(Boolean);
} catch {
  files = [];
}
const read = (p) => fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "";
const md = files.filter(f => f.endsWith(".md") && !f.startsWith("node_modules/"));
const forbidden = /(^|\/)(plans?|archives?|handoffs|notes|adr)(\/|$)|(^|\/)\d{4}-\d{2}-\d{2}-[^/]*\.md$/;
const badPaths = md.filter(f => forbidden.test(f));
check("no tracked plan/archive/handoff markdown", badPaths.length === 0, badPaths.join(", "));

const loc = (p) => fs.existsSync(p) ? fs.readFileSync(p, "utf8").split("\n").length : 0;
const agents = read("AGENTS.md");
check("AGENTS.md exists (thin router)", agents.length > 0, "create AGENTS.md");
check("AGENTS.md <= 60 lines", loc("AGENTS.md") <= 60, loc("AGENTS.md") + " lines");
check("MODERN_UI.md <= 120 lines", loc("MODERN_UI.md") <= 120, loc("MODERN_UI.md") + " lines (move behaviour into code/tests)");
const totalMd = md.reduce((n, f) => n + loc(f), 0);
check("tracked markdown total <= 700 LOC", totalMd <= 700, totalMd + " LOC across " + md.length + " files");
check("AGENTS.md does not instruct living plan/handoff files",
    !/handoff|living plan|plan file/i.test(agents),
    "use git log + issues as the record; never tracked plan folders");
// The router is the only always-loaded text: an unlinked agent doc is an orphan.
for (const doc of ["MODERN_UI.md", "examples/README.md"]) {
  check(`AGENTS.md links ${doc}`, agents.includes(doc), `link it from the router or delete ${doc}`);
}

// PRIVACY-POLICY.md is the only place permissions are explained to users; a new
// permission must not ship unexplained.
const manifest = JSON.parse(read("manifest.json") || "{}");
const perms = [...(manifest.permissions || []), ...(manifest.optional_permissions || [])]
  .filter(p => p !== "downloads.shelf"); // legacy Web Store shelf flag, no capability
const privacy = read("PRIVACY-POLICY.md");
const permAlias = { clipboardRead: "clipboard", clipboardWrite: "clipboard" };
const undocumented = perms.filter(p => !privacy.includes(permAlias[p] || p));
check("every manifest permission is documented in PRIVACY-POLICY.md",
    undocumented.length === 0, undocumented.join(", "));

// Theme tokens are declared three times (code palettes, Vomnibar style blocks, docs);
// drift means a token that silently does nothing.
const uiCss = read("background/ui_css.ts");
const setStart = uiCss.indexOf("const themeVarSets_");
const setBlock = setStart >= 0 ? uiCss.slice(setStart, uiCss.indexOf("const themeVarNames_", setStart)) : "";
const codeThemes = [...setBlock.matchAll(/"(theme-[a-z-]+)":/g)].map(m => m[1]);
const docThemes = [...new Set(read("examples/README.md").match(/theme-[a-z-]+/g) || [])];
const sameSet = (a, b) => a.length === b.length && a.every(x => b.includes(x));
check("examples/README theme tokens match themeVarSets_", sameSet(codeThemes, docThemes),
    `code: ${codeThemes.length}, docs: ${docThemes.length}`);
const vomnibar = read("front/vomnibar.html");
const blockThemes = [...vomnibar.matchAll(/<style id="(theme-[a-z-]+)">/g)].map(m => m[1]);
check("every theme token has a Vomnibar style block", sameSet(codeThemes, blockThemes),
    `blocks: ${blockThemes.join(",")}`);
const darkAt = vomnibar.indexOf('<style id="dark">');
check("theme blocks load after the built-in dark block",
    darkAt >= 0 && blockThemes.every(t => vomnibar.indexOf(`<style id="${t}">`) > darkAt),
    "front/vomnibar.html style order (a theme must win over dark)");

console.log(failures ? `\n${failures} docs-policy failure(s)` : `\nall docs policies satisfied (${md.length} md files, ${totalMd} LOC)`);
process.exit(failures ? 1 : 0);
