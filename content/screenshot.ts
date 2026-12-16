import { esc, set_esc, setupEventListener, timeout_, OnFirefox } from "../lib/utils"
import { createElement_, appendNode_s, removeEl_s, setOrRemoveAttr_s, textContent_s } from "../lib/dom_utils"
import { replaceOrSuppressMost_, removeHandler_, getMappedKey, isEscape_, hasShift_ff } from "../lib/keyboard_utils"
import { wndSize_ } from "../lib/rect"
import { addUIElement } from "./dom_ui"
import { onPassKey } from "./key_handler"
import { hudHide, hudShow } from "./hud"
import { post_ } from "./port"

interface Rect { x: number; y: number; w: number; h: number }
interface DragState {
  mode: "draw" | "move" | "resize"
  startX: number
  startY: number
  orig: Rect
  left: boolean
  top: boolean
  right: boolean
  bottom: boolean
}
type Opts = CmdOptions[kFgCmd.captureRegion]

let box_: HTMLDivElement | null = null
let img_: HTMLImageElement | null = null
let selEl_: HTMLDivElement | null = null
let labelEl_: HTMLDivElement | null = null
let dims_: HTMLDivElement[] = []
let handles_: { el: HTMLDivElement; left: boolean; top: boolean; right: boolean; bottom: boolean }[] = []
let sel_: Rect | null = null
let drag_: DragState | null = null
let opts_: Opts | null = null
let oldEsc_: typeof esc | null = null
let ready_ = false
let winListening_ = false

const clampRect_ = (r: Rect): Rect => {
  const vw = wndSize_(1), vh = wndSize_()
  r.w = Math.min(Math.max(r.w, 1), vw)
  r.h = Math.min(Math.max(r.h, 1), vh)
  r.x = Math.min(Math.max(r.x, 0), Math.max(0, vw - r.w))
  r.y = Math.min(Math.max(r.y, 0), Math.max(0, vh - r.h))
  return r
}

const setRect_ = (el: HTMLDivElement, x: number, y: number, w: number, h: number): void => {
  el.style.display = ""
  el.style.left = x + "px"
  el.style.top = y + "px"
  el.style.width = w + "px"
  el.style.height = h + "px"
}

const render_ = (): void => {
  if (!box_) { return }
  const vw = wndSize_(1), vh = wndSize_(), r = sel_
  box_.style.width = vw + "px"
  box_.style.height = vh + "px"
  if (img_) {
    img_.style.width = vw + "px"
    img_.style.height = vh + "px"
  }
  if (!r || !selEl_ || dims_.length < 4) {
    dims_.forEach(d => { d.style.display = "none" })
    selEl_ && (selEl_.style.display = "none")
    return
  }
  setRect_(dims_[0], 0, 0, vw, r.y)
  setRect_(dims_[1], r.x + r.w, 0, Math.max(0, vw - r.x - r.w), vh)
  setRect_(dims_[2], 0, r.y + r.h, vw, Math.max(0, vh - r.y - r.h))
  setRect_(dims_[3], 0, r.y, r.x, r.h)
  setRect_(selEl_, r.x, r.y, r.w, r.h)
  labelEl_ && textContent_s(labelEl_, `${Math.round(r.w)} × ${Math.round(r.h)}`)
}

const onMouseMove_ = (e: MouseEventToPrevent): void => {
  const d = drag_
  if (!d || !ready_) { return }
  e.preventDefault()
  e.stopImmediatePropagation()
  const x = e.clientX, y = e.clientY
  if (d.mode === "draw") {
    sel_ = clampRect_({
      x: Math.min(d.startX, x), y: Math.min(d.startY, y)
      , w: Math.abs(x - d.startX), h: Math.abs(y - d.startY)
    })
  } else if (d.mode === "move") {
    sel_ = clampRect_({ x: d.orig.x + x - d.startX, y: d.orig.y + y - d.startY, w: d.orig.w, h: d.orig.h })
  } else {
    let left = d.orig.x, top = d.orig.y
      , right = d.orig.x + d.orig.w, bottom = d.orig.y + d.orig.h
    if (d.left) { left = x }
    if (d.right) { right = x }
    if (d.top) { top = y }
    if (d.bottom) { bottom = y }
    if (right - left < 1) { left = right - 1 }
    if (bottom - top < 1) { top = bottom - 1 }
    sel_ = clampRect_({ x: left, y: top, w: right - left, h: bottom - top })
  }
  render_()
}

const removeWinListeners_ = (): void => {
  if (!winListening_) { return }
  winListening_ = false
  setupEventListener(0, "mousemove", onMouseMove_, 1, 1)
  setupEventListener(0, "mouseup", onMouseUp_, 1, 1)
}

const onMouseUp_ = (e: MouseEventToPrevent): void => {
  e.stopImmediatePropagation()
  const wasDraw = drag_ && drag_.mode === "draw"
  drag_ = null
  removeWinListeners_()
  if (wasDraw && sel_ && (sel_.w < 4 || sel_.h < 4)) { sel_ = null }
  render_()
}

const beginDrag_ = (mode: DragState["mode"], x: number, y: number, flags?: Partial<DragState>): void => {
  drag_ = {
    mode, startX: x, startY: y
    , orig: sel_ ? { ...sel_ } : { x, y, w: 0, h: 0 }
    , left: !!flags?.left, top: !!flags?.top, right: !!flags?.right, bottom: !!flags?.bottom
  }
  if (mode === "draw") { sel_ = { x, y, w: 0, h: 0 } }
  if (!winListening_) {
    winListening_ = true
    setupEventListener(0, "mousemove", onMouseMove_, 0, 1)
    setupEventListener(0, "mouseup", onMouseUp_, 0, 1)
  }
  render_()
}

const onBoxMouseDown_ = (e: MouseEventToPrevent): void => {
  if (!ready_ || e.button !== 0) { return }
  e.preventDefault()
  e.stopImmediatePropagation()
  const t = e.target as Element
  for (const h of handles_) {
    if (t === h.el) {
      beginDrag_("resize", e.clientX, e.clientY, h)
      return
    }
  }
  if (selEl_ && (t === selEl_ || selEl_.contains(t))) {
    beginDrag_("move", e.clientX, e.clientY)
  } else {
    beginDrag_("draw", e.clientX, e.clientY)
  }
}

const cleanup_ = (): void => {
  if (!box_) { return }
  removeWinListeners_()
  removeHandler_(kHandler.passNextKey)
  if (oldEsc_) { set_esc(oldEsc_) }
  removeEl_s(box_)
  box_ = img_ = selEl_ = labelEl_ = null
  dims_ = []
  handles_ = []
  sel_ = drag_ = opts_ = null
  oldEsc_ = null
  ready_ = false
  hudHide()
}

const crop_ = (opts: Opts, img: HTMLImageElement): { url: string; title: string } | null => {
  if (!img.naturalWidth || !img.naturalHeight) { return null }
  const vw = wndSize_(1), vh = wndSize_()
  if (!vw || !vh) { return null }
  const r = sel_ || { x: 0, y: 0, w: vw, h: vh }
  const scaleX = img.naturalWidth / vw, scaleY = img.naturalHeight / vh
  const sx = Math.max(0, Math.min(img.naturalWidth - 1, Math.round(r.x * scaleX)))
  const sy = Math.max(0, Math.min(img.naturalHeight - 1, Math.round(r.y * scaleY)))
  const sw = Math.max(1, Math.min(img.naturalWidth - sx, Math.round(r.w * scaleX)))
  const sh = Math.max(1, Math.min(img.naturalHeight - sy, Math.round(r.h * scaleY)))
  const canvas = createElement_("canvas")
  canvas.width = sw
  canvas.height = sh
  const ctx = canvas.getContext("2d")
  if (!ctx) { return null }
  try {
    ctx.drawImage(img, -sx, -sy)
  } catch { return null }
  const useJpeg = (opts.jpeg | 0) > 0 && !opts.png
  let url: string
  try {
    url = useJpeg
      ? canvas.toDataURL("image/jpeg", Math.min(1, Math.max(0.01, (opts.jpeg | 0) / 100)))
      : canvas.toDataURL("image/png")
  } catch { return null }
  const title = opts.title.replace(<RegExpOne> /\.(png|jpe?g)$/i, "") + (useJpeg ? ".jpg" : ".png")
  return { url, title }
}

const download_ = (data: { url: string; title: string }): void => {
  const a = createElement_("a")
  a.href = data.url
  a.download = data.title
  if (box_) { appendNode_s(box_, a) }
  a.click()
  timeout_((): void => { removeEl_s(a) }, 0)
}

const finish_ = (action: "copy" | "download" | "cancel"): void => {
  const opts = opts_, img = img_
  let cropped: ReturnType<typeof crop_> = null
  try {
    cropped = action !== "cancel" && opts && img && ready_ ? crop_(opts, img) : null
    if (action === "download" && cropped) { download_(cropped) }
  } catch { cropped = null }
  cleanup_()
  if (action === "cancel") { return }
  if (!cropped || !opts) {
    hudShow(kTip.raw, "Can not capture this tab")
    return
  }
  if (action === "copy") {
    post_({ H: kFgReq.copy, i: cropped.url as "data:", u: opts.title, r: opts.richText ? "with-name" : "" })
  }
}

export const activate_ = (options: Opts): void => {
  if (box_) { cleanup_() }
  opts_ = options
  removeHandler_(kHandler.passNextKey)
  onPassKey ? onPassKey() : esc!(HandlerResult.ExitNormalMode)
  const oldEsc = esc!
  oldEsc_ = oldEsc

  const box = createElement_("div")
  box.style.cssText = "position:fixed;left:0;top:0;overflow:hidden;background:#000;"
    + "cursor:crosshair;user-select:none;-webkit-user-select:none;touch-action:none;"
    + `width:${wndSize_(1)}px;height:${wndSize_()}px;`
  const img = createElement_("img")
  img.style.cssText = "position:absolute;left:0;top:0;display:block;-webkit-user-drag:none;user-select:none;"
  setOrRemoveAttr_s(img, "draggable", "false")
  const dims: HTMLDivElement[] = []
  for (let i = 0; i < 4; i++) {
    const dim = createElement_("div")
    dim.style.cssText = "position:absolute;background:rgba(0,0,0,0.45);display:none;"
    dims.push(dim)
  }
  const selEl = createElement_("div")
  selEl.style.cssText = "position:absolute;box-sizing:border-box;border:1px solid #fff;"
    + "box-shadow:0 0 0 1px rgba(0,0,0,0.5);cursor:move;display:none;"
  const label = createElement_("div")
  label.style.cssText = "position:absolute;left:6px;top:6px;padding:2px 6px;background:rgba(0,0,0,0.65);"
    + "color:#fff;font:12px/1.4 system-ui,sans-serif;border-radius:3px;pointer-events:none;white-space:nowrap;"
  appendNode_s(selEl, label)
  const handleSpecs: { left: boolean; top: boolean; right: boolean; bottom: boolean; at: string; cursor: string }[] = [
    { left: true, top: true, right: false, bottom: false, at: "left:0;top:0;", cursor: "nwse-resize" }
    , { left: false, top: true, right: false, bottom: false, at: "left:50%;top:0;", cursor: "ns-resize" }
    , { left: false, top: true, right: true, bottom: false, at: "left:100%;top:0;", cursor: "nesw-resize" }
    , { left: false, top: false, right: true, bottom: false, at: "left:100%;top:50%;", cursor: "ew-resize" }
    , { left: false, top: false, right: true, bottom: true, at: "left:100%;top:100%;", cursor: "nwse-resize" }
    , { left: false, top: false, right: false, bottom: true, at: "left:50%;top:100%;", cursor: "ns-resize" }
    , { left: true, top: false, right: false, bottom: true, at: "left:0;top:100%;", cursor: "nesw-resize" }
    , { left: true, top: false, right: false, bottom: false, at: "left:0;top:50%;", cursor: "ew-resize" }
  ]
  const handles: { el: HTMLDivElement; left: boolean; top: boolean; right: boolean; bottom: boolean }[] = []
  for (const spec of handleSpecs) {
    const h = createElement_("div")
    h.style.cssText = "position:absolute;width:11px;height:11px;margin:-6px 0 0 -6px;"
      + `background:#fff;border:1px solid rgba(0,0,0,0.55);border-radius:2px;${spec.at}cursor:${spec.cursor};`
    appendNode_s(selEl, h)
    handles.push({ el: h, left: spec.left, top: spec.top, right: spec.right, bottom: spec.bottom })
  }
  const hint = createElement_("div")
  hint.style.cssText = "position:absolute;left:50%;transform:translateX(-50%);bottom:14px;padding:6px 12px;"
    + "background:rgba(0,0,0,0.72);color:#fff;font:12px/1.4 system-ui,sans-serif;border-radius:6px;"
    + "pointer-events:none;white-space:nowrap;"
  appendNode_s(hint, new Text(
    "Drag to select · drag inside to move · handles resize · Enter copy · Shift+Enter save · Esc cancel"))

  appendNode_s(box, img)
  for (const dim of dims) { appendNode_s(box, dim) }
  appendNode_s(box, selEl)
  appendNode_s(box, hint)

  box_ = box
  img_ = img
  selEl_ = selEl
  labelEl_ = label
  dims_ = dims
  handles_ = handles
  sel_ = null
  drag_ = null
  ready_ = false

  addUIElement(box, AdjustType.DEFAULT)
  setupEventListener(box, "mousedown", onBoxMouseDown_, 0, 1)
  img.onload = (): void => {
    if (box_ !== box) { return }
    ready_ = true
    render_()
  }
  img.onerror = (): void => {
    if (box_ !== box) { return }
    cleanup_()
    hudShow(kTip.raw, "Can not capture this tab")
  }
  img.src = options.u

  replaceOrSuppressMost_(kHandler.passNextKey, (event): HandlerResult => {
    const rawKey = getMappedKey(event, kModeId.NO_MAP_KEY)
    if (event.i === kKeyCode.esc || isEscape_(rawKey)) {
      finish_("cancel")
      return HandlerResult.Prevent
    }
    if (!box_) {
      cleanup_()
      return HandlerResult.Nothing
    }
    if (!ready_) { return HandlerResult.Prevent }
    const opts = opts_
    if (!opts) { return HandlerResult.Prevent }
    const shift = OnFirefox ? !!hasShift_ff!(event.e) : event.e.shiftKey
    if (event.i === kKeyCode.enter || rawKey === "enter" || rawKey === "\r" || rawKey === "\n") {
      finish_(shift || !opts.copy && opts.download ? "download" : "copy")
      return HandlerResult.Prevent
    }
    // Selection is adjusted by mouse/trackpad only; other keys stay modal
    // (swallowed) while the picker is up, and cleanup above guarantees a
    // stale handler can never keep swallowing keys after the picker ends.
    return HandlerResult.Prevent
  })
  set_esc((i: HandlerResult): HandlerResult => {
    if (i === HandlerResult.ExitNormalMode) {
      cleanup_()
      return oldEsc(HandlerResult.Prevent)
    }
    return i
  })
  esc!(HandlerResult.Nothing)
}
