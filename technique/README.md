# Violin Playing Technique Identification (Phase 1 Complete)

Phase 1 baseline pipeline and ONNX integration for multi-label violin playing technique classification on `feat/technique-model`.

## Phase 1 Results Summary (Colab T4, `vsco2_ce` Unseen Source)

| Run | Val Macro F1 | Unseen `vsco2_ce` F1 *(tuned)* | Unseen F1 *@ th=0.50* | Gap *(Val - Unseen)* |
|---|---:|---:|---:|---:|
| `trial3_ast_clean` | 0.9684 | 0.3535 | 0.4779 | +0.6149 |
| `baseline4_ast_clean_bce` | 0.9630 | 0.4294 | 0.4341 | +0.5336 |
| `baseline4_ast_denoised_bce` | 0.9463 | 0.6065 | 0.6497 | +0.3398 |
| **`baseline4_ast_focal` (Winner)** | 0.9458 | **0.6107** | **0.6588** | **+0.3351** |
| `finetune4_ast_last2` | 0.9590 | 0.5549 | 0.5304 | +0.4041 |

**Key findings:**
- **Noise cleanup (`denoised` = `highpass=120,afftdn=nf=-35:nr=6`) won clearly** over `clean`: unseen Macro F1 jumped from `0.4341` → `0.6497` (`pizzicato` `0.475` → `0.978`).
- **Frozen AST + Focal Loss** generalized best; fine-tuning the last 2 layers overfit to training studios (`0.6588` → `0.5304`).
- **Per-technique Phase 1 status:** `detache` (Val `0.990` / Unseen `0.790`) and `pizzicato` (Val `1.000` / Unseen `0.978`) generalize reliably; `harmonics` (Val `0.870`, single source) needs a second source; `spiccato` (Val `0.923`, Unseen `0.209`, PR-AUC up to `0.807`) and `staccato` (28 clips) move to **Phase 2**.
- **`legato` & `vibrato`:** Handled deterministically by the `ToNotes` JS engine (`src/tracker.js` `cause: 'legato'`, `src/metrics.js` `detectVibrato`), while ML bow-change modeling for `legato` defers to Phase 2.

---

## Technique Definitions (Multi-Label)

- **`detache`**: Standard bowed *ordinario* stroke without overriding bounce (`spiccato`/`staccato`) or pluck (`pizzicato`). Examples: `iowa/2012/Violin.arco.ff.sulG.D5.stereo.aif`, `philharmonia/violin/violin_B6_15_forte_arco-normal.mp3`, `tinysol/.../Vn-ord-A4-mf-2c-N.wav`, `vsco2_ce/.../LLVln_ArcoVib_A4_f.wav`.
- **`pizzicato`**: Plucked string with percussive <10 ms onset and rapid decay. Examples: `iowa/2012/Violin.pizz.ff.sulG.G3.stereo.aif`, `philharmonia/violin/violin_A4_025_forte_pizz-normal.mp3`, `vsco2_ce/.../LLVln_Pizz_A4_f_RR1.wav`.
- **`spiccato`**: Off-the-string bouncing bow stroke (~40–150 ms notes with audible bounce impact and ring). Examples: `philharmonia/violin/violin_A3_phrase_forte_arco-spiccato.mp3`, `vsco2_ce/.../LLVln_spic_A4_v2_rr1.wav`.
- **`harmonics`**: Natural or artificial nodal harmonics (flute-like tone, suppressed lower partials). Examples: `philharmonia/violin/violin_A5_1_piano_natural-harmonic.mp3`, `philharmonia/violin/violin_D6_1_mezzo-forte_artificial-harmonic.mp3`.
- **`staccato`** *(deferred to Phase 2)*: Short, separated on-the-string notes with damped release (`28` clips in Philharmonia).
- **`legato`** *(engine in Phase 1; ML deferred to Phase 2)*: Consecutive pitches joined in one bow without re-articulation.

---

## Commercial Datasets & Licenses

| Source | License | Commercial OK | Segments | Notes |
|---|---|---|---:|---|
| `iowa` (MIS 2012) | Unrestricted (`no_restrictions`) | Yes | 182 | `detache`, `pizzicato` |
| `vsco2_ce` (Solo Violin) | `CC0 1.0` | Yes | 134 | `detache`, `pizzicato`, `spiccato` (held out as unseen test) |
| `philharmonia` (Violin) | Commercial allowed (no raw sample resale / sampler packaging) | Yes | 1,152 | `detache`, `pizzicato`, `spiccato`, `harmonics`, `staccato` (28), `legato` (37) |
| `tinysol` (Violin `ord`) | `CC BY 4.0` (credit Cella et al., IRCAM, DOI `10.5281/zenodo.3685367`) | Yes | 284 | `detache` |

Excluded from commercial builds: `good_sounds` (CC BY-NC 4.0 on Zenodo), `orchidea` (IRCAM Forum NC audio), `viotech120` (unverified third-party recordings), and `MERT` encoder (CC BY-NC 4.0). Default encoder is `MIT/ast-finetuned-audioset-10-10-0.4593` (BSD 3-Clause).

---

## Audio Preparation, Evaluation & ONNX Engine Contract

- **Preprocessing (identical in training and JS inference):** mono `16 kHz`, trim silences `< -45 dBFS` keeping `50 ms` margins, capped RMS loudness normalization to `-20 dBFS` (`±12 dB` max gain, `-1 dBFS` peak ceiling), `highpass=f=120,afftdn=nf=-35:nr=6` when `denoise: true`, `4.0 s` windows, AST Kaldi fbank `[1, 1024, 128]` (`mean=-4.2677393`, `std=4.5689974`).
- **Model bundle (`technique/models/phase1_ast_focal/`, ignored by git):** `model.onnx` (`input_features [B, 1024, 128]` → `logits [B, C]`) + `metadata.json` (`sample_rate`, `window_seconds`, `denoise`, `loudness_target_dbfs`, `classes`, `thresholds`).
- **Using in ToNotes JS CLI:**
  ```bash
  node bin/tonotes.js grabacion.wav -i violin --tecnicas technique/models/phase1_ast_focal
  ```
- **Dynamic uint8 ONNX quantization (optional, smaller bundle):**
  ```bash
  python3 technique/scripts/quantize_onnx.py --in-dir technique/models/phase1_ast_focal --out-dir technique/models/phase1_ast_focal_int8
  ```

---

## Reproducing Phase 1 (Python / Colab)

```bash
python3 technique/scripts/download.py
python3 technique/scripts/build_manifest.py --commercial-only
python3 technique/scripts/make_splits.py --seed 42 --val-ratio 0.2 --unseen-source vsco2_ce
python3 technique/scripts/prepare_audio.py --manifest technique/data/splits/splits.csv --denoise

pip install -r technique/requirements.txt
python3 technique/scripts/train_baseline.py \
  --prep-dir technique/data/processed/denoised \
  --techniques detache,pizzicato,spiccato,harmonics \
  --backbone ast --loss focal --epochs 20 --batch-size 32 --export-onnx \
  --out-dir technique/runs/baseline4_ast_focal
```

Or open [`notebooks/phase1_colab.ipynb`](notebooks/phase1_colab.ipynb) directly on Colab GPU.

## Tests

```bash
npm test                                           # ToNotes JS engine + ONNX technique tests
python3 -m unittest discover -s technique/tests -v # Python data/prep/split/eval pipeline tests
```
