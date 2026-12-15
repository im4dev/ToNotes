#!/usr/bin/env python3
"""Create deterministic, leak-free train / val / unseen-source test splits.

Implements Phase 1 Section 6:
  - Optional hold-out of an entire source as `test_unseen_source`.
  - Remaining rows grouped by (source, violinist_id) when known, else (source, recording_id).
  - Never splits clips from the same recording or known violinist across train and val.
  - Greedy multi-label stratification so `val` matches the technique distribution.
  - Saves fixed seed, file lists per split, and leakage verification assertions.

Usage:
  python3 technique/scripts/make_splits.py --seed 42 --val-ratio 0.2
  python3 technique/scripts/make_splits.py --unseen-source orchidea --seed 42
"""

from __future__ import annotations

import argparse
import csv
import json
import random
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_MANIFEST = ROOT / "data" / "manifest.csv"
DEFAULT_OUT_DIR = ROOT / "data" / "splits"


def group_key(row: dict) -> str:
    src = row["source"]
    vid = (row.get("violinist_id") or "unknown").strip()
    if vid and vid.lower() != "unknown":
        return f"violinist:{src}:{vid}"
    rec = (row.get("recording_id") or row["file"]).strip()
    return f"recording:{src}:{rec}"


def row_techniques(row: dict) -> list[str]:
    return [t.strip() for t in row["techniques"].split(";") if t.strip()]


def assign_splits(
    rows: list[dict],
    val_ratio: float = 0.2,
    unseen_source: str | None = None,
    seed: int = 42,
) -> tuple[list[dict], dict]:
    if not (0.0 < val_ratio < 0.5):
        raise ValueError("val_ratio must be in (0, 0.5)")

    rng = random.Random(seed)
    unseen_rows = []
    pool_rows = []
    for r in rows:
        if unseen_source and r["source"] == unseen_source:
            unseen_rows.append(r)
        else:
            pool_rows.append(r)

    # Group pool rows by violinist (when known) or recording
    groups: dict[str, list[dict]] = defaultdict(list)
    for r in pool_rows:
        groups[group_key(r)].append(r)

    # Compute target val counts per technique
    total_tech = Counter()
    group_tech: dict[str, Counter] = {}
    for g, g_rows in groups.items():
        c = Counter()
        for r in g_rows:
            for t in row_techniques(r):
                c[t] += 1
                total_tech[t] += 1
        group_tech[g] = c

    target_val_tech = {t: n * val_ratio for t, n in total_tech.items()}

    # Iterative multi-label group stratification (Sechidis-style):
    # repeatedly pick the technique with largest remaining deficit and add the group
    # that best reduces L1 error across all techniques.
    unassigned = list(groups.keys())
    rng.shuffle(unassigned)

    val_groups: set[str] = set()
    val_tech = Counter()

    def l1_error(counts: Counter) -> float:
        return sum(abs(counts[t] - target_val_tech[t]) for t in total_tech)

    while len(val_groups) < len(groups) - 1 and unassigned:
        # Techniques still under their validation target
        deficits = {t: target_val_tech[t] - val_tech[t] for t in total_tech if target_val_tech[t] - val_tech[t] > 0.5}
        if not deficits:
            break
        # Pick rarest technique among those still needing validation samples
        focus_t = min(deficits.keys(), key=lambda t: (total_tech[t], -deficits[t]))
        candidates = [g for g in unassigned if group_tech[g][focus_t] > 0]
        if not candidates:
            # No remaining group has focus_t; avoid infinite loop by removing it from consideration
            target_val_tech[focus_t] = val_tech[focus_t]
            continue

        cur_err = l1_error(val_tech)
        best_g = None
        best_err = cur_err
        for g in candidates:
            trial = val_tech + group_tech[g]
            err = l1_error(trial)
            if err < best_err:
                best_err = err
                best_g = g

        if best_g is None:
            target_val_tech[focus_t] = val_tech[focus_t]
            continue

        val_groups.add(best_g)
        val_tech.update(group_tech[best_g])
        unassigned.remove(best_g)

    # Fallback: if greedy picked 0 val groups despite >=2 groups, place one smallest group in val
    if not val_groups and len(groups) >= 2:
        smallest = min(unassigned, key=lambda g: len(groups[g]))
        val_groups.add(smallest)

    labeled: list[dict] = []
    for r in pool_rows:
        g = group_key(r)
        out_r = dict(r)
        out_r["split"] = "val" if g in val_groups else "train"
        out_r["split_group"] = g
        labeled.append(out_r)
    for r in unseen_rows:
        out_r = dict(r)
        out_r["split"] = "test_unseen_source"
        out_r["split_group"] = group_key(r)
        labeled.append(out_r)

    verify_no_leakage(labeled)

    summary = build_summary(labeled, seed=seed, val_ratio=val_ratio, unseen_source=unseen_source)
    return labeled, summary


def verify_no_leakage(rows: list[dict]) -> None:
    by_split_rec: dict[str, set[str]] = defaultdict(set)
    by_split_vid: dict[str, set[str]] = defaultdict(set)
    for r in rows:
        sp = r["split"]
        rec = r.get("recording_id") or r["file"]
        by_split_rec[sp].add(rec)
        vid = (r.get("violinist_id") or "unknown").strip()
        if vid and vid.lower() != "unknown":
            by_split_vid[sp].add(f"{r['source']}:{vid}")

    splits = list(by_split_rec.keys())
    for i in range(len(splits)):
        for j in range(i + 1, len(splits)):
            a, b = splits[i], splits[j]
            rec_overlap = by_split_rec[a] & by_split_rec[b]
            if rec_overlap:
                raise AssertionError(f"Recording leakage between {a} and {b}: {sorted(rec_overlap)[:5]}")
            vid_overlap = by_split_vid[a] & by_split_vid[b]
            if vid_overlap:
                raise AssertionError(f"Violinist leakage between {a} and {b}: {sorted(vid_overlap)[:5]}")


def build_summary(rows: list[dict], seed: int, val_ratio: float, unseen_source: str | None) -> dict:
    split_counts = Counter(r["split"] for r in rows)
    tech_by_split: dict[str, Counter] = defaultdict(Counter)
    src_by_split: dict[str, Counter] = defaultdict(Counter)
    for r in rows:
        sp = r["split"]
        src_by_split[sp][r["source"]] += 1
        for t in row_techniques(r):
            tech_by_split[sp][t] += 1

    return {
        "seed": seed,
        "val_ratio": val_ratio,
        "unseen_source": unseen_source,
        "leakage_check": "passed",
        "splits": {
            sp: {
                "segments": split_counts[sp],
                "sources": dict(src_by_split[sp]),
                "techniques": dict(tech_by_split[sp]),
            }
            for sp in sorted(split_counts.keys())
        },
    }


def write_splits(rows: list[dict], summary: dict, out_dir: Path) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    if not rows:
        raise ValueError("No rows to split")
    fieldnames = list(rows[0].keys())

    def dump(path: Path, subset: list[dict]) -> None:
        with path.open("w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=fieldnames)
            w.writeheader()
            w.writerows(subset)

    dump(out_dir / "splits.csv", rows)
    for sp in ("train", "val", "test_unseen_source"):
        sub = [r for r in rows if r["split"] == sp]
        if sub:
            dump(out_dir / f"{sp}.csv", sub)
            (out_dir / f"{sp}_files.txt").write_text(
                "\n".join(sorted({r["file"] for r in sub})) + "\n", encoding="utf-8"
            )

    (out_dir / "split_metadata.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")


def main() -> int:
    ap = argparse.ArgumentParser(description="Create leak-free Phase 1 train/val/unseen-source splits.")
    ap.add_argument("--manifest", type=Path, default=DEFAULT_MANIFEST)
    ap.add_argument("--out-dir", type=Path, default=DEFAULT_OUT_DIR)
    ap.add_argument("--val-ratio", type=float, default=0.2)
    ap.add_argument("--unseen-source", type=str, default=None, help="Hold out an entire source for generalization test.")
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    if not args.manifest.exists():
        print(f"Manifest not found: {args.manifest}", file=sys.stderr)
        return 1

    with args.manifest.open("r", newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    labeled, summary = assign_splits(
        rows, val_ratio=args.val_ratio, unseen_source=args.unseen_source, seed=args.seed
    )
    write_splits(labeled, summary, args.out_dir)
    print(json.dumps(summary, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
