# Gemini Bare-Metal Lite — Single-Source Repository (v5.4.0)

Ultra-lightweight Manifest V3 optimizer for `https://gemini.google.com` built with zero runtime frameworks, zero background Service Workers, and a single host permission (`https://gemini.google.com/*`).

## Repository Layout

```text
├── targets.json                 # Release version & build matrix (4 stable + bench)
├── src/
│   ├── common/                  # Shared icons and DNR rulesets (telemetry, webfonts, decor)
│   ├── templates/               # Single-source MV3 templates (manifest, JS, CSS, popup, locales, README)
│   └── bench/                   # Isolated diagnostic overlay (zero static-cache)
├── scripts/
│   ├── build.py                 # Python 3 stdlib builder -> dist/ unpacked dirs & deterministic ZIPs
│   └── verify.py                # Contract verification suite & --diff-ref parity checker
├── docs/
│   └── devtools-profiling.md    # Stage 2 clean DevTools profiling protocol
└── dist/                        # Generated artifacts (gitignored)
```

## Build & Verify

Prerequisites: **Python 3** (standard library only) and **Node.js** (used solely for `node --check` syntax verification).

```bash
# Build the 4 stable editions (Chromium x64/x86, Firefox x64/x86) + ZIPs
python scripts/build.py

# Include the diagnostic Benchmark edition (without static-cache.json)
python scripts/build.py --bench

# Run full contract verification on all generated builds and ZIPs
python scripts/verify.py --bench

# Verify byte-for-byte parity of the 4 stable dist/ builds against v5.4.0 references
python scripts/verify.py --diff-ref
```

## Generated Targets (`dist/`)

| Target ID | Unpacked Folder | ZIP Archive | Profile |
|---|---|---|---|
| `chromium-x64` | `dist/gemini-bare-metal-chromium` | `gemini-bare-metal-chromium-x64-v5.4.0.zip` | Desktop x64 (`keep=6`, `recent=4`, `720px`) |
| `chromium-x86` | `dist/gemini-bare-metal-chromium-x86` | `gemini-bare-metal-chromium-x86-v5.4.0.zip` | 32-bit Low-RAM (`keep=3`, `recent=2`, `480px` + `160px` blocks) |
| `firefox-x64` | `dist/gemini-bare-metal-firefox-x64` | `gemini-bare-metal-firefox-x64-v5.4.0.zip` | Gecko 115+ x64 + host permission banner |
| `firefox-x86` | `dist/gemini-bare-metal-firefox-x86` | `gemini-bare-metal-firefox-x86-v5.4.0.zip` | Gecko 115+ 32-bit Low-RAM + host permission banner |
| `chromium-x64-bench` *(with `--bench`)* | `dist/gemini-bare-metal-chromium-bench` | `gemini-bare-metal-chromium-x64-v5.4.0-bench.zip` | Diagnostic 3-pass profiler & CSV/MD/JSON export |

## Architectural Invariants Enforced by `verify.py`

* **14 files strictly** in every stable and bench release (no `_metadata/` or `static-cache.json` leaks).
* **Single `host_permissions`:** `["https://gemini.google.com/*"]` (no `gstatic.com` host permissions).
* **BotGuard / RPC safety:** `waa-pa`, `jnn-pa`, `StreamGenerate`, `batchexecute`, `RotateCookies`, `content-push.googleapis.com`, and `lh3.googleusercontent.com` are never blocked.
* **Trusted Types & Angular DOM safety:** zero `innerHTML`/`outerHTML`, zero `.remove()` on conversation turns, non-destructive `content-visibility: hidden` folding, zero `:root.gul-no-fx *` wildcard, `0.001ms` transitions/animations, and vertical-only `.input-area-container` resets.
* **i18n parity:** `EN` and `UK` dictionaries and `popup.html` `data-i18n` attributes remain 100% synchronized.
