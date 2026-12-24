import { Tabs_, Q_, getTabUrl, removeTabsOrFailSoon_ } from "./browser"
import { curWndId_, storageCache_ } from "./store"
import { showPanel_ } from "./ports"
import * as settings_ from "./settings"

const isRestorable_ = (url: string): boolean =>
  (<RegExpOne> /^https?:\/\//i).test(url) || url.startsWith("file://")

export const listLayouts_ = (): LayoutData[] => {
  const out: LayoutData[] = []
  storageCache_.forEach((val: string, key: string) => {
    if (key.startsWith("layout|")) {
      const parsed = val as unknown as LayoutData
      if (parsed && Array.isArray(parsed.t)) { out.push(parsed) }
    }
  })
  return out.sort((a, b) => b.s - a.s)
}

export const getLayout_ = (name: string): LayoutData | undefined =>
  settings_.getInLocal_<LayoutData>(`layout|${name}` as const)

export const saveLayout_ = (name: string, port?: Port | null): void => {
  void Q_(Tabs_.query, { windowId: curWndId_ }).then((tabs): void => {
    if (!tabs || !tabs.length) {
      showPanel_(port, "No tabs in this window to save")
      return
    }
    const saved: LayoutTab[] = []
    for (const tab of tabs) {
      const url = getTabUrl(tab)
      if (!isRestorable_(url)) { continue }
      saved.push({ u: url, t: tab.title || "", p: !!tab.pinned, a: !!tab.active })
    }
    if (!saved.length) {
      showPanel_(port, "No restorable tabs in this window")
      return
    }
    settings_.setInLocal_(`layout|${name}` as const, { n: name, s: Date.now() / 1e3 | 0, t: saved })
    showPanel_(port, `Saved layout: ${name}`)
  })
}

export const deleteLayout_ = (name: string, port?: Port | null): void => {
  if (!getLayout_(name)) {
    showPanel_(port, `No layout "${name}"`)
    return
  }
  settings_.setInLocal_(`layout|${name}` as const, null)
  showPanel_(port, `Deleted layout: ${name}`)
}

export const invokeLayout_ = (name: string, replace: boolean, port?: Port | null): void => {
  const layout = getLayout_(name)
  if (!layout || !layout.t.length) {
    showPanel_(port, `No layout "${name}"`)
    return
  }
  void Q_(Tabs_.query, { windowId: curWndId_ }).then((curTabs): void => {
    const oldIds = (curTabs || []).map(t => t.id)
    const openNew = (done: () => void): void => {
      let pending = layout.t.length
      layout.t.forEach((lt, i) => {
        void Q_(Tabs_.create, {
          url: lt.u,
          windowId: curWndId_,
          pinned: lt.p,
          active: false,
          index: i,
        }).then((newTab): void => {
          if (!--pending) { done() }
          if (lt.a && newTab) { void Q_(Tabs_.update, newTab.id, { active: true }) }
        }, () => { if (!--pending) { done() } })
      })
    }
    if (!replace || !oldIds.length) {
      openNew(() => showPanel_(port, `Layout "${name}" opened`))
      return
    }
    // Open first (inactive), then close the old set: the window never empties.
    openNew(() => {
      removeTabsOrFailSoon_(oldIds, () => showPanel_(port, `Layout "${name}" loaded`))
    })
  })
}
