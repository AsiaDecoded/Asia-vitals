"""Export volume totals before 2000 in BPS's own publications: lists the statistical yearbooks (Statistik Indonesia)
and annual export statistics BPS has online, downloads the older ones and saves the pages that mention net weight.

  BPS_KEY=... python -I pipeline/tools/vol_probe4.py OUTDIR
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from core import bps  # noqa: E402

out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
pubs = {}
for kw in ("statistik indonesia", "statistical yearbook", "statistik perdagangan luar negeri indonesia ekspor"):
    try:
        for p in bps.rows(f"list/model/publication/domain/0000/lang/ind/keyword/{kw.replace(' ', '%20')}"):
            pubs[p.get("pub_id")] = p
    except Exception as e:  # noqa: BLE001
        print(kw, "failed", repr(e)[:200], flush=True)
rows = [{"title": p.get("title"), "rl_date": p.get("rl_date"), "size": p.get("size"), "pdf": p.get("pdf")} for p in pubs.values()]
(out / "publications.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1))
print(len(rows), "publications listed", flush=True)
want = re.compile(r"(?i)^(statistik indonesia|statistical yearbook of indonesia)\s*(199[5-9]|200[0-4])\s*$")
n = 0
for p in sorted(pubs.values(), key=lambda p: p.get("title") or ""):
    t = (p.get("title") or "").strip()
    if not want.match(t) or n >= 12:
        continue
    n += 1
    name = re.sub(r"\W+", "_", t.lower())
    try:
        b = bps.download(p["pdf"])
        txt = bps.pdf_text(b)
        pages = txt.split("\f")
        hits = [i for i, pg in enumerate(pages) if re.search(r"(?i)berat bersih|net weight|volume", pg) and re.search(r"(?i)ekspor|export", pg)
                and re.search(r"(?i)negara tujuan|country of destination|sitc", pg)]
        keep = "\n".join(f"\f=== page {i + 1}\n{pages[i]}" for i in hits[:60])
        (out / f"{name}.txt").write_text(keep)
        print(t, len(b), "bytes;", len(pages), "pages;", len(txt.strip()), "chars; export net-weight pages", [i + 1 for i in hits[:40]], flush=True)
    except Exception as e:  # noqa: BLE001
        print(t, "failed", repr(e)[:200], flush=True)
