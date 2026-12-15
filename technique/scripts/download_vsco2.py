#!/usr/bin/env python3
"""Download VSCO 2 Community Edition Solo Violin WAVs (CC0 1.0 Public Domain).

Source:
  https://github.com/sgossner/VSCO-2-CE
License:
  CC0 1.0 Universal (Public Domain Dedication) — unrestricted commercial use.

Usage:
  python3 technique/scripts/download_vsco2.py
"""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import sys
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUT = ROOT / "data" / "raw" / "vsco2_ce"
USER_AGENT = "ToNotes-TechniquePipeline/0.1"

SUBFOLDERS = ["Arco Vib", "Pizz", "spic"]


def fetch_json(url: str, timeout: int = 20):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def download_file(url: str, dest: Path, timeout: int = 60) -> bool:
    if dest.exists() and dest.stat().st_size > 0:
        return False
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp, tmp.open("wb") as out:
        while True:
            chunk = resp.read(1 << 16)
            if not chunk:
                break
            out.write(chunk)
    tmp.replace(dest)
    return True


def main() -> int:
    ap = argparse.ArgumentParser(description="Download VSCO 2 CE Solo Violin WAV files (CC0).")
    ap.add_argument("--out-dir", type=Path, default=DEFAULT_OUT)
    ap.add_argument("--include-trem", action="store_true", help="Also download Solo Violin/Trem.")
    args = ap.parse_args()

    folders = list(SUBFOLDERS) + (["Trem"] if args.include_trem else [])
    args.out_dir.mkdir(parents=True, exist_ok=True)

    items = []
    for sub in folders:
        encoded_sub = urllib.parse.quote(sub)
        api_url = f"https://api.github.com/repos/sgossner/VSCO-2-CE/contents/Strings/Solo%20Violin/{encoded_sub}"
        entries = fetch_json(api_url)
        wavs = [e for e in entries if e.get("type") == "file" and e["name"].lower().endswith(".wav")]
        print(f"[vsco2_ce] {sub}: {len(wavs)} wavs", flush=True)
        for e in wavs:
            dest = args.out_dir / "Solo Violin" / sub / e["name"]
            dl_url = e["download_url"]
            downloaded = download_file(dl_url, dest)
            items.append({
                "subfolder": sub,
                "file": dest.relative_to(args.out_dir).as_posix(),
                "url": dl_url,
                "downloaded": downloaded,
                "sha256": sha256_file(dest),
                "size_bytes": dest.stat().st_size,
            })

    record_path = args.out_dir / "download_record.json"
    payload = {
        "source": "vsco2_ce",
        "name": "Versilian Studios Chamber Orchestra 2 Community Edition (Solo Violin)",
        "license": "cc0_1_0",
        "commercial_ok": True,
        "terms_summary": "CC0 1.0 Universal Public Domain Dedication.",
        "source_url": "https://github.com/sgossner/VSCO-2-CE",
        "last_updated_utc": dt.datetime.now(dt.timezone.utc).isoformat(),
        "total_files": len(items),
        "items": items,
    }
    record_path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    print(f"Done. Downloaded/verified {len(items)} files -> {record_path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
