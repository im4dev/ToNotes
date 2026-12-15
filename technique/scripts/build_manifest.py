#!/usr/bin/env python3
"""Build the unified Phase 1 segment manifest CSV from downloaded public datasets.

Output schema (per plan section 5 + recording_id for leak-free splits):
  file,start_s,end_s,techniques,note,string,dynamic,violinist_id,source,license,recording_id

Supported sources under --raw-dir (default: technique/data/raw):
  - iowa/          (University of Iowa MIS 2012 isolated notes + classic scales)
  - good_sounds/   (Good-sounds MTG UPF SQLite DB + FLAC/WAV files)
  - orchidea/      (OrchideaSOL Violin WAVs + optional OrchideaSOL_metadata.csv)
  - viotech120/    (VioTech120 song folders with status.json, *_cut.wav, annotation_revised.csv)

Usage:
  python3 technique/scripts/build_manifest.py
  python3 technique/scripts/build_manifest.py --commercial-only
  python3 technique/scripts/build_manifest.py --sources iowa orchidea
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import os
import re
import sqlite3
import struct
import subprocess
import sys
import wave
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
    techniques_cfg = json.loads((CONFIG_DIR / "techniques.json").read_text())
    sources_cfg = json.loads((CONFIG_DIR / "sources.json").read_text())["sources"]
    return techniques_cfg, sources_cfg


def read_ieee80(b: bytes) -> float:
    """Decode 80-bit IEEE 754 extended float (AIFF COMM sample rate)."""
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
    """Fast stdlib duration reader for WAV and AIFF/AIFC, with ffprobe fallback."""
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
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(path),
        ],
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
    ordered = [t for t in canonical_order if t in present]
    return ";".join(ordered)


# ---------------------------------------------------------------------------
# Source parsers
# ---------------------------------------------------------------------------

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
        tech_key = m.group("tech").lower()
        labels = mapping.get(tech_key, [])
        if not labels:
            continue

        note_raw = m.group("note")
        # Distinguish single note (G3) vs chromatic scale range (G3B3 -> G3-B3)
        note_parts = re.findall(r"[A-G](?:b|#)?\d", note_raw)
        note = "-".join(note_parts) if note_parts else note_raw
        dur = audio_duration_seconds(path)
        rel = path.relative_to(raw_dir).as_posix()

        rows.append({
            "file": rel,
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


def parse_good_sounds(raw_dir: Path, tech_cfg: dict, source_meta: dict) -> list[dict]:
    gs_dir = raw_dir / "good_sounds"
    if not gs_dir.exists():
        return []

    db_candidates = list(gs_dir.rglob("database.sqlite"))
    if not db_candidates:
        return []
    db_path = db_candidates[0]
    db_root = db_path.parent

    mapping = tech_cfg["source_mappings"]["good_sounds"]
    order = tech_cfg["canonical_techniques"]
    rows = []

    con = sqlite3.connect(str(db_path))
    con.row_factory = sqlite3.Row
    try:
        query = """
            SELECT
                s.id AS sound_id,
                s.instrument,
                s.note,
                s.octave,
                s.dynamics,
                s.klass,
                s.pack_id,
                t.id AS take_id,
                t.filename,
                t.microphone
            FROM sounds s
            JOIN takes t ON t.sound_id = s.id
            WHERE LOWER(s.instrument) = 'violin'
        """
        for rec in con.execute(query):
            klass = (rec["klass"] or "").strip().lower()
            labels = mapping.get(klass)
            if not labels:
                continue
            audio_path = db_root / rec["filename"]
            if not audio_path.exists():
                continue
            dur = audio_duration_seconds(audio_path)
            note = f"{rec['note']}{rec['octave']}" if rec["note"] and rec["octave"] is not None else "unknown"
            pack_id = rec["pack_id"]
            violinist = f"gs_pack_{pack_id}" if pack_id is not None else "unknown"
            rows.append({
                "file": audio_path.relative_to(raw_dir).as_posix(),
                "start_s": "0.00",
                "end_s": f"{dur:.2f}",
                "techniques": canonical_label_str(labels, order),
                "note": note,
                "string": "unknown",
                "dynamic": (rec["dynamics"] or "unknown").lower(),
                "violinist_id": violinist,
                "source": "good_sounds",
                "license": source_meta["license"],
                "recording_id": f"good_sounds:sound_{rec['sound_id']}",
            })
    finally:
        con.close()
    return rows


ORCHIDEA_STRING_MAP = {"1c": "E", "2c": "A", "3c": "D", "4c": "G"}
ORCHIDEA_RE = re.compile(
    r"^Vn-(?P<tech>[a-zA-Z0-9_]+)-(?P<note>[A-G]#?\d)-(?P<dyn>pp|p|mp|mf|f|ff)-(?P<str>[1-4]c)",
    re.IGNORECASE,
)


def parse_orchidea(raw_dir: Path, tech_cfg: dict, source_meta: dict) -> list[dict]:
    orch_dir = raw_dir / "orchidea"
    if not orch_dir.exists():
        return []

    mapping = tech_cfg["source_mappings"]["orchidea"]
    order = tech_cfg["canonical_techniques"]
    rows = []

    for path in sorted(orch_dir.rglob("*.wav")):
        m = ORCHIDEA_RE.match(path.stem)
        if not m:
            continue
        tech_key = m.group("tech").lower()
        labels = mapping.get(tech_key)
        if not labels:
            continue
        dur = audio_duration_seconds(path)
        str_token = m.group("str").lower()
        rows.append({
            "file": path.relative_to(raw_dir).as_posix(),
            "start_s": "0.00",
            "end_s": f"{dur:.2f}",
            "techniques": canonical_label_str(labels, order),
            "note": m.group("note"),
            "string": ORCHIDEA_STRING_MAP.get(str_token, "unknown"),
            "dynamic": m.group("dyn").lower(),
            "violinist_id": "unknown",
            "source": "orchidea",
            "license": source_meta["license"],
            "recording_id": f"orchidea:{path.relative_to(orch_dir).with_suffix('').as_posix()}",
        })
    return rows


def _pick_col(row: dict, candidates: list[str]) -> str:
    lower_map = {k.strip().lower(): v for k, v in row.items()}
    for c in candidates:
        if c.lower() in lower_map:
            return (lower_map[c.lower()] or "").strip()
    return ""


def parse_viotech120(
    raw_dir: Path,
    tech_cfg: dict,
    source_meta: dict,
    window_s: float = 4.0,
    hop_s: float = 4.0,
) -> list[dict]:
    vt_dir = raw_dir / "viotech120"
    if not vt_dir.exists():
        return []

    vt_map = tech_cfg["source_mappings"]["viotech120"]
    tonal_map = vt_map["tonal"]
    artic_map = vt_map["articulation"]
    legato_pos = set(vt_map["legato_positive_values"])
    order = tech_cfg["canonical_techniques"]
    rows = []

    for song_dir in sorted(p for p in vt_dir.iterdir() if p.is_dir()):
        status_path = song_dir / "status.json"
        if status_path.exists():
            try:
                if not json.loads(status_path.read_text()).get("completed", True):
                    continue
            except Exception:
                continue

        csv_path = song_dir / "annotation_revised.csv"
        wavs = sorted(song_dir.glob("*_cut.wav")) or sorted(song_dir.glob("*.wav"))
        if not csv_path.exists() or not wavs:
            continue
        wav_path = wavs[0]
        dur = audio_duration_seconds(wav_path)
        if dur <= 0:
            continue

        # Folder naming convention in VioTech120: <Composer_Work>_<Violinist>
        parts = song_dir.name.rsplit("_", 1)
        violinist = parts[1] if len(parts) == 2 else "unknown"

        notes = []
        with csv_path.open("r", newline="", encoding="utf-8") as f:
            for r in csv.DictReader(f):
                onset_s = _pick_col(r, ["onset", "start", "start_s", "onset_time"])
                offset_s = _pick_col(r, ["offset", "end", "end_s", "offset_time"])
                if not onset_s or not offset_s:
                    continue
                try:
                    t0, t1 = float(onset_s), float(offset_s)
                except ValueError:
                    continue
                if t1 <= t0:
                    continue
                tonal = _pick_col(r, ["tonalTechnique", "tonal_technique", "tonal"]).lower()
                artic = _pick_col(r, ["articulation", "artic"]).lower()
                legato = _pick_col(r, ["legato"]).lower()
                pitch = _pick_col(r, ["pitch", "note", "midi"])

                note_labels = set()
                note_labels.update(tonal_map.get(tonal, []))
                note_labels.update(artic_map.get(artic, []))
                if legato in legato_pos:
                    note_labels.add("legato")
                # Standard bowed note when not plucked and not spiccato/staccato/legato
                if not note_labels:
                    note_labels.add("detache")

                notes.append((t0, t1, note_labels, pitch))

        if not notes:
            continue

        rel = wav_path.relative_to(raw_dir).as_posix()
        t = 0.0
        while t < dur:
            w_end = min(dur, t + window_s)
            if w_end - t < 1.0:
                break
            win_labels: set[str] = set()
            win_notes: list[str] = []
            for t0, t1, nlabels, pitch in notes:
                overlap = min(w_end, t1) - max(t, t0)
                if overlap >= 0.05:
                    win_labels.update(nlabels)
                    if pitch:
                        win_notes.append(pitch)
            if win_labels:
                rows.append({
                    "file": rel,
                    "start_s": f"{t:.2f}",
                    "end_s": f"{w_end:.2f}",
                    "techniques": canonical_label_str(win_labels, order),
                    "note": win_notes[0] if len(win_notes) == 1 else "phrase",
                    "string": "unknown",
                    "dynamic": "unknown",
                    "violinist_id": violinist,
                    "source": "viotech120",
                    "license": source_meta["license"],
                    "recording_id": f"viotech120:{song_dir.name}",
                })
            t += hop_s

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
        folder_key = path.parent.name.strip().lower()
        labels = mapping.get(folder_key)
        if not labels:
            continue

        m_note = VSCO2_NOTE_RE.search(path.name)
        note = m_note.group(1) if m_note else "unknown"
        m_dyn = VSCO2_DYN_RE.search(path.name)
        dyn_raw = m_dyn.group(1).lower() if m_dyn else "unknown"
        dyn = VSCO2_DYN_MAP.get(dyn_raw, dyn_raw)
        dur = audio_duration_seconds(path)
        rel = path.relative_to(raw_dir).as_posix()

        rows.append({
            "file": rel,
            "start_s": "0.00",
            "end_s": f"{dur:.2f}",
            "techniques": canonical_label_str(labels, order),
            "note": note,
            "string": "unknown",
            "dynamic": dyn,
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
# Typical Philharmonia filename: violin_A4_1_forte_arco-normal.mp3 or violin_Gs4_025_piano_pizz-normal.mp3
PHIL_RE = re.compile(
    r"^violin_(?P<note>[A-G](?:s|b)?\d)_(?P<len>[^_]+)_(?P<dyn>[^_]+)_(?P<tech>.+)$",
    re.IGNORECASE,
)


def _normalize_phil_note(raw: str) -> str:
    # Philharmonia encodes sharps as 's' (e.g. Gs4 -> G#4)
    if len(raw) >= 3 and raw[1].lower() == "s":
        return f"{raw[0].upper()}#{raw[2:]}"
    return raw[0].upper() + raw[1:]


def parse_philharmonia(raw_dir: Path, tech_cfg: dict, source_meta: dict) -> list[dict]:
    phil_dir = raw_dir / "philharmonia"
    if not phil_dir.exists():
        return []

    mapping = tech_cfg["source_mappings"]["philharmonia"]
    order = tech_cfg["canonical_techniques"]
    matched: list[tuple[Path, list[str], str, str]] = []

    for path in sorted(phil_dir.rglob("*")):
        if not path.is_file() or path.suffix.lower() not in AUDIO_EXTS:
            continue
        m = PHIL_RE.match(path.stem)
        if not m:
            continue
        tech_key = m.group("tech").strip().lower()
        labels = mapping.get(tech_key)
        if not labels:
            continue
        note = _normalize_phil_note(m.group("note"))
        dyn_raw = m.group("dyn").strip().lower()
        dyn = PHIL_DYN_MAP.get(dyn_raw, dyn_raw)
        matched.append((path, labels, note, dyn))

    n_workers = min(8, os.cpu_count() or 4)
    with ThreadPoolExecutor(max_workers=n_workers) as pool:
        durations = list(pool.map(audio_duration_seconds, [p for p, _, _, _ in matched]))

    rows = []
    for (path, labels, note, dyn), dur in zip(matched, durations):
        rel = path.relative_to(raw_dir).as_posix()
        rows.append({
            "file": rel,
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
                rel_in_ts = (rec.get("Path") or "").strip()
                wav_path = ts_dir / rel_in_ts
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

    # Fallback: parse Vn-ord-<note>-<dyn>-<str>-*.wav directly if CSV is absent
    for path in sorted(ts_dir.rglob("*.wav")):
        m = ORCHIDEA_RE.match(path.stem)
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
            "string": ORCHIDEA_STRING_MAP.get(m.group("str").lower(), "unknown"),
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
    "good_sounds": parse_good_sounds,
    "orchidea": parse_orchidea,
    "viotech120": parse_viotech120,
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


def write_manifest(rows: list[dict], out_path: Path) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with out_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=MANIFEST_FIELDS)
        writer.writeheader()
        writer.writerows(rows)


def main() -> int:
    ap = argparse.ArgumentParser(description="Build unified Phase 1 violin technique manifest CSV.")
    ap.add_argument("--raw-dir", type=Path, default=DEFAULT_RAW)
    ap.add_argument("--out", type=Path, default=DEFAULT_OUT)
    ap.add_argument("--sources", nargs="*", choices=list(PARSERS.keys()), default=None)
    ap.add_argument("--commercial-only", action="store_true", help="Exclude non-commercial / unverified sources.")
    args = ap.parse_args()

    rows = build_manifest(args.raw_dir, sources=args.sources, commercial_only=args.commercial_only)
    write_manifest(rows, args.out)
    print(f"Wrote {len(rows)} rows to {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
