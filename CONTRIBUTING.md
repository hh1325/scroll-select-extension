# Contributing to ScrollSelect

Contributions, bug reports, and site-compatibility fixes are very welcome!

## Project Structure

```text
scroll-select-extension/
├── manifest.json          # Extension manifest (MV3)
├── src/
│   └── content.js         # Core scroll-while-selecting content script
├── popup/
│   ├── popup.html         # Toolbar popup markup
│   ├── popup.css          # Light/dark popup styles
│   └── popup.js           # Settings sync & per-site toggle logic
├── playground/
│   ├── playground.html    # Interactive verification & demo page
│   └── playground.js      # Playground word counter & Shadow DOM setup
├── icons/                 # 16, 32, 48, 128px PNG extension icons
├── scripts/
│   └── build.mjs          # Zero-dependency linter & Chromium/Firefox zip builder
└── store/                 # Store listing copy & promotional artwork (excluded from builds)
```

## Local Development

1. Clone this repository.
2. **Chrome / Edge / Brave / Arc / Vivaldi:**
   - Open `chrome://extensions` (or `edge://extensions`), enable **Developer mode**, click **Load unpacked**, and choose this folder.
3. **Firefox:**
   - Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on…**, and select `manifest.json`.
4. Click the extension icon → **Open Test Playground** to test all edge cases (main document, reverse scrolling, links, nested scrollable containers, `contenteditable`, and open Shadow DOM).

## Validation & Packaging

Run the zero-dependency validation and packaging script (requires Node.js 18+):

```bash
node scripts/build.mjs
```

This validates `manifest.json`, checks syntax on every JS file, enforces MV3/AMO security checks (no `eval`, no `innerHTML`, no inline scripts), and produces clean store archives in `dist/`:
- `dist/scrollselect-chromium-v<version>.zip` (Chrome Web Store & Edge Add-ons)
- `dist/scrollselect-firefox-v<version>.zip` (Firefox Add-ons / AMO)

## Guidelines
- Keep dependencies at **zero** — plain modern ES2020+ JavaScript, HTML, and CSS only.
- Never add analytics, telemetry, external requests, `eval()`, or `innerHTML`.
- Test changes across plain articles, nested scrollable panes, links, `contenteditable` editors, and canvas apps (such as Google Maps / Figma).
