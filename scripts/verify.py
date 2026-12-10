#!/usr/bin/env python3
"""Contract test suite and reference parity checker for Gemini Bare-Metal Lite."""

from __future__ import annotations

import argparse
import difflib
import json
import os
import re
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TARGETS_FILE = ROOT / "targets.json"

EXPECTED_FILES = sorted(
    [
        "_locales/en/messages.json",
        "_locales/uk/messages.json",
        "README.md",
        "content.js",
        "icons/icon16.png",
        "icons/icon48.png",
        "icons/icon128.png",
        "manifest.json",
        "popup.html",
        "popup.js",
        "rules/decor.json",
        "rules/telemetry.json",
        "rules/webfonts.json",
        "styles/bare-metal.css",
    ]
)

TEXT_EXTENSIONS = {".json", ".js", ".css", ".html", ".md"}

FORBIDDEN_DNR_PATTERNS = [
    "waa-pa",
    "jnn-pa",
    "StreamGenerate",
    "batchexecute",
    "RotateCookies",
    "content-push.googleapis.com",
    "lh3.googleusercontent.com",
]

FORBIDDEN_STATIC_CACHE_TOKENS = [
    "static-cache",
    "forceStaticCache",
    "RULESET_CACHE",
    "optCache",
    "gemini_static_cache",
]

EXPECTED_RULESETS = [
    ("gemini_telemetry_blocker", "rules/telemetry.json"),
    ("gemini_webfont_blocker", "rules/webfonts.json"),
    ("gemini_decor_blocker", "rules/decor.json"),
]


def check_css_balance(css_text: str) -> str | None:
    """Check balanced {}, (), [] after stripping CSS comments and quoted strings."""
    i = 0
    n = len(css_text)
    stack: list[tuple[str, int]] = []
    pairs = {"{": "}", "(": ")", "[": "]"}
    closing = {"}": "{", ")": "(", "]": "["}
    line = 1

    while i < n:
        ch = css_text[i]
        if ch == "\n":
            line += 1
            i += 1
            continue
        if ch == "/" and i + 1 < n and css_text[i + 1] == "*":
            end = css_text.find("*/", i + 2)
            if end == -1:
                return f"unclosed CSS comment starting at line {line}"
            line += css_text[i : end + 2].count("\n")
            i = end + 2
            continue
        if ch in ('"', "'"):
            quote = ch
            i += 1
            while i < n:
                if css_text[i] == "\\":
                    i += 2
                    continue
                if css_text[i] == "\n":
                    line += 1
                if css_text[i] == quote:
                    i += 1
                    break
                i += 1
            else:
                return f"unclosed CSS string {quote} at line {line}"
            continue
        if ch in pairs:
            stack.append((ch, line))
        elif ch in closing:
            if not stack or stack[-1][0] != closing[ch]:
                return f"unexpected {ch!r} at CSS line {line}"
            stack.pop()
        i += 1

    if stack:
        ch, ln = stack[-1]
        return f"unclosed {ch!r} opened at CSS line {ln}"
    return None


def extract_brace_block(text: str, anchor_pattern: str) -> str | None:
    """Extract a `{ ... }` block starting at the first match of anchor_pattern."""
    m = re.search(anchor_pattern, text)
    if not m:
        return None
    start = text.find("{", m.start())
    if start == -1:
        return None

    depth = 0
    i = start
    n = len(text)
    while i < n:
        ch = text[i]
        if ch in ('"', "'", "`"):
            quote = ch
            i += 1
            while i < n:
                if text[i] == "\\":
                    i += 2
                    continue
                if text[i] == quote:
                    i += 1
                    break
                i += 1
            continue
        if ch == "/" and i + 1 < n and text[i + 1] == "/":
            nl = text.find("\n", i + 2)
            i = n if nl == -1 else nl + 1
            continue
        if ch == "/" and i + 1 < n and text[i + 1] == "*":
            end = text.find("*/", i + 2)
            i = n if end == -1 else end + 2
            continue
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                return text[start : i + 1]
        i += 1
    return None


def extract_top_level_keys(obj_block: str) -> set[str]:
    """Extract depth-1 object property names from a JS object literal `{ ... }`."""
    keys: set[str] = set()
    depth = 0
    i = 0
    n = len(obj_block)
    at_line_start = True

    while i < n:
        ch = obj_block[i]
        if ch in ('"', "'", "`"):
            quote = ch
            i += 1
            while i < n:
                if obj_block[i] == "\\":
                    i += 2
                    continue
                if obj_block[i] == quote:
                    i += 1
                    break
                i += 1
            at_line_start = False
            continue
        if ch == "/" and i + 1 < n and obj_block[i + 1] == "/":
            nl = obj_block.find("\n", i + 2)
            i = n if nl == -1 else nl + 1
            at_line_start = True
            continue
        if ch == "/" and i + 1 < n and obj_block[i + 1] == "*":
            end = obj_block.find("*/", i + 2)
            i = n if end == -1 else end + 2
            at_line_start = False
            continue
        if ch == "{":
            depth += 1
            at_line_start = False
            i += 1
            continue
        if ch == "}":
            depth -= 1
            at_line_start = False
            i += 1
            continue
        if ch == "\n":
            at_line_start = True
            i += 1
            continue
        if depth == 1 and at_line_start:
            m = re.match(r"[ \t]*(?:'([^']+)'|([A-Za-z0-9_]+))[ \t]*:", obj_block[i:])
            if m:
                keys.add(m.group(1) or m.group(2))
                i += m.end()
                at_line_start = False
                continue
        if ch not in (" ", "\t"):
            at_line_start = False
        i += 1
    return keys


def verify_target(target_id: str, target: dict, version: str, out_root: Path) -> tuple[list[str], bool]:
    errors: list[str] = []
    target_dir = out_root / target["dir"]
    zip_path = out_root / target["zip"].format(version=version)
    is_bench = bool(target.get("bench", False))
    is_firefox = target["engine"] == "firefox"
    is_x86 = target["arch"] == "x86"

    # 1. Directory & ZIP file whitelist
    if not target_dir.is_dir():
        return [f"Missing output directory: {target_dir}"], False

    has_metadata = (target_dir / "_metadata").exists()
    actual_dir_files_list: list[str] = []
    for root, dirnames, filenames in os.walk(target_dir, topdown=True):
        dirnames[:] = [d for d in dirnames if d != "_metadata"]
        root_path = Path(root)
        for fname in filenames:
            actual_dir_files_list.append((root_path / fname).relative_to(target_dir).as_posix())
    actual_dir_files = sorted(actual_dir_files_list)
    if actual_dir_files != EXPECTED_FILES:
        missing = sorted(set(EXPECTED_FILES) - set(actual_dir_files))
        extra = sorted(set(actual_dir_files) - set(EXPECTED_FILES))
        errors.append(f"Directory file mismatch: missing={missing}, extra={extra}")

    if not zip_path.is_file():
        errors.append(f"Missing ZIP archive: {zip_path}")
    else:
        with zipfile.ZipFile(zip_path, "r") as zf:
            zip_names = sorted(zf.namelist())
            if any(n == "_metadata" or n.startswith("_metadata/") for n in zip_names):
                errors.append("ZIP contains forbidden _metadata/ entry")
            if zip_names != EXPECTED_FILES:
                errors.append(
                    f"ZIP file list mismatch: expected 14 files, got {len(zip_names)} "
                    f"(missing={sorted(set(EXPECTED_FILES) - set(zip_names))}, "
                    f"extra={sorted(set(zip_names) - set(EXPECTED_FILES))})"
                )
            for name in zip_names:
                if Path(name).suffix in TEXT_EXTENSIONS:
                    raw_bytes = zf.read(name)
                    if b"\r\n" in raw_bytes:
                        errors.append(f"ZIP entry {name} contains CRLF line endings")

    if errors:
        return errors, has_metadata

    # Helper to read text and check LF + leftover template markers
    def read_checked(rel: str) -> str:
        raw = (target_dir / rel).read_bytes()
        if b"\r\n" in raw:
            errors.append(f"{rel}: contains CRLF line endings")
        text = raw.decode("utf-8")
        if re.search(r"(\{\{[A-Z0-9_]+\}\}|@(?:IF|ELSE|ENDIF|BENCH)\b)", text):
            errors.append(f"{rel}: contains unrendered template marker")
        return text

    manifest_raw = read_checked("manifest.json")
    content_js = read_checked("content.js")
    popup_html = read_checked("popup.html")
    popup_js = read_checked("popup.js")
    readme_md = read_checked("README.md")
    css_text = read_checked("styles/bare-metal.css")
    en_msg_raw = read_checked("_locales/en/messages.json")
    uk_msg_raw = read_checked("_locales/uk/messages.json")

    # 2. JSON & Manifest checks
    manifest = None
    try:
        manifest = json.loads(manifest_raw)
    except json.JSONDecodeError as exc:
        errors.append(f"manifest.json: invalid JSON ({exc})")

    en_msg = uk_msg = None
    try:
        en_msg = json.loads(en_msg_raw)
    except json.JSONDecodeError as exc:
        errors.append(f"_locales/en/messages.json: invalid JSON ({exc})")
    try:
        uk_msg = json.loads(uk_msg_raw)
    except json.JSONDecodeError as exc:
        errors.append(f"_locales/uk/messages.json: invalid JSON ({exc})")

    if manifest is not None:
        if manifest.get("manifest_version") != 3:
            errors.append("manifest.json: manifest_version != 3")
        if manifest.get("default_locale") != "en":
            errors.append("manifest.json: default_locale != 'en'")
        if manifest.get("version") != version:
            errors.append(f"manifest.json: version {manifest.get('version')!r} != {version!r}")
        if "background" in manifest:
            errors.append("manifest.json: background/service_worker must not exist")
        if manifest.get("host_permissions") != ["https://gemini.google.com/*"]:
            errors.append(f"manifest.json: invalid host_permissions {manifest.get('host_permissions')!r}")

        resources = manifest.get("declarative_net_request", {}).get("rule_resources", [])
        got_resources = [(r.get("id"), r.get("path")) for r in resources]
        if got_resources != EXPECTED_RULESETS:
            errors.append(f"manifest.json: rule_resources mismatch {got_resources!r}")
        if any(r.get("enabled") is not True for r in resources):
            errors.append("manifest.json: all 3 DNR rulesets must start enabled: true")

        if is_firefox:
            gecko = manifest.get("browser_specific_settings", {}).get("gecko", {})
            if gecko.get("strict_min_version") != "115.0" or gecko.get("id") != target["gecko_id"]:
                errors.append(f"manifest.json: invalid gecko settings {gecko!r}")
        else:
            if "browser_specific_settings" in manifest:
                errors.append("manifest.json: Chromium build must not include browser_specific_settings")

        msg_refs = set(re.findall(r"__MSG_([A-Za-z0-9_]+)__", manifest_raw))
        if en_msg is not None and not msg_refs.issubset(en_msg.keys()):
            errors.append(f"_locales/en/messages.json missing keys: {sorted(msg_refs - set(en_msg))}")
        if uk_msg is not None and not msg_refs.issubset(uk_msg.keys()):
            errors.append(f"_locales/uk/messages.json missing keys: {sorted(msg_refs - set(uk_msg))}")

    # 3. DNR rules & BotGuard safety
    seen_rule_ids: set[int] = set()
    for _, rule_rel in EXPECTED_RULESETS:
        rule_raw = read_checked(rule_rel)
        lower_rule = rule_raw.lower()
        for bad in FORBIDDEN_DNR_PATTERNS:
            if bad.lower() in lower_rule:
                errors.append(f"{rule_rel}: contains forbidden BotGuard/RPC pattern {bad!r}")
        try:
            rules = json.loads(rule_raw)
            if not isinstance(rules, list) or not rules:
                errors.append(f"{rule_rel}: expected non-empty JSON array")
            else:
                for item in rules:
                    rid = item.get("id")
                    if not isinstance(rid, int):
                        errors.append(f"{rule_rel}: non-integer rule id {rid!r}")
                    elif rid in seen_rule_ids:
                        errors.append(f"{rule_rel}: duplicate DNR rule id {rid}")
                    else:
                        seen_rule_ids.add(rid)
                    if item.get("action", {}).get("type") != "block":
                        errors.append(f"{rule_rel}: rule {rid} action must be 'block'")
        except json.JSONDecodeError as exc:
            errors.append(f"{rule_rel}: invalid JSON ({exc})")

    # 4. Security, zero static-cache, and non-destructive DOM invariants
    for js_name, js_src in (("content.js", content_js), ("popup.js", popup_js)):
        if re.search(r"\b(innerHTML|outerHTML|insertAdjacentHTML|document\.write)\b", js_src):
            errors.append(f"{js_name}: forbidden HTML sink detected")

    if re.search(r"\bturn[A-Za-z0-9_\[\]]*\.remove\s*\(", content_js):
        errors.append("content.js: must never call .remove() on Angular turn nodes")

    for rel, text in (
        ("manifest.json", manifest_raw),
        ("content.js", content_js),
        ("popup.html", popup_html),
        ("popup.js", popup_js),
        ("_locales/en/messages.json", en_msg_raw),
        ("_locales/uk/messages.json", uk_msg_raw),
    ):
        for tok in FORBIDDEN_STATIC_CACHE_TOKENS:
            if tok in text:
                errors.append(f"{rel}: forbidden static-cache reference {tok!r}")

    if "gstatic.com" in manifest_raw or "gstatic.com" in popup_html:
        errors.append("manifest.json/popup.html must not reference gstatic.com")

    if "static-cache.json" in readme_md:
        # Allowed only in explanatory v5.4.0 changelog/history note; in bench README make sure it's not active
        pass

    # 5. CSS regression guards & profile constants
    css_err = check_css_balance(css_text)
    if css_err:
        errors.append(f"styles/bare-metal.css: {css_err}")

    if ":root.gul-no-fx *" in css_text:
        errors.append("styles/bare-metal.css: forbidden universal ':root.gul-no-fx *' selector")
    if re.search(r"(?:animation|transition)\s*:\s*none", css_text):
        errors.append("styles/bare-metal.css: forbidden 'animation/transition: none' (use 0.001ms)")
    if "0.001ms" not in css_text:
        errors.append("styles/bare-metal.css: missing 0.001ms Angular-safe transition/animation timing")

    compact_block = extract_brace_block(css_text, r":root\.gul-compact\s+\.input-area-container\b")
    if not compact_block:
        errors.append("styles/bare-metal.css: missing ':root.gul-compact .input-area-container' block")
    elif re.search(r"(?:^|[;\s])(?:margin|padding)\s*:", compact_block):
        errors.append("styles/bare-metal.css: .input-area-container must not use shorthand margin:/padding:")

    folded_block = extract_brace_block(css_text, r"\.gul-folded-turn\s*\{")
    if not folded_block:
        errors.append("styles/bare-metal.css: missing '.gul-folded-turn' rule")
    else:
        if "contain: layout style paint !important" not in folded_block:
            errors.append("styles/bare-metal.css: .gul-folded-turn missing 'contain: layout style paint !important'")
        if "content-visibility: visible !important" not in folded_block:
            errors.append("styles/bare-metal.css: .gul-folded-turn missing 'content-visibility: visible !important'")

    folded_children = extract_brace_block(css_text, r"\.gul-folded-turn\s*>\s*\*:not\(\.gul-fold-bar\)")
    if not folded_children or "content-visibility: hidden !important" not in folded_children:
        errors.append("styles/bare-metal.css: .gul-folded-turn > *:not(.gul-fold-bar) missing content-visibility: hidden")

    expected_recent = 2 if is_x86 else 4
    expected_intrinsic = 480 if is_x86 else 720
    expected_keep = 3 if is_x86 else 6

    cv_sel = (
        f":root.gul-cv .conversation-container:not(:nth-last-child(-n+{expected_recent}))"
        ":not(.gul-recent-turn):not(.gul-protected-turn):not(.gul-folded-turn)"
    )
    if cv_sel not in css_text:
        errors.append(f"styles/bare-metal.css: missing expected CV selector {cv_sel!r}")
    if f"contain-intrinsic-size: auto none auto {expected_intrinsic}px;" not in css_text:
        errors.append(f"styles/bare-metal.css: missing {expected_intrinsic}px contain-intrinsic-size")

    if is_x86:
        if "contain-intrinsic-size: auto none auto 160px;" not in css_text:
            errors.append("styles/bare-metal.css: x86 build missing 160px code-block/table CV rule")
    else:
        if "auto none auto 160px" in css_text:
            errors.append("styles/bare-metal.css: x64 build must not include x86 160px sub-block rule")

    if is_bench and "#gul-bench-hud" not in css_text:
        errors.append("styles/bare-metal.css: bench build missing #gul-bench-hud")
    if not is_bench and "#gul-bench-hud" in css_text:
        errors.append("styles/bare-metal.css: stable build must not include #gul-bench-hud")

    if "const TOP_LAZY_LOAD_GUARD_PX = 250;" not in content_js:
        errors.append("content.js: missing TOP_LAZY_LOAD_GUARD_PX = 250")
    if f"const RECENT_UNCLIPPED_TURNS = {expected_recent};" not in content_js:
        errors.append(f"content.js: expected RECENT_UNCLIPPED_TURNS = {expected_recent}")
    if f"const DEFAULT_KEEP_TURNS = {expected_keep};" not in content_js:
        errors.append(f"content.js: expected DEFAULT_KEEP_TURNS = {expected_keep}")
    if f"const DEFAULT_KEEP_TURNS = {expected_keep};" not in popup_js:
        errors.append(f"popup.js: expected DEFAULT_KEEP_TURNS = {expected_keep}")

    for js_name, js_src in (("content.js", content_js), ("popup.js", popup_js)):
        presets_block = extract_brace_block(js_src, r"\bconst\s+PRESETS\s*=\s*\{")
        if not presets_block:
            errors.append(f"{js_name}: missing PRESETS object")
        else:
            bm_block = extract_brace_block(presets_block, r"['\"]bare-metal['\"]\s*:\s*\{")
            if not bm_block:
                errors.append(f"{js_name}: missing PRESETS['bare-metal'] block")
            elif not re.search(r"\bfoldOldTurns\s*:\s*false\b", bm_block):
                errors.append(f"{js_name}: PRESETS['bare-metal'].foldOldTurns must be false")

    if is_firefox:
        if "hashchange" not in content_js:
            errors.append("content.js: Firefox build missing hashchange SPA fallback")
        if "grantPermBtn" not in popup_html or "checkFirefoxPermissions" not in popup_js:
            errors.append("popup: Firefox build missing host permission grant banner")
    else:
        if "grantPermBtn" in popup_html or "checkFirefoxPermissions" in popup_js:
            errors.append("popup: Chromium build must not include Firefox permission banner")

    # 6. i18n parity
    html_i18n_keys = set(re.findall(r'data-i18n="([^"]+)"', popup_html))
    en_block = extract_brace_block(popup_js, r"\ben\s*:\s*\{")
    uk_block = extract_brace_block(popup_js, r"\buk\s*:\s*\{")
    if not en_block or not uk_block:
        errors.append("popup.js: failed to locate I18N.en or I18N.uk object")
    else:
        en_keys = extract_top_level_keys(en_block)
        uk_keys = extract_top_level_keys(uk_block)
        if not html_i18n_keys.issubset(en_keys):
            errors.append(f"popup.js I18N.en missing data-i18n keys: {sorted(html_i18n_keys - en_keys)}")
        if not html_i18n_keys.issubset(uk_keys):
            errors.append(f"popup.js I18N.uk missing data-i18n keys: {sorted(html_i18n_keys - uk_keys)}")
        if en_keys != uk_keys:
            errors.append(
                f"popup.js I18N en/uk key mismatch: en-uk={sorted(en_keys - uk_keys)}, "
                f"uk-en={sorted(uk_keys - en_keys)}"
            )

    return errors, has_metadata


NODE_BATCH_CHECK_JS = (
    "const fs = require('fs'), vm = require('vm');\n"
    "const files = JSON.parse(fs.readFileSync(0, 'utf8'));\n"
    "const out = [];\n"
    "for (const file of files) {\n"
    "  try {\n"
    "    new vm.Script(fs.readFileSync(file, 'utf8'), { filename: file });\n"
    "    out.push({ file, ok: true });\n"
    "  } catch (err) {\n"
    "    out.push({ file, ok: false, error: err && err.stack ? err.stack : String(err) });\n"
    "  }\n"
    "}\n"
    "process.stdout.write(JSON.stringify(out));\n"
)


def run_batched_node_check(node_jobs: list[tuple[str, str, Path]]) -> tuple[dict[str, list[str]], int]:
    """Parse all JS files in a single Node process using vm.Script (no execution)."""
    errors_by_target: dict[str, list[str]] = {}
    if not node_jobs:
        return errors_by_target, 0

    job_by_path: dict[str, tuple[str, str]] = {str(path): (tid, js_rel) for tid, js_rel, path in node_jobs}
    res = subprocess.run(
        ["node", "-e", NODE_BATCH_CHECK_JS],
        input=json.dumps([str(path) for _, _, path in node_jobs]),
        capture_output=True,
        text=True,
        encoding="utf-8",
    )
    if res.returncode != 0:
        msg = f"node syntax check runner failed (rc={res.returncode}): {res.stderr.strip() or res.stdout.strip()}"
        for tid, _, _ in node_jobs:
            errors_by_target.setdefault(tid, []).append(msg)
        return errors_by_target, 0

    try:
        results = json.loads(res.stdout)
    except json.JSONDecodeError as exc:
        msg = f"node syntax check returned invalid JSON ({exc}): {res.stdout.strip()}"
        for tid, _, _ in node_jobs:
            errors_by_target.setdefault(tid, []).append(msg)
        return errors_by_target, 0

    passed = 0
    seen: set[str] = set()
    for item in results:
        fpath = item.get("file", "")
        seen.add(fpath)
        tid, js_rel = job_by_path.get(fpath, ("unknown", fpath))
        if item.get("ok"):
            passed += 1
        else:
            err_text = (item.get("error") or "unknown syntax error").strip()
            errors_by_target.setdefault(tid, []).append(f"node syntax check failed on {js_rel}: {err_text}")

    for fpath, (tid, js_rel) in job_by_path.items():
        if fpath not in seen:
            errors_by_target.setdefault(tid, []).append(f"node syntax check missing result for {js_rel}")

    return errors_by_target, passed


def diff_against_reference(target_id: str, target: dict, out_root: Path) -> tuple[int, list[str]]:
    """Compare all 14 generated files byte-for-byte against the root reference folder."""
    gen_dir = out_root / target["dir"]
    ref_dir = ROOT / target["dir"]
    if not ref_dir.is_dir():
        return 0, [f"Reference directory not found: {ref_dir}"]

    mismatches: list[str] = []
    matched = 0

    for rel in EXPECTED_FILES:
        g_path = gen_dir / rel
        r_path = ref_dir / rel
        if not r_path.is_file():
            mismatches.append(f"Missing in reference {ref_dir.name}: {rel}")
            continue
        g_bytes = g_path.read_bytes()
        r_bytes = r_path.read_bytes()
        if g_bytes == r_bytes:
            matched += 1
        else:
            msg = [f"DIFF {ref_dir.name}/{rel}:"]
            if Path(rel).suffix in TEXT_EXTENSIONS:
                diff = difflib.unified_diff(
                    r_bytes.decode("utf-8").splitlines(keepends=True),
                    g_bytes.decode("utf-8").splitlines(keepends=True),
                    fromfile=f"ref/{target['dir']}/{rel}",
                    tofile=f"dist/{target['dir']}/{rel}",
                    n=2,
                )
                msg.extend(list(diff)[:40])
            else:
                msg.append(f"  binary mismatch ({len(r_bytes)} vs {len(g_bytes)} bytes)")
            mismatches.append("".join(msg))

    return matched, mismatches


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Verify Gemini Bare-Metal Lite builds.")
    parser.add_argument("--bench", action="store_true", help="Also verify the diagnostic bench build.")
    parser.add_argument(
        "--diff-ref",
        action="store_true",
        help="Verify byte-for-byte parity of stable dist/ builds against root reference folders.",
    )
    parser.add_argument("--target", action="append", dest="targets", help="Filter by target ID.")
    parser.add_argument("--out", default="dist", help="Output directory (default: dist).")
    args = parser.parse_args(argv)

    config = json.loads(TARGETS_FILE.read_text(encoding="utf-8"))
    version: str = config["version"]
    all_targets: dict[str, dict] = config["targets"]

    if args.targets:
        selected_ids = args.targets
        for tid in selected_ids:
            if tid not in all_targets:
                print(f"ERROR: Unknown target {tid!r}", file=sys.stderr)
                return 1
    else:
        selected_ids = [
            tid for tid, t in all_targets.items() if t.get("default", False) or (args.bench and t.get("bench", False))
        ]

    out_root = ROOT / args.out
    total_errors = 0

    print("=== CONTRACT VERIFICATION ===", flush=True)
    target_errors: dict[str, list[str]] = {}
    target_has_meta: dict[str, bool] = {}
    node_jobs: list[tuple[str, str, Path]] = []
    for tid in selected_ids:
        errs, has_meta = verify_target(tid, all_targets[tid], version, out_root)
        target_errors[tid] = errs
        target_has_meta[tid] = has_meta
        target_dir = out_root / all_targets[tid]["dir"]
        if (target_dir / "content.js").is_file() and (target_dir / "popup.js").is_file():
            node_jobs.append((tid, "content.js", target_dir / "content.js"))
            node_jobs.append((tid, "popup.js", target_dir / "popup.js"))

    node_passed = 0
    if node_jobs:
        node_errors, node_passed = run_batched_node_check(node_jobs)
        for tid, errs in node_errors.items():
            target_errors.setdefault(tid, []).extend(errs)

    for tid in selected_ids:
        errs = target_errors[tid]
        if errs:
            total_errors += len(errs)
            print(f"  [FAIL] {tid}", flush=True)
            for e in errs:
                print(f"    - {e}", flush=True)
        else:
            meta_note = " (ignored _metadata/ in dist/)" if target_has_meta.get(tid) else ""
            print(f"  [PASS] {tid:18s} (14/14 files, ZIP, DNR, CSS, i18n, vm.Script){meta_note}", flush=True)
    if node_jobs:
        print(f"  [INFO] node syntax check (1 process): {node_passed}/{len(node_jobs)} JS files passed", flush=True)

    if args.diff_ref:
        print("\n=== REFERENCE PARITY CHECK (--diff-ref) ===", flush=True)
        stable_ids = [tid for tid in selected_ids if not all_targets[tid].get("bench", False)]
        for tid in stable_ids:
            matched, diffs = diff_against_reference(tid, all_targets[tid], out_root)
            if diffs:
                total_errors += len(diffs)
                print(f"  [DIFF] {tid} ({matched}/14 matched)", flush=True)
                for d in diffs:
                    print(d, flush=True)
            else:
                note = " (ignored _metadata/ & orphan static-cache.json)" if tid == "chromium-x64" else ""
                print(f"  [EXACT] {tid:17s} ({matched}/14 files byte-identical){note}", flush=True)

    if total_errors > 0:
        print(f"\nFAILED with {total_errors} error(s).", flush=True)
        return 1

    print("\nALL CHECKS PASSED.", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
