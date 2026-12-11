"""Probe (11 Dec 2026): page images of the revenue and spending tables in the quarter-end APBN KiTa books (2018-2024)
and the quarterly bulletins (2025-2026), for the quarterly items chart. OCR is done afterwards, outside Actions
(tesseract on GitHub's runners took about a minute a page).

Per book: the layout text (layout_<ref>.txt.gz) and JPEG images (img_<ref>_p<N>.jpg, 200 dpi, grey) of the pages whose
text carries a table caption: tax by type, customs and excise, central spending, subsidies. At most 8 pages a book.

Usage: python -I pipeline/tools/fiscal_probe13.py OUTDIR
"""
import gzip
import json
import re
import subprocess
import sys
import tempfile
import time
import urllib.parse
import urllib.request
from pathlib import Path

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "discovery/bps78")
OUT.mkdir(parents=True, exist_ok=True)
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
      "Accept": "application/json,text/html,*/*", "Origin": "https://www.kemenkeu.go.id", "Referer": "https://www.kemenkeu.go.id/"}
LOG = open(OUT / "log.txt", "w")
MONTHS = ["januari", "februari", "maret", "april", "mei", "juni", "juli", "agustus", "september", "oktober", "november", "desember"]
CAP = re.compile(r"(?i)Realisasi Penerimaan Pajak|Penerimaan Pajak (?:per|menurut) Jenis|Realisasi Penerimaan Kepabeanan|"
                 r"Penerimaan Kepabeanan dan Cukai|Kepabeanan dan Cukai \(dalam|Realisasi Belanja Pemerintah Pusat|"
                 r"Belanja Pemerintah Pusat \(|Realisasi Subsidi|Subsidi Energi|Belanja Pegawai")
DJPK = {(2020, 10): "https://djpk.kemenkeu.go.id/wp-content/uploads/2020/10/APBN-KiTa-Oktober-2020.pdf",
        (2021, 4): "https://djpk.kemenkeu.go.id/wp-content/uploads/2021/04/APBN-KiTa-April-2021.pdf"}


def log(*a):
    s = " ".join(str(x) for x in a)
    print(s, flush=True)
    LOG.write(s + "\n")
    LOG.flush()


def get(url, data=None, timeout=240, tries=3):
    err = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, data=data, headers=UA, method="POST" if data is not None else "GET")
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            err = e
            time.sleep(5 * (i + 1))
    raise RuntimeError(f"{type(err).__name__}: {err}")


def month_of(title):
    m = [i for i, n in enumerate(MONTHS) if re.search(n, title, re.I)]
    y = re.findall(r"20\d\d", title)
    return (int(y[0]), m[0] + 1) if m and y else None


want = {}
for y in range(2018, 2025):
    for q in (3, 6, 9, 12):
        want[(y, q + 1) if q < 12 else (y + 1, 1)] = f"{y}-{q:02d}"

jobs = {}
API = "https://media.kemenkeu.go.id/SinglePage/Filter"
for year in range(2018, 2027):
    url = API + "?" + urllib.parse.urlencode({"path": "/Pages/Home/Informasi-Terbaru/APBN-Kita", "lang": "id-id",
                                              "hassubcategory": "true", "param1": str(year)})
    try:
        cs = (json.loads(get(url, data=b"")).get("Data") or {}).get("Content") or []
    except Exception as e:  # noqa: BLE001
        log(year, "list FAIL", str(e)[:150])
        continue
    for c in cs:
        t, f, cat = c.get("Title") or "", (c.get("File") or "").replace("http://", "https://"), str(c.get("CategoryApbn") or "")
        if not f.lower().split("?")[0].endswith(".pdf"):
            continue
        tw = re.search(r"(?i)(?:triwulan|TW)\s*(IV|III|II|I)\b.*?(20\d\d)|(20\d\d).*?(?:triwulan|TW)\s*(IV|III|II|I)\b", t)
        if tw and (cat == "Buku" or "TW" in t.upper()):
            roman, yr = (tw.group(1), tw.group(2)) if tw.group(1) else (tw.group(4), tw.group(3))
            q = {"I": 3, "II": 6, "III": 9, "IV": 12}[roman.upper()]
            jobs.setdefault(f"{yr}-{q:02d}b", [f])
            continue
        if re.search(r"(?i)newsletter|paparan|konpers", t + cat + f):
            continue
        ym = month_of(t)
        if ym in want:
            jobs.setdefault(want[ym], []).append(f)
for ym, u in DJPK.items():
    jobs.setdefault(want[ym], []).append(u)
log("jobs", len(jobs), sorted(jobs))

index = []
for ref in sorted(jobs):
    for url in jobs[ref]:
        t0 = time.time()
        try:
            b = get(url)
        except Exception as e:  # noqa: BLE001
            log(ref, "FAIL", str(e)[:150])
            continue
        if b[:4] != b"%PDF":
            continue
        with tempfile.NamedTemporaryFile(suffix=".pdf", delete=False) as f:
            f.write(b)
            pdf = Path(f.name)
        npg = int((re.search(r"Pages:\s+(\d+)", subprocess.run(["pdfinfo", str(pdf)], capture_output=True).stdout.decode()) or [0, 0])[1])
        if npg < 30:
            log(ref, "short version", npg, url)
            pdf.unlink()
            continue
        lay = subprocess.run(["pdftotext", "-layout", str(pdf), "-"], capture_output=True).stdout.decode("utf-8", "replace")
        with gzip.open(OUT / f"layout_{ref}.txt.gz", "wt") as fh:
            fh.write(lay)
        sel = [n for n, t in enumerate(lay.split("\f"), 1) if CAP.search(t)][:8]
        for n in sel:
            subprocess.run(["pdftoppm", "-r", "200", "-gray", "-jpeg", "-jpegopt", "quality=80", "-f", str(n), "-l", str(n),
                            "-singlefile", str(pdf), str(OUT / f"img_{ref}_p{n}")], capture_output=True, timeout=120)
        pdf.unlink()
        index.append({"ref": ref, "url": url, "pages": npg, "img": sel, "secs": round(time.time() - t0)})
        log(ref, "pages", npg, "images", sel, "secs", index[-1]["secs"])
        (OUT / "index.json").write_text(json.dumps(index, indent=1))
        break
