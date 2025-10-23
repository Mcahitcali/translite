# Translite – Chrome Extension (MV3)

Translite is a Chrome extension that translates selected text using AI providers (OpenRouter, Gemini), with a clean modal UI, usage analytics, and a modern options page.

## Features

- **Inline translate button** next to your text selection.
- **Draggable modal** with typewriter effect and compact header-result mode.
- **Provider support**: OpenRouter and Google Gemini.
- **Per‑provider analytics**: requests, successes, errors, success rate.
- **Overall analytics**: characters, words, requests, successes, errors, floating icon clicks.
- **Options page** with a sidebar (Settings, Analytics), API key storage via `chrome.storage`.
- **Context menu**: right‑click selection → “Translate selection with Translite”.
- **Keyboard**: Escape closes modal, outside click closes modal.

## Directory structure

```
translite_ext/
├─ assets/
├─ modal/
├─ options/
├─ utils/
├─ background.js
├─ content.js
├─ manifest.json
├─ package.json
└─ README.md
```

## Setup

1. Ensure Node 18+ (only needed for dependency management; extension itself has no build step).
2. Install dependencies (currently only for potential provider SDKs):

```bash
npm install
```

## Load the extension (Developer Mode)

1. Open Chrome → `chrome://extensions/`
2. Enable “Developer mode”.
3. Click “Load unpacked” and select this folder (`translite_ext`).

The extension icon should appear, and the options page is available from the extension’s details.

## Configuration

- Open the options page and set:
  - **Default languages**
  - **Default provider** (OpenRouter or Gemini)
  - **API keys** for the providers you plan to use
- Keys are stored locally in `chrome.storage.local` (never committed).

## Usage

- Select any text on a webpage:
  - Click the round floating icon (uses `assets/icon-48.png`).
  - Or right‑click and choose “Translate selection with Translite”.
- The modal opens near the icon and auto‑translates.
- Click outside the modal or press Escape to close.

## Analytics

- The options page → Analytics shows both overall and per‑provider metrics.
- Real‑time updates via `chrome.storage.onChanged`.
- “Reset Analytics” clears all counters.

## Development Notes

- Manifest: MV3 with a module service worker (`background.js`).
- Content script (`content.js`) injects the floating icon and iframe overlay, communicates via `postMessage` with `modal/`.
- Modal runs as an iframe (`modal/modal.html` + `modal.js` + `modal.css`).
- Provider code in `utils/openrouter.js` and `utils/gemini.js`.
- State and analytics utilities in `utils/storage.js`.

## Permissions

- `activeTab`, `storage`, `scripting`, `contextMenus`
- Host permissions for OpenRouter and Gemini APIs

## Contributing & Building

This project currently ships without a bundler. If you add one, keep `manifest.json` paths aligned and ensure any assets used by content/modals are declared in `web_accessible_resources`.

## License

MIT
