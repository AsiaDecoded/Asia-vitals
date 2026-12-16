"""Malaysia trade detail without METS: which DOSM trade release files can the runner read?

  python -I pipeline/tools/dosm_trade_files_probe.py OUTDIR

METS Online closes every TLS handshake from GitHub runners (pipeline/tools/mets_tls_probe.py, 16 Dec 2026). This tries
the monthly trade release files on storage.dosm.gov.my (PDF and any Excel tables) under likely names, the release
pages on www.dosm.gov.my and v2.dosm.gov.my (for the links they carry), and METS once more. Saves what it gets and a
report of status codes; extracts the PDF's text when pdftotext is present.
"""
import json
import re
import subprocess
import sys
import urllib.request
from pathlib import Path

UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"}
S = "https://storage.dosm.gov.my/trade"
MONTHS = ["2026-10", "2026-09", "2025-12"]
STEMS = ["headline_en", "headline_bm", "tables_en", "table_en", "en", "summary_en", "timeseries", "time_series", "data", "tables"]
EXTS = ["pdf", "xlsx", "xls", "csv", "zip"]
PAGES = {
    "www_oct2026.html": "https://www.dosm.gov.my/portal-main/release-content/monthly-external-trade-statistics-oct2026",
    "v2_oct2026.html": "https://v2.dosm.gov.my/portal-main/release-content/monthly-external-trade-statistics-oct2026",
    "www_sep2026.html": "https://www.dosm.gov.my/portal-main/release-content/monthly-external-trade-statistics-sep2026",
    "mets_home.html": "https://metsonline.dosm.gov.my/",
}


def get(u, n=30_000_000):
    try:
        with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60) as r:
            return r.status, r.read(n), r.headers.get("Content-Type", "")
    except urllib.error.HTTPError as e:
        return e.code, b"", ""
    except Exception as e:  # noqa: BLE001
        return repr(e)[:200], b"", ""


def main(out):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    rep = {"files": {}, "pages": {}, "links": []}
    for m in MONTHS:
        for st in STEMS:
            for ext in EXTS:
                u = f"{S}/trade_{m}_{st}.{ext}"
                code, b, ct = get(u)
                if code == 200 and b:
                    rep["files"][u] = {"bytes": len(b), "type": ct}
                    (out / u.rsplit("/", 1)[1]).write_bytes(b)
    for name, u in PAGES.items():
        code, b, ct = get(u)
        rep["pages"][name] = {"status": code, "bytes": len(b)}
        if b:
            (out / name).write_bytes(b)
            for l in re.findall(rb'(?:href|src)="([^"]+\.(?:pdf|xlsx?|csv|zip))"', b, re.I):
                rep["links"].append(l.decode("utf-8", "replace"))
    rep["links"] = sorted(set(rep["links"]))
    for u in rep["links"]:
        if u.startswith("http") and "dosm" in u:
            code, b, ct = get(u)
            rep["files"].setdefault(u, {"status": code, "bytes": len(b), "type": ct})
            if code == 200 and b:
                (out / ("link_" + u.rsplit("/", 1)[1])).write_bytes(b)
    for p in out.glob("*.pdf"):
        try:
            subprocess.run(["pdftotext", "-layout", str(p), str(p.with_suffix(".txt"))], capture_output=True)
        except FileNotFoundError:
            break
    (out / "report.json").write_text(json.dumps(rep, indent=1))
    print(json.dumps(rep, indent=1)[:6000])


if __name__ == "__main__":
    main(sys.argv[1])
