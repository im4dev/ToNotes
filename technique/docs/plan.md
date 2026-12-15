# Pre-training plan: violin playing technique identification model

Version 2 · December 15, 2026

The plan has two phases. **Phase 1 (now)** uses public data only and can start today. **Phase 2 (coming soon)** gathers everything that depends on our own recordings, violinists, and permissions, and is kept as a future feature.

---

# PHASE 1: NOW (public data only)

## 1. Goal

Train a **first baseline**: a model that, given a violin audio clip, reports which techniques are sounding (several at once when applicable). It will be saved as a file that the **engine** will later load.

This is a **proof of concept**. It validates the pipeline and shows which techniques the model can tell apart. It is not expected to work well on phone recordings or in arbitrary environments.

## 2. Candidate techniques

The final list is closed **after counting the available examples** (section 4). Only techniques with enough data are included.

| Technique | How it is labeled | Planned source | Status |
|---|---|---|---|
| Détaché / normal | Bowed, no other technique | Iowa, Good-sounds, OrchideaSOL | Likely |
| Legato | Several notes in one bow | VioTech120 | To be confirmed |
| Pizzicato | Plucked string | Iowa, OrchideaSOL, VioTech120 | Likely |
| Harmonics | Natural and artificial | OrchideaSOL, VioTech120 | To be confirmed |
| Spiccato | Bouncing bow | VioTech120, OrchideaSOL | To be confirmed |
| Staccato | Short, separated notes | No source identified with certainty | Probably moves to Phase 2 |

Labels are **multi-label**: one note can carry more than one.

Before labeling, write a one- or two-line definition per technique, with audio examples.

## 3. Public data

| Dataset | Provides | Terms | Status |
|---|---|---|---|
| University of Iowa | Arco and pizzicato by string and dynamic | No restrictions, per its website | To download |
| Good-sounds | Good and bad notes, bow position (tasto/ponticello) | Zenodo lists non-commercial; another repository lists CC BY 4.0. **Confirm with the authors** | To download |
| OrchideaSOL | Extended techniques and mutes on single notes | Audio non-commercial, with Ircam Forum registration | To register and download |
| VioTech120 | 120 pieces with note-level technique annotations | Audio license **not verified** | To confirm: tklovln.github.io/VioTech/ |

**Before training:** record each dataset's license, download date, and link. If the product will be commercial, discard whatever does not allow it.

## 4. Example count

Count examples per technique and per source. With that count:

1. Close the final technique list.
2. Spot techniques that depend on a single source (risk of the model learning the room or dataset, not the technique).
3. Decide which techniques move to Phase 2.

## 5. Data format

A single table (CSV) with one row per segment:

| Field | Example |
|---|---|
| `file` | `iowa/violin_arco_mf_sulA.wav` |
| `start_s`, `end_s` | 0.00, 2.40 |
| `techniques` | `legato;harmonic` |
| `note`, `string`, `dynamic` | `A4`, `A`, `mf` |
| `violinist_id` | `V03` (or `unknown`) |
| `source` | `iowa` / `good_sounds` / `orchidea` / `viotech120` |
| `license` | `no_restrictions` |

Audio unified to **mono, 16 kHz** (or whatever the chosen encoder requires).

## 6. Data splits

With public data alone the violinist is not always known, so splits are made by **source and recording**:

- **Training and validation:** mix of sources, split by recording and, where known, by violinist.
- **Generalization test:** one entire source the model has never seen (for example, train on Iowa and Good-sounds and test on OrchideaSOL, if the techniques allow it).
- Never split by clip.
- Fix a random seed and save the file list of each split.

## 7. Audio preparation

1. Trim long silences.
2. Segment into 2 to 10 s windows.
3. Normalize loudness without flattening everything.
4. Noise cleanup: test **with and without it**; apply the same processing in training and in analysis.
5. Augmentation in training only: noise, reverberation, slight gain and pitch changes, filters. This helps bring the model closer to real conditions, though it does not replace phone recordings.

## 8. Baseline model

- **Frozen pretrained encoder** (BEATs or AST; MERT has a non-commercial license) plus a multi-label classifier on top.
- Multi-label loss (binary cross-entropy; consider focal loss if some classes are rare).
- After the baseline, try fine-tuning the encoder.
- Initial training on Google Colab or a rented GPU.

## 9. Evaluation (Phase 1)

**Per technique:** precision, recall, and F1. **Overall:** macro F1. Plus a confusion matrix.

1. Validation (for tuning).
2. Test on the unseen source (cross-dataset generalization).

**Proposed criteria (to fix before training and adjust after the first results):**
- Which techniques are reliably distinguished and which get confused.
- Performance gap between validation and the unseen source.
- Results with and without noise cleanup.

**Phase 1 results do not show that the model works on phone recordings or with new violinists.**

## 10. Phase 1 risks

| Risk | Mitigation |
|---|---|
| Model learns the room or dataset | Test on an unseen source; techniques in several sources |
| Few samples for some techniques | Move them to Phase 2 |
| Licenses that block commercial use | Review before training and write to the authors |
| Inconsistent labels across datasets | Written definitions; review a sample |
| Noise cleanup erasing useful traits | Compare with and without cleanup |

## 11. Phase 1 checklist

- [ ] Technique definitions written
- [ ] Licenses reviewed and recorded
- [ ] Public data downloaded
- [ ] Count per technique and per source
- [ ] Final Phase 1 technique list closed
- [ ] Unified table created and reviewed
- [ ] Data split done and saved
- [ ] Audio preparation documented
- [ ] Metrics and criteria written before training

## 12. Phase 1 order of work

1. Definitions and licenses.
2. Download and count.
3. Unified table and split.
4. Quick trial with 2 or 3 techniques to catch pipeline problems.
5. Full baseline training.
6. Evaluation and confusion analysis.

As a rough reference, a prototype like this could take 2 to 4 weeks.

---

# PHASE 2: COMING SOON (future features)

Everything below depends on violinists, recordings, and permissions. It does not block Phase 1.

## A. Phone recordings in ordinary environments

**This is the Phase 2 priority.** It shows whether the model works in the real world and helps improve it.

- 5 to 10 violinists of different levels, with different violins and rooms
- Each technique on all four strings, at soft, medium, and loud dynamics, at slow and fast tempo
- Signed consent from every participant (training and, if applicable, commercial use) and from guardians for minors
- **Hold out 2 violinists entirely for the final test**
- Use them first to **evaluate** the Phase 1 model and then to **tune** it

They can be added at any time. When added, redo the split by violinist.

## B. Techniques with little public data

Staccato and any other technique the Phase 1 count does not cover: record them or find another source.

## C. Real-conditions test

Final test with unseen violinists, on phone. This one decides whether the model is useful to users.

## D. On standby (agreed)

- Written feedback from violin teachers
- Technique combinations (for example, mute with tremolo and sul ponticello)
- Rare effects: chop and subharmonics

## E. Other future features

- **Improvement suggestions** through an external model via API
- **Student mistakes dataset** (for example, the ISMIR 2015 novice mistakes set; license and link to verify)
- **Ranking** by skill, starting with intonation and rhythm
- Recognition of bow strokes in phrases (martelé, sautillé, ricochet)
- Use of video or bow sensors

## Criteria to move to Phase 2

- Phase 1 produced an evaluated baseline.
- It is clear which techniques fail and which depend on new data.
- Violinists are available and consents are signed.

---

## Execution Log (Phase 1 Results & Commercial Substitutions)

- **2026-12-15 (Licenses):** License review confirmed Good-sounds (CC BY-NC 4.0), OrchideaSOL (IRCAM Forum NC), and VioTech120 (unverified third-party recordings) are not cleared for commercial use. Per Section 3, they were replaced for commercial Phase 1 builds with **Philharmonia**, **VSCO 2 CE** (CC0), and **TinySOL** (CC BY 4.0) alongside **Iowa MIS** (1,752 segments total). `legato` is handled by the `ToNotes` JS engine in Phase 1 and deferred to Phase 2 for ML bow-change modeling.
- **2026-12-15 (Phase 1 Complete):** Trained and evaluated frozen AST baselines on Colab T4 (`vsco2_ce` held out as unseen source). Winning configuration: **`baseline4_ast_focal` (`denoised` + Focal Loss)** — Val Macro F1 **`0.9458`**, Unseen Macro F1 **`0.6107`** (`0.6588` @ fixed `th=0.50`, smallest gap `+0.3351`). `denoised` beat `clean` by `+0.21` unseen Macro F1 (`pizzicato` jumped `0.475` → `0.978`). `spiccato` (29 train clips, single-source phrases vs unseen single notes) and `staccato` (28 clips) remain Phase 2 priorities alongside phone recordings. Exported `model.onnx` + `metadata.json` and wired optional ONNX inference into the `ToNotes` engine (`src/technique.js`, `bin/tonotes.js`). See [`../README.md`](../README.md).
