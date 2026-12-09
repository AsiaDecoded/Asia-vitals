"""Bank Indonesia SSKI (financial system statistics): which tables carry the 10-year SBN yield and SBN ownership.

Downloads SSKI tables 1, 2, 13, 14, 15 (xls) and writes, per sheet, its size, the first rows in full (period
headers) and every row's labels with its first and last numbers.

  python -I pipeline/tools/sski_probe.py OUTDIR
"""
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

import xlrd

UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"}
BASE = "https://www.bi.go.id/id/statistik/ekonomi-keuangan/sski/Documents/"
FILES = ["Tabel_15.xls", "Tabel_14.xls", "Tabel_13.xls", "Tabel_1.xls", "Tabel_2.xls", "Tabel_15.xlsx"]
PAGES = {"sski_id.html": "https://www.bi.go.id/id/statistik/ekonomi-keuangan/sski/default.aspx",
         "sski_en.html": "https://www.bi.go.id/en/statistik/ekonomi-keuangan/sski/default.aspx"}


def fetch(url):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
            return r.status, r.read(), dict(r.headers)
    except urllib.error.HTTPError as e:
        return e.code, e.read()[:3000], {}
    except Exception as e:  # noqa: BLE001
        return None, repr(e).encode(), {}


def cell(v):
    if isinstance(v, float):
        return f"{v:.6g}"
    return str(v).strip()[:40]


def describe(body):
    wb = xlrd.open_workbook(file_contents=body)
    out = []
    for sh in wb.sheets():
        out.append(f"## sheet {sh.name} ({sh.nrows}x{sh.ncols})")
        for r in range(min(12, sh.nrows)):
            vals = [cell(v) for v in sh.row_values(r)]
            out.append(f"H{r:2d} | " + " | ".join(vals[:10]) + " ... " + " | ".join(vals[-8:]))
        for r in range(12, sh.nrows):
            vals = sh.row_values(r)
            labels = [str(v).strip() for v in vals[:6] if isinstance(v, str) and str(v).strip()]
            nums = [(c, v) for c, v in enumerate(vals) if isinstance(v, float)]
            if labels or nums:
                out.append(f"{r:3d} | {' | '.join(labels)[:110]} | n={len(nums)} first={[(c, round(v, 3)) for c, v in nums[:2]]} last={[(c, round(v, 3)) for c, v in nums[-3:]]}")
    return "\n".join(out)


def main(out):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    log = {}
    for f in FILES:
        st, body, hd = fetch(BASE + f)
        ok = bool(body) and body[:4] in (b"\xd0\xcf\x11\xe0", b"PK\x03\x04")
        log[f] = {"status": st, "bytes": len(body or b""), "excel": ok, "last_modified": hd.get("Last-Modified")}
        if ok and body[:4] == b"\xd0\xcf\x11\xe0":
            try:
                (out / (f + ".txt")).write_text(describe(body))
            except Exception as e:  # noqa: BLE001
                log[f]["error"] = repr(e)
        print(f, log[f], flush=True)
    for name, url in PAGES.items():
        st, body, hd = fetch(url)
        log[name] = {"status": st, "bytes": len(body or b"")}
        (out / name).write_bytes((body or b"")[:400000])
    (out / "log.json").write_text(json.dumps(log, indent=1))


if __name__ == "__main__":
    main(sys.argv[1])
