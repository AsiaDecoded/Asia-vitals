"""Corroborating CEIC's pre-2012 trade volumes: BPS's annual volume tables (static 1009, 1007, 1003) and a few
"Indikator Ekonomi" monthly bulletins (PDF and text), saved as published.

  BPS_KEY=... python -I pipeline/tools/vol_probe2.py OUTDIR
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from core import bps  # noqa: E402

out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
for i in (1009, 1007, 1003, 1004):
    try:
        d = bps.call(f"view/model/statictable/domain/0000/id/{i}/lang/ind")
        (out / f"static_{i}.json").write_text(json.dumps(d, ensure_ascii=False))
        print("static", i, "ok", flush=True)
    except Exception as e:  # noqa: BLE001
        print("static", i, "failed", repr(e)[:200], flush=True)
want = re.compile(r"(?i)^indikator ekonomi\s+(desember (1999|2001|2004|2006|2008|2010|2011)|november 2007|juni 1999|maret 2012)\s*$")
pubs = bps.rows("list/model/publication/domain/0000/lang/ind/keyword/indikator%20ekonomi")
print(len(pubs), "publications listed", flush=True)
for p in pubs:
    t = (p.get("title") or "").strip()
    if not want.match(t):
        continue
    name = re.sub(r"\W+", "_", t.lower())
    try:
        b = bps.download(p["pdf"])
        (out / f"{name}.pdf").write_bytes(b)
        txt = bps.pdf_text(b)
        (out / f"{name}.txt").write_text(txt)
        pages = txt.split("\f")
        hits = [i + 1 for i, pg in enumerate(pages) if re.search(r"(?i)berat bersih|net weight", pg)]
        print(t, len(b), "bytes;", len(pages), "pages;", len(txt.strip()), "chars of text; net-weight pages", hits[:30], flush=True)
    except Exception as e:  # noqa: BLE001
        print(t, "failed", repr(e)[:200], flush=True)
