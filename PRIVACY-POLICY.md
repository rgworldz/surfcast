How Surfcast Respects Your Privacy
==================================

Surfcast supports both export and folder-based synchronization of your settings (including key mappings and search
engines). None of your browsing behavior is included.

Sync is off by default. If you enable Sync folder in Advanced Options, Surfcast keeps a `surfcast-settings.json`
file current inside a folder you pick (e.g. an iCloud Drive, Google Drive for Desktop, or Dropbox folder); that
folder's own client performs the transfer. Surfcast never syncs settings through your browser account.

All information handled by Surfcast, including history, bookmarks, page titles and URLs, will only be used locally.

Your search history in `Link Hints` modes will be purged immediately after use,
and queries in `Vomnibar` and browser omnibox will be cleared in less than 20 seconds. Your keyword searches --
entered when using `FindMode` -- are stored but never included in synced settings. Please note that your `FindMode`
search keywords on Incognito windows are stored temporarily, and will remain in memory, until all of your Incognito
windows have been destroyed.


Permissions Required
====================

Surfcast requires these permissions:
* **`history`** (and optional **`bookmarks`**): to match queries and generate suggestions for Vomnibar.
* **`webNavigation`**: to match an incoming URL, confirming whether Surfcast should be enabled or disabled on the page.
* **clipboard read+write & browsing activity**: to add shortcuts for copying and pasting the page title/URL, link
  text/href, and the like.
* **`contentSettings`** (optional, granted on demand in Options): to toggle your browser's content settings. For
  example, turn on/off images, or JavaScript, on selected websites.
* **`notifications`** (optional, granted on demand in Options): to show a notification whenever Surfcast is upgraded.
* **`offscreen`**: (Chrome MV3) to run clipboard copy/paste tasks in an offscreen document, which the background
  service worker cannot do directly.
* **`sessions`**: to allow you to restore closed tabs.
* **`storage`**: used for local settings storage (`storage.local`) only; the `storage.sync` area is not used.
* **`tabGroups`**: to follow and keep current tab groups during `moveTab*` commands and so on
* **`cookies`**: (on Firefox only) to follow tab containers during moving tabs and opening URLs
* **`downloads`**: to let your browser directly download some links
* **`favicon`**: to show website icons on Vomnibar, served by Chrome itself from the local `/_favicon/` endpoint.
* **`scripting`**: to collect information about what items on webpages are clickable
* **`search`**: to search for query words on Vomnibar using your browser's default search engine

Note:
* The "**browsing activity**" listed above actually includes a number of separate permissions: `<all_urls>` and
  `webNavigation`. Surfcast does not request the `tabs` permission: the `<all_urls>` host permission already provides
  tab titles and URLs for normal web pages, and browser-internal pages (`chrome://...`) are intentionally left
  unreadable.
* Surfcast never deletes any browser history item, except on explicit user requests (such as <kbd>Shift+Delete</kbd>).


Other Information
===================

Surfcast formerly overrode the "newtab" browser URL, to provide a better user experience on the `chrome://newtab` page.
That behavior was reversed in version 1.77.0, released in Sep 2019: Surfcast no longer overrides this setting. If you'd
like the previous behavior, use a separate new-tab adapter extension.

Surfcast registers a search key (`v`) for browser's [omnibox](https://developer.chrome.com/extensions/omnibox) (the
address bar). This makes the box work just like Vomnibar in omni mode.

You may remove certain permissions without breaking Surfcast (note that some commands might fail as a result):
* `webNavigation`, `contentSettings`, and `storage` may be removed.
* Certain manifest fields, including `commands`, `chrome_url_overrides`, and `omnibox`, can be removed safely.
