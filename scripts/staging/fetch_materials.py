#!/usr/bin/env python3
"""Download the vetted CC0 textures and HDRIs in materials.json into assets/staging/materials/.

Every file is checked against the size (and MD5, where the source publishes one) recorded when
it was vetted. Nothing is written to game/public/.

    python3 scripts/staging/fetch_materials.py            # picks only
    python3 scripts/staging/fetch_materials.py --all      # picks and backups
    python3 scripts/staging/fetch_materials.py --only roof_slates_03
"""
import argparse
import hashlib
import json
import sys
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / "assets" / "staging" / "materials"
USER_AGENT = "1944recon-asset-staging/1.0 (github.com/jobrandes/tank-recon-museum)"


def verify(data: bytes, spec: dict) -> str:
    if len(data) != spec["bytes"]:
        return f"size {len(data)}, expected {spec['bytes']}"
    if "md5" in spec and hashlib.md5(data).hexdigest() != spec["md5"]:
        return "MD5 mismatch"
    return ""


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--all", action="store_true", help="include backups")
    ap.add_argument("--only", nargs="+", metavar="ID", help="only these asset ids")
    args = ap.parse_args()

    spec = json.loads((HERE / "materials.json").read_text())
    failed = 0
    for group, items in (("textures", spec["materials"]), ("hdris", spec["hdris"])):
        for item in items:
            if args.only and item["id"] not in args.only:
                continue
            if not args.only and not args.all and item["rank"] != "pick":
                continue
            folder = OUT / group / (item["slot"] if group == "textures" else "")
            folder.mkdir(parents=True, exist_ok=True)
            for f in item["files"]:
                dest = folder / f["out"]
                if dest.exists() and not verify(dest.read_bytes(), f):
                    print(f"have  {dest.relative_to(OUT)}")
                    continue
                try:
                    req = urllib.request.Request(f["url"], headers={"User-Agent": USER_AGENT})
                    with urllib.request.urlopen(req, timeout=60) as r:
                        data = r.read()
                    problem = verify(data, f)
                except OSError as err:
                    problem = str(err)
                if problem:
                    failed += 1
                    print(f"FAIL  {dest.relative_to(OUT)}: {problem} ({f['url']})", file=sys.stderr)
                    continue
                dest.write_bytes(data)
                print(f"ok    {dest.relative_to(OUT)}  {len(data) / 1e6:.2f} MB")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
