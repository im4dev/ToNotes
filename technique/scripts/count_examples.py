#!/usr/bin/env python3
"""Count examples per technique and per source, and flag Phase 1 risks.

Implements Phase 1 Section 4:
  1. Count examples and duration per technique x source.
  2. Flag techniques depending on a single source (room/dataset memorization risk).
  3. Recommend which techniques stay in Phase 1 vs move to Phase 2.

Usage:
  python3 technique/scripts/count_examples.py
  python3 technique/scripts/count_examples.py --manifest technique/data/manifest.csv
"""

from __future__ import annotations

import argparse
import csv
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_MANIFEST = ROOT / "data" / "manifest.csv"
DEFAULT_REPORT_MD = ROOT / "data" / "counts_report.md"
DEFAULT_REPORT_JSON = ROOT / "data" / "counts_report.json"
CONFIG_PATH = ROOT / "config" / "techniques.json"


def analyze_manifest(manifest_path: Path, config_path: Path = CONFIG_PATH) -> dict:
    cfg = json.loads(config_path.read_text())
    canonical = cfg["canonical_techniques"]
    min_examples = int(cfg.get("phase1_minimum_examples_per_technique", 50))
    min_sources = int(cfg.get("phase1_minimum_sources_recommended", 2))

    with manifest_path.open("r", newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    sources_present = sorted({r["source"] for r in rows})

    counts_by_tech_src: dict[str, Counter] = defaultdict(Counter)
    dur_by_tech_src: dict[str, defaultdict] = defaultdict(lambda: defaultdict(float))
    combos = Counter()
    strings_by_tech: dict[str, Counter] = defaultdict(Counter)
    dynamics_by_tech: dict[str, Counter] = defaultdict(Counter)
    recordings_by_src: dict[str, set] = defaultdict(set)

    total_dur = 0.0
    for r in rows:
        dur = max(0.0, float(r["end_s"]) - float(r["start_s"]))
        total_dur += dur
        src = r["source"]
        recordings_by_src[src].add(r.get("recording_id") or r["file"])
        techs = [t.strip() for t in r["techniques"].split(";") if t.strip()]
        combos[";".join(sorted(techs))] += 1
        for t in techs:
            counts_by_tech_src[t][src] += 1
            dur_by_tech_src[t][src] += dur
            strings_by_tech[t][r.get("string", "unknown")] += 1
            dynamics_by_tech[t][r.get("dynamic", "unknown")] += 1

    technique_summary = {}
    phase1_ready = []
    phase1_single_source_warning = []
    phase2_deferred = []

    for t in canonical:
        per_src = {s: counts_by_tech_src[t][s] for s in sources_present}
        per_src_dur = {s: round(dur_by_tech_src[t][s], 2) for s in sources_present}
        total_n = sum(per_src.values())
        total_s = round(sum(per_src_dur.values()), 2)
        active_sources = [s for s, n in per_src.items() if n > 0]

        if total_n < min_examples:
            status = "defer_to_phase2"
            phase2_deferred.append(t)
        elif len(active_sources) < min_sources:
            status = "phase1_single_source_risk"
            phase1_ready.append(t)
            phase1_single_source_warning.append(t)
        else:
            status = "phase1_ready"
            phase1_ready.append(t)

        technique_summary[t] = {
            "total_segments": total_n,
            "total_seconds": total_s,
            "active_sources": active_sources,
            "per_source_segments": per_src,
            "per_source_seconds": per_src_dur,
            "strings": dict(strings_by_tech[t]),
            "dynamics": dict(dynamics_by_tech[t]),
            "status": status,
        }

    return {
        "manifest": str(manifest_path),
        "total_segments": len(rows),
        "total_seconds": round(total_dur, 2),
        "sources": {s: {"recordings": len(recordings_by_src[s])} for s in sources_present},
        "thresholds": {
            "min_examples_per_technique": min_examples,
            "min_sources_recommended": min_sources,
        },
        "techniques": technique_summary,
        "label_combinations": dict(combos.most_common()),
        "recommendation": {
            "phase1_candidates": phase1_ready,
            "single_source_warnings": phase1_single_source_warning,
            "defer_to_phase2": phase2_deferred,
        },
    }


def render_markdown(report: dict) -> str:
    sources = list(report["sources"].keys())
    lines = [
        "# Phase 1 Example Count & Source Audit",
        "",
        f"- **Total segments:** {report['total_segments']}",
        f"- **Total audio duration:** {report['total_seconds']:.1f} s ({report['total_seconds']/60:.1f} min)",
        f"- **Sources present:** {', '.join(sources) if sources else '(none)'}",
        f"- **Minimum segments threshold:** {report['thresholds']['min_examples_per_technique']}",
        "",
        "## Counts per Technique × Source",
        "",
    ]

    header = "| Technique | " + " | ".join(sources) + " | Total | Duration (s) | Status |"
    sep = "|---|" + "|".join(["---:"] * len(sources)) + "|---:|---:|---|"
    lines.extend([header, sep])

    for tech, info in report["techniques"].items():
        src_cols = " | ".join(str(info["per_source_segments"].get(s, 0)) for s in sources)
        lines.append(
            f"| `{tech}` | {src_cols} | **{info['total_segments']}** | {info['total_seconds']:.1f} | `{info['status']}` |"
        )

    lines.extend([
        "",
        "## Multi-label Combinations",
        "",
        "| Combination | Segments |",
        "|---|---:|",
    ])
    for combo, n in report["label_combinations"].items():
        lines.append(f"| `{combo}` | {n} |")

    rec = report["recommendation"]
    lines.extend([
        "",
        "## Phase 1 Decision Summary",
        "",
        f"- **Enough data for Phase 1 trial/baseline:** {', '.join(rec['phase1_candidates']) or '(none)'}",
        f"- **Single-source risk (verify cross-dataset generalization):** {', '.join(rec['single_source_warnings']) or '(none)'}",
        f"- **Defer to Phase 2 (insufficient data):** {', '.join(rec['defer_to_phase2']) or '(none)'}",
        "",
    ])
    return "\n".join(lines)


def main() -> int:
    ap = argparse.ArgumentParser(description="Count segments per technique and source.")
    ap.add_argument("--manifest", type=Path, default=DEFAULT_MANIFEST)
    ap.add_argument("--out-md", type=Path, default=DEFAULT_REPORT_MD)
    ap.add_argument("--out-json", type=Path, default=DEFAULT_REPORT_JSON)
    args = ap.parse_args()

    if not args.manifest.exists():
        print(f"Manifest not found: {args.manifest}", file=sys.stderr)
        return 1

    report = analyze_manifest(args.manifest)
    md = render_markdown(report)

    args.out_md.parent.mkdir(parents=True, exist_ok=True)
    args.out_md.write_text(md, encoding="utf-8")
    args.out_json.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(md)
    return 0


if __name__ == "__main__":
    sys.exit(main())
