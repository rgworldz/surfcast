import { timeout_, clearTimeout_, fgCache, safeObj, OnChrome } from "../lib/utils"
import { createElement_, setClassName_s, appendNode_s, removeEl_s, toggleClass_s } from "../lib/dom_utils"
import { addUIElement } from "./dom_ui"
import { ensureLiquidGlassFilter } from "./liquid_glass"

/**
 * Which-key style hint popup: when a multi-key sequence is pending (e.g. the
 * `s` leader), show the next available keys and their actions in a
 * glass panel at the bottom-right, like Neovim's which-key plugin.
 * Labels are computed by the background from the effective key mappings
 * (custom mappings + built-in defaults) and sent with the key FSM.
 *
 * Rows are derived from the labels dictionary, not from the key FSM itself:
 * the FSM sent to content is pruned (leaf entries duplicating top-level
 * commands are removed, since pending sequences fall back to a full-sequence
 * lookup in the background), so its child keys are incomplete.
 */
let labels_: SafeDict<string> | null = null
let box_: HTMLDivElement | null = null
let timer_: ValidTimeoutID = TimerID.None

export function updateKeyHintLabels (_newLabels: SafeDict<string> | null): void {
  if (_newLabels) { labels_ = _newLabels }
}

const groupLabels_ = (): { [key: string]: string } => {
  const leader = fgCache.L || "s"
  return {
    [`${leader}g`]: "Go to tab",
    [`${leader}v`]: "Go to tab",
    [`${leader}t`]: "Tabs",
    [`${leader}m`]: "Tab actions",
    "g": "Go to…",
  }
}

interface Entry { label: string; group: boolean }

const entriesFor_ = (prefix: string): Array<[string, Entry]> => {
  const map: { [stroke: string]: Entry } = safeObj(null)
  for (const seq of Object.keys(labels_!)) {
    if (!seq.startsWith(prefix) || seq.length <= prefix.length) { continue }
    const rest = seq.slice(prefix.length)
    let stroke: string, remainder: string
    if (rest.charAt(0) === "<") {
      const end = rest.indexOf(">")
      if (end < 0) {
        // No closing ">" ahead: a literal "<" stroke (e.g. <leader>m<), not an angled token.
        stroke = "<"
        remainder = rest.slice(1)
      } else {
        stroke = rest.slice(0, end + 1)
        remainder = rest.slice(end + 1)
      }
    } else {
      stroke = rest.charAt(0)
      remainder = rest.slice(1)
    }
    if (stroke.startsWith("<v-")) { continue }
    const full = prefix + stroke
    const existing = map[stroke]
    if (!remainder) {
      map[stroke] = { label: labels_![seq] || seq, group: false }
    } else if (!existing || existing.group) {
      map[stroke] = { label: groupLabels_()[full] || "+group", group: true }
    }
  }
  return Object.keys(map).map(k => [k, map[k]] as [string, Entry]).sort((a, b) => {
    const ga = a[1].group ? 1 : 0, gb = b[1].group ? 1 : 0,
    ka = a[0].toLowerCase(), kb = b[0].toLowerCase()
    // Case-insensitive primary order so same-letter pairs sit together,
    // lowercase first (e.g. g Top of page, then G Bottom of page below it).
    return ga - gb || (ka < kb ? -1 : ka > kb ? 1 : a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0)
  })
}

const render_ = (prefix: string): void => {
  hideWhichKey()
  if (!labels_) { return }
  const entries = entriesFor_(prefix)
  if (!entries.length) { return }
  box_ = createElement_("div")
  setClassName_s(box_, "R WK" + (entries.length > 7 ? " WK2" : "") + fgCache.d)
  const title = createElement_("div")
  setClassName_s(title, "WKT")
  appendNode_s(title, new Text(prefix + " …"))
  appendNode_s(box_, title)
  const maxRows = 30
  for (const [stroke, entry] of entries.slice(0, maxRows)) {
    const row = createElement_("div")
    setClassName_s(row, "WKR")
    const chip = createElement_("span")
    setClassName_s(chip, "WKK")
    appendNode_s(chip, new Text(stroke))
    const text = createElement_("span")
    setClassName_s(text, "WKL")
    appendNode_s(text, new Text(entry.label))
    appendNode_s(row, chip)
    appendNode_s(row, text)
    appendNode_s(box_, row)
  }
  if (entries.length > maxRows) {
    const more = createElement_("div")
    setClassName_s(more, "WKF")
    appendNode_s(more, new Text(`+${entries.length - maxRows} more`))
    appendNode_s(box_, more)
  }
  addUIElement(box_, AdjustType.DEFAULT)
  if (OnChrome) { ensureLiquidGlassFilter(); toggleClass_s(box_, "lg", true) }
  timer_ = timeout_(hideWhichKey, GlobalConsts.KeySequenceTimeout)
}

export const showWhichKey = (prefix: string): void => {
  if (!labels_) { return }
  clearTimeout_(timer_)
  timer_ = TimerID.None
  /* Render at once instead of after a pause: completing the sequence calls
   * esc() -> hideWhichKey(), which would cancel a delayed render, so fast
   * leader sequences (e.g. <space>o by muscle memory) never saw the popup. */
  render_(prefix === "space" || prefix === " " ? "<space>" : prefix)
}

export const hideWhichKey = (): void => {
  clearTimeout_(timer_)
  timer_ = TimerID.None
  if (box_) {
    removeEl_s(box_)
    box_ = null
  }
}

/** Show a static [key, label] list in the which-key glass panel (marks list).
 * Shares box_/hideWhichKey with the which-key popup; the caller owns any
 * dismissal timer and key handling. */
export const showListPanel = (title: string, entries: readonly MarksNS.ListEntry[]): void => {
  hideWhichKey()
  const panel = box_ = createElement_("div")
  setClassName_s(panel, "R WK" + (entries.length > 7 ? " WK2" : "") + fgCache.d)
  const headEl = createElement_("div")
  setClassName_s(headEl, "WKT")
  appendNode_s(headEl, new Text(title))
  appendNode_s(panel, headEl)
  const maxRows = 30
  const row_ = (chipText: string, label: string): void => {
    const row = createElement_("div")
    setClassName_s(row, "WKR")
    const chip = createElement_("span")
    setClassName_s(chip, "WKK")
    appendNode_s(chip, new Text(chipText))
    const text = createElement_("span")
    setClassName_s(text, "WKL")
    appendNode_s(text, new Text(label))
    appendNode_s(row, chip)
    appendNode_s(row, text)
    appendNode_s(panel, row)
  }
  if (entries.length) {
    for (const [name, label] of entries.slice(0, maxRows)) { row_(name, label) }
  } else {
    row_("—", "No marks")
  }
  if (entries.length > maxRows) {
    const more = createElement_("div")
    setClassName_s(more, "WKF")
    appendNode_s(more, new Text(`+${entries.length - maxRows} more`))
    appendNode_s(panel, more)
  }
  addUIElement(panel, AdjustType.DEFAULT)
  if (OnChrome) { ensureLiquidGlassFilter(); toggleClass_s(panel, "lg", true) }
}

let yankBox_: HTMLDivElement | null = null
let yankTimer_: ValidTimeoutID = TimerID.None

export const hideYankPanel = (): void => {
  clearTimeout_(yankTimer_)
  yankTimer_ = TimerID.None
  if (yankBox_) {
    removeEl_s(yankBox_)
    yankBox_ = null
  }
}

/** Which-key glass panel confirmation, instead of the HUD strip. Defaults to the Yank/copy title. */
export const showYankPanel = (text: string, titleText: string = "Yank"): void => {
  hideWhichKey()
  hideYankPanel()
  yankBox_ = createElement_("div")
  setClassName_s(yankBox_, "R WK" + fgCache.d)
  const title = createElement_("div")
  setClassName_s(title, "WKT")
  appendNode_s(title, new Text(titleText))
  appendNode_s(yankBox_, title)
  const row = createElement_("div")
  setClassName_s(row, "WKR")
  const chip = createElement_("span")
  setClassName_s(chip, "WKK")
  appendNode_s(chip, new Text("✓"))
  const label = createElement_("span")
  setClassName_s(label, "WKL")
  appendNode_s(label, new Text(text))
  appendNode_s(row, chip)
  appendNode_s(row, label)
  appendNode_s(yankBox_, row)
  addUIElement(yankBox_, AdjustType.DEFAULT)
  if (OnChrome) { ensureLiquidGlassFilter(); toggleClass_s(yankBox_, "lg", true) }
  yankTimer_ = timeout_(hideYankPanel, 1800)
}
