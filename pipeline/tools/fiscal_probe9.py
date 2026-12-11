"""Probe (11 Dec 2026): monthly central government budget outturn by revenue and spending line, cleaner than the
APBN KiTa press-conference decks.

A. Treasury (DJPb) I-Account statements ("Realisasi APBN per <date>"): FTP directory listings
   ftp1.djpb.kemenkeu.go.id/pengumuman/<year>/i-account/ for 2017-2026, the portal's announcement pages, and the
   first few files found each year (text kept).
B. APBN KiTa monthly book (Kinerja dan Fakta): the Ministry's publication list for 2016-2026, every item (title,
   category, file), then up to three books a year, text searched for the outturn table ("Tabel Realisasi APBN",
   Penerimaan Pajak, Kepabeanan dan Cukai, PNBP, Belanja K/L, Belanja Non K/L, Transfer ke Daerah).

Usage: python pipeline/tools/fiscal_probe9.py OUTDIR
"""
import gzip
import json
import re
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "discovery/bps72")
OUT.mkdir(parents=True, exist_ok=True)
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
      "Accept": "application/json,text/html,*/*", "Origin": "https://www.kemenkeu.go.id", "Referer": "https://www.kemenkeu.go.id/"}
LOG = open(OUT / "log.txt", "w")


def log(*a):
    s = " ".join(str(x) for x in a)
    print(s)
    LOG.write(s + "\n")
    LOG.flush()


def get(url, data=None, timeout=90, tries=2):
    err = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, data=data, headers=UA if url.startswith("http") else {}, method="POST" if data is not None else "GET")
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            err = e
            time.sleep(3 * (i + 1))
    raise RuntimeError(f"{type(err).__name__}: {err}")


def pdftext(b):
    with tempfile.NamedTemporaryFile(suffix=".pdf") as f:
        f.write(b)
        f.flush()
        return subprocess.run(["pdftotext", "-layout", f.name, "-"], capture_output=True).stdout.decode("utf-8", "replace")


KEYS = re.compile(r"(?i)(tabel realisasi apbn|realisasi apbn s\.?d|penerimaan pajak|kepabeanan dan cukai|kepabeanan & cukai|"
                  r"penerimaan negara bukan pajak|\bpnbp\b|belanja k/l|belanja non[ -]?k/l|transfer ke daerah|i-account)")


def snippets(text, n=60):
    lines = text.splitlines()
    hits = [i for i, l in enumerate(lines) if KEYS.search(l) and re.search(r"\d", l)]
    out = [f"{i}: {lines[i][:240]}" for i in hits[:n]]
    return "\n".join(out)


# ---------------------------------------------------------------- A. Treasury I-Account
ia = {}
# second run (11 Dec): the FTP host timed out on every year in the first run (60 s x 2 tries x 2 schemes x 10 years used
# the whole 40 minutes); now one try of 15 s for three years, and part B first
def part_a():
  for year in (2019, 2024, 2026):
    for base in (f"ftp://ftp1.djpb.kemenkeu.go.id/pengumuman/{year}/i-account/",):
        try:
            b = get(base, timeout=15, tries=1)
            txt = b.decode("utf-8", "replace")
            names = sorted(set(re.findall(r"I-Account[^\s\"'<>]*?\.pdf", txt, re.I)))
            log(year, base, "listing ok", len(b), "files", len(names), names[:3], names[-3:])
            (OUT / f"ia_list_{year}_{base.split(':')[0]}.txt").write_text(txt[:200000])
            ia.setdefault(year, (base, names))
            break
        except Exception as e:  # noqa: BLE001
            log(year, base, "FAIL", str(e)[:200])
  # a file guessed from the 2019 example's pattern, month ends, when no listing came back
  for year in (2024, 2026):
      if year in ia:
          continue
      for d in (f"{year}0131",):
          url = f"ftp://ftp1.djpb.kemenkeu.go.id/pengumuman/{year}/i-account/I-Account_APBN_{d}.pdf"
          try:
              b = get(url, timeout=15, tries=1)
              log("guess ok", url, len(b), b[:5])
          except Exception as e:  # noqa: BLE001
              log("guess FAIL", url, str(e)[:150])
  for page in ("https://djpb.kemenkeu.go.id/portal/id/data-publikasi/data/153-berita/pengumuman/apbn.html",
               "https://djpb.kemenkeu.go.id/portal/id/data-publikasi/data/153-berita/pengumuman/apbn/2979-realisasi-apbn-per-31-januari-2019.html",
               "https://djpb.kemenkeu.go.id/portal/id/data-publikasi/data.html"):
      try:
          b = get(page, timeout=30, tries=1)
          txt = b.decode("utf-8", "replace")
          links = sorted(set(re.findall(r"href=\"([^\"]*(?:realisasi-apbn|i-account|I-Account)[^\"]*)\"", txt, re.I)))
          log("page ok", page, len(b), "links", len(links))
          for l in links[:80]:
              log("   ", l)
          (OUT / ("djpb_" + re.sub(r"\W+", "_", page[-60:]) + ".html")).write_text(txt[:400000])
      except Exception as e:  # noqa: BLE001
          log("page FAIL", page, str(e)[:200])
  for year, (base, names) in sorted(ia.items()):
      for nm in (names[:1] + names[-1:]) if names else []:
          url = base + nm
          try:
              b = get(url, timeout=120)
              t = pdftext(b) if b[:4] == b"%PDF" else ""
              log("file", url, len(b), "text lines", len(t.splitlines()))
              with gzip.open(OUT / f"ia_{nm}.txt.gz", "wt") as f:
                  f.write(t)
              log(snippets(t, 40))
          except Exception as e:  # noqa: BLE001
              log("file FAIL", url, str(e)[:200])

# ---------------------------------------------------------------- B. APBN KiTa monthly book
log("== B. APBN KiTa list")
API = "https://media.kemenkeu.go.id/SinglePage/Filter"
items = {}
for year in range(2016, 2027):
    url = API + "?" + urllib.parse.urlencode({"path": "/Pages/Home/Informasi-Terbaru/APBN-Kita", "lang": "id-id", "hassubcategory": "true", "param1": str(year)})
    try:
        d = json.loads(get(url, data=b""))
        cs = (d.get("Data") or {}).get("Content") or []
        rows = [{"title": c.get("Title"), "cat": c.get("CategoryApbn"), "file": c.get("File"), "date": c.get("DocumentPublishFrom")} for c in cs]
        items[year] = rows
        log(year, "items", len(rows), "categories", sorted({str(r["cat"]) for r in rows}))
    except Exception as e:  # noqa: BLE001
        log(year, "list FAIL", str(e)[:200])
(OUT / "apbnkita_list.json").write_text(json.dumps(items, indent=1, ensure_ascii=False))

log("== B. books")
found = {}
for year, rows in sorted(items.items()):
    books = [r for r in rows if r["file"] and ".pdf" in r["file"].lower() and r["cat"] != "Paparan"
             and not re.search(r"(?i)konpers|paparan|infografi|tematik|lentera", (r["file"] or "") + " " + (r["title"] or ""))]
    books.sort(key=lambda r: r["date"] or "")
    pick = [books[i] for i in sorted({0, len(books) // 2, len(books) - 1}) if books] if books else []
    log(year, "book-like items", len(books), [b["title"] for b in books][:14])
    for r in pick:
        url = r["file"].replace("http://", "https://")
        try:
            b = get(url, timeout=300)
            if b[:4] != b"%PDF":
                log("  not pdf", url, b[:60])
                continue
            t = pdftext(b)
            nm = re.sub(r"\W+", "_", (r["title"] or "x"))[:60]
            with gzip.open(OUT / f"book_{year}_{nm}.txt.gz", "wt") as f:
                f.write(t)
            tab = [i for i, l in enumerate(t.splitlines()) if re.search(r"(?i)tabel\s+realisasi\s+apbn", l)]
            log("  book", r["title"], len(b), "lines", len(t.splitlines()), "outturn-table headings at", tab[:6])
            log(snippets(t, 50))
            found[f"{year} {r['title']}"] = tab
        except Exception as e:  # noqa: BLE001
            log("  book FAIL", url, str(e)[:200])
log("== A. DJPb I-Account (after B)")
part_a()
(OUT / "summary.json").write_text(json.dumps({"ia_years": {y: len(v[1]) for y, v in ia.items()}, "books": found}, indent=1, ensure_ascii=False))
log("done")
