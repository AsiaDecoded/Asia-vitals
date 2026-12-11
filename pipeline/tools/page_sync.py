"""Copy the shared page files (dashboards/_shared/) into each country page that uses them.

  python3 -I pipeline/tools/page_sync.py            # copy into every page listed in dashboards/_shared/pages.json
  python3 -I pipeline/tools/page_sync.py my sg      # only these pages
  python3 -I pipeline/tools/page_sync.py --check    # report pages whose copies differ from the shared files (exit 1)

A page's copy is the shared file byte for byte, so a change is made once, in dashboards/_shared/, then synced.
After syncing, publish the changed files to each dashboard artifact (see dashboards/_shared/README.md).
"""
import hashlib, json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / "dashboards"
SHARED = ROOT / "_shared"
FILES = ["jg.js", "frame.js", "sparktable.js", "export.js", "style.css"]


def main(argv):
    check = "--check" in argv
    pages = [a for a in argv if not a.startswith("--")] or json.loads((SHARED / "pages.json").read_text())["pages"]
    bad = 0
    for cc in pages:
        d = ROOT / cc
        if not d.is_dir():
            print(f"{cc}: no folder dashboards/{cc}"); bad += 1; continue
        for f in FILES:
            src, dst = SHARED / f, d / f
            same = dst.exists() and dst.read_bytes() == src.read_bytes()
            if check:
                if not same:
                    print(f"{cc}/{f}: differs from the shared file"); bad += 1
            elif not same:
                dst.write_bytes(src.read_bytes()); print(f"{cc}/{f}: updated")
    if check and not bad:
        print("all pages match the shared files")
    return 1 if (check and bad) else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
