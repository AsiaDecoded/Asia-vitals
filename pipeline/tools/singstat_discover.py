"""Probe SingStat's Table Builder API (and the IMF API) from a GitHub runner.

  python -I pipeline/tools/singstat_discover.py OUTDIR

Round 4 (Dec 2026): series for a Singapore "State of the economy" table: unemployment, interest rates (SORA,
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

KEYWORDS = ["Unemployment Rate", "Unemployment", "Labour Force", "Interest Rates", "SORA", "Singapore Overnight Rate",
            "Government Securities", "Yield", "Balance Of Payments", "Current Account", "Goods Balance",
            "Official Foreign Reserves", "Foreign Reserves", "External Debt", "Gross External Debt",
            "International Investment Position", "Exchange Rate", "Straits Times Index", "Money Supply"]
WANT = ["unemploy", "labour force", "interest rate", "sora", "overnight", "government securities", "yield",
        "balance of payments", "current account", "goods", "reserve", "external debt", "investment position",
        "straits times"]
IMF = {
    "weo_ggxcnl": "https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.RES/WEO/+/SGP.GGXCNL_NGDP.A?attributes=all",
    "weo_ggxwdg": "https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.RES/WEO/+/SGP.GGXWDG_NGDP.A?attributes=all",
    "weo_bca": "https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.RES/WEO/+/SGP.BCA_NGDPD.A?attributes=all",
    "irfcl_sgp": "https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.STA/IRFCL/+/SGP.IRFCLDT1_IRFCL65_USD.S1XS1311.M",
}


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
    for kw in KEYWORDS:
        try:
            for rec in singstat.search(kw):
                found[rec.get("id")] = rec
        except Exception as e:  # noqa: BLE001
            found[f"error:{kw}"] = repr(e)
    (out / "search.json").write_text(json.dumps(found, indent=1, ensure_ascii=False))
    index = {}
    ids = [i for i, r in found.items() if isinstance(r, dict) and any(w in (r.get("title") or "").lower() for w in WANT)]
    ids = [i for i in ids if i and i[0] == "M"]
    for t in sorted(ids)[:150]:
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
