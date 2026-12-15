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
import { savedStatus_, markSaved_, onKeyMappingsError_, isValidLeaderKeyOption_ } from "./options_defs"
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
    for (let key in Option_.all_) { void Option_.all_[key as keyof AllowedOptions].fetch_() }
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
  /* Own brand wins over the generic labels (even though these browsers are
     Chromium-based): known forks first, then any non-Chrome/Chromium brand,
     then Google Chrome, then whatever remains. */
  const brand = uaFork ? null
    : brands.find(i => (<RegExpOne> /\b(Edge|Opera|Helium|Brave|Vivaldi|Arc|YaBrowser|Whale|DuckDuckGo)\b/i).test(i.brand))
      || brands.find(i => i.brand !== "Google Chrome" && i.brand !== "Chromium" && !i.brand.startsWith("Not"))
      || brands.find(i => i.brand === "Google Chrome") || brands[0]
  const nameFallback = OnFirefox ? "Firefox" : IsEdg_ ? "MS Edge" : ""
  // Forks that spoof the "Google Chrome" brand are indistinguishable from real Chrome;
  // display the reported brand as-is (known forks are caught by uaFork/brand names above).
  name = uaFork || (brand ? brand.brand : data ? nameFallback || "Chromium"
      : OnChrome && ((<RegExpOne> /\bChromium\b/).exec(navigator.userAgent!) || [""])[0] || nameFallback || "Chrome")
    if (brand) { version = parseInt(brand.version) }
  }
el0.textContent = (OnEdge ? "MS Edge (EdgeHTML)"
    : name + " " + version + (OnChrome && name === "Chromium" ? oTrans_("based") : "")
  ) + oTrans_("comma") + oTrans_("NS")
  + (oTrans_(platform as "win" | "mac") || platform[0].toUpperCase() + platform.slice(1))
  for (const el of $$(".about-browser")) { el.textContent = el0.textContent }
}, $("#browserName"));

nextTick_((btn): void => {
  const done = btn.nextElementSibling as HTMLElement | null
  const addr = btn.textContent!.trim()
  let timer: ReturnType<typeof setTimeout> | null = null
  btn.addEventListener("click", (): void => {
    const clipboard = navigator.clipboard
    if (!clipboard || !clipboard.writeText) { return }
    void clipboard.writeText(addr).then((): void => {
      if (done) { done.textContent = "Copied" }
      timer != null && clearTimeout(timer)
      timer = setTimeout((): void => { if (done) { done.textContent = "" } }, 1400)
    }, (): void => {
      if (done) { done.textContent = "Copy failed" }
    })
  })
}, $<HTMLButtonElement>("#solanaAddress"));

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
  /* rows without a help cell: span the control cell so card backgrounds align
   * (skip rows whose first cell already spans, e.g. the key-mappings editor) */
  for (const row of $$("#wrapper tr[data-pane]")) {
    const cells = row.children
    cells.length === 2 && !cells[0].getAttribute("colspan") && !cells[1].getAttribute("colspan")
        && cells[1].setAttribute("colspan", "2")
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
  /* Paired families follow the OS appearance (mirrors themePairs_ in
     background/ui_css.ts): highlight the variant in effect right now. */
  const pairLightOf: Dict<string> = {
    "theme-mocha": "theme-latte", "theme-gruvbox": "theme-gruvbox-light", "theme-solarized": "theme-solarized-light",
  }
  const pairDarkOf: Dict<string> = {
    "theme-latte": "theme-mocha", "theme-gruvbox-light": "theme-gruvbox", "theme-solarized-light": "theme-solarized",
  }
  const sync = (): void => {
    const obj = readObj()
    const rawTheme = obj ? tokensOf(obj).find(t => t.startsWith("theme-")) || "" : ""
    const darkTok = pairLightOf[rawTheme] ? rawTheme : pairDarkOf[rawTheme] || ""
    const theme = darkTok
        ? (matchMedia("(prefers-color-scheme: dark)").matches ? darkTok : pairLightOf[darkTok]) : rawTheme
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
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", sync)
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
  type KmRow = { kind: "map", keys: string, cmd: string, args: string }
    | { kind: "unmap", keys: string } | { kind: "raw", text: string }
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
        /* Plain `unmap <seq>` gets a structured row (a remap/move upstream is
           `unmap <old>` + `map <new> <cmd>`); conditional/commented unmaps stay
           raw so nothing is lost in serialize. */
        if (parts[0] === "unmap" && parts.length === 2) {
          return { kind: "unmap", keys: parts[1] }
        }
      }
      return { kind: "raw", text: line }
    })
  }
  const serialize = (): string => {
    // Incomplete draft rows (just added, nothing typed yet) stay GUI-only: writing
    // them would produce `map  ` lines the key checker rejects as empty sequences.
    const lines = model.filter(r => r.kind === "raw"
        || (r.kind === "unmap" ? r.keys.trim() : r.keys.trim() && r.cmd.trim()))
        .map(r => r.kind === "map"
            ? `map ${r.keys} ${r.cmd}` + (r.args ? " " + r.args : "")
            : r.kind === "unmap" ? `unmap ${r.keys}` : r.text)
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
  /* Website name shown before the key on keyword=/url= rows, e.g.
   * `Arcus  a  Vomnibar.activateTabSelection  keyword="https://app.arcus.xyz/…"`.
   * The args field itself always keeps the full raw URL — this label is derived
   * from it (known hosts first, else the capitalised main-domain label) purely
   * so leader site rows scan at a glance. Non-site rows get an empty label. */
  const knownSites_: Dict<string> = {
    "gemini.google.com": "Gemini", "mail.google.com": "Gmail", "legend.coinglass.com": "CoinGlass"
    , "jup.ag": "Jupiter", "x.com": "X", "twitter.com": "X", "youtube.com": "YouTube"
    , "github.com": "GitHub", "reddit.com": "Reddit", "google.com": "Google", "gmail.com": "Gmail"
    , jup: "Jupiter", x: "X", youtube: "YouTube", github: "GitHub", reddit: "Reddit"
    , coinglass: "CoinGlass", google: "Google", gmail: "Gmail", twitter: "X"
  }
  const siteInfoOf_ = (args: string): { host: string, name: string } => {
    const none = { host: "", name: "" }
    const m = (<RegExpOne> /(?:keyword|url)="([^"]+)"/).exec(args)
        || (<RegExpOne> /(?:keyword|url)=(\S+)/).exec(args)
    const v = m ? m[1].trim() : ""
    if (!v || (<RegExpOne> /\s/).test(v)) { return none }
    const schemeEnd = v.indexOf("://")
    let host = schemeEnd >= 0 ? v.slice(schemeEnd + 3) : v
    let end = host.length
    for (const sep of ["/", "?", "#"]) {
      const i = host.indexOf(sep)
      i >= 0 && i < end && (end = i)
    }
    host = host.slice(0, end)
    const at = host.lastIndexOf("@")
    at >= 0 && (host = host.slice(at + 1))
    host = host.startsWith("[") ? "" : host.split(":")[0]
    host.slice(0, 4).toLowerCase() === "www." && (host = host.slice(4))
    if (!host || !(<RegExpOne> /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i).test(host)) { return none }
    host = host.toLowerCase()
    const parts = host.split(".")
    let sld = parts.length >= 2 ? parts[parts.length - 2] : parts[0] || ""
    const known = knownSites_[host] || knownSites_[sld]
    if (known) { return { host, name: known } }
    /* co.uk-style hosts: use the label before the public suffix */
    if (parts.length >= 3 && (<RegExpOne> /^(co|com|org|net|gov|ac)$/).test(sld)) { sld = parts[parts.length - 3] }
    return { host, name: sld ? sld[0].toUpperCase() + sld.slice(1) : "" }
  }
  /* Favicon results survive re-renders (the populate-refresh loop re-creates rows):
   * hosts that loaded show at once, hosts that failed are never retried. */
  const faviconOk_ = new Set!<string>(), faviconBad_ = new Set!<string>()
  const renderRow = (idx: number, prefix: string): HTMLDivElement => {
    const row = document.createElement("div")
    row.className = "km-row" + (prefix ? " km-row-child" : "")
    row.setAttribute("data-idx", String(idx))
    const r = model[idx]
    if (r.kind === "raw") {
      row.appendChild(mkInput("km-raw", "raw", r.text, "raw line — comment, unmap, run, shortcut…"))
    } else if (r.kind === "unmap") {
      const site = document.createElement("span")
      site.className = "km-site"
      row.appendChild(site)
      row.appendChild(mkInput("km-keys", "keys", r.keys, "key to unmap"))
      row.appendChild(mkChip("unmap", "km-chip"))
    } else {
      const site = document.createElement("span")
      site.className = "km-site"
      const info = siteInfoOf_(r.args)
      site.title = info.name ? r.args : ""
      if (info.name && info.host && !faviconBad_.has(info.host)) {
        const img = document.createElement("img")
        img.className = "km-favicon"
        img.alt = ""
        img.setAttribute("aria-hidden", "true")
        img.src = "https://www.google.com/s2/favicons?domain=" + info.host + "&sz=64"
        if (faviconOk_.has(info.host)) {
          img.style.display = ""
        } else {
          img.style.display = "none"
          img.addEventListener("load", (): void => {
            faviconOk_.add(info.host); img.style.display = ""
          })
        }
        img.addEventListener("error", (): void => {
          faviconBad_.add(info.host); img.remove()
        })
        site.appendChild(img)
      }
      info.name && site.appendChild(document.createTextNode(info.name))
      row.appendChild(site)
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
    /* Sections: rows starting with the leader token render in their own
       "Leader mappings" card; every other row (incl. freshly added drafts)
       renders in a separate "Other mappings" card, never inside the leader
       group. The partition is display-only — model order (and thus the saved
       textarea) is unchanged. */
    const leaderToken_ = lastLeaderToken_ || "<space>"
    const leaderIdx_: number[] = [], otherIdx_: number[] = []
    model.forEach((r, idx): void => {
      if ((r.kind === "map" || r.kind === "unmap") && r.keys.startsWith(leaderToken_)) { leaderIdx_.push(idx) } else { otherIdx_.push(idx) }
    })
    const renderRun_ = (indices: number[], container: HTMLElement): void => {
      let i = 0
      while (i < indices.length) {
        const idx = indices[i], r = model[idx]
        const prefix = r.kind === "map" ? groupPrefix(r.keys) : ""
        if (prefix) {
          let j = i + 1
          while (j < indices.length && model[indices[j]].kind === "map"
              && groupPrefix((model[indices[j]] as { keys: string }).keys) === prefix) { j++ }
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
            for (let k = i; k < j; k++) { body.appendChild(renderRow(indices[k], prefix)) }
            grp.appendChild(body)
            container.appendChild(grp)
            i = j
            continue
          }
        }
        container.appendChild(renderRow(idx, ""))
        i++
      }
    }
    const renderSection_ = (title: string, indices: number[], addButtons: [string, string][] | null
        , always = false): void => {
      if (!indices.length && !always) { return }
      const sec = document.createElement("div")
      sec.className = "km-section"
      const head = document.createElement("div")
      head.className = "km-section-head"; head.textContent = title
      const card = document.createElement("div")
      card.className = "km-rows"
      renderRun_(indices, card)
      if (!model.length) {
        const note = document.createElement("div")
        note.className = "km-empty-note"
        note.textContent = "No custom mappings yet — built-in defaults (including the leader profile) stay active."
        card.appendChild(note)
      }
      sec.appendChild(head); sec.appendChild(card)
      if (addButtons) {
        for (const [label_, action_] of addButtons) {
          const addBtn_ = document.createElement("button")
          addBtn_.type = "button"; addBtn_.className = "km-add"; addBtn_.textContent = label_
          addBtn_.setAttribute("data-action", action_)
          card.appendChild(addBtn_)
        }
      }
      rowsEl.appendChild(sec)
    }
    renderSection_("Leader mappings", leaderIdx_, [["+ Add leader mapping", "add-leader"]])
    /* Other always renders (even empty) so its add/unmap buttons have a box to live in. */
    renderSection_("Other mappings", otherIdx_, [["+ Add mapping", "add-other"], ["+ Unmap a key", "add-unmap"]], true)
  }
  const refresh = (): void => {
    model = parse(ta.value)
    /* Repair junk-prefixed leader rows on every refresh too, so the pass lands whenever
     * the model populates (leader/textarea populates race each other on cold start). */
    if (lastLeaderToken_) { repairJunkLeaderPrefix_(lastLeaderToken_) }
    render()
  }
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
    } else if (r.kind === "unmap") {
      r.keys = target.value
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
    /* Per-section add buttons (inside their cards): the leader draft starts with
       the leader token already in place, so it renders (and stays) in the Leader
       card; the Other card's buttons create blank map/unmap drafts there. Upstream
       remap = `unmap <old>` + `map <new> <cmd>`; structured unmap rows make the
       move expressible in the GUI (previously raw-lines only, no way to create one). */
    if (action === "add-leader" || action === "add-other" || action === "add-unmap") {
      guiEdited = true
      model.push(action === "add-leader"
        ? { kind: "map", keys: lastLeaderToken_ || "<space>", cmd: "", args: "" }
        : action === "add-unmap" ? { kind: "unmap", keys: "" } : { kind: "map", keys: "", cmd: "", args: "" })
      writeBack(); render(); focusRow(model.length - 1)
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
  ta.hidden = true // structured GUI only; textarea stays the hidden source of truth
  ta.addEventListener("input", (): void => {
    if (!suppressed && !guiEdited) { refresh() }
  })

  /* When the leader token changes (recorder pill / × flow), custom mappings
   * below that start with the previous leader pick up the new one automatically,
   * e.g. `map <space>va …` re-prefixes when the leader becomes <c-j>. The ×-clear
   * intermediate (empty) and cancelled recordings leave the last token untouched,
   * so no rewrite happens for them. Built-in defaults are re-prefixed separately
   * by the background on the leader setting itself. */
  const leaderEl_ = $("#leaderKey") as HTMLInputElement | null
  let lastLeaderToken_ = leaderEl_ ? leaderEl_.value.trim() : ""
  /* Repair rows corrupted by an earlier bad rewrite (junk 1-2 letter prefix glued before
   * an angled former-leader token, e.g. `cs<space>va`): strip the junk + angled token,
   * keep the `v…` tail, and re-prefix with the current leader. */
  const repairJunkLeaderPrefix_ = (targetToken: string): void => {
    if (!targetToken || !isValidLeaderKeyOption_(targetToken)) { return }
    let repaired = false
    for (const r of model) {
      if (r.kind !== "map" || r.keys.startsWith(targetToken)) { continue }
      const units = unitsOf(r.keys)
      if (r.cmd === "Vomnibar.activateTabSelection" && units.length >= 2 && units[units.length - 2] === "v") {
        r.keys = targetToken + "v" + units[units.length - 1]
        repaired = true
        continue
      }
      const m = (<RegExpOne> /^[a-z]{1,2}(<[^>]+>)(v[\s\S]+)$/).exec(r.keys)
      if (m) { r.keys = targetToken + m[2]; repaired = true }
    }
    if (repaired) { guiEdited = true; writeBack(); render() }
  }
  const syncLastLeaderToken_ = (): void => {
    if (leaderEl_ && leaderEl_.value.trim()) { lastLeaderToken_ = leaderEl_.value.trim() }
  }
  syncLastLeaderToken_()
  /* settings + row model populate async at slightly different times; retry for the
   * full window, repairing on every tick once the leader value has landed. */
  let leaderTries_ = 0
  const leaderTimer_ = setInterval((): void => {
    syncLastLeaderToken_()
    if (lastLeaderToken_) { repairJunkLeaderPrefix_(lastLeaderToken_) }
    if (++leaderTries_ > 25) { clearInterval(leaderTimer_) }
  }, 200)
  leaderEl_ && leaderEl_.addEventListener("input", (): void => {
    const newToken = leaderEl_.value.trim()
    if (!newToken || newToken === lastLeaderToken_ || !isValidLeaderKeyOption_(newToken)) { return }
    const oldToken = lastLeaderToken_
    lastLeaderToken_ = newToken
    if (!oldToken || !isValidLeaderKeyOption_(oldToken)) { return }
    let changed = false
    for (const r of model) {
      if (r.kind === "map" || r.kind === "unmap") {
        if (r.keys.startsWith(oldToken)) { r.keys = newToken + r.keys.slice(oldToken.length); changed = true }
      } else {
        const m = (<RegExpOne> /^(\s*unmap\s+)(\S+)([\s\S]*)$/).exec(r.text)
        if (m && m[2].startsWith(oldToken)) {
          r.text = m[1] + newToken + m[2].slice(oldToken.length) + m[3]
          changed = true
        }
      }
    }
    if (changed) { guiEdited = true; writeBack(); render() }
    repairJunkLeaderPrefix_(newToken)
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
  /* settings load async; re-render until the textarea is populated. Repair junk-prefixed
   * leader rows right after each refresh, once the leader token itself has landed, so
   * the pass cannot be missed by the two populates landing at different times. */
  let tries = 0
  const timer = setInterval((): void => {
    if (guiEdited) { clearInterval(timer); return }
    refresh()
    syncLastLeaderToken_()
    if (lastLeaderToken_) { repairJunkLeaderPrefix_(lastLeaderToken_) }
    if ((ta.value.trim() && lastLeaderToken_) || ++tries > 50) { clearInterval(timer) }
  }, 200)
  /* Delayed re-check: if a late populate overwrote the repaired textarea before its
   * auto-save landed, re-parse + repair once more well after load has settled; either
   * way, force one save of the settled text so the background registry picks it up. */
  setTimeout((): void => {
    if (!lastLeaderToken_) { return }
    if ((<RegExpOne> /(?:^|\n)map [a-z]{1,2}<[^>]+>v\S+/).test(ta.value)) { refresh() }
    ta.dispatchEvent(new Event("input", { bubbles: true }))
  }, 6000)
})

/* Settings-sync GUI: provider select (Off / Sync folder).
   Folder picking happens here (needs a user gesture); the background owns the
   actual file reads/writes via the folderSync page request. */
nextTick_((): void => {
  const sel = $("#syncProviderSel") as HTMLSelectElement | null
  const box = $("#folderSyncBox") as HTMLElement | null
  if (!sel || !box) { return }
  const statusEl = $("#folderSyncStatus") as HTMLElement | null
  const choiceEl = $("#folderSyncChoice") as HTMLElement | null
  const choiceText = $("#folderSyncChoiceText") as HTMLElement | null
  const reconnectBtn = $("#folderReconnectBtn") as HTMLButtonElement | null
  const picker_: any = (window as any).showDirectoryPicker
  let curProvider_ = "off"
  const fmtTime_ = (ts: number): string => ts ? new Date(ts).toLocaleString() : ""
  const renderStatus_ = (st: any): void => {
    if (!statusEl || !choiceEl || !choiceText || !reconnectBtn) { return }
    reconnectBtn.hidden = st.state !== "permission"
    if (st.state === "needs-choice") {
      choiceEl.hidden = false
      choiceText.textContent = "The sync file already has settings"
        + (st.remoteEnvironment ? ` (${st.remoteEnvironment})` : "")
        + (st.remoteUpdatedAt ? ` from ${fmtTime_(st.remoteUpdatedAt)}` : "")
        + ". Use them, or overwrite the file with this machine's settings?"
      statusEl.textContent = "Waiting for your choice…"
    } else {
      choiceEl.hidden = true
      statusEl.textContent = st.state === "ok"
        ? `Synced ${fmtTime_(st.lastSyncAt)}${st.folderName ? ` · ${st.folderName}` : ""}`
        : st.state === "permission" ? "Folder permission needed — reconnect to resume syncing."
        : st.state === "error" ? `Sync failed: ${st.lastError || "unknown error"}`
        : st.folderName ? `Folder: ${st.folderName} — not synced yet`
        : "No folder chosen yet — pick a dedicated subfolder (in iCloud Drive, use New Folder in the picker; Chrome rejects the iCloud Drive root itself)."
    }
  }
  const req_ = async (q: any): Promise<any> => post_(kPgReq.folderSync, q)
  const idbFolder_ = async (mode: string, value?: any): Promise<any> => {
    const idb: any = (window as any).indexedDB
    if (!idb) { throw new Error("IndexedDB unavailable") }
    const db = await new Promise<any>((resolve, reject): void => {
      const r = idb.open("surfcast-sync", 1)
      r.onupgradeneeded = (): void => { r.result.createObjectStore("handles") }
      r.onsuccess = (): void => { resolve(r.result) }
      r.onerror = (): void => { reject(r.error) }
    })
    const tx = db.transaction("handles", mode === "get" ? "readonly" : "readwrite")
    const rq = mode === "get" ? tx.objectStore("handles").get("folder") : tx.objectStore("handles").put(value, "folder")
    const result = await new Promise<any>((resolve, reject): void => {
      rq.onsuccess = (): void => { resolve(rq.result) }
      rq.onerror = (): void => { reject(rq.error) }
    })
    db.close()
    return result
  }
  const applyProvider_ = (p: string): void => {
    void bgSettings_.set_("syncProvider", p === "folder" ? "folder" : "off")
    curProvider_ = p; sel.value = p; box.hidden = p !== "folder"
  }
  const refresh_ = async (): Promise<void> => {
    try { renderStatus_(await req_({ action: "status" })) } catch { /* background may still be starting */ }
  }
  const ensureFolder_ = async (): Promise<boolean> => {
    if (typeof picker_ !== "function") {
      statusEl && (statusEl.textContent = "Sync folders need Chrome/Chromium.")
      return false
    }
    try {
      let handle: any = await idbFolder_("get").catch((): any => null)
      if (handle) {
        const perm = await handle.requestPermission({ mode: "readwrite" }).catch((): string => "denied")
        if (perm === "granted") { return true }
      }
      handle = await picker_({ mode: "readwrite", startIn: "documents", id: "surfcast-sync-folder" })
      await idbFolder_("put", handle)
      return true
    } catch (e: any) {
      // Chrome's picker rejects folders containing system files (and silently
      // aborts on Cancel); say so in-page instead of just reverting the select.
      if (e?.name !== "AbortError" && statusEl) {
        statusEl.textContent = "Couldn't open that folder — choose a dedicated folder without system files, e.g. a new empty folder."
      }
      return false
    }
  }
  const connectFolder_ = (): void => {
    void ensureFolder_().then(async (ok): Promise<void> => {
      if (!ok) { sel.value = curProvider_; return }
      applyProvider_("folder")
      renderStatus_(await req_({ action: "syncNow" }))
    })
  }
  sel.addEventListener("change", (): void => {
    sel.value === "folder" ? connectFolder_() : applyProvider_(sel.value)
  })
  const bindClick = (id: string, fn: () => void): void => {
    const btn = $(id) as HTMLButtonElement | null
    btn && btn.addEventListener("click", fn)
  }
  const syncNow_ = (): void => { void req_({ action: "syncNow" }).then(renderStatus_) }
  bindClick("#folderPickBtn", connectFolder_)
  reconnectBtn && reconnectBtn.addEventListener("click", syncNow_)
  bindClick("#folderSyncNowBtn", syncNow_)
  bindClick("#folderDisconnectBtn", (): void => {
    void req_({ action: "disconnect" }).then((): void => { applyProvider_("off") })
  })
  bindClick("#folderUseRemoteBtn", (): void => {
    void req_({ action: "resolve", useRemote: true }).then(renderStatus_)
  })
  bindClick("#folderUseLocalBtn", (): void => {
    void req_({ action: "resolve", useRemote: false }).then(renderStatus_)
  })
  /* settings load async; sync the select once the cache lands, then fetch status */
  let tries = 0
  const timer = setInterval((): void => {
    const cache: any = getSettingsCache_()
    if (cache) {
      const p = cache.syncProvider === "folder" ? "folder" : "off"
      curProvider_ = p; sel.value = p; box.hidden = p !== "folder"
      clearInterval(timer)
      p === "folder" && void refresh_()
    } else if (++tries > 25) { clearInterval(timer) }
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
