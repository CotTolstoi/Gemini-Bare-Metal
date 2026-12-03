# Stage 2: Clean DevTools Profiling Protocol

Before making any CSS or JS optimizations for **v5.5**, collect reproducible Chrome DevTools profiles to isolate the root cause of the `20.2–21.5 FPS` (`100%` frames `> 16.7 ms`) static-chat reading observed on `1909×1053@0.75` (`75%` zoom) in `Bare-Metal` mode.

---

## 1. Clean Environment Setup

1. Create a **dedicated Chromium test profile** with **zero other extensions** installed (`--user-data-dir=...`).
2. Load only `dist/gemini-bare-metal-chromium` (or `dist/gemini-bare-metal-chromium-bench` when cross-checking HUD metrics) via `chrome://extensions` → **Load unpacked**.
3. Open a long Gemini conversation (~20–40 turns) and wait 2–3 seconds after initial render settles.
4. Before running a scroll capture, open DevTools **Network** tab and switch throttling to **Offline** for the duration of the scroll pass so Gemini's top `infinite-scroller` cannot lazy-load extra turns (`Delta Turns === 0`). Remember to restore **No throttling** afterward.

---

## 2. Capture Matrix

Run each capture for both **Stock** (extension disabled), **Stealth**, and **Bare-Metal**:

| Capture | Viewport / Zoom | Focus & Settings | What to Record |
|---|---|---|---|
| **A. Zoom Comparison** | `100%` vs `75%` (`1909×1053@0.75`) | **Performance** + **Enable CSS selector stats** | Frame rate (`FPS`), Main-thread Scripting vs Style vs Layout vs Paint vs Composite breakdown, `Recalculate Style` selector stats (top slow selectors & match count) |
| **B. Paint & Layer Cost** | `75%` and `100%` | **Rendering → Paint flashing** + **Layer borders** | Whether scrolling repaints the full viewport, `.gul-fold-bar` strips, or sticky/fixed overlays (`#gul-fold-toolbar`) |
| **C. Memory & Detached DOM** | `100%` | **Memory → Heap snapshot** (after clicking **Collect garbage** 🗑) | Total JS heap size, filter `"Detached"` for `Detached HTMLDivElement` / Angular component leaks after folding/unfolding |
| **D. KaTeX Heavy Thread** | `100%` | Chat with **50+ KaTeX formulas** | `Style + Layout` cost, `Recalculate Style` selector stats, scroll FPS, and whether `.katex-display` containment helps or causes issues |
| **E. Active Streaming** | `100%` | Prompt generating long code + KaTeX response | Frame drops during token streaming, MutationObserver / `scheduleDomPass` CPU share (`1500 ms` debounce) |

---

## 3. Decision Gate for v5.5

Only introduce new CSS/JS rules when backed by a specific DevTools bottleneck (e.g. a slow selector in **Selector Stats**, continuous repaint in **Paint Flashing**, or `Composite Layers` overhead at `75%` zoom). After any candidate fix, re-run `python scripts/build.py --bench && python scripts/verify.py --bench` and re-capture the exact same DevTools scenario.
