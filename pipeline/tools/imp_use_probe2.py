"""Imports by use, second pass: the months the first pass (imp_use_probe.py) could not read or that BPS revised
after the bulletin last printed them.

- "Indikator Ekonomi" issues of January and February 2007 and 2008 (table 6.14 page as text) and, for the scanned
  December 2007 issue, page images around the table (October to December 2006).
- Monthly trade press releases for April 2013, August 2014, January 2018 and January to March 2020: the pages with
  the imports-by-use table, which also print the same month a year earlier as revised.

  BPS_KEY=... python -I pipeline/tools/imp_use_probe2.py OUTDIR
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
MONTHS = ["januari", "februari", "maret", "april", "mei", "juni", "juli", "agustus", "september", "oktober", "november", "desember"]

want = {("januari", 2007), ("februari", 2007), ("januari", 2008), ("februari", 2008), ("desember", 2007), ("november", 2007)}
for p in bps.rows("list/model/publication/domain/0000/lang/ind/keyword/indikator%20ekonomi"):
    m = re.match(r"(?i)^indikator ekonomi\s+(\w+)\s+((?:19|20)\d\d)\s*$", (p.get("title") or "").strip())
    if not m or (m.group(1).lower(), int(m.group(2))) not in want or not p.get("pdf"):
        continue
    want.discard((m.group(1).lower(), int(m.group(2))))
    name = f"ie_{m.group(2)}_{MONTHS.index(m.group(1).lower()) + 1:02d}"
    try:
        b = bps.download(p["pdf"])
        with tempfile.NamedTemporaryFile(suffix=".pdf") as f:
            f.write(b)
            f.flush()
            txt = subprocess.run(["pdftotext", "-layout", f.name, "-"], capture_output=True, check=True).stdout.decode("utf-8", "replace")
            pages = txt.split("\f")
            hits = [i for i, pg in enumerate(pages) if re.search(r"(?i)GOLONGAN\s+BARANG\s+EKONOMI|BROAD\s+ECONOMIC\s+CATEGOR", pg) and not re.search(r"\.{8}", pg)]
            (out / f"{name}.txt").write_text("\f".join(pages[i] for i in hits))
            for i in hits:
                raw = subprocess.run(["pdftotext", "-raw", "-f", str(i + 1), "-l", str(i + 1), f.name, "-"], capture_output=True, check=True).stdout.decode("utf-8", "replace")
                (out / f"{name}_p{i + 1}_raw.txt").write_text(raw)
            print(name, len(b), "bytes;", len(pages), "pages;", len(txt.strip()), "chars; table pages", [i + 1 for i in hits], flush=True)
            if not hits and name in ("ie_2007_12", "ie_2007_11"):
                a, z = (88, 118) if name == "ie_2007_12" else (88, 118)
                subprocess.run(["pdftoppm", "-r", "75", "-gray", "-f", str(a), "-l", str(z), "-png", f.name, str(out / f"{name}_p")], check=True)
                print(name, "page images", a, z, flush=True)
    except Exception as e:  # noqa: BLE001
        print(name, "failed", repr(e)[:200], flush=True)

targets = {"2013-04", "2014-08", "2018-01", "2020-01", "2020-02", "2020-03", "2013-05", "2020-04"}
seen = set()
for r in bps.rows("list/model/pressrelease/domain/0000/lang/ind", stop=lambda r: (r.get("rl_date") or "9999") < "2013-05-01"):
    t = r.get("title") or ""
    if not re.search(r"(?i)ekspor|impor", t) or re.search(r"(?i)indeks harga|pariwisata|wisatawan", t) or not r.get("pdf"):
        continue
    m = re.search(r"(?i)(" + "|".join(MONTHS) + r")\s+(\d{4})", t)
    if not m:
        continue
    ym = f"{m.group(2)}-{MONTHS.index(m.group(1).lower()) + 1:02d}"
    if ym not in targets or ym in seen:
        continue
    seen.add(ym)
    try:
        txt = bps.pdf_text(bps.download(r["pdf"]))
        pages = [pg for pg in txt.split("\f") if re.search(r"(?i)golongan\s+penggunaan\s+barang", pg) and re.search(r"(?i)barang\s+modal", pg)]
        (out / f"brs_{ym}.txt").write_text("\f".join(pages))
        print("release", ym, r.get("rl_date"), "|", t[:90], "|", len(txt), "chars;", len(pages), "pages kept", flush=True)
    except Exception as e:  # noqa: BLE001
        print("release", ym, "failed", repr(e)[:200], flush=True)
print("releases not found:", sorted(targets - seen), flush=True)
