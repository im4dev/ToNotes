#!/usr/bin/env python3
"""Phase 1 multi-label violin playing technique baseline trainer + ONNX exporter.

Implements Phase 1 Section 8:
  - Frozen pretrained encoder (`ast` default: MIT/ast-finetuned-audioset-10-10-0.4593;
    MERT excluded due to non-commercial license; `cnn` lightweight option for fast CPU smoke tests).
  - Multi-label classification head with BCEWithLogitsLoss or Focal Loss.
  - Optional fine-tuning (`--unfreeze-last-n N`).
  - Training-only audio augmentations (noise, synthetic RIR reverb, gain, bandpass/tilt EQ).
  - Quick trial subsetting (`--techniques detache,pizzicato`).
  - Exports predictions CSV for `evaluate.py` and `model.onnx` + `metadata.json` for ToNotes engine.

Intended to run on Google Colab or a rented GPU (see `technique/requirements.txt`).

Usage:
  # Quick 2-class sanity trial (Colab/GPU with frozen AST)
  python3 technique/scripts/train_baseline.py \
      --prep-dir technique/data/processed/clean \
      --techniques detache,pizzicato \
      --backbone ast --epochs 15 --out-dir technique/runs/trial_ast

  # Lightweight local CPU smoke test
  python3 technique/scripts/train_baseline.py \
      --prep-dir technique/data/processed/clean \
      --techniques detache,pizzicato \
      --backbone cnn --epochs 5 --out-dir technique/runs/smoke_cnn
"""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import json
import math
import random
import sys
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from evaluate import evaluate_predictions, render_markdown, tune_thresholds  # noqa: E402


def require_ml_deps():
    try:
        import numpy as np
        import torch
        import torch.nn as nn
        import torch.nn.functional as F
        from torch.utils.data import DataLoader, Dataset
        return np, torch, nn, F, DataLoader, Dataset
    except ImportError as exc:
        raise SystemExit(
            f"Missing ML dependency ({exc}). Install GPU/training requirements first:\n"
            "  pip install -r technique/requirements.txt"
        ) from exc


def load_wav_mono_float32(path: Path, np):
    with wave.open(str(path), "rb") as w:
        sr = w.getframerate()
        n = w.getnframes()
        raw = w.readframes(n)
    audio = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    return audio, sr


def augment_waveform(wav, sr: int, rng: random.Random, np):
    """Training-only augmentation (noise, synthetic RIR reverb, gain, slight pitch shift, filter)."""
    y = wav.copy()

    # 1. Slight pitch shift (-1.5 to +1.5 semitones via speed/pitch resample + pad/crop)
    if rng.random() < 0.35 and len(y) > 32:
        semitones = rng.uniform(-1.5, 1.5)
        rate = 2.0 ** (semitones / 12.0)
        new_len = max(16, int(round(len(y) / rate)))
        xp = np.linspace(0.0, 1.0, len(y), dtype=np.float32)
        x_new = np.linspace(0.0, 1.0, new_len, dtype=np.float32)
        shifted_wav = np.interp(x_new, xp, y).astype(np.float32)
        if len(shifted_wav) < len(y):
            y = np.pad(shifted_wav, (0, len(y) - len(shifted_wav)))
        else:
            y = shifted_wav[: len(y)]

    # 2. Gain perturbation (-6 to +6 dB)
    if rng.random() < 0.5:
        gain_db = rng.uniform(-6.0, 6.0)
        y = y * (10.0 ** (gain_db / 20.0))

    # 3. Simple synthetic room reverb via FFT convolution (exponentially decaying noise RIR)
    if rng.random() < 0.4:
        rt60 = rng.uniform(0.15, 0.75)
        rir_len = max(16, int(sr * min(rt60, 0.4)))
        t = np.arange(rir_len, dtype=np.float32) / sr
        decay = np.exp(-6.9078 * t / rt60)
        rir = np.random.randn(rir_len).astype(np.float32) * decay
        rir[0] = 1.0
        rir /= np.sqrt(np.sum(rir * rir)) + 1e-8
        wet = rng.uniform(0.1, 0.35)
        n_fft = 1 << (len(y) + rir_len - 1).bit_length()
        conv = np.fft.irfft(np.fft.rfft(y, n=n_fft) * np.fft.rfft(rir, n=n_fft), n=n_fft)[: len(y)].astype(np.float32)
        y = (1.0 - wet) * y + wet * conv

    # 4. Simple one-pole spectral tilt / phone-like filter coloration
    if rng.random() < 0.4:
        alpha = rng.uniform(-0.6, 0.6)
        shifted = np.concatenate(([0.0], y[:-1]))
        y = y + alpha * shifted

    # 5. Additive noise (SNR 10-30 dB)
    if rng.random() < 0.5:
        snr_db = rng.uniform(10.0, 30.0)
        sig_rms = float(np.sqrt(np.mean(y * y)) + 1e-8)
        noise_rms = sig_rms / (10.0 ** (snr_db / 20.0))
        y = y + np.random.randn(len(y)).astype(np.float32) * noise_rms

    return np.clip(y, -1.0, 1.0)


_MEL_CACHE: dict[tuple[int, int, int], object] = {}
_HANN_CACHE: dict[int, object] = {}


def _get_mel_filterbank(sr: int, n_mels: int, n_fft: int, np):
    key = (sr, n_mels, n_fft)
    fb = _MEL_CACHE.get(key)
    if fb is not None:
        return fb

    def hz_to_mel(hz):
        return 2595.0 * np.log10(1.0 + hz / 700.0)

    def mel_to_hz(mel):
        return 700.0 * (10.0 ** (mel / 2595.0) - 1.0)

    mel_pts = np.linspace(hz_to_mel(60.0), hz_to_mel(sr / 2.0), n_mels + 2)
    hz_pts = mel_to_hz(mel_pts)
    bins = np.floor((n_fft + 1) * hz_pts / sr).astype(int)
    fb = np.zeros((n_mels, n_fft // 2 + 1), dtype=np.float32)
    for m in range(1, n_mels + 1):
        f_l, f_c, f_r = bins[m - 1], bins[m], bins[m + 1]
        for k in range(f_l, f_c):
            if f_c > f_l:
                fb[m - 1, k] = (k - f_l) / (f_c - f_l)
        for k in range(f_c, f_r):
            if f_r > f_c:
                fb[m - 1, k] = (f_r - k) / (f_r - f_c)
    _MEL_CACHE[key] = fb
    return fb


def log_mel_spectrogram(wav, sr: int, n_mels: int, n_fft: int, hop_length: int, np):
    """Pure numpy/torch-free log-mel spectrogram (matches ONNX-friendly input)."""
    if len(wav) < n_fft:
        wav = np.pad(wav, (0, n_fft - len(wav)))
    window = _HANN_CACHE.get(n_fft)
    if window is None:
        window = np.hanning(n_fft).astype(np.float32)
        _HANN_CACHE[n_fft] = window
    n_frames = 1 + (len(wav) - n_fft) // hop_length
    frames = np.lib.stride_tricks.as_strided(
        wav,
        shape=(n_frames, n_fft),
        strides=(wav.strides[0] * hop_length, wav.strides[0]),
    )
    mag_sq = np.abs(np.fft.rfft(frames * window, axis=1)) ** 2
    fb = _get_mel_filterbank(sr, n_mels, n_fft, np)
    mel_spec = np.maximum(mag_sq @ fb.T, 1e-10)
    log_mel = np.log(mel_spec).astype(np.float32)
    log_mel = (log_mel - log_mel.mean()) / (log_mel.std() + 1e-6)
    return log_mel  # [frames, n_mels]


def build_models(
    backbone: str,
    num_classes: int,
    unfreeze_last_n: int,
    nn,
    torch=None,
    beats_checkpoint: Path | None = None,
    beats_repo: Path | None = None,
):
    if backbone == "cnn":
        class SmallMelCNN(nn.Module):
            """Lightweight CNN for quick local CPU pipeline verification."""

            def __init__(self, n_classes: int):
                super().__init__()
                self.net = nn.Sequential(
                    nn.Conv2d(1, 24, kernel_size=3, padding=1),
                    nn.BatchNorm2d(24),
                    nn.ReLU(),
                    nn.MaxPool2d(2),
                    nn.Conv2d(24, 48, kernel_size=3, padding=1),
                    nn.BatchNorm2d(48),
                    nn.ReLU(),
                    nn.MaxPool2d(2),
                    nn.Conv2d(48, 96, kernel_size=3, padding=1),
                    nn.BatchNorm2d(96),
                    nn.ReLU(),
                    nn.AdaptiveAvgPool2d((1, 1)),
                    nn.Flatten(),
                    nn.Dropout(0.25),
                    nn.Linear(96, n_classes),
                )

            def forward(self, input_features):
                # input_features: [B, T, M]
                x = input_features.unsqueeze(1)
                return self.net(x)

        return SmallMelCNN(num_classes), None

    if backbone == "ast":
        from transformers import ASTFeatureExtractor, ASTModel

        model_id = "MIT/ast-finetuned-audioset-10-10-0.4593"
        extractor = ASTFeatureExtractor.from_pretrained(model_id)
        encoder = ASTModel.from_pretrained(model_id)

        for p in encoder.parameters():
            p.requires_grad = False
        if unfreeze_last_n > 0:
            layers = next(
                m
                for m in (
                    getattr(getattr(encoder, "encoder", None), "layer", None),
                    getattr(encoder, "layers", None),
                    getattr(encoder, "layer", None),
                )
                if m is not None
            )
            for layer in layers[-unfreeze_last_n:]:
                for param in layer.parameters():
                    param.requires_grad = True
            if hasattr(encoder, "layernorm"):
                for param in encoder.layernorm.parameters():
                    param.requires_grad = True

        hidden = encoder.config.hidden_size

        class ASTTechniqueClassifier(nn.Module):
            def __init__(self):
                super().__init__()
                self.encoder = encoder
                self.head = nn.Sequential(
                    nn.LayerNorm(hidden),
                    nn.Dropout(0.2),
                    nn.Linear(hidden, num_classes),
                )

            def forward(self, input_features):
                out = self.encoder(input_values=input_features)
                return self.head(out.pooler_output)

        return ASTTechniqueClassifier(), extractor

    if backbone == "beats":
        if not beats_checkpoint or not beats_checkpoint.exists():
            raise SystemExit(
                "For --backbone beats, pass --beats-checkpoint /path/to/BEATs_iter3_plus_AS2M.pt "
                "(and --beats-repo /path/to/unilm/beats if BEATs.py is not on PYTHONPATH)."
            )
        if beats_repo and beats_repo.exists():
            sys.path.insert(0, str(beats_repo))
        try:
            from BEATs import BEATs, BEATsConfig
        except ImportError as exc:
            raise SystemExit(
                f"Could not import BEATs ({exc}). Clone microsoft/unilm (beats/ folder) and pass --beats-repo."
            ) from exc

        ckpt = torch.load(str(beats_checkpoint), map_location="cpu", weights_only=False)
        cfg = BEATsConfig(ckpt["cfg"])
        encoder = BEATs(cfg)
        encoder.load_state_dict(ckpt["model"])
        encoder.predictor = None

        for p in encoder.parameters():
            p.requires_grad = False
        if unfreeze_last_n > 0 and hasattr(encoder, "encoder") and hasattr(encoder.encoder, "layers"):
            for layer in encoder.encoder.layers[-unfreeze_last_n:]:
                for p in layer.parameters():
                    p.requires_grad = True

        hidden = cfg.encoder_embed_dim

        class BEATsTechniqueClassifier(nn.Module):
            def __init__(self):
                super().__init__()
                self.encoder = encoder
                self.head = nn.Sequential(
                    nn.LayerNorm(hidden),
                    nn.Dropout(0.2),
                    nn.Linear(hidden, num_classes),
                )

            def forward(self, input_features):
                # input_features: raw mono 16 kHz waveform [B, T]
                padding_mask = torch.zeros(input_features.shape, dtype=torch.bool, device=input_features.device)
                reps = self.encoder.extract_features(input_features, padding_mask=padding_mask)[0]
                pooled = reps.mean(dim=1)
                return self.head(pooled)

        return BEATsTechniqueClassifier(), None

    raise ValueError(f"Unsupported backbone: {backbone}")


def make_loss(loss_name: str, pos_weight, nn, F):
    if loss_name == "bce":
        return nn.BCEWithLogitsLoss(pos_weight=pos_weight)
    if loss_name == "focal":
        class MultiLabelFocalLoss(nn.Module):
            def __init__(self, gamma: float = 2.0):
                super().__init__()
                self.gamma = gamma

            def forward(self, logits, targets):
                bce = F.binary_cross_entropy_with_logits(logits, targets, reduction="none", pos_weight=pos_weight)
                pt = (-bce).exp()
                return (((1.0 - pt) ** self.gamma) * bce).mean()

        return MultiLabelFocalLoss()
    raise ValueError(f"Unsupported loss: {loss_name}")


def main() -> int:
    ap = argparse.ArgumentParser(description="Train Phase 1 violin technique multi-label baseline.")
    ap.add_argument("--prep-dir", type=Path, required=True, help="Directory created by prepare_audio.py")
    ap.add_argument("--out-dir", type=Path, required=True, help="Output directory for checkpoints, preds, ONNX.")
    ap.add_argument("--backbone", choices=["ast", "beats", "cnn"], default="ast")
    ap.add_argument("--beats-checkpoint", type=Path, default=None, help="Path to BEATs .pt checkpoint.")
    ap.add_argument("--beats-repo", type=Path, default=None, help="Path to microsoft/unilm beats/ directory.")
    ap.add_argument("--techniques", type=str, default=None, help="Comma-separated subset (e.g. detache,pizzicato).")
    ap.add_argument("--loss", choices=["bce", "focal"], default="bce")
    ap.add_argument("--unfreeze-last-n", type=int, default=0, help="0 = frozen encoder baseline; >0 = fine-tune.")
    ap.add_argument("--window-s", type=float, default=4.0)
    ap.add_argument("--epochs", type=int, default=15)
    ap.add_argument("--batch-size", type=int, default=16)
    ap.add_argument("--lr", type=float, default=1e-3)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--export-onnx", action="store_true")
    args = ap.parse_args()

    np, torch, nn, F, DataLoader, Dataset = require_ml_deps()

    random.seed(args.seed)
    np.random.seed(args.seed)
    torch.manual_seed(args.seed)

    prep_cfg = json.loads((args.prep_dir / "prep_config.json").read_text())
    sr = int(prep_cfg["sample_rate"])
    with (args.prep_dir / "manifest_prepared.csv").open("r", newline="", encoding="utf-8") as f:
        manifest_rows = list(csv.DictReader(f))

    if args.techniques:
        classes = [t.strip() for t in args.techniques.split(",") if t.strip()]
    else:
        seen = sorted({t.strip() for r in manifest_rows for t in r["techniques"].split(";") if t.strip()})
        classes = seen
    class_to_idx = {c: i for i, c in enumerate(classes)}

    def keep_row(r: dict) -> bool:
        techs = {t.strip() for t in r["techniques"].split(";") if t.strip()}
        return bool(techs & set(classes))

    train_rows = [r for r in manifest_rows if r.get("split") == "train" and keep_row(r)]
    val_rows = [r for r in manifest_rows if r.get("split") == "val" and keep_row(r)]
    unseen_rows = [r for r in manifest_rows if r.get("split") == "test_unseen_source" and keep_row(r)]

    if not train_rows or not val_rows:
        raise SystemExit(f"Need non-empty train ({len(train_rows)}) and val ({len(val_rows)}) splits.")

    model, ast_extractor = build_models(
        args.backbone,
        len(classes),
        args.unfreeze_last_n,
        nn,
        torch=torch,
        beats_checkpoint=args.beats_checkpoint,
        beats_repo=args.beats_repo,
    )
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model.to(device)

    target_samples = int(round(args.window_s * sr))

    class ViolinTechniqueDataset(Dataset):
        def __init__(self, rows: list[dict], train: bool):
            self.rows = rows
            self.train = train
            self.rng = random.Random(args.seed + (0 if train else 999))

        def __len__(self):
            return len(self.rows)

        def __getitem__(self, idx: int):
            r = self.rows[idx]
            wav, file_sr = load_wav_mono_float32(args.prep_dir / r["file"], np)
            if file_sr != sr:
                raise ValueError(f"Expected {sr} Hz, got {file_sr} Hz in {r['file']}")

            # Pad or crop to fixed window length
            if len(wav) < target_samples:
                pad_total = target_samples - len(wav)
                pad_left = self.rng.randint(0, pad_total // 4) if self.train else 0
                wav = np.pad(wav, (pad_left, pad_total - pad_left))
            elif len(wav) > target_samples:
                offset = self.rng.randint(0, len(wav) - target_samples) if self.train else 0
                wav = wav[offset : offset + target_samples]

            if self.train:
                wav = augment_waveform(wav, sr, self.rng, np)

            if args.backbone == "ast":
                feats = ast_extractor(wav, sampling_rate=sr, return_tensors="pt")["input_values"][0]
            elif args.backbone == "beats":
                feats = torch.from_numpy(wav)
            else:
                mel = log_mel_spectrogram(wav, sr=sr, n_mels=64, n_fft=512, hop_length=160, np=np)
                feats = torch.from_numpy(mel)

            y = np.zeros(len(classes), dtype=np.float32)
            for t in r["techniques"].split(";"):
                t = t.strip()
                if t in class_to_idx:
                    y[class_to_idx[t]] = 1.0
            return feats, torch.from_numpy(y), idx

    use_cuda = device.type == "cuda"
    dl_kw = {"pin_memory": use_cuda}
    train_loader = DataLoader(ViolinTechniqueDataset(train_rows, train=True), batch_size=args.batch_size, shuffle=True, **dl_kw)
    val_loader = DataLoader(ViolinTechniqueDataset(val_rows, train=False), batch_size=args.batch_size, shuffle=False, **dl_kw)
    unseen_loader = (
        DataLoader(ViolinTechniqueDataset(unseen_rows, train=False), batch_size=args.batch_size, shuffle=False, **dl_kw)
        if unseen_rows
        else None
    )

    # Inverse-frequency pos_weight capped at 10.0 to stabilize rare classes
    pos_counts = np.zeros(len(classes), dtype=np.float32)
    for r in train_rows:
        for t in r["techniques"].split(";"):
            t = t.strip()
            if t in class_to_idx:
                pos_counts[class_to_idx[t]] += 1.0
    neg_counts = len(train_rows) - pos_counts
    pos_weight_np = np.clip(neg_counts / np.maximum(pos_counts, 1.0), 0.5, 10.0)
    pos_weight = torch.tensor(pos_weight_np, dtype=torch.float32, device=device)

    criterion = make_loss(args.loss, pos_weight, nn, F)
    optimizer = torch.optim.AdamW([p for p in model.parameters() if p.requires_grad], lr=args.lr, weight_decay=1e-4)

    def predict_rows(loader, src_rows: list[dict]) -> list[dict]:
        model.eval()
        out_rows = []
        with torch.inference_mode(), torch.amp.autocast(device.type, dtype=torch.float16, enabled=use_cuda):
            for feats, _, idxs in loader:
                logits = model(feats.to(device, non_blocking=use_cuda))
                probs = torch.sigmoid(logits).cpu().numpy()
                for i_local, r_idx in enumerate(idxs.tolist()):
                    r = src_rows[r_idx]
                    rec = {
                        "file": r["file"],
                        "split": r.get("split", ""),
                        "source": r.get("source", ""),
                        "true_techniques": r["techniques"],
                    }
                    for ci, cname in enumerate(classes):
                        rec[f"prob_{cname}"] = f"{float(probs[i_local, ci]):.6f}"
                    out_rows.append(rec)
        return out_rows

    args.out_dir.mkdir(parents=True, exist_ok=True)
    best_f1 = -1.0
    best_ckpt = args.out_dir / "best.pt"
    history = []

    scaler = torch.amp.GradScaler("cuda", enabled=use_cuda)
    for epoch in range(1, args.epochs + 1):
        model.train()
        loss_sum = 0.0
        n_batches = 0
        for feats, targets, _ in train_loader:
            optimizer.zero_grad(set_to_none=True)
            with torch.amp.autocast(device.type, dtype=torch.float16, enabled=use_cuda):
                logits = model(feats.to(device, non_blocking=use_cuda))
                loss = criterion(logits, targets.to(device, non_blocking=use_cuda))
            scaler.scale(loss).backward()
            scaler.step(optimizer)
            scaler.update()
            loss_sum += float(loss.item())
            n_batches += 1

        val_preds = predict_rows(val_loader, val_rows)
        val_eval = evaluate_predictions(val_preds, classes)
        val_f1 = val_eval["overall"]["macro_f1"]
        avg_loss = loss_sum / max(1, n_batches)
        history.append({"epoch": epoch, "train_loss": round(avg_loss, 4), "val_macro_f1": val_f1})
        print(f"[epoch {epoch:02d}/{args.epochs}] train_loss={avg_loss:.4f} val_macro_f1={val_f1:.4f}", flush=True)

        if val_f1 > best_f1:
            best_f1 = val_f1
            torch.save({"model_state": model.state_dict(), "classes": classes, "args": vars(args)}, best_ckpt)

    # Reload best checkpoint and export final predictions + metadata
    ckpt = torch.load(best_ckpt, map_location=device, weights_only=False)
    model.load_state_dict(ckpt["model_state"])

    val_preds = predict_rows(val_loader, val_rows)
    thresholds = tune_thresholds(val_preds, classes)
    val_eval = evaluate_predictions(val_preds, classes, thresholds)

    def save_preds(path: Path, pred_rows: list[dict]):
        with path.open("w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=list(pred_rows[0].keys()))
            w.writeheader()
            w.writerows(pred_rows)

    save_preds(args.out_dir / "val_preds.csv", val_preds)

    unseen_eval = None
    if unseen_loader is not None:
        unseen_preds = predict_rows(unseen_loader, unseen_rows)
        save_preds(args.out_dir / "unseen_preds.csv", unseen_preds)
        unseen_eval = evaluate_predictions(unseen_preds, classes, thresholds)

    if args.export_onnx:
        model.eval()
        sample_feats, _, _ = ViolinTechniqueDataset(val_rows[:1], train=False)[0]
        dummy = sample_feats.unsqueeze(0).to(device)
        onnx_path = args.out_dir / "model.onnx"
        export_kwargs = {
            "input_names": ["input_features"],
            "output_names": ["logits"],
            "dynamic_axes": {"input_features": {0: "batch"}, "logits": {0: "batch"}},
            "opset_version": 18,
        }
        try:
            torch.onnx.export(model, (dummy,), str(onnx_path), dynamo=False, **export_kwargs)
        except TypeError:
            torch.onnx.export(model, (dummy,), str(onnx_path), **export_kwargs)
        print(f"Exported ONNX model to {onnx_path}")

    encoder_name = {
        "ast": "MIT/ast-finetuned-audioset-10-10-0.4593",
        "beats": str(args.beats_checkpoint.name) if args.beats_checkpoint else "beats",
        "cnn": "small-mel-cnn",
    }[args.backbone]
    metadata = {
        "schema_version": 1,
        "model_name": "tonotes-violin-technique-baseline",
        "encoder": encoder_name,
        "input_type": "waveform" if args.backbone == "beats" else "mel_spectrogram",
        "sample_rate": sr,
        "window_seconds": args.window_s,
        "denoise": bool(prep_cfg.get("denoise", False)),
        "loudness_target_dbfs": float(prep_cfg.get("loudness_target_dbfs", -20.0)),
        "classes": classes,
        "thresholds": thresholds,
        "training": {
            "seed": args.seed,
            "epochs": args.epochs,
            "loss": args.loss,
            "unfreeze_last_n": args.unfreeze_last_n,
            "sources": sorted({r["source"] for r in train_rows}),
            "created_at": dt.datetime.now(dt.timezone.utc).isoformat(),
            "history": history,
        },
        "metrics": {
            "val_macro_f1": val_eval["overall"]["macro_f1"],
            "unseen_source_macro_f1": unseen_eval["overall"]["macro_f1"] if unseen_eval else None,
        },
    }
    (args.out_dir / "metadata.json").write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")
    eval_md = render_markdown(val_eval, unseen_eval)
    (args.out_dir / "eval_report.md").write_text(eval_md, encoding="utf-8")
    (args.out_dir / "eval_report.json").write_text(
        json.dumps({"val": val_eval, "unseen_source": unseen_eval}, indent=2) + "\n", encoding="utf-8"
    )
    print(eval_md)
    return 0


if __name__ == "__main__":
    sys.exit(main())
