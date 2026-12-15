#!/usr/bin/env python3
"""Prepare canonical mono 16 kHz WAV segments via ffmpeg.

Implements Phase 1 Section 7 (docs/audio_preparation.md):
  1. Decode & convert to mono 16 kHz PCM WAV.
  2. Trim leading/trailing long silences (preserving 50 ms onset/release safety margin).
  3. Slice segments > max_window_s into windows in [min_window_s, window_s] while preserving recording_id.
  4. Peak-limited RMS loudness normalization (default -20 dBFS, capped +/-12 dB gain, -1 dBFS ceiling).
  5. Optional stationary noise cleanup (`--denoise`) for matched A/B experiments.

Usage:
  python3 technique/scripts/prepare_audio.py --manifest technique/data/splits/splits.csv
  python3 technique/scripts/prepare_audio.py --manifest technique/data/splits/splits.csv --denoise
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import math
import os
import struct
import subprocess
import sys
import wave
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_RAW_DIR = ROOT / "data" / "raw"
DEFAULT_MANIFEST = ROOT / "data" / "splits" / "splits.csv"
DEFAULT_OUT_BASE = ROOT / "data" / "processed"


def decode_to_pcm16(
    src_path: Path,
    start_s: float,
    end_s: float,
    sample_rate: int = 16000,
    denoise: bool = False,
) -> list[int]:
    """Decode audio segment to mono int16 samples using ffmpeg."""
    af_filters = []
    if denoise:
        # Gentle high-pass below violin G3 (196 Hz) + mild stationary FFT denoiser
        af_filters.append("highpass=f=120")
        af_filters.append("afftdn=nf=-35:nr=6")

    cmd = ["ffmpeg", "-v", "error", "-i", str(src_path)]
    if start_s > 0.0:
        cmd.extend(["-ss", f"{start_s:.4f}"])
    if end_s > start_s:
        cmd.extend(["-t", f"{end_s - start_s:.4f}"])
    if af_filters:
        cmd.extend(["-af", ",".join(af_filters)])
    cmd.extend(["-ac", "1", "-ar", str(sample_rate), "-f", "s16le", "-"])

    r = subprocess.run(cmd, capture_output=True, check=False)
    if r.returncode != 0:
        raise RuntimeError(f"ffmpeg failed on {src_path}: {r.stderr.decode('utf-8', errors='replace')}")
    n = len(r.stdout) // 2
    if n == 0:
        return []
    return list(struct.unpack(f"<{n}h", r.stdout[: n * 2]))


def trim_silence(
    samples: list[int],
    sample_rate: int = 16000,
    threshold_db: float = -45.0,
    margin_s: float = 0.05,
    frame_ms: float = 20.0,
) -> list[int]:
    """Trim leading and trailing silence below threshold_db while keeping margin_s."""
    if not samples:
        return samples
    frame_len = max(1, int(sample_rate * frame_ms / 1000.0))
    thresh_rms = (10.0 ** (threshold_db / 20.0)) * 32768.0
    thresh_sq = thresh_rms * thresh_rms

    n_frames = len(samples) // frame_len
    if n_frames == 0:
        return samples

    first_active = None
    last_active = None
    for fi in range(n_frames):
        lo = fi * frame_len
        hi = lo + frame_len
        mean_sq = sum(s * s for s in samples[lo:hi]) / frame_len
        if mean_sq >= thresh_sq:
            if first_active is None:
                first_active = lo
            last_active = hi

    if first_active is None or last_active is None:
        return samples

    margin = int(sample_rate * margin_s)
    start = max(0, first_active - margin)
    end = min(len(samples), last_active + margin)
    return samples[start:end]


def normalize_loudness(
    samples: list[int],
    target_dbfs: float = -20.0,
    max_gain_db: float = 12.0,
    peak_ceiling_dbfs: float = -1.0,
) -> list[int]:
    """Capped RMS loudness normalization with peak ceiling (preserves relative dynamics)."""
    if not samples:
        return samples
    mean_sq = sum(s * s for s in samples) / len(samples)
    if mean_sq <= 0:
        return samples
    rms = math.sqrt(mean_sq) / 32768.0
    cur_dbfs = 20.0 * math.log10(max(rms, 1e-9))
    gain_db = max(-max_gain_db, min(max_gain_db, target_dbfs - cur_dbfs))
    gain = 10.0 ** (gain_db / 20.0)

    peak = max(abs(s) for s in samples) / 32768.0
    ceiling = 10.0 ** (peak_ceiling_dbfs / 20.0)
    if peak * gain > ceiling and peak > 0:
        gain = ceiling / peak

    return [max(-32768, min(32767, int(round(s * gain)))) for s in samples]


def slice_windows(
    samples: list[int],
    sample_rate: int = 16000,
    min_window_s: float = 2.0,
    max_window_s: float = 10.0,
    window_s: float = 4.0,
    hop_s: float = 4.0,
) -> list[tuple[float, float, list[int]]]:
    """Return windows in [min_window_s, max_window_s]; keep shorter clips intact."""
    dur = len(samples) / float(sample_rate)
    if dur <= max_window_s:
        return [(0.0, dur, samples)]

    win_n = int(round(window_s * sample_rate))
    hop_n = int(round(hop_s * sample_rate))
    min_n = int(round(min_window_s * sample_rate))
    out = []
    pos = 0
    while pos < len(samples):
        chunk = samples[pos : pos + win_n]
        if len(chunk) < min_n and out:
            break
        out.append((pos / sample_rate, (pos + len(chunk)) / sample_rate, chunk))
        pos += hop_n
    return out


def write_wav_pcm16(path: Path, samples: list[int], sample_rate: int = 16000) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sample_rate)
        w.writeframes(struct.pack(f"<{len(samples)}h", *samples))


def _process_one_row(
    row: dict,
    raw_dir: Path,
    audio_root: Path,
    sample_rate: int,
    denoise: bool,
    target_dbfs: float,
    window_s: float,
    max_window_s: float,
) -> list[dict]:
    src_path = raw_dir / row["file"]
    if not src_path.exists():
        print(f"[warn] missing audio file: {src_path}", file=sys.stderr)
        return []

    start_s = float(row["start_s"])
    end_s = float(row["end_s"])
    samples = decode_to_pcm16(src_path, start_s, end_s, sample_rate=sample_rate, denoise=denoise)
    if not samples:
        return []

    samples = trim_silence(samples, sample_rate=sample_rate)
    samples = normalize_loudness(samples, target_dbfs=target_dbfs)
    is_train = row.get("split") == "train"
    hop = window_s / 2.0 if is_train else window_s
    windows = slice_windows(
        samples,
        sample_rate=sample_rate,
        window_s=window_s,
        max_window_s=max_window_s,
        hop_s=hop,
    )

    key_base = f"{row['file']}|{row['start_s']}|{row['end_s']}"
    short_hash = hashlib.sha1(key_base.encode("utf-8")).hexdigest()[:10]
    stem = Path(row["file"]).stem

    out_rows: list[dict] = []
    for wi, (_w0, _w1, chunk) in enumerate(windows):
        rel_wav = Path(row["source"]) / f"{stem}_{short_hash}_w{wi:02d}.wav"
        dest = audio_root / rel_wav
        write_wav_pcm16(dest, chunk, sample_rate=sample_rate)

        new_row = dict(row)
        new_row["file"] = (Path("audio") / rel_wav).as_posix()
        new_row["start_s"] = "0.00"
        new_row["end_s"] = f"{len(chunk) / float(sample_rate):.2f}"
        new_row["source_file"] = row["file"]
        new_row["window_index"] = str(wi)
        out_rows.append(new_row)
    return out_rows


def prepare_dataset(
    manifest_path: Path,
    raw_dir: Path,
    out_dir: Path,
    sample_rate: int = 16000,
    denoise: bool = False,
    target_dbfs: float = -20.0,
    window_s: float = 4.0,
    max_window_s: float = 10.0,
    limit: int | None = None,
    workers: int | None = None,
) -> list[dict]:
    with manifest_path.open("r", newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    if limit is not None:
        rows = rows[:limit]

    audio_root = out_dir / "audio"
    n_workers = workers or min(8, os.cpu_count() or 4)
    results_by_idx: list[list[dict]] = [[] for _ in range(len(rows))]
    done = 0

    with ThreadPoolExecutor(max_workers=n_workers) as pool:
        futs = {
            pool.submit(
                _process_one_row,
                row,
                raw_dir,
                audio_root,
                sample_rate,
                denoise,
                target_dbfs,
                window_s,
                max_window_s,
            ): idx
            for idx, row in enumerate(rows)
        }
        for fut in as_completed(futs):
            idx = futs[fut]
            results_by_idx[idx] = fut.result()
            done += 1
            if done % 200 == 0 or done == len(rows):
                total_clips = sum(len(x) for x in results_by_idx)
                print(f"[prepare] {done}/{len(rows)} rows processed -> {total_clips} clips", flush=True)

    prepared_rows = [item for chunk in results_by_idx for item in chunk]

    out_dir.mkdir(parents=True, exist_ok=True)
    out_csv = out_dir / "manifest_prepared.csv"
    if prepared_rows:
        with out_csv.open("w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=list(prepared_rows[0].keys()))
            w.writeheader()
            w.writerows(prepared_rows)

    meta = {
        "source_manifest": str(manifest_path),
        "sample_rate": sample_rate,
        "channels": 1,
        "denoise": denoise,
        "loudness_target_dbfs": target_dbfs,
        "window_s": window_s,
        "max_window_s": max_window_s,
        "prepared_clips": len(prepared_rows),
    }
    (out_dir / "prep_config.json").write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
    return prepared_rows


def main() -> int:
    ap = argparse.ArgumentParser(description="Prepare mono 16 kHz WAV clips for Phase 1 training/eval.")
    ap.add_argument("--manifest", type=Path, default=DEFAULT_MANIFEST)
    ap.add_argument("--raw-dir", type=Path, default=DEFAULT_RAW_DIR)
    ap.add_argument("--out-dir", type=Path, default=None)
    ap.add_argument("--sample-rate", type=int, default=16000)
    ap.add_argument("--denoise", action="store_true", help="Enable mild high-pass + FFT noise cleanup (A/B variant).")
    ap.add_argument("--target-dbfs", type=float, default=-20.0)
    ap.add_argument("--window-s", type=float, default=4.0)
    ap.add_argument("--max-window-s", type=float, default=10.0)
    ap.add_argument("--limit", type=int, default=None, help="Optional cap on rows (for quick smoke test).")
    ap.add_argument("--workers", type=int, default=None, help="Parallel worker threads for ffmpeg.")
    args = ap.parse_args()

    out_dir = args.out_dir or (DEFAULT_OUT_BASE / ("denoised" if args.denoise else "clean"))
    rows = prepare_dataset(
        manifest_path=args.manifest,
        raw_dir=args.raw_dir,
        out_dir=out_dir,
        sample_rate=args.sample_rate,
        denoise=args.denoise,
        target_dbfs=args.target_dbfs,
        window_s=args.window_s,
        max_window_s=args.max_window_s,
        limit=args.limit,
        workers=args.workers,
    )
    print(f"Prepared {len(rows)} clips in {out_dir}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
