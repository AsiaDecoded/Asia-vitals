"""Imports by use, third pass: page images of table 6.14 in the scanned December 2007 issue of "Indikator Ekonomi"
(printed pages about 101-106), for November and December 2006.

  BPS_KEY=... python -I pipeline/tools/imp_use_probe3.py OUTDIR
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
for p in bps.rows("list/model/publication/domain/0000/lang/ind/keyword/indikator%20ekonomi"):
    if re.match(r"(?i)^indikator ekonomi\s+desember\s+2007\s*$", (p.get("title") or "").strip()) and p.get("pdf"):
        b = bps.download(p["pdf"])
        with tempfile.NamedTemporaryFile(suffix=".pdf") as f:
            f.write(b)
            f.flush()
            subprocess.run(["pdftoppm", "-r", "100", "-gray", "-f", "119", "-l", "125", "-png", f.name, str(out / "ie_2007_12_p")], check=True)
        print("ok", len(b), flush=True)
        break
