#!/usr/bin/env python3
"""Evaluate multi-label violin technique predictions (pure Python stdlib).

Implements Phase 1 Section 9 (docs/evaluation_criteria.md):
  - Per-technique precision, recall, F1, PR-AUC (average precision), support.
  - Overall macro F1, micro F1, macro PR-AUC.
  - Single-label confusion matrix + multi-label false-positive co-occurrence matrix.
  - Optional comparison between `val` and `test_unseen_source` (generalization gap).

Prediction CSV format:
  file,split,source,true_techniques,prob_<tech1>,prob_<tech2>,...

Usage:
  python3 technique/scripts/evaluate.py --preds runs/exp1/val_preds.csv
  python3 technique/scripts/evaluate.py --preds runs/exp1/val_preds.csv --unseen-preds runs/exp1/unseen_preds.csv
"""

from __future__ import annotations

import argparse
import csv
import json
import sys
from collections import defaultdict
from pathlib import Path


def average_precision(y_true: list[int], y_score: list[float]) -> float:
    n_pos = sum(y_true)
    if n_pos == 0:
        return 0.0
    pairs = sorted(zip(y_score, y_true), key=lambda x: x[0], reverse=True)
    tp = 0
    ap = 0.0
    for rank, (_, yt) in enumerate(pairs, 1):
        if yt == 1:
            tp += 1
            ap += tp / rank
    return ap / n_pos


def prf1(tp: int, fp: int, fn: int) -> tuple[float, float, float]:
    p = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    r = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    f1 = (2 * p * r / (p + r)) if (p + r) > 0 else 0.0
    return p, r, f1


def evaluate_predictions(
    rows: list[dict],
    classes: list[str],
    thresholds: dict[str, float] | None = None,
) -> dict:
    thresholds = thresholds or {c: 0.5 for c in classes}

    per_class = {}
    total_tp = total_fp = total_fn = 0

    # Single-label confusion: true_cls -> argmax_pred_cls -> count
    confusion: dict[str, dict[str, int]] = {c: {c2: 0 for c2 in classes} for c in classes}
    # Multi-label co-occurrence of errors: true_cls -> falsely_predicted_cls -> count
    fp_cooccur: dict[str, dict[str, int]] = {c: {c2: 0 for c2 in classes} for c in classes}

    y_true_by_cls: dict[str, list[int]] = {c: [] for c in classes}
    y_prob_by_cls: dict[str, list[float]] = {c: [] for c in classes}

    for r in rows:
        true_set = {t.strip() for t in r["true_techniques"].split(";") if t.strip()}
        probs = {c: float(r[f"prob_{c}"]) for c in classes}
        pred_set = {c for c in classes if probs[c] >= thresholds.get(c, 0.5)}

        for c in classes:
            y_true_by_cls[c].append(1 if c in true_set else 0)
            y_prob_by_cls[c].append(probs[c])

        if len(true_set) == 1:
            t_only = next(iter(true_set))
            if t_only in confusion:
                top_pred = max(classes, key=lambda c: probs[c])
                confusion[t_only][top_pred] += 1

        for t_cls in true_set:
            if t_cls not in fp_cooccur:
                continue
            for p_cls in pred_set:
                if p_cls not in true_set:
                    fp_cooccur[t_cls][p_cls] += 1

    f1s = []
    aps = []
    for c in classes:
        yt = y_true_by_cls[c]
        yp = y_prob_by_cls[c]
        th = thresholds.get(c, 0.5)
        tp = sum(1 for t, p in zip(yt, yp) if t == 1 and p >= th)
        fp = sum(1 for t, p in zip(yt, yp) if t == 0 and p >= th)
        fn = sum(1 for t, p in zip(yt, yp) if t == 1 and p < th)
        p, r, f1 = prf1(tp, fp, fn)
        ap = average_precision(yt, yp)
        support = sum(yt)
        per_class[c] = {
            "precision": round(p, 4),
            "recall": round(r, 4),
            "f1": round(f1, 4),
            "pr_auc": round(ap, 4),
            "support": support,
            "tp": tp,
            "fp": fp,
            "fn": fn,
            "threshold": th,
        }
        total_tp += tp
        total_fp += fp
        total_fn += fn
        if support > 0:
            f1s.append(f1)
            aps.append(ap)

    micro_p, micro_r, micro_f1 = prf1(total_tp, total_fp, total_fn)
    macro_f1 = sum(f1s) / len(f1s) if f1s else 0.0
    macro_ap = sum(aps) / len(aps) if aps else 0.0

    # Per-source breakdown
    by_source: dict[str, list[dict]] = defaultdict(list)
    for r in rows:
        by_source[r.get("source", "unknown")].append(r)

    source_macro_f1 = {}
    if len(by_source) > 1:
        for src, srows in sorted(by_source.items()):
            sub = evaluate_predictions(srows, classes, thresholds)
            source_macro_f1[src] = sub["overall"]["macro_f1"]

    return {
        "num_examples": len(rows),
        "classes": classes,
        "overall": {
            "macro_f1": round(macro_f1, 4),
            "micro_f1": round(micro_f1, 4),
            "micro_precision": round(micro_p, 4),
            "micro_recall": round(micro_r, 4),
            "macro_pr_auc": round(macro_ap, 4),
        },
        "per_technique": per_class,
        "confusion_matrix_single_label": confusion,
        "fp_cooccurrence": fp_cooccur,
        "per_source_macro_f1": source_macro_f1,
    }


def tune_thresholds(rows: list[dict], classes: list[str]) -> dict[str, float]:
    """Grid-search per-class decision thresholds on validation predictions."""
    best = {}
    grid = [i / 20.0 for i in range(2, 19)]  # 0.10 .. 0.90
    for c in classes:
        yt = [1 if c in {t.strip() for t in r["true_techniques"].split(";")} else 0 for r in rows]
        yp = [float(r[f"prob_{c}"]) for r in rows]
        best_th, best_f1 = 0.5, -1.0
        for th in grid:
            tp = sum(1 for t, p in zip(yt, yp) if t == 1 and p >= th)
            fp = sum(1 for t, p in zip(yt, yp) if t == 0 and p >= th)
            fn = sum(1 for t, p in zip(yt, yp) if t == 1 and p < th)
            _, _, f1 = prf1(tp, fp, fn)
            if f1 > best_f1:
                best_f1, best_th = f1, th
        best[c] = best_th
    return best


def infer_classes(fieldnames: list[str]) -> list[str]:
    return [f[len("prob_") :] for f in fieldnames if f.startswith("prob_")]


def render_markdown(val_res: dict, unseen_res: dict | None = None) -> str:
    lines = [
        "# Phase 1 Evaluation Report",
        "",
        "## Validation Split",
        "",
        f"- **Examples:** {val_res['num_examples']}",
        f"- **Macro F1:** **{val_res['overall']['macro_f1']:.4f}**",
        f"- **Micro F1:** {val_res['overall']['micro_f1']:.4f}",
        f"- **Macro PR-AUC:** {val_res['overall']['macro_pr_auc']:.4f}",
        "",
        "| Technique | Precision | Recall | F1 | PR-AUC | Support | Threshold |",
        "|---|---:|---:|---:|---:|---:|---:|",
    ]
    for c, m in val_res["per_technique"].items():
        lines.append(
            f"| `{c}` | {m['precision']:.3f} | {m['recall']:.3f} | **{m['f1']:.3f}** | {m['pr_auc']:.3f} | {m['support']} | {m['threshold']:.2f} |"
        )

    classes = val_res["classes"]
    lines.extend(["", "### Single-Label Confusion Matrix (rows = true, cols = top predicted)", ""])
    lines.append("| True \\ Pred | " + " | ".join(f"`{c}`" for c in classes) + " |")
    lines.append("|---|" + "|".join(["---:"] * len(classes)) + "|")
    cm = val_res["confusion_matrix_single_label"]
    for c in classes:
        vals = " | ".join(str(cm[c][c2]) for c2 in classes)
        lines.append(f"| `{c}` | {vals} |")

    if unseen_res is not None:
        gap = round(val_res["overall"]["macro_f1"] - unseen_res["overall"]["macro_f1"], 4)
        lines.extend([
            "",
            "## Unseen-Source Generalization Test",
            "",
            f"- **Examples:** {unseen_res['num_examples']}",
            f"- **Unseen-Source Macro F1:** **{unseen_res['overall']['macro_f1']:.4f}**",
            f"- **Generalization Gap (Val - Unseen):** `{gap:+.4f}`",
            "",
            "| Technique | Val F1 | Unseen F1 | Gap | Unseen Support |",
            "|---|---:|---:|---:|---:|",
        ])
        for c in classes:
            vf = val_res["per_technique"][c]["f1"]
            uf = unseen_res["per_technique"][c]["f1"]
            sup = unseen_res["per_technique"][c]["support"]
            lines.append(f"| `{c}` | {vf:.3f} | {uf:.3f} | {vf - uf:+.3f} | {sup} |")

    lines.append("")
    return "\n".join(lines)


def load_csv(path: Path) -> tuple[list[dict], list[str]]:
    with path.open("r", newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        return list(reader), list(reader.fieldnames or [])


def main() -> int:
    ap = argparse.ArgumentParser(description="Evaluate multi-label technique predictions.")
    ap.add_argument("--preds", type=Path, required=True, help="Validation (or test) predictions CSV.")
    ap.add_argument("--unseen-preds", type=Path, default=None, help="Optional unseen-source predictions CSV.")
    ap.add_argument("--tune-thresholds", action="store_true", help="Tune per-class thresholds on --preds.")
    ap.add_argument("--out-json", type=Path, default=None)
    ap.add_argument("--out-md", type=Path, default=None)
    args = ap.parse_args()

    val_rows, fieldnames = load_csv(args.preds)
    classes = infer_classes(fieldnames)
    if not classes:
        print("No prob_<class> columns found in predictions CSV.", file=sys.stderr)
        return 1

    thresholds = tune_thresholds(val_rows, classes) if args.tune_thresholds else {c: 0.5 for c in classes}
    val_res = evaluate_predictions(val_rows, classes, thresholds)
    unseen_res = None
    if args.unseen_preds:
        unseen_rows, _ = load_csv(args.unseen_preds)
        unseen_res = evaluate_predictions(unseen_rows, classes, thresholds)

    payload = {
        "val": val_res,
        "unseen_source": unseen_res,
        "generalization_gap_macro_f1": (
            round(val_res["overall"]["macro_f1"] - unseen_res["overall"]["macro_f1"], 4)
            if unseen_res is not None
            else None
        ),
    }
    md = render_markdown(val_res, unseen_res)

    if args.out_json:
        args.out_json.parent.mkdir(parents=True, exist_ok=True)
        args.out_json.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    if args.out_md:
        args.out_md.parent.mkdir(parents=True, exist_ok=True)
        args.out_md.write_text(md, encoding="utf-8")
    print(md)
    return 0


if __name__ == "__main__":
    sys.exit(main())
