#!/usr/bin/env node
// Docs-bloat policy: agent-facing text must stay thin, linked, and out of plan/archive
// folders. Git history and the issue tracker are the archive; code + tests own behaviour.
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
  files = execSync("git ls-files", { encoding: "utf8" }).split("\n").filter(Boolean);
} catch {
  files = [];
}
const md = files.filter(f => f.endsWith(".md") && !f.startsWith("node_modules/"));
const forbidden = /(^|\/)(plans?|archives?|handoffs|notes|adr)(\/|$)|(^|\/)\d{4}-\d{2}-\d{2}-[^/]*\.md$/;
const badPaths = md.filter(f => forbidden.test(f));
check("no tracked plan/archive/handoff markdown", badPaths.length === 0, badPaths.join(", "));

const loc = (p) => fs.existsSync(p) ? fs.readFileSync(p, "utf8").split("\n").length : 0;
check("AGENTS.md exists (thin router)", fs.existsSync("AGENTS.md"), "create AGENTS.md");
check("AGENTS.md <= 60 lines", loc("AGENTS.md") <= 60, loc("AGENTS.md") + " lines");
check("MODERN_UI.md <= 120 lines", loc("MODERN_UI.md") <= 120, loc("MODERN_UI.md") + " lines (move behaviour into code/tests)");
const totalMd = md.reduce((n, f) => n + loc(f), 0);
check("tracked markdown total <= 700 LOC", totalMd <= 700, totalMd + " LOC across " + md.length + " files");
const agents = fs.existsSync("AGENTS.md") ? fs.readFileSync("AGENTS.md", "utf8") : "";
check("AGENTS.md does not instruct living plan/handoff files",
    !/handoff|living plan|plan file/i.test(agents),
    "use git log + issues as the record; never tracked plan folders");
console.log(failures ? `\n${failures} docs-policy failure(s)` : `\nall docs policies satisfied (${md.length} md files, ${totalMd} LOC)`);
process.exit(failures ? 1 : 0);
