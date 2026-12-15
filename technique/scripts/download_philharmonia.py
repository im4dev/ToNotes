#!/usr/bin/env python3
"""Download Philharmonia Orchestra Violin sound samples and record provenance.

Source:
  https://philharmonia.co.uk/resources/sound-samples/
License (verified 2026-12-15):
  "You are free to use these samples as you wish, including releasing them as
   part of a commercial work. The only restriction is that they must not be
   sold or made available 'as is' (i.e. as samples or as a sampler instrument)."

Downloads Strings.zip (~171 MB), extracts only violin audio files, and deletes
the archive unless --keep-zip is specified.

Usage:
  python3 technique/scripts/download_philharmonia.py
"""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import re
import shutil
import subprocess
import sys
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUT = ROOT / "data" / "raw" / "philharmonia"

PAGE_URL = "https://philharmonia.co.uk/resources/sound-samples/"
STRINGS_ZIP_URL = "https://philharmonia-assets.s3-eu-west-1.amazonaws.com/uploads/2020/02/12112005/Strings.zip"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36",
    "Referer": PAGE_URL,
}


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def download_zip(url: str, dest: Path, timeout: int = 180) -> None:
    if dest.exists() and dest.stat().st_size > 0:
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(".zip.part")
    if shutil.which("curl"):
        r = subprocess.run(
            [
                "curl",
                "-fL",
                "-C",
                "-",
                "--retry",
                "3",
                "--retry-delay",
                "2",
                "--connect-timeout",
                "15",
                "-A",
                HEADERS["User-Agent"],
                "-e",
                HEADERS["Referer"],
                "-o",
                str(tmp),
                url,
            ],
            check=False,
        )
        if r.returncode == 0 and tmp.exists() and tmp.stat().st_size > 0:
            tmp.replace(dest)
            return
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=timeout) as resp, tmp.open("wb") as out:
        total = int(resp.headers.get("Content-Length", "0") or "0")
        got = 0
        last_mb = -1
        while True:
            chunk = resp.read(1 << 17)
            if not chunk:
                break
            out.write(chunk)
            got += len(chunk)
            mb = got // (20 * 1024 * 1024)
            if mb != last_mb:
                last_mb = mb
                if total > 0:
                    print(f"[philharmonia] downloaded {got / 1048576:.1f}/{total / 1048576:.1f} MB", flush=True)
    tmp.replace(dest)


def main() -> int:
    ap = argparse.ArgumentParser(description="Download Philharmonia Orchestra Violin sound samples.")
    ap.add_argument("--out-dir", type=Path, default=DEFAULT_OUT)
    ap.add_argument("--keep-zip", action="store_true")
    args = ap.parse_args()

    args.out_dir.mkdir(parents=True, exist_ok=True)
    zip_path = args.out_dir / "_Strings.zip"
    violin_dir = args.out_dir / "violin"
    violin_dir.mkdir(parents=True, exist_ok=True)

    print(f"[philharmonia] downloading {STRINGS_ZIP_URL} ...", flush=True)
    download_zip(STRINGS_ZIP_URL, zip_path)
    archive_sha = sha256_file(zip_path)

    extracted = []
    with zipfile.ZipFile(zip_path, "r") as zf:
        for member in zf.infolist():
            if member.is_dir() or "__MACOSX" in member.filename:
                continue
            name = Path(member.filename).name
            if not name or name.startswith("."):
                continue
            low = member.filename.lower()
            if "violin" not in low:
                continue
            if not re.search(r"\.(mp3|wav|aiff?|flac)$", name, re.IGNORECASE):
                continue
            dest = violin_dir / name
            if not dest.exists():
                with zf.open(member) as src, dest.open("wb") as dst:
                    dst.write(src.read())
            extracted.append(dest.relative_to(args.out_dir).as_posix())

    if not args.keep_zip:
        zip_path.unlink(missing_ok=True)

    record_path = args.out_dir / "download_record.json"
    payload = {
        "source": "philharmonia",
        "name": "Philharmonia Orchestra Sound Samples (Violin)",
        "license": "philharmonia_commercial_no_raw_resale",
        "commercial_ok": True,
        "terms_summary": "Free to use in commercial works; must not be sold or made available 'as is' (as samples or sampler instrument).",
        "source_page": PAGE_URL,
        "archive_url": STRINGS_ZIP_URL,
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
