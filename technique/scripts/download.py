#!/usr/bin/env python3
"""Unified downloader for the 4 commercially cleared Phase 1 violin datasets.

Sources:
  - iowa:         University of Iowa MIS Violin (no restrictions)
  - vsco2_ce:     VSCO 2 CE Solo Violin (CC0 1.0)
  - philharmonia: Philharmonia Orchestra Violin (commercial allowed, no raw resale)
  - tinysol:      TinySOL Violin ordinario (CC BY 4.0)

Usage:
  python3 technique/scripts/download.py
  python3 technique/scripts/download.py --sources iowa vsco2_ce
  python3 technique/scripts/download.py --sources iowa --iowa-subset all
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
import tarfile
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_RAW_DIR = ROOT / "data" / "raw"
USER_AGENT = "ToNotes-TechniquePipeline/0.1"
BROWSER_UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36"

IOWA_PAGES = {
    "2012": "https://theremin.music.uiowa.edu/MIS-Pitches-2012/MISviolin2012.html",
    "classic": "https://theremin.music.uiowa.edu/MISviolin.html",
}
PHIL_PAGE = "https://philharmonia.co.uk/resources/sound-samples/"
PHIL_ZIP_URL = "https://philharmonia-assets.s3-eu-west-1.amazonaws.com/uploads/2020/02/12112005/Strings.zip"
TINYSOL_BASE = "https://huggingface.co/datasets/dronefreak/TinySOL/resolve/main/original"
TINYSOL_META_URL = f"{TINYSOL_BASE}/TinySOL_metadata.csv"
TINYSOL_TAR_URL = f"{TINYSOL_BASE}/TinySOL.tar.gz"


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def fetch_text(url: str, encoding: str = "utf-8", timeout: int = 20) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode(encoding, errors="ignore")


def download_file(
    url: str,
    dest: Path,
    headers: dict[str, str] | None = None,
    timeout: int = 180,
    prefer_curl: bool = False,
) -> bool:
    if dest.exists() and dest.stat().st_size > 0:
        return False
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    hdrs = {"User-Agent": USER_AGENT, **(headers or {})}

    if prefer_curl and shutil.which("curl"):
        cmd = ["curl", "-fL", "-C", "-", "--retry", "3", "--retry-delay", "2", "--connect-timeout", "15"]
        for k, v in hdrs.items():
            cmd.extend(["-H", f"{k}: {v}"])
        cmd.extend(["-o", str(tmp), url])
        r = subprocess.run(cmd, check=False)
        if r.returncode == 0 and tmp.exists() and tmp.stat().st_size > 0:
            tmp.replace(dest)
            return True

    req = urllib.request.Request(url, headers=hdrs)
    with urllib.request.urlopen(req, timeout=timeout) as resp, tmp.open("wb") as out:
        while True:
            chunk = resp.read(1 << 17)
            if not chunk:
                break
            out.write(chunk)
    tmp.replace(dest)
    return True


def resolve_url(base_url: str, href: str) -> str:
    parts = urllib.parse.urlsplit(href.strip())
    encoded_path = urllib.parse.quote(parts.path, safe="/-_.~()")
    rebuilt = urllib.parse.urlunsplit((parts.scheme, parts.netloc, encoded_path, parts.query, parts.fragment))
    return urllib.parse.urljoin(base_url, rebuilt)


def download_iowa(raw_dir: Path, subset: str = "2012", limit: int | None = None) -> None:
    out_dir = raw_dir / "iowa"
    out_dir.mkdir(parents=True, exist_ok=True)
    items = []

    if subset in ("2012", "all"):
        html = fetch_text(IOWA_PAGES["2012"], encoding="latin1")
        hrefs = sorted(set(re.findall(r'href="([^"]+\.zip)"', html, re.IGNORECASE)))
        if limit is not None:
            hrefs = hrefs[:limit]
        target_dir = out_dir / "2012"
        zip_dir = out_dir / "_zips"
        target_dir.mkdir(parents=True, exist_ok=True)
        for i, href in enumerate(hrefs, 1):
            url = resolve_url(IOWA_PAGES["2012"], href)
            zip_name = Path(urllib.parse.unquote(urllib.parse.urlsplit(url).path)).name
            zip_path = zip_dir / zip_name
            print(f"[iowa 2012 {i}/{len(hrefs)}] {zip_name}", flush=True)
            download_file(url, zip_path)
            extracted = []
            with zipfile.ZipFile(zip_path, "r") as zf:
                for member in zf.infolist():
                    if member.is_dir() or "__MACOSX" in member.filename:
                        continue
                    name = Path(member.filename).name
                    if not name or name.startswith(".") or not re.search(r"\.(aiff?|wav)$", name, re.I):
                        continue
                    dest = target_dir / name
                    if not dest.exists():
                        with zf.open(member) as src, dest.open("wb") as dst:
                            dst.write(src.read())
                    extracted.append(dest.relative_to(out_dir).as_posix())
            items.append({"subset": "2012", "archive": zip_name, "url": url, "sha256": sha256_file(zip_path), "files": sorted(extracted)})
            zip_path.unlink(missing_ok=True)
        if zip_dir.exists() and not any(zip_dir.iterdir()):
            zip_dir.rmdir()

    if subset in ("classic", "all"):
        html = fetch_text(IOWA_PAGES["classic"], encoding="latin1")
        hrefs = sorted(set(re.findall(r'href="([^"]+\.aiff?)"', html, re.IGNORECASE)))
        if limit is not None:
            hrefs = hrefs[:limit]
        target_dir = out_dir / "classic"
        target_dir.mkdir(parents=True, exist_ok=True)
        for i, href in enumerate(hrefs, 1):
            url = resolve_url(IOWA_PAGES["classic"], href)
            fname = Path(urllib.parse.unquote(urllib.parse.urlsplit(url).path)).name
            dest = target_dir / fname
            print(f"[iowa classic {i}/{len(hrefs)}] {fname}", flush=True)
            download_file(url, dest)
            items.append({"subset": "classic", "file": dest.relative_to(out_dir).as_posix(), "url": url, "sha256": sha256_file(dest)})

    (out_dir / "download_record.json").write_text(
        json.dumps({
            "source": "iowa",
            "license": "no_restrictions",
            "commercial_ok": True,
            "source_pages": IOWA_PAGES,
            "last_updated_utc": dt.datetime.now(dt.timezone.utc).isoformat(),
            "items": items,
        }, indent=2) + "\n",
        encoding="utf-8",
    )


def download_vsco2(raw_dir: Path, include_trem: bool = False) -> None:
    out_dir = raw_dir / "vsco2_ce"
    out_dir.mkdir(parents=True, exist_ok=True)
    folders = ["Arco Vib", "Pizz", "spic"] + (["Trem"] if include_trem else [])
    items = []
    for sub in folders:
        api_url = f"https://api.github.com/repos/sgossner/VSCO-2-CE/contents/Strings/Solo%20Violin/{urllib.parse.quote(sub)}"
        entries = json.loads(fetch_text(api_url))
        wavs = [e for e in entries if e.get("type") == "file" and e["name"].lower().endswith(".wav")]
        print(f"[vsco2_ce] {sub}: {len(wavs)} wavs", flush=True)
        for e in wavs:
            dest = out_dir / "Solo Violin" / sub / e["name"]
            download_file(e["download_url"], dest)
            items.append({"subfolder": sub, "file": dest.relative_to(out_dir).as_posix(), "url": e["download_url"], "sha256": sha256_file(dest)})

    (out_dir / "download_record.json").write_text(
        json.dumps({
            "source": "vsco2_ce",
            "license": "cc0_1_0",
            "commercial_ok": True,
            "source_url": "https://github.com/sgossner/VSCO-2-CE",
            "last_updated_utc": dt.datetime.now(dt.timezone.utc).isoformat(),
            "total_files": len(items),
            "items": items,
        }, indent=2) + "\n",
        encoding="utf-8",
    )


def download_philharmonia(raw_dir: Path) -> None:
    out_dir = raw_dir / "philharmonia"
    out_dir.mkdir(parents=True, exist_ok=True)
    zip_path = out_dir / "_Strings.zip"
    violin_dir = out_dir / "violin"
    violin_dir.mkdir(parents=True, exist_ok=True)

    print(f"[philharmonia] downloading {PHIL_ZIP_URL} ...", flush=True)
    download_file(PHIL_ZIP_URL, zip_path, headers={"User-Agent": BROWSER_UA, "Referer": PHIL_PAGE}, prefer_curl=True)
    archive_sha = sha256_file(zip_path)

    extracted = []
    with zipfile.ZipFile(zip_path, "r") as zf:
        for member in zf.infolist():
            if member.is_dir() or "__MACOSX" in member.filename:
                continue
            name = Path(member.filename).name
            if not name or name.startswith(".") or "violin" not in member.filename.lower():
                continue
            if not re.search(r"\.(mp3|wav|aiff?|flac)$", name, re.I):
                continue
            dest = violin_dir / name
            if not dest.exists():
                with zf.open(member) as src, dest.open("wb") as dst:
                    dst.write(src.read())
            extracted.append(dest.relative_to(out_dir).as_posix())
    zip_path.unlink(missing_ok=True)

    (out_dir / "download_record.json").write_text(
        json.dumps({
            "source": "philharmonia",
            "license": "philharmonia_commercial_no_raw_resale",
            "commercial_ok": True,
            "source_page": PHIL_PAGE,
            "archive_url": PHIL_ZIP_URL,
            "archive_sha256": archive_sha,
            "last_updated_utc": dt.datetime.now(dt.timezone.utc).isoformat(),
            "extracted_count": len(extracted),
            "files": sorted(extracted),
        }, indent=2) + "\n",
        encoding="utf-8",
    )


def download_tinysol(raw_dir: Path) -> None:
    out_dir = raw_dir / "tinysol"
    out_dir.mkdir(parents=True, exist_ok=True)
    meta_path = out_dir / "TinySOL_metadata.csv"
    tar_path = out_dir / "_TinySOL.tar.gz"

    print("[tinysol] downloading TinySOL_metadata.csv & TinySOL.tar.gz ...", flush=True)
    download_file(TINYSOL_META_URL, meta_path)
    download_file(TINYSOL_TAR_URL, tar_path, timeout=300, prefer_curl=True)
    archive_sha = sha256_file(tar_path)

    extracted = []
    with tarfile.open(tar_path, "r:gz") as tf:
        for member in tf.getmembers():
            if not member.isfile():
                continue
            norm = member.name.lstrip("./")
            if not norm.startswith("Strings/Violin/") or not norm.lower().endswith(".wav"):
                continue
            dest = out_dir / norm
            dest.parent.mkdir(parents=True, exist_ok=True)
            if not dest.exists():
                src = tf.extractfile(member)
                if src is not None:
                    with dest.open("wb") as out:
                        out.write(src.read())
            extracted.append(norm)
    tar_path.unlink(missing_ok=True)

    (out_dir / "download_record.json").write_text(
        json.dumps({
            "source": "tinysol",
            "license": "cc_by_4_0",
            "commercial_ok": True,
            "original_doi": "https://doi.org/10.5281/zenodo.3685367",
            "mirror_url": TINYSOL_TAR_URL,
            "archive_sha256": archive_sha,
            "last_updated_utc": dt.datetime.now(dt.timezone.utc).isoformat(),
            "extracted_count": len(extracted),
            "files": sorted(extracted),
        }, indent=2) + "\n",
        encoding="utf-8",
    )


def main() -> int:
    ap = argparse.ArgumentParser(description="Download commercial Phase 1 violin datasets.")
    ap.add_argument("--sources", nargs="+", choices=["iowa", "vsco2_ce", "philharmonia", "tinysol"], default=["iowa", "vsco2_ce", "philharmonia", "tinysol"])
    ap.add_argument("--raw-dir", type=Path, default=DEFAULT_RAW_DIR)
    ap.add_argument("--iowa-subset", choices=["2012", "classic", "all"], default="2012")
    args = ap.parse_args()

    for src in args.sources:
        if src == "iowa":
            download_iowa(args.raw_dir, subset=args.iowa_subset)
        elif src == "vsco2_ce":
            download_vsco2(args.raw_dir)
        elif src == "philharmonia":
            download_philharmonia(args.raw_dir)
        elif src == "tinysol":
            download_tinysol(args.raw_dir)
    print("All requested downloads complete.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
