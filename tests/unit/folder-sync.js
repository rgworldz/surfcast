// Exercise the real sync pass with in-memory File System Access and storage APIs.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");
const ts = require("typescript");

const path = "background/sync.ts";
const sync = new vm.Script(ts.transpileModule(fs.readFileSync(path, "utf8"), {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
}).outputText, { filename: path });
const notFound = () => Object.assign(new Error("Missing entry"), { name: "NotFoundError" });
const validRemote = JSON.stringify({ name: "Surfcast", updatedAt: 1, leaderKey: ";" });

function setup(file, failure = "", missingDirectory = false, beforeWrite = async () => {}) {
  let writes = 0;
  const backups = [];
  const saved = {};
  const settings = { leaderKey: "," };
  const maybeFail = (at) => { if (failure === at) { throw new Error(`Cannot ${at}`); } };
  const writable = (commit) => async () => ({ write: async (text) => commit(text), close: async () => {} });
  const dir = {
    async getFileHandle(_name, { create }) {
      if (!create) {
        maybeFail("look up file");
        if (file === undefined) { throw notFound(); }
      }
      return {
        async getFile() {
          if (failure === "file vanished after lookup") { throw notFound(); }
          return { async text() { maybeFail("read file"); return file; } };
        },
        createWritable: async () => {
          await beforeWrite();
          return writable((text) => { file = text; writes++; })();
        },
      };
    },
    async getDirectoryHandle() {
      return {
        async getFileHandle() { return { createWritable: writable((text) => backups.push(text)) }; },
        values: () => ({ next: async () => ({ done: true }) }),
      };
    },
  };
  const root = {
    name: "Test",
    queryPermission: async () => "granted",
    async getDirectoryHandle(_name, { create }) {
      if (!create) {
        maybeFail("look up directory");
        if (missingDirectory) { throw notFound(); }
      }
      return dir;
    },
  };
  const request = (result) => {
    const req = { result };
    queueMicrotask(() => req.onsuccess());
    return req;
  };
  let handle = root;
  const db = { close() {}, transaction: () => ({ objectStore: () => ({
    get: () => request(handle), delete: () => { handle = undefined; return request(); },
    put: (value) => { handle = value; return request(); },
  }) }) };
  const modules = {
    "./store": { updateHooks_: {}, settingsCache_: settings },
    "./utils": { safer_: (obj) => obj },
    "./browser": { browser_: { runtime: { getManifest: () => ({ version: "test" }) } } },
    "./settings": {
      defaults_: { leaderKey: "<space>" }, valuesToLoad_: {}, ready_: new Promise(() => {}),
      set_: (key, value) => { settings[key] = value; },
      local_: { get: (_key, cb) => cb(saved), set: async (items) => Object.assign(saved, items) },
    },
  };
  const api = {};
  sync.runInNewContext({
    exports: api, require: (id) => modules[id], Build: { MV3: true },
    console: { log() {} }, indexedDB: { open: () => request(db) },
  });
  return { api, root, settings, backups, get file() { return file; }, set file(value) { file = value; },
    get writes() { return writes; } };
}

for (const [label, file, failure] of [
  ["malformed JSON", '{"name":"Surfcast",', ""],
  ["JSON that is not a Surfcast file", '{"name":"Other"}', ""],
  ["directory lookup failure", validRemote, "look up directory"],
  ["file lookup failure", validRemote, "look up file"],
  ["file read failure", validRemote, "read file"],
  ["a file vanishes after lookup", validRemote, "file vanished after lookup"],
]) {
  test(`folder sync preserves the original after ${label}`, async () => {
    const f = setup(file, failure);
    assert.equal(await f.api.folderSyncNow_(), "error");
    const { state, lastError } = await f.api.folderStatus_();
    assert.equal(state, "error");
    assert.ok(lastError);
    assert.equal(f.file, file);
    assert.equal(f.writes, 0);
    assert.deepEqual(f.backups, []);
  });
}

test("using remote settings does not create a new file if it disappeared", async () => {
  const f = setup(validRemote);
  assert.equal(await f.api.folderSyncNow_(), "needs-choice");
  f.file = undefined;
  assert.equal(await f.api.folderResolveChoice_(true), "error");
  assert.equal(f.settings.leaderKey, ",");
  assert.equal(f.writes, 0);
});

test("switching folders waits for in-flight writes and treats the new folder as a first connection", async () => {
  let startWrite, finishWrite;
  const started = new Promise((resolve) => { startWrite = resolve; });
  const finish = new Promise((resolve) => { finishWrite = resolve; });
  const oldFolder = setup(undefined, "", false, () => { startWrite(); return finish; });
  const newFolder = setup(validRemote);
  const sync = oldFolder.api.folderSyncNow_();
  await started;
  let disconnected = false;
  const disconnect = oldFolder.api.folderDisconnect_().then(() => { disconnected = true; });
  await new Promise(setImmediate);
  finishWrite();
  assert.equal(disconnected, false);
  assert.equal(await sync, "ok");
  await disconnect;
  await oldFolder.api.idbSetFolderHandle_(newFolder.root);
  assert.equal(await oldFolder.api.folderSyncNow_(), "needs-choice");
  assert.equal(newFolder.file, validRemote);
  assert.equal(newFolder.writes, 0);
});

for (const missingDirectory of [true, false]) {
  test(`folder sync creates settings after a missing ${missingDirectory ? "directory" : "file"} lookup`, async () => {
    const f = setup(undefined, "", missingDirectory);
    assert.equal(await f.api.folderSyncNow_(), "ok");
    assert.equal(JSON.parse(f.file).leaderKey, ",");
    assert.equal(f.writes, 1);
    assert.deepEqual(f.backups, []);
  });
}

for (const useRemote of [true, false]) {
  test(`first-connect choice still supports ${useRemote ? "using" : "backing up and replacing"} valid remote settings`, async () => {
    const f = setup(validRemote);
    assert.equal(await f.api.folderSyncNow_(), "needs-choice");
    assert.equal(f.writes, 0);
    assert.equal(await f.api.folderResolveChoice_(useRemote), "ok");
    assert.equal(f.settings.leaderKey, useRemote ? ";" : ",");
    assert.equal(JSON.parse(f.file).leaderKey, useRemote ? ";" : ",");
    assert.deepEqual(f.backups, useRemote ? [] : [validRemote]);
  });
  test(`first-connect choice refuses a file that became invalid (${useRemote ? "use remote" : "use local"})`, async () => {
    const f = setup(validRemote);
    assert.equal(await f.api.folderSyncNow_(), "needs-choice");
    f.file = "invalid";
    assert.equal(await f.api.folderResolveChoice_(useRemote), "error");
    assert.equal(f.file, "invalid");
    assert.equal(f.writes, 0);
    assert.deepEqual(f.backups, []);
  });
}
