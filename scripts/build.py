#!/usr/bin/env python3
"""Single-source build pipeline for Gemini Bare-Metal Lite (Python 3 stdlib only)."""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TARGETS_FILE = ROOT / "targets.json"
COMMON_DIR = ROOT / "src" / "common"
TEMPLATES_DIR = ROOT / "src" / "templates"
BENCH_DIR = ROOT / "src" / "bench"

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

FIXED_ZIP_TIME = (2026, 1, 1, 0, 0, 0)

IF_RE = re.compile(r"^\s*(?:/\*|<!--)\s*@IF:([A-Z0-9_]+)\s*(?:\*/|-->)\s*$")
ELSE_RE = re.compile(r"^\s*(?:/\*|<!--)\s*@ELSE\s*(?:\*/|-->)\s*$")
ENDIF_RE = re.compile(r"^\s*(?:/\*|<!--)\s*@ENDIF\s*(?:\*/|-->)\s*$")
BENCH_RE = re.compile(r"^\s*/\*\s*@BENCH:([A-Z0-9_]+)\s*\*/\s*$")
TOKEN_RE = re.compile(r"\{\{([A-Z0-9_]+)\}\}")
LEFTOVER_RE = re.compile(r"(\{\{[A-Z0-9_]+\}\}|@(?:IF|ELSE|ENDIF|BENCH)\b)")


def read_text(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def write_text(path: Path, content: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(content)


def load_bench_hooks() -> dict[str, str]:
    boot_code = read_text(BENCH_DIR / "bench-boot.js").rstrip("\n")
    engine_code = read_text(BENCH_DIR / "bench-engine.js").strip("\n")
    messages_code = read_text(BENCH_DIR / "bench-messages.js").rstrip("\n")
    css_code = read_text(BENCH_DIR / "bench.css").rstrip("\n")
    return {
        "BOOT": "\n" + boot_code + "\n",
        "GUARD_DOM_PASS": "    if (typeof benchRunning !== 'undefined' && benchRunning && !forceFolding) return;\n",
        "MARK_FIRST_DOM_PASS": "    if (coldStartState.firstDomPassMs === null) coldStartState.firstDomPassMs = Number(performance.now().toFixed(1));\n",
        "GUARD_SCHEDULE": "    if (typeof benchRunning !== 'undefined' && benchRunning) return;\n",
        "GUARD_POST_SCROLL": "      if (typeof benchRunning !== 'undefined' && benchRunning) return;\n",
        "ENGINE": "\n" + engine_code + "\n",
        "MESSAGES": messages_code + "\n",
        "CSS": "\n" + css_code + "\n",
    }


def render_template(
    raw_text: str,
    flags: dict[str, bool],
    tokens: dict[str, str],
    is_bench: bool,
    bench_hooks: dict[str, str],
    source_label: str,
) -> str:
    """Process @IF/@ELSE/@ENDIF conditionals, @BENCH hooks, and {{TOKEN}} placeholders."""
    out_lines: list[str] = []
    # Stack entries: [branch_active, else_seen]
    stack: list[list[bool]] = []

    def all_active() -> bool:
        return all(entry[0] for entry in stack)

    for lineno, line in enumerate(raw_text.splitlines(keepends=True), 1):
        m_if = IF_RE.match(line)
        if m_if:
            flag_name = m_if.group(1)
            if flag_name not in flags:
                raise ValueError(f"{source_label}:{lineno}: unknown @IF flag {flag_name!r}")
            stack.append([bool(flags[flag_name]), False])
            continue

        if ELSE_RE.match(line):
            if not stack:
                raise ValueError(f"{source_label}:{lineno}: unmatched @ELSE")
            if stack[-1][1]:
                raise ValueError(f"{source_label}:{lineno}: duplicate @ELSE")
            stack[-1][0] = not stack[-1][0]
            stack[-1][1] = True
            continue

        if ENDIF_RE.match(line):
            if not stack:
                raise ValueError(f"{source_label}:{lineno}: unmatched @ENDIF")
            stack.pop()
            continue

        if not all_active():
            continue

        m_bench = BENCH_RE.match(line)
        if m_bench:
            hook_name = m_bench.group(1)
            if hook_name not in bench_hooks:
                raise ValueError(f"{source_label}:{lineno}: unknown @BENCH hook {hook_name!r}")
            if is_bench:
                out_lines.append(bench_hooks[hook_name])
            continue

        out_lines.append(line)

    if stack:
        raise ValueError(f"{source_label}: unclosed @IF block(s) at EOF")

    rendered = "".join(out_lines)

    def replace_token(match: re.Match[str]) -> str:
        key = match.group(1)
        if key not in tokens:
            raise ValueError(f"{source_label}: missing token {{{{{key}}}}}")
        return str(tokens[key])

    rendered = TOKEN_RE.sub(replace_token, rendered)

    leftover = LEFTOVER_RE.search(rendered)
    if leftover:
        raise ValueError(f"{source_label}: unprocessed marker {leftover.group(1)!r} remained")

    return rendered


def build_manifest(version: str, target: dict) -> str:
    raw = read_text(TEMPLATES_DIR / "manifest.base.json")
    rendered = render_template(
        raw,
        flags={},
        tokens={"VERSION": version},
        is_bench=False,
        bench_hooks={},
        source_label="manifest.base.json",
    )
    manifest = json.loads(rendered)

    if target["engine"] == "firefox":
        manifest["browser_specific_settings"] = {
            "gecko": {
                "id": target["gecko_id"],
                "strict_min_version": "115.0",
            }
        }

    if target.get("version_name"):
        manifest["version_name"] = target["version_name"]

    return json.dumps(manifest, indent=2, ensure_ascii=False) + "\n"


def prune_stale_files(target_dir: Path) -> None:
    """Remove stale generated files without descending into browser-generated _metadata/."""
    if not target_dir.exists():
        return
    expected_set = set(EXPECTED_FILES)
    for root, dirnames, filenames in os.walk(target_dir, topdown=True):
        dirnames[:] = [d for d in dirnames if d != "_metadata"]
        root_path = Path(root)
        for fname in filenames:
            fpath = root_path / fname
            rel = fpath.relative_to(target_dir).as_posix()
            if rel not in expected_set:
                fpath.unlink()
    for root, dirnames, _ in os.walk(target_dir, topdown=False):
        root_path = Path(root)
        rel_root = root_path.relative_to(target_dir).as_posix()
        if rel_root == "_metadata" or rel_root.startswith("_metadata/"):
            continue
        for dname in dirnames:
            if dname == "_metadata":
                continue
            dpath = root_path / dname
            try:
                dpath.rmdir()
            except OSError:
                pass


def write_deterministic_zip(source_dir: Path, zip_path: Path) -> int:
    zip_path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for rel in EXPECTED_FILES:
            src = source_dir / rel
            if not src.is_file():
                raise FileNotFoundError(f"Missing expected file for ZIP: {src}")
            info = zipfile.ZipInfo(rel, date_time=FIXED_ZIP_TIME)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            zf.writestr(info, src.read_bytes())
    return zip_path.stat().st_size


def build_target(
    target_id: str,
    target: dict,
    version: str,
    out_root: Path,
    bench_hooks: dict[str, str],
) -> tuple[Path, Path, int]:
    is_bench = bool(target.get("bench", False))
    flags = {
        "FIREFOX": target["engine"] == "firefox",
        "CHROMIUM": target["engine"] == "chromium",
        "X86": target["arch"] == "x86",
        "X64": target["arch"] == "x64",
        "BENCH": is_bench,
    }
    tokens = {"VERSION": version, **target["tokens"]}

    target_dir = out_root / target["dir"]
    target_dir.mkdir(parents=True, exist_ok=True)
    prune_stale_files(target_dir)

    # 1. Shared binary & DNR rule assets
    for rel in (
        "icons/icon16.png",
        "icons/icon48.png",
        "icons/icon128.png",
        "rules/telemetry.json",
        "rules/webfonts.json",
        "rules/decor.json",
    ):
        dest = target_dir / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(COMMON_DIR / rel, dest)

    # 2. Manifest
    write_text(target_dir / "manifest.json", build_manifest(version, target))

    # 3. Rendered templates
    template_map: list[tuple[Path, str]] = [
        (TEMPLATES_DIR / "messages.en.json", "_locales/en/messages.json"),
        (TEMPLATES_DIR / "messages.uk.json", "_locales/uk/messages.json"),
        (TEMPLATES_DIR / "bare-metal.css", "styles/bare-metal.css"),
        (TEMPLATES_DIR / "content.js", "content.js"),
        (
            (BENCH_DIR / "popup.html") if is_bench else (TEMPLATES_DIR / "popup.html"),
            "popup.html",
        ),
        (
            (BENCH_DIR / "popup.js") if is_bench else (TEMPLATES_DIR / "popup.js"),
            "popup.js",
        ),
        (
            (BENCH_DIR / "README.ext.md") if is_bench else (TEMPLATES_DIR / "README.ext.md"),
            "README.md",
        ),
    ]

    for src_path, dest_rel in template_map:
        rendered = render_template(
            read_text(src_path),
            flags=flags,
            tokens=tokens,
            is_bench=is_bench,
            bench_hooks=bench_hooks,
            source_label=f"{target_id}:{src_path.name}",
        )
        write_text(target_dir / dest_rel, rendered)

    # 4. Pack deterministic ZIP from explicit 14-file whitelist
    zip_name = target["zip"].format(version=version)
    zip_path = out_root / zip_name
    zip_bytes = write_deterministic_zip(target_dir, zip_path)
    return target_dir, zip_path, zip_bytes


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Build Gemini Bare-Metal Lite extensions.")
    parser.add_argument("--bench", action="store_true", help="Include the diagnostic bench build.")
    parser.add_argument(
        "--target",
        action="append",
        dest="targets",
        help="Build only the specified target ID (repeatable).",
    )
    parser.add_argument("--out", default="dist", help="Output directory (default: dist).")
    args = parser.parse_args(argv)

    config = json.loads(read_text(TARGETS_FILE))
    version: str = config["version"]
    all_targets: dict[str, dict] = config["targets"]

    if args.targets:
        selected_ids = args.targets
        for tid in selected_ids:
            if tid not in all_targets:
                print(f"ERROR: Unknown target {tid!r}. Available: {', '.join(all_targets)}", file=sys.stderr)
                return 1
    else:
        selected_ids = [
            tid for tid, t in all_targets.items() if t.get("default", False) or (args.bench and t.get("bench", False))
        ]

    out_root = ROOT / args.out
    out_root.mkdir(parents=True, exist_ok=True)
    bench_hooks = load_bench_hooks()

    print(f"Building Gemini Bare-Metal Lite v{version} -> {out_root.relative_to(ROOT)}/", flush=True)
    for tid in selected_ids:
        t_dir, z_path, z_bytes = build_target(tid, all_targets[tid], version, out_root, bench_hooks)
        print(
            f"  [OK] {tid:18s} | 14 files | dir: {t_dir.name:33s} | zip: {z_path.name} ({z_bytes / 1024:.2f} KB)",
            flush=True,
        )

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
