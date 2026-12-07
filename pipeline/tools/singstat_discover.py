"""Probe SingStat's Table Builder API.

  python -I pipeline/tools/singstat_discover.py OUTDIR

Round 3 (Dec 2026): national accounts for a Singapore GDP page. Keyword searches for GDP tables, then the
full data (all rows, all periods) of every quarterly or annual GDP / GNI / expenditure / industry / deflator /
contribution table found, gzipped, with an index of ids, titles and periods.
"""
import gzip
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from core import singstat  # noqa: E402

KEYWORDS = ["Gross Domestic Product", "GDP", "Gross National Income", "Expenditure On Gross Domestic Product",
            "Contribution To Growth", "Deflator", "Gross Value Added", "National Accounts", "Gross Fixed Capital Formation"]
WANT = ["gross domestic product", "gdp", "gross national income", "deflator", "contribution", "gross value added",
        "capital formation", "consumption expenditure", "net exports", "national income"]


def main(out):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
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
    for t in sorted(ids)[:120]:
        try:
            d = singstat.table(t)
            meta = d.get("meta", {})
            index[t] = {"title": meta.get("title"), "frequency": meta.get("frequency"), "start": meta.get("startPeriod"),
                        "end": meta.get("endPeriod"), "rows": [[r.get("seriesNo"), r.get("rowText")] for r in d["rows"]]}
            with gzip.open(out / f"{t}.json.gz", "wt", encoding="utf-8") as f:
                json.dump(d, f, ensure_ascii=False)
            print(t, len(d["rows"]), "rows", meta.get("title"))
        except Exception as e:  # noqa: BLE001
            index[t] = {"error": repr(e)}
            print(t, "ERROR", e)
    (out / "index.json").write_text(json.dumps(index, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main(sys.argv[1])
