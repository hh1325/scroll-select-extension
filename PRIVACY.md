# Privacy Policy — ScrollSelect

**Effective Date:** December 20, 2026

ScrollSelect is designed to work 100% locally inside your browser. Your privacy is guaranteed by architecture:

## Data Collection
- **We collect zero personal data.**
- **We never read, log, store, or transmit** the text you highlight, your browsing history, or the pages you visit.
- **ScrollSelect makes zero network requests.** There are no analytics, telemetry, ads, trackers, or external servers of any kind.

## Local Settings Storage
ScrollSelect uses your browser's built-in `storage` API (`chrome.storage.sync` / `chrome.storage.local`) solely to save your preferences:
- Whether ScrollSelect is enabled globally
- Your optional list of hostnames where you manually disabled ScrollSelect
- Whether accidental link-click suppression is enabled
- Whether the optional live word-count indicator is enabled

These settings never leave your browser profile (or your browser vendor's own encrypted profile sync if you have browser sync enabled).

## Permissions Explained
- **Website access (`http://*/*`, `https://*/*`):** Required so the content script can respond to mouse-wheel scrolling while you hold left-click to select text on any webpage.
- **`storage`:** Saves your on/off and per-site preferences.
- **`activeTab`:** Lets the toolbar popup display the current site's hostname when you click the extension icon so you can toggle ScrollSelect for that site.

## Open Source
The entire source code is open source under the MIT License and can be audited directly in this repository.

## Contact
If you have questions about this privacy policy, please open an issue on the project's GitHub repository.
