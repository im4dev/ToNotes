#!/usr/bin/env python3
"""Download TinySOL Violin ordinario subset (CC BY 4.0) and record provenance.

Original DOI:
  https://doi.org/10.5281/zenodo.3685367
Mirror used for reliable CLI download:
  https://huggingface.co/datasets/dronefreak/TinySOL
License:
  CC BY 4.0 (Attribution required; commercial use permitted).

Downloads TinySOL_metadata.csv and TinySOL.tar.gz (~1.0 GB), extracts ONLY
Strings/Violin/ WAVs, and deletes the archive unless --keep-tar is passed.

Usage:
  python3 technique/scripts/download_tinysol.py
"""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import sys
import tarfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUT = ROOT / "data" / "raw" / "tinysol"

HF_BASE = "https://huggingface.co/datasets/dronefreak/TinySOL/resolve/main/original"
META_URL = f"{HF_BASE}/TinySOL_metadata.csv"
TAR_URL = f"{HF_BASE}/TinySOL.tar.gz"
USER_AGENT = "ToNotes-TechniquePipeline/0.1"


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def download_file(url: str, dest: Path, timeout: int = 300) -> None:
    if dest.exists() and dest.stat().st_size > 0:
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp, tmp.open("wb") as out:
        total = int(resp.headers.get("Content-Length", "0") or "0")
        got = 0
        last_step = -1
        while True:
            chunk = resp.read(1 << 18)
            if not chunk:
                break
            out.write(chunk)
            got += len(chunk)
            step = got // (100 * 1024 * 1024)
            if step != last_step:
                last_step = step
                if total > 0:
                    print(f"[tinysol] downloaded {got / 1048576:.0f}/{total / 1048576:.0f} MB", flush=True)
    tmp.replace(dest)


def main() -> int:
    ap = argparse.ArgumentParser(description="Download TinySOL Violin subset (CC BY 4.0).")
    ap.add_argument("--out-dir", type=Path, default=DEFAULT_OUT)
    ap.add_argument("--keep-tar", action="store_true")
    args = ap.parse_args()

    args.out_dir.mkdir(parents=True, exist_ok=True)
    meta_path = args.out_dir / "TinySOL_metadata.csv"
    tar_path = args.out_dir / "_TinySOL.tar.gz"

    print("[tinysol] downloading TinySOL_metadata.csv ...", flush=True)
    download_file(META_URL, meta_path)

    print("[tinysol] downloading TinySOL.tar.gz (~1.0 GB) ...", flush=True)
    download_file(TAR_URL, tar_path)
    archive_sha = sha256_file(tar_path)

    extracted = []
    with tarfile.open(tar_path, "r:gz") as tf:
        for member in tf.getmembers():
            if not member.isfile():
                continue
            norm = member.name.lstrip("./")
            if not norm.startswith("Strings/Violin/"):
                continue
            if not norm.lower().endswith(".wav"):
                continue
            dest = args.out_dir / norm
            dest.parent.mkdir(parents=True, exist_ok=True)
            if not dest.exists():
                src = tf.extractfile(member)
                if src is not None:
                    with dest.open("wb") as out:
                        out.write(src.read())
            extracted.append(norm)

    if not args.keep_tar:
        tar_path.unlink(missing_ok=True)

    record_path = args.out_dir / "download_record.json"
    payload = {
        "source": "tinysol",
        "name": "TinySOL (IRCAM — Violin ordinario)",
        "license": "cc_by_4_0",
        "commercial_ok": True,
        "terms_summary": "Creative Commons Attribution 4.0 International (CC BY 4.0).",
        "original_doi": "https://doi.org/10.5281/zenodo.3685367",
        "mirror_url": TAR_URL,
        "archive_sha256": archive_sha,
        "last_updated_utc": dt.datetime.now(dt.timezone.utc).isoformat(),
        "extracted_count": len(extracted),
        "files": sorted(extracted),
    }
    record_path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    print(f"Done. Extracted {len(extracted)} violin files -> {record_path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
