# Gemini Bare-Metal Lite (Chromium x64 Bench) — v{{VERSION}}

Diagnostic Benchmark Edition for `https://gemini.google.com` built from the single-source v{{VERSION}} codebase, with **zero `static-cache.json`** and **single-host permission (`https://gemini.google.com/*`)**.

## Included Diagnostic Features

1. **Zero-Wildcard / Zero-CV-Unfreeze v{{VERSION}} Runtime:**
   - Targeted UI FX removal (no `:root.gul-no-fx *` wildcard).
   - Optional scroll-safe history folding (`foldOldTurns: false` by default in `bare-metal`); when enabled, folded turns use `contain: layout style paint` + `content-visibility: visible` on outer 32px bars and `content-visibility: hidden` on inner children.
   - Scroll-safe lazy-load folding (`380 ms` scroll pause, `< 250 px` top lazy-load guard, `scrollTop` compensation).
   - 3 clean DNR rulesets (`telemetry`, `webfonts`, `decor`) — no `static-cache.json`, no `gstatic.com` host permissions.
2. **Built-in 3-Pass Benchmark Engine & Exporter:**
   - Cold-start milestone tracker (`TTFB`, `FCP`, `LCP`, `DCL`, `Load`, `UI Editor Ready`, `First Turn Ready`).
   - Top-safe full-chat scroll sweep (`Delta Turns === 0` guard) with FPS, `1% Low`, `P95/P99`, `TBT`, `Input→Frame P95`, `CV Unfreeze`, `Style+Layout` probes, per-element profiler, and `PerformanceResourceTiming` breakdown.
   - Export to **Full CSV**, **Summary CSV**, **Elements CSV**, **Cold Start CSV**, **Resources CSV**, **Markdown**, and **JSON**.
