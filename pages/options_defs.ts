import {
  CurCVer_, OnChrome, OnFirefox, $, $$, nextTick_, post_, enableNextTick_, kReadyInfo, toggleReduceMotion_, OnEdge,
  CurFFVer_, OnSafari, prevent_, bTrans_
} from "./async_bg"
import type {
  AllowedOptions, Checker, PossibleOptionNames, KnownOptionsDataset, OptionErrorType, ExclusionRealNode,
  UniversalNumberOptions
} from "./options_base"
import { bgSettings_, Option_, ExclusionRulesOption_, oTrans_, delayBinding_, didBindEvent_ } from "./options_base"
import type { OptionalPermissionsOption_ } from "./options_permissions"
import { kPgReq } from "../background/page_messages"
import SettingsWithDefaults = SettingsNS.SettingsWithDefaults

Option_.syncToFrontend_ = []

Option_.prototype._onCacheUpdated = function<T extends keyof SettingsNS.AutoSyncedNameMap
    > (this: Option_<T>, func: (this: Option_<T>) => unknown): void {
  const val = func.call(this) as SettingsNS.PersistentSettings[T]
  if (this.field_ === "passEsc" || this.field_ === "ignoreReadonly") {
    this.locked_ || this.normalize_(val)
  } else if (VApi && !this.locked_) {
    const shortKey = bgSettings_.valuesToLoad_[this.field_ as keyof SettingsNS.AutoSyncedNameMap]
    const p = shortKey in bgSettings_.complexValuesToLoad_ ? post_(kPgReq.updatePayload, { key: shortKey, val })
        : Promise.resolve(val)
    void p.then((val2): void => {
      (VApi!.z! as Generalized<NonNullable<VApiTy["z"]>>)[shortKey] = val2 != null ? val2 : val as never
      if (shortKey === "l") {
        const misc = VApi!.y(), root = misc.r, frame = root && root.querySelector("iframe.Omnibar")
        frame && void post_(kPgReq.updateOmniPayload, { key: shortKey,
            val: (val2 != null ? val2 : val as never) as SettingsNS.DirectlySyncedItems[typeof shortKey][1] })
      }
      Option_.onFgCacheUpdated_?.()
    })
  }
}

Option_.prototype._manuallySyncCache = function<T extends "autoDarkMode" | "autoReduceMotion"
    > (this: Option_<T>, func: (this: Option_<T>) => unknown): void {
  const rawVal = func.call(this) as SettingsNS.PersistentSettings[T]
  if (this.locked_) { /* empty */ }
  else if (this.field_ === "autoReduceMotion") {
    const val = rawVal === 1 ? true : rawVal === 0 ? false : matchMedia("(prefers-reduced-motion: reduce)").matches
    VApi && (VApi.z!.m = val)
    toggleReduceMotion_(val)
  } else {
    this.onSave_()
  }
}

Option_.saveOptions_ = async function (skipConfirm?: boolean): Promise<boolean> {
  const arr = Option_.all_, dirty: string[] = []
  bgSettings_.resetCache_()
  // eslint-disable-next-line dot-notation
  const permissions = (arr as Dict<Option_<any>>)["optionalPermissions"] as OptionalPermissionsOption_ | undefined
  const permissionsPromise = permissions && permissions.save_()
  await Promise.all([bgSettings_.preloadCache_(), permissionsPromise])
  for (const i in arr) {
    const opt = arr[i as keyof AllowedOptions]
    if (!opt.saved_ && opt.isDirty_()) {
      dirty.push(opt.i18nName_())
    }
  }
  if (!skipConfirm && dirty.length > 0) {
    let ok = confirm(oTrans_("dirtyOptions", [dirty.join("\n  * ")]))
    if (!ok) {
      return false
    }
  }
  for (const i in arr) {
    const opt = arr[i as keyof AllowedOptions]
    if (!opt.saved_ && !opt.allowToSave_()) {
      return false
    }
  }
  enableNextTick_(kReadyInfo.LOCK)
  arr.exclusionRules.saved_ || await arr.exclusionRules.save_()
  const q: Promise<void>[] = []
  for (const i in arr) {
    const item = arr[i as keyof AllowedOptions]
    item.saved_ || q.push(item.save_())
  }
  await Promise.all(q)
  enableNextTick_(kReadyInfo.NONE, kReadyInfo.LOCK)
  return true
}

Option_.needSaveOptions_ = function (): boolean {
  const arr = Option_.all_
  for (const i in arr) {
    if (!arr[i as keyof AllowedOptions].saved_) {
      return true
    }
  }
  return false
}

Option_.prototype.i18nName_ = function (): string {
  let el: EnsuredMountedHTMLElement | null = this.element_ as EnsuredMountedHTMLElement
  if (this instanceof BooleanOption_) { return el.nextElementSibling.textContent }
  if (OnChrome && Build.MinCVer < BrowserVer.Min$Element$$closest && CurCVer_ < BrowserVer.Min$Element$$closest) {
    while (el && el.localName !== "tr") {
      el = el.parentElement as EnsuredMountedHTMLElement | null
    }
  } else {
    el = el.closest!("tr") as EnsuredMountedHTMLElement | null
  }
  if (!Build.NDEBUG) {
    el = el && el.querySelector(".caption") as EnsuredMountedHTMLElement | null
    if (!el) {
      console.log("[WARNING] No i18n name found for Option #" + this.field_)
      return this.field_
    }
  } else {
    el = el!.querySelector(".caption") as EnsuredMountedHTMLElement
  }
  return (el.innerText as string).replace(<RegExpG> /[\r\n]/g, "")
}

interface NumberChecker extends Checker<"scrollStepSize"> {
  min: number | null; max: number | null; default: number
  check_ (value: number): number
}
// in fact, it's IntegerOption
export class NumberOption_<T extends UniversalNumberOptions> extends Option_<T> {
  override readonly element_: HTMLInputElement
  override previous_: number
  wheelTime_: number
  override checker_: NumberChecker
  override init_ (): void {
    let s: string, i: number
    this.checker_ = {
      min: (s = this.element_.min) && !isNaN(i = parseFloat(s)) ? i : null,
      max: (s = this.element_.max) && !isNaN(i = parseFloat(s)) ? i : null,
      default: 0,
      check_: NumberOption_.Check_
    }
    delayBinding_(this.element_, "input", this.onUpdated_)
    delayBinding_(this.element_, "focus", this.addWheelListener_.bind(this))
    nextTick_((): void => {
      this.checker_.default = bgSettings_.defaults_[this.field_]
    })
  }
  override populateElement_ (value: number): void {
    this.element_.value = "" + value
  }
  override readValueFromElement_ (): number {
    return Math.round(parseFloat(this.element_.value))
  }
  addWheelListener_ (): void {
    const el = this.element_, func = (e: WheelEvent): void => this.onWheel_(e as WheelEvent & ToPrevent),
    onBlur = (): void => {
      el.removeEventListener("wheel", func, {passive: false})
      el.removeEventListener("blur", onBlur)
      this.wheelTime_ = 0
    }
    this.wheelTime_ = 0
    el.addEventListener("wheel", func, {passive: false})
    el.addEventListener("blur", onBlur)
  }
  onWheel_ (event: WheelEvent & ToPrevent): void {
    prevent_(event)
    const oldTime = this.wheelTime_
    let i = Date.now() // safe for time changes
    if (i - oldTime < 100 && i + 99 > oldTime && oldTime) { return }
    this.wheelTime_ = i
    const el = this.element_, inc = (event.deltaY || event.deltaX) > 0, val0 = el.value
    let val: string, func: undefined | ((n: string) => number) | (
          (this: HTMLInputElement, n?: number) => void) = inc ? el.stepUp : el.stepDown
    if (typeof func === "function") {
      func.call(el)
      val = el.value
      el.value = val0
    } else {
      func = parseFloat
      let step = func(el.step) || 1
      i = (+el.value || 0) + (inc ? step : -step)
      isNaN(step = func(el.max)) || (i = Math.min(i, step))
      isNaN(step = func(el.min)) || (i = Math.max(i, step))
      val = "" + i
    }
    return this.atomicUpdate_(val, oldTime > 0, false)
  }
  static Check_ (this: NumberChecker, value: number): number {
    if (isNaN(value)) { value = this.default }
    value = this.min != null ? Math.max(this.min, value) : value
    return this.max != null ? Math.min(this.max, value) : value
  }
}

export class BooleanOption_<T extends keyof AllowedOptions> extends Option_<T> {
  override readonly element_: HTMLInputElement
  override previous_: SettingsWithDefaults[T]
  map_: readonly any[]
  true_index_: 2 | 1
  static readonly map_for_2_ = [false, true] as const
  static readonly map_for_3_ = [false, null, true] as const
  inner_status_: 0 | 1 | 2
  override init_ (): void {
    const el = this.element_ as HTMLInputElement & { dataset: KnownOptionsDataset }
    let map = el.dataset.map
    this.map_ = map ? JSON.parse(map) : el.dataset.allowNull ? BooleanOption_.map_for_3_ : BooleanOption_.map_for_2_
    this.true_index_ = (this.map_.length - 1) as 2 | 1
    if (this.true_index_ > 1) {
      delayBinding_(el, "input", this.onTripleStatusesClicked.bind(this), true)
    }
    delayBinding_(el, "change", this.onUpdated_)
  }
  override populateElement_ (value: SettingsWithDefaults[T]): void {
    // support false/true when .map_ is like [0, 1, 2]
    const is_true = value === true || value === this.map_[this.true_index_]
    this.element_.checked = is_true
    this.element_.indeterminate = this.true_index_ > 1 && value === this.map_[1]
    this.inner_status_ = is_true ? this.true_index_ : Math.max(0, this.map_.indexOf(value)) as 0 | 1 | 2
  }
  override readValueFromElement_ (): SettingsWithDefaults[T] {
    let value = this.element_.indeterminate ? this.map_[1] : this.map_[this.element_.checked ? this.true_index_ : 0]
    return value
  }
  onTripleStatusesClicked (event: Event): void {
    this.inner_status_ = BooleanOption_.ToggleTripleStatuses(this.inner_status_, event)
  }
  static ToggleTripleStatuses (old: 0 | 1 | 2, event: Event): 0 | 1 | 2 {
    const elemenc = event.target as HTMLInputElement
    prevent_(event as EventToPrevent)
    const newVal = old === 2 ? 1 : old ? 0 : 2
    elemenc.indeterminate = old === 2
    elemenc.checked = newVal === 2
    return newVal
  }
  override normalize_(value: SettingsWithDefaults[T]): SettingsWithDefaults[T] {
    if ((this.element_.dataset as KnownOptionsDataset).map && typeof value === "boolean") {
      value = this.map_[value ? this.true_index_ : 0]
    }
    return value
  }
  static ToggleDisabled_ (el: HTMLInputElement, disabled: boolean): void {
    el.disabled = disabled
    const text = el.nextElementSibling as HTMLElement
    text.tabIndex = disabled ? -1 : 0
    OnSafari || OnChrome && Build.MinCVer >= BrowserVer.MinEnsuredAriaProperties ? text.ariaDisabled = disabled || null :
    disabled ? text.setAttribute("aria-disabled", "true") : text.removeAttribute("aria-disabled")
  }
}

export type TextualizedOptionNames = PossibleOptionNames<string | object>
type TextOptionNames = PossibleOptionNames<string>
export class TextOption_<T extends TextualizedOptionNames> extends Option_<T> {
  override readonly element_: TextElement
  override checker_?: Checker<T> & { ops_?: string[], status_: 0 | 1 | 2 | 3 }
  _lastError = false
  override init_ (): void {
    const converter = (this.element_.dataset as KnownOptionsDataset).converter || ""
    const ops = converter ? converter.split(" ") : []
    delayBinding_(this.element_, "input", this.onUpdated_)
    if (ops.length > 0) {
      (this as any as TextOption_<TextOptionNames>).checker_ = {
        ops_: ops,
        status_: 0,
        check_: TextOption_.normalizeByOps_
      }
    }
  }
  override fetch_ (): void | Promise<void> {
    let p = super.fetch_()
    const checker = this.checker_
    if (checker) {
      // allow old users to correct mistaken chars and save
      checker.status_ = 0
      if (!p) {
        checker.status_ = checker.check_(this.previous_) === this.previous_ ? 1 : 0
      } else {
        p = p.then((): void => {
          checker.status_ = checker.check_(this.previous_) === this.previous_ ? 1 : 0
        })
      }
    }
    return p
  }
  override populateElement_ (value: AllowedOptions[T] | string, enableUndo?: boolean): void {
    // not replace spaces with \xa0 - the old issue is not reproducible even on Chrome 35/48 + Win 10
    const value2 = OnEdge ? this.formatValue_(value).replace(<RegExpG> / /g, "\xa0") : this.formatValue_(value)
    if (enableUndo !== true) {
      this.element_.value = value2
    } else {
      this.atomicUpdate_(value2, true, true)
    }
  }
  readRaw_ (): string { return this.element_.value.trim().replace(<RegExpG> /\xa0/g, " ") }
  formatValue_ (value: AllowedOptions[T] | string): string { return value as string }
  /** @returns `string` in fact */
  override readValueFromElement_ (): AllowedOptions[T] {
    let value = this.readRaw_()
    const checker = (this as any as TextOption_<TextOptionNames>).checker_
    if (value && checker && checker.check_ === TextOption_.normalizeByOps_) {
      checker.status_ |= 2
      value = TextOption_.normalizeByOps_.call(checker, value)
      checker.status_ &= ~2
    }
    return value as AllowedOptions[T]
  }
  override doesPopulateOnSave_ (val: AllowedOptions[T]): boolean { return this.formatValue_(val) !== this.readRaw_() }
  showError_ (msg: string, tag?: OptionErrorType | null): void {
    const hasError = !!msg
    if (!hasError && !this._lastError) { return }
    this._lastError = hasError
    TextOption_.showError_(msg, tag, this.element_)
  }
  static showError_ (msg: string, tag: OptionErrorType | null | undefined, el: HTMLElement): void {
    const hasError = !!msg
    const { classList: cls, parentElement: par } = el as EnsuredMountedHTMLElement
    let errEl = el.nextElementSibling as HTMLElement | null
    errEl = errEl && errEl.classList.contains("tip") ? errEl : null
    if (!hasError && !errEl) { return }
    nextTick_((): void => {
      if (hasError) {
        if (errEl == null) {
          errEl = document.createElement("div")
          errEl.className = "tip"
          OnChrome && Build.MinCVer < BrowserVer.MinEnsured$ParentNode$$appendAndPrepend
              ? par.insertBefore(errEl, el.nextElementSibling as Element | null) : el.after!(errEl)
        }
        errEl.textContent = msg
        tag !== null && cls.add(tag || "has-error")
      } else {
        cls.remove("has-error"), cls.remove("highlight")
        errEl && errEl.remove()
      }
    })
  }
  static normalizeByOps_ (this: NonNullable<TextOption_<TextOptionNames>["checker_"]>, value: string): string {
    const ops = this.ops_!
    ops.indexOf("lower") >= 0 ? value = value.toUpperCase().toLowerCase()
    : ops.indexOf("upper") >= 0 ? (value = value.toLowerCase().toUpperCase()) : 0
    value = OnChrome && Build.MinCVer < BrowserVer.Min$String$$Normalize && !value.normalize ? value : value.normalize()
    if (ops.indexOf("chars") < 0 || this.status_ & 2 && !(this.status_ & 1)) {
      return value
    }
    let str2 = ""
    for (let ch of value.replace(<RegExpG> /\s/g, "")) {
      if (!str2.includes(ch)) {
        str2 += ch
      }
    }
    return str2
  }
}

export class NonEmptyTextOption_<T extends TextOptionNames> extends TextOption_<T> {
  override readValueFromElement_ (): string {
    if (!this.element_.value.trim()) {
      this.populateElement_(bgSettings_.defaults_[this.field_], true)
    }
    return super.readValueFromElement_()
  }
}

export class CssSelectorOption_<T extends "passEsc" | "ignoreReadonly"> extends NonEmptyTextOption_<T> {
  override readRaw_ (): string {
    const value = super.readRaw_()
    return value.replace(<RegExpOne> /:default\([^)]*\)/, GlobalConsts.kCssDefault)
  }
  override formatValue_(value: string): string {
    value = value.replace(<RegExpG & RegExpSearchable<1>> /(?:^# |\/\/)[^\n]*|([,>] ?)(?!$|\n)/g, (full, s): string => {
      return s ? s !== ">" ? ", " : " > " : full
    })
    value = value.replace(<RegExpOne&RegExpSearchable<2>>/(^|\n):default(?!\()(, \S)?/, (_, prefix, suffix): string => {
      const val_with_default = `${GlobalConsts.kCssDefault}(${this.getRealDefault()})`
      return prefix + CssSelectorOption_.WrapAndOutput_(val_with_default) + (suffix ? ",\n" + suffix[2] : "")
    })
    return value
  }
  getRealDefault(): string {
    return bTrans_((this.field_ === "passEsc" ? "" + kTip.defaultPassEsc : "" + kTip.defaultIgnoreReadonly))
  }
  static WrapAndOutput_ (line: string): string {
    const hostSep = line.indexOf("##")
    let str = hostSep >= 0 ? line.slice(0, hostSep + 2) : ""
    let output = ""
    line = hostSep >= 0 ? line.slice(hostSep + 2) : line
    line = line.replace(<RegExpSearchable<1>> /,|>/g, s => s === "," ? ", " : " > ").trimRight()
    for (const i of line.split(", ")) {
      if (str && str.length + i.length > 62) {
        output = str.endsWith("#") ? str : (output ? output + "\n" : "") + str + ","
        str = "  " + i
      } else {
        str = str ? str + (str.endsWith("#") ? "" : ", ") + i : i
      }
    }
    return str ? (output ? output + "\n" : "") + str.trimRight() : output
  }
}

export type JSONOptionNames = PossibleOptionNames<object>
export class JSONOption_<T extends JSONOptionNames> extends TextOption_<T> {
  override formatValue_ (obj: AllowedOptions[T]): string {
    const one = this.element_ instanceof HTMLInputElement, s0 = JSON.stringify(obj, null, one ? 1 : 2)
    return one ? s0.replace(<RegExpG & RegExpSearchable<1>> /(,?)\n\s*/g, (_, s) => s ? ", " : "") : s0
  }
  override readValueFromElement_ (): AllowedOptions[T] {
    let value = super.readValueFromElement_(), obj: AllowedOptions[T] = null as never
    if (value) {
      try {
        obj = JSON.parse<AllowedOptions[T]>(value as AllowedOptions[T] & string)
      } catch { /* empty */ }
    } else {
      obj = bgSettings_.defaults_[this.field_]
      this.populateElement_(obj, true)
    }
    return obj
  }
  static stableClone_<T> (src: T): T {
    if (!src || typeof src !== "object") { return src }
    if (src instanceof Array) { return src.map(JSONOption_.stableClone_) as T }
    const dest: Dict<unknown> = {}
    for (let key of Object.keys(src).sort()) {
      dest[key] = JSONOption_.stableClone_((src as Dict<unknown>)[key])
    }
    return dest as T
  }
  override areEqual_ (a: object, b: object): boolean {
    return JSON.stringify(a) === JSON.stringify(JSONOption_.stableClone_(b))
  }
  override normalize_(value: object): SettingsNS.PersistentSettings[T] {
    return JSONOption_.stableClone_(value) as SettingsNS.PersistentSettings[T]
  }
}

export class MaskedText_<T extends TextOptionNames> extends TextOption_<T> {
  override readonly element_: HTMLTextAreaElement
  masked_: boolean
  _myCancelMask: (() => void) | null
  override init_ (): void {
    super.init_()
    this.masked_ = true
    this._myCancelMask = this.cancelMask_.bind(this);
    delayBinding_(this.element_, "focus", this._myCancelMask)
  }
  cancelMask_ (): void {
    if (!this._myCancelMask) { return }
    this.element_.removeEventListener("focus", this._myCancelMask)
    this.element_.classList.remove("masked")
    this._myCancelMask = null
    this.masked_ = false
    this.element_.removeAttribute("placeholder")
    void this.fetch_()
  }
  override populateElement_ (value: AllowedOptions[T], enableUndo?: boolean): void {
    if (this.masked_) {
      this.element_.placeholder = oTrans_("clickToUnmask")
      return
    }
    super.populateElement_(value, enableUndo)
  }
  override readRaw_(): string {
    return this.masked_ ? this.previous_ : super.readRaw_()
  }
}

TextOption_.prototype.atomicUpdate_ = NumberOption_.prototype.atomicUpdate_ = function(
    value: string, undo: boolean, locked: boolean): void {
  const input = this.element_, initialValue = input.value
  let selection = input.selectionDirection !== "backward" ? input.selectionEnd : input.selectionStart
  let newFocused = false
  if (undo) {
    this.locked_ = true
    newFocused = document.activeElement !== input
    newFocused && input.focus()
    if (document.activeElement !== input) {
      /* a hidden element (the JSON textarea behind the Launcher GUI) cannot take
         focus, and execCommand would edit whatever is focused instead - often the
         settings search box, which then shows the JSON text */
      input.value = value
      this.locked_ = false
      return
    }
    document.execCommand("undo")
  }
  this.locked_ = locked
  if (document.activeElement !== input) {
    input.value = value
    this.locked_ = false
    return
  }
  if (selection == null) {
    input.select()
    document.execCommand("insertText", false, value)
    if (OnFirefox && Build.MinFFVer < FirefoxBrowserVer.MinInputSupportExecCommand
        && CurFFVer_ < FirefoxBrowserVer.MinInputSupportExecCommand) {
      if (input.value !== value) { input.value = value }
    }
    newFocused && this.element_.blur()
  } else {
  const oldValue = undo ? input.value : initialValue
  let left = input.scrollLeft, top = input.scrollTop
  let diffStart = 0, diffLast = oldValue.length - 1, newLast = value.length - 1
  let limit = Math.min(diffLast, newLast)
  while (diffStart <= limit && oldValue[diffStart] === value[diffStart]) { diffStart++ }
  limit = Math.max(diffStart, diffLast - (newLast - diffStart))
  while (limit <= diffLast && oldValue[diffLast] === value[newLast]) { diffLast--, newLast-- }
  input.setSelectionRange(diffStart, diffLast + 1)
  const diffValue = value.slice(diffStart, newLast + 1)
  document.execCommand("insertText", false, diffValue)
  if (OnFirefox && Build.MinFFVer < FirefoxBrowserVer.MinInputSupportExecCommand
      && CurFFVer_ < FirefoxBrowserVer.MinInputSupportExecCommand) {
    if (input.value !== value) {
      input.value = value
      this.onUpdated_()
    }
  }
  newFocused && input.blur()
  if (initialValue !== oldValue) {
    diffStart = 0, diffLast = initialValue.length - 1, newLast = value.length - 1
    limit = Math.min(diffLast, newLast)
    while (diffStart <= limit && initialValue[diffStart] === value[diffStart]) { diffStart++ }
    limit = Math.max(diffStart, diffLast - (newLast - diffStart))
    while (limit <= diffLast && initialValue[diffLast] === value[newLast]) { diffLast--, newLast-- }
  }
  if (!selection) {
    left = top = 0
  } else if (selection === initialValue.length) {
    left = input.scrollWidth, top = input.scrollHeight
    selection = value.length
  } else if (selection < diffStart) { /* empty */ }
  else if (selection > diffLast) {
    selection += newLast - diffLast
  } else {
    const oldOffset = initialValue.slice(0, selection).split("\n"), rows = oldOffset.length
    const newOffset = value.split("\n").slice(0, rows)
    newOffset.length === rows && (newOffset[rows - 1] = newOffset[rows - 1].slice(0, oldOffset[rows - 1].length))
    selection = newOffset.reduce((i, j): number => i + j.length, 0) + newOffset.length - 1
  }
  input.scrollTo(left, top)
  input.setSelectionRange(selection, selection)
  }
  this.locked_ = false
}

ExclusionRulesOption_.prototype.onRowChange_ = function (this: ExclusionRulesOption_, isAdd: number): void {
  if (this.list_.length !== isAdd) { return }
  const el = $("#exclusionToolbar"), options = $$("[data-model]", el)
  el.style.visibility = "" // keep visible when empty so "Add rule" stays reachable (no default Gmail rule anymore)
  for (const optionEl of options) {
    const opt = Option_.all_[optionEl.id as keyof AllowedOptions],
    style = (opt.element_.parentNode as HTMLElement).style
    style.visibility = isAdd || opt.saved_ ? "" : "visible"
    style.display = !isAdd && opt.saved_ ? "none" : ""
  }
}

export const exportBtn_ = $<HTMLButtonElement>("#exportButton")
export let savedStatus_: (newStat?: boolean | null) => boolean
/** Post-save bookkeeping (formerly the Save button's virtually=false click):
 * flush synced-frontend updates, re-enable Export, clear the dirty state.
 * Auto-save is the only save path now — there is no Save button. */
export const markSaved_ = (): void => {
  const toSync = Option_.syncToFrontend_;
  Option_.syncToFrontend_ = [];
  exportBtn_.disabled = false;
  savedStatus_(false)
  window.onbeforeunload = null as never;
  if (toSync.length === 0) { return; }
  setTimeout((toSync1: typeof Option_.syncToFrontend_): void => {
    void post_(kPgReq.notifyUpdate, toSync1.map(key => bgSettings_.valuesToLoad_[key]))
  }, 100, toSync)
}
export let registerClass_: (type: string, cls: new (el: HTMLElement, cb: () => void) => Option_<"nextPatterns">) => void

export const createNewOption_ = ((): <T extends keyof AllowedOptions> (_element: HTMLElement) => Option_<T> => {
  let status = false
  savedStatus_ = newStat => status = newStat != null ? newStat : status
  /* Auto-save: after edits stop for a short pause, save everything through the
   * normal save pipeline (same synced-frontend broadcast as a manual save, but
   * without the external-change confirm() dialog). Ctrl/Cmd+Enter still saves
   * immediately. A failed save (e.g. invalid input) simply stays dirty, so the
   * next edit retries. */
  let autoSaveTimer: ReturnType<typeof setTimeout> | null = null
  let autoSaving = false
  const scheduleAutoSave_ = (): void => {
    autoSaveTimer && clearTimeout(autoSaveTimer)
    autoSaveTimer = setTimeout((): void => {
      autoSaveTimer = null
      if (!status || autoSaving) { return }
      autoSaving = true
      void Option_.saveOptions_(true).then((changed): void => {
        autoSaving = false
        if (changed) {
          didBindEvent_("click")
          markSaved_()
        }
      }).catch((e): void => {
        autoSaving = false
        Build.NDEBUG || console.warn("Auto-save of options failed:", e)
      })
    }, 700)
  }
  const onUpdated = function <T extends keyof AllowedOptions>(this: Option_<T>): unknown {
    if (this.locked_) { return }
    const rawVal = this.readValueFromElement_()
    if (this.saved_ = this.areEqual_(this.previous_, rawVal)) {
      autoSaveTimer && (clearTimeout(autoSaveTimer), autoSaveTimer = null)
      if (status && !Option_.needSaveOptions_()) {
        exportBtn_.disabled = false
        savedStatus_(false)
        window.onbeforeunload = null as never
      }
      return rawVal
    } else if (status) {
      scheduleAutoSave_()
      return rawVal
    }
    window.onbeforeunload = onBeforeUnload
    savedStatus_(true)
    if (OnFirefox) {
      exportBtn_.blur()
    }
    exportBtn_.disabled = true
    scheduleAutoSave_()
    return rawVal
  }

  const types = {
    Number: NumberOption_, Boolean: BooleanOption_,
    Text: TextOption_, NonEmptyText: NonEmptyTextOption_, JSON: JSONOption_, MaskedText: MaskedText_,
    ExclusionRules: ExclusionRulesOption_, CssSelector: CssSelectorOption_,
  }
  const createOption = <T extends keyof AllowedOptions> (element: HTMLElement): Option_<T> => {
    const cls = types[(element.dataset as KnownOptionsDataset).model as "Text"]
    const instance = new cls(element as TextElement, onUpdated)
    return Option_.all_[instance.field_] = instance as any
  }
  Option_.suppressPopulate_ = true
  for (const el of ($$('[data-model]:not([data-model=""])') as HTMLElement[])) { createOption(el) }
  registerClass_ = (name, cls) => { (types as Dict<new (el: any, cb: () => void) => any>)[name] = cls }
  return createOption
})()

{
  const exclusionRules = Option_.all_.exclusionRules, table = exclusionRules.$list_
  table.ondragstart = (event): void => {
    const dragged = event.target as HTMLTableRowElement | HTMLInputElement
    const cur = document.activeElement!
    if (cur.localName === "input") { cur !== dragged && prevent_(event as Event as EventToPrevent); return }
    exclusionRules.dragged_ = dragged as HTMLTableRowElement
    dragged.style.opacity = "0.5"
    if (OnFirefox) {
      event.dataTransfer.setData("text/plain", "")
    }
  }
  table.ondragend = (): void => {
    const dragged = exclusionRules.dragged_
    exclusionRules.dragged_ = null
    dragged && (dragged.style.opacity = "")
  }
  table.ondragover = (event): void => { exclusionRules.dragged_ && prevent_(event) }
  table.ondrop = (event): void => {
    prevent_(event)
    const dragged = exclusionRules.dragged_
    if (!dragged) { return }
    let target: Element | null = event.target as Element
    if (OnChrome && Build.MinCVer < BrowserVer.Min$Element$$closest && CurCVer_ < BrowserVer.Min$Element$$closest) {
      while (target && target.classList.contains("exclusionRule")) {
        target = target.parentElement as SafeHTMLElement | null
      }
    } else {
      target = target.closest!(".exclusionRule")
    }
    if (!target || dragged === target) { return }
    OnChrome && Build.MinCVer < BrowserVer.MinEnsured$ParentNode$$appendAndPrepend
        ? exclusionRules.$list_.insertBefore(dragged, target) : target.before!(dragged)
    const list = exclusionRules.list_, srcNode = (dragged.querySelector(".pattern") as ExclusionRealNode).vnode,
    targetNode = (target.querySelector(".pattern") as ExclusionRealNode).vnode
    list.splice(list.indexOf(srcNode), 1)
    list.splice(list.indexOf(targetNode), 0, srcNode)
    exclusionRules.onUpdated_()
  }
}

const keyMappingsOption_ = Option_.all_.keyMappings
const normalizeKeyMappings = (value: string, leaderNow?: string): string => {
  const re = new RegExp(`^${kMappingsFlag.char0}${kMappingsFlag.char1}[^\\n]*|^[^]`
      , "gm" as "g") as RegExpG & RegExpSearchable<0>
  let arr: RegExpExecArray | null
  while (arr = re.exec(value)) {
    const line = arr[0]
    if (!line || line[0] === "\n") { /* empty */ }
    else if (line[0] !== kMappingsFlag.char0) { break }
    else if (line[1] === kMappingsFlag.char1) {
      const flag = line.slice(2).trim()
      if (flag === kMappingsFlag.noCheck) {
        value = value.slice(0, arr.index) + value.slice(arr.index + line.length).trimLeft()
        break
      }
    }
  }
  value = value.replace(<RegExpG> /\.activateMode(?:To)?/g, ".activate")
  /* Repair rows corrupted by an earlier bad leader rewrite (junk 1-2 letter prefix glued
   * before an angled former-leader token, e.g. `map cs<space>va …`): re-prefix them with
   * the current leader on every fetch/save normalization, so the stored text the
   * background builds its registry (and which-key labels) from is clean. */
  if (typeof leaderNow === "string" && leaderNow && isValidLeaderKeyOption_(leaderNow)) {
    value = value.replace(<RegExpG & RegExpSearchable<3>> /(^|\n)(map )(?:[a-z]{1,2})<[^>]+>(v\S+)/g
        , (_full, pre, mapKw, tail): string => pre + mapKw + leaderNow + tail)
  }
  return value
}
keyMappingsOption_.innerFetch_ = function (): Promise<string> | string {
  const val = (Option_.prototype as Option_<"keyMappings">).innerFetch_.call(this)
  const leaderNow = (((leaderKeyOption_.previous_ as string | null) || "")).trim()
  return val instanceof Promise
      ? val.then(v => normalizeKeyMappings(v, leaderNow))
      : normalizeKeyMappings(val, leaderNow)
}
/* Synchronous (the save path must not depend on another option's fetch/cache state):
 * repair target is the live leader field value, falling back to the saved leader. */
keyMappingsOption_.normalize_ = function (value: string): string {
  const domLeader = (leaderKeyOption_.element_ as HTMLInputElement).value.trim()
  const prevLeader = (((leaderKeyOption_.previous_ as string | null) || "")).trim()
  return Option_.prototype.normalize_.call(this, normalizeKeyMappings(value, domLeader || prevLeader))
}
export const onKeyMappingsError_ = (err: string | true): void => {
  err === true ? keyMappingsOption_.showError_(oTrans_("ignoredNonEN"), null)
  : keyMappingsOption_.showError_(err)
}

const linkHintCharactersOption_ = Option_.all_.linkHintCharacters
const linkHintNumbersOption_ = Option_.all_.linkHintNumbers
const filterLinkHintsOption_ = Option_.all_.filterLinkHints
linkHintCharactersOption_.onSave_ = linkHintNumbersOption_.onSave_ = function (): void {
  this.showError_(!this.element_.style.display && this.previous_.length < GlobalConsts.MinHintCharSetSize
      ? "Too few characters for LinkHints" : "")
}
filterLinkHintsOption_.onSave_ = function (): void {
  nextTick_((): void => {
    const enableFilterLinkHints = filterLinkHintsOption_.readValueFromElement_() // also used during change events
    linkHintNumbersOption_.element_.style.display = enableFilterLinkHints ? "" : "none"
    linkHintCharactersOption_.element_.style.display = enableFilterLinkHints ? "none" : ""
    /* waitForEnter stays toggleable even when filtering is off: disabling it
       made the switch look broken (it silently ignored clicks). It only has an
       effect while filtering hints, which its help text explains. */
    void linkHintCharactersOption_.onSave_()
    void linkHintNumbersOption_.onSave_()
  })
}
delayBinding_(filterLinkHintsOption_.element_, "change", filterLinkHintsOption_.onSave_, true)

const leaderKeyOption_ = Option_.all_.leaderKey
export const isValidLeaderKeyOption_ = (value: string): boolean => {
  const v = value.trim()
  return v.length === 1 ? !(<RegExpOne> /[0-9\- \t]/).test(v)
    : (<RegExpOne> /^<(?!<)(?:.-){0,4}.\w*?(?::i)?>$/).test(v) && !(<RegExpI> /^<esc(ape)?>$/).test(v)
}
leaderKeyOption_.normalize_ = function (value: string): string {
  return value.trim()
}
leaderKeyOption_.onSave_ = function (): void {
  const previous = (this.previous_ as string).trim()
  /* Empty is the deliberate cleared state (pill placeholder + <space> fallback), not an error. */
  this.showError_(!previous || isValidLeaderKeyOption_(previous)
    ? "" : "Invalid leader key: enter one key, e.g. <space>, , or <c-/> (falling back to <space>)")
}

/** Map a keydown to the surfcast token for that stroke (`<c-space>` for Ctrl+Space),
 * mirroring `getMappedKey` in content/key_handler: `a-`/`c-`/`m-` prefixes, an `s-`
 * only with a base modifier and a cased key (or a long key name), long names lowercased.
 * Returns "" for modifier-only/dead keydowns, which never complete a shortcut alone. */
export const leaderKeyFromEvent_ = (event: { key?: string, code?: string, altKey: boolean, ctrlKey: boolean, metaKey: boolean, shiftKey: boolean }): string => {
  /* Some macOS/Chrome combos report Ctrl+Space with an unusable key ("\u0000"/"Unidentified");
   * fall back to the physical code for Space in that case. */
  const rawKey = event.key
  const key = !rawKey || rawKey === "\u0000" || rawKey === "Dead" || rawKey === "Unidentified" || rawKey === "AltGraph"
      ? (event.code === "Space" || rawKey === "\u0000" ? " " : rawKey) : rawKey
  if (!key || key === "Dead" || key === "Unidentified" || key === "AltGraph"
      || key === "Control" || key === "Shift" || key === "Alt" || key === "Meta" || key === "OS") { return "" }
  const name = key === " " || key === "Spacebar" ? "space"
      : key === "Escape" ? "esc"
      : key.length > 1 ? (key.startsWith("Arrow") ? key.slice(5) : key).toLowerCase() : key
  const isLong = name.length > 1
  const baseMod = `${event.altKey ? "a-" : ""}${event.ctrlKey ? "c-" : ""}${event.metaKey ? "m-" : ""}`
  const mod = event.shiftKey && (isLong || baseMod && name.toUpperCase() !== name.toLowerCase())
      ? baseMod + "s-" : baseMod
  return !isLong && !mod ? name : `<${mod}${name.toLowerCase()}>`
}

/** Human label for a leader token for the pill field: `<c-space>` -> "Ctrl+Space"
 * (or "⌃ Space" when `useSymbols`). Empty/invalid falls back to the raw token / "Space". */
export const formatLeaderKey_ = (token: string, useSymbols: boolean): string => {
  const value = token.trim()
  if (!value) { return "Space" }
  if (value.length === 1) { return value === " " ? "Space" : value }
  const inner = value.startsWith("<") && value.endsWith(">") ? value.slice(1, -1) : value
  const modLabels: string[] = []
  let rest = inner
  for (;;) {
    const prefix = rest.slice(0, 2)
    if (prefix === "a-") { modLabels.push(useSymbols ? "⌥" : "Alt") }
    else if (prefix === "c-") { modLabels.push(useSymbols ? "⌃" : "Ctrl") }
    else if (prefix === "m-") { modLabels.push(useSymbols ? "⌘" : "Meta") }
    else if (prefix === "s-") { modLabels.push(useSymbols ? "⇧" : "Shift") }
    else { break }
    rest = rest.slice(2)
  }
  const keyLabels: Dict<string> = {
    space: "Space", esc: "Esc", escape: "Esc", enter: "Enter", tab: "Tab", backspace: "Backspace",
    delete: "Delete", insert: "Insert", left: "←", right: "→", up: "↑", down: "↓",
    pageup: "Page Up", pagedown: "Page Down", home: "Home", end: "End"
  }
  const keyLabel = keyLabels[rest.toLowerCase()]
      || (rest.length === 1 || (<RegExpOne> /^f\d+$/i).test(rest) ? rest.toUpperCase() : rest)
  return modLabels.length ? (useSymbols ? modLabels.join("") + " " + keyLabel : [...modLabels, keyLabel].join("+")) : keyLabel
}

/* Leader pill field (macOS-style shortcut recorder over the hidden #leaderKey input,
 * which stays the source of truth): the pill shows the formatted current leader,
 * clicking it enters a waiting/recording state and the next keydown's token is written
 * into the input and auto-saved; the × segment clears it (falling back to <space>). */
{
  const recordBtn_ = $("#leaderKeyRecord") as HTMLButtonElement | null
  const clearBtn_ = $("#leaderKeyClear") as HTMLButtonElement | null
  const hintEl_ = $("#leaderKeyHint") as HTMLElement | null
  const leaderInput_ = leaderKeyOption_.element_ as HTMLInputElement
  if (recordBtn_ && hintEl_) {
    const useSymbols_ = (<RegExpOne> /Mac|iPhone|iPad/).test(navigator.platform || "")
    const idleLeaderHint_ = (token: string): string => token
        ? `Leader key: ${formatLeaderKey_(token, useSymbols_)} — built-in leader shortcuts start with it.`
        : "No leader key yet — pick one; built-in leader shortcuts use Space until then."
    let recording_ = false
    let lastLeaderToken_: string | null = null
    const syncLeaderPill_ = (): void => {
      if (recording_) { return }
      const token = leaderInput_.value.trim()
      /* Unset is the default state: prompt for a choice instead of showing a key. */
      recordBtn_.textContent = token ? formatLeaderKey_(token, useSymbols_) : "Set shortcut"
      recordBtn_.classList.toggle("is-placeholder", !token)
      recordBtn_.title = token
          ? `Leader key: ${token} — click, then press a shortcut to change it`
          : "No leader key yet — click, then press the shortcut to use as the leader key, e.g. Space or Ctrl+Space"
      /* The idle hint follows the pill: when the saved leader arrives after the empty
       * state (or the value is cleared), replace the stale empty/set hint. Custom status
       * text from recording (e.g. "Leader set to…") stays untouched. */
      const curHint = hintEl_.textContent
      if (!curHint || curHint === idleLeaderHint_(lastLeaderToken_ ?? "")) {
        hintEl_.textContent = idleLeaderHint_(token)
      }
      lastLeaderToken_ = token
      /* Right segment: idle = × (clear, only when a leader is set); recording = ↺ (cancel recording). */
      if (clearBtn_) {
        clearBtn_.hidden = !token
        clearBtn_.textContent = "×"
        clearBtn_.title = "Clear leader (falls back to Space)"
        clearBtn_.setAttribute("aria-label", "Clear leader key")
      }
    }
    leaderInput_.addEventListener("input", syncLeaderPill_)
    const populateLeader_ = leaderKeyOption_.populateElement_.bind(leaderKeyOption_)
    leaderKeyOption_.populateElement_ = (value, enableUndo): void => {
      populateLeader_(value, enableUndo)
      syncLeaderPill_()
    }
    syncLeaderPill_()
    /* × click: clear the current leader and immediately switch the pill into the
     * Type Shortcut recording state, so the next chord pressed replaces it (auto-saved
     * via the input dispatch). The pre-clear token is remembered so cancelling the
     * recording (↺ segment, Esc, or clicking the pill again) restores it unchanged. */
    let preClearToken_: string | null = null
    const cancelRecording_ = (): void => {
      if (preClearToken_ !== null) {
        leaderInput_.value = preClearToken_
        leaderInput_.dispatchEvent(new Event("input", { bubbles: true }))
        preClearToken_ = null
      }
      stopRecording_("Recording cancelled — leader unchanged.")
    }
    clearBtn_ && clearBtn_.addEventListener("click", (): void => {
      if (recording_) { /* ↺ segment while recording: cancel, keep current leader */
        cancelRecording_()
        return
      }
      preClearToken_ = leaderInput_.value
      leaderInput_.value = ""
      leaderInput_.dispatchEvent(new Event("input", { bubbles: true }))
      startRecording_()
    })
    const stopRecording_ = (hint: string): void => {
      recording_ = false
      recordBtn_.classList.remove("recording")
      recordBtn_.setAttribute("aria-pressed", "false")
      hintEl_.textContent = hint
      removeEventListener("keydown", onLeaderKeydown_, true)
      removeEventListener("keyup", onLeaderKeyup_, true)
      removeEventListener("blur", onLeaderBlur_)
      leaderWaitTimer_ && clearTimeout(leaderWaitTimer_)
      leaderWaitTimer_ = null
      syncLeaderPill_()
      /* Drop focus so the Space keyup ending a capture cannot re-activate the pill
       * as a click and restart recording. */
      recordBtn_.blur()
    }
    /* Do not cancel on window blur: OS-reserved chords (e.g. ⌘Space/⌃Space on macOS)
     * blur the window without ever delivering a keydown; keep waiting so another
     * chord can still be captured when focus returns. If no keydown arrived at all
     * since recording started, the OS almost certainly swallowed the chord itself. */
    let sawKeydown_ = false
    const interceptedHint_ = "macOS intercepted that shortcut before Chrome saw it (e.g. ⌃Space switches input source, ⌘Space opens Spotlight). "
        + "Disable it in System Settings → Keyboard → Shortcuts, or press a different chord."
    const onLeaderBlur_ = (): void => {
      hintEl_.textContent = sawKeydown_
          ? "Recording paused — macOS may have intercepted that shortcut (e.g. ⌘Space opens Spotlight). "
            + "Press a different chord here, or disable it in System Settings → Keyboard → Shortcuts."
          : "Recording paused — " + interceptedHint_
    }
    /* If only modifiers arrive and no main key follows, macOS is likely swallowing the
     * main key (Ctrl/Cmd+Space); say so instead of waiting silently forever. */
    let leaderWaitTimer_: ReturnType<typeof setTimeout> | null = null
    const armLeaderWaitTimer_ = (): void => {
      leaderWaitTimer_ && clearTimeout(leaderWaitTimer_)
      leaderWaitTimer_ = setTimeout((): void => {
        if (recording_ && !sawKeydown_) { hintEl_.textContent = interceptedHint_ }
      }, 1500)
    }
    const completeLeaderCapture_ = (token: string): void => {
      leaderInput_.value = token
      leaderInput_.dispatchEvent(new Event("input", { bubbles: true }))
      preClearToken_ = null
      stopRecording_(`Leader set to ${formatLeaderKey_(token, useSymbols_)} — built-in leader shortcuts now start with it.`)
    }
    const onLeaderKeydown_ = (event: KeyboardEventToPrevent): void => {
      if (event.key === "Escape") {
        event.preventDefault()
        cancelRecording_()
        return
      }
      const token = leaderKeyFromEvent_(event)
      if (token) { sawKeydown_ = true }
      if (!token) { /* modifier (or dead) key alone: show the partial chord, keep waiting */
        event.preventDefault()
        const parts: string[] = []
        event.ctrlKey && parts.push("Ctrl")
        event.metaKey && parts.push("⌘")
        event.altKey && parts.push("Alt")
        event.shiftKey && parts.push("Shift")
        hintEl_.textContent = `Waiting… ${parts.join("+")}${parts.length ? "+" : ""}— press the main key (e.g. Ctrl+Space).`
        armLeaderWaitTimer_()
        return
      }
      event.preventDefault()
      event.stopPropagation()
      if (!isValidLeaderKeyOption_(token)) {
        hintEl_.textContent = `"${token}" can't be a leader (digits, − and Esc aren't allowed) — press another key, or Esc to cancel.`
        return
      }
      completeLeaderCapture_(token)
    }
    /* Fallback for OS-swallowed keydowns (e.g. Ctrl+Space taken by macOS input-source
     * switching): the keyup often still reaches Chrome with modifiers intact, so a
     * keyup for a key whose keydown never arrived completes the capture instead.
     * Normal chords stop recording at keydown, so their keyup never reaches this. */
    const onLeaderKeyup_ = (event: KeyboardEventToPrevent): void => {
      if (sawKeydown_) { return }
      const token = leaderKeyFromEvent_(event)
      if (!token) { return }
      event.preventDefault()
      event.stopPropagation()
      if (!isValidLeaderKeyOption_(token)) {
        hintEl_.textContent = `"${token}" can't be a leader (digits, − and Esc aren't allowed) — press another key, or Esc to cancel.`
        return
      }
      completeLeaderCapture_(token)
    }
    const startRecording_ = (): void => {
      sawKeydown_ = false
      recording_ = true
      recordBtn_.classList.add("recording")
      recordBtn_.setAttribute("aria-pressed", "true")
      recordBtn_.textContent = "Type Shortcut"
      if (clearBtn_) {
        clearBtn_.hidden = false
        clearBtn_.textContent = "↺"
        clearBtn_.title = "Cancel recording"
        clearBtn_.setAttribute("aria-label", "Cancel recording")
      }
      hintEl_.textContent = "Waiting for you to press a shortcut — e.g. Ctrl+Space (Esc cancels)."
      addEventListener("keydown", onLeaderKeydown_, true)
      addEventListener("keyup", onLeaderKeyup_, true)
      addEventListener("blur", onLeaderBlur_)
    }
    recordBtn_.addEventListener("click", (): void => {
      if (recording_) { cancelRecording_(); return }
      startRecording_()
    })
  }
}

const keyLayout = Option_.all_.keyLayout
const [elAlwaysIgnore, elIgnoreIfAlt, elIgnoreIfNotASCII, elIgnoreCaps, elMapModifier, elInPrivResistFp] =
    $$<HTMLInputElement>("input", keyLayout.element_)
keyLayout.readValueFromElement_ = (): number => {
  let flags: kKeyLayout = 0
  if (elAlwaysIgnore.checked) {
    flags = kKeyLayout.alwaysIgnore
  } else {
    flags |= elIgnoreIfAlt.checked ? kKeyLayout.ignoreIfAlt : 0
    flags |= elIgnoreIfNotASCII.checked ? kKeyLayout.ignoreIfNotASCII
        : elIgnoreIfNotASCII.indeterminate ? kKeyLayout.inCmdIgnoreIfNotASCII : 0
    flags |= elIgnoreCaps.checked ? kKeyLayout.ignoreCaps : elIgnoreCaps.indeterminate ? kKeyLayout.ignoreCapsOnMac : 0
  }
  flags |= elMapModifier.checked ? kKeyLayout.mapRightModifiers
      : elMapModifier.indeterminate ? kKeyLayout.mapLeftModifiers : 0
  flags |= elInPrivResistFp.checked ? kKeyLayout.inPrivResistFp_ff : 0
  const old = keyLayout.previous_
  if (old & kKeyLayout.fromOld && (old & ~kKeyLayout.fromOld) === flags) { flags |= kKeyLayout.fromOld }
  return flags
}
let _lastKeyLayoutValue: kKeyLayout
let _iprf_visible = true
keyLayout.populateElement_ = (value: number): void => {
  const always = !!(value & kKeyLayout.alwaysIgnore)
  elAlwaysIgnore.checked = always
  elIgnoreIfAlt.checked = always || !!(value & kKeyLayout.ignoreIfAlt)
  elIgnoreIfNotASCII.checked = always || !!(value & kKeyLayout.ignoreIfNotASCII)
  elIgnoreIfNotASCII.indeterminate = !!(value & kKeyLayout.inCmdIgnoreIfNotASCII)
  elIgnoreCaps.checked = always || !!(value & kKeyLayout.ignoreCaps)
  elIgnoreCaps.indeterminate = !!(value & kKeyLayout.ignoreCapsOnMac)
  elInPrivResistFp.checked = !!(value & kKeyLayout.inPrivResistFp_ff)
  elMapModifier.checked = !!(value & kKeyLayout.mapRightModifiers)
  elMapModifier.indeterminate = !!(value & (kKeyLayout.mapLeftModifiers))
  _lastKeyLayoutValue = value
  onAlwaysIgnoreChange()
  if (Option_.onFgCacheUpdated_) {
    void post_(kPgReq.updatePayload, { key: "l", val: value }).then((val2): void => {
      (VApi!.z! as Generalized<NonNullable<VApiTy["z"]>>).l = val2 != null ? val2 : value
      Option_.onFgCacheUpdated_!()
    })
  }
  if (!OnFirefox && _iprf_visible) {
    (elInPrivResistFp as HTMLElement as EnsuredMountedHTMLElement
        ).parentElement.parentElement.parentElement.style.display = "none"
    _iprf_visible = false
  }
}
const onAlwaysIgnoreChange = (ev?: EventToPrevent): void => {
  const always = elAlwaysIgnore.checked
  BooleanOption_.ToggleDisabled_(elIgnoreIfAlt, always)
  BooleanOption_.ToggleDisabled_(elIgnoreIfNotASCII, always)
  BooleanOption_.ToggleDisabled_(elIgnoreCaps, always)
  if (!ev) { /* empty */ }
  else if (always) {
    elIgnoreIfAlt.checked = elIgnoreIfNotASCII.checked = elIgnoreCaps.checked = true
    elIgnoreIfNotASCII.indeterminate = elIgnoreCaps.indeterminate = false
  } else {
    const old = keyLayout.innerFetch_()
    if (typeof old === "number" && !(_lastKeyLayoutValue & kKeyLayout.alwaysIgnore)) {
      _lastKeyLayoutValue === old ? keyLayout.fetch_() : keyLayout.populateElement_(_lastKeyLayoutValue)
      ev.stopImmediatePropagation()
      nextTick_(keyLayout.onUpdated_)
    }
  }
}

delayBinding_(keyLayout.element_, "input", (event): void => {
  const el = event.target as HTMLInputElement
  if (el === elAlwaysIgnore) {
    onAlwaysIgnoreChange(event)
  } else {
    const kMid = el === elIgnoreIfNotASCII ? kKeyLayout.inCmdIgnoreIfNotASCII
        : el === elIgnoreCaps ? kKeyLayout.ignoreCapsOnMac : el === elMapModifier ? kKeyLayout.mapLeftModifiers : 0
    const kTrue = el === elIgnoreIfNotASCII ? kKeyLayout.ignoreIfNotASCII : el === elIgnoreCaps ? kKeyLayout.ignoreCaps
        : el === elMapModifier ? kKeyLayout.mapRightModifiers : kKeyLayout.ignoreIfAlt
    if (kMid) {
      const newVal = BooleanOption_.ToggleTripleStatuses(_lastKeyLayoutValue & kTrue ? 2
          : _lastKeyLayoutValue & kMid ? 1 : 0, event)
      _lastKeyLayoutValue = (_lastKeyLayoutValue & ~(kMid | kTrue)) | (newVal > 1 ? kTrue : newVal ? kMid : 0)
    } else {
      _lastKeyLayoutValue = (_lastKeyLayoutValue & ~kTrue) | (el.checked ? kTrue : 0)
    }
  }
}, true)

Option_.all_.vomnibarPage.onSave_ = function (): void {
  const {element_: element2} = this, url: string = this.previous_
    , isExtPage = url.startsWith(location.protocol) || url.startsWith("front/")
  if (OnChrome && Build.MinCVer < BrowserVer.Min$tabs$$executeScript$hasFrameIdArg
      && CurCVer_ < BrowserVer.Min$tabs$$executeScript$hasFrameIdArg) {
    nextTick_((): void => {
      element2.style.textDecoration = isExtPage ? "" : "line-through"
    })
    return this.showError_(url === bgSettings_.defaults_.vomnibarPage ? ""
          : oTrans_("onlyExtVomnibar", [BrowserVer.Min$tabs$$executeScript$hasFrameIdArg])
        , null)
  }
  if (isExtPage) { this.showError_("") }
  // Note: the old code here thought on Firefox web pages couldn't be used, but it was just because of wrappedJSObject
  else if (url.startsWith("file:")) {
    this.showError_(oTrans_("fileVomnibar"), "highlight")
  } else if ((<RegExpI> /^http:\/\/(?!localhost[:/])/i).test(url)) {
    this.showError_(oTrans_("httpVomnibar"), "highlight")
  } else {
    this.showError_("")
  }
}

Option_.all_.autoReduceMotion.onSave_ = function (): void {
  nextTick_(() => {
    const value = this.previous_
    toggleReduceMotion_(value === 2 ? matchMedia("(prefers-reduced-motion: reduce)").matches : value > 0)
  })
}

const onBeforeUnload = (): string => {
  setTimeout((): void => { // wait until the confirmation dialog returning
    setTimeout((): void => { // ensure the result is neither closing nor reloading
      for (const i of Object.values(Option_.all_)) {
        if (i instanceof TextOption_ && i._lastError) { continue }
        let node = i.element_
        if (node.localName === "input" && (node as HTMLInputElement).type === "checkbox") {
          const p1 = node.parentElement as EnsuredMountedHTMLElement, p2 = p1.parentElement
          node = p2.localName === "td" ? p2 : p1
        }
        node.classList.toggle("highlight", !i.saved_)
      }
    }, 300)
  }, 17)
  return !(Build.BTypes & BrowserType.Chrome && Build.MinCVer
    < BrowserVer.MinNoCustomMessageOnBeforeUnload) ? oTrans_("beforeUnload") : "Not saved yet"
}
