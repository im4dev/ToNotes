#!/usr/bin/env python3
"""Genera una transcripción de REFERENCIA de una grabación para medir ToNotes.

Usa pYIN de librosa (offline: puede "ver el futuro" y suavizar con Viterbi, algo que un
motor en tiempo real no puede) más detección de ataques para separar notas repetidas.
No es una verdad absoluta, pero es mucho más fiable que el motor en tiempo real.

Uso:
    pip install librosa
    python bench/referencia.py grabacion.wav --min 180 --max 3600 > referencia.json
"""

import argparse
import json
import sys

import librosa
import numpy as np


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("audio")
    ap.add_argument("--min", type=float, default=180, help="frecuencia mínima (Hz)")
    ap.add_argument("--max", type=float, default=3600, help="frecuencia máxima (Hz)")
    ap.add_argument("--min-dur", type=float, default=0.04, help="duración mínima de nota (s)")
    args = ap.parse_args()

    sr = 48000
    y, _ = librosa.load(args.audio, sr=sr, mono=True)
    hop = 240  # 5 ms
    f0, voiced, prob = librosa.pyin(
        y, fmin=args.min, fmax=args.max, sr=sr, frame_length=4096, hop_length=hop
    )
    times = librosa.times_like(f0, sr=sr, hop_length=hop)
    onsets = set(
        np.round(
            librosa.onset.onset_detect(y=y, sr=sr, hop_length=hop, units="time", backtrack=False) / (hop / sr)
        ).astype(int).tolist()
    )

    notes, cur = [], None

    def close(end_idx):
        nonlocal cur
        if cur and times[end_idx] - cur["start"] >= args.min_dur:
            midis = np.array(cur["midis"])
            notes.append({
                "start": round(float(cur["start"]), 3),
                "end": round(float(times[end_idx]), 3),
                "midi": int(cur["midi"]),
                "cents": int(round(float(np.median(midis) - cur["midi"]) * 100)),
            })
        cur = None

    for i, (f, v) in enumerate(zip(f0, voiced)):
        if not v or np.isnan(f):
            if cur:
                close(i)
            continue
        m = librosa.hz_to_midi(f)
        n = int(round(m))
        # Nueva nota si cambia la altura (con tolerancia para vibrato) o hay un ataque.
        if cur is None or abs(m - cur["midi"]) > 0.6 or (i in onsets and i - cur["first"] > 8):
            if cur:
                close(i)
            cur = {"start": times[i], "midi": n, "midis": [], "first": i}
        cur["midis"].append(m)
    if cur:
        close(len(times) - 1)

    json.dump({"audio": args.audio, "notes": notes}, sys.stdout, indent=1)
    print(f"{len(notes)} notas de referencia", file=sys.stderr)


if __name__ == "__main__":
    main()
