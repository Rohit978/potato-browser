# 🥔 POTATO Browser 2.0 — Complete Feature Reference

An Electron-based, privacy-first, AI-native (**TESS**) desktop browser crafted in **Washi Paper** and **Washi Dark**.

---

## Core Browsing & Tab Power
- **Multi-Tab & Drag-Reorder Strip**: Pin tabs, duplicate, mute, close others, reopen closed (`Ctrl+Shift+T`), vertical tabs sidebar, and color-coded **Tab Groups**.
- **Workspaces (Spaces)**: Instant tab-set switching (`Main`, `Work`, `Research`, plus custom Spaces) from the top-left Space pill without losing shared logins.
- **Hover Tab Preview Cards**: Live thumbnail previews with domain, audio, pinned, and sleep badges floating smoothly above the viewport.
- **Smart Tab Hibernation (Memory Saver)**: Manually hibernate background tabs (`Right-Click → Hibernate Tab`), bulk-sleep inactive tabs, or enable automatic 15-minute idle tab sleeping to free RAM.
- **Browser Task & Memory Manager (`Shift+Esc`)**: Live per-tab & Chromium process RAM (MB) and CPU (%) monitor with 1-click **Sleep** and **Close**.
- **Side-by-Side Split View**: Browse two tabs simultaneously with a draggable split divider.
- **Zen Full-Canvas Mode (`Ctrl+Shift+Z`)**: Hide all browser chrome for 100% edge-to-edge distraction-free reading or coding.
- **Chameleon Dynamic Accent**: Optional subtle tab-strip tint matching each site's `<meta name="theme-color">`.
- **Universal File Viewer (`Ctrl+O`)**: Open PDFs, videos, audio, images, Markdown, and code files directly via drag-and-drop or file dialog.

## Power Omnibar
- **Instant Safe Calculator**: Type `sqrt(144) + 25 * 4` or `1920 / 16 * 9` directly in the URL bar and press Enter to copy.
- **Unit & Base Converter**: Convert `100 km to mi`, `72 f to c`, `255 to hex`, `0xff`, `24 px to rem`, `gb to mb`, and more inline.
- **`!bang` Search Shortcuts**: `!gh`, `!yt`, `!w`, `!r`, `!hn`, `!npm`, `!pypi`, `!mdn`, `!so`, `!g`, `!ddg`, `!br`, `!maps`, `!scholar`, `!arxiv`, `!x`.
- **Send Tab to Phone (QR Code)**: 1-click scannable SVG QR code for any open page.

## Privacy, Shields & Vault
- **Potato Shields**: Brave-grade Ad & Tracker blocking (`@cliqz/adblocker-electron`), HTTPS-Only mode, tracking query param stripping, GPC + DNT headers, and dedicated **YouTube Ad Shield**.
- **DPAPI Password Vault & Address Autofill**: Windows DPAPI-encrypted local credential storage and one-click address form autofill.
- **Per-Site Permissions & Granular Clear Data**: In-app permission bar, site info panel, private incognito windows (`Ctrl+Shift+N`), and multi-profile isolated partitions.
- **Anti-Port-Scan Hardening**: Blocks external websites from probing `localhost` / loopback ports.

## TESS AI & Automation
- **TESS Multi-Tab Intelligence (`Ctrl+I`)**: Live Groq Cloud (with **Multi-Key Auto-Rotation** in Settings) & Local Ollama model discovery, `@tab` & `@tabs` synthesis, collapsible reasoning blocks, and page summary caching.
- **Visual Web Agent & Reusable Workflows**: Set-of-Marks browser automation with Pause / Take Over guardrails, local HTTP Agent API (`127.0.0.1:4789`), CDP `:9222`, and structured page-to-JSON extraction.
- **Live Device Audio Copilot & Mobile Tunnel**: Continuous Windows WASAPI loopback audio capture + VAD + Groq `whisper-large-v3-turbo` + LLM analysis streamed to your phone over Cloudflare Quick Tunnel / ngrok / LAN with token-gated QR pairing.
- **YouTube Video Chapter Summarizer**: 1-click caption extraction & timestamped chapter summaries inside TESS.
- **Read-Aloud TTS**: Listen to the active webpage hands-free via Web Speech synthesis.

## Productivity, Focus & Developer Tools
- **Notes, Web Clipper, Watchlist & Clipboard Ring (`Ctrl+Shift+Y`)**:
  - Persistent Markdown **Scratchpad Notes** with `"✦ Polish w/ TESS"` and `.md` export.
  - Right-click **Web Clipper** to save quotes with source links.
  - **Page & Price Watchlist** to monitor product prices (`$`, `₹`, `€`, `£`) and page changes.
  - Opt-in **Session Clipboard History Ring** (last 20 snippets in RAM).
- **Focus Soundscapes & Pomodoro Studio**: 100% offline procedural WebAudio **Brown Noise**, **Warm Rain**, **40Hz Gamma Binaural**, and **Vinyl Lo-Fi** + 25/5 Pomodoro timer.
- **Developer Swiss-Army Toolbox (`Ctrl+Shift+E`)**: Page SEO/OpenGraph/Tech-Stack/RSS Inspector, **Live Page Edit Mode (`designMode`)**, offline **JWT Decoder**, **JSON Prettifier/Minifier**, **Base64/URL/SHA-256/UUID v4**, and **Wayback Time Machine**.

---

## Keyboard Shortcuts
| Shortcut | Action |
|---|---|
| `Ctrl + K` | Command Palette |
| `Ctrl + I` | Toggle TESS AI Sidebar |
| `Ctrl + L` / `Alt + D` / `F6` | Focus Omnibar |
| `Ctrl + T` / `Ctrl + W` / `Ctrl + Shift + T` | New / Close / Reopen Tab |
| `Ctrl + Shift + Z` | Toggle Zen Full-Canvas Mode |
| `Shift + Esc` | Browser Task & Memory Manager |
| `Ctrl + Shift + E` | Developer Swiss-Army Toolbox |
| `Ctrl + Shift + Y` | Notes, Web Clips & Watchlist |
| `Ctrl + Shift + S` | Web Capture Screenshot |
| `Ctrl + Shift + B` | Toggle Bookmarks Bar |
| `Ctrl + Shift + N` | New Private Window |
| `Ctrl + F` / `F3` / `Ctrl + G` | Find in Page / Next Match |
| `Ctrl + H` / `Ctrl + J` / `Ctrl + D` | History / Downloads / Bookmark |
| `Ctrl + O` / `Ctrl + P` / `Ctrl + S` | Open File / Print / Save Page |
| `Ctrl + U` / `F12` | View Source / DevTools |
