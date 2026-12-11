"""Probe (11 Dec 2026): APBN KiTa 2025 books and the quarterly bulletins (Buku ... Triwulan / Publikasi TW), 2025-2026,
for the quarterly revenue and spending items chart. Text kept as layout_<slug>.txt.gz and flow_<slug>.txt.gz; pages that
mention the items are also OCR'd (ocr_<slug>.txt.gz), as in fiscal_probe11.py.

Usage: python -I pipeline/tools/fiscal_probe12.py OUTDIR
"""
import concurrent.futures as cf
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

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "discovery/bps77")
OUT.mkdir(parents=True, exist_ok=True)
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
      "Accept": "application/json,text/html,*/*", "Origin": "https://www.kemenkeu.go.id", "Referer": "https://www.kemenkeu.go.id/"}
LOG = open(OUT / "log.txt", "w")
KEY = re.compile(r"(?i)PPh|PPN|Kepabeanan|Bea Masuk|Bea Keluar|Cukai|Belanja Pegawai|Subsidi")
CAP = re.compile(r"(?i)Realisasi Penerimaan Pajak|Penerimaan Kepabeanan|Kepabeanan dan Cukai|Belanja Pemerintah Pusat|"
                 r"Belanja Pegawai|Subsidi Energi|Subsidi Non ?-?[Ee]nergi|Pajak Penghasilan")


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


def pdftext(path, *args):
    return subprocess.run(["pdftotext", *args, str(path), "-"], capture_output=True).stdout.decode("utf-8", "replace")


def ocr_page(pdf, n):
    with tempfile.TemporaryDirectory() as d:
        subprocess.run(["pdftoppm", "-r", "200", "-gray", "-f", str(n), "-l", str(n), "-png", str(pdf), f"{d}/p"], capture_output=True)
        png = sorted(Path(d).glob("p*.png"))
        return subprocess.run(["tesseract", str(png[0]), "-", "--psm", "6", "-l", "eng"], capture_output=True).stdout.decode("utf-8", "replace") if png else ""


items = []
API = "https://media.kemenkeu.go.id/SinglePage/Filter"
for year in (2025, 2026):
    url = API + "?" + urllib.parse.urlencode({"path": "/Pages/Home/Informasi-Terbaru/APBN-Kita", "lang": "id-id",
                                              "hassubcategory": "true", "param1": str(year)})
    for c in (json.loads(get(url, data=b"")).get("Data") or {}).get("Content") or []:
        t, f, cat = c.get("Title") or "", c.get("File") or "", str(c.get("CategoryApbn") or "")
        keep = (year == 2025 and cat not in ("Newsletter", "Paparan")) or cat == "Buku" or re.search(r"(?i)triwulan|\bTW\b", t)
        if keep and f.lower().split("?")[0].endswith(".pdf"):
            items.append({"year": year, "title": t, "cat": cat, "file": f.replace("http://", "https://"),
                          "slug": re.sub(r"\W+", "_", t).strip("_")})
log("items", len(items), [i["title"] for i in items])


def do(it):
    try:
        b = get(it["file"])
    except Exception as e:  # noqa: BLE001
        log(it["slug"], "FAIL", str(e)[:150])
        return it
    if b[:4] != b"%PDF":
        log(it["slug"], "not a pdf")
        return it
    with tempfile.NamedTemporaryFile(suffix=".pdf", delete=False) as f:
        f.write(b)
        pdf = Path(f.name)
    npg = int((re.search(r"Pages:\s+(\d+)", subprocess.run(["pdfinfo", str(pdf)], capture_output=True).stdout.decode()) or [0, 0])[1])
    s = it["slug"]
    lay = pdftext(pdf, "-layout")
    with gzip.open(OUT / f"layout_{s}.txt.gz", "wt") as fh:
        fh.write(lay)
    with gzip.open(OUT / f"flow_{s}.txt.gz", "wt") as fh:
        fh.write(pdftext(pdf))
    sel = sorted({m for n, t in enumerate(lay.split("\f"), 1) if CAP.search(t) for m in (n, n + 1) if m <= npg})[:24]
    with cf.ThreadPoolExecutor(4) as ex:
        ocr = list(ex.map(lambda n: (n, ocr_page(pdf, n)), sel))
    parts = [f"=== page {n}\n{o}" for n, o in ocr if KEY.search(o)]
    with gzip.open(OUT / f"ocr_{s}.txt.gz", "wt") as fh:
        fh.write("\n".join(parts))
    pdf.unlink()
    it.update(pages=npg, ocr=len(sel), kept=len(parts))
    log(s, "pages", npg, "ocr'd", len(sel), "kept", len(parts))
    return it


res = []
for it in items:
    res.append(do(it))
    (OUT / "index.json").write_text(json.dumps(res, indent=1, ensure_ascii=False))
