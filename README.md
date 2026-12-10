# Gemini Bare-Metal Lite (`v5.4.1`)

Zero-worker Manifest V3 performance optimizer for `https://gemini.google.com` (~25–26 KB compressed per release, vanilla JS/CSS, zero runtime dependencies, 4 production targets across Chromium/Firefox × x64/x86).

---

## Overview & Problem Statement

Long conversations on `gemini.google.com` degrade rapidly in Blink and Gecko renderers. A 34–35 turn Angular SPA thread routinely exceeds 21,000+ DOM nodes and 180+ syntax-highlighted code blocks (~52k lines), triggering:

- Expensive `Recalculate Style` and `Layout` passes across off-screen conversation turns during scroll and token streaming.
- Main-thread blocking from blur/shadow/gradient compositing, continuous CSS animations/ripples, web-font downloads, and Lottie/decor scripts.
- Background network chatter from telemetry and analytics endpoints (`play.google.com/log`, `ogads-pa.clients6.google.com`, `/gen_204`, `/client_204`, `google-analytics.com`, etc.).

Gemini Bare-Metal Lite addresses these bottlenecks at `document_start` without a background Service Worker (`0 MB` idle memory outside active Gemini tabs) and without mutating Angular's component ownership.

---

## Architecture & Engineering Invariants

### 1. Single-Source Build Matrix & Contract Verification

```text
├── targets.json                 # Declarative matrix (v5.4.1: 4 production + 1 bench target)
├── src/
│   ├── common/                  # Shared icons and 3 declarativeNetRequest rulesets
│   ├── templates/               # Single-source MV3 templates (@IF/@ELSE/@ENDIF, {{TOKEN}})
│   └── bench/                   # Isolated diagnostic profiler overlay & CSV/MD/JSON exporter
├── scripts/
│   ├── build.py                 # Python 3 stdlib builder -> dist/ unpacked dirs & deterministic ZIPs
│   ├── verify.py                # Contract test suite + batched Node vm.Script syntax verifier
│   └── analyze_trace.py         # Chrome DevTools trace JSON/gz analyzer (--compare support)
├── docs/
│   └── devtools-profiling.md    # Clean-profile capture matrix & Offline Delta-Turns=0 protocol
└── dist/                        # Build outputs (gitignored)
```

- **Deterministic builds (`scripts/build.py`):** Renders `manifest.json`, `content.js`, `popup.html`, `popup.js`, `styles/bare-metal.css`, `_locales/{en,uk}/messages.json`, and `README.md` from `src/templates/` + `targets.json`, enforcing LF line endings, an exact 14-file whitelist, and fixed ZIP timestamps (`2026-01-01`).
- **Automated contract suite (`scripts/verify.py`):** Validates the 14-file directory and ZIP whitelist, zero `_metadata/` leakage, valid JSON/CSS brace balance, BotGuard/RPC safety, zero HTML sink usage, CSS regression guards, `EN`/`UK` i18n key parity, `PRESETS['bare-metal'].foldOldTurns === false`, and JS syntax across all targets in a single batched `node` `vm.Script` process.

### 2. Zero Service Worker, Trusted Types & Minimal Permissions

- **Zero background processes:** `manifest.json` declares no `background` / `service_worker`. All rules run either as declarative C++/native `declarativeNetRequest` rulesets or as a lightweight `ISOLATED`-world content script.
- **Trusted Types safe:** `0` uses of `innerHTML`, `outerHTML`, `insertAdjacentHTML`, or `document.write` across `content.js` and `popup.js`.
- **Single host permission (`https://gemini.google.com/*`):** `rules/static-cache.json` and all 3 `gstatic.com` host permissions were removed in `v5.4.0` after empirical benchmarking showed zero speedup over native browser HTTP caching.
- **BotGuard / RPC safety:** `waa-pa`, `jnn-pa`, `StreamGenerate`, `batchexecute`, `RotateCookies`, `content-push.googleapis.com`, and `lh3.googleusercontent.com` are explicitly guarded against blocking.

### 3. Non-Destructive Angular DOM Handling

- **Zero `.remove()` on conversation turns:** Folding never detaches Angular turn nodes. Instead, `.gul-folded-turn` keeps `contain: layout style paint` + `content-visibility: visible` on the outer 32px summary bar while hiding child subtrees via `content-visibility: hidden` — eliminating `CV Unfreeze` cascades while keeping Angular state intact.
- **Targeted `0.001ms` FX kill:** Eliminated the universal `:root.gul-no-fx *` selector in `v5.4.0`; `0.001ms` transitions/animations and shadow/blur overrides target specific UI chrome selectors so Blink does not re-evaluate hundreds of text/code spans during streaming (`0.001ms` preserves `transitionend`/`animationend` events required by Angular Material).
- **Scroll-safe lazy-load guard:** A passive `scroll` listener pauses auto-folding during active scrolling (`380 ms` window / `420 ms` settle), skips folding inside Gemini's top lazy-load zone (`scrollTop < 250 px`), and compensates `scrollTop` when collapsing turns above the viewport to prevent cascading `batchexecute` history fetches.
- **Rich-turn protection (`protectRichTurns`):** Automatically excludes turns containing `canvas`, `video`, `audio`, `iframe`, interactive widgets, pending images, active focus, or text selection from folding or `content-visibility: auto` clipping.

---

## Empirical Benchmark Results

Measured on a clean Chromium capture (**Dec 10**, 34–35 turns, `100%` zoom, `1432×790` viewport, ~21.7k DOM nodes, 186 code blocks / ~52k lines, `Delta Turns = 0`, median of 3 full-chat scroll passes):

| Mode | Avg FPS | 1% Low FPS | P95 Frame Time | TBT | Input→Frame P95 | JS Heap RAM | Telemetry (2xx) | Font Reqs |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Stock (OFF)** | 16.7 | 3.5 | 100.0 ms | 657 ms | 227 ms | 346.9 MB | 12 active | 13 |
| **Stealth** *(native look)* | 20.0 *(+19.8%)* | 6.0 *(+71.4%)* | 100.1 ms | 484 ms *(-26.3%)* | 133 ms *(-41.4%)* | 290.7 MB *(-16.2%)* | 0 | 13 |
| **Bare-Metal** *(`v5.4.1` default, no folding)* | **23.6** *(+41.3%)* | **6.7** *(+91.4%)* | **66.7 ms** *(-33.3%)* | 327 ms *(-50.2%)* | **127 ms** *(-44.1%)* | 268.7 MB *(-22.5%)* | 0 | 2 *(icons only)* |
| **Bare-Metal + Optional Folding** *(18 folded turns)* | — | **6.7** *(+91.4%)* | — | **287 ms** *(-56.3%)* | — | **192.5 MB** *(-44.5%)* | 0 | 2 *(icons only)* |

- **Additional folding metric:** Bare-Metal + Optional Folding reduced `CV Unfreeze Max Frame` to **100 ms** (`-64.7%`).
- **Why `foldOldTurns` is `false` by default in `v5.4.1`:** Turning off auto-folding in the default `Bare-Metal` preset maximizes smooth scrolling (`23.6` Avg FPS, `66.7 ms` P95), whereas enabling optional folding packs consecutive visible/folded code blocks more densely during rapid scroll in exchange for peak RAM reduction (`192.5 MB`, `-44.5%`) and lower TBT (`287 ms`, `-56.3%`). History folding remains a 1-click popup toggle and keyboard shortcut (`Alt+Shift+E`, with `Ctrl+F` auto-unfold).

### DevTools-Driven Optimization Tooling

- [`docs/devtools-profiling.md`](docs/devtools-profiling.md): Standardized clean-profile capture matrix (`Performance` + CSS selector stats, `Paint flashing`, `Memory` heap snapshots, Network `Offline` throttling to guarantee `Delta Turns === 0`).
- [`scripts/analyze_trace.py`](scripts/analyze_trace.py): Stdlib parser for Chrome DevTools `.json` / `.json.gz` traces that isolates `CrRendererMain`, breaks down Scripting / Recalculate Style / Layout / Paint / GC phases, ranks `SelectorStats` bottlenecks, and computes side-by-side deltas via `--compare`.

---

## Build, Verify & Install

Prerequisites: **Python 3** (stdlib only) and **Node.js** (used solely for `vm.Script` syntax checking in `verify.py`).

```bash
# Build all 4 production targets (Chromium x64/x86, Firefox x64/x86) + deterministic ZIPs
python scripts/build.py

# Include the isolated Benchmark & CSV Profiler target
python scripts/build.py --bench

# Run full contract verification across all generated targets and ZIPs
python scripts/verify.py --bench
```

### Generated Targets (`dist/`)

| Target ID | Unpacked Directory | ZIP Archive (`dist/`) | Profile Notes |
| :--- | :--- | :--- | :--- |
| `chromium-x64` | `dist/gemini-bare-metal-chromium` | `gemini-bare-metal-chromium-x64-v5.4.1.zip` | Desktop x64 (`recent=4`, `720px` intrinsic height, optional `keep=6`) |
| `chromium-x86` | `dist/gemini-bare-metal-chromium-x86` | `gemini-bare-metal-chromium-x86-v5.4.1.zip` | 32-bit Low-RAM (`recent=2`, `480px` + `160px` code/table blocks, optional `keep=3`) |
| `firefox-x64` | `dist/gemini-bare-metal-firefox-x64` | `gemini-bare-metal-firefox-x64-v5.4.1.zip` | Gecko 115+ x64 + 1-click host permission grant banner |
| `firefox-x86` | `dist/gemini-bare-metal-firefox-x86` | `gemini-bare-metal-firefox-x86-v5.4.1.zip` | Gecko 115+ 32-bit Low-RAM + 1-click host permission grant banner |
| `chromium-x64-bench` *(with `--bench`)* | `dist/gemini-bare-metal-chromium-bench` | `gemini-bare-metal-chromium-x64-v5.4.1-bench.zip` | 3-pass median profiler, cold-start tracker, CSV/MD/JSON export |

### Load Unpacked

- **Chromium (Chrome, Brave, Edge, Vivaldi, Opera, Thorium):**
  1. Open `chrome://extensions` and enable **Developer mode**.
  2. Click **Load unpacked** and select `dist/gemini-bare-metal-chromium` (or `dist/gemini-bare-metal-chromium-x86` for 32-bit builds).
  3. Open `https://gemini.google.com` and choose **Stealth** or **Bare-Metal** in the popup.
- **Firefox (115+ / 128 ESR / Floorp / LibreWolf / Zen):**
  1. Open `about:debugging#/runtime/this-firefox`.
  2. Click **Load Temporary Add-on…** and select `dist/gemini-bare-metal-firefox-x64/manifest.json` (or `firefox-x86`).
  3. Open the extension popup, click **Grant Gemini permission** for `https://gemini.google.com/*`, and reload the Gemini tab (`F5`).

---

## Known Limitations & Trade-offs

1. **Angular components stay in memory:** Because DOM handling is strictly non-destructive (no `.remove()` on turn nodes), Angular's component instances and event bindings remain resident in the JS heap; `content-visibility` eliminates rendering/layout work rather than destroying Angular state.
2. **Gemini DOM selector coupling:** Turn detection (`.conversation-container`, `infinite-scroller.chat-history`), rich-turn guards (`canvas`, `immersive-entry-chip`, `artifact-card`), and CSS overrides rely on Gemini's current DOM/tag structure and may require selector updates if Google ships breaking frontend changes.
3. **JS Heap variance across runs:** V8 garbage collection timing introduces run-to-run noise in `performance.memory` snapshots; 3-pass medians reduce variance but do not represent deterministic peak live-object size without an explicit DevTools GC + Heap Snapshot.
4. **32-bit (`x86`) profile scope:** WebExtensions run architecture-independent JS/CSS rather than native binaries; `chromium-x86` and `firefox-x86` reduce renderer pressure through stricter configuration (`recent=2`, `480px`/`160px` CV hints, higher DOM-pass debounce `900 ms`/`2000 ms`, optional `keep=3`).
