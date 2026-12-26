#!/usr/bin/env node
// Unit checks for leaderKeyFromEvent_ in pages/options_defs.ts (the "Record shortcut"
// button mapper). Extracts the real function from source, strips its type annotations,
// and feeds synthetic keydown-shaped events. Run: node tests/unit/leader-key-recorder.js
"use strict";
const fs = require("fs");
const src = fs.readFileSync("pages/options_defs.ts", "utf8");
const start = src.indexOf("export const leaderKeyFromEvent_ =");
if (start < 0) { console.error("FAIL leaderKeyFromEvent_ not found in pages/options_defs.ts"); process.exit(1); }
const end = src.indexOf("\n}\n", start);
let fnSrc = src.slice(start, end + 3)
  .replace("export const leaderKeyFromEvent_ = (event: { key?: string, code?: string, altKey: boolean, ctrlKey: boolean, metaKey: boolean, shiftKey: boolean }): string =>",
           "const leaderKeyFromEvent_ = (event) =>");
const leaderKeyFromEvent_ = eval(fnSrc + "\nleaderKeyFromEvent_;");

const ev = (key, mods) => Object.assign({ key, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false }, mods);
const cases = [
  // [event, expected token, why]
  [ev(" ", { ctrlKey: true }), "<c-space>", "Ctrl+Space (the headline example)"],
  [ev(" ", { metaKey: true }), "<m-space>", "Cmd+Space"],
  [ev(" "), "<space>", "plain Space becomes angled <space>, not a blank"],
  [ev(","), ",", "plain comma stays a single-char leader"],
  [ev("/", { ctrlKey: true }), "<c-/>", "Ctrl+/"],
  [ev("a", { ctrlKey: true }), "<c-a>", "Ctrl+A"],
  [ev("A", { ctrlKey: true, shiftKey: true }), "<c-s-a>", "Ctrl+Shift+A gains s- and lowercases"],
  [ev("A", { shiftKey: true }), "A", "plain Shift+A is the single char A (no phantom s-)"],
  [ev("x", { altKey: true }), "<a-x>", "Alt+X"],
  [ev("ArrowLeft"), "<left>", "ArrowLeft -> <left> like content char_"],
  [ev("F1"), "<f1>", "F1 long name lowercased"],
  [ev("F1", { shiftKey: true }), "<s-f1>", "Shift+F1 gains s- (long key)"],
  [ev("Escape"), "<esc>", "Escape maps to <esc> (recorder cancels before committing)"],
  [ev("Control", { ctrlKey: true }), "", "modifier-only keydown never completes a chord"],
  [ev("Shift", { shiftKey: true }), "", "Shift alone waits"],
  [ev("Meta", { metaKey: true }), "", "Meta alone waits"],
  [ev("Dead", { altKey: true }), "", "dead/unidentified keys wait"],
  [ev("1"), "1", "digit still maps (validator/recorder reject it as a leader)"],
  [ev("\u0000", { ctrlKey: true, code: "Space" }), "<c-space>", "NUL key with Space code (macOS Ctrl+Space quirk)"],
  [ev("Unidentified", { metaKey: true, code: "Space" }), "<m-space>", "Unidentified key with Space code falls back to Space"],
  [ev("Unidentified", { ctrlKey: true, code: "KeyJ" }), "", "Unidentified non-Space code still waits"],
];
let failures = 0;
for (const [event, expected, why] of cases) {
  const got = leaderKeyFromEvent_(event);
  const ok = got === expected;
  console.log(`${ok ? "ok  " : "FAIL"} ${why}: key=${JSON.stringify(event.key)} -> ${JSON.stringify(got)}${ok ? "" : ` (want ${JSON.stringify(expected)})`}`);
  !ok && failures++;
}
// formatLeaderKey_ (pill label) extracted the same way.
const fmtStart = src.indexOf("export const formatLeaderKey_ =");
if (fmtStart < 0) { console.error("FAIL formatLeaderKey_ not found"); process.exit(1); }
const fmtEnd = src.indexOf("\n}\n", fmtStart);
const formatLeaderKey_ = eval(src.slice(fmtStart, fmtEnd + 3)
  .replace("export const formatLeaderKey_ = (token: string, useSymbols: boolean): string =>",
           "const formatLeaderKey_ = (token, useSymbols) =>")
  .replace("(<RegExpOne> ", "(")
  .replace("const modLabels: string[] = []", "const modLabels = []")
  .replace("const keyLabels: Dict<string> = {", "const keyLabels = {") + "\nformatLeaderKey_;");
const fmtCases = [
  ["<space>", false, "Space"], ["<space>", true, "Space"], ["", false, "s"], ["s", false, "s"],
  ["<c-space>", false, "Ctrl+Space"], ["<c-space>", true, "⌃ Space"],
  ["<m-space>", true, "⌘ Space"], ["<m-space>", false, "Meta+Space"],
  ["<c-/>", false, "Ctrl+/"], ["<a-x>", true, "⌥ X"], [",", false, ","],
  ["<c-s-a>", false, "Ctrl+Shift+A"], ["<c-s-a>", true, "⌃⇧ A"],
  ["<s-f1>", false, "Shift+F1"], ["<left>", false, "←"], ["<enter>", false, "Enter"],
];
for (const [token, sym, expected] of fmtCases) {
  const got = formatLeaderKey_(token, sym);
  const ok = got === expected;
  console.log(`${ok ? "ok  " : "FAIL"} format ${JSON.stringify(token)} sym=${sym} -> ${JSON.stringify(got)}${ok ? "" : ` (want ${JSON.stringify(expected)})`}`);
  !ok && failures++;
}
console.log(failures ? `\n${failures} failure(s)` : "\nall leader-key recorder cases pass");
process.exit(failures ? 1 : 0);
