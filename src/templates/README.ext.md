# {{README_TITLE}}

**Ultra-lightweight Manifest V3 performance optimizer for `gemini.google.com`** built for {{README_BROWSER_LINE}}.

* **Zero background Service Workers:** 0 MB background RAM outside active Gemini tabs.
* **Single-host minimal permissions:** requests access **only** to `https://gemini.google.com/*` (removed `rules/static-cache.json` and all 3 `gstatic.com` host permissions in v5.4.0 after empirical benchmarks showed no speedup over native browser caching).
* **Zero frameworks:** pure vanilla JS, targeted CSS, and 3 native `declarativeNetRequest` rulesets (~27 KB compressed).
* **100% native Gemini functionality preserved:** Canvas, Deep Research, Gems, Temporary Chat, `@Gmail/@Drive/@YouTube`, voice, file uploads, KaTeX math formulas, and Material icons remain intact.
* **English by default** (`default_locale: "en"`) with an instant **`EN` / `UK`** switcher in the popup.

---
<!-- @IF:X86 -->

## 32-bit (x86) Low-RAM Profile Tuning

WebExtensions use architecture-independent JavaScript and CSS (no native binaries), so this 32-bit edition applies a stricter memory-conserving profile for 32-bit renderer limits (~2–3.5 GB virtual address space) and older CPUs:

* **Stricter optional history folding:** when enabled, keeps the last **3** turns expanded by default (configurable down to **2** turns).
* **Earlier `content-visibility: auto` isolation:** protects the last **2** active turns instead of 4, calibrates `contain-intrinsic-size` to `480px`, and additionally defers off-screen `code-block`, `pre`, and `.table-block` elements inside older non-folded turns (`160px`).
* **Lower CPU polling overhead:** raises DOM-pass debounce to `900 ms` (`2000 ms` while streaming).

---
<!-- @ENDIF -->

## Two Built-In Presets: Stealth vs. Bare-Metal

| Optimization Feature | Stealth Mode (`stealth`) | Bare-Metal Mode (`bare-metal`) |
| :--- | :---: | :---: |
| Pure telemetry blocking via native DNR (`BotGuard/WAA` safe) | Enabled | Enabled |
| Off-screen `content-visibility: auto` (last {{RECENT_UNCLIPPED_TURNS}} turns protected, `{{INTRINSIC_HEIGHT_PX}}px` estimate) | Enabled | Enabled |
| Rich-turn protection (Canvas, video, audio, iframes, interactive widgets) | Enabled | Enabled |
| Lazy loading & async decoding (`loading="lazy"`, `decoding="async"`) | Enabled | Enabled |
| Targeted Angular-safe FX kill (`0.001ms` on UI chrome, zero `*` wildcard) | Disabled (native look) | Enabled |
| Clean flat UI (`6px` radius, crisp `1px` borders) | Disabled (native look) | Enabled |
| Compact bottom input bar (preserves New Chat centering, hides disclaimer) | Disabled (native look) | Enabled |
| System fonts + web-font blocking (`Google Sans`, `Product Sans`, `Roboto`) | Disabled (native fonts) | Enabled |
| Hide decorative avatars, zero-state art & block Lottie scripts | Disabled (native visuals) | Enabled |
| Scroll-safe smart history folding (`content-visibility: hidden` children, zero CV-unfreeze bars) | Optional toggle (off by default) | Optional toggle (off by default) |
| Wide chat layout (`max-width: min(1240px, 94vw)`) | Optional toggle | Optional toggle |

---

## Architecture & What Changed in v5.4.0

### 1. Three Clean Native DNR Rulesets (Zero `gstatic.com` Host Permissions)

* **`rules/telemetry.json`** — blocks pure telemetry & analytics (`play.google.com/log`, `ogads-pa.clients6.google.com`, `/client_204`, `/gen_204`, `/_/BardChatUi/browserinfo`, `google-analytics.com`, `googletagmanager.com`, `feedback.googleusercontent.com`).
* **`rules/webfonts.json`** — blocks text web fonts (`googlesans`, `productsans`, `roboto`) while leaving Material icon fonts and KaTeX fonts untouched. Active **only** when **System fonts** is enabled.
* **`rules/decor.json`** — blocks `gstatic.com/*lottie`. Active **only** when **Hide decorative avatars, illustrations & Lottie** is enabled.
* **BotGuard / Core RPC Safety:** `waa-pa.clients6.google.com`, `jnn-pa.googleapis.com`, `StreamGenerate`, `batchexecute`, and `RotateCookies` are never blocked.

### 2. Data-Driven Rendering & DOM Optimizations (v5.4.0)

* **Eliminated universal `:root.gul-no-fx *` wildcard:** moved `0.001ms` transitions and shadow/blur removal onto targeted UI chrome selectors so Blink stops recalculating hundreds of text/code spans inside active responses (cut active-turn style probe spikes from `64–96 ms` down to `3–14 ms`).
* **Zero `CV Unfreeze` on folded bars:** `.gul-folded-turn` now uses `contain: layout style paint` + `content-visibility: visible` (and is excluded from `:root.gul-cv`), while its children keep `content-visibility: hidden` — eliminating the `contentvisibilityautostatechange` cascade observed on long 40-turn threads while keeping Angular DOM nodes 100% attached.
* **Scroll-safe lazy-load folding:** a passive `scroll` watcher pauses auto-folding while scrolling (`380 ms` window / `420 ms` settle), defers folding new turns inside Gemini's top lazy-load zone (`scrollTop < 250 px`), and compensates `scrollTop` when folding turns above the viewport to prevent cascading `batchexecute` fetches.
* **Calibrated `contain-intrinsic-size`:** updated from `480px` to `720px` (x64) to cut `TBT` and `CV Unfreeze` spikes in Stealth Mode on long chats.

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Ctrl+F` / `Cmd+F` | Auto-expands folded turns so native Find-in-Page searches the full chat (toggleable) |
| `Alt+Shift+E` | Toggle between expanding all folded turns and collapsing old turns |
| `Enter` / `Space` | Expand a focused folded turn bar |

---

<!-- @IF:FIREFOX -->
## Installation in Firefox (Manifest V3)

1. Extract `{{README_ZIP}}` into a permanent folder.
2. Open `about:debugging#/runtime/this-firefox` in Firefox.
3. Click **Load Temporary Add-on…** and select `manifest.json` inside `{{README_DIR}}` (for permanent unsigned installation in Firefox ESR / Developer Edition / Nightly / LibreWolf, set `xpinstall.signatures.required = false` in `about:config` and pack the folder contents into an `.xpi`).
4. **Grant Host Permission (1 click):** open the extension popup and click **Grant Gemini permission** (only `https://gemini.google.com/*` is requested — no `gstatic.com` permissions needed).
5. Reload `https://gemini.google.com` (`F5`) and select **Stealth** or **Bare-Metal**.
<!-- @ELSE -->
## Installation & Upgrading

### Fresh Installation

1. Extract `{{README_ZIP}}` into a permanent folder (e.g., `C:\Extensions\{{README_DIR}}`).
2. Open `chrome://extensions` (`edge://extensions`, `brave://extensions`, `vivaldi://extensions`).
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the `{{README_DIR}}` folder (containing `manifest.json`).
5. Open `https://gemini.google.com`, click the extension icon, and choose **Stealth** or **Bare-Metal**.

### Upgrading from v4.7.x – v5.3.x

1. Replace the files in your extension folder with the contents of `{{README_ZIP}}` (remove any leftover `rules/static-cache.json`; settings migrate automatically).
2. Click **Reload** on the extension card in `chrome://extensions` and reload open Gemini tabs (`F5`).
<!-- @ENDIF -->

---

## Privacy & Security

* **100% local execution:** zero analytics, zero external servers, zero prompt inspection.
* **Trusted Types safe:** runs in the standard `ISOLATED` world with zero `innerHTML` / `outerHTML`.
* **Minimal permissions:** `storage`, `declarativeNetRequest`, and `host_permissions` limited strictly to `https://gemini.google.com/*`.

---

## Project Structure

```text
{{README_DIR}}/
├── manifest.json              # MV3 manifest (v{{VERSION}}, default_locale: "en", 1 host permission)
├── content.js                 # Scoped observer, scroll-safe folding, rich-turn guard, live stats
├── popup.html                 # Control panel with Stealth/Bare-Metal presets & EN/UK switcher
├── popup.js                   # Preset sync, 3-ruleset DNR manager & i18n controller
├── styles/
│   └── bare-metal.css         # Targeted :root.gul-* styles & zero-unfreeze folded bars
├── rules/
│   ├── telemetry.json         # Pure telemetry & analytics blocker (BotGuard-safe)
│   ├── webfonts.json          # Text web-font blocker (linked to System fonts toggle)
│   └── decor.json             # Lottie blocker (linked to Hide decor toggle)
├── _locales/
│   ├── en/messages.json       # Default English extension metadata
│   └── uk/messages.json       # Ukrainian extension metadata
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── README.md
```

---

## Changelog

* **v5.4.1:** Disabled `foldOldTurns` by default in the `bare-metal` preset (now an optional toggle for maximum RAM savings) after clean 34-turn benchmarks showed Bare-Metal without auto-folding yields +41.3% Avg FPS, +91.4% 1% Low FPS, -50.2% TBT, and -33.3% P95 frame time.
* **v5.4.0:** Removed `rules/static-cache.json` and all 3 `gstatic.com` host permissions (single `gemini.google.com/*` permission); replaced `:root.gul-no-fx *` with targeted UI selectors; replaced `content-visibility: auto` on `.gul-folded-turn` with `contain: layout style paint` (zero CV-unfreeze on folded bars); added scroll-pause, top lazy-load guard (`<250px`), and `scrollTop` compensation; calibrated `contain-intrinsic-size` to `720px` (x64) / `480px` (x86).
* **v5.3.0:** Made English the default locale (`default_locale: "en"`, instant `EN | UK` switcher), added Firefox x64/x86 and Chromium 32-bit Low-RAM editions.
* **v5.2.1:** Fixed horizontal left-shift of the New Chat input box by limiting `.input-area-container` overrides to vertical margins/padding.
* **v5.2.0:** Added automatic rich-turn protection (`protectRichTurns`) for Canvas, video, audio, iframes, interactive widgets, loading images, and focus/selection.
* **v5.1.0:** Added Stealth and Bare-Metal one-click presets and split DNR rules into independent rulesets.
* **v5.0.0:** Removed `waa-pa.clients6.google.com` (BotGuard safety), switched folded turns to `content-visibility: hidden`, Angular-safe `0.001ms` FX, scoped `<main>` observer, event delegation, `Ctrl+F` auto-unfold, Wide Chat, and live stats.
