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
const badAny = files.filter(f => /(^|\/)(plans?|archives?|handoffs|\.claude|\.agents)(\/|$)/.test(f));
check("no tracked plan/archive/handoff/agent-local files (any extension)", badAny.length === 0, badAny.join(", "));

// Relative markdown links and image sources in tracked md must resolve on disk.
const path = require("path");
const brokenLinks = [];
for (const f of md) {
  const text = read(f);
  const targets = [...text.matchAll(/\]\(([^)]+)\)/g)].map(m => m[1].trim())
    .concat([...text.matchAll(/<img[^>]+src="([^"]+)"/g)].map(m => m[1]));
  for (const t of targets) {
    if (/^(https?:|mailto:|#)/.test(t)) { continue; }
    const rel = t.split("#")[0].split("?")[0];
    if (rel && !fs.existsSync(path.join(path.dirname(f), rel))) { brokenLinks.push(`${f} -> ${t}`); }
  }
}
check("relative links/images in tracked md resolve", brokenLinks.length === 0, brokenLinks.join(", "));

// examples/leader-profile.json is user-importable: every key it binds must stay
// documented in examples/README.md (full key, or its >=2-char suffix as a token
// for the abbreviated `<space>gx` / `gy` / … table rows).
try {
  const profile = JSON.parse(read("examples/leader-profile.json"));
  const exDoc = read("examples/README.md");
  const undocumented = (profile.keyMappings || [])
    .filter(l => /^map\s+\S+/.test(l)).map(l => l.trim().split(/\s+/)[1])
    .filter(k => {
      if (exDoc.includes(k)) { return false; }
      const suffix = k.replace(/^<space>/, "");
      return !(suffix.length >= 2 && new RegExp(`(^|[^A-Za-z0-9])${suffix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^A-Za-z0-9]|$)`).test(exDoc));
    });
  check("every leader-profile.json key is documented in examples/README.md",
      undocumented.length === 0, undocumented.join(", "));
} catch (e) {
  check("every leader-profile.json key is documented in examples/README.md", false, String(e));
}

// Built-in leader defaults (defaultKeyMappings_ `${leader}X` entries) must stay
// documented in README.md: `<leader>X` for 1-char suffixes, `<leader>X` or
// backticked `suffix` for multi-char ones (the `<leader>m` group is listed by suffix).
{
  const km = read("background/key_mappings.ts");
  const fnAt = km.indexOf("const defaultKeyMappings_");
  const block = fnAt >= 0 ? km.slice(fnAt, km.indexOf("export const availableCommands_", fnAt)) : "";
  const suffixes = [...new Set([...block.matchAll(/\$\{leader\}([A-Za-z]+)/g)].map(m => m[1]))];
  const readme = read("README.md");
  const undocumented = suffixes.filter(s =>
    !(readme.includes(`<leader>${s}`) || (s.length >= 2 && readme.includes("`" + s + "`"))));
  check("every built-in leader default is documented in README.md",
      undocumented.length === 0, undocumented.join(", "));
}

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
for (const doc of ["MODERN_UI.md", "examples/README.md", "WORKFLOW.md"]) {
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
const codeThemes = [...setBlock.matchAll(/"(theme-[a-z0-9-]+)":/g)].map(m => m[1]);
const docThemes = [...new Set(read("examples/README.md").match(/theme-[a-z0-9-]+/g) || [])];
const sameSet = (a, b) => a.length === b.length && a.every(x => b.includes(x));
check("examples/README theme tokens match themeVarSets_", sameSet(codeThemes, docThemes),
    `code: ${codeThemes.length}, docs: ${docThemes.length}`);
const vomnibar = read("front/vomnibar.html");
const blockThemes = [...vomnibar.matchAll(/<style id="(theme-[a-z0-9-]+)">/g)].map(m => m[1]);
check("every theme token has a Vomnibar style block", sameSet(codeThemes, blockThemes),
    `blocks: ${blockThemes.join(",")}`);
const darkAt = vomnibar.indexOf('<style id="dark">');
check("theme blocks load after the built-in dark block",
    darkAt >= 0 && blockThemes.every(t => vomnibar.indexOf(`<style id="${t}">`) > darkAt),
    "front/vomnibar.html style order (a theme must win over dark)");

// Commands and script paths cited in tracked markdown must exist: stale prose commands
// send agents down dead paths. Covers `npm run <script>` and scripts/, tests/, .github/ paths.
{
  const scripts = (JSON.parse(read("package.json") || "{}").scripts || {});
  const badCmds = [];
  const badPaths = [];
  for (const f of md) {
    const text = read(f);
    for (const m of text.matchAll(/npm run ([A-Za-z0-9:_.-]+)/g)) {
      if (!scripts[m[1]]) { badCmds.push(`${f} -> npm run ${m[1]}`); }
    }
    for (const m of text.matchAll(/(?:^|[\s`(])((?:\.github|scripts|tests)\/[A-Za-z0-9_./-]+)/g)) {
      const p = m[1].replace(/[.,;:)]+$/, "");
      if (!fs.existsSync(p)) { badPaths.push(`${f} -> ${p}`); }
    }
  }
  check("npm run <script> commands in tracked md exist in package.json", badCmds.length === 0, badCmds.join(", "));
  check("script/test/workflow paths in tracked md exist on disk", badPaths.length === 0, badPaths.join(", "));
}

console.log(failures ? `\n${failures} docs-policy failure(s)` : `\nall docs policies satisfied (${md.length} md files, ${totalMd} LOC)`);
process.exit(failures ? 1 : 0);
