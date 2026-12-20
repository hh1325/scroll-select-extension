# Store Publishing Kit — ScrollSelect

Everything you need to publish **ScrollSelect** to the **Chrome Web Store**, **Microsoft Edge Add-ons**, and **Firefox Add-ons (AMO)**.

---

## 1. Listing Metadata (Copy-Paste Ready)

- **Extension Name:** `ScrollSelect — Scroll While Selecting`
- **Short Summary (117 / 132 chars):**
  > Hold left-click and scroll with your mouse wheel to smoothly extend text selection without moving your cursor.
- **Category:** `Productivity` (Chrome & Edge) / `Appearance` or `Tabs & Productivity` (Firefox)
- **Language:** English
- **Official / Homepage URL:** `https://github.com/hh1325/scroll-select-extension`
- **Privacy Policy URL:** `https://github.com/hh1325/scroll-select-extension/blob/main/PRIVACY.md`

### Full Description

```text
Stop fighting edge auto-scroll when highlighting long passages.

ScrollSelect lets you hold the left mouse button on any selectable text, keep your cursor completely still, and roll your mouse wheel to smoothly extend the selection across paragraphs, logs, articles, transcripts, and code blocks — like holding a highlighter against a moving strip of paper.

HOW IT WORKS
1. Press and hold left-click where you want your selection to start.
2. Keep your cursor still and scroll down (or up!) with your mouse wheel.
3. Release left-click to keep the selection and copy as usual.

KEY FEATURES
• Smooth down & up selection — scroll too far? Just scroll back up without letting go, even backwards past your starting anchor.
• Works everywhere on the web — main pages, nested scrollable containers (chat threads, docs, modals, code blocks), contenteditable rich-text editors, iframes, and open Shadow DOM components.
• Accidental click protection — start selecting directly on a link and scroll past it without accidentally opening the link on release.
• Smart safeguards — automatically stays out of the way of buttons, form fields, sliders, scrollbars, Ctrl+Wheel zoom, sticky/fixed navbars, canvas apps (Figma, Google Maps, Google Docs), and drag-and-drop.
• Clean popup controls — global toggle, one-click per-site disable/re-enable, optional live word-count pill, and a built-in Test Playground.

100% PRIVATE & OPEN SOURCE
• Zero data collection, zero analytics, zero external network requests.
• Settings are stored locally in your browser's built-in storage.
• Open source under the MIT License.

NOTES
• Browser security policies prevent extensions from running on internal pages (chrome://, edge://, Chrome Web Store, built-in PDF viewer).
• Canvas-rendered editors such as Google Docs do not expose standard DOM text selection APIs.
```

---

## 2. Chrome Web Store Review Form (Privacy & Permissions Tab)

### Single Purpose Description
> Enables users to extend native browser text selections smoothly by scrolling with the mouse wheel while holding the left mouse button.

### Permission Justifications
- **`storage`:**
  > Stores the user's extension preferences locally (global enabled state, optional per-site disabled hostnames, accidental click suppression toggle, and optional word-count indicator toggle).
- **`activeTab`:**
  > Reads the active tab's hostname only when the user opens the toolbar popup so the popup can display and toggle the per-site enabled/disabled switch for that domain.
- **Host permissions (`http://*/*`, `https://*/*`):**
  > Required to inject the lightweight text-selection content script onto websites so users can scroll while selecting text on any webpage, article, documentation site, or web app.
- **Remote code:**
  > Select **No, I am not using remote code.** (100% self-contained vanilla JavaScript.)

### Privacy Practices Checklist
- Data usage: Check **"I certify that my data usage complies with the Chrome Web Store Developer Program Policies"** and leave **all data collection categories unchecked** (zero data collected).

---

## 3. Store Assets Included in `store/`

All PNGs are saved as **24-bit opaque RGB PNGs** (no alpha channel) matching Chrome Web Store requirements:
- `icons/icon128.png` — `128×128` Store Icon
- `store/promo-small-440x280.png` — `440×280` Small Promotional Tile
- `store/promo-marquee-1400x560.png` — `1400×560` Marquee Promotional Tile
- `store/screenshot-1-hero-1280x800.png` — `1280×800` Primary Feature Screenshot
- `store/screenshot-2-features-1280x800.png` — `1280×800` Controls & Compatibility Screenshot

*(Tip: Also upload a 10–15 second silent demo clip of ScrollSelect to YouTube and paste its URL into the Chrome Web Store gallery — short demos dramatically increase install conversion!)*

---

## 4. Upload Checklist by Store

### Chrome Web Store (\$5 one-time developer registration)
1. Run `node scripts/build.mjs` and upload `dist/scrollselect-chromium-v1.0.0.zip` at https://chrome.google.com/webstore/devconsole
2. Paste listing copy, justifications, and privacy URL above.
3. Upload the screenshots + `promo-small-440x280.png` (+ optional `promo-marquee-1400x560.png`).
4. Submit for review (typically 1–3 business days for `<all_urls>` / `http/https` content scripts).

### Microsoft Edge Add-ons (Free)
1. Upload the exact same `dist/scrollselect-chromium-v1.0.0.zip` at https://partner.microsoft.com/dashboard/microsoftedge
2. Reuse the same description, screenshots, and privacy policy URL.

### Firefox Add-ons — AMO (Free)
1. Before uploading, update `"id"` in `manifest.json` under `browser_specific_settings.gecko.id` to an email-format ID you own (e.g., `scrollselect@yourdomain.com` or `scrollselect@<github-username>.github.io`) and re-run `node scripts/build.mjs`.
2. Upload `dist/scrollselect-firefox-v1.0.0.zip` at https://addons.mozilla.org/developers/
3. Because `data_collection_permissions.required` is `["none"]`, Firefox will display the official **"No data collected"** privacy notice automatically.
4. No minified/obfuscated code is used, so no separate source archive is required!
