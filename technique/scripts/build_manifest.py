#!/usr/bin/env python3
"""Build the unified Phase 1 segment manifest CSV and count summary.

Supported commercial sources under --raw-dir (default: technique/data/raw):
  - iowa/          (University of Iowa MIS 2012 isolated notes + classic scales)
  - vsco2_ce/      (VSCO 2 CE Solo Violin)
  - philharmonia/  (Philharmonia Orchestra Violin)
  - tinysol/       (TinySOL Violin ordinario)

Usage:
  python3 technique/scripts/build_manifest.py --commercial-only --report-md technique/data/counts_report.md
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import os
import re
import struct
import subprocess
import sys
import wave
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_RAW = ROOT / "data" / "raw"
DEFAULT_OUT = ROOT / "data" / "manifest.csv"
CONFIG_DIR = ROOT / "config"

MANIFEST_FIELDS = [
    "file",
    "start_s",
    "end_s",
    "techniques",
    "note",
    "string",
    "dynamic",
    "violinist_id",
    "source",
    "license",
    "recording_id",
]

AUDIO_EXTS = {".wav", ".aif", ".aiff", ".flac", ".mp3"}


def load_configs() -> tuple[dict, dict]:
    techniques_cfg = json.loads((CONFIG_DIR / "techniques.json").read_text(encoding="utf-8"))
    sources_cfg = json.loads((CONFIG_DIR / "sources.json").read_text(encoding="utf-8"))["sources"]
    return techniques_cfg, sources_cfg


def read_ieee80(b: bytes) -> float:
    expon, himant, lomant = struct.unpack(">HII", b)
    sign = -1.0 if (expon & 0x8000) else 1.0
    expon &= 0x7FFF
    if expon == 0 and himant == 0 and lomant == 0:
        return 0.0
    if expon == 0x7FFF:
        return math.inf
    expon -= 16383
    mantissa = (himant * (2**32) + lomant) / float(2**63)
    return sign * math.ldexp(mantissa, expon)


def audio_duration_seconds(path: Path) -> float:
    suffix = path.suffix.lower()
    if suffix == ".wav":
        try:
            with wave.open(str(path), "rb") as w:
                sr = w.getframerate()
                return w.getnframes() / float(sr) if sr > 0 else 0.0
        except Exception:
            pass
    elif suffix in (".aif", ".aiff"):
        try:
            with path.open("rb") as f:
                header = f.read(12)
                if len(header) == 12 and header[:4] == b"FORM" and header[8:12] in (b"AIFF", b"AIFC"):
                    while True:
                        chunk_hdr = f.read(8)
                        if len(chunk_hdr) < 8:
                            break
                        cid, csize = struct.unpack(">4sI", chunk_hdr)
                        if cid == b"COMM":
                            comm = f.read(min(csize, 18))
                            if len(comm) >= 18:
                                _ch, nframes, _bits = struct.unpack(">hIh", comm[:8])
                                sr = read_ieee80(comm[8:18])
                                if sr > 0:
                                    return nframes / sr
                            break
                        f.seek(csize + (csize & 1), 1)
        except Exception:
            pass

    r = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
        capture_output=True,
        text=True,
        check=False,
    )
    if r.returncode == 0 and r.stdout.strip():
        try:
            return float(r.stdout.strip())
        except ValueError:
            pass
    return 0.0


def canonical_label_str(labels: set[str] | list[str], canonical_order: list[str]) -> str:
    present = set(labels)
    return ";".join([t for t in canonical_order if t in present])


IOWA_RE = re.compile(
    r"^Violin\.(?P<tech>arco|pizz)\.(?P<dyn>pp|p|mp|mf|f|ff)\.sul(?P<str>[GDAE])\.(?P<note>[A-G](?:b|#)?\d(?:[A-G](?:b|#)?\d)?)",
    re.IGNORECASE,
)


def parse_iowa(raw_dir: Path, tech_cfg: dict, source_meta: dict) -> list[dict]:
    iowa_dir = raw_dir / "iowa"
    if not iowa_dir.exists():
        return []
    mapping = tech_cfg["source_mappings"]["iowa"]
    order = tech_cfg["canonical_techniques"]
    rows = []
    for path in sorted(iowa_dir.rglob("*")):
        if not path.is_file() or path.suffix.lower() not in AUDIO_EXTS:
            continue
        m = IOWA_RE.match(path.name)
        if not m:
            continue
        labels = mapping.get(m.group("tech").lower(), [])
        if not labels:
            continue
        note_parts = re.findall(r"[A-G](?:b|#)?\d", m.group("note"))
        note = "-".join(note_parts) if note_parts else m.group("note")
        dur = audio_duration_seconds(path)
        rows.append({
            "file": path.relative_to(raw_dir).as_posix(),
            "start_s": "0.00",
            "end_s": f"{dur:.2f}",
            "techniques": canonical_label_str(labels, order),
            "note": note,
            "string": m.group("str").upper(),
            "dynamic": m.group("dyn").lower(),
            "violinist_id": "unknown",
            "source": "iowa",
            "license": source_meta["license"],
            "recording_id": f"iowa:{path.relative_to(iowa_dir).with_suffix('').as_posix()}",
        })
    return rows


VSCO2_NOTE_RE = re.compile(r"_([A-G](?:#|b)?\d)_", re.IGNORECASE)
VSCO2_DYN_RE = re.compile(r"_(pp|p|mp|mf|f|ff|v1|v2|v3)(?:_|\.)", re.IGNORECASE)
VSCO2_DYN_MAP = {"v1": "p", "v2": "mf", "v3": "f"}


def parse_vsco2_ce(raw_dir: Path, tech_cfg: dict, source_meta: dict) -> list[dict]:
    vsco_dir = raw_dir / "vsco2_ce"
    if not vsco_dir.exists():
        return []
    mapping = tech_cfg["source_mappings"]["vsco2_ce"]
    order = tech_cfg["canonical_techniques"]
    rows = []
    for path in sorted(vsco_dir.rglob("*")):
        if not path.is_file() or path.suffix.lower() not in AUDIO_EXTS:
            continue
        labels = mapping.get(path.parent.name.strip().lower())
        if not labels:
            continue
        m_note = VSCO2_NOTE_RE.search(path.name)
        m_dyn = VSCO2_DYN_RE.search(path.name)
        dyn_raw = m_dyn.group(1).lower() if m_dyn else "unknown"
        dur = audio_duration_seconds(path)
        rows.append({
            "file": path.relative_to(raw_dir).as_posix(),
            "start_s": "0.00",
            "end_s": f"{dur:.2f}",
            "techniques": canonical_label_str(labels, order),
            "note": m_note.group(1) if m_note else "unknown",
            "string": "unknown",
            "dynamic": VSCO2_DYN_MAP.get(dyn_raw, dyn_raw),
            "violinist_id": "unknown",
            "source": "vsco2_ce",
            "license": source_meta["license"],
            "recording_id": f"vsco2_ce:{path.relative_to(vsco_dir).with_suffix('').as_posix()}",
        })
    return rows


PHIL_DYN_MAP = {
    "pianissimo": "pp",
    "piano": "p",
    "mezzo-piano": "mp",
    "mezzo-forte": "mf",
    "forte": "f",
    "fortissimo": "ff",
}
PHIL_RE = re.compile(r"^violin_(?P<note>[A-G](?:s|b)?\d)_(?P<len>[^_]+)_(?P<dyn>[^_]+)_(?P<tech>.+)$", re.IGNORECASE)


def _normalize_phil_note(raw: str) -> str:
    if len(raw) >= 3 and raw[1].lower() == "s":
        return f"{raw[0].upper()}#{raw[2:]}"
    return raw[0].upper() + raw[1:]


def parse_philharmonia(raw_dir: Path, tech_cfg: dict, source_meta: dict) -> list[dict]:
    phil_dir = raw_dir / "philharmonia"
    if not phil_dir.exists():
        return []
    mapping = tech_cfg["source_mappings"]["philharmonia"]
    order = tech_cfg["canonical_techniques"]
    matched = []
    for path in sorted(phil_dir.rglob("*")):
        if not path.is_file() or path.suffix.lower() not in AUDIO_EXTS:
            continue
        m = PHIL_RE.match(path.stem)
        if not m:
            continue
        labels = mapping.get(m.group("tech").strip().lower())
        if not labels:
            continue
        note = _normalize_phil_note(m.group("note"))
        dyn = PHIL_DYN_MAP.get(m.group("dyn").strip().lower(), m.group("dyn").strip().lower())
        matched.append((path, labels, note, dyn))

    with ThreadPoolExecutor(max_workers=min(8, os.cpu_count() or 4)) as pool:
        durations = list(pool.map(audio_duration_seconds, [p for p, _, _, _ in matched]))

    rows = []
    for (path, labels, note, dyn), dur in zip(matched, durations):
        rows.append({
            "file": path.relative_to(raw_dir).as_posix(),
            "start_s": "0.00",
            "end_s": f"{dur:.2f}",
            "techniques": canonical_label_str(labels, order),
            "note": note,
            "string": "unknown",
            "dynamic": dyn,
            "violinist_id": "unknown",
            "source": "philharmonia",
            "license": source_meta["license"],
            "recording_id": f"philharmonia:{path.relative_to(phil_dir).with_suffix('').as_posix()}",
        })
    return rows


TINYSOL_STRING_MAP = {"1": "E", "2": "A", "3": "D", "4": "G", "1c": "E", "2c": "A", "3c": "D", "4c": "G"}
TINYSOL_RE = re.compile(r"^Vn-(?P<tech>[a-zA-Z0-9_]+)-(?P<note>[A-G]#?\d)-(?P<dyn>pp|p|mp|mf|f|ff)-(?P<str>[1-4]c)", re.I)


def parse_tinysol(raw_dir: Path, tech_cfg: dict, source_meta: dict) -> list[dict]:
    ts_dir = raw_dir / "tinysol"
    if not ts_dir.exists():
        return []
    mapping = tech_cfg["source_mappings"]["tinysol"]
    order = tech_cfg["canonical_techniques"]
    rows = []

    meta_csv = ts_dir / "TinySOL_metadata.csv"
    if meta_csv.exists():
        with meta_csv.open("r", newline="", encoding="utf-8") as f:
            for rec in csv.DictReader(f):
                inst = (rec.get("Instrument (in full)") or rec.get("Instrument") or "").strip().lower()
                if inst not in ("violin", "vn"):
                    continue
                wav_path = ts_dir / (rec.get("Path") or "").strip()
                if not wav_path.exists():
                    continue
                tech_key = (rec.get("Technique (abbr.)") or rec.get("Technique (in full)") or "ord").strip().lower()
                labels = mapping.get(tech_key)
                if not labels:
                    continue
                str_raw = (rec.get("String ID") or "").strip().split(".")[0]
                dur = audio_duration_seconds(wav_path)
                rows.append({
                    "file": wav_path.relative_to(raw_dir).as_posix(),
                    "start_s": "0.00",
                    "end_s": f"{dur:.2f}",
                    "techniques": canonical_label_str(labels, order),
                    "note": (rec.get("Pitch") or "unknown").strip(),
                    "string": TINYSOL_STRING_MAP.get(str_raw, "unknown"),
                    "dynamic": (rec.get("Dynamics") or "unknown").strip().lower(),
                    "violinist_id": "unknown",
                    "source": "tinysol",
                    "license": source_meta["license"],
                    "recording_id": f"tinysol:{wav_path.relative_to(ts_dir).with_suffix('').as_posix()}",
                })
        return rows

    for path in sorted(ts_dir.rglob("*.wav")):
        m = TINYSOL_RE.match(path.stem)
        if not m:
            continue
        labels = mapping.get(m.group("tech").lower())
        if not labels:
            continue
        dur = audio_duration_seconds(path)
        rows.append({
            "file": path.relative_to(raw_dir).as_posix(),
            "start_s": "0.00",
            "end_s": f"{dur:.2f}",
            "techniques": canonical_label_str(labels, order),
            "note": m.group("note"),
            "string": TINYSOL_STRING_MAP.get(m.group("str").lower(), "unknown"),
            "dynamic": m.group("dyn").lower(),
            "violinist_id": "unknown",
            "source": "tinysol",
            "license": source_meta["license"],
            "recording_id": f"tinysol:{path.relative_to(ts_dir).with_suffix('').as_posix()}",
        })
    return rows


PARSERS = {
    "iowa": parse_iowa,
    "vsco2_ce": parse_vsco2_ce,
    "philharmonia": parse_philharmonia,
    "tinysol": parse_tinysol,
}


def build_manifest(
    raw_dir: Path,
    sources: list[str] | None = None,
    commercial_only: bool = False,
) -> list[dict]:
    tech_cfg, sources_cfg = load_configs()
    selected = sources or list(PARSERS.keys())
    all_rows: list[dict] = []
    for src in selected:
        if src not in PARSERS:
            raise ValueError(f"Unknown source: {src}")
        meta = sources_cfg[src]
        if commercial_only and not meta.get("commercial_ok", False):
            print(f"[skip] {src} excluded by --commercial-only (license={meta['license']})", file=sys.stderr)
            continue
        rows = PARSERS[src](raw_dir, tech_cfg, meta)
        print(f"[ingest] {src}: {len(rows)} segments (license={meta['license']})", file=sys.stderr)
        all_rows.extend(rows)
    return all_rows


def summarize_rows(rows: list[dict], config_path: Path = CONFIG_DIR / "techniques.json") -> tuple[dict, str]:
    cfg = json.loads(config_path.read_text(encoding="utf-8"))
    canonical = cfg["canonical_techniques"]
    min_examples = int(cfg.get("phase1_minimum_examples_per_technique", 50))
    min_sources = int(cfg.get("phase1_minimum_sources_recommended", 2))
    sources_present = sorted({r["source"] for r in rows})

    counts: dict[str, Counter] = defaultdict(Counter)
    durs: dict[str, defaultdict] = defaultdict(lambda: defaultdict(float))
    total_dur = 0.0
    for r in rows:
        dur = max(0.0, float(r["end_s"]) - float(r["start_s"]))
        total_dur += dur
        for t in [x.strip() for x in r["techniques"].split(";") if x.strip()]:
            counts[t][r["source"]] += 1
            durs[t][r["source"]] += dur

    summary = {"total_segments": len(rows), "total_seconds": round(total_dur, 2), "techniques": {}}
    lines = [
        "# Phase 1 Example Count & Source Audit",
        "",
        f"- **Total segments:** {len(rows)}",
        f"- **Total audio duration:** {total_dur:.1f} s ({total_dur / 60:.1f} min)",
        f"- **Sources present:** {', '.join(sources_present) if sources_present else '(none)'}",
        f"- **Minimum segments threshold:** {min_examples}",
        "",
        "| Technique | " + " | ".join(sources_present) + " | Total | Duration (s) | Status |",
        "|---|" + "|".join(["---:"] * len(sources_present)) + "|---:|---:|---|",
    ]
    for t in canonical:
        per_src = {s: counts[t][s] for s in sources_present}
        total_n = sum(per_src.values())
        total_s = round(sum(durs[t].values()), 1)
        active = [s for s, n in per_src.items() if n > 0]
        if total_n < min_examples:
            status = "defer_to_phase2"
        elif len(active) < min_sources:
            status = "phase1_single_source_risk"
        else:
            status = "phase1_ready"
        summary["techniques"][t] = {"total_segments": total_n, "total_seconds": total_s, "per_source": per_src, "status": status}
        cols = " | ".join(str(per_src[s]) for s in sources_present)
        lines.append(f"| `{t}` | {cols} | **{total_n}** | {total_s:.1f} | `{status}` |")
    lines.append("")
    return summary, "\n".join(lines)


def write_manifest(rows: list[dict], out_path: Path) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with out_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=MANIFEST_FIELDS)
        writer.writeheader()
        writer.writerows(rows)


def main() -> int:
    ap = argparse.ArgumentParser(description="Build unified Phase 1 violin technique manifest CSV and count report.")
    ap.add_argument("--raw-dir", type=Path, default=DEFAULT_RAW)
    ap.add_argument("--out", type=Path, default=DEFAULT_OUT)
    ap.add_argument("--report-md", type=Path, default=ROOT / "data" / "counts_report.md")
    ap.add_argument("--sources", nargs="*", choices=list(PARSERS.keys()), default=None)
    ap.add_argument("--commercial-only", action="store_true", help="Exclude non-commercial / unverified sources.")
    args = ap.parse_args()

    rows = build_manifest(args.raw_dir, sources=args.sources, commercial_only=args.commercial_only)
    write_manifest(rows, args.out)
    _, md = summarize_rows(rows)
    if args.report_md:
        args.report_md.parent.mkdir(parents=True, exist_ok=True)
        args.report_md.write_text(md, encoding="utf-8")
    print(f"Wrote {len(rows)} rows to {args.out}\n")
    print(md)
    return 0


if __name__ == "__main__":
    sys.exit(main())
