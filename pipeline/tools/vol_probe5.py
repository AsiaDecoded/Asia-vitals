"""The final 1990 export volume total: page images from the scanned 1991 and 1992 BPS yearbooks (no text layer),
around the foreign trade tables, to read "Volume of exports by country of destination" by eye.

  BPS_KEY=... python -I pipeline/tools/vol_probe5.py OUTDIR
"""
import re
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from core import bps  # noqa: E402

out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
want = {"statistik indonesia 1991": (345, 385), "statistik indonesia 1992": (365, 405)}
for p in bps.rows("list/model/publication/domain/0000/lang/ind/keyword/statistik%20indonesia"):
    t = (p.get("title") or "").strip().lower()
    if t not in want:
        continue
    a, b = want.pop(t)
    try:
        pdf = bps.download(p["pdf"])
        with tempfile.NamedTemporaryFile(suffix=".pdf") as f:
            f.write(pdf)
            f.flush()
            name = re.sub(r"\W+", "_", t)
            subprocess.run(["pdftoppm", "-r", "45", "-gray", "-f", str(a), "-l", str(b), "-png", f.name, str(out / name)], check=True)
        print(t, len(pdf), "bytes; pages", a, b, flush=True)
    except Exception as e:  # noqa: BLE001
        print(t, "failed", repr(e)[:200], flush=True)
