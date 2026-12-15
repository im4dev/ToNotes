# Engine Model Artifact Contract

The Phase 1 training pipeline exports a self-contained model bundle so the JavaScript `tonotes` engine can load it later (e.g., via `onnxruntime-web` or `onnxruntime-node`) without depending on Python.

## Bundle Layout

```
model_bundle/
├── model.onnx          # Multi-label technique classifier (opset >= 17)
└── metadata.json       # Preprocessing params, class order, thresholds, provenance
```

## ONNX Input / Output Tensors

| Tensor | Shape | Dtype | Description |
|---|---|---|---|
| `input_features` (or `audio`) | `[batch, ...]` | `float32` | Either raw mono 16 kHz waveform `[B, T]` or log-mel spectrogram `[B, frames, n_mels]` as declared in `metadata.json`. |
| `logits` | `[batch, num_classes]` | `float32` | Unnormalized logits per technique. Apply `sigmoid(logits)` to obtain independent probabilities in `[0, 1]`. |

## `metadata.json` Schema

```json
{
  "schema_version": 1,
  "model_name": "tonotes-violin-technique-baseline",
  "encoder": "MIT/ast-finetuned-audioset-10-10-0.4593",
  "input_type": "mel_spectrogram",
  "sample_rate": 16000,
  "window_seconds": 4.0,
  "denoise": false,
  "loudness_target_dbfs": -20.0,
  "classes": ["detache", "pizzicato"],
  "thresholds": {
    "detache": 0.5,
    "pizzicato": 0.5
  },
  "training": {
    "seed": 42,
    "sources": ["iowa"],
    "commercial_only": true,
    "created_at": "2026-12-15T00:00:00Z"
  },
  "metrics": {
    "val_macro_f1": null,
    "unseen_source_macro_f1": null
  }
}
```
