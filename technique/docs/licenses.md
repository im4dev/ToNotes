# Public Dataset & Pretrained Model License Registry

Last verified: **2026-12-15**

> **Commercial-use rule:** Commercial training runs pass `--commercial-only` to `scripts/build_manifest.py`, which includes **only** datasets with `commercial_ok: true` in `config/sources.json`. Restricted / non-commercial datasets remain documented below for traceability and are excluded from commercial builds.

---

## 1. Commercially Usable Phase 1 Datasets (`commercial_ok: true`)

| Source ID | Name | Link / DOI | License (Verified 2026-12-15) | Techniques Covered | Download Date |
|---|---|---|---|---|---|
| `iowa` | University of Iowa Musical Instrument Samples (MIS — Violin 2012) | https://theremin.music.uiowa.edu/MIS-Pitches-2012/MISviolin2012.html | **No restrictions** ("freely available on this website and may be downloaded and used for any projects, without restrictions") | `detache`, `pizzicato` | **2026-12-15** |
| `vsco2_ce` | Versilian Studios Chamber Orchestra 2 Community Edition (Solo Violin) | https://github.com/sgossner/VSCO-2-CE | **CC0 1.0 Universal (Public Domain)** — unrestricted commercial use, no attribution required | `detache` (`Arco Vib`), `pizzicato` (`Pizz`), `spiccato` (`spic`) | **2026-12-15** |
| `philharmonia` | Philharmonia Orchestra Sound Samples (Violin) | https://philharmonia.co.uk/resources/sound-samples/ | **Commercial allowed (no raw sample resale):** *"You are free to use these samples as you wish, including releasing them as part of a commercial work. The only restriction is that they must not be sold or made available 'as is' (i.e. as samples or as a sampler instrument)."* | `detache`, `pizzicato`, `spiccato`, `staccato`, `harmonics` (plus unmapped extended strokes) | **2026-12-15** |
| `tinysol` | TinySOL (IRCAM — Violin ordinario) | https://doi.org/10.5281/zenodo.3685367<br>Mirror: https://huggingface.co/datasets/dronefreak/TinySOL | **CC BY 4.0** (commercial use permitted with attribution to IRCAM / Cella et al.) | `detache` (*ordinario*, multiple dynamics & strings) | **2026-12-15** |

---

## 2. Restricted / Excluded Datasets (`commercial_ok: false`)

Replaced by the commercially cleared datasets above for production builds:

| Source ID | Name | Link / DOI | License / Restriction | Reason Excluded |
|---|---|---|---|---|
| `good_sounds` | Good-sounds (MTG / UPF) | https://doi.org/10.5281/zenodo.820937 | **CC BY-NC 4.0** on Zenodo (secondary repo lists CC BY 4.0) | Non-commercial until confirmed in writing by MTG/UPF. Replaced by `tinysol` + `philharmonia`. |
| `orchidea` | OrchideaSOL (IRCAM) | https://doi.org/10.5281/zenodo.3686252<br>https://forum.ircam.fr/ | **Audio:** IRCAM Forum License (non-commercial, registration required). **Metadata:** CC BY 4.0 | Audio is non-commercial. Replaced by `philharmonia` + `vsco2_ce` + `tinysol`. |
| `viotech120` | VioTech120 (ISMIR 2026) | https://tklovln.github.io/VioTech/<br>https://github.com/tklovln/VioTech | **Code:** Apache 2.0. **Audio:** Unverified third-party concert recordings | Audio provenance/copyright not cleared for commercial use. `legato` is handled by the `ToNotes` JS engine in Phase 1 and deferred to Phase 2 recordings for ML. |

---

## 3. Pretrained Audio Encoders (Baseline Candidates)

| Model | Source | License | Commercial Use? | Input Spec | Notes |
|---|---|---|---|---|---|
| **AST** (`MIT/ast-finetuned-audioset-10-10-0.4593`) | Hugging Face / MIT | **BSD 3-Clause** (code & weights) | **Yes (check AudioSet terms if required)** | Mono 16 kHz, 128-bin log-mel spectrogram | Default Phase 1 baseline via `transformers.ASTModel`. |
| **BEATs** (`BEATs_iter3_plus_AS2M`) | Microsoft (`unilm/beats`) | **MIT** (code); check checkpoint license | **Verify checkpoint license before shipping** | Mono 16 kHz, 128-bin fbank | Alternative encoder candidate. |
| **MERT** (`m-a-p/MERT-v1-95M` / `330M`) | Hugging Face / m-a-p | **CC BY-NC 4.0** (non-commercial) | **No** | Mono 24 kHz | Excluded from commercial models. |

---

## 4. Attribution Notes (Required for Commercial Distribution)

- **TinySOL (CC BY 4.0):** Credit C.-E. Cella, D. Ghisi, V. Lostanlen, F. Lévy, J. Fineberg, Y. Maresz (IRCAM), *TinySOL: an audio dataset of isolated musical notes*, DOI `10.5281/zenodo.3685367`, licensed under CC BY 4.0.
- **Philharmonia:** Never redistribute raw audio samples or embed them as a playable sampler; distribute only the trained model weights (`model.onnx` + `metadata.json`).
