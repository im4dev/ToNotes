# Audio Preparation Specification (Phase 1)

This specification defines the exact preprocessing applied during training and inference so there is **zero train/serve skew**.

---

## 1. Canonical Audio Format

- **Channels:** Mono (downmix stereo by averaging L+R: `ffmpeg -ac 1`)
- **Sample rate:** `16,000 Hz` (`16 kHz`) — matches AST and BEATs encoders
- **Encoding on disk (processed cache):** 16-bit PCM WAV (`pcm_s16le`)
- **Float range in model:** `float32` normalized to `[-1.0, 1.0]`

---

## 2. Deterministic Preprocessing Pipeline (`scripts/prepare_audio.py`)

Applied identically to train, validation, test, and future engine inference:

1. **Decode & Resample:** Decode source audio (`.aif`, `.aiff`, `.wav`, `.flac`) to mono `16 kHz` via `ffmpeg`.
2. **Trim Long Silences:**
   - Remove leading and trailing silences below `-45 dBFS` lasting longer than `0.25 s`, keeping a `0.05 s` safety margin on both ends so crisp attacks (`pizzicato`, `spiccato`, `staccato`) are never clipped.
   - Internal silences > `1.0 s` are trimmed only for multi-note scale files when slicing into individual segments; inside continuous phrase clips (`2–10 s`), natural musical rests are preserved because pauses help distinguish `staccato`/`spiccato` from `legato`.
3. **Windowing (`2.0 s` to `10.0 s`):**
   - **Short isolated notes (< 2.0 s):** Keep intact during manifest indexing; pad with low-level floor / zero-padding to the model's minimum window (`2.0 s` or encoder frame length) during batch collation, preserving the real onset position (or randomizing onset offset slightly in training).
   - **Long recordings (> 10.0 s):** Slice into non-overlapping (for eval) or 50%-overlapping (for train, e.g., `4.0 s` window / `2.0 s` hop) segments within `[2.0 s, 10.0 s]`. Every window inherits the `recording_id` of its parent file so splits **never** leak across clips of the same recording.
4. **Loudness Normalization (without flattening dynamics):**
   - Apply **peak-limited RMS / LUFS normalization** targeting `-20 dBFS` integrated RMS (or `-20 LUFS`) with a soft peak ceiling at `-1.0 dBFS`, capped at `±12 dB` max gain adjustment.
   - Why capped? Hard peak-normalizing every clip to `0 dBFS` erases natural dynamic cues (`pp` vs `ff`, soft harmonics vs loud détaché) and amplifies quiet room noise.
5. **Noise Cleanup (A/B Experiment — Required by Plan Section 7):**
   - Every baseline experiment is evaluated in **two matched configurations**:
     - `denoise=off` (default): raw resampled + trimmed + loudness-normalized audio.
     - `denoise=on`: gentle high-pass filter at `120 Hz` (below violin G3 = 196 Hz) + mild stationary spectral noise reduction (`afftdn=nf=-35:nr=6`), applied identically at train and eval time.
   - **Risk checked:** Aggressive denoising can suppress bow hair friction noise and wood transients that distinguish `spiccato`, `harmonics`, and `pizzicato`. Keep `denoise=off` unless `denoise=on` improves unseen-source macro F1.

---

## 3. Training-Only Data Augmentation

Applied **only** to the training split on-the-fly inside the PyTorch `Dataset` (never to validation or test):

| Augmentation | Range / Parameters | Probability | Purpose |
|---|---|---|---|
| Additive background noise (pink/white/room) | SNR `10 dB` to `30 dB` | `0.5` | Simulate ordinary room floor |
| Synthetic room reverberation (RIR convolution) | RT60 `0.15 s` to `0.80 s`, wet mix `0.1–0.4` | `0.4` | Prevent overfitting to anechoic/studio rooms (Iowa, Orchidea) |
| Gain perturbation | `-6 dB` to `+6 dB` | `0.5` | Invariance to mic distance / input gain |
| Slight pitch shift | `-1.5` to `+1.5` semitones | `0.3` | Regularize across pitch without distorting timbre too heavily |
| EQ / phone-like bandpass tilt | Random low-shelf / high-shelf `±6 dB` or soft bandpass `200–6500 Hz` | `0.4` | Approximate consumer/phone microphone frequency response |

> Note: Augmentation narrows the studio-to-phone gap, **but does not replace real phone recordings** (Phase 2).
