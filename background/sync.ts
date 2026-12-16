import {
  blank_, set_sync_, updateHooks_, set_updateToLocal_, updateToLocal_, settingsCache_, set_installation_
} from "./store"
import * as BgUtils_ from "./utils"
import { browser_ } from "./browser"
import * as settings_ from "./settings"

type SettingsToSync = SettingsNS.PersistentSettings

const doNotSync: PartialTypedSafeEnum<SettingsToSync> & { readonly [key in SettingsNS.LocalSettingNames]?: 1 } =
    BgUtils_.safer_({
  // Note(gdh1995): need to keep synced with pages/options_ext.ts#_importSettings
  findModeRawQueryList: 1, innerCSS: 1, keyboard: 1, newTabUrl_f: 1
  , vomnibarPage_f: 1, syncProvider: 1
} as const)
const kCloud = "sync.cloud:"

let keyInDownloading: keyof SettingsNS.SettingsWithDefaults | SettingsNS.LocalSettingNames | "" = ""
let longDelayedAction = 0

function _now(): string {
  return new Date(Date.now() - new Date().getTimezoneOffset() * 1000 * 60).toJSON().slice(0, -5).replace("T", " ")
}

const log: (... _: any[]) => void = console.log.bind(console, "[%s]", { toString: _now })

const setAndPost = (key: keyof SettingsToSync, value: any): void => {
  keyInDownloading = key
  if (key === "keyLayout") {
    value = (value & ~kKeyLayout.inPrivResistFp_ff) | (settingsCache_[key] & kKeyLayout.inPrivResistFp_ff)
  }
  settings_.set_(key, value) // eslint-disable-line @typescript-eslint/no-unsafe-argument
  keyInDownloading = ""
  if (key in settings_.valuesToLoad_) {
    settings_.broadcast_({ N: kBgReq.settingsUpdate, d: [
      settings_.valuesToLoad_[key as keyof typeof settings_.valuesToLoad_]
    ] })
  }
}



const shouldSyncKey = (key: string): key is keyof SettingsToSync => !(key in doNotSync)

const updateLegacyToLocal = Build.MV3 ? null : (timeout: number): void => {
  set_updateToLocal_(null)
  longDelayedAction && clearTimeout(longDelayedAction)
  longDelayedAction = setTimeout((): void => {
    longDelayedAction = 0
    settings_.local_.get((items): void => {
      const legacy = settings_.legacyStorage_mv2_!
      if (!legacy.length) { return }
      log("storage.local: update settings from localStorage")
      BgUtils_.safer_(items)
      const toAdd = BgUtils_.safeObj_<string>()
      for (let i = 0, end = legacy.length; i < end; i++) {
        const key = legacy.key(i)! as keyof SettingsNS.SettingsWithDefaults, value = items[key]
        if (key in settings_.defaults_) {
          const defaultVal = settings_.defaults_[key], curVal = settingsCache_[key]
          let curJSON = curVal, jsonVal: string = value
          if (typeof defaultVal === "object") { jsonVal = JSON.stringify(value), curJSON = JSON.stringify(curVal) }
          if (curJSON !== jsonVal) {
            settings_.set_(key, curVal)
          }
        } else if (items[key] !== value && key as typeof key | SettingsNS.LocalSettingNames !== "i18n_f") {
          toAdd[key] = value
        }
      }
      if (Object.keys(toAdd).length > 0) { settings_.local_.set(toAdd) }
      legacy.clear()
    })
  }, timeout)
}

/* Folder sync: the user picks any cloud-synced folder (iCloud Drive, Google
 * Drive for Desktop, Dropbox, ...) and Surfcast keeps
 * `Surfcast/surfcast-settings.json` inside it current; that folder's own
 * client performs the actual cloud transfer. The picked directory handle is
 * persisted in IndexedDB (chrome.storage cannot hold handles) and reused
 * while its permission lasts. Envelope reuses the export format (top-level
 * settings keys + name/environment meta) plus `v`/`updatedAt`, unmasked
 * (it lives in the user's own folder). Device-local by design: the provider
 * choice and meta never enter the synced payload. */
interface FolderSyncMeta {
  lastSyncAt: number; hash: string; everSynced: boolean
  state: "ok" | "permission" | "error" | "needs-choice" | "disconnected"; lastError: string; folderName: string
}
const kFolderMeta = "surfcastFolderSyncMeta", kFolderFile = "surfcast-settings.json", kFolderSub = "Surfcast"
let folderMeta_: FolderSyncMeta | null = null, folderApplying_ = false, folderTimer_ = 0
let folderQueue_: Promise<unknown> = Promise.resolve()
const queueFolderTask_ = <T> (task: () => Promise<T>): Promise<T> => {
  const run = folderQueue_.then(task)
  folderQueue_ = run.catch((): void => { /* Do not block later tasks on failure. */ })
  return run
}
const folderDefaultMeta_ = (): FolderSyncMeta =>
  ({ lastSyncAt: 0, hash: "", everSynced: false, state: "disconnected", lastError: "", folderName: "" })
const folderLocalGet_ = (key: string): Promise<any> => new Promise((resolve): void => {
  settings_.local_.get(key, (items: Dict<any>): void => { resolve(items ? items[key] : undefined) })
})
const folderMetaLoad_ = async (): Promise<FolderSyncMeta> => {
  if (folderMeta_) { return folderMeta_ }
  const saved = await folderLocalGet_(kFolderMeta)
  const meta: FolderSyncMeta = saved && typeof saved === "object"
      ? { ...folderDefaultMeta_(), ...saved } : folderDefaultMeta_()
  folderMeta_ = meta
  return meta
}
const folderMetaSave_ = async (): Promise<void> => {
  if (folderMeta_) { await settings_.local_.set({ [kFolderMeta]: folderMeta_ }) }
}
const folderHash_ = (text: string): string => {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(36)
}
const idbOpen_ = (): Promise<any> => new Promise((resolve, reject): void => {
  const idb: any = (globalThis as any).indexedDB
  if (!idb) { reject(new Error("IndexedDB unavailable")); return }
  const req = idb.open("surfcast-sync", 1)
  req.onupgradeneeded = (): void => { req.result.createObjectStore("handles") }
  req.onsuccess = (): void => { resolve(req.result) }
  req.onerror = (): void => { reject(req.error) }
})
const idbHandle_ = async (mode: "get" | "put" | "del", value?: any): Promise<any> => {
  const db = await idbOpen_(), tx = db.transaction("handles", mode === "get" ? "readonly" : "readwrite")
  const req = mode === "get" ? tx.objectStore("handles").get("folder")
    : mode === "put" ? tx.objectStore("handles").put(value, "folder") : tx.objectStore("handles").delete("folder")
  const result = await new Promise<any>((resolve, reject): void => {
    req.onsuccess = (): void => { resolve(req.result) }
    req.onerror = (): void => { reject(req.error) }
  })
  db.close()
  return result
}
export const idbSetFolderHandle_ = async (handle: any): Promise<void> => { await idbHandle_("put", handle) }
export const idbClearFolderHandle_ = async (): Promise<void> => { await idbHandle_("del"); folderMeta_ = null }
const folderRoot_ = async (): Promise<any | null> => {
  const meta = await folderMetaLoad_()
  let handle: any = null
  try { handle = await idbHandle_("get") } catch { handle = null }
  if (!handle || typeof handle.getDirectoryHandle !== "function") {
    meta.state = "disconnected"; await folderMetaSave_(); return null
  }
  meta.folderName = handle.name || meta.folderName
  const perm = await handle.queryPermission({ mode: "readwrite" }).catch((): string => "denied")
  if (perm !== "granted") {
    meta.state = "permission"; await folderMetaSave_(); return null
  }
  return handle
}
const folderData_ = (): Dict<any> => {
  const data: Dict<any> = Object.create(null)
  for (const key of Object.keys(settings_.defaults_).sort()) {
    if (key === "syncProvider" || !shouldSyncKey(key)) { continue }
    const val = (settingsCache_ as Dict<any>)[key], def = (settings_.defaults_ as Dict<any>)[key]
    if (val === def || (def !== null && typeof def === "object" && JSON.stringify(val) === JSON.stringify(def))) {
      continue
    }
    data[key] = key === "keyLayout" && typeof val === "number"
      ? val & ~kKeyLayout.inPrivResistFp_ff : val
  }
  return data
}
const folderEnvelopeText_ = (data: Dict<any>, updatedAt: number): string => {
  const obj: Dict<any> = {
    name: "Surfcast", v: 1, updatedAt, time: updatedAt
    , environment: {
      extension: browser_.runtime.getManifest().version
      , platform: ((globalThis as any).navigator && (globalThis as any).navigator.platform) || ""
    }
  }
  Object.assign(obj, data)
  return JSON.stringify(obj, null, "\t") + "\n"
}
interface FolderEnvelope { text: string; updatedAt: number; data: Dict<any>; environment: string }
const folderParse_ = (text: string): FolderEnvelope => {
  let obj: any
  try { obj = JSON.parse(text) } catch { throw new Error(kFolderFile + " contains invalid JSON") }
  if (!obj || obj.name !== "Surfcast") { throw new Error(kFolderFile + " is not a Surfcast settings file") }
  const data: Dict<any> = {}
  for (const key in settings_.defaults_) {
    if (key in obj && key !== "syncProvider" && shouldSyncKey(key)) { data[key] = obj[key] }
  }
  const env = obj.environment && typeof obj.environment === "object" ? obj.environment : {}
  return {
    text, data, updatedAt: typeof obj.updatedAt === "number" ? obj.updatedAt : +obj.time || 0
    , environment: `${env.platform || ""} · Surfcast ${env.extension || ""}`.trim()
  }
}
// Only a missing entry permits creating a new file. Other failures must stop sync.
const missingFolderEntry_ = (error: Error | null): null => {
  if (error?.name === "NotFoundError") { return null }
  throw error
}
const folderReadRemote_ = async (root: any): Promise<FolderEnvelope | null> => {
  const dir = await root.getDirectoryHandle(kFolderSub, { create: false }).catch(missingFolderEntry_)
  if (!dir) { return null }
  const fh = await dir.getFileHandle(kFolderFile, { create: false }).catch(missingFolderEntry_)
  if (!fh) { return null }
  const file = await fh.getFile()
  return folderParse_(await file.text())
}
const folderWriteRemote_ = async (root: any, text: string, backupText: string | null): Promise<void> => {
  const dir = await root.getDirectoryHandle(kFolderSub, { create: true })
  if (backupText) {
    const bd = await dir.getDirectoryHandle("backups", { create: true })
    const bf = await bd.getFileHandle(Date.now() + ".json", { create: true })
    const bw = await bf.createWritable()
    await bw.write(backupText); await bw.close()
    const names: string[] = []
    const backupValues = bd.values()
    let backupStep: { done?: boolean; value: any }
    while (!(backupStep = await backupValues.next()).done) {
      const entry = backupStep.value
      entry.name && (<RegExpOne> /^\d+\.json$/).test(entry.name) && names.push(entry.name)
    }
    names.sort()
    while (names.length > 5) { await bd.removeEntry(names.shift()!) }
  }
  const fh = await dir.getFileHandle(kFolderFile, { create: true })
  const w = await fh.createWritable()
  await w.write(text); await w.close()
}
const folderApplyRemote_ = (env: FolderEnvelope): void => {
  folderApplying_ = true
  for (const key in settings_.defaults_) {
    if (key === "syncProvider" || !shouldSyncKey(key)) { continue }
    const k = key as keyof SettingsToSync
    setAndPost(k, k in env.data ? env.data[k] : settings_.defaults_[k])
  }
  folderApplying_ = false
}
const folderHasLocalData_ = (): boolean => Object.keys(folderData_()).length > 0
const folderReportError_ = async (meta: FolderSyncMeta, e: Error | null): Promise<void> => {
  meta.state = "error"; meta.lastError = String(e && e.message || e)
  log(kCloud, "folder sync failed:", meta.lastError)
  await folderMetaSave_().catch((): void => { /* best effort */ })
}
/** One check-before-upload pass; returns the resulting state for the UI. */
const folderSync_ = async (choice?: "local" | "remote"): Promise<string> => {
  const meta = await folderMetaLoad_()
  try {
    const root = await folderRoot_()
    if (!root) { return meta.state }
    const remote = await folderReadRemote_(root)
    if (!remote && choice === "remote") { throw new Error(kFolderFile + " is no longer available") }
    if (remote && (choice === "remote" || !choice && remote.updatedAt > meta.lastSyncAt)) {
      if (!choice && !meta.everSynced && folderHasLocalData_()) {
        meta.state = "needs-choice"; await folderMetaSave_(); return meta.state
      }
      folderApplyRemote_(remote)
      meta.lastSyncAt = remote.updatedAt; meta.hash = folderHash_(JSON.stringify(remote.data))
      meta.everSynced = true; meta.state = "ok"; meta.lastError = ""
      await folderMetaSave_(); return meta.state
    }
    const data = folderData_(), hash = folderHash_(JSON.stringify(data))
    if (remote && !choice && hash === meta.hash) {
      meta.state = "ok"; meta.lastError = ""; await folderMetaSave_(); return meta.state
    }
    const now = Date.now()
    await folderWriteRemote_(root, folderEnvelopeText_(data, now), remote ? remote.text : null)
    meta.lastSyncAt = now; meta.hash = hash; meta.everSynced = true; meta.state = "ok"; meta.lastError = ""
    await folderMetaSave_(); return meta.state
  } catch (e) {
    await folderReportError_(meta, e as Error)
    return meta.state
  }
}
export const folderSyncNow_ = (): Promise<string> => queueFolderTask_(() => folderSync_())
/** Resolve a first-connect `needs-choice`: adopt the file, or overwrite it with ours. */
export const folderResolveChoice_ = (useRemote: boolean): Promise<string> =>
  queueFolderTask_(() => folderSync_(useRemote ? "remote" : "local"))
const FolderTrySet = <K extends SettingsNS.LocalSettingNames | keyof SettingsToSync> (key: K
    , value: K extends keyof SettingsToSync ? SettingsToSync[K] | null : null): void => {
  void value
  if (folderApplying_ || key === keyInDownloading || !shouldSyncKey(key)
      || key === "syncProvider") { return }
  if (!folderTimer_) {
    folderTimer_ = setTimeout((): void => {
      folderTimer_ = 0; void folderSyncNow_()
    }, 800) as never
  }
}
const folderStartupCheck_ = async (): Promise<void> => {
  const root = await folderRoot_()
  if (!root) { return }
  const meta = await folderMetaLoad_()
  // Let the normal sync pass report a failed read as well as handle a new file.
  const remote = await folderReadRemote_(root).catch((): undefined => undefined)
  if (!remote || remote.updatedAt > meta.lastSyncAt) {
    void folderSyncNow_()
  }
}
const effectiveSyncProvider_ = (): string =>
  settingsCache_.syncProvider === "folder" ? "folder" : "off"
export const getFolderSyncMeta_ = async (): Promise<FolderSyncMeta> => folderMetaLoad_()
// Let pending writes finish before Options stores a different folder handle.
export const folderDisconnect_ = (): Promise<void> => queueFolderTask_(async (): Promise<void> => {
  const meta = await folderMetaLoad_()
  try {
    await idbClearFolderHandle_()
    folderMeta_ = folderDefaultMeta_()
    await folderMetaSave_()
  } catch (e) { await folderReportError_(folderMeta_ || meta, e as Error) }
})
export const folderStatus_ = async (): Promise<Dict<any>> => {
  const meta = await folderMetaLoad_()
  let remoteUpdatedAt = 0, remoteEnvironment = ""
  const root = await folderRoot_().catch((): any => null)
  if (root) {
    const remote = await folderReadRemote_(root).catch((): null => null)
    if (remote) {
      remoteUpdatedAt = remote.updatedAt; remoteEnvironment = remote.environment
    }
  }
  return {
    state: meta.state, lastSyncAt: meta.lastSyncAt, lastError: meta.lastError
    , folderName: meta.folderName, remoteUpdatedAt, remoteEnvironment
    , localHasData: folderHasLocalData_()
  }
}


updateHooks_.syncProvider = (value: string): void => {
  folderTimer_ && clearTimeout(folderTimer_), folderTimer_ = 0
  if (value === "folder") {
    set_sync_(FolderTrySet)
    void folderStartupCheck_()
  } else {
    set_sync_(blank_)
  }
}

void settings_.ready_.then((): void => {
  if (effectiveSyncProvider_() === "folder") {
    set_sync_(FolderTrySet)
    void folderStartupCheck_()
  } else {
    // Legacy profiles may hold syncProvider="chrome" (browser-account sync,
    // removed): fall back to Off; local settings are untouched.
    const prov = settingsCache_.syncProvider
    prov && prov !== "off" && settings_.set_("syncProvider", "off")
    if (!Build.MV3) {
      let doUpdate = updateToLocal_ === true
      set_updateToLocal_(doUpdate ? null : updateLegacyToLocal!)
      doUpdate && updateLegacyToLocal!(6000)
    }
  }
  Build.MV3 || "showActionIcon" in updateHooks_ ? set_installation_(null)
      : setTimeout((): void => { set_installation_(null) }, 1000)
})
