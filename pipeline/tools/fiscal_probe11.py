"""Probe (11 Dec 2026): OCR of the quarter-end APBN KiTa books, 2018-2024, for the quarterly revenue and spending items
chart (non-oil-and-gas income tax, oil-and-gas income tax, VAT, excise, import and export duty, ministry payroll,
energy and non-energy subsidies). From mid-2020 to 2023 the books print these tables as images.

For each quarter-end month (Mar, Jun, Sep, Dec) the book of the following month is used: the media.kemenkeu.go.id copy,
or the djpk.kemenkeu.go.id copy when the first is a short image version. Pages whose text or OCR mentions the items are
OCR'd (tesseract, 300 dpi) and kept as ocr_<yyyy-mm>.txt.gz (reference month), with "=== page N" markers, plus the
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

# B. djpk.kemenkeu.go.id copies (listing pages, then post pages)
djpk = {}
pages = [f"https://djpk.kemenkeu.go.id/?cat=451&paged={i}" for i in range(1, 9)] + ["https://djpk.kemenkeu.go.id/?page_id=10084"]
posts = set()
for p in pages:
    try:
        h = get(p, timeout=60, tries=2).decode("utf-8", "replace")
    except Exception as e:  # noqa: BLE001
        log("djpk page FAIL", p, str(e)[:120])
        continue
    for href in re.findall(r'href="([^"]+)"', h):
        href = html.unescape(href)
        if href.lower().endswith(".pdf") and re.search(r"(?i)apbn.?kita", href):
            ym = month_of(href.replace("-", " "))
            if ym and ym in want:
                djpk.setdefault(ym, href)
        elif re.search(r"djpk\.kemenkeu\.go\.id/\?p=\d+$", href):
            posts.add(href)
log("djpk direct", len(djpk), "posts", len(posts))
for p in sorted(posts)[:200]:
    try:
        h = get(p, timeout=60, tries=1).decode("utf-8", "replace")
    except Exception:  # noqa: BLE001
        continue
    title = re.sub(r"<[^>]+>", " ", (re.search(r"(?s)<title>(.*?)</title>", h) or [None, ""])[1])
    for href in re.findall(r'href="([^"]+\.pdf)"', h, re.I):
        ym = month_of(title + " " + href.replace("-", " "))
        if ym and ym in want and re.search(r"(?i)apbn|kita", href + title):
            djpk.setdefault(ym, html.unescape(href))
log("djpk editions", len(djpk), sorted(f"{a}-{b:02d}" for a, b in djpk))


def pdftext(path, *args):
    return subprocess.run(["pdftotext", *args, str(path), "-"], capture_output=True).stdout.decode("utf-8", "replace")


def ocr_page(pdf, n):
    with tempfile.TemporaryDirectory() as d:
        subprocess.run(["pdftoppm", "-r", "300", "-gray", "-f", str(n), "-l", str(n), "-png", str(pdf), f"{d}/p"], capture_output=True)
        png = sorted(Path(d).glob("p*.png"))
        if not png:
            return ""
        return subprocess.run(["tesseract", str(png[0]), "-", "--psm", "6", "-l", "eng"], capture_output=True).stdout.decode("utf-8", "replace")


def do(ym):
    ref = want[ym]
    tries = [("media", media.get(ym)), ("djpk", djpk.get(ym))]
    for src, url in tries:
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
            continue
        lay = pdftext(pdf, "-layout")
        sel = []
        for n in range(1, npg + 1):
            t = pdftext(pdf, "-f", str(n), "-l", str(n))
            if KEY.search(t) or len(t.strip()) < 200:      # pages that mention the items, and image-only pages
                sel.append(n)
        sel = sel[:70]
        parts = []
        for n in sel:
            o = ocr_page(pdf, n)
            if KEY.search(o):
                parts.append(f"=== page {n}\n{o}")
        with gzip.open(OUT / f"layout_{ref}.txt.gz", "wt") as fh:
            fh.write(lay)
        with gzip.open(OUT / f"ocr_{ref}.txt.gz", "wt") as fh:
            fh.write("\n".join(parts))
        pdf.unlink()
        log(ref, src, "pages", npg, "ocr'd", len(sel), "kept", len(parts), url)
        return {"ref": ref, "src": src, "url": url, "pages": npg, "ocr": len(sel), "kept": len(parts)}
    log(ref, "NO BOOK")
    return {"ref": ref, "src": None}


with cf.ThreadPoolExecutor(4) as ex:
    res = list(ex.map(do, sorted(want)))
(OUT / "index.json").write_text(json.dumps(res, indent=1))
