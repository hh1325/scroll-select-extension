# ScrollSelect — Scroll While Selecting

> Hold left-click and scroll with your mouse wheel to smoothly extend text selection without moving your cursor.

## Demo

https://github.com/user-attachments/assets/a686d353-d2a6-4fff-a069-8495066156b2

*Shown in action across Wikipedia, ChatGPT nested scroll panes, and RTL Arabic articles on X ([direct MP4 file](store/demo.mp4)).*

Selecting long passages, logs, transcripts, or articles in a browser shouldn't require wrestling with edge auto-scroll or wiggling your mouse after every wheel tick. **ScrollSelect** makes scrolling part of the selection gesture — like holding a highlighter against a moving strip of paper.

## Highlights

- **Feels completely native:** Hold left-click anywhere on selectable text, keep your cursor completely still, and scroll down or up. Your anchor stays locked while the highlight tracks the text moving underneath your pointer.
- **Reverses seamlessly:** Scroll past your target? Roll the wheel back up without letting go — even backwards past your starting point.
- **Works across modern web apps:** Handles main documents, nested scrollable containers (`overflow: auto/scroll`), `contenteditable` rich-text editors, iframes, and open Shadow DOM components (Reddit, YouTube, Web Components).
- **Smart guards:** Automatically stays out of the way of inputs, textareas, buttons, sliders, scrollbars, `Ctrl+Wheel` zoom, `user-select: none` badges, sticky/fixed navbars, canvas apps (Figma, Google Maps, Google Docs), Monaco Editor, and drag-and-drop.
- **Accidental link-click suppression:** Start selecting on a link and scroll past it without accidentally navigating when you release the mouse button.
- **Zero tracking, zero dependencies:** ~550 lines of readable vanilla JS, zero network requests, MIT licensed. See [PRIVACY.md](PRIVACY.md).

## Browser Compatibility

| Browser | Support |
| --- | --- |
| Google Chrome, Edge, Brave, Opera, Vivaldi, Arc | Manifest V3 |
| Mozilla Firefox (109+) | Manifest V3 (`data_collection_permissions: none`) |

## Install Locally (Before Store Approval)

### Chrome / Edge / Brave / Opera / Vivaldi / Arc
1. Download or clone this repository.
2. Open `chrome://extensions` (or `edge://extensions`).
3. Turn on **Developer mode** (top-right).
4. Click **Load unpacked** and select this folder.
5. Click the **ScrollSelect** toolbar icon → **Open Test Playground** to try every gesture immediately (and refresh any already-open tabs).

### Firefox
1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…** and choose `manifest.json`.

## How It Works

When the left mouse button is held down on selectable text, ScrollSelect listens to `wheel` and capture-phase `scroll` events and coalesces updates to once per display frame (`requestAnimationFrame`):
1. Queries the character directly beneath the stationary pointer via `document.caretPositionFromPoint` (including discovered open `ShadowRoot`s, with `caretRangeFromPoint` fallback).
2. Validates that the target node is selectable and doesn't cross into `user-select: none` badges, fixed overlays, sticky navbars, or outside an active `contenteditable` editor.
3. Extends the browser's native `Selection` (`Selection.extend` / `Selection.setBaseAndExtent`) smoothly while keeping the original anchor fixed.
4. During normal browsing (when left-click is not held), scroll/wheel handlers return on the very first boolean check for zero overhead.

## Building Store Packages

Requires Node.js 18+ (zero npm dependencies):

```bash
node scripts/build.mjs
```

This runs validation checks and generates ready-to-upload packages in `dist/`:
- `dist/scrollselect-chromium-v1.0.0.zip` — Chrome Web Store & Microsoft Edge Add-ons
- `dist/scrollselect-firefox-v1.0.0.zip` — Firefox Add-ons (AMO)

## Known Limitations
- Browser internal pages (`chrome://`, `edge://`, `about:*`, Chrome Web Store, built-in PDF viewer) restrict extensions by browser security policy.
- Canvas-rendered editors (such as Google Docs) do not expose DOM text layout to standard Selection APIs.

## License

[MIT](LICENSE)
