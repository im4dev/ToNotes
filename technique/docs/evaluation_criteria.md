# Evaluation Metrics & Criteria (Phase 1 — Pre-Registered Before Training)

All evaluation metrics and pass/fail criteria are fixed here **before** running the first training job.

---

## 1. Splits Evaluated

1. **Validation split (`val`):** Held-out recordings/violinists from the same pool of training sources. Used for checkpoint selection, threshold tuning, and hyperparameter choices.
2. **Unseen-source generalization test (`test_unseen_source`):** One entire dataset never seen during training (e.g., train on `iowa` + `good_sounds`, test on `orchidea` for shared techniques). Measures whether the model learned the playing technique rather than room acoustics or microphone coloration.

> **Important disclaimer:** Phase 1 metrics do **not** validate performance on phone recordings or unseen amateur violinists. That validation belongs to Phase 2 (Section C).

---

## 2. Metrics (`scripts/evaluate.py`)

Because the task is **multi-label**, each technique $c \in \{1, \dots, C\}$ produces an independent probability $p_c \in [0, 1]$ and binary prediction $\hat{y}_c = \mathbb{1}[p_c \ge \tau_c]$ (default $\tau_c = 0.5$, optionally tuned per class on `val` only).

- **Per technique:** Precision, Recall, F1, Average Precision (PR-AUC), and support (positive count).
- **Overall:**
  - **Macro F1** (primary metric — weights rare and common techniques equally).
  - **Micro F1** and **Macro PR-AUC** (secondary threshold-free metric).
- **Error analysis:**
  - **Single-label confusion matrix** on single-technique segments (exposes direct confusions such as `spiccato` vs `staccato` or `harmonics` vs `detache`).
  - **Multi-label error co-occurrence matrix** (for each true technique, how often each other technique is falsely predicted).
  - **Per-source breakdown** (metrics sliced by `source`, `string`, and `dynamic`).

---

## 3. Pre-Registered Phase 1 Criteria

| Criterion | Target / Diagnostic Question | Decision Trigger |
|---|---|---|
| **Pipeline sanity (Quick trial, 2–3 classes)** | Validation Macro F1 $\ge 0.80$ on clearly distinct classes (e.g., `detache` vs `pizzicato`) | If $< 0.80$, debug data loading, label mapping, or feature extraction before full training. |
| **Per-technique distinguishability** | Classify each technique into:<br>- **Reliable:** Val F1 $\ge 0.75$ and Unseen-source F1 $\ge 0.60$<br>- **Confused / Fragile:** Val F1 $\ge 0.60$ but Unseen-source F1 $< 0.60$<br>- **Insufficient:** Val F1 $< 0.60$ | Techniques in *Insufficient* or single-source-only are documented as Phase 2 recording priorities. |
| **Generalization gap (`val` vs `test_unseen_source`)** | $\Delta\text{Macro F1} = \text{F1}_{\text{val}} - \text{F1}_{\text{unseen}}$ | If $\Delta > 0.20$, model is overfitting to recording room/dataset; strengthen augmentation (RIR + EQ) and re-audit source balance. |
| **Noise cleanup A/B (`denoise=off` vs `denoise=on`)** | Compare Unseen-source Macro F1 and per-class Recall (especially `pizzicato`, `spiccato`, `harmonics`) | Keep `denoise=on` **only** if Unseen-source Macro F1 improves by $\ge +0.02$ without hurting any class Recall by $> 0.05$. |
| **Frozen vs Fine-tuned encoder** | Compare frozen linear/MLP head vs top-layer fine-tuning on `test_unseen_source` | Prefer the model with higher **unseen-source** Macro F1 (fine-tuning often boosts `val` while hurting cross-dataset transfer if data is small). |
