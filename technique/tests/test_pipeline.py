#!/usr/bin/env python3
"""Unit tests for the Phase 1 violin technique pipeline (pure Python stdlib + ffmpeg)."""

from __future__ import annotations

import csv
import json
import math
import struct
import sys
import tempfile
import unittest
import wave
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parents[1] / "scripts"
sys.path.insert(0, str(SCRIPTS_DIR))

from audit_sample import run_audit  # noqa: E402
from build_manifest import build_manifest, write_manifest  # noqa: E402
from count_examples import analyze_manifest  # noqa: E402
from evaluate import evaluate_predictions, tune_thresholds  # noqa: E402
from make_splits import assign_splits  # noqa: E402
from prepare_audio import normalize_loudness, prepare_dataset, slice_windows, trim_silence  # noqa: E402


def write_sine_wav(path: Path, freq: float = 440.0, dur_s: float = 1.0, sr: int = 16000, amp: float = 0.25) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    n = int(dur_s * sr)
    samples = [int(round(amp * 32767 * math.sin(2 * math.pi * freq * i / sr))) for i in range(n)]
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(struct.pack(f"<{n}h", *samples))


class TestPhase1Pipeline(unittest.TestCase):
    def test_manifest_counts_splits_and_prep_end_to_end(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            raw = root / "raw"

            # Synthetic Iowa files (arco + pizzicato across strings)
            for idx, (tech, s, note) in enumerate([
                ("arco", "G", "G3"),
                ("arco", "D", "D4"),
                ("arco", "A", "A4"),
                ("arco", "E", "E5"),
                ("pizz", "G", "G3"),
                ("pizz", "D", "D4"),
                ("pizz", "A", "A4"),
                ("pizz", "E", "E5"),
            ]):
                write_sine_wav(
                    raw / "iowa" / "2012" / f"Violin.{tech}.ff.sul{s}.{note}.stereo.wav",
                    freq=220.0 + idx * 30.0,
                    dur_s=0.6,
                )

            # Synthetic VSCO 2 CE files (CC0, commercial_ok)
            write_sine_wav(raw / "vsco2_ce" / "Solo Violin" / "Arco Vib" / "LLVln_ArcoVib_A4_f.wav", freq=440.0, dur_s=0.7)
            write_sine_wav(raw / "vsco2_ce" / "Solo Violin" / "Pizz" / "LLVln_Pizz_A4_f_RR1.wav", freq=440.0, dur_s=0.5)
            write_sine_wav(raw / "vsco2_ce" / "Solo Violin" / "spic" / "LLVln_spic_A4_v2_rr1.wav", freq=440.0, dur_s=0.4)

            # Synthetic Philharmonia files (commercial_ok)
            write_sine_wav(raw / "philharmonia" / "violin" / "violin_A4_1_forte_arco-normal.wav", freq=440.0, dur_s=0.8)
            write_sine_wav(raw / "philharmonia" / "violin" / "violin_A4_025_forte_arco-spiccato.wav", freq=440.0, dur_s=0.4)
            write_sine_wav(raw / "philharmonia" / "violin" / "violin_A4_025_forte_arco-staccato.wav", freq=440.0, dur_s=0.4)
            write_sine_wav(raw / "philharmonia" / "violin" / "violin_A5_1_piano_natural-harmonic.wav", freq=880.0, dur_s=0.8)

            # Synthetic TinySOL file (CC BY 4.0, commercial_ok)
            write_sine_wav(raw / "tinysol" / "Strings" / "Violin" / "ordinario" / "Vn-ord-A4-mf-2c-N.wav", freq=440.0, dur_s=0.8)

            # Synthetic Orchidea files (non-commercial)
            write_sine_wav(raw / "orchidea" / "Vn-ord-A4-mf-2c.wav", freq=440.0, dur_s=0.8)
            write_sine_wav(raw / "orchidea" / "Vn-pizz_lv-A4-mf-2c.wav", freq=440.0, dur_s=0.5)
            write_sine_wav(raw / "orchidea" / "Vn-art_harm-A5-mf-2c.wav", freq=880.0, dur_s=0.8)

            # Commercial-only must include iowa, vsco2_ce, philharmonia, tinysol and exclude orchidea
            comm_rows = build_manifest(raw, commercial_only=True)
            self.assertEqual(len(comm_rows), 16)
            self.assertEqual({r["source"] for r in comm_rows}, {"iowa", "vsco2_ce", "philharmonia", "tinysol"})

            # Full manifest includes orchidea too
            all_rows = build_manifest(raw, commercial_only=False)
            self.assertEqual(len(all_rows), 19)
            manifest_path = root / "manifest.csv"
            write_manifest(all_rows, manifest_path)

            # Count audit
            report = analyze_manifest(manifest_path)
            self.assertEqual(report["techniques"]["detache"]["total_segments"], 8)
            self.assertEqual(report["techniques"]["pizzicato"]["total_segments"], 6)
            self.assertEqual(report["techniques"]["spiccato"]["total_segments"], 2)
            self.assertEqual(report["techniques"]["staccato"]["total_segments"], 1)
            self.assertEqual(report["techniques"]["harmonics"]["total_segments"], 2)
            self.assertIn("staccato", report["recommendation"]["defer_to_phase2"])

            # Leak-free split with unseen source holdout (vsco2_ce)
            labeled, summary = assign_splits(comm_rows, val_ratio=0.25, unseen_source="vsco2_ce", seed=42)
            self.assertEqual(summary["leakage_check"], "passed")
            self.assertEqual(summary["splits"]["test_unseen_source"]["segments"], 3)
            self.assertGreaterEqual(summary["splits"]["val"]["techniques"].get("detache", 0), 1)
            self.assertGreaterEqual(summary["splits"]["val"]["techniques"].get("pizzicato", 0), 1)
            train_recs = {r["recording_id"] for r in labeled if r["split"] == "train"}
            val_recs = {r["recording_id"] for r in labeled if r["split"] == "val"}
            self.assertEqual(len(train_recs & val_recs), 0)

            # Prepare audio with ffmpeg (both clean and denoised)
            splits_csv = root / "splits.csv"
            with splits_csv.open("w", newline="", encoding="utf-8") as f:
                w = csv.DictWriter(f, fieldnames=list(labeled[0].keys()))
                w.writeheader()
                w.writerows(labeled)

            prep_clean = prepare_dataset(splits_csv, raw, root / "prep_clean", denoise=False)
            prep_denoise = prepare_dataset(splits_csv, raw, root / "prep_denoise", denoise=True)
            self.assertEqual(len(prep_clean), 16)
            self.assertEqual(len(prep_denoise), 16)
            audit = run_audit(root / "prep_clean", samples_per_group=2, seed=42)
            self.assertEqual(audit["total_clips"], 16)
            self.assertEqual(audit["issues_count"], 0)
            for row in prep_clean:
                self.assertTrue((root / "prep_clean" / row["file"]).exists())

    def test_audio_dsp_helpers(self):
        sr = 16000
        silence = [0] * (sr // 2)
        tone = [int(3000 * math.sin(2 * math.pi * 440 * i / sr)) for i in range(sr)]
        trimmed = trim_silence(silence + tone + silence, sample_rate=sr)
        # Should drop most of the 1.0 s of silence while preserving 1.0 s tone + ~0.1 s margins
        self.assertLess(len(trimmed), int(1.3 * sr))
        self.assertGreater(len(trimmed), int(0.95 * sr))

        normed = normalize_loudness(tone, target_dbfs=-20.0)
        self.assertEqual(len(normed), len(tone))
        self.assertLessEqual(max(abs(s) for s in normed), 32767)

        long_sig = tone * 12  # 12 s > max 10 s
        wins = slice_windows(long_sig, sample_rate=sr, window_s=4.0, max_window_s=10.0, hop_s=4.0)
        self.assertEqual(len(wins), 3)

    def test_evaluation_metrics(self):
        preds = [
            {"file": "a.wav", "source": "iowa", "true_techniques": "detache", "prob_detache": "0.9", "prob_pizzicato": "0.1"},
            {"file": "b.wav", "source": "iowa", "true_techniques": "pizzicato", "prob_detache": "0.2", "prob_pizzicato": "0.85"},
            {"file": "c.wav", "source": "orchidea", "true_techniques": "detache;pizzicato", "prob_detache": "0.8", "prob_pizzicato": "0.7"},
        ]
        classes = ["detache", "pizzicato"]
        th = tune_thresholds(preds, classes)
        res = evaluate_predictions(preds, classes, th)
        self.assertEqual(res["overall"]["macro_f1"], 1.0)
        self.assertEqual(res["overall"]["micro_f1"], 1.0)
        self.assertEqual(res["per_technique"]["detache"]["support"], 2)


if __name__ == "__main__":
    unittest.main()
