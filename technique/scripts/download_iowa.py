#!/usr/bin/env python3
"""Download University of Iowa MIS Violin recordings and record license provenance.

Source terms (verified 2026-12-15):
  "freely available on this website and may be downloaded and used for any
   projects, without restrictions."
  https://theremin.music.uiowa.edu/MISviolin.html
  https://theremin.music.uiowa.edu/MIS-Pitches-2012/MISviolin2012.html

Usage:
  python3 technique/scripts/download_iowa.py --subset 2012
  python3 technique/scripts/download_iowa.py --subset classic
  python3 technique/scripts/download_iowa.py --subset all
"""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import re
import sys
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUT = ROOT / "data" / "raw" / "iowa"

PAGES = {
    "2012": "https://theremin.music.uiowa.edu/MIS-Pitches-2012/MISviolin2012.html",
    "classic": "https://theremin.music.uiowa.edu/MISviolin.html",
}

USER_AGENT = "ToNotes-TechniquePipeline/0.1"


def fetch_text(url: str, timeout: int = 20) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode("latin1", errors="ignore")


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def download_file(url: str, dest: Path, timeout: int = 60) -> bool:
    """Download URL to dest atomically. Returns True if downloaded, False if skipped."""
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


def resolve_url(base_url: str, href: str) -> str:
    # Iowa HTML contains raw spaces in href paths; encode cleanly before urljoin.
    parts = urllib.parse.urlsplit(href.strip())
    encoded_path = urllib.parse.quote(parts.path, safe="/-_.~()")
    rebuilt = urllib.parse.urlunsplit((parts.scheme, parts.netloc, encoded_path, parts.query, parts.fragment))
    return urllib.parse.urljoin(base_url, rebuilt)


def download_2012(out_dir: Path, limit: int | None = None, keep_zips: bool = False) -> list[dict]:
    page_url = PAGES["2012"]
    html = fetch_text(page_url)
    hrefs = sorted(set(re.findall(r'href="([^"]+\.zip)"', html, re.IGNORECASE)))
    if limit is not None:
        hrefs = hrefs[:limit]

    target_dir = out_dir / "2012"
    zip_dir = out_dir / "_zips"
    target_dir.mkdir(parents=True, exist_ok=True)

    records = []
    for i, href in enumerate(hrefs, 1):
        url = resolve_url(page_url, href)
        zip_name = Path(urllib.parse.unquote(urllib.parse.urlsplit(url).path)).name
        zip_path = zip_dir / zip_name
        print(f"[2012 {i}/{len(hrefs)}] {zip_name} ...", flush=True)
        downloaded = download_file(url, zip_path)
        extracted = []
        with zipfile.ZipFile(zip_path, "r") as zf:
            for member in zf.infolist():
                if member.is_dir():
                    continue
                name = Path(member.filename).name
                if not name or name.startswith(".") or "__MACOSX" in member.filename:
                    continue
                if not re.search(r"\.(aiff?|wav)$", name, re.IGNORECASE):
                    continue
                dest = target_dir / name
                if not dest.exists():
                    with zf.open(member) as src, dest.open("wb") as dst:
                        dst.write(src.read())
                extracted.append(str(dest.relative_to(out_dir)))
        records.append({
            "subset": "2012",
            "archive": zip_name,
            "url": url,
            "downloaded": downloaded,
            "sha256": sha256_file(zip_path),
            "extracted_count": len(extracted),
            "files": sorted(extracted),
        })
        if not keep_zips:
            zip_path.unlink(missing_ok=True)

    if not keep_zips and zip_dir.exists() and not any(zip_dir.iterdir()):
        zip_dir.rmdir()
    return records


def download_classic(out_dir: Path, limit: int | None = None) -> list[dict]:
    page_url = PAGES["classic"]
    html = fetch_text(page_url)
    hrefs = sorted(set(re.findall(r'href="([^"]+\.aiff?)"', html, re.IGNORECASE)))
    if limit is not None:
        hrefs = hrefs[:limit]

    target_dir = out_dir / "classic"
    target_dir.mkdir(parents=True, exist_ok=True)

    records = []
    for i, href in enumerate(hrefs, 1):
        url = resolve_url(page_url, href)
        fname = Path(urllib.parse.unquote(urllib.parse.urlsplit(url).path)).name
        dest = target_dir / fname
        print(f"[classic {i}/{len(hrefs)}] {fname} ...", flush=True)
        downloaded = download_file(url, dest)
        records.append({
            "subset": "classic",
            "file": str(dest.relative_to(out_dir)),
            "url": url,
            "downloaded": downloaded,
            "sha256": sha256_file(dest),
            "size_bytes": dest.stat().st_size,
        })
    return records


def main() -> int:
    ap = argparse.ArgumentParser(description="Download University of Iowa MIS Violin recordings.")
    ap.add_argument("--subset", choices=["2012", "classic", "all"], default="2012")
    ap.add_argument("--out-dir", type=Path, default=DEFAULT_OUT)
    ap.add_argument("--limit", type=int, default=None, help="Optional cap on archives/files (for smoke testing).")
    ap.add_argument("--keep-zips", action="store_true", help="Keep downloaded zip archives on disk.")
    args = ap.parse_args()

    args.out_dir.mkdir(parents=True, exist_ok=True)
    record_path = args.out_dir / "download_record.json"
    existing = json.loads(record_path.read_text()) if record_path.exists() else {}

    items = list(existing.get("items", []))
    seen_urls = {it["url"] for it in items}

    new_items = []
    if args.subset in ("2012", "all"):
        new_items.extend(download_2012(args.out_dir, limit=args.limit, keep_zips=args.keep_zips))
    if args.subset in ("classic", "all"):
        new_items.extend(download_classic(args.out_dir, limit=args.limit))

    for it in new_items:
        if it["url"] in seen_urls:
            items = [x for x in items if x["url"] != it["url"]]
        items.append(it)
        seen_urls.add(it["url"])

    payload = {
        "source": "iowa",
        "name": "University of Iowa Musical Instrument Samples (MIS — Violin)",
        "license": "no_restrictions",
        "commercial_ok": True,
        "terms_summary": "Freely available on website; may be downloaded and used for any projects, without restrictions.",
        "source_pages": PAGES,
        "last_updated_utc": dt.datetime.now(dt.timezone.utc).isoformat(),
        "items": items,
    }
    record_path.write_text(json.dumps(payload, indent=2) + "\n")
    print(f"Done. Wrote provenance record to {record_path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
