#!/usr/bin/env node
// CI runs every gate here, including the production rebuild (see AGENTS.md).
// Use --quick locally to skip only the rebuild.
// Run: npm run verify [-- --quick] [-- --report <file.json>]
// --report writes {startedAt, quick, ok, results:[{name, command, exitCode, ms}]}
// for scripts/snapshot.js; stdout stays human-readable either way.
"use strict";
const { spawnSync } = require("child_process");
const fs = require("fs");

const argv = process.argv.slice(2);
const quick = argv.includes("--quick");
const reportAt = argv.indexOf("--report");
const reportFile = reportAt >= 0 && argv[reportAt + 1] ? argv[reportAt + 1] : "";
const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
const node = process.execPath;
const gates = [
  { name: "ui-contracts", cmd: node, args: ["scripts/check-ui-contracts.js"] },
  { name: "docs-policy", cmd: node, args: ["scripts/check-docs.js"] },
  { name: "leader-key-recorder", cmd: node, args: ["tests/unit/leader-key-recorder.js"] },
  { name: "folder-sync", cmd: node, args: ["tests/unit/folder-sync.js"] },
  { name: "folder-sync-options", cmd: node, args: ["tests/unit/folder-sync-options.js"] },
  { name: "tsc", cmd: npmCmd, args: ["run", "tsc"] },
];
if (!quick) {
  gates.push({ name: "rebuild", cmd: npmCmd, args: ["run", "rebuild"] });
}

const startedAt = new Date().toISOString();
const results = [];
for (const gate of gates) {
  const command = [gate.cmd, ...gate.args].join(" ");
  console.log(`\n=== verify: ${gate.name} (${command}) ===`);
  const t0 = Date.now();
  const run = spawnSync(gate.cmd, gate.args, { stdio: "inherit", shell: false });
  const exitCode = run.status == null ? 1 : run.status;
  results.push({
    name: gate.name, command, exitCode, ms: Date.now() - t0,
    ...(run.error ? { error: String(run.error) } : {}),
  });
  console.log(`--- ${gate.name}: ${exitCode ? "FAIL" : "ok"} (exit ${exitCode})`);
}
const ok = results.every(r => r.exitCode === 0);
console.log("\n=== verify summary ===");
for (const r of results) {
  console.log(`${r.exitCode ? "FAIL" : "ok  "} ${r.name} (${r.ms}ms)`);
}
if (reportFile) {
  fs.writeFileSync(reportFile, JSON.stringify({ startedAt, quick, ok, results }, null, 2) + "\n");
  console.log(`report: ${reportFile}`);
}
process.exitCode = ok ? 0 : 1;
