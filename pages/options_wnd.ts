import { kPgReq } from "../background/page_messages"
import {
  CurCVer_, CurFFVer_, OnFirefox, OnChrome, OnEdge, $, $$, post_, disconnect_, isVApiReady_, simulateClick_, PageOs_,
  toggleDark_, browser_, selfTabId_, enableNextTick_, nextTick_, kReadyInfo, IsEdg_, import2_, BrowserName_, pageTrans_,
  isRepeated_, prevent_, pageLangs_
} from "./async_bg"
import {
  bgSettings_, type KnownOptionsDataset, showI18n_, setupBorderWidth_, Option_, AllowedOptions, oTrans_,
  delayBinding_, didBindEvent_, getSettingsCache_
} from "./options_base"
import { savedStatus_, markSaved_, onKeyMappingsError_ } from "./options_defs"
import { manifest_ } from "./options_permissions"

interface ElementWithHash extends HTMLElement {
  onclick (this: ElementWithHash, event: MouseEventToPrevent | null, hash?: "hash"): void;
}
export interface ElementWithDelay extends HTMLElement {
  onclick (this: ElementWithDelay, event?: MouseEventToPrevent | null): void;
}

export let delayed_task: [string, MouseEventToPrevent | null] | null | undefined
export const clear_delayed_task = (): void => { delayed_task = null }

enableNextTick_(kReadyInfo.LOCK)
nextTick_(showI18n_)
setupBorderWidth_ && nextTick_(setupBorderWidth_);
nextTick_((versionEl): void => {
  versionEl.textContent = manifest_.version_name || manifest_.version
  for (const el of $$(".about-version")) { el.textContent = versionEl.textContent }
  if (manifest_.manifest_version !== 3) {
    versionEl.parentElement.nextElementSibling.textContent = "-mv" + manifest_.manifest_version
  }
}, $<EnsuredMountedHTMLElement>("#version"))

const onClickBrowserLink = (event: EventToPrevent): void => {
  prevent_(event)
  if (OnFirefox) {
    VApi ? VApi.h(kTip.raw, 0, oTrans_("haveToOpenManually"))
    : alert(oTrans_("haveToOpenManually"))
  } else {
    void post_(kPgReq.focusOrLaunch, { u: (event.target as HTMLAnchorElement).href, p: true })
  }
}

let optionsInit1_ = function (): void {
  Option_.suppressPopulate_ = false
  if (Build.NDEBUG) {
    for (let key in Option_.all_) { void Option_.all_[key as "vimSync"].fetch_() }
  } else {
    const fetching = Object.values(Option_.all_).map(i => i.fetch_() && i.field_).filter(i => i)
    if (fetching.length > 0) {
      console.log("Warning: some options are not ready to fetch:", fetching.join(", "))
    }
  }
  if (Option_.all_.exclusionRules.previous_.length > 0) {
    nextTick_((el): void => {
      el.style.visibility = "";
    }, $("#exclusionToolbar"));
  }
  const omniStyles = getSettingsCache_().vomnibarOptions?.styles
  if (omniStyles && (<RegExpOne> / inputmode=(no|false|0) /).test(
        ` ${omniStyles instanceof Array ? omniStyles.join(" ") : omniStyles} `)) {
    nextTick_((els) => { for (const i of els) { i.removeAttribute("inputmode") } }, $$("[inputmode]"))
  }

  document.addEventListener("keyup", onKeyUp)
  delayBinding_("[data-check]", "input", function onCheck(): void {
    for (const el of $$("[data-check]")) {
      el.removeEventListener("input", onCheck)
    }
    void import2_("./options_checker.js")
  })
  delayBinding_("[data-delay]", "click", function (this: HTMLElement, event): void {
    let str = (this.dataset as KnownOptionsDataset).delay, e = null as MouseEventToPrevent | null
    if (str === "event") { e = event as MouseEventToPrevent || null }
    if (str !== "continue") { event && prevent_(event) }
    delayed_task = ["#" + this.id, e]
    if (document.readyState === "complete") {
      void import2_("./options_ext.js")
      return;
    }
    window.addEventListener("load", function onLoad(event1): void {
      if (event1.target === document) {
        window.removeEventListener("load", onLoad);
        void import2_("./options_ext.js")
      }
    });
  }, "on")
  OnChrome && Build.MinCVer < BrowserVer.MinEnsuredWebkitUserSelectAll
      && CurCVer_ < BrowserVer.MinEnsuredWebkitUserSelectAll &&
  delayBinding_(".sel-all", "mousedown", function (this: HTMLElement, event): void {
    if (event.target !== this) { return; }
    prevent_(event)
    getSelection().selectAllChildren(this);
  })

  const permissionEls = $$("[data-permission]");
  permissionEls.length > 0 && ((els: HTMLElement[]): void => {
    const validKeys2 = manifest_.permissions || []
    for (let i = els.length; 0 <= --i; ) {
      let el: HTMLElement = els[i];
      let key = (el.dataset as KnownOptionsDataset).permission
      let transArgs: ["beforeChromium" | "lackPermission", string[]]
      if (key[0] === "C") {
        if (OnChrome ? CurCVer_ >= parseInt(key.slice(1)) : key.includes("nonC")) { continue }
        const secondCond = key.split(",", 2)[1] || ","
        if (secondCond[0] === "." ? (window as Dict<any>)[secondCond.slice(1)] != null
            : secondCond[0] === "F" ? OnFirefox && CurFFVer_ >= parseInt(secondCond.slice(1))
            : secondCond[0] === "(" && matchMedia(secondCond).matches) { continue }
        if (!OnChrome && secondCond[0] === ".") {
          nextTick_((el2): void => { el2.style.display = "none" }, el.parentElement as HTMLElement)
          continue
        }
        transArgs = OnChrome || secondCond === "," ? ["beforeChromium", [key.slice(1).split(",", 1)[0]]]
            : ["lackPermission", [secondCond]]
      } else {
        if (!Build.MV3) { key === "action" ? (key = "browser_action") : key }
        if (key in manifest_ || validKeys2.includes(key)) { continue }
        transArgs = ["lackPermission", [key ? ":\n* " + key : ""]]
      }
      nextTick_((el1): void => {
        (el1 as TextElement).disabled = true;
        const str = oTrans_("invalidOption", [oTrans_(transArgs[0], transArgs![1])])
        if (el1 instanceof HTMLInputElement && el1.type === "checkbox") {
          (el1 as SafeHTMLElement as EnsuredMountedHTMLElement).nextElementSibling.tabIndex = -1;
          el1 = el1.parentElement as HTMLElement;
          el1.title = str
          el1.querySelector("span")!.style.textDecoration = "line-through"
        } else {
          (el1 as TextElement).value = "";
          el1.title = str;
          delayBinding_(el1.parentElement as HTMLElement, "click", onclick, "on")
          if (el1 instanceof HTMLSpanElement) {
            el1.style.textDecoration = "line-through"
          }
        }
      }, el);
    }
    function onclick(this: HTMLElement): void {
      const el = this.querySelector("[data-permission]") as TextElement | null;
      this.onclick = null as never;
      if (!el) { return; }
      const key = (el.dataset as KnownOptionsDataset).permission
      el.placeholder = oTrans_("lackPermission", [key ? `: "${key}"` : ""]);
    }
  })(permissionEls);
  if (OnEdge) {
    nextTick_((tipForNoShadow): void => {
      tipForNoShadow.innerHTML = '(On Edge, may need "<kbd>#SurfcastUI</kbd>" as prefix if no Shadow DOM)';
    }, $("#tipForNoShadow"));
  }

  delayBinding_("[data-vim-url]", "mousedown", (): void => {
    document.onmouseover = null as never
    document.removeEventListener("surfcastData", FillDataHref)
    for (const element of $$<HTMLAnchorElement & { dataset: KnownOptionsDataset }>("[data-vim-url]")) {
      element.onmousedown = null as never
      void post_(kPgReq.convertToUrl, [element.dataset.vimUrl, Urls.WorkType.ConvertKnown]).then(([str]): void => {
        element.removeAttribute("data-vim-url")
        element.href = str
        element.target = "_blank"
        element.rel = "noopener noreferrer"
      })
    }
  }, "on")
  const FillDataHref = (): void => {
    didBindEvent_("mousedown")
    ; ($<HTMLElement>("[data-vim-url]").onmousedown as () => void)()
  }
  document.onmouseover = FillDataHref
  document.addEventListener("surfcastData", FillDataHref)

  const browserLinks = ["#openExtensionsPage", "#browserSettingsSearch"].map($<HTMLAnchorElement>)
  if (OnChrome && Build.MinCVer < BrowserVer.MinEnsuredChromeURL$ExtensionShortcuts
      && CurCVer_ < BrowserVer.MinEnsuredChromeURL$ExtensionShortcuts) {
    nextTick_((arr): void => {
      arr[0].href = "chrome://extensions/configureCommands"
      const href1 = arr[1].href = "chrome://settings/searchEngines"
      arr[1].textContent = pageLangs_ === "en" ? "chrome://settings/\u2026" : href1
    }, browserLinks)
  } else if (OnChrome && IsEdg_) {
    nextTick_((arr): void => {
      const s = "edge://extensions/", el = arr.shift()!
      for (const i of arr) {
        i.textContent = i.href = i.href.replace("chrome:", "edge:")
      }
      el.href = s + "shortcuts", el.textContent = s + "\u2026"
    }, browserLinks.slice())
  } else if (OnFirefox) {
    nextTick_(([el, el2, el3, el4]): void => {
      el.textContent = el.href = "about:addons";
      const el1 = el.parentElement as HTMLElement, prefix = GlobalConsts.FirefoxAddonPrefix;
      const MS = "manageShortcut", MS2 = `${MS}_2` as const
      !OnChrome || Build.MinCVer >= BrowserVer.MinEnsured$ParentNode$$appendAndPrepend ? el.before!(oTrans_(MS))
          : el1.insertBefore(new Text(oTrans_(MS)), el); // lgtm [js/superfluous-trailing-arguments]
      !OnChrome || Build.MinCVer >= BrowserVer.MinEnsured$ParentNode$$appendAndPrepend ? el.after!(oTrans_(MS2))
          : el1.insertBefore(new Text(oTrans_(MS2)), el.nextSibling) // lgtm [js/superfluous-trailing-arguments]
      el2.href = prefix + "shortcut-forwarding-tool/?src=external-vc-options";
      el3.href = prefix + "newtab-adapter/?src=external-vc-options";
      el4.textContent = el4.href = "about:preferences#search"
    }, [browserLinks[0], $<HTMLAnchorElement>("#shortcutHelper"), $<HTMLAnchorElement>("#newTabAdapter")
        , browserLinks[1]] as const)
  }
  nextTick_((arr): void => {
    for (const i of arr) {
      delayBinding_(i, "click", onClickBrowserLink)
    }
  }, browserLinks)

  if (OnFirefox || OnChrome) {
    nextTick_((el): void => {
      const children = el.children, anchor = children[1] as HTMLAnchorElement, name = oTrans_("NewTabAdapter");
      if (OnFirefox) {
        children[0].textContent = "moz";
        anchor.textContent = name;
        anchor.href = GlobalConsts.FirefoxAddonPrefix + "newtab-adapter/?src=external-vc-options_omni";
      }
      anchor.title = name + " - " + oTrans_(OnFirefox ? "addons" : "webstore");
    }, $("#chromeExtVomnibar"));
  }

  const onRefStatClick = (event: MouseEventToPrevent): void => {
    prevent_(event)
    const sel2 = ((event.currentTarget as HTMLElement).dataset as KnownOptionsDataset).for.split(":").slice(-1)[0]
    const maybeNode2 = $$<EnsuredMountedHTMLElement & HTMLInputElement>(sel2)
    const node2 = (maybeNode2.find(i => i.checked) || maybeNode2[0]).nextElementSibling
    scrollAndFocus_(node2, OnChrome
        , (node3): void => { VApi && VApi.x(node3.parentElement.parentElement as SafeHTMLElement) })
  };
  for (const element of $$<HTMLLabelElement>(".ref-text")) {
    const name = (element.dataset as KnownOptionsDataset).for, fields = name.slice(name.indexOf(":") + 1)
    const targetOptName = name.split(":")[0]
    const opt = Option_.all_[targetOptName.replace("#", "") as "keyLayout"]
    const oldOnSave = opt.onSave_, box = element.parentElement as EnsuredMountedHTMLElement
    const syncForLabel = (): void => {
      nextTick_(([statEl, nameEl, checkboxes]): void => {
        const related = checkboxes.find(i => i.checked) || checkboxes[0]
        statEl.textContent = oTrans_(related.checked ? "145_2" : "144")
        if (nameEl) {
          const el2 = related.nextElementSibling as SafeHTMLElement, i2 = el2.getAttribute("data-i2")
          nameEl.textContent = i2 ? pageTrans_(i2)! : el2.textContent
        }
      }, [box.querySelector(".status-of-related")!, box.querySelector(".name-of-related")!,
          (fields !== name ? $$<HTMLInputElement>(fields) : [opt.element_]) ] as const)
    }
    opt.onSave_ = (): void | Promise<void> => { syncForLabel(); return oldOnSave.call(opt) }
    delayBinding_(element, "click", onRefStatClick as (ev: EventToPrevent) => void, "on")
    // eslint-disable-next-line @typescript-eslint/no-misused-promises
    delayBinding_(opt.element_, "change", syncForLabel, true)
  }
},
optionsInitAll_ = function (): void {
  optionsInit1_()
  optionsInit1_ = optionsInitAll_ = null as never

  if (OnChrome && Build.MinCVer < BrowserVer.MinForcedColorsMode
      && IsEdg_ && CurCVer_ < BrowserVer.MinForcedColorsMode) {
    const hcSt = document.createElement("style")
    hcSt.media = "(-ms-high-contrast: active)"
    hcSt.textContent = "* { border-radius: 0 !important; }"
    nextTick_((el): void => { document.head!.appendChild(el) }, hcSt)
  }

  !(Build.OS & kBOS.MAC) || Build.OS !== kBOS.MAC as number && PageOs_ ||
  nextTick_((el): void => { el.textContent = "Cmd" }, $("#Ctrl"))
  nextTick_((): void => {
    const el = document.getElementById("saveShortcutKbd")
    const ua = navigator.userAgent || ""
    el && (el.textContent = ua.includes("Macintosh") || ua.includes("Mac OS X") ? "⌘⏎" : "Ctrl+Enter")
  })
  for (let key in Option_.all_) {
    void Option_.all_[key as keyof AllowedOptions].onSave_()
  }
  nextTick_((): void => { document.documentElement!.classList.remove("loading") })
  void isVApiReady_.then(disconnect_)
  location.hash && nextTick_(window.onhashchange as () => void)
  enableNextTick_(kReadyInfo.NONE, kReadyInfo.LOCK);

  Option_.all_.keyMappings.onSave_ = () => post_(kPgReq.keyMappingErrors).then(onKeyMappingsError_)
  let useDarkQuery = true
  let darkMedia: MediaQueryList | null = matchMedia("(prefers-color-scheme: dark)")
  const onChange = (): void => {
    if (OnFirefox && (Build.MinFFVer >= FirefoxBrowserVer.MinMediaQueryListenersWorkInBg
          || CurFFVer_ > FirefoxBrowserVer.MinMediaQueryListenersWorkInBg - 1)) { /* empty */ }
    else if (!useDarkQuery || !darkOpt.saved_) { /* empty */ }
    else { void post_(kPgReq.updateMediaQueries) }
    setTimeout(useLocalStyle, 34)
  }
  const darkOpt = Option_.all_.autoDarkMode
  const useLocalStyle = (): void => {
      const rawVal = darkOpt.readValueFromElement_()
      const val = rawVal === 2 ? !!darkMedia && darkMedia.matches : rawVal === 1
      if (VApi && VApi.z) {
        const root = VApi.y().r
        if (root) {
          let uiParent = root.firstElementChild && (root.firstElementChild as HTMLElement).localName === "span"
              ? root.firstElementChild as EnsuredMountedHTMLElement : root
          const children = OnChrome && Build.MinCVer < BrowserVer.MinEnsured$ForOf$ForDOMListTypes
              && Build.MinCVer >= BrowserVer.BuildMinForOf && CurCVer_ < BrowserVer.MinEnsured$ForOf$ForDOMListTypes
              ? [].slice.call(uiParent.children) : uiParent.children as ArrayLike<Element> as HTMLElement[]
          for (let el of children) {
            if (el.localName !== "style") {
              el.classList.toggle("D", val)
              el = el.firstElementChild as HTMLElement | null || el
              if (el.localName === "iframe") {
                const isFind = el.classList.contains("Find")
                const childDoc = (el as HTMLIFrameElement).contentDocument!
                const dark = childDoc.querySelector("style#dark") as HTMLStyleElement
                dark && dark.sheet && (dark.sheet.disabled = !val)
                childDoc.body!.classList.toggle(isFind ? "D" : "has-dark", val)
                if (isFind) {
                  const input = VApi.y().f
                  input && input.parentElement!.classList.toggle("D", val)
                }
              }
            }
          }
        }
        void (post_(kPgReq.updatePayload, { key: "d", val }) as Promise<SettingsNS.FrontendSettingCache["d"]>)
        .then((val2): void => { VApi!.z!.d = val2 })
      }
      toggleDark_(val ? rawVal === 2 ? 2 : 1 : 0)
  }
  // As https://bugzilla.mozilla.org/show_bug.cgi?id=1550804 said, to simulate color schemes, enable
  // https://developer.mozilla.org/en-US/docs/Mozilla/Firefox/Experimental_features#Color_scheme_simulation
  darkOpt.onSave_ = onChange;
  (OnChrome ? (Build.MinCVer >= BrowserVer.MinMediaQuery$PrefersColorScheme
      || CurCVer_ > BrowserVer.MinMediaQuery$PrefersColorScheme - 1) : !OnEdge) ? nextTick_((): void => {
    if (OnFirefox && Build.MinFFVer < FirefoxBrowserVer.MinMediaQuery$PrefersColorScheme
        && CurFFVer_ < FirefoxBrowserVer.MinMediaQuery$PrefersColorScheme - 1) {
      darkMedia = null
      return
    }
    darkOpt.previous_ === 2 && void isVApiReady_.then(onChange)
    darkMedia!.onchange = onChange
  }) : (darkMedia = null)

  OnFirefox && setTimeout((): void => {
    const K = GlobalConsts.kIsHighContrast
    const hasFC = matchMedia("(forced-colors)").matches
    let valInLocal: string | null | undefined
    const test = hasFC ? null : document.createElement("div")
    if (test) {
      test.style.display = "none"
      test.style.color = "#543";
      (document.body as HTMLBodyElement).append!(test)
    }
    void post_(kPgReq.getStorage, K).then((res): void => {
      valInLocal = res[K] as string | undefined
      if (!test && valInLocal == null) { return }
    requestIdleCallback!((): void => {
      const newColor = test && (getComputedStyle(test).color || "").replace(<RegExpG> / /g, "").toLowerCase()
      const isHC = hasFC ? false : !!newColor && newColor !== "rgb(85,68,51)"
      test && test.remove()
      const oldIsHC = valInLocal === "1"
      if (isHC !== oldIsHC) {
        void post_(kPgReq.reloadCSS, { hc: isHC })
      }
    }, { timeout: 1e3 })
    })
  }, 34)

  nextTick_(() => {
    setTimeout(() => {
      const loaderScript = document.createElement("script")
      loaderScript.src = "loader.js"
      loaderScript.async = true
      document.head!.appendChild(loaderScript)
      document.documentElement!.classList.add("smooth")
    }, 120)
  })
};

const onKeyUp = (event: KeyboardEventToPrevent): void => {
  const el = event.target as Element, i = event.keyCode
  if (i !== kKeyCode.enter) {
    if (i !== kKeyCode.space) { return }
    if (el instanceof HTMLSpanElement && el.parentElement instanceof HTMLLabelElement) {
      prevent_(event)
      const ctrl = el.parentElement.control as HTMLInputElement
      ctrl.disabled || simulateClick_(ctrl)
    }
    return
  } else if (el instanceof HTMLAnchorElement) {
    el.hasAttribute("href") || (setTimeout(function (el1) {
      simulateClick_(el1)
      el1.blur()
    }, 0, el), prevent_(event))
  } else if (event.ctrlKey || event.metaKey) {
    prevent_(event)
    el.blur && el.blur()
    if (savedStatus_()) {
      didBindEvent_("click")
      void Option_.saveOptions_().then((changed): void => { changed && markSaved_() })
    }
  }
}


if (OnChrome && Build.MinCVer < BrowserVer.Min$Option$HasReliableFontSize
    && CurCVer_ < BrowserVer.Min$Option$HasReliableFontSize) {
  nextTick_(el => { el.classList.add("font-fix") }, $("select"))
}

export const noBlobSupport_cr_mv2_ = (autoReopenPage?: 1): boolean => {
  const mayCrash = !Build.MV3 && OnChrome && Build.MinCVer < BrowserVer.MinExtOptionsOnStartupCanCreateBlobURLSafely
      && CurCVer_ < BrowserVer.MinExtOptionsOnStartupCanCreateBlobURLSafely
      && (Build.MinCVer >= BrowserVer.MinExtOptionsOnStartupMayCrashOnCreatingBlobURL
          || CurCVer_ > BrowserVer.MinExtOptionsOnStartupMayCrashOnCreatingBlobURL - 1)
      && !browser_.extension.getBackgroundPage
  if (mayCrash && autoReopenPage) {
    post_(kPgReq.reopenTab, { url: location.href.split("#")[0] + "#importButton", tabId: selfTabId_ })
  }
  return mayCrash
}

delayBinding_("#importButton", "click", (): void => {
  const opt = $<HTMLSelectElement>("#importOptions");
  opt.onchange ? opt.onchange(null as never)
  : OnChrome && !Build.MV3 && noBlobSupport_cr_mv2_(1) || simulateClick_($("#settingsFile"))
}, "on")

nextTick_((el0): void => {
  const platform = bgSettings_.platform_
  let name = BrowserName_, version: number = OnFirefox ? CurFFVer_ : CurCVer_
  if (!name) {
  const data = navigator.userAgentData
  const brands = (OnChrome && Build.MinCVer >= BrowserVer.MinEnsuredNavigator$userAgentData ? data!.brands
      : data && (OnChrome && Build.MinCVer <= BrowserVer.Only$navigator$$userAgentData$$$uaList
          ? data.brands || data.uaList : data.brands) || []
    ).filter(i => (OnChrome ? parseInt(i.version) === CurCVer_ && i.brand !== "Chromium" || i.brand.includes("Opera")
      : OnFirefox ? parseInt(i.version) === CurFFVer_ : true) && !(` ${i.brand} `.includes(" Not ")))
  const ua = navigator.userAgent || ""
  const uaFork = ua.includes("Helium") ? "Helium" : ua.includes("Brave") ? "Brave"
    : ua.includes("Vivaldi") ? "Vivaldi" : ua.includes("YaBrowser") ? "Yandex Browser"
    : ua.includes("Whale") ? "Whale" : ""
  const brand = uaFork ? null
    : OnChrome && brands.find(i => (<RegExpOne> /\b(Edge|Opera|Helium|Brave|Vivaldi|Arc|YaBrowser|Whale)\b/i).test(i.brand)) || brands[0]
  const nameFallback = OnFirefox ? "Firefox" : IsEdg_ ? "MS Edge" : ""
  // Many Chromium forks (Helium, Brave, ...) send a "Google Chrome" brand indistinguishable from real Chrome;
  // only claim it when a fork token/brand says otherwise above.
  name = uaFork || (brand ? (brand.brand === "Google Chrome" ? "Chromium" : brand.brand) : data ? nameFallback || "Chromium"
      : OnChrome && ((<RegExpOne> /\bChromium\b/).exec(navigator.userAgent!) || [""])[0] || nameFallback || "Chrome")
    if (brand) { version = parseInt(brand.version) }
  }
el0.textContent = (OnEdge ? "MS Edge (EdgeHTML)"
    : name + " " + version + (OnChrome && name === "Chromium" ? oTrans_("based") : "")
  ) + oTrans_("comma") + oTrans_("NS")
  + (oTrans_(platform as "win" | "mac") || platform[0].toUpperCase() + platform.slice(1))
  for (const el of $$(".about-browser")) { el.textContent = el0.textContent }
}, $("#browserName"));

document.addEventListener("keydown", (event): void => {
  if ((Build.OS === kBOS.MAC as number || Build.OS & kBOS.MAC && !PageOs_) && event.metaKey) {
    onKeyUp(event)
    return
  } else if (event.keyCode !== kKeyCode.space) {
    if (!VApi || !VApi.z || "input textarea".includes(document.activeElement!.localName as string)) { return; }
    const key = VApi.r[3]({c: kChar.INVALID, e: event, i: event.keyCode, v: ""}, kModeId.NO_MAP_KEY)
    if (key === "a-" + kChar.f12) {
      let el2 = $<HTMLSelectElement>("#importOptions");
      const oldSelected = el2.selectedIndex, callback = (): void => {
        el2.onchange && el2.onchange(null as never)
        el2.selectedIndex = oldSelected
      }
      $<HTMLOptionElement>("#recommendedSettings").selected = true;
      el2.onchange != null ? callback() : setTimeout(callback, 100) && el2.click()
    }
    else if (key === "?") {
      if (!Build.NDEBUG) {
        console.log('The document receives a "?" key which has been passed (excluded) by Surfcast,',
          "so open the help dialog.");
      }
      $("#showCommands").click();
    }
    return;
  }
  const el = event.target as Element;
  if (el.localName === "span" && (el as EnsuredMountedHTMLElement).parentElement.localName === "label") {
    event.preventDefault()
  }
});

/* Category panes: show only rows belonging to the selected sidebar category
   (like macOS Settings). Rows carry data-pane in options.html; "all" shows
   every row. The dialog-ui popup has no sidebar and always shows all rows. */
let curPane_ = ""
let searchQuery_ = ""
const paneOf_ = (node: HTMLElement): string => {
  for (let el: HTMLElement | null = node; el; el = el.parentElement as HTMLElement | null) {
    const pane = el.getAttribute("data-pane")
    if (pane) { return pane }
  }
  return ""
}
const applyVisibility_ = (): void => {
  let anyField = false
  for (const row of $$("#wrapper tr[data-pane]")) {
    const isHead = row.classList.contains("pane-head")
    const show = searchQuery_
        ? !isHead && (row.textContent || "").toLowerCase().includes(searchQuery_)
        : curPane_ === "all" || row.getAttribute("data-pane") === curPane_
    row.style.display = show ? "" : "none"
    anyField ||= show && !isHead
  }
  const emptyRow = $("#searchEmpty")
  emptyRow && (emptyRow.style.display = searchQuery_ && !anyField ? "" : "none")
  for (const link of $$("#sidebar .nav-item")) {
    link.classList.toggle("active", !searchQuery_ && (link.getAttribute("data-pane") || "") === curPane_)
  }
}
const activatePane_ = (pane: string): void => {
  if (document.body!.classList.contains("dialog-ui")) { return }
  for (const el of $$(".highlight")) { el.classList.remove("highlight") }
  curPane_ = pane
  searchQuery_ = ""
  const searchInput = $("#settingsSearch") as (HTMLInputElement & { value: string }) | null
  searchInput && (searchInput.value = "")
  applyVisibility_()
}

export const onHash_ = (hash: string): void => {
  let node: HTMLElement | null;
  hash = hash.slice(hash[1] === "!" ? 2 : 1);
  if (!hash || !(<RegExpI> /^[a-z][\w-]*$/i).test(hash)) { return; }
  if (hash === "all") { activatePane_("all"); return; }
  if (node = $(`[data-hash="${hash}"]`) as HTMLElement | null) {
    didBindEvent_("click")
    if (node.onclick) {
        (node as ElementWithHash).onclick(null, "hash");
    }
  } else if (node = !OnEdge && (!OnChrome || Build.MinCVer >= BrowserVer.MinEnsuredCaseInSensitiveAttrSelector
      || CurCVer_ >= BrowserVer.MinEnsuredCaseInSensitiveAttrSelector)
      ? $(`[id="${hash.replace(<RegExpG & RegExpSearchable<0>> /-/g, "")}" i]`)
      : hash.includes("-") && $("#" + hash.replace(<RegExpG & RegExpSearchable<0>> /-[a-z]/gi
        , s => s[1].toUpperCase())) || $("#" + hash)) {
    if ((node.dataset as KnownOptionsDataset).model != null) {
      if (node.localName === "input" && (node as HTMLInputElement).type === "checkbox") {
        const p1 = node.parentElement as EnsuredMountedHTMLElement, p2 = p1.parentElement
        node = p2.localName === "td" ? p2 : p1
      }
      node.classList.add("highlight")
    }
    const pane = paneOf_(node)
    pane && activatePane_(pane)
    const callback = function (event?: Event): void {
      if (event && event.target !== window) { return; }
      if (window.onload) {
        window.onload = null as never;
        !OnEdge && (!OnChrome || Build.MinCVer >= BrowserVer.MinEnsuredCSS$ScrollBehavior
          || Element.prototype.scrollBy as unknown)
        ? (scrollTo as typeof scrollBy)({behavior: "instant", top: 0, left: 0}) : scrollTo(0, 0)
      }
      scrollAndFocus_(node!)
      const tag = node!.localName
      if (tag === "button" || tag === "a") { simulateClick_(node!) }
    };
    if (document.readyState === "complete") { return callback(); }
    window.scrollTo(0, 0);
    window.onload = callback;
  }
};
window.onhashchange = () => { onHash_(location.hash) }

/* Sidebar active-section tracking: highlight the nav item whose target
   section is currently crossing the upper part of the viewport. */
nextTick_((): void => {
  const items: Array<[string, HTMLElement, HTMLElement]> = []
  for (const link of $$("#sidebar .nav-item")) {
    const hash = (link.getAttribute("href") || "").slice(1)
    const target = hash && document.getElementById(hash)
    target && items.push([hash, link, target])
  }
  if (!items.length) { return }
  let queued = false
  const update = (): void => {
    queued = false
    if (searchQuery_ || curPane_ && curPane_ !== "all") { return; }
    let current = scrollY < 50 ? items[0][0] : ""
    if (scrollY >= 50) {
      for (let i = 0; i < items.length; i++) {
        items[i][2].getBoundingClientRect().top <= (window.innerHeight as number) * 0.5 && (current = items[i][0])
      }
    }
    for (let i = 0; i < items.length; i++) {
      items[i][1].classList.toggle("active", items[i][0] === current)
    }
  }
  window.addEventListener("scroll", (): void => {
    if (!queued) { queued = true; requestAnimationFrame(update) }
  })
  /* Rowspans would land on the next visible row when panes hide rows and
     shift its cells a column right; following rows have empty captions. */
  for (const td of $$("#wrapper td[rowspan]")) { td.removeAttribute("rowspan") }
  /* rows without a help cell: span the control cell so card backgrounds align */
  for (const row of $$("#wrapper tr[data-pane]")) {
    const cells = row.children
    cells.length === 2 && !cells[1].getAttribute("colspan") && cells[1].setAttribute("colspan", "2")
  }
  !curPane_ && activatePane_("search") // land on Search (first General pane) when opened without a hash
  update()
})

/* Sidebar settings search: while querying, show only matching rows
   (across panes); clearing restores the active pane. */
nextTick_((): void => {
  const input = $("#settingsSearch") as (HTMLInputElement & { value: string }) | null
  input && input.addEventListener("input", (): void => {
    searchQuery_ = input.value.trim().toLowerCase()
    applyVisibility_()
  })
})

/* Theme picker tiles: rewrite the theme-* token inside #vomnibarOptions JSON
   (all other style tokens preserved), fire input, then auto-save that option. */
nextTick_((): void => {
  const ta = $("#vomnibarOptions") as (HTMLTextAreaElement & { value: string }) | null
  if (!ta || !$("#themePicker")) { return }
  const tiles = $$("#themePicker .theme-tile")
  const readObj = (): Dict<any> | null => {
    const text = ta.value.trim()
    if (!text) { return {} }
    try {
      const obj = JSON.parse(text) as Dict<any>
      return obj && typeof obj === "object" ? obj : null
    } catch { return null }
  }
  const tokensOf = (obj: Dict<any>): string[] =>
      (((obj["styles"] as string) || "") + "").split(/\s+/).filter(Boolean)
  const sync = (): void => {
    const obj = readObj()
    const theme = obj ? tokensOf(obj).find(t => t.startsWith("theme-")) || "" : ""
    for (const tile of tiles) {
      tile.classList.toggle("active", (tile.getAttribute("data-theme") || "") === theme)
    }
  }
  let saveChain: Promise<void> = Promise.resolve()
  const apply = (token: string): void => {
    const obj = readObj()
    if (!obj) { return }
    const rest = tokensOf(obj).filter(t => !t.startsWith("theme-"))
    token && rest.push(token)
    obj["styles"] = rest.join(" ")
    ta.value = JSON.stringify(obj, null, 4)
    ta.dispatchEvent(new Event("input", { bubbles: true }))
    sync()
    /* Auto-save just the Vomnibar option, so picking a theme applies at once
       instead of requiring a manual "Save changes" click. */
    const opt = Option_.all_.vomnibarOptions
    opt && (saveChain = saveChain.then(async (): Promise<void> => {
      await opt.save_()
      ta.dispatchEvent(new Event("input", { bubbles: true }))
    }))
  }
  for (const tile of tiles) {
    tile.addEventListener("click", (): void => apply(tile.getAttribute("data-theme") || ""))
  }
  ta.addEventListener("input", sync)
  sync()
  /* settings are fetched async; re-sync until the textarea is populated */
  let tries = 0
  const timer = setInterval((): void => {
    sync()
    if (ta.value.trim() || ++tries > 15) { clearInterval(timer) }
  }, 200)
})

/* Vomnibar GUI: controls edit the same JSON the hidden textarea holds
   (theme picker pattern: parse -> mutate -> stringify -> dispatch input). */
nextTick_((): void => {
  const ta = $("#vomnibarOptions") as (HTMLTextAreaElement & { value: string }) | null
  if (!ta || !$("#vomniGui")) { return }
  const el = <T extends HTMLElement> (sel: string): (T & { checked: boolean, value: string }) | null =>
      $(sel) as (T & { checked: boolean, value: string }) | null
  const defaults: Dict<any> = { actions: "", maxMatches: 10, queryInterval: 333, sizes: "83,27,52,0.8,832", styles: "mono-url" }
  const readObj = (): Dict<any> | null => {
    const text = ta.value.trim()
    if (!text) { return { ...defaults } }
    try {
      const obj = JSON.parse(text) as Dict<any>
      return obj && typeof obj === "object" ? obj : null
    } catch { return null }
  }
  const tokens = (obj: Dict<any>, key: string): string[] =>
      (((obj[key] as string) || "") + "").split(/\s+/).filter(Boolean)
  const setToken = (obj: Dict<any>, key: string, token: string, on: boolean): void => {
    const list = tokens(obj, key).filter(t => t !== token)
    on && list.push(token)
    obj[key] = list.join(" ")
  }
  const clampNum = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, isFinite(v) ? v : lo))
  const sync = (): void => {
    const obj = readObj()
    if (!obj) { return }
    const styles = tokens(obj, "styles"), actions = tokens(obj, "actions")
    const dark = el<HTMLInputElement>("#vgDark"), mono = el<HTMLInputElement>("#vgMonoUrl")
    const opener = el<HTMLInputElement>("#vgOpener"), icase = el<HTMLInputElement>("#vgIcase")
    dark && (dark.checked = styles.includes("dark"))
    mono && (mono.checked = styles.includes("mono-url"))
    opener && (opener.checked = actions.includes("opener"))
    icase && (icase.checked = actions.includes("icase"))
    const timeTok = styles.includes("absolute-num-time") ? "absolute-num-time"
        : styles.includes("absolute-time") ? "absolute-time" : styles.includes("time") ? "time" : ""
    for (const btn of $$("#vgTime button")) {
      btn.classList.toggle("active", (btn.getAttribute("data-time") || "") === timeTok)
    }
    const mm = el<HTMLInputElement>("#vgMaxMatches"), qi = el<HTMLInputElement>("#vgQueryInterval")
    mm && (mm.value = String(clampNum(+obj["maxMatches"] || 10, 3, 25)))
    qi && (qi.value = String(clampNum(+obj["queryInterval"] || 0, 0, 1200)))
    const parts = ((obj["sizes"] as string) || defaults["sizes"]).split(",")
    for (let i = 0; i < 5; i++) {
      const input = el<HTMLInputElement>("#vgSize" + i)
      input && (input.value = parts[i] != null && parts[i] !== "" ? parts[i] : (defaults["sizes"] as string).split(",")[i])
    }
  }
  const apply = (mutate: (obj: Dict<any>) => void): void => {
    const obj = readObj()
    if (!obj) { sync(); return }
    mutate(obj)
    ta.value = JSON.stringify(obj, null, 4)
    ta.dispatchEvent(new Event("input", { bubbles: true }))
    sync()
  }
  const bindToggle = (sel: string, key: string, token: string): void => {
    const input = el<HTMLInputElement>(sel)
    input && input.addEventListener("change", (): void =>
        apply(obj => setToken(obj, key, token, input.checked)))
  }
  bindToggle("#vgDark", "styles", "dark")
  bindToggle("#vgMonoUrl", "styles", "mono-url")
  bindToggle("#vgOpener", "actions", "opener")
  bindToggle("#vgIcase", "actions", "icase")
  for (const btn of $$("#vgTime button")) {
    btn.addEventListener("click", (): void => {
      const tok = btn.getAttribute("data-time") || ""
      apply(obj => {
        const rest = tokens(obj, "styles").filter(t => t !== "time" && t !== "absolute-time" && t !== "absolute-num-time")
        tok && rest.push(tok)
        obj["styles"] = rest.join(" ")
      })
    })
  }
  const bindNumber = (sel: string, fn: (obj: Dict<any>, v: number) => void): void => {
    const input = el<HTMLInputElement>(sel)
    input && input.addEventListener("change", (): void => {
      const v = parseFloat(input.value)
      isFinite(v) && apply(obj => fn(obj, v))
    })
  }
  bindNumber("#vgMaxMatches", (obj, v) => { obj["maxMatches"] = clampNum(Math.round(v), 3, 25) })
  bindNumber("#vgQueryInterval", (obj, v) => { obj["queryInterval"] = clampNum(Math.round(v), 0, 1200) })
  for (let i = 0; i < 5; i++) {
    const idx = i
    bindNumber("#vgSize" + idx, (obj, v) => {
      const parts = ((obj["sizes"] as string) || defaults["sizes"]).split(",")
      const dfl = (defaults["sizes"] as string).split(",")
      while (parts.length < 5) { parts.push(dfl[parts.length]) }
      parts[idx] = String(idx === 3 ? v : Math.round(v))
      obj["sizes"] = parts.join(",")
    })
  }
  const reset = $("#vgReset")
  reset && reset.addEventListener("click", (): void => {
    ta.value = ""
    ta.dispatchEvent(new Event("input", { bubbles: true }))
    sync()
  })
  ta.addEventListener("input", sync)
  sync()
  /* settings load async; re-sync until the textarea is populated */
  let tries = 0
  const timer = setInterval((): void => {
    sync()
    if (ta.value.trim() || ++tries > 15) { clearInterval(timer) }
  }, 200)
})

/* Key-mappings GUI (Tuna-style structured rows): the hidden textarea stays the source
   of truth — parse -> mutate -> serialize -> dispatch input, same pattern as above.
   Consecutive mappings sharing a 2-unit prefix render as a collapsible group. */
nextTick_((): void => {
  const ta = $("#keyMappings") as (HTMLTextAreaElement & { value: string }) | null
  const rowsEl = $("#kmRows") as HTMLElement | null, bodyEl = $("#kmBody") as HTMLElement | null
  if (!ta || !rowsEl || !bodyEl || !$("#kmGui")) { return }
  type KmRow = { kind: "map", keys: string, cmd: string, args: string } | { kind: "raw", text: string }
  let model: KmRow[] = [], trailingNL = false, guiEdited = false, suppressed = false
  const collapsed = new Set!<string>()
  const unitsOf = (keys: string): string[] => keys.match(<RegExpG> /<[^>]+>|\S/g) || (keys ? [keys] : [])
  const groupPrefix = (keys: string): string => {
    const u = unitsOf(keys)
    return u.length >= 3 ? u[0] + u[1] : ""
  }
  const splitArgs = (s: string): string[] => {
    const out: string[] = []
    let cur = "", q = false
    for (const ch of s) {
      if (ch === '"') { q = !q }
      if (ch === " " && !q) {
        if (cur) { out.push(cur); cur = "" }
      } else { cur += ch }
    }
    cur && out.push(cur)
    return out
  }
  const parse = (text: string): KmRow[] => {
    trailingNL = text.endsWith("\n")
    if (!text) { return [] }
    const lines = text.split("\n")
    trailingNL && lines.pop()
    return lines.map((line): KmRow => {
      const t = line.trim()
      if (t && !t.startsWith("#")) {
        const parts = splitArgs(t)
        if (parts[0] === "map" && parts.length >= 3) {
          return { kind: "map", keys: parts[1], cmd: parts[2], args: parts.slice(3).join(" ") }
        }
      }
      return { kind: "raw", text: line }
    })
  }
  const serialize = (): string => {
    // Incomplete draft rows (just added, nothing typed yet) stay GUI-only: writing
    // them would produce `map  ` lines the key checker rejects as empty sequences.
    const lines = model.filter(r => r.kind === "raw" || (r.keys.trim() && r.cmd.trim()))
        .map(r => r.kind === "map"
            ? `map ${r.keys} ${r.cmd}` + (r.args ? " " + r.args : "")
            : r.text)
    return lines.join("\n") + (trailingNL && lines.length ? "\n" : "")
  }
  const writeBack = (): void => {
    const text = serialize()
    if (ta.value !== text) {
      ta.value = text
      suppressed = true
      ta.dispatchEvent(new Event("input", { bubbles: true }))
      suppressed = false
    }
  }
  const mkInput = (cls: string, field: string, value: string, ph: string): HTMLInputElement => {
    const inp = document.createElement("input")
    inp.className = cls; inp.value = value; inp.placeholder = ph; inp.setAttribute("data-field", field)
    inp.setAttribute("autocomplete", "off"); inp.setAttribute("spellcheck", "false")
    return inp
  }
  const mkBtn = (text: string, action: string, title: string): HTMLButtonElement => {
    const b = document.createElement("button")
    b.type = "button"; b.className = "km-icon"; b.textContent = text; b.title = title
    b.setAttribute("data-action", action)
    return b
  }
  const mkChip = (text: string, cls: string): HTMLSpanElement => {
    const chip = document.createElement("span")
    chip.className = cls; chip.textContent = text
    return chip
  }
  const renderRow = (idx: number, prefix: string): HTMLDivElement => {
    const row = document.createElement("div")
    row.className = "km-row" + (prefix ? " km-row-child" : "")
    row.setAttribute("data-idx", String(idx))
    const r = model[idx]
    if (r.kind === "raw") {
      row.appendChild(mkInput("km-raw", "raw", r.text, "raw line — comment, unmap, run, shortcut…"))
    } else {
      if (prefix) {
        // grouped child: leaf only (shared prefix, incl. leader, shown once on the group header)
        const leaf = mkInput("km-leaf", "leaf", unitsOf(r.keys).slice(2).join(""), "key")
        leaf.setAttribute("data-prefix", prefix)
        leaf.title = "full keys: " + r.keys
        row.appendChild(leaf)
      } else {
        row.appendChild(mkInput("km-keys", "keys", r.keys, "keys"))
      }
      const cmd = mkInput("km-cmd", "cmd", r.cmd, "command")
      cmd.setAttribute("list", "kmCommands")
      cmd.title = r.cmd
      row.appendChild(cmd)
      const args = mkInput("km-args", "args", r.args, 'args e.g. keyword="https://x.com"')
      args.title = r.args
      row.appendChild(args)
    }
    row.appendChild(mkBtn("⧉", "dup", "Duplicate row"))
    row.appendChild(mkBtn("×", "del", "Delete row"))
    return row
  }
  const render = (): void => {
    rowsEl.innerHTML = ""
    let i = 0
    while (i < model.length) {
      const r = model[i]
      const prefix = r.kind === "map" ? groupPrefix(r.keys) : ""
      if (prefix) {
        let j = i + 1
        while (j < model.length && model[j].kind === "map"
            && groupPrefix((model[j] as { keys: string }).keys) === prefix) { j++ }
        if (j - i >= 2) {
          const grp = document.createElement("div")
          grp.className = "km-group" + (collapsed.has(prefix) ? " collapsed" : "")
          const head = document.createElement("button")
          head.type = "button"; head.className = "km-group-head"; head.setAttribute("data-action", "toggle-group")
          head.setAttribute("data-group", prefix)
          head.appendChild(mkChip(prefix, "km-chip"))
          const cnt = document.createElement("span")
          cnt.className = "km-group-count"; cnt.textContent = String(j - i)
          const chev = document.createElement("span")
          chev.className = "km-chev"; chev.textContent = collapsed.has(prefix) ? "▸" : "▾"
          head.appendChild(cnt); head.appendChild(chev)
          grp.appendChild(head)
          const body = document.createElement("div")
          body.className = "km-group-body"
          for (let k = i; k < j; k++) { body.appendChild(renderRow(k, prefix)) }
          grp.appendChild(body)
          rowsEl.appendChild(grp)
          i = j
          continue
        }
      }
      rowsEl.appendChild(renderRow(i, ""))
      i++
    }
  }
  const refresh = (): void => { model = parse(ta.value); render() }
  const focusRow = (idx: number): void => {
    const inp = rowsEl.querySelector(`[data-idx="${idx}"] input`) as HTMLInputElement | null
    inp && inp.focus()
  }
  rowsEl.addEventListener("input", (e): void => {
    const target = e.target as HTMLInputElement & { dataset: DOMStringMap }
    const rowEl = target.closest!("[data-idx]") as HTMLElement | null
    if (!rowEl) { return }
    const idx = +rowEl.getAttribute("data-idx")!, r = model[idx]
    if (!r) { return }
    guiEdited = true
    if (r.kind === "raw") {
      if (target.dataset["field"] === "raw") { r.text = target.value }
    } else if (target.dataset["field"] === "leaf") {
      r.keys = (target.getAttribute("data-prefix") || "") + target.value
    } else if (r.kind === "map") {
      r[target.dataset["field"] as "keys" | "cmd" | "args"] = target.value
    }
    writeBack()
  })
  rowsEl.addEventListener("click", (e): void => {
    const btn = (e.target as HTMLElement).closest!("[data-action]") as HTMLElement | null
    if (!btn) { return }
    const action = btn.getAttribute("data-action")!
    if (action === "toggle-group") {
      const g = btn.getAttribute("data-group")!, grp = btn.closest!(".km-group")
      collapsed.has(g) ? collapsed.delete(g) : collapsed.add(g)
      grp && grp.classList.toggle("collapsed", collapsed.has(g))
      const chev = grp && grp.querySelector(".km-chev")
      chev && (chev.textContent = collapsed.has(g) ? "▸" : "▾")
      return
    }
    const rowEl = btn.closest!("[data-idx]") as HTMLElement | null
    if (!rowEl) { return }
    const idx = +rowEl.getAttribute("data-idx")!
    guiEdited = true
    if (action === "del") {
      model.splice(idx, 1)
    } else if (action === "dup") {
      model.splice(idx + 1, 0, { ...model[idx] })
    } else { return }
    writeBack(); render(); focusRow(idx)
  })
  const addBtn = $("#kmAdd")
  addBtn && addBtn.addEventListener("click", (): void => {
    guiEdited = true
    model.push({ kind: "map", keys: "", cmd: "", args: "" })
    writeBack(); render()
    focusRow(model.length - 1)
  })
  ta.hidden = true // structured GUI only; textarea stays the hidden source of truth
  ta.addEventListener("input", (): void => {
    if (!suppressed && !guiEdited) { refresh() }
  })

  /* command suggestions from the shipped help-dialog strings (free text still allowed) */
  void fetch("/i18n/en/help_dialog.json").then(r => r.json())
      .then((d: unknown): void => {
        const dl = $("#kmCommands")
        if (!dl || !d || typeof d !== "object") { return }
        const obj = d as Dict<any>
        for (const k of Object.keys(obj)) {
          const v = obj[k]
          if (typeof v === "string" && v.includes(" ") && (<RegExpI> /^[A-Za-z][\w.]*$/).test(k)) {
            const o = document.createElement("option")
            o.value = k; o.label = v
            dl.appendChild(o)
          }
        }
      }).catch((): void => { /* suggestions are optional */ })
  refresh()
  /* settings load async; re-render until the textarea is populated */
  let tries = 0
  const timer = setInterval((): void => {
    if (guiEdited) { clearInterval(timer); return }
    refresh()
    if (ta.value.trim() || ++tries > 15) { clearInterval(timer) }
  }, 200)
})

/* Search-engine picker (Chrome-style card + dialog): the hidden #searchUrl input
   stays the source of truth ("<url-template> <Name>"); the card/dialog only read
   and rewrite it through the normal input event (auto-save + checker flows). */
nextTick_((): void => {
  const input = $("#searchUrl") as (HTMLInputElement & { value: string }) | null
  const dialog = $("#seDialog") as HTMLElement | null, optsEl = $("#seOptions") as HTMLElement | null
  if (!input || !dialog || !optsEl || !$("#seCard")) { return }
  const engines: ReadonlyArray<readonly [string, string, string, string]> = [
    ["Google", "https://www.google.com/search?q=$s", "#4285f4", "google.com"],
    ["Brave", "https://search.brave.com/search?q=$s", "#fb542b", "search.brave.com"],
    ["Microsoft Bing", "https://www.bing.com/search?q=%s", "#258ff4", "bing.com"],
    ["DuckDuckGo", "https://duckduckgo.com/?q=$s", "#de5833", "duckduckgo.com"],
    ["百度", "https://www.baidu.com/s?ie=UTF-8&wd=%s", "#2932e1", "baidu.com"],
  ]
  const setAvatar = (avatar: HTMLElement, initial: string, color: string, domain: string): void => {
    avatar.textContent = initial
    avatar.style.background = color
    if (!domain) { return }
    const img = document.createElement("img")
    img.alt = initial
    img.src = "https://www.google.com/s2/favicons?domain=" + domain + "&sz=64"
    img.addEventListener("load", (): void => {
      avatar.textContent = ""
      avatar.style.background = "transparent"
      avatar.appendChild(img)
    })
  }
  let pending = ""
  const parseName = (value: string): string => {
    const t = value.trim()
    const sp = t.indexOf(" ")
    if (sp > 0 && t.slice(sp + 1).trim()) { return t.slice(sp + 1).trim() }
    const protoEnd = t.indexOf("://")
    const host = (protoEnd > 0 ? t.slice(protoEnd + 3) : t).split(<RegExpG> /\//)[0]
    return (<RegExpOne> /^www\./).test(host) ? host.slice(4) : host || t || "—"
  }
  const syncCard = (): void => {
    const name = parseName(input.value)
    const nameEl = $("#seName"), avatar = $("#seAvatar") as HTMLElement | null
    nameEl && (nameEl.textContent = name)
    if (avatar) {
      const hit = engines.find(([n]) => n === name)
      const t = input.value.trim(), protoEnd = t.indexOf("://")
      const host = (protoEnd > 0 ? t.slice(protoEnd + 3) : t).split(<RegExpG> /\//)[0]
      setAvatar(avatar, (name[0] || "?").toUpperCase(), hit ? hit[2] : "rgba(94,92,230,.85)", hit ? hit[3] : host)
    }
  }
  const renderOptions = (): void => {
    optsEl.innerHTML = ""
    pending = input.value.trim()
    for (const [name, template, color, domain] of engines) {
      const value = template + " " + name
      const row = document.createElement("button")
      row.type = "button"
      row.className = "se-opt" + (value === pending ? " selected" : "")
      row.setAttribute("data-value", value)
      const avatar = document.createElement("span")
      avatar.className = "se-avatar"
      setAvatar(avatar, name[0], color, domain)
      const label = document.createElement("span")
      label.className = "se-opt-name"; label.textContent = name
      const radio = document.createElement("span")
      radio.className = "se-radio"
      row.appendChild(avatar); row.appendChild(label); row.appendChild(radio)
      row.addEventListener("click", (): void => {
        pending = value
        for (const el of $$(".se-opt", optsEl)) { el.classList.toggle("selected", el === row) }
      })
      optsEl.appendChild(row)
    }
  }
  const close = (): void => { dialog.hidden = true }
  const open = (): void => { renderOptions(); dialog.hidden = false }
  $("#seChange")?.addEventListener("click", open)
  $("#seCancel")?.addEventListener("click", close)
  $("#seSetDefault")?.addEventListener("click", (): void => {
    if (pending && pending !== input.value) {
      input.value = pending
      input.dispatchEvent(new Event("input", { bubbles: true }))
    }
    syncCard()
    close()
  })
  dialog.addEventListener("click", (e): void => { e.target === dialog && close() })
  dialog.addEventListener("keydown", (e): void => {
    if ((e as KeyboardEvent).key === "Escape") { close() }
  })
  input.addEventListener("input", syncCard)
  syncCard()
  /* settings load async; re-sync until the input is populated */
  let tries = 0
  const timer = setInterval((): void => {
    syncCard()
    if (input.value.trim() || ++tries > 15) { clearInterval(timer) }
  }, 200)
})

const scrollAndFocus_ = <T extends HTMLElement> (node: T, near?: boolean, callback?: (node: T) => void): void => {
  let last = -1
  OnChrome && Build.MinCVer < BrowserVer.MinScrollIntoViewOptions && CurCVer_ < BrowserVer.MinScrollIntoViewOptions
  ? node.scrollIntoViewIfNeeded!(true) : node.scrollIntoView({ block: near ? "nearest" : "center", behavior: "smooth" })
  const timer = setInterval((): void => {
    const newTop = scrollY
    if (newTop === last) { clearInterval(timer); callback && callback(node); node.focus() }
    last = newTop
  }, 72)
}

void bgSettings_.preloadCache_().then(optionsInitAll_)
void post_(kPgReq.keyMappingErrors).then((err): void => { nextTick_(onKeyMappingsError_, err) })
void post_(kPgReq.whatsHelp).then((matched): void => {
  matched !== "?" && nextTick_(([el, s]): void => { el.textContent = s }, [$("#questionShortcut"), matched] as const)
})

delayBinding_(document, "click", function onClickOnce(): void {
  const api1 = VApi, misc = api1 && api1.y()
  if (!misc || !misc.r) { return; }
  document.removeEventListener("click", onClickOnce, true);
  misc.r.addEventListener("click", function (event): void {
    let target = event.target as HTMLElement, str: string;
    if (VApi && target.classList.contains("HelpCommandName")) {
      str = target.textContent.slice(1, -1);
      VApi.p({
        H: kFgReq.copy,
        s: str
      });
    }
  }, true);

  OnChrome && document.addEventListener("click", (event): void => {
    const el = event.target as Element
    if (el.localName !== "a" || !(event.ctrlKey || event.metaKey) || selfTabId_ < GlobalConsts.TabIdNone) { return }
    const api2 = VApi, hintWorker = api2 && api2.b, stat = hintWorker && hintWorker.$()
    if (stat && stat.a && stat.k && stat.k.c === null) { // .a: isActive; .k.c === null : is calling executor
      const m1 = stat.m & ~HintMode.queue
      if (m1 < HintMode.min_job && m1 & HintMode.newTab && !(m1 & HintMode.focused)) {
          setTimeout((): void => {
            selfTabId_ >= 0 && (browser_.tabs ? browser_.tabs.update(selfTabId_, { active: true }, (): void => {})
            : void post_(kPgReq.callApi, { module: "tabs", name: "update", args: [selfTabId_, { active: true }] }))
          }, 0)
      }
    }
  })
}, true);

delayBinding_("#testKeyInputBox", "focus", function KeyTester(_focusEvent: Event): void {
  const box = _focusEvent.currentTarget as HTMLElement
  const testKeyInput = $<HTMLElement>("#testKeyInput")
  const text_ = (newText?: string, moveSel?: 0): string => {
    const result = newText !== void 0 ? testKeyInput.textContent = newText : testKeyInput.textContent
    if (newText && moveSel !== 0 && document.activeElement === testKeyInput) {
      const sel = getSelection(), node = testKeyInput.firstChild as Text
      sel.setBaseAndExtent(node, newText.length, node, newText.length)
    }
    return result
  }
  const tip_head = (testKeyInput.previousElementSibling as HTMLElement).textContent
  let lastKey: KeyboardEvent | undefined, lastPrevented = kKeyCode.None, hasOutline = false
  let lastKeyLayout: kKeyLayout
  let tick = 0
  testKeyInput.onkeydown = (event): void => {
    hasOutline && (hasOutline = false, testKeyInput.classList.remove("outline"))
    if (event.keyCode === kKeyCode.ime || event.key === "Process") {
      text_("")
      return
    }
    if (VApi && !isRepeated_(event)) {
      const eventWrapper: HandlerNS.Event = {c: kChar.INVALID, e: event as KeyboardEventToPrevent,
          i: event.keyCode, v: ""}
      const key = VApi.r[3](eventWrapper, kModeId.NO_MAP_KEY), isEsc = key === "esc" || key === "c-["
      const key2 = VApi.z!.l & kKeyLayout.inCmdIgnoreIfNotASCII
          ? VApi.r[3](eventWrapper, kModeId.NO_MAP_KEY_BUT_MAY_IGNORE_LAYOUT) : key
      if (!key && (eventWrapper.i === kKeyCode.shiftKey || event.key === "Shift")) {
        return // ignore an auto-generated `Shift` keydown during `Shift down + Numpad5 up` when NumLock is on
      }
      const s1 = key.length > 1 ? `<${key}>` : key || "(empty)"
      const s2 = key2 === key ? "" : key2.length > 1 ? `<${key2}>` : key2 || "(empty)"
      lastKey = event, lastKeyLayout = VApi.z!.l
      text_(s2 ? `${s1} / ${s2}` : s1)
      VApi.f(kFgCmd.insertMode, Object.setPrototypeOf<CmdOptions[kFgCmd.insertMode]>(
          { i: true, r: 0, k: "v-esc:test", p: true, h: tip_head + ` (${++tick})` }, null), 1, 0)
      if (key === "enter" || key === "tab" || key === "s-tab" || isEsc || key === "f12") {
        (key === "enter" || isEsc) && testKeyInput.blur()
        return
      }
    }
    lastPrevented = event.keyCode
    prevent_(event as KeyboardEventToPrevent)
  }
  testKeyInput.onkeyup = (event): void => {
    if ((event as KeyboardEventToPrevent).keyCode === lastPrevented) { prevent_(event as KeyboardEventToPrevent) }
  }
  testKeyInput.onfocus = (): void => {
    if (VApi) {
      testKeyInput.classList.add("outline")
      hasOutline = true
      tick = 0
      VApi.f(kFgCmd.insertMode, Object.setPrototypeOf<CmdOptions[kFgCmd.insertMode]>(
          { i: true, r: 0, k: "v-esc:test", p: true, h: tip_head }, null), 1, 0)
    }
  }
  testKeyInput.onblur = (): void => {
    if (VApi) {
      VApi.f(kFgCmd.dispatchEventCmd, Object.setPrototypeOf<CmdOptions[kFgCmd.dispatchEventCmd]>(
          { type: "keydown", key: "Esc", esc: true }, null), 1, 0)
      VApi.h(kTip.raw, 0, tip_head + (tick ? ` (${tick})` : ""))
    }
    tick = 0
  }
  testKeyInput.addEventListener("compositionend", (): void => { text_("") })
  testKeyInput.onpaste = prevent_ as (event: Event, _?: void) => void
  testKeyInput.onclick = (): void => { testKeyInput.focus() }
  const checkboxTestKeyInInput = $<HTMLInputElement>("#testKeyInInput")
  checkboxTestKeyInInput.onchange = (): void => {
    checkboxTestKeyInInput.checked ? testKeyInput.contentEditable = "true"
        : testKeyInput.removeAttribute("contenteditable")
    testKeyInput.focus()
  }
  box.removeEventListener("focus", KeyTester, true)
  box.addEventListener("blur", (event): void => {
    const active = hasOutline ? event.relatedTarget as HTMLElement : null
    if (active ? !box.contains(active) : hasOutline) {
      hasOutline = false
      testKeyInput.classList.remove("outline")
    }
  }, true)
  Option_.onFgCacheUpdated_ = () => { if (lastKey && lastKeyLayout !== VApi!.z!.l) { testKeyInput.onkeydown(lastKey) } }
}, true)
