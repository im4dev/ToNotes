#!/usr/bin/env python3
"""Audit the unified manifest and prepared 16 kHz WAV clips before training.

Implements Phase 1 Section 10/11 ("Unified table created and reviewed" /
"Inconsistent labels across datasets -> Written definitions; review a sample"):
  - Checks every prepared clip for integrity (exists, non-empty, 16 kHz mono, non-silent).
  - Computes per-technique x per-source duration, RMS dBFS, and crest factor (peak/RMS)
    to flag label/acoustic mismatches across sources (e.g., pizzicato/spiccato should
    have shorter duration & higher crest factor than sustained detache).
  - Samples concrete audio example paths per technique x source for human listening review.

Usage:
  python3 technique/scripts/audit_sample.py
  python3 technique/scripts/audit_sample.py --prep-dir technique/data/processed/clean --samples-per-group 5
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import random
import struct
import sys
import wave
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_PREP = ROOT / "data" / "processed" / "clean"
DEFAULT_OUT_MD = ROOT / "data" / "sample_audit.md"
DEFAULT_OUT_JSON = ROOT / "data" / "sample_audit.json"


def inspect_wav(path: Path) -> dict:
    with wave.open(str(path), "rb") as w:
        ch = w.getnchannels()
        sw = w.getsampwidth()
        sr = w.getframerate()
        n = w.getnframes()
        raw = w.readframes(n)
    if n == 0 or sw != 2:
        return {"ok": False, "reason": "empty_or_non_pcm16", "dur_s": 0.0, "rms_dbfs": -120.0, "crest_db": 0.0}
    samples = struct.unpack(f"<{n * ch}h", raw)
    peak = max(abs(s) for s in samples) / 32768.0
    mean_sq = sum(s * s for s in samples) / len(samples)
    rms = math.sqrt(mean_sq) / 32768.0
    rms_dbfs = 20.0 * math.log10(max(rms, 1e-9))
    peak_dbfs = 20.0 * math.log10(max(peak, 1e-9))
    crest_db = peak_dbfs - rms_dbfs
    dur_s = n / float(sr) if sr > 0 else 0.0
    return {
        "ok": ch == 1 and sr == 16000 and dur_s >= 0.05 and rms_dbfs > -60.0,
        "channels": ch,
        "sample_rate": sr,
        "dur_s": round(dur_s, 3),
        "rms_dbfs": round(rms_dbfs, 1),
        "crest_db": round(crest_db, 1),
    }


def median(vals: list[float]) -> float:
    if not vals:
        return 0.0
    s = sorted(vals)
    m = len(s) // 2
    return s[m] if len(s) % 2 else (s[m - 1] + s[m]) / 2.0


def run_audit(prep_dir: Path, samples_per_group: int = 5, seed: int = 42) -> dict:
    manifest = prep_dir / "manifest_prepared.csv"
    with manifest.open("r", newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))

    rng = random.Random(seed)
    by_group: dict[tuple[str, str], list[dict]] = defaultdict(list)
    issues: list[dict] = []

    for r in rows:
        wav_path = prep_dir / r["file"]
        if not wav_path.exists():
            issues.append({"file": r["file"], "reason": "missing_file"})
            continue
        stats = inspect_wav(wav_path)
        if not stats["ok"]:
            issues.append({"file": r["file"], "source": r["source"], "techniques": r["techniques"], **stats})
        rec = {**r, **stats}
        for t in [x.strip() for x in r["techniques"].split(";") if x.strip()]:
            by_group[(t, r["source"])].append(rec)

    groups_summary = {}
    sample_checklist = {}
    for (tech, src), items in sorted(by_group.items()):
        durs = [x["dur_s"] for x in items]
        rmss = [x["rms_dbfs"] for x in items]
        crests = [x["crest_db"] for x in items]
        groups_summary[f"{tech}|{src}"] = {
            "technique": tech,
            "source": src,
            "clips": len(items),
            "median_dur_s": round(median(durs), 2),
            "min_dur_s": round(min(durs), 2),
            "max_dur_s": round(max(durs), 2),
            "median_rms_dbfs": round(median(rmss), 1),
            "median_crest_db": round(median(crests), 1),
        }
        chosen = rng.sample(items, min(samples_per_group, len(items)))
        sample_checklist[f"{tech}|{src}"] = [
            {
                "prepared_file": (
                    str((prep_dir / c["file"]).relative_to(ROOT))
                    if (prep_dir / c["file"]).is_relative_to(ROOT)
                    else str(prep_dir / c["file"])
                ),
                "raw_file": c.get("source_file", ""),
                "note": c.get("note", ""),
                "dynamic": c.get("dynamic", ""),
                "split": c.get("split", ""),
                "dur_s": c["dur_s"],
                "rms_dbfs": c["rms_dbfs"],
                "crest_db": c["crest_db"],
            }
            for c in chosen
        ]

    return {
        "prep_dir": str(prep_dir),
        "total_clips": len(rows),
        "issues_count": len(issues),
        "issues": issues[:50],
        "groups": groups_summary,
        "samples": sample_checklist,
    }


def render_markdown(audit: dict) -> str:
    lines = [
        "# Phase 1 Unified Table & Audio Sample Audit",
        "",
        f"- **Prepared directory:** `{audit['prep_dir']}`",
        f"- **Total clips checked:** {audit['total_clips']}",
        f"- **Audio integrity issues (missing / silent / <50ms / wrong format):** **{audit['issues_count']}**",
        "",
        "## Acoustic Consistency per Technique × Source",
        "",
        "Sanity check across datasets (e.g., plucked/bounced strokes should have higher crest factor / shorter duration than sustained `detache`).",
        "",
        "| Technique | Source | Clips | Median Dur (s) | Min–Max Dur (s) | Median RMS (dBFS) | Median Crest (dB) |",
        "|---|---|---:|---:|---|---:|---:|",
    ]
    for g in audit["groups"].values():
        lines.append(
            f"| `{g['technique']}` | `{g['source']}` | {g['clips']} | {g['median_dur_s']:.2f} | "
            f"{g['min_dur_s']:.2f}–{g['max_dur_s']:.2f} | {g['median_rms_dbfs']:.1f} | {g['median_crest_db']:.1f} |"
        )

    if audit["issues"]:
        lines.extend(["", "## Integrity Warnings (first 20)", ""])
        for iss in audit["issues"][:20]:
            lines.append(f"- `{iss.get('file')}` ({iss.get('source', '?')} / {iss.get('techniques', '?')}): dur={iss.get('dur_s')}s, rms={iss.get('rms_dbfs')} dBFS")

    lines.extend(["", "## Sample Clips for Listening Review", ""])
    for key, items in audit["samples"].items():
        tech, src = key.split("|", 1)
        lines.append(f"### `{tech}` — `{src}`")
        lines.append("")
        for it in items:
            lines.append(
                f"- `{it['raw_file']}` (`{it['note']}`, `{it['dynamic']}`, split=`{it['split']}`, "
                f"{it['dur_s']:.2f}s, RMS {it['rms_dbfs']:.1f} dBFS, crest {it['crest_db']:.1f} dB) "
                f"→ `{it['prepared_file']}`"
            )
        lines.append("")

    return "\n".join(lines)


def main() -> int:
    ap = argparse.ArgumentParser(description="Audit prepared Phase 1 audio clips and sample labels.")
    ap.add_argument("--prep-dir", type=Path, default=DEFAULT_PREP)
    ap.add_argument("--samples-per-group", type=int, default=5)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--out-md", type=Path, default=DEFAULT_OUT_MD)
    ap.add_argument("--out-json", type=Path, default=DEFAULT_OUT_JSON)
    args = ap.parse_args()

    audit = run_audit(args.prep_dir, samples_per_group=args.samples_per_group, seed=args.seed)
    md = render_markdown(audit)
    args.out_md.parent.mkdir(parents=True, exist_ok=True)
    args.out_md.write_text(md, encoding="utf-8")
    args.out_json.write_text(json.dumps(audit, indent=2) + "\n", encoding="utf-8")
    print(md[:3500])
    print(f"\nFull audit written to {args.out_md}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
