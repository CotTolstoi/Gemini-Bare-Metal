#!/usr/bin/env python3
"""Chrome DevTools Performance Trace analyzer for Gemini Bare-Metal Lite (stdlib only)."""

from __future__ import annotations

import argparse
import gzip
import json
import math
import sys
from collections import defaultdict
from pathlib import Path

PHASE_MAP: dict[str, str] = {
    # Scripting
    "EvaluateScript": "Scripting",
    "v8.compile": "Scripting",
    "FunctionCall": "Scripting",
    "FireAnimationFrame": "Scripting",
    "EventDispatch": "Scripting",
    "TimerFire": "Scripting",
    "RunMicrotasks": "Scripting",
    "XHRReadyStateChange": "Scripting",
    "XHRLoad": "Scripting",
    # Recalculate Style
    "UpdateLayoutTree": "Recalculate Style",
    "RecalculateStyles": "Recalculate Style",
    # Layout
    "Layout": "Layout",
    # Pre-Paint / Paint / Layerize / Commit
    "PrePaint": "Paint / Layer / Commit",
    "Paint": "Paint / Layer / Commit",
    "Layerize": "Paint / Layer / Commit",
    "UpdateLayerTree": "Paint / Layer / Commit",
    "CompositeLayers": "Paint / Layer / Commit",
    "Commit": "Paint / Layer / Commit",
    "RasterTask": "Paint / Layer / Commit",
    # GC
    "MinorGC": "GC",
    "MajorGC": "GC",
    "V8.GCScavenger": "GC",
    "V8.GCMarkCompactor": "GC",
}

PHASE_ORDER = [
    "Scripting",
    "Recalculate Style",
    "Layout",
    "Paint / Layer / Commit",
    "GC",
]


def load_trace_events(path: Path) -> list[dict]:
    if path.suffix == ".gz":
        with gzip.open(path, "rt", encoding="utf-8") as fh:
            data = json.load(fh)
    else:
        with open(path, "r", encoding="utf-8") as fh:
            data = json.load(fh)

    if isinstance(data, dict) and isinstance(data.get("traceEvents"), list):
        return data["traceEvents"]
    if isinstance(data, list):
        return data
    raise ValueError(f"Unsupported trace JSON structure in {path}")


def percentile(sorted_vals: list[float], pct: float) -> float:
    if not sorted_vals:
        return 0.0
    if len(sorted_vals) == 1:
        return sorted_vals[0]
    idx = (len(sorted_vals) - 1) * (pct / 100.0)
    lo = math.floor(idx)
    hi = math.ceil(idx)
    if lo == hi:
        return sorted_vals[lo]
    frac = idx - lo
    return sorted_vals[lo] * (1.0 - frac) + sorted_vals[hi] * frac


def select_renderer_main(events: list[dict]) -> tuple[int | None, int | None]:
    main_threads: set[tuple[int, int]] = set()
    dur_by_thread: dict[tuple[int, int], float] = defaultdict(float)
    layout_dur_by_thread: dict[tuple[int, int], float] = defaultdict(float)

    for ev in events:
        pid = ev.get("pid")
        tid = ev.get("tid")
        if pid is None or tid is None:
            continue
        if ev.get("ph") == "M" and ev.get("name") == "thread_name":
            if ev.get("args", {}).get("name") == "CrRendererMain":
                main_threads.add((pid, tid))
        elif ev.get("ph") == "X":
            dur = float(ev.get("dur") or 0.0)
            key = (pid, tid)
            dur_by_thread[key] += dur
            if ev.get("name") in ("UpdateLayoutTree", "Layout", "FireAnimationFrame"):
                layout_dur_by_thread[key] += dur

    if main_threads:
        return max(main_threads, key=lambda k: dur_by_thread.get(k, 0.0))
    if layout_dur_by_thread:
        return max(layout_dur_by_thread, key=lambda k: layout_dur_by_thread[k])
    if dur_by_thread:
        return max(dur_by_thread, key=lambda k: dur_by_thread[k])
    return None, None


def compute_main_thread_phases(main_x_events: list[dict]) -> dict[str, dict[str, float | int]]:
    """Compute inclusive & exclusive self-time (ms) per phase on CrRendererMain."""
    stats: dict[str, dict[str, float | int]] = {
        p: {"count": 0, "inclusive_us": 0.0, "self_us": 0.0} for p in PHASE_ORDER
    }

    sorted_evs = sorted(
        main_x_events,
        key=lambda e: (float(e.get("ts") or 0.0), -float(e.get("dur") or 0.0)),
    )
    # Stack items: [end_ts, child_us, phase_or_none]
    stack: list[list] = []

    def pop_until(ts_now: float) -> None:
        while stack and stack[-1][0] <= ts_now:
            end_ts, child_us, phase, dur_us = stack.pop()
            if phase is not None:
                stats[phase]["self_us"] += max(0.0, dur_us - child_us)

    for ev in sorted_evs:
        ts = float(ev.get("ts") or 0.0)
        dur = float(ev.get("dur") or 0.0)
        if dur <= 0:
            continue
        pop_until(ts)
        end_ts = ts + dur
        if stack:
            parent_end = stack[-1][0]
            overlap = max(0.0, min(end_ts, parent_end) - ts)
            stack[-1][1] += overlap

        phase = PHASE_MAP.get(ev.get("name", ""))
        if phase is not None:
            stats[phase]["count"] += 1
            stats[phase]["inclusive_us"] += dur
        stack.append([end_ts, 0.0, phase, dur])

    pop_until(float("inf"))

    return {
        p: {
            "count": int(v["count"]),
            "inclusive_ms": float(v["inclusive_us"]) / 1000.0,
            "self_ms": float(v["self_us"]) / 1000.0,
        }
        for p, v in stats.items()
    }


def extract_top_style_layout(main_x_events: list[dict], min_ts: float, limit: int = 10) -> list[dict]:
    items = [ev for ev in main_x_events if ev.get("name") in ("UpdateLayoutTree", "Layout")]
    items.sort(key=lambda e: float(e.get("dur") or 0.0), reverse=True)
    out: list[dict] = []
    for ev in items[:limit]:
        args = ev.get("args") or {}
        begin_data = args.get("beginData") if isinstance(args.get("beginData"), dict) else {}
        elem_cnt = args.get("elementCount")
        dirty_objs = begin_data.get("dirtyObjects", args.get("dirtyObjects"))
        total_objs = begin_data.get("totalObjects", args.get("totalObjects"))
        out.append(
            {
                "name": ev.get("name", ""),
                "dur_ms": float(ev.get("dur") or 0.0) / 1000.0,
                "start_ms": (float(ev.get("ts") or 0.0) - min_ts) / 1000.0,
                "element_count": elem_cnt,
                "dirty_objects": dirty_objs,
                "total_objects": total_objs,
            }
        )
    return out


def extract_selector_stats(events: list[dict]) -> dict:
    agg: dict[str, dict[str, float | int | str]] = {}
    event_count = 0

    for ev in events:
        if ev.get("name") != "SelectorStats":
            continue
        event_count += 1
        args = ev.get("args") or {}
        ss = args.get("selector_stats") if isinstance(args.get("selector_stats"), dict) else args
        timings = ss.get("selector_timings") if isinstance(ss, dict) else None
        if not isinstance(timings, list):
            continue
        for row in timings:
            if not isinstance(row, dict):
                continue
            sel = str(row.get("selector") or "").strip()
            if not sel:
                continue
            elapsed_us = float(row.get("elapsed (us)", row.get("elapsed_us", 0.0)) or 0.0)
            attempts = int(row.get("match_attempts", 0) or 0)
            matches = int(row.get("match_count", 0) or 0)
            fast_reject = int(row.get("fast_reject_count", 0) or 0)
            source = "bare-metal.css" if (".gul-" in sel or "#gul-" in sel) else "Gemini"
            if sel not in agg:
                agg[sel] = {
                    "selector": sel,
                    "source": source,
                    "elapsed_us": 0.0,
                    "match_attempts": 0,
                    "match_count": 0,
                    "fast_reject_count": 0,
                }
            agg[sel]["elapsed_us"] += elapsed_us
            agg[sel]["match_attempts"] += attempts
            agg[sel]["match_count"] += matches
            agg[sel]["fast_reject_count"] += fast_reject

    rows = sorted(agg.values(), key=lambda r: float(r["elapsed_us"]), reverse=True)
    total_us = sum(float(r["elapsed_us"]) for r in rows)
    bm_us = sum(float(r["elapsed_us"]) for r in rows if r["source"] == "bare-metal.css")
    gem_us = total_us - bm_us
    return {
        "event_count": event_count,
        "unique_selectors": len(rows),
        "total_us": total_us,
        "bare_metal_us": bm_us,
        "gemini_us": gem_us,
        "top15": rows[:15],
    }


def extract_frame_stats(events: list[dict], main_pid: int | None, main_tid: int | None) -> dict:
    bmf_durs_ms: list[float] = []
    bmf_ts: list[float] = []
    draw_ts: list[float] = []
    dropped_count = 0
    frame_seq_count = 0

    for ev in events:
        name = ev.get("name")
        ph = ev.get("ph")
        pid = ev.get("pid")
        tid = ev.get("tid")

        if name == "BeginMainFrame":
            if main_pid is None or (pid == main_pid and tid == main_tid):
                ts = float(ev.get("ts") or 0.0)
                bmf_ts.append(ts)
                if ph == "X" and ev.get("dur") is not None:
                    bmf_durs_ms.append(float(ev["dur"]) / 1000.0)
        elif name == "DrawFrame":
            if main_pid is None or pid == main_pid:
                draw_ts.append(float(ev.get("ts") or 0.0))
        elif name == "DroppedFrame":
            if main_pid is None or pid == main_pid:
                dropped_count += 1
        elif name == "FrameSeqTracker" and ph == "X":
            frame_seq_count += 1

    bmf_ts.sort()
    draw_ts.sort()
    interval_source = draw_ts if len(draw_ts) >= 2 else bmf_ts
    intervals_ms = sorted(
        (interval_source[i] - interval_source[i - 1]) / 1000.0
        for i in range(1, len(interval_source))
        if interval_source[i] > interval_source[i - 1]
    )
    durs_sorted = sorted(bmf_durs_ms)

    def summarize(vals: list[float]) -> dict[str, float | int]:
        if not vals:
            return {"count": 0, "median": 0.0, "p95": 0.0, "p99": 0.0, "max": 0.0}
        return {
            "count": len(vals),
            "median": percentile(vals, 50.0),
            "p95": percentile(vals, 95.0),
            "p99": percentile(vals, 99.0),
            "max": vals[-1],
        }

    dur_summary = summarize(durs_sorted)
    int_summary = summarize(intervals_ms)
    est_fps = (1000.0 / int_summary["median"]) if int_summary["median"] > 0 else 0.0

    return {
        "begin_main_frame_count": len(bmf_ts),
        "draw_frame_count": len(draw_ts),
        "dropped_frame_count": dropped_count,
        "frame_seq_count": frame_seq_count,
        "bmf_dur_ms": dur_summary,
        "interval_ms": int_summary,
        "est_fps": est_fps,
    }


def analyze_trace(path: Path) -> dict:
    events = load_trace_events(path)
    main_pid, main_tid = select_renderer_main(events)
    all_ts = [float(e["ts"]) for e in events if e.get("ts") is not None]
    min_ts = min(all_ts) if all_ts else 0.0
    max_ts = max(all_ts) if all_ts else 0.0

    main_x_events = [
        ev
        for ev in events
        if ev.get("ph") == "X" and ev.get("pid") == main_pid and ev.get("tid") == main_tid
    ]

    phases = compute_main_thread_phases(main_x_events)
    top_style_layout = extract_top_style_layout(main_x_events, min_ts, limit=10)
    selector_stats = extract_selector_stats(events)
    frame_stats = extract_frame_stats(events, main_pid, main_tid)

    ult_all = [float(e.get("dur") or 0.0) / 1000.0 for e in main_x_events if e.get("name") == "UpdateLayoutTree"]
    lay_all = [float(e.get("dur") or 0.0) / 1000.0 for e in main_x_events if e.get("name") == "Layout"]

    return {
        "path": str(path),
        "name": path.name,
        "total_events": len(events),
        "trace_duration_ms": max(0.0, (max_ts - min_ts) / 1000.0),
        "main_pid": main_pid,
        "main_tid": main_tid,
        "phases": phases,
        "top_style_layout": top_style_layout,
        "ult_max_ms": max(ult_all) if ult_all else 0.0,
        "layout_max_ms": max(lay_all) if lay_all else 0.0,
        "selector_stats": selector_stats,
        "frame_stats": frame_stats,
    }


def fmt_opt(val) -> str:
    return "—" if val is None else str(val)


def render_single_report(rep: dict) -> str:
    lines: list[str] = []
    lines.append(f"## Trace Analysis: `{rep['name']}`")
    lines.append(
        f"- **Events:** {rep['total_events']} | **Trace Span:** {rep['trace_duration_ms']:.1f} ms | "
        f"**`CrRendererMain`:** pid={rep['main_pid']}, tid={rep['main_tid']}"
    )
    lines.append("")

    # 1. Main-thread phases
    lines.append("### 1. `CrRendererMain` Phase Breakdown")
    lines.append("")
    lines.append("| Phase | Count | Self Time (ms) | Inclusive Time (ms) |")
    lines.append("|---|---:|---:|---:|")
    for p in PHASE_ORDER:
        row = rep["phases"][p]
        lines.append(f"| {p} | {row['count']} | {row['self_ms']:.2f} | {row['inclusive_ms']:.2f} |")
    lines.append("")

    # 2. Top-10 UpdateLayoutTree / Layout
    lines.append("### 2. Top-10 Heaviest `UpdateLayoutTree` & `Layout` Events")
    lines.append("")
    if rep["top_style_layout"]:
        lines.append("| # | Event | Dur (ms) | Start (+ms) | `elementCount` | `dirtyObjects` | `totalObjects` |")
        lines.append("|---:|---|---:|---:|---:|---:|---:|")
        for idx, ev in enumerate(rep["top_style_layout"], 1):
            lines.append(
                f"| {idx} | `{ev['name']}` | {ev['dur_ms']:.2f} | {ev['start_ms']:.1f} | "
                f"{fmt_opt(ev['element_count'])} | {fmt_opt(ev['dirty_objects'])} | {fmt_opt(ev['total_objects'])} |"
            )
    else:
        lines.append("_No `UpdateLayoutTree` or `Layout` events found on `CrRendererMain`._")
    lines.append("")

    # 3. SelectorStats
    ss = rep["selector_stats"]
    lines.append("### 3. CSS `SelectorStats` (Top-15 by Total `elapsed`)")
    lines.append("")
    if ss["top15"]:
        lines.append(
            f"- **SelectorStats events:** {ss['event_count']} | **Unique selectors:** {ss['unique_selectors']} | "
            f"**Total:** {ss['total_us'] / 1000.0:.2f} ms (`bare-metal.css`: {ss['bare_metal_us'] / 1000.0:.2f} ms, "
            f"`Gemini`: {ss['gemini_us'] / 1000.0:.2f} ms)"
        )
        lines.append("")
        lines.append("| # | Source | Total (ms) | Total (us) | Attempts | Matches | Fast Reject | Selector |")
        lines.append("|---:|---|---:|---:|---:|---:|---:|---|")
        for idx, row in enumerate(ss["top15"], 1):
            sel_esc = row["selector"].replace("|", "\\|")
            if len(sel_esc) > 90:
                sel_esc = sel_esc[:87] + "..."
            lines.append(
                f"| {idx} | `{row['source']}` | {row['elapsed_us'] / 1000.0:.3f} | {row['elapsed_us']:.0f} | "
                f"{row['match_attempts']} | {row['match_count']} | {row['fast_reject_count']} | `{sel_esc}` |"
            )
    else:
        lines.append("_No `SelectorStats` events found (enable **CSS selector stats** in DevTools Performance settings)._")
    lines.append("")

    # 4. Frames
    fs = rep["frame_stats"]
    lines.append("### 4. Frame Distribution")
    lines.append("")
    lines.append(
        f"- **BeginMainFrame:** {fs['begin_main_frame_count']} | **DrawFrame:** {fs['draw_frame_count']} | "
        f"**DroppedFrame:** {fs['dropped_frame_count']} | **Est. FPS (median interval):** {fs['est_fps']:.1f}"
    )
    bmf = fs["bmf_dur_ms"]
    iv = fs["interval_ms"]
    lines.append("")
    lines.append("| Series | Count | Median (ms) | P95 (ms) | P99 (ms) | Max (ms) |")
    lines.append("|---|---:|---:|---:|---:|---:|")
    lines.append(
        f"| `BeginMainFrame` duration | {bmf['count']} | {bmf['median']:.2f} | {bmf['p95']:.2f} | {bmf['p99']:.2f} | {bmf['max']:.2f} |"
    )
    lines.append(
        f"| Frame interval (`DrawFrame`/`BeginMainFrame`) | {iv['count']} | {iv['median']:.2f} | {iv['p95']:.2f} | {iv['p99']:.2f} | {iv['max']:.2f} |"
    )
    lines.append("")
    return "\n".join(lines)


def fmt_delta(base_val: float, cand_val: float, decimals: int = 2) -> tuple[str, str]:
    delta = cand_val - base_val
    sign = "+" if delta > 0 else ""
    delta_str = f"{sign}{delta:.{decimals}f}"
    if base_val == 0:
        pct_str = "—"
    else:
        pct = (delta / base_val) * 100.0
        psign = "+" if pct > 0 else ""
        pct_str = f"{psign}{pct:.1f}%"
    return delta_str, pct_str


def render_comparison(base: dict, cand: dict) -> str:
    lines: list[str] = []
    lines.append(f"## Comparison: `{base['name']}` (Baseline) vs `{cand['name']}` (Candidate)")
    lines.append("")
    lines.append(f"| Metric | `{base['name']}` | `{cand['name']}` | Delta | Delta % |")
    lines.append("|---|---:|---:|---:|---:|")

    rows: list[tuple[str, float, float, int]] = []
    for p in PHASE_ORDER:
        rows.append((f"{p} (Self ms)", base["phases"][p]["self_ms"], cand["phases"][p]["self_ms"], 2))
    for p in PHASE_ORDER:
        rows.append((f"{p} (Inclusive ms)", base["phases"][p]["inclusive_ms"], cand["phases"][p]["inclusive_ms"], 2))

    rows.extend(
        [
            ("Max `UpdateLayoutTree` (ms)", base["ult_max_ms"], cand["ult_max_ms"], 2),
            ("Max `Layout` (ms)", base["layout_max_ms"], cand["layout_max_ms"], 2),
            (
                "`SelectorStats` Total (ms)",
                base["selector_stats"]["total_us"] / 1000.0,
                cand["selector_stats"]["total_us"] / 1000.0,
                3,
            ),
            (
                "`SelectorStats` `bare-metal.css` (ms)",
                base["selector_stats"]["bare_metal_us"] / 1000.0,
                cand["selector_stats"]["bare_metal_us"] / 1000.0,
                3,
            ),
            (
                "`BeginMainFrame` Median (ms)",
                float(base["frame_stats"]["bmf_dur_ms"]["median"]),
                float(cand["frame_stats"]["bmf_dur_ms"]["median"]),
                2,
            ),
            (
                "`BeginMainFrame` P95 (ms)",
                float(base["frame_stats"]["bmf_dur_ms"]["p95"]),
                float(cand["frame_stats"]["bmf_dur_ms"]["p95"]),
                2,
            ),
            (
                "`BeginMainFrame` P99 (ms)",
                float(base["frame_stats"]["bmf_dur_ms"]["p99"]),
                float(cand["frame_stats"]["bmf_dur_ms"]["p99"]),
                2,
            ),
            (
                "`BeginMainFrame` Max (ms)",
                float(base["frame_stats"]["bmf_dur_ms"]["max"]),
                float(cand["frame_stats"]["bmf_dur_ms"]["max"]),
                2,
            ),
            (
                "Frame Interval Median (ms)",
                float(base["frame_stats"]["interval_ms"]["median"]),
                float(cand["frame_stats"]["interval_ms"]["median"]),
                2,
            ),
            (
                "Frame Interval P95 (ms)",
                float(base["frame_stats"]["interval_ms"]["p95"]),
                float(cand["frame_stats"]["interval_ms"]["p95"]),
                2,
            ),
            (
                "Est. FPS (median interval)",
                float(base["frame_stats"]["est_fps"]),
                float(cand["frame_stats"]["est_fps"]),
                1,
            ),
            (
                "Dropped Frames",
                float(base["frame_stats"]["dropped_frame_count"]),
                float(cand["frame_stats"]["dropped_frame_count"]),
                0,
            ),
        ]
    )

    for label, bv, cv, dec in rows:
        d_str, p_str = fmt_delta(bv, cv, dec)
        lines.append(f"| {label} | {bv:.{dec}f} | {cv:.{dec}f} | {d_str} | {p_str} |")

    lines.append("")
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Analyze Chrome DevTools Performance Trace JSON (.json / .json.gz).")
    parser.add_argument(
        "traces",
        nargs="+",
        help="One trace file, or two trace files when using --compare <baseline> <candidate>.",
    )
    parser.add_argument(
        "--compare",
        action="store_true",
        help="Compare two traces side-by-side (<baseline> <candidate>).",
    )
    args = parser.parse_args(argv)

    paths = [Path(p) for p in args.traces]
    for p in paths:
        if not p.is_file():
            print(f"ERROR: Trace file not found: {p}", file=sys.stderr)
            return 1

    if args.compare:
        if len(paths) != 2:
            print("ERROR: --compare requires exactly 2 trace files: <baseline> <candidate>.", file=sys.stderr)
            return 1
        base_rep = analyze_trace(paths[0])
        cand_rep = analyze_trace(paths[1])
        print(render_single_report(base_rep))
        print(render_single_report(cand_rep))
        print(render_comparison(base_rep, cand_rep))
        return 0

    if len(paths) == 2:
        # Convenience: also compare if two positional traces are passed without --compare
        base_rep = analyze_trace(paths[0])
        cand_rep = analyze_trace(paths[1])
        print(render_single_report(base_rep))
        print(render_single_report(cand_rep))
        print(render_comparison(base_rep, cand_rep))
        return 0

    if len(paths) != 1:
        print("ERROR: Pass 1 trace file, or 2 trace files with --compare.", file=sys.stderr)
        return 1

    rep = analyze_trace(paths[0])
    print(render_single_report(rep))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
