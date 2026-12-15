#!/usr/bin/env node
// Local, gitignored checkpoint for AI-harness sessions. Run: npm run snapshot [-- <label>]
// Writes .snapshot/<stamp>[-label]/{manifest.json, gates.json, diff.patch}:
// git HEAD/branch/dirty state vs HEAD, untracked file names (contents are NOT
// copied), node/npm/platform, dist manifest version, and the full verify run.
// Deliberately NOT captured: browser storage/IndexedDB (settings export from
// Options is the portable form), secrets (*.pem, .env*), node_modules, dist/
// (rebuildable; the build seeds random cache-busters so it is not hashed).
// No restore mode by design: check out the recorded SHA / drop the worktree.
// Exit code mirrors the verify run (manifest is written either way).
"use strict";
const { execFileSync, spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const git = (args) => {
  try {
    return execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim();
  } catch {
    return "";
  }
};
const npmVersion = () => {
  const run = spawnSync(process.platform === "win32" ? "npm.cmd" : "npm", ["--version"], { encoding: "utf8" });
  return run.status === 0 ? String(run.stdout).trim() : "";
};

const rawLabel = (process.argv.slice(2).find(s => !s.startsWith("-")) || "")
    .replace(/[^A-Za-z0-9-_]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
const stamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-");
const root = path.join(__dirname, "..", ".snapshot");
let dir = path.join(root, stamp + (rawLabel ? "-" + rawLabel : ""));
for (let n = 2; fs.existsSync(dir); n++) {
  dir = path.join(root, `${stamp}${rawLabel ? "-" + rawLabel : ""}-${n}`);
}
fs.mkdirSync(dir, { recursive: true });

const status = git(["status", "--porcelain"]);
const statusLines = status ? status.split("\n") : [];
const untracked = statusLines.filter(l => l.startsWith("??")).map(l => l.slice(3).trim());
const diff = git(["diff", "HEAD"]);
fs.writeFileSync(path.join(dir, "diff.patch"), diff ? diff + "\n" : "");

const counts = git(["rev-list", "--left-right", "--count", "origin/master...HEAD"]).split(/\s+/).map(Number);
const distManifest = (() => {
  try {
    const m = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "dist", "manifest.json"), "utf8"));
    return { version: m.version || "", name: m.name || "" };
  } catch {
    return null;
  }
})();

const reportPath = path.join(dir, "gates.json");
const verify = spawnSync(process.execPath,
    [path.join(__dirname, "verify.js"), "--report", reportPath], { stdio: "inherit", cwd: path.join(__dirname, "..") });
const gatesOk = verify.status === 0;

fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify({
  createdAt: new Date().toISOString(),
  label: rawLabel,
  git: {
    head: git(["rev-parse", "HEAD"]),
    branch: git(["rev-parse", "--abbrev-ref", "HEAD"]),
    dirty: statusLines.length > 0,
    statusPorcelain: statusLines.slice(0, 200),
    statusTruncated: statusLines.length > 200,
    untracked,
    diffFile: "diff.patch (tracked changes vs HEAD; untracked contents not copied)",
    ...(counts.length === 2 && counts.every(Number.isFinite)
      ? { behindOriginMaster: counts[0], aheadOriginMaster: counts[1] } : {}),
  },
  env: { node: process.version, npm: npmVersion(), platform: process.platform, arch: process.arch },
  dist: distManifest,
  gates: { ok: gatesOk, report: "gates.json" },
  runtimeState: "not captured: browser storage/IndexedDB/settings live outside the repo; export from Options to move them",
  excluded: ["*.pem", ".env*", "node_modules/", "dist/ (rebuildable)"],
}, null, 2) + "\n");

console.log(`\nsnapshot: ${path.relative(process.cwd(), dir)} (gates ${gatesOk ? "ok" : "FAILED"})`);
process.exitCode = gatesOk ? 0 : 1;
