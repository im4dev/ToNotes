# Violin Playing Technique Identification (Phase 1)

Phase 1 baseline pipeline for multi-label violin playing technique classification, built on the `feat/technique-model` branch of **ToNotes** (`engine`).

## Commercial Phase 1 Scope

- **ML Classifier (`technique/`):** Trained strictly on commercially cleared public datasets (`--commercial-only`): **University of Iowa MIS**, **VSCO 2 CE** (`CC0`), **Philharmonia** (commercial allowed; no raw sample resale), and **TinySOL** (`CC BY 4.0`). Closed Phase 1 ML classes (≥ 50 segments): `detache` (1,339), `pizzicato` (197), `spiccato` (96), and `harmonics` (55, single-source risk). `staccato` (28) defers to Phase 2.
- **`legato` in Phase 1:** Handled by the deterministic transition tracker in the `ToNotes` JS engine (`src/tracker.js` `cause: 'legato'` + `src/metrics.js`). Philharmonia includes 37 `arco-legato` phrases usable as an engine sanity check; ML bow-change modeling for `legato` moves to **Phase 2**.

## Phase 1 Checklist

- [x] Technique definitions written → [`docs/technique_definitions.md`](docs/technique_definitions.md)
- [x] Licenses reviewed and recorded → [`docs/licenses.md`](docs/licenses.md) & [`config/sources.json`](config/sources.json)
- [x] Public commercial data downloaded → `iowa` (182), `vsco2_ce` (134), `philharmonia` (1,152 mapped / 1,502 raw), `tinysol` (284)
- [x] Count per technique and per source → `scripts/count_examples.py` (see [`data/counts_report.md`](data/counts_report.md))
- [x] Final Phase 1 ML technique list closed (`detache`, `pizzicato`, `spiccato`, `harmonics`; `staccato` & `legato` ML deferred to Phase 2, `legato` via engine in Phase 1)
- [x] Unified table created and reviewed → `scripts/build_manifest.py --commercial-only` → [`data/manifest.csv`](data/manifest.csv) & `scripts/audit_sample.py` → [`data/sample_audit.md`](data/sample_audit.md)
- [x] Data split done and saved (with unseen-source generalization holdout) → `scripts/make_splits.py` → `data/splits/`
- [x] Audio preparation documented & run (clean + denoised A/B) → [`docs/audio_preparation.md`](docs/audio_preparation.md) & `scripts/prepare_audio.py`
- [x] Metrics and criteria written before training → [`docs/evaluation_criteria.md`](docs/evaluation_criteria.md) & `scripts/evaluate.py`
- [ ] Phase 1 training & evaluation (Steps 4–6) → local trial with `scripts/train_baseline.py` + Colab GPU notebook [`notebooks/phase1_colab.ipynb`](notebooks/phase1_colab.ipynb)

---

## Directory Layout

```
technique/
├── config/
│   ├── sources.json               # Dataset URLs, verified licenses, commercial_ok flags
│   └── techniques.json            # Canonical technique list & per-dataset label mappings
├── docs/
│   ├── plan.md                    # Phase 1 & Phase 2 pre-training plan
│   ├── technique_definitions.md   # 1-2 line definitions, acoustic cues, multi-label rules
│   ├── licenses.md                # Verified license registry (datasets & encoders)
│   ├── audio_preparation.md       # Mono 16 kHz, trimming, windowing, normalization, denoise A/B
│   ├── evaluation_criteria.md     # Pre-registered metrics & Phase 1 decision thresholds
│   └── model_contract.md          # ONNX + metadata.json contract for ToNotes engine loading
├── scripts/
│   ├── download_iowa.py           # Download University of Iowa MIS Violin (unrestricted)
│   ├── download_vsco2.py          # Download VSCO 2 CE Solo Violin (CC0 1.0)
│   ├── download_philharmonia.py   # Download Philharmonia Orchestra Violin (commercial, no raw resale)
│   ├── download_tinysol.py        # Download TinySOL Violin ordinario (CC BY 4.0)
│   ├── build_manifest.py          # Build unified CSV manifest across all downloaded sources
│   ├── count_examples.py          # Count examples/duration per technique x source & flag risks
│   ├── make_splits.py             # Leak-free split by source/recording/violinist
│   ├── prepare_audio.py           # ffmpeg mono 16 kHz prep (clean + --denoise A/B)
│   ├── audit_sample.py            # Audio integrity + per-technique/source acoustic consistency audit
│   ├── train_baseline.py          # Frozen AST / BEATs / fine-tune / small-CNN trainer + ONNX export
│   ├── evaluate.py                # Per-technique P/R/F1, macro F1, confusion & unseen-source gap
│   └── bench_engine_vibrato.mjs   # Benchmark ToNotes JS engine vibrato detector on real violin clips
├── notebooks/
│   └── phase1_colab.ipynb         # Turnkey Colab GPU notebook for Steps 4-6 (AST clean/denoised/focal/fine-tune)
├── tests/
│   └── test_pipeline.py           # End-to-end unit tests (Python stdlib + ffmpeg)
└── requirements.txt               # Training & ONNX export deps (Google Colab / GPU)
```

---

## Quickstart (Phase 1 Workflow)

All data download, manifest building, counting, splitting, audio processing, and evaluation run with **Python 3 stdlib + `ffmpeg`** (no heavy local dependencies).

```bash
# 1. Download all 4 commercially cleared violin datasets
python3 technique/scripts/download_iowa.py --subset 2012
python3 technique/scripts/download_vsco2.py
python3 technique/scripts/download_philharmonia.py
python3 technique/scripts/download_tinysol.py

# 2. Build unified commercial-only manifest CSV
python3 technique/scripts/build_manifest.py --commercial-only

# 3. Count examples per technique x source and generate audit report
python3 technique/scripts/count_examples.py

# 4. Generate deterministic, leak-free splits with `vsco2_ce` held out as unseen source
python3 technique/scripts/make_splits.py --seed 42 --val-ratio 0.2 --unseen-source vsco2_ce

# 5. Prepare canonical mono 16 kHz WAVs (clean & denoised A/B variants)
python3 technique/scripts/prepare_audio.py --manifest technique/data/splits/splits.csv
python3 technique/scripts/prepare_audio.py --manifest technique/data/splits/splits.csv --denoise
```

### Training & Evaluation (Google Colab / GPU)

```bash
pip install -r technique/requirements.txt

# Step 4: Quick trial with 3 multi-source techniques (detache, pizzicato, spiccato)
python3 technique/scripts/train_baseline.py \
  --prep-dir technique/data/processed/clean \
  --techniques detache,pizzicato,spiccato \
  --backbone ast \
  --epochs 15 \
  --export-onnx \
  --out-dir technique/runs/trial3_ast_clean

# Step 5: Full 4-technique Phase 1 baseline (clean vs denoised A/B)
python3 technique/scripts/train_baseline.py \
  --prep-dir technique/data/processed/clean \
  --techniques detache,pizzicato,spiccato,harmonics \
  --backbone ast \
  --epochs 20 \
  --export-onnx \
  --out-dir technique/runs/baseline_ast_clean

# Step 6: Evaluation & unseen-source generalization gap
python3 technique/scripts/evaluate.py \
  --preds technique/runs/baseline_ast_clean/val_preds.csv \
  --unseen-preds technique/runs/baseline_ast_clean/unseen_preds.csv \
  --tune-thresholds \
  --out-md technique/runs/baseline_ast_clean/eval_report.md \
  --out-json technique/runs/baseline_ast_clean/eval_report.json
```

---

## Tests

```bash
npm test                                               # ToNotes JS engine (38 tests)
python3 -m unittest discover -s technique/tests -v     # Phase 1 Python pipeline tests
```
