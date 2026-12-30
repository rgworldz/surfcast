import {
  findCSS_, innerCSS_, omniPayload_, set_findCSS_, set_innerCSS_, CurCVer_, CurFFVer_, IsEdg_, omniConfVer_,
  OnChrome, OnEdge, OnFirefox, isHighContrast_ff_, set_isHighContrast_ff_, bgIniting_, CONST_, set_helpDialogData_,
  settingsCache_, updateHooks_, storageCache_, installation_,contentConfVer_, contentPayload_, lastVisitTabTime_,
  runOnTee_
} from "./store"
import { fetchFile_, nextConfUpdate, spacesRe_ } from "./utils"
import { getFindCSS_cr_, set_getFindCSS_cr_ } from "./browser"
import { ready_, broadcastOmniConf_, postUpdate_, setInLocal_, updatePayload_, broadcast_ } from "./settings"
import { asyncIterFrames_, getFrames_ } from "./ports"

export declare const enum MergeAction {
  virtual = -1, readFromCache = 0, rebuildWhenInit = 1, rebuildAndBroadcast = 2,
}

interface ParsedSections {
  ui?: string; find?: string; "find:host"?: string; "find:selection"?: string; omni?: string
}

/** Bump the `cN` suffix in StyleCacheId_ whenever front/surfcast.css changes:
 * cached innerCSS is otherwise keyed by extension version only, so same-version
 * rebuilds (and MV3, where installation_ is null) keep serving the old UI. */
let StyleCacheId_: string
let findCSS_file_old_cr: FindCSS | null
let hasReliableWatchers: boolean = OnFirefox && Build.MinFFVer >= FirefoxBrowserVer.MinMediaQueryListenersWorkInBg
let _mediaTimer = !Build.MV3 && hasReliableWatchers ? -1 : 0
/** False only on MV3 until the tee first answers: the stub watcher reports
 * matches:false (light), which must not be mistaken for a resolved OS answer. */
let mediaResolved_mv3 = !Build.MV3
/** OS dark reported by a real document (extension page or content frame via
 * window.matchMedia, both authoritative); wins over the tee/watcher value. */
let pageMediaDark_: boolean | null = null

export const reloadCSS_ = (action: MergeAction, knownCssStr?: string): SettingsNS.MergedCustomCSS | void => {
  if (action === MergeAction.virtual) {
    return mergeCSS(knownCssStr!, MergeAction.virtual)
  }
  if (action === MergeAction.rebuildAndBroadcast) { set_helpDialogData_(null) }
  {
    let findCSSStr: string | undefined
    if (action === MergeAction.readFromCache && (findCSSStr = storageCache_.get("findCSS"))) {
      OnChrome && (findCSS_file_old_cr = null)
      set_findCSS_(parseFindCSS_(findCSSStr))
      set_innerCSS_(knownCssStr!.slice(StyleCacheId_.length))
      omniPayload_.c = storageCache_.get("omniCSS") || ""
      return
    }
  }
  void fetchFile_("surfcast.css").then((css: string): void => {
    const browserInfo = StyleCacheId_.slice(StyleCacheId_.indexOf(",") + 1),
    hasAll = OnChrome && Build.MinCVer >= BrowserVer.MinUsableCSS$All || browserInfo.includes("a")
    if (!(Build.NDEBUG || css.startsWith(":host{"))) {
      console.log('Assert error: `css.startsWith(":host{")` in updateHooks_.baseCSS')
    }
    if (!Build.NDEBUG) {
      css = css.replace(<RegExpG> /\r\n?/g, "\n")
    }
    if (OnFirefox && Build.MinFFVer < FirefoxBrowserVer.MinUnprefixedUserSelect
        ? CurFFVer_ < FirefoxBrowserVer.MinUnprefixedUserSelect
        : OnChrome && Build.MinCVer < BrowserVer.MinUnprefixedUserSelect
          && CurCVer_ < BrowserVer.MinUnprefixedUserSelect) {
      // on Firefox, the `-webkit` prefix is in the control of `layout.css.prefixes.webkit`
      css = css.replace(<RegExpG> /user-select\b/g, OnFirefox ? "-moz-$&" : "-webkit-$&")
    }
    if (OnEdge || OnChrome && Build.MinCVer < BrowserVer.MinCSS$Color$$RRGGBBAA
        && CurCVer_ < BrowserVer.MinCSS$Color$$RRGGBBAA) {
      css = css.replace(<RegExpG & RegExpSearchable<0>> /#[\da-f]{4}([\da-f]{4})?\b/gi, (s: string): string => {
        s = s.length === 5 ? "#" + s[1] + s[1] + s[2] + s[2] + s[3] + s[3] + s[4] + s[4] : s
        const color = parseInt(s.slice(1), 16),
        r = color >>> 24, g = (color >> 16) & 0xff, b = (color >> 8) & 0xff, alpha = (color & 0xff) / 255 + ""
        return `rgba(${r},${g},${b},${alpha.slice(0, 4)})`
      })
    }
    if (OnChrome && Build.MinCVer <= BrowserVer.CSS$Contain$BreaksHelpDialogSize
        && CurCVer_ === BrowserVer.CSS$Contain$BreaksHelpDialogSize) {
      css = css.replace(<RegExpG> /layout /g, "")
    }
    const cssFile = parseSections_(css)
    let isHighContrast_ff = false, hcChanged_ff = false
    if (OnFirefox && !Build.MV3) {
      if (!matchMedia("(forced-colors)").matches) {
        isHighContrast_ff = storageCache_.get(GlobalConsts.kIsHighContrast) === "1"
      }
      hcChanged_ff = isHighContrast_ff_ !== isHighContrast_ff
      set_isHighContrast_ff_(isHighContrast_ff)
    }
    css = cssFile.ui!
    if (hasAll) {
      // Note: must not move "all:" into ":host" even when "s" and >= MinSelector$deep$InDynamicCssMeansNothing
      // in case that ":host" is set [style="all:unset"]
      const ind2 = css.indexOf("all:"), ind1 = css.lastIndexOf("{", ind2),
      ind3 = !OnChrome || Build.MinCVer >= BrowserVer.MinEnsuredSafeInnerCSS
          || CurCVer_ >= BrowserVer.MinEnsuredSafeInnerCSS ? css.indexOf(";", ind2) : css.length
      css = css.slice(0, ind1 + 1) + css.slice(ind2, ind3 + 1)
          + css.slice(css.indexOf("\n", ind3) + 1 || css.length)
    } else {
      css = css.replace(<RegExpOne> /all:\s?\w+;?/, "")
    }
    if ((!OnChrome || Build.MinCVer >= BrowserVer.MinEnsuredDisplayContents
          || CurCVer_ > BrowserVer.MinEnsuredDisplayContents - 1)
        && !OnEdge) {
      const ind2 = css.indexOf("display:"), ind1 = css.lastIndexOf("{", ind2)
      css = css.slice(0, ind1 + 1) + css.slice(ind2)
    } else {
      css = css.replace("contents", "block")
    }
    if (OnChrome && Build.MinCVer < BrowserVer.MinSpecCompliantShadowBlurRadius
        && CurCVer_ < BrowserVer.MinSpecCompliantShadowBlurRadius) {
      css = css.replace("3px 5px", "3px 7px")
    }
    if (!OnChrome || (Build.MinCVer < BrowserVer.MinAbsolutePositionNotCauseScrollbar
            && CurCVer_ < BrowserVer.MinAbsolutePositionNotCauseScrollbar)) {
      css = css.replace(".LH{", ".LH{box-sizing:border-box;")
    }
    if (OnEdge || OnChrome && Build.MinCVer < BrowserVer.MinMaybePopoverWith$popovershow
        && CurCVer_ < BrowserVer.MinMaybePopoverWith$popovershow) {
      css = css.replace(<RegExpG> /\.PO\{[^}]+\}/, "")
    }
    if (OnFirefox) {
      const ind1 = css.indexOf(".LH{") + 4, ind2 = css.indexOf("}", ind1)
      let items = css.slice(ind1, ind2).replace("0.5px", "1px")
      css = css.slice(0, ind1) + items + css.slice(ind2)
    }
    if (OnFirefox && isHighContrast_ff) {
      css = css.replace(<RegExpOne> /\n\.D[^@]+/, "").replace("@media(forced-colors:active){", "").slice(0, -1)
    } else if (OnChrome && Build.MinCVer < BrowserVer.MinForcedColorsMode
        && IsEdg_ && CurCVer_ < BrowserVer.MinForcedColorsMode) {
      css = css.replace("forced-colors", "-ms-high-contrast")
    }
    if (!((!OnChrome || Build.MinCVer >= BrowserVer.MinShadowDOMV0)
          && (!OnFirefox || Build.MinFFVer >= FirefoxBrowserVer.MinEnsuredShadowDOMV1)
          && !OnEdge)
        && !browserInfo.includes("s")) {
      /** Note: {@link ../front/surfcast.css}: this requires `:host{` is at the beginning */
      const hostEnd = css.indexOf("}") + 1, secondEnd = css.indexOf("}", hostEnd) + 1,
      prefix = "#SurfcastUI"
      let body = css.slice(secondEnd)
      if (hasAll) {
        body = body.replace(<RegExpG> /\b[IL]H\s?\{/g, "$&all:inherit;")
      }
      body += `${prefix}::before,${prefix}::after,.R::before,.R:not(.HUD)::after{display:none!important}`
      css = prefix + css.slice(5, hostEnd) +
          /** Note: {@link ../front/surfcast.css}: this requires no ID/attr selectors in "ui" styles */
          body.replace(<RegExpG> /\.[A-Z][^,{]*/g, prefix + " $&")
    }
    css = css.replace(<RegExpG> /\n/g, "")
    if (OnChrome && Build.MinCVer < BrowserVer.MinBorderWidth$Ensure1$Or$Floor
        && CurCVer_ < BrowserVer.MinBorderWidth$Ensure1$Or$Floor) {
      const defaultWidth = Build.MinCVer < BrowserVer.MinEnsuredBorderWidthWithoutDeviceInfo
          && CurCVer_ < BrowserVer.MinEnsuredBorderWidthWithoutDeviceInfo ? 1 : 0.5
      css = css.replace(<RegExpG> /0\.01|\/\*!DPI\*\/ ?[\d.]+/g, "/*!DPI*/" + defaultWidth)
    }
    if (OnFirefox) { /** {@link ../tests/dom/firefox-position_fixed-in-dialog.html} */
      css += ".DLG>.Omnibar{position:absolute}"
    }
    if (OnEdge || OnChrome && Build.MinCVer < BrowserVer.MinCssMinMax && CurCVer_ < BrowserVer.MinCssMinMax
        || OnFirefox && Build.MinFFVer < FirefoxBrowserVer.MinCssMinMax && CurFFVer_ < FirefoxBrowserVer.MinCssMinMax) {
      css = css.replace(<RegExpOne & RegExpSearchable<0>>/width:min\([^)]+\)/
          , s => `width:calc${s.slice(9).split(",", 1)[0]});max-width:${s.split(",", 2)[1].slice(0, -1)}`)
        .replace(<RegExpG & RegExpSearchable<0>>/\bm(?:in|ax)\([^)]+\)/g, s => `calc${s.slice(3).split(",", 1)[0]})`)
    }
    setInLocal_("innerCSS", StyleCacheId_ + css)
    let findCSS = cssFile.find! + themeVarsBlock_()
    setInLocal_("findCSS", findCSS.length + "\n" + findCSS)
    if (OnFirefox && hcChanged_ff && bgIniting_ === BackendHandlersNS.kInitStat.FINISHED) {
      postUpdate_("vomnibarOptions")
    }
    mergeCSS("", action) // no userDefinedCss anymore: built-in glass theme only
  })
}

const parseSections_ = (css: string): ParsedSections => {
  const arr = css ? css.split(<RegExpG & RegExpSearchable<1>> /^\/\*\s?#!?([A-Za-z:]+)\s?\*\//m) : [""]
  const sections: ParsedSections = { ui: arr[0].trim() }
  for (let i = 1; i < arr.length; i += 2) {
    const key = arr[i].toLowerCase() as keyof ParsedSections
    sections[key] = (sections[key] || "") + arr[i + 1].trim()
  }
  return sections
}

const parseFindCSS_ = (find2: string): FindCSS => {
  find2 = find2.slice(find2.indexOf("\n") + 1)
  let idx = find2.indexOf("\n") + 1, endFH = find2.indexOf("\n", idx)
  return { c: find2.slice(0, idx - 1).replace("  ", "\n"), s: find2.slice(idx, endFH).replace("  ", "\n"),
    i: find2.slice(endFH + 1) }
}

/* Theme palettes for in-page surfaces (link hints, HUD, which-key, find):
   values in this order: match, matchSoft, activeA, activeB, activeInk,
   activeMatch, hintBg1, hintBg2, hintBg1d, hintBg2d, hintInk, hintBorder,
   ihBg, ihBorder, ihsBg, ihsBorder, panelBg, panelInk, panelBorder,
   hudBg, hudBgD, wkTitle, wkKey, wkLabel, wkFoot. Mirrors examples/themes/. */
const themeVarSets_: { [token: string]: string[] } = {
  "theme-mocha": ["#f9e2af", "rgba(249,226,175,.55)", "rgba(203,166,247,.96)", "rgba(166,123,235,.96)", "#1e1e2e", "#6c4ab0", "rgba(90,78,116,.90)", "rgba(78,67,100,.92)", "rgba(76,64,97,.92)", "rgba(72,60,91,.94)", "#cdd6f4", "rgba(203,166,247,.65)", "rgba(203,166,247,.16)", "rgba(203,166,247,.75)", "rgba(203,166,247,.38)", "#cba6f7", "rgba(24,24,37,.88)", "#cdd6f4", "rgba(205,214,244,.18)", "rgba(24,24,37,.85)", "rgba(17,17,27,.88)", "#cba6f7", "#f9e2af", "#cdd6f4", "rgba(205,214,244,.55)"],
  "theme-latte": ["#b06f0a", "rgba(223,142,29,.50)", "rgba(136,57,239,.96)", "rgba(114,38,214,.96)", "#eff1f5", "#ffd479", "rgba(239,241,245,.92)", "rgba(230,233,239,.94)", "rgba(239,241,245,.96)", "rgba(230,233,239,.96)", "#111827", "rgba(76,79,105,.28)", "rgba(136,57,239,.12)", "rgba(136,57,239,.60)", "rgba(136,57,239,.30)", "#8839ef", "rgba(255,255,255,.84)", "#111827", "rgba(0,0,0,.08)", "rgba(255,255,255,.84)", "rgba(255,255,255,.86)", "#8839ef", "#8839ef", "#374151", "rgba(55,65,81,.85)"],
  "theme-onedark": ["#e5c07b", "rgba(229,192,123,.55)", "rgba(97,175,239,.96)", "rgba(67,152,224,.96)", "#21252b", "#1c4e7a", "rgba(40,44,52,.88)", "rgba(33,37,43,.90)", "rgba(40,44,52,.92)", "rgba(28,31,38,.92)", "#d7dee9", "rgba(171,178,191,.35)", "rgba(97,175,239,.16)", "rgba(97,175,239,.75)", "rgba(97,175,239,.36)", "#61afef", "rgba(33,37,43,.90)", "#d7dee9", "rgba(171,178,191,.18)", "rgba(33,37,43,.87)", "rgba(28,31,38,.90)", "#61afef", "#e5c07b", "#d7dee9", "rgba(171,178,191,.55)"],
  "theme-tokyonight": ["#e0af68", "rgba(224,175,104,.55)", "rgba(122,162,247,.96)", "rgba(96,140,235,.96)", "#16161e", "#33477a", "rgba(26,27,38,.88)", "rgba(22,22,30,.90)", "rgba(26,27,38,.92)", "rgba(20,20,27,.92)", "#c0caf5", "rgba(192,202,245,.32)", "rgba(122,162,247,.16)", "rgba(122,162,247,.75)", "rgba(122,162,247,.36)", "#7aa2f7", "rgba(22,22,30,.90)", "#c0caf5", "rgba(192,202,245,.18)", "rgba(22,22,30,.87)", "rgba(20,20,27,.90)", "#7aa2f7", "#e0af68", "#c0caf5", "rgba(192,202,245,.55)"],
  "theme-osaka-jade": ["#f7e8b2", "rgba(247,232,178,.55)", "rgba(80,148,117,.96)", "rgba(66,128,99,.96)", "#0c1512", "#dcebb2", "rgba(17,28,24,.88)", "rgba(12,21,18,.90)", "rgba(17,28,24,.92)", "rgba(9,15,13,.92)", "#c1c497", "rgba(193,196,151,.35)", "rgba(80,148,117,.16)", "rgba(80,148,117,.75)", "rgba(80,148,117,.38)", "#509475", "rgba(12,21,18,.88)", "#c1c497", "rgba(193,196,151,.18)", "rgba(12,21,18,.87)", "rgba(9,15,13,.90)", "#63b07a", "#8cd3cb", "#c1c497", "rgba(193,196,151,.55)"],
  "theme-nord": ["#ebcb8b", "rgba(235,203,139,.55)", "rgba(129,161,193,.96)", "rgba(105,138,170,.96)", "#2e3440", "#4c566a", "rgba(46,52,64,.88)", "rgba(38,44,54,.90)", "rgba(46,52,64,.92)", "rgba(30,36,46,.92)", "#d8dee9", "rgba(216,222,233,.35)", "rgba(129,161,193,.16)", "rgba(129,161,193,.75)", "rgba(129,161,193,.36)", "#81a1c1", "rgba(38,44,54,.90)", "#d8dee9", "rgba(216,222,233,.18)", "rgba(38,44,54,.87)", "rgba(30,36,46,.90)", "#81a1c1", "#ebcb8b", "#d8dee9", "rgba(216,222,233,.55)"],
  "theme-gruvbox": ["#d8a657", "rgba(216,166,87,.55)", "rgba(125,174,163,.96)", "rgba(102,150,139,.96)", "#282828", "#7a5c1e", "rgba(40,40,40,.88)", "rgba(31,31,31,.90)", "rgba(40,40,40,.92)", "rgba(26,26,26,.92)", "#d4be98", "rgba(212,190,152,.35)", "rgba(125,174,163,.16)", "rgba(125,174,163,.75)", "rgba(125,174,163,.36)", "#7daea3", "rgba(31,31,31,.90)", "#d4be98", "rgba(212,190,152,.18)", "rgba(31,31,31,.87)", "rgba(26,26,26,.90)", "#7daea3", "#d8a657", "#d4be98", "rgba(212,190,152,.55)"],
  "theme-gruvbox-light": ["#b57614", "rgba(181,118,20,.50)", "rgba(69,133,136,.96)", "rgba(7,102,120,.96)", "#fbf1c7", "#fabd2f", "rgba(251,241,199,.92)", "rgba(242,229,188,.94)", "rgba(251,241,199,.96)", "rgba(242,229,188,.96)", "#111827", "rgba(60,56,54,.28)", "rgba(69,133,136,.12)", "rgba(69,133,136,.60)", "rgba(69,133,136,.30)", "#458588", "rgba(255,255,255,.84)", "#111827", "rgba(0,0,0,.08)", "rgba(255,255,255,.84)", "rgba(255,255,255,.86)", "#076678", "#b57614", "#374151", "rgba(55,65,81,.85)"],
  "theme-rose-pine": ["#b4637a", "rgba(180,99,122,.50)", "rgba(86,148,159,.96)", "rgba(68,125,135,.96)", "#faf4ed", "#ffd9a8", "rgba(250,244,237,.92)", "rgba(242,233,225,.94)", "rgba(250,244,237,.96)", "rgba(242,233,225,.96)", "#111827", "rgba(87,82,121,.28)", "rgba(86,148,159,.12)", "rgba(86,148,159,.60)", "rgba(86,148,159,.30)", "#56949f", "rgba(255,255,255,.84)", "#111827", "rgba(0,0,0,.08)", "rgba(255,255,255,.84)", "rgba(255,255,255,.86)", "#40707a", "#40707a", "#374151", "rgba(55,65,81,.85)"],
  "theme-kanagawa": ["#e6c384", "rgba(230,195,132,.55)", "rgba(126,156,216,.96)", "rgba(102,132,200,.96)", "#1f1f28", "#3d4a6b", "rgba(31,31,40,.88)", "rgba(24,24,32,.90)", "rgba(31,31,40,.92)", "rgba(20,20,27,.92)", "#dcd7ba", "rgba(220,215,186,.35)", "rgba(126,156,216,.16)", "rgba(126,156,216,.75)", "rgba(126,156,216,.36)", "#7e9cd8", "rgba(24,24,32,.90)", "#dcd7ba", "rgba(220,215,186,.18)", "rgba(24,24,32,.87)", "rgba(20,20,27,.90)", "#7e9cd8", "#e6c384", "#dcd7ba", "rgba(220,215,186,.55)"],
  "theme-everforest": ["#dbbc7f", "rgba(219,188,127,.55)", "rgba(127,187,179,.96)", "rgba(103,165,157,.96)", "#2d353b", "#5c4a1f", "rgba(45,53,59,.88)", "rgba(37,44,49,.92)", "rgba(45,53,59,.92)", "rgba(32,38,43,.92)", "#d3c6aa", "rgba(211,198,170,.35)", "rgba(127,187,179,.16)", "rgba(127,187,179,.75)", "rgba(127,187,179,.36)", "#7fbbb3", "rgba(37,44,49,.90)", "#d3c6aa", "rgba(211,198,170,.18)", "rgba(37,44,49,.87)", "rgba(32,38,43,.90)", "#7fbbb3", "#dbbc7f", "#d3c6aa", "rgba(211,198,170,.55)"],
  "theme-solarized": ["#cb4b16", "rgba(203,75,22,.55)", "rgba(181,137,0,.96)", "rgba(160,120,0,.96)", "#002b36", "#fdf6e3", "rgba(0,43,54,.88)", "rgba(7,54,66,.90)", "rgba(0,43,54,.92)", "rgba(0,33,42,.92)", "#b9cbcb", "rgba(147,161,161,.35)", "rgba(181,137,0,.16)", "rgba(181,137,0,.75)", "rgba(181,137,0,.38)", "#b58900", "rgba(0,33,42,.90)", "#b9cbcb", "rgba(147,161,161,.18)", "rgba(0,33,42,.87)", "rgba(0,26,34,.90)", "#b58900", "#cb4b16", "#b9cbcb", "rgba(147,161,161,.55)"],
  "theme-solarized-light": ["#cb4b16", "rgba(203,75,22,.50)", "rgba(181,137,0,.96)", "rgba(160,120,0,.96)", "#002b36", "#fdf6e3", "rgba(253,246,227,.92)", "rgba(238,232,213,.94)", "rgba(253,246,227,.96)", "rgba(238,232,213,.96)", "#111827", "rgba(88,110,117,.28)", "rgba(181,137,0,.12)", "rgba(181,137,0,.60)", "rgba(181,137,0,.30)", "#b58900", "rgba(255,255,255,.84)", "#111827", "rgba(0,0,0,.08)", "rgba(255,255,255,.84)", "rgba(255,255,255,.86)", "#a07800", "#cb4b16", "#374151", "rgba(55,65,81,.85)"],
  "theme-ayu": ["#e7c547", "rgba(231,197,71,.55)", "rgba(255,180,84,.96)", "rgba(255,143,64,.96)", "#0b0e14", "#6e4a12", "rgba(11,14,20,.88)", "rgba(15,20,28,.90)", "rgba(11,14,20,.92)", "rgba(9,11,17,.92)", "#bfbdb6", "rgba(191,189,182,.35)", "rgba(255,180,84,.16)", "rgba(255,180,84,.75)", "rgba(255,180,84,.36)", "#ffb454", "rgba(15,20,28,.90)", "#bfbdb6", "rgba(191,189,182,.18)", "rgba(15,20,28,.87)", "rgba(9,11,17,.90)", "#ffb454", "#e7c547", "#bfbdb6", "rgba(191,189,182,.55)"],
  "theme-dracula": ["#f1fa8c", "rgba(241,250,140,.55)", "rgba(255,121,198,.96)", "rgba(255,85,150,.96)", "#282a36", "#f1fa8c", "rgba(40,42,54,.88)", "rgba(33,34,44,.90)", "rgba(40,42,54,.92)", "rgba(28,29,38,.92)", "#f8f8f2", "rgba(248,248,242,.32)", "rgba(255,121,198,.16)", "rgba(255,121,198,.75)", "rgba(255,121,198,.36)", "#ff79c6", "rgba(33,34,44,.90)", "#f8f8f2", "rgba(248,248,242,.18)", "rgba(33,34,44,.87)", "rgba(28,29,38,.90)", "#ff79c6", "#ffb86c", "#f8f8f2", "rgba(248,248,242,.55)"],
  "theme-mahsuri": ["#efb39c", "rgba(239,179,156,.55)", "rgba(208,32,40,.96)", "rgba(156,18,25,.96)", "#fff2ef", "#ffc7b0", "rgba(28,7,7,.88)", "rgba(9,2,2,.90)", "rgba(19,5,5,.92)", "rgba(4,1,1,.92)", "#ecdcd9", "rgba(236,220,217,.32)", "rgba(208,32,40,.16)", "rgba(208,32,40,.75)", "rgba(208,32,40,.38)", "#d02028", "rgba(9,2,2,.88)", "#ecdcd9", "rgba(236,220,217,.18)", "rgba(9,2,2,.87)", "rgba(4,1,1,.90)", "#ff5c5c", "#efb39c", "#ecdcd9", "rgba(236,220,217,.55)"],
  "theme-retro-82": ["#fbb986", "rgba(251,185,134,.55)", "rgba(250,169,104,.96)", "rgba(233,123,60,.96)", "#00172e", "#ffe6c9", "rgba(0,23,46,.88)", "rgba(0,17,35,.90)", "rgba(0,23,46,.92)", "rgba(0,13,28,.92)", "#f6dcac", "rgba(246,220,172,.32)", "rgba(250,169,104,.16)", "rgba(250,169,104,.75)", "rgba(250,169,104,.38)", "#faa968", "rgba(0,17,35,.88)", "#f6dcac", "rgba(246,220,172,.18)", "rgba(0,17,35,.87)", "rgba(0,13,28,.90)", "#faa968", "#fbb986", "#f6dcac", "rgba(246,220,172,.55)"],
  "theme-retro-82-light": ["#c05f06", "rgba(192,95,6,.50)", "rgba(250,169,104,.96)", "rgba(233,123,60,.96)", "#f5f0e6", "#ffe6c9", "rgba(245,240,230,.92)", "rgba(238,232,220,.94)", "rgba(245,240,230,.96)", "rgba(238,232,220,.96)", "#111827", "rgba(43,43,58,.28)", "rgba(250,169,104,.12)", "rgba(250,169,104,.60)", "rgba(250,169,104,.30)", "#d2691e", "rgba(255,255,255,.84)", "#111827", "rgba(0,0,0,.08)", "rgba(255,255,255,.84)", "rgba(255,255,255,.86)", "#c05f06", "#c05f06", "#374151", "rgba(55,65,81,.85)"],
}
const themeVarNames_ = ["--sc-match", "--sc-match-soft", "--sc-active-a", "--sc-active-b", "--sc-active-ink", "--sc-active-match", "--sc-hint-bg1", "--sc-hint-bg2", "--sc-hint-bg1d", "--sc-hint-bg2d", "--sc-hint-ink", "--sc-hint-border", "--sc-ih-bg", "--sc-ih-border", "--sc-ihs-bg", "--sc-ihs-border", "--sc-panel-bg", "--sc-panel-ink", "--sc-panel-border", "--sc-hud-bg", "--sc-hud-bg-d", "--sc-wk-title", "--sc-wk-key", "--sc-wk-label", "--sc-wk-foot"]
/** The built-in Default palette has no theme token, so it mirrors the base
 * fallbacks in `front/surfcast.css` and follows the effective light/dark mode. */
const defaultDarkVals_: string[] = ["#ffb020", "rgba(255,176,32,.55)", "rgba(255,217,100,.96)", "rgba(255,157,0,.96)", "#241600", "#7a3c00", "rgba(46,46,58,.86)", "rgba(24,24,31,.88)", "rgba(56,56,68,.90)", "rgba(28,28,36,.92)", "#fff", "rgba(255,255,255,.38)", "rgba(94,92,230,.16)", "rgba(165,160,255,.75)", "rgba(94,92,230,.38)", "#a5a0ff", "rgba(28,28,34,.68)", "#f5f5f7", "rgba(255,255,255,.26)", "rgba(28,28,34,.80)", "rgba(22,22,28,.86)", "#ffb020", "#ffd964", "#e8e8ee", "rgba(235,235,245,.55)"]
const defaultLightVals_: string[] = ["#b06f0a", "rgba(223,142,29,.50)", "rgba(255,217,100,.96)", "rgba(255,157,0,.96)", "#241600", "#7a3c00", "rgba(255,255,255,.92)", "rgba(255,255,255,.94)", "rgba(255,255,255,.94)", "rgba(255,255,255,.96)", "#111827", "rgba(0,0,0,.08)", "rgba(94,92,230,.12)", "rgba(94,92,230,.60)", "rgba(94,92,230,.30)", "#5e5ce6", "rgba(255,255,255,.84)", "#111827", "rgba(0,0,0,.08)", "rgba(255,255,255,.84)", "rgba(255,255,255,.86)", "#a86e00", "#b06f0a", "#374151", "rgba(55,65,81,.85)"]
const parseColor_ = (s: string): [number, number, number] => {
  const hex = (<RegExpI> /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i).exec(s || "")
  if (hex) { return [+("0x" + hex[1]), +("0x" + hex[2]), +("0x" + hex[3])] }
  const rgb = (<RegExpOne> /rgba?\((\d+),(\d+),(\d+)/).exec(s || "")
  return rgb ? [+rgb[1], +rgb[2], +rgb[3]] : [128, 128, 128]
}
const rgbToHsl_ = (r0: number, g0: number, b0: number): [number, number] => {
  const r = r0 / 255, g = g0 / 255, b = b0 / 255, max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min
  let h = 0
  if (d) {
    h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
    h = (h * 60 + 360) % 360
  }
  return [h, max === min ? 0 : (max - min) / (1 - Math.abs(2 * ((max + min) / 2) - 1))]
}
const hslToRgb_ = (h: number, s: number, l: number): [number, number, number] => {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)]
}
const rgbaOf_ = (rgb: [number, number, number], a: number): string => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`
/** Theme token written in Launcher settings, or "" for the built-in Default. */
const rawThemeToken_ = (): string =>
  ((settingsCache_.vomnibarOptions && settingsCache_.vomnibarOptions.styles || "") + "")
      .split(/\s+/).find(t => !!themeVarSets_[t]) || ""
/** OS appearance as known right now: the media watcher when resolved, else the
 * autoDarkMode setting (2 = follow OS, not yet resolved -> dark, the historical
 * default palette; 1 = fixed dark; 0 = fixed light). Resolution itself is
 * platform-independent via prefers-color-scheme (offscreen tee on MV3):
 * macOS, Linux, and Windows report the system appearance the same way. */
const mediaDark_ = (): boolean => {
  if (pageMediaDark_ !== null) { return pageMediaDark_ }
  const matched = MediaWatcher_.get_(MediaNS.kName.PrefersColorScheme)
  return matched == null || Build.MV3 && !mediaResolved_mv3
      ? settingsCache_.autoDarkMode !== 0 : matched
}
/** Light/dark family pairs, token -> the other member of its family. A
 * selected pair member follows the OS within the family (either tile picks
 * the family; mediaDark_() picks the variant), while unpaired explicit
 * tokens lock their palette and "" (Default) follows the OS. */
const themePairs_: { [token: string]: string } = {
  "theme-gruvbox": "theme-gruvbox-light", "theme-gruvbox-light": "theme-gruvbox",
  "theme-solarized": "theme-solarized-light", "theme-solarized-light": "theme-solarized",
  "theme-mocha": "theme-latte", "theme-latte": "theme-mocha",
  "theme-retro-82": "theme-retro-82-light", "theme-retro-82-light": "theme-retro-82"
}
const pairedThemeToken_ = (token: string, dark: boolean): string => {
  const mate = themePairs_[token]
  return mate && isLightVals_(themeVarSets_[token]) !== dark ? token : mate || token
}
/** Concrete theme token in effect. */
const selectedThemeToken_ = (): string => {
  const token = rawThemeToken_()
  return token ? pairedThemeToken_(token, mediaDark_()) : ""
}
const isLightVals_ = (vals: string[]): boolean => {
  const bg = parseColor_(vals[19])
  return (bg[0] * 299 + bg[1] * 587 + bg[2] * 114) / 255000 > .6
}
/** null when no theme token is selected (then the browser/autoDarkMode decides). */
const themeLight_ = (): boolean | null => {
  const token = selectedThemeToken_()
  return token ? isLightVals_(themeVarSets_[token]) : null
}
/** The one light/dark answer used by every in-page surface (D class, HUD,
 * which-key, find and the generic palette defaults). An unpaired selected
 * theme wins over auto dark mode, matching Options → Launcher ("overridden
 * by a theme token"); paired-family themes and the Default palette follow
 * the OS (selectedThemeToken_ already resolved the pair member). */
const effectiveDark_ = (): boolean => {
  const light = themeLight_()
  return light !== null ? !light : mediaDark_()
}
/** The single HUD mode tint, derived from the active theme's main accent
 * (`ihsBorder`): insert and every visual sub-mode share it — intentionally not
 * differentiated. Dark themes mix the accent into the HUD background; light themes
 * keep it a pale tint (a saturated fill would read as a dark-mode chip on paper).
 * Ink/border lightness flips for light themes. */
const modeVarsFor_ = (vals: string[]): string => {
  const hud = parseColor_(vals[19])
  const light = isLightVals_(vals)
  const [hue, s0] = rgbToHsl_(...parseColor_(vals[15]))
  const sat = Math.min(Math.max(s0, .5), .85)
  const c = hslToRgb_(hue, sat, light ? .55 : .3), t = light ? .14 : .35
  const bg: [number, number, number] = [0, 1, 2].map(i => Math.round(c[i] * t + hud[i] * (1 - t))) as never
  return `--sc-mode-bg:${rgbaOf_(bg, light ? .92 : .9)};--sc-mode-border:${rgbaOf_(hslToRgb_(hue, sat, light ? .5 : .68), light ? .55 : .85)};--sc-mode-ink:${rgbaOf_(hslToRgb_(hue, Math.min(sat, light ? .6 : .7), light ? .3 : .86), 1)}`
}
/** Identity of the palette last baked into innerCSS by themeVarsBlock_:
 * the resolved theme token, or the Default palette's dark/light marker.
 * setMediaState_ compares against it to decide on a rebuild — the dark-mode
 * payload string alone misses the first light resolution ("" -> ""), which
 * left the initial dark-fallback palette stuck in already-open tabs. */
let builtVarsKey_ = ""
const themeVarsBlock_ = (): string => {
  const token = selectedThemeToken_()
  const dark = !token && effectiveDark_()
  const vals = token ? themeVarSets_[token] : dark ? defaultDarkVals_ : defaultLightVals_
  builtVarsKey_ = token || (dark ? "\0dark" : "\0light")
  return "\n:host{" + themeVarNames_.map((name, i) => name + ":" + vals[i]).join(";")
      + ";" + modeVarsFor_(vals) + "}"
}

export const mergeCSS = (css2Str: string, action: MergeAction
    ): SettingsNS.MergedCustomCSS | void => {
  let css = storageCache_.get("innerCSS")!, idx = css.indexOf("\n")
  css = idx > 0 ? css.slice(0, idx) : css
  const css2 = parseSections_(css2Str)
  let newInnerCSS = (css2.ui ? css + "\n" + css2.ui : css) + themeVarsBlock_()
  let findh = css2["find:host"], findSel = css2["find:selection"]
  let find2 = css2.find, omni2 = css2.omni
  const F = "findCSS", O = "omniCSS"
  css = storageCache_.get(F)!
  idx = css.indexOf("\n")
  css = css.slice(0, idx + 1 + +css.slice(0, idx))
  let endFSel = css.indexOf("\n", idx + 1), offsetFSel = css.slice(0, endFSel).indexOf("  ")
  findSel = findSel ? "  " + findSel.replace(<RegExpG> /\n/g, " ") : ""
  if (offsetFSel > 0 ? css.slice(offsetFSel, endFSel) !== findSel : findSel) {
    offsetFSel = offsetFSel > 0 ? offsetFSel : endFSel
    css = css.slice(idx + 1, offsetFSel) + findSel + css.slice(endFSel)
    endFSel = offsetFSel - (idx + 1) + findSel.length
    idx = -1
  }
  let endFH = css.indexOf("\n", endFSel + 1), offsetFH = css.slice(0, endFH).indexOf("  ", endFSel)
  findh = findh ? "  " + findh.replace(<RegExpG> /\n/g, " ") : ""
  if (offsetFH > 0 ? css.slice(offsetFH, endFH) !== findh : findh) {
    css = css.slice(idx + 1, offsetFH > 0 ? offsetFH : endFH) + findh + css.slice(endFH)
    idx = -1
  }
  if (idx < 0) { css = css.length + "\n" + css }
  find2 = find2 ? css + "\n" + find2 : css
  css = (storageCache_.get(O) || "").split("\n", 1)[0]
  omni2 = omni2 ? css + "\n" + omni2 : css
  if (action === MergeAction.virtual) {
    return { ui: newInnerCSS.slice(StyleCacheId_.length), find: parseFindCSS_(find2), omni: omni2 }
  }

  setInLocal_("innerCSS", newInnerCSS)
  setInLocal_(F, find2)
  setInLocal_(O, omni2 || null)
  reloadCSS_(MergeAction.readFromCache, newInnerCSS)
  if (action !== MergeAction.readFromCache && action !== MergeAction.rebuildWhenInit) {
    nextConfUpdate(0)
    asyncIterFrames_(Frames.Flags.CssUpdated, (frames: Frames.Frames): void => {
        for (const port of frames.ports_) {
          const flags = port.s.flags_
          if (flags & Frames.Flags.hasCSS) {
            port.postMessage({
              N: kBgReq.showHUD, H: innerCSS_,
              f: flags & Frames.Flags.hasFindCSS ? OnChrome ? getFindCSS_cr_!(port.s) : findCSS_ : void 0
            })
            port.postMessage({ N: kBgReq.settingsUpdate, d: {}, v: contentConfVer_ })
          }
        }
    })
    broadcastOmniConf_({ c: omniPayload_.c })
  }
}

interface BaseMediaQueryList {
  media: string
  matches: boolean
  onchange?: ((event: Event) => void) | null
}

const matchMedia_: (media: string) => BaseMediaQueryList = !Build.MV3 ? matchMedia : (media): BaseMediaQueryList => {
  return { media, matches: false }
}

export const MediaWatcher_ = {
  watchers_: [
    Build.MV3 || (OnChrome && Build.MinCVer >= BrowserVer.MinMediaQuery$PrefersReducedMotion)
      || (OnFirefox && Build.MinFFVer >= FirefoxBrowserVer.MinMediaQuery$PrefersReducedMotion)
    ? MediaNS.Watcher.NotWatching : MediaNS.Watcher.WaitToTest,
    Build.MV3 || (OnChrome && Build.MinCVer >= BrowserVer.MinMediaQuery$PrefersColorScheme)
      && (OnFirefox && Build.MinFFVer >= FirefoxBrowserVer.MinMediaQuery$PrefersColorScheme)
    ? MediaNS.Watcher.NotWatching : MediaNS.Watcher.WaitToTest
  ] as Array<MediaNS.Watcher & number | BaseMediaQueryList>,
  get_ (key: MediaNS.kName): boolean | null {
    let watcher = MediaWatcher_.watchers_[key];
    return typeof watcher === "object" ? watcher.matches : null;
  },
  /** Record an authoritative OS answer reported by a real document. */
  setResolved_ (key: MediaNS.kName, matched: boolean): void {
    const watcher = MediaWatcher_.watchers_[key]
    if (typeof watcher === "object") { watcher.matches = matched }
    if (key) {
      pageMediaDark_ = matched
      mediaResolved_mv3 = true
    }
    MediaWatcher_.update_(key)
  },
  listen_ (key: MediaNS.kName, listenType: 0 | 1 | 2): void {
    const doListen = listenType === 2
    let watchers = MediaWatcher_.watchers_, cur = watchers[key],
    name = !key ? "prefers-reduced-motion" as const : "prefers-color-scheme" as const;
    if (!Build.MV3 && cur === MediaNS.Watcher.WaitToTest && doListen) {
      watchers[key] = cur = matchMedia_(`(${name})`).matches ? MediaNS.Watcher.NotWatching
          : MediaNS.Watcher.InvalidMedia;
    }
    if (doListen && cur === MediaNS.Watcher.NotWatching) {
      const query = matchMedia_(`(${name}: ${!key ? "reduce" : "dark"})`);
      Build.MV3 || (query.onchange = MediaWatcher_._onChange)
      watchers[key] = query;
      if (!_mediaTimer) {
        if (Build.MV3) {
          MediaWatcher_.resume_()
        } else {
          _mediaTimer = setInterval(MediaWatcher_.RefreshAll_, GlobalConsts.MediaWatchInterval)
        }
      }
    } else if (!doListen && typeof cur === "object") {
      Build.MV3 || (cur.onchange = null)
      watchers[key] = MediaNS.Watcher.NotWatching;
      if (_mediaTimer > 0 && watchers.every(i => typeof i !== "object")) {
        clearInterval(_mediaTimer)
        _mediaTimer = 0
      }
    }
  },
  update_ (this: void, key: MediaNS.kName, embed?: 1 | 0, rawMatched?: boolean | null): void {
    let watcher = MediaWatcher_.watchers_[key]
    if (!Build.MV3 && !hasReliableWatchers && OnFirefox && embed == null && typeof watcher === "object") {
      watcher.onchange = null
      watcher = matchMedia_(watcher.media)
      watcher.onchange = MediaWatcher_._onChange
      MediaWatcher_.watchers_[key] = watcher
    }
    const finalMatched: boolean = typeof watcher === "object" ? watcher.matches : rawMatched != null ? rawMatched
        : (key ? settingsCache_.autoDarkMode : settingsCache_.autoReduceMotion) === 1
    setMediaState_(key, finalMatched, embed ? 0 : 1)
  },
  RefreshAll_ (this: void): void {
    if (_mediaTimer > 0) {
      if (performance.now() - lastVisitTabTime_ > 1000 * 60 * 4.5) {
        clearInterval(_mediaTimer)
        _mediaTimer = 0
      }
    }
    if (Build.MV3) {
      if (OnChrome && Build.MinCVer < BrowserVer.MinOffscreenAPIs && CurCVer_ < BrowserVer.MinOffscreenAPIs) {
        return
      }
      const args = MediaWatcher_.watchers_.map(i => typeof i === "object" ? i.media : "")
      if (args.join("")) {
        void runOnTee_(kTeeTask.updateMedia, args, null).then(MediaWatcher_._onAsyncResults_mv3)
      }
      return
    }
    for (let arr = MediaWatcher_.watchers_, i = arr.length; 0 <= --i; ) {
      let watcher = arr[i];
      if (typeof watcher === "object") {
        MediaWatcher_.update_(i);
      }
    }
  },
  resume_ (): void {
    if (_mediaTimer) { return }
    _mediaTimer = -2
    setTimeout((): void => {
      MediaWatcher_.RefreshAll_()
      _mediaTimer = setInterval(MediaWatcher_.RefreshAll_, GlobalConsts.MediaWatchInterval)
    }, 0)
  },
  _onAsyncResults_mv3: Build.MV3 ? (rawRet: unknown): void => {
    if (!Array.isArray(rawRet)) { return } // tee failed: keep the unresolved fallback, retry next tick
    mediaResolved_mv3 = true
    const ret = rawRet as boolean[]
    for (let i = 0; i < MediaWatcher_.watchers_.length; i++) {
      const watcher = MediaWatcher_.watchers_[i]
      if (typeof watcher === "object" && watcher.matches !== ret[i]) {
        watcher.matches = ret[i]
        MediaWatcher_.update_(i)
      }
    }
  } : 0 as never,
  _onChange: Build.MV3 ? 0 as never : function (this: BaseMediaQueryList): void {
    if (!hasReliableWatchers) {
      _mediaTimer > 0 && clearInterval(_mediaTimer)
      _mediaTimer = -1
      hasReliableWatchers = true
    }
    let index = MediaWatcher_.watchers_.indexOf(this);
    if (index >= 0) {
      MediaWatcher_.update_(index);
    }
    if (!Build.NDEBUG) {
      console.log("Media watcher:", this.media, "has changed to",
          matchMedia(this.media).matches, "/", index < 0 ? index : MediaWatcher_.get_(index));
    }
  }
}

export const setMediaState_ = (key: MediaNS.kName, matched: boolean
    , broadcast: 0 | 1 | 2 | 9, omni_port?: Port): void => {
  const payloadKey = key ? "d" : "m"
  const rawToken = key ? rawThemeToken_() : ""
  const mateToken = rawToken ? themePairs_[rawToken] : undefined
  const resolvedToken = mateToken ? pairedThemeToken_(rawToken, matched) : ""
  const themeLight = key ? resolvedToken ? isLightVals_(themeVarSets_[resolvedToken]) : themeLight_() : null
  if (themeLight !== null) { matched = !themeLight }
  const oldPayloadVal = contentPayload_[payloadKey]
  const newPayloadVal = updatePayload_(payloadKey, matched)
  let styles: string = omniPayload_.t
  {
    const toggled = key ? " dark " : " less-motion "
    const extSt = styles && ` ${styles} `, exists = extSt.includes(toggled)
    styles = matched ? exists ? styles : styles + toggled : extSt.replace(toggled, " ")
    styles = styles.trim().replace(spacesRe_, " ")
  }
  if (resolvedToken && mateToken) {
    // Paired family: the Launcher style token follows the resolved variant,
    // whichever member a previous flip (or the stored setting) put there.
    styles = styles.split(spacesRe_)
        .map(t => t === rawToken || t === mateToken ? resolvedToken : t)
        .filter(Boolean).join(" ")
  }
  /* The Default palette and paired-family variants follow the effective
     mode, so they need a CSS rebuild when it flips; an unpaired theme
     token's palette is fixed and does not. Sync the authoritative mode
     first (paired/Default only: for unpaired themes `matched` was
     overwritten with the theme's own lightness), then rebuild when the
     payload changed OR the palette that would now be baked differs from
     the one last built (builtVarsKey_). */
  if (key && broadcast !== 9 && (themeLight === null || mateToken)) {
    if (broadcast !== 2) { pageMediaDark_ = matched }
    const tokenNow = selectedThemeToken_()
    const varsKeyNow = tokenNow || (effectiveDark_() ? "\0dark" : "\0light")
    if (oldPayloadVal !== newPayloadVal || varsKeyNow !== builtVarsKey_) {
      reloadCSS_(MergeAction.rebuildAndBroadcast)
    }
  }
  if (broadcast === 9) {
    for (const content_port of getFrames_(omni_port!)?.ports_ || []) {
      content_port.postMessage({ N: kBgReq.settingsUpdate, d: { [payloadKey]: newPayloadVal }, v: contentConfVer_ })
    }
    omni_port!.postMessage({ N: kBgReq.omni_updateOptions, d: { t: styles }, v: omniConfVer_ })
    return
  }
  if (contentPayload_[payloadKey] !== newPayloadVal || broadcast === 2) {
    (contentPayload_ as Generalized<Pick<typeof contentPayload_, typeof payloadKey>>)[payloadKey] = newPayloadVal
    broadcast && broadcast_({ N: kBgReq.settingsUpdate, d: [payloadKey] })
  }
  if (styles !== omniPayload_.t || broadcast === 2) {
    omniPayload_.t = styles
    broadcast && broadcastOmniConf_({ t: styles })
  }
}

updateHooks_.autoDarkMode = updateHooks_.autoReduceMotion = (value: 0 | 1 | 2 | boolean
      , keyName: "autoReduceMotion" | "autoDarkMode"): void => {
    const key = keyName.length > 12 ? MediaNS.kName.PrefersReduceMotion : MediaNS.kName.PrefersColorScheme;
    value = typeof value === "boolean" ? value ? 2 : 0 : value
    MediaWatcher_.listen_(key, value);
    MediaWatcher_.update_(key, 0, value === 2 ? null : value > 0)
}

OnChrome && set_getFindCSS_cr_(((sender: Frames.Sender): FindCSS => {
  const css = findCSS_
  return Build.MinCVer < BrowserVer.MinFileNameIsSelectableOnFilesPage
      && CurCVer_ < BrowserVer.MinFileNameIsSelectableOnFilesPage
      && sender.url_.startsWith("file://") ? findCSS_file_old_cr || (findCSS_file_old_cr = {
    c: css.c + "\n" + ".icon.file { -webkit-user-select: auto !important; user-select: auto !important; }",
    s: css.s, i: css.i
  }) : css
}) satisfies typeof getFindCSS_cr_)

void ready_.then((): void => {
  StyleCacheId_ = CONST_.VerCode_ + ","
      + (OnChrome ? CurCVer_ : OnFirefox ? CurFFVer_ : 0)
      + (Build.MV3 || !OnEdge && (!OnChrome || Build.MinCVer >= BrowserVer.MinShadowDOMV0)
            && (!OnFirefox || Build.MinFFVer >= FirefoxBrowserVer.MinEnsuredShadowDOMV1)
          ? ""
          : (OnChrome && Build.MinCVer < BrowserVer.MinEnsuredUnprefixedShadowDOMV0
              ? globalThis.ShadowRoot || (globalThis as MaybeWithWindow).document!.body!.webkitCreateShadowRoot
              : globalThis.ShadowRoot)
          ? "s" : "")
      + (Build.MV3 || OnChrome && Build.MinCVer >= BrowserVer.MinUsableCSS$All ? ""
        : (!OnChrome || CurCVer_ > BrowserVer.MinUsableCSS$All - 1)
          && (!OnEdge || "all" in ((globalThis as MaybeWithWindow).document!.body as HTMLElement).style)
        ? "a" : "")
      + ";c43" // c43: liquid-glass prototype — .WK.lg filter:url(#surfcastLG) displacement on Chrome only. c42: .WKK (cached surfcast.css only) mono stack leads with JetBrainsMono Nerd Font + Symbols Nerd Font; vomnibar.html/help_dialog.html stacks updated too but fetched fresh. c41: vomnibar/which-key/help/find glass 80% -> 78% (user try). c40: which-key (.WK) + help dialog (#HDlg base/.D) + find pill (.r/.r.D) glass raised 52%/72% -> 80% for legibility on light pages. c39: dead body.dark .item .title/.bottom rule dropped (themes toggle sheet disabled, never set a dark class; the 88% ink rule above covers it). c38: #leadIcon centers its SVG on the text axis (align-items:center, 20px glyph) — the base .btn_svg rule has no align, so the 18px glyph sat at the top of the 40px box, above the placeholder. c37: leading magnifier is now an inline SVG (#leadIcon, --vc-muted) instead of fixed-stroke background data-URIs; the body.dark override was dead (onStyleUpdate_ adds has-dark, never dark). c36: placeholder now var(--vc-muted) (ink 82%) so it tracks the active theme instead of a fixed black value that stayed dark on dark frosted surfaces; body.dark placeholder rule dropped (magnifier #a6a8b3 kept). c35: placeholder/icon brightness: light placeholder rgba(0,0,0,.50) + opacity:1, dark placeholder rgba(255,255,255,.58) + opacity:1, dark magnifier #a6a8b3 (~.65 white). c34: Vomnibar top edge single hairline: body border:1px solid var(--vc-border) only (no border-top, no inset 0 1px 0 .7 stack, no dead --vc-edge); --vc-border carries per-theme rim incl. base rgba(20,20,40,.08). c33: light-mode glass brightening + contrast: Vomnibar 80% --vc-bg over rgba(255,255,255,.92), blur(20px) saturate(180%), 1px rgba(0,0,0,.08) + top .7 rim, 120ms translateY(-4px) scale(.985) vc-in, #bar padding 12px 18px (InputBar 64), placeholder/icon #6B7280 / rgba(75,85,99,.72) without opacity stacking; light palettes panel/hud 255 .84/.86, panel-ink #111827, wk-label #374151, wk-foot rgba(55,65,81,.85), hint-bg .92-.96; Find #s/#c and help cheatsheet opacity stacking removed. c32: Find pill fit-content + right/bottom 16px; showCount measures prefix and rounds UP (was clipping ")"); #i hugs text (flex:0 1 auto, min-width 80px) killing the dead gap; c31: Insert/Caret/Visual HUD back to bottom-right (left:18px reverted); c30: Find pill anchored right:16px with border-box + calc(100vw - 32px) cap, input floor 120px, gap 12px; c29: Find HUD + Caret/Visual HUD Liquid Glass (220–360px fit, counter separation, mode dots, 18px offset); c28: Vomnibar --vc-bg aligned to Help Dialog (#HDlg/.WK): 52% dark / 68% light of --vc-bg-solid (was 80% / 76%, which painted the launcher nearly opaque over the page blur); c27: Vomnibar --vc-bg now derives from each block's --vc-bg-solid via color-mix (52% dark, 68% light) instead of the neutral rgba(16,16,20,.58) hardcode in all 19 blocks — matches Help Dialog's color-mix(--sc-panel-bg) tint (iframe has no :host, so theme tint lives in --vc-bg-solid); c26: Leader popup (.WK) + Help Dialog (#HDlg) unified on Vomnibar Liquid Glass: blur(28px) saturate(180%), sheen, color-mix(--sc-panel-bg 52%) translucent base (68% light), 18px, 1px rgba(255,255,255,.14) rim, inset catchlight .24, no outer shadow; keycaps fg 8% + inset .18 + --sc-wk-key text, filter recessed well + accent focus glow; c25: revert c23 clip-path/drop-shadow (broke backdrop-filter, modal transparent); frosted glass restored (blur(28px) saturate(180%), dark translucent --vc-bg, no clip-path/filter on html/body), rounding on .Omnibar iframe only (border:none, background:transparent, border-radius:18px, overflow:hidden, no box-shadow); c24: WK hintbox + help-dialog keys unified to Vomnibar glass (ink-10% flat chip fill, 1px rim, single inset catchlight; accent-coloured chips/white .75 HelpKey fill dropped); c23: Vomnibar outer shadow moved to html filter:drop-shadow + clip-path inset(0 round 20px) on html/body/.Omnibar (outer box-shadow bled square past the 20px corners); c22: WK/help dialog razor-thin 1px rgba(255,255,255,.14) rim, single inset top catchlight, blur(32px) saturate(1.8) contrast(1.05); Vomnibar --vc-shadow duplicate inner ring removed. c21: outer shadows removed from HUD/find pills (shadow silhouette at the viewport bottom read as a ghost duplicate pill); c20: HUD/find pill shadows shrunk (0 3px 9px / 0 2px 6px) to fit the gap above the viewport bottom edge (longer shadows were cut by the screen edge into a grey band); c19: find-hosting HUD container casts no shadow (its box is offset from the .r pill inside, shadow silhouette showed as duplicate pill); c18: HUD pill shadow moved from :after to .HUD itself + find container overflow visible (grey rectangular clip box around round pills); c17: HUD/find pill shadow softened (0 6px 18px .20) and inset 3px mode bar removed (thick left crescent); c16: HUD/TEE pill floats 12px above the bottom edge (was flush at -1px, clipped); c15: HUD ink + WK key chip follow the palette (light mode was white-on-white); c14: Default palette follows light/dark + softer light mode tint; c13: which-key smaller type/spacing; c12 WK two-column layout
  MediaWatcher_.RefreshAll_() // kick OS media resolution early (tee on MV3)
  set_innerCSS_(storageCache_.get("innerCSS") || "")
  if (innerCSS_ && !innerCSS_.startsWith(StyleCacheId_)) {
    storageCache_.set("vomnibarPage_f", "")
    reloadCSS_(MergeAction.rebuildWhenInit)
  } else {
    reloadCSS_(MergeAction.readFromCache, innerCSS_)
    installation_ && installation_.then(details => details && reloadCSS_(MergeAction.rebuildWhenInit))
  }
  /* Chain, don't overwrite: tools.ts registered updateOMNIConf_ on this key. */
  const prevVomnibarHook_ = updateHooks_.vomnibarOptions as
      ((options: SettingsNS.BackendSettings["vomnibarOptions"] | null) => void) | undefined
  updateHooks_.vomnibarOptions = (options: SettingsNS.BackendSettings["vomnibarOptions"] | null): void => {
    prevVomnibarHook_ && prevVomnibarHook_(options)
    /* contentPayload_.d is the dark-mode class shared by every in-page surface;
       a theme change may flip it (a light theme forces light), so resync it and
       let setMediaState_ rebuild the Default palette / broadcast as needed. */
    MediaWatcher_.update_(MediaNS.kName.PrefersColorScheme, 0)
    reloadCSS_(MergeAction.rebuildAndBroadcast)
  }
  if (!Build.MV3 && OnFirefox && Build.MinFFVer < FirefoxBrowserVer.MinMediaQueryListenersWorkInBg) {
    hasReliableWatchers = CurFFVer_ > FirefoxBrowserVer.MinMediaQueryListenersWorkInBg - 1
    _mediaTimer = hasReliableWatchers ? -1 : 0
  }
})
