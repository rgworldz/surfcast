// Run the folder-sync Options initializer with fake buttons, storage, and Chrome prompts.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");
const ts = require("typescript");

const path = "pages/options_wnd.ts";
const source = fs.readFileSync(path, "utf8");
const start = source.lastIndexOf("nextTick_(", source.indexOf('$("#syncProviderSel")'));
const end = source.indexOf("\n})", start);
assert.ok(start >= 0 && end > start, "expected the folder sync initializer");
const script = new vm.Script(ts.transpileModule(source.slice(start, end + 3), {
  compilerOptions: { target: ts.ScriptTarget.ES2020 },
}).outputText, { filename: path });

function setup({ picked = "Current", permission = "granted", cancel = false } = {}) {
  const calls = [];
  const elements = new Map();
  const $ = (selector) => {
    if (!elements.has(selector)) {
      const element = { addEventListener(type, cb) { this[type] = cb; } };
      elements.set(selector, element);
    }
    return elements.get(selector);
  };
  const handle = (name) => ({
    name,
    async isSameEntry(other) { return name === other.name; },
    async requestPermission({ mode }) { calls.push(`permission:${mode}`); return permission; },
  });
  let saved = handle("Current");
  const request = (result) => {
    const req = { result };
    queueMicrotask(() => req.onsuccess());
    return req;
  };
  const db = {
    close() {},
    transaction: () => ({ objectStore: () => ({
      get() { calls.push("read handle"); return request(saved); },
      put(value) { calls.push(`save ${value.name}`); saved = value; return request(); },
    }) }),
  };
  let initialize;
  const window = {
    indexedDB: { open: () => request(db) },
    async showDirectoryPicker(options) {
      assert.equal(options.mode, "readwrite");
      calls.push("open picker");
      if (cancel) { throw Object.assign(new Error("Cancelled"), { name: "AbortError" }); }
      return handle(picked);
    },
  };
  script.runInNewContext({
    window, $, nextTick_: (cb) => cb(), kPgReq: { folderSync: 1 },
    bgSettings_: { set_: async () => {} }, getSettingsCache_: () => ({ syncProvider: "folder" }),
    setInterval: (cb) => { initialize = cb; return 1; }, clearInterval() {},
    async post_(_id, { action }) {
      if (action !== "status") { calls.push(action); }
      if (action === "disconnect") { saved = undefined; return { state: "disconnected" }; }
      return { state: action === "status" ? "permission" : "ok", folderName: saved?.name };
    },
  });
  initialize();
  const click = async (selector) => {
    const result = $(selector).click();
    const firstCall = calls[0];
    await result;
    await new Promise(setImmediate);
    return firstCall;
  };
  return { calls, click, $, get saved() { return saved?.name; } };
}

test("Choose folder opens the picker before loading the saved handle", async () => {
  const f = setup({ picked: "New" });
  assert.equal(await f.click("#folderPickBtn"), "open picker");
  assert.deepEqual(f.calls, ["open picker", "read handle", "disconnect", "save New", "syncNow"]);
  assert.equal(f.saved, "New");
});

test("cancelling the picker leaves the current connection untouched", async () => {
  const f = setup({ cancel: true });
  await f.click("#folderPickBtn");
  assert.deepEqual(f.calls, ["open picker"]);
  assert.equal(f.saved, "Current");
});

test("reselecting the same folder keeps its sync history", async () => {
  const f = setup();
  await f.click("#folderPickBtn");
  assert.deepEqual(f.calls, ["open picker", "read handle", "save Current", "syncNow"]);
});

test("Reconnect requests access to the saved folder and then syncs", async () => {
  const f = setup();
  await f.click("#folderReconnectBtn");
  assert.deepEqual(f.calls, ["read handle", "permission:readwrite", "syncNow"]);
});

test("Reconnect reports denied access without opening a picker or syncing", async () => {
  const f = setup({ permission: "denied" });
  await f.click("#folderReconnectBtn");
  assert.deepEqual(f.calls, ["read handle", "permission:readwrite"]);
  assert.match(f.$("#folderSyncStatus").textContent, /access wasn’t restored/);
  assert.equal(f.saved, "Current");
});
