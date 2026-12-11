"""Probe (11 Dec 2026): OCR of the quarter-end APBN KiTa books, 2018-2024, for the quarterly revenue and spending items
chart (non-oil-and-gas income tax, oil-and-gas income tax, VAT, excise, import and export duty, ministry payroll,
energy and non-energy subsidies). From mid-2020 to 2023 the books print these tables as images.

For each quarter-end month (Mar, Jun, Sep, Dec) the book of the following month is used: the media.kemenkeu.go.id copy,
or the djpk.kemenkeu.go.id copy when the first is a short image version. Pages whose text or OCR mentions the items are
OCR'd (tesseract, 200 dpi) and kept as ocr_<yyyy-mm>.txt.gz (reference month), with "=== page N" markers, plus the
layout text of the whole book (layout_<yyyy-mm>.txt.gz).

Usage: python -I pipeline/tools/fiscal_probe11.py OUTDIR
"""
import concurrent.futures as cf
import gzip
import html
import json
import re
import subprocess
import sys
import tempfile
import time
import urllib.parse
import urllib.request
from pathlib import Path

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "discovery/bps76")
OUT.mkdir(parents=True, exist_ok=True)
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
      "Accept": "application/json,text/html,*/*", "Origin": "https://www.kemenkeu.go.id", "Referer": "https://www.kemenkeu.go.id/"}
LOG = open(OUT / "log.txt", "w")
MONTHS = ["januari", "februari", "maret", "april", "mei", "juni", "juli", "agustus", "september", "oktober", "november", "desember"]
KEY = re.compile(r"(?i)PPh|PPN|Kepabeanan|Bea Masuk|Bea Keluar|Cukai|Belanja Pegawai|Subsidi")
# captions of the tables wanted: tax by type, customs and excise, central spending, subsidies
CAP = re.compile(r"(?i)Realisasi Penerimaan Pajak|Penerimaan Kepabeanan|Kepabeanan dan Cukai|Belanja Pemerintah Pusat|"
                 r"Belanja Pegawai|Subsidi Energi|Subsidi Non ?-?[Ee]nergi|Pajak Penghasilan")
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


# editions wanted: the month after each quarter end, Apr 2018 .. Jan 2025
want = {}
for y in range(2018, 2025):
    for q in (3, 6, 9, 12):
        ey, em = (y, q + 1) if q < 12 else (y + 1, 1)
        want[(ey, em)] = f"{y}-{q:02d}"

# A. media.kemenkeu.go.id books
media = {}
API = "https://media.kemenkeu.go.id/SinglePage/Filter"
for year in range(2018, 2026):
    url = API + "?" + urllib.parse.urlencode({"path": "/Pages/Home/Informasi-Terbaru/APBN-Kita", "lang": "id-id",
                                              "hassubcategory": "true", "param1": str(year)})
    try:
        for c in (json.loads(get(url, data=b"")).get("Data") or {}).get("Content") or []:
            t, f = c.get("Title") or "", c.get("File") or ""
            if re.search(r"(?i)newsletter|triwulan|paparan|konpers", t + f) or not f.lower().split("?")[0].endswith(".pdf"):
                continue
            ym = month_of(t) or (year, None)
            if ym[1] and ym in want and ym not in media:
                media[ym] = f.replace("http://", "https://")
    except Exception as e:  # noqa: BLE001
        log(year, "media list FAIL", str(e)[:200])
log("media editions", len(media))

djpk = dict(DJPK)


def pdftext(path, *args):
    return subprocess.run(["pdftotext", *args, str(path), "-"], capture_output=True).stdout.decode("utf-8", "replace")


def ocr_page(pdf, n):
    with tempfile.TemporaryDirectory() as d:
        subprocess.run(["pdftoppm", "-r", "200", "-gray", "-f", str(n), "-l", str(n), "-png", str(pdf), f"{d}/p"], capture_output=True)
        png = sorted(Path(d).glob("p*.png"))
        if not png:
            return ""
        return subprocess.run(["tesseract", str(png[0]), "-", "--psm", "6", "-l", "eng"], capture_output=True).stdout.decode("utf-8", "replace")


def do(ym):
    ref = want[ym]
    for src, url in (("media", media.get(ym)), ("djpk", djpk.get(ym))):
        if not url:
            continue
        try:
            b = get(url)
        except Exception as e:  # noqa: BLE001
            log(ref, src, "FAIL", str(e)[:150])
            continue
        if b[:4] != b"%PDF":
            continue
        with tempfile.NamedTemporaryFile(suffix=".pdf", delete=False) as f:
            f.write(b)
            pdf = Path(f.name)
        info = subprocess.run(["pdfinfo", str(pdf)], capture_output=True).stdout.decode()
        npg = int((re.search(r"Pages:\s+(\d+)", info) or [0, 0])[1])
        if npg < 30:
            log(ref, src, "short version", npg, "pages")
            pdf.unlink()
            continue
        lay = pdftext(pdf, "-layout")
        with gzip.open(OUT / f"layout_{ref}.txt.gz", "wt") as fh:
            fh.write(lay)
        pages = lay.split("\f")
        sel = []
        for n, t in enumerate(pages, 1):
            if CAP.search(t):
                sel += [n, n + 1]
        sel = sorted({n for n in sel if n <= npg})[:24]
        with cf.ThreadPoolExecutor(4) as ex:
            ocr = list(ex.map(lambda n: (n, ocr_page(pdf, n)), sel))
        with gzip.open(OUT / f"ocr_{ref}.txt.gz", "wt") as fh:
            fh.write("\n".join(f"=== page {n}\n{o}" for n, o in ocr if KEY.search(o)))
        pdf.unlink()
        log(ref, src, "pages", npg, "ocr'd", len(sel), url)
        return {"ref": ref, "src": src, "url": url, "pages": npg, "ocr": sel}
    log(ref, "NO BOOK")
    return {"ref": ref, "src": None}


res = []
for ym in sorted(want):
    res.append(do(ym))
    (OUT / "index.json").write_text(json.dumps(res, indent=1))
