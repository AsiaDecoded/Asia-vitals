"""Probe (11 Dec 2026): every monthly APBN KiTa book (Kinerja dan Fakta), 2018-2025, text kept, for the monthly
revenue and spending items chart (income tax, commodity taxes, indirect taxes, salaries, energy and non-energy
subsidies). Text kept twice: <name>.txt.gz (layout, for tables) and <name>.flow.txt.gz (reading order,
for prose). Newsletters, quarterly bulletins and press-conference decks are skipped.

Usage: python -I pipeline/tools/fiscal_probe10.py OUTDIR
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

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "discovery/bps75")
OUT.mkdir(parents=True, exist_ok=True)
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
      "Accept": "application/json,text/html,*/*", "Origin": "https://www.kemenkeu.go.id", "Referer": "https://www.kemenkeu.go.id/"}
LOG = open(OUT / "log.txt", "w")
MONTHS = ["januari", "februari", "maret", "april", "mei", "juni", "juli", "agustus", "september", "oktober", "november", "desember"]


def log(*a):
    s = " ".join(str(x) for x in a)
    print(s, flush=True)
    LOG.write(s + "\n")
    LOG.flush()


def get(url, data=None, timeout=180, tries=3):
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


def pdftext(b, mode="-layout"):
    # -layout keeps table columns aligned; reading order (no flag) keeps two-column prose in sequence
    with tempfile.NamedTemporaryFile(suffix=".pdf") as f:
        f.write(b)
        f.flush()
        args = ["pdftotext"] + ([mode] if mode else []) + [f.name, "-"]
        return subprocess.run(args, capture_output=True).stdout.decode("utf-8", "replace")


API = "https://media.kemenkeu.go.id/SinglePage/Filter"
index = []
for year in range(2018, 2026):
    url = API + "?" + urllib.parse.urlencode({"path": "/Pages/Home/Informasi-Terbaru/APBN-Kita", "lang": "id-id",
                                              "hassubcategory": "true", "param1": str(year)})
    try:
        cs = (json.loads(get(url, data=b"")).get("Data") or {}).get("Content") or []
    except Exception as e:  # noqa: BLE001
        log(year, "list FAIL", str(e)[:200])
        continue
    for c in cs:
        t, f, cat = c.get("Title") or "", c.get("File") or "", str(c.get("CategoryApbn") or "")
        if re.search(r"(?i)newsletter|triwulan|\bTW\b|paparan|konpers|ringkasan|eksekutif", t + " " + cat + " " + f):
            log(year, "skip", t, cat)
            continue
        m = [i for i, n in enumerate(MONTHS) if re.search(n, t, re.I)]
        if not m or not f.lower().split("?")[0].endswith(".pdf"):
            log(year, "skip (no month or not pdf)", t, f[-60:])
            continue
        index.append({"year": year, "month": m[0] + 1, "title": t, "cat": cat, "file": f})
log("books listed", len(index))
seen = set()
for it in index:
    key = f"{it['year']}-{it['month']:02d}"
    name = f"book_{key}" + ("" if key not in seen else "_b")
    seen.add(key)
    try:
        b = get(it["file"].replace("http://", "https://"))
        if b[:4] != b"%PDF":
            log(key, "not a pdf", len(b), it["file"])
            continue
        t = pdftext(b)
        with gzip.open(OUT / f"{name}.txt.gz", "wt") as fh:
            fh.write(t)
        with gzip.open(OUT / f"{name}.flow.txt.gz", "wt") as fh:
            fh.write(pdftext(b, None))
        it.update(name=name, bytes=len(b), lines=len(t.splitlines()))
        log(key, name, len(b), "lines", it["lines"], it["title"])
    except Exception as e:  # noqa: BLE001
        log(key, "FAIL", str(e)[:200], it["file"])
(OUT / "index.json").write_text(json.dumps(index, indent=1, ensure_ascii=False))
