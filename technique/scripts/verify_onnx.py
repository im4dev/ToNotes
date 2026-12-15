#!/usr/bin/env python3
"""Verify exported model.onnx + metadata.json contract with onnxruntime."""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

import numpy as np
import onnxruntime as ort

sys.path.insert(0, str(Path(__file__).resolve().parent))
from train_baseline import load_wav_mono_float32, log_mel_spectrogram  # noqa: E402


def sigmoid(x: np.ndarray) -> np.ndarray:
    return 1.0 / (1.0 + np.exp(-x))


def main() -> int:
    ap = argparse.ArgumentParser(description="Verify ONNX model bundle against model_contract.md.")
    ap.add_argument("--run-dir", type=Path, required=True)
    ap.add_argument("--wav", type=Path, default=None, help="Optional prepared 16 kHz mono WAV to infer.")
    args = ap.parse_args()

    meta_path = args.run_dir / "metadata.json"
    onnx_path = args.run_dir / "model.onnx"
    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    sess = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])

    in_name = sess.get_inputs()[0].name
    out_name = sess.get_outputs()[0].name
    sr = int(meta["sample_rate"])
    win_n = int(round(float(meta["window_seconds"]) * sr))

    if args.wav and args.wav.exists():
        wav, file_sr = load_wav_mono_float32(args.wav, np)
        if file_sr != sr:
            raise SystemExit(f"Expected {sr} Hz, got {file_sr} Hz")
        if len(wav) < win_n:
            wav = np.pad(wav, (0, win_n - len(wav)))
        else:
            wav = wav[:win_n]
    else:
        wav = np.zeros(win_n, dtype=np.float32)

    if meta["input_type"] == "waveform":
        inp = wav[None, :].astype(np.float32)
    else:
        mel = log_mel_spectrogram(wav, sr=sr, n_mels=64, n_fft=512, hop_length=160, np=np)
        inp = mel[None, :, :].astype(np.float32)

    logits = sess.run([out_name], {in_name: inp})[0][0]
    probs = sigmoid(logits)
    classes = meta["classes"]
    assert len(probs) == len(classes), f"Expected {len(classes)} outputs, got {len(probs)}"
    assert all(0.0 <= float(p) <= 1.0 and not math.isnan(float(p)) for p in probs)

    print(f"ONNX OK: {onnx_path.name} ({onnx_path.stat().st_size / 1024:.1f} KB)")
    print(f"  input={in_name}{list(inp.shape)} -> output={out_name}{list(logits.shape)}")
    for c, p in zip(classes, probs):
        th = meta["thresholds"].get(c, 0.5)
        flag = "ACTIVE" if p >= th else "-"
        print(f"  {c:12s}: prob={float(p):.4f} (th={th:.2f}) {flag}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
