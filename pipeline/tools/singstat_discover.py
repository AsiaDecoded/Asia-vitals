"""Probe SingStat's Table Builder API (and the IMF API) from a GitHub runner.

  python -I pipeline/tools/singstat_discover.py OUTDIR

Round 13 (Dec 2026): employment and wage change by sector. Round 12 (Dec 2026): wage and income levels by industry. Round 11 (Dec 2026): most detailed GDP / value added by industry. Round 10 (Dec 2026): consumption and services trade detail for the expenditure breakdown. Round 9 (Dec 2026): GFCF by public and private sector. Round 8 (Dec 2026): GDP contributions, growth and current-price tables by industry and expenditure, annual and quarterly. Round 7 (Dec 2026): annual GDP, GNI and per capita (S$ and US$) for the GDP level and per capita charts. Round 6 (Dec 2026): merchandise trade tables (NODX, oil, re-exports, SA, 2023 prices) for the External tab. Round 4 (Dec 2026): series for a Singapore "State of the economy" table: unemployment, interest rates (SORA,
SGS yields), balance of payments (current account, goods), official foreign reserves, external debt, plus IMF
WEO general government balance and debt and IMF IRFCL reserves for Singapore. Keyword searches, then the full
data of every matching table, gzipped, with an index of ids, titles, periods and row names.
"""
import gzip
import json
import sys
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from core import singstat  # noqa: E402

KEYWORDS = ["Personal Disposable Income", "Government Transfers", "Nominal Earnings", "Compensation Of Employees", "Operating Expenditure", "Special Transfers"]
WANT = ["disposable", "transfers", "earnings", "compensation", "expenditure by", "operating expenditure"]
IMF = {}


def main(out):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    for k, url in IMF.items():
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "asia-vitals", "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=120) as r:
                (out / f"imf_{k}.json").write_bytes(r.read())
            print("IMF", k, "ok")
        except Exception as e:  # noqa: BLE001
            (out / f"imf_{k}.error.txt").write_text(repr(e))
            print("IMF", k, "ERROR", e)
    found = {}
    for t in ("17917", "17918", "17919", "17921", "17923", "17924", "17925", "17926"):
        for kind in ("metadata", "tabledata"):
            try:
                (out / f"raw_{t}_{kind}.json").write_text(json.dumps(singstat._get(f"{singstat.BASE}/{kind}/{t}?limit=5000" if kind == "tabledata" else f"{singstat.BASE}/{kind}/{t}"), ensure_ascii=False))
                print("raw", t, kind, "ok")
            except Exception as e:  # noqa: BLE001
                print("raw", t, kind, repr(e))
    return
    for kw in KEYWORDS:
        try:
            for rec in singstat.search(kw):
                found[rec.get("id")] = rec
        except Exception as e:  # noqa: BLE001
            found[f"error:{kw}"] = repr(e)
    (out / "search.json").write_text(json.dumps(found, indent=1, ensure_ascii=False))
    index = {}
    ids = [i for i, r in found.items() if isinstance(r, dict) and any(w in (r.get("title") or "").lower() for w in WANT)]
    ids = [i for i in ids if i and (i[0] == "M" or i.isdigit())]
    for t in sorted(ids)[:90]:
        try:
            d = singstat.table(t)
            meta = d.get("meta", {})
            index[t] = {"title": meta.get("title"), "frequency": meta.get("frequency"), "start": meta.get("startPeriod"),
                        "end": meta.get("endPeriod"), "updated": meta.get("dataLastUpdated"),
                        "rows": [[r.get("seriesNo"), r.get("rowText"), r.get("uoM")] for r in d["rows"]]}
            with gzip.open(out / f"{t}.json.gz", "wt", encoding="utf-8") as f:
                json.dump(d, f, ensure_ascii=False)
            print(t, len(d["rows"]), "rows", meta.get("title"))
        except Exception as e:  # noqa: BLE001
            index[t] = {"error": repr(e)}
            print(t, "ERROR", e)
    (out / "index.json").write_text(json.dumps(index, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main(sys.argv[1])
