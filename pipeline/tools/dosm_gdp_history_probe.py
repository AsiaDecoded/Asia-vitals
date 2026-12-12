"""Malaysia GDP tab: what component history DOSM published before 2015 (archived data.gov.my CKAN portal).

  python -I pipeline/tools/dosm_gdp_history_probe.py OUTDIR

Searches archive.data.gov.my for GDP datasets by type of expenditure and by kind of economic activity (constant and
current prices, annual and quarterly), saves each dataset's metadata and CSV resources, and for each CSV writes a
summary: columns, the base years it holds and the years under each, and the distinct item names. Writes
OUTDIR/packages.json, OUTDIR/summary.json and the CSVs.
"""
import csv
import io
import json
import re
import sys
import urllib.parse
import urllib.request
from collections import defaultdict
from pathlib import Path

UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"}
API = "https://archive.data.gov.my/data/api/3/action/"
QUERIES = ["gross domestic product expenditure", "gross domestic product economic activity", "GDP by type of expenditure",
           "GDP by kind of economic activity", "KDNK"]
KEEP = re.compile(r"expenditure|economic.?activit|perbelanjaan|aktiviti", re.I)


def get(u):
    with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=120) as r:
        return r.read()


def api(action, **kw):
    return json.loads(get(API + action + "?" + urllib.parse.urlencode(kw)))["result"]


def summarise(raw):
    text = raw.decode("utf-8-sig", errors="replace")
    rows = list(csv.DictReader(io.StringIO(text)))
    if not rows:
        return {"rows": 0}
    cols = list(rows[0].keys())
    low = {c.lower().strip(): c for c in cols}
    base = next((low[k] for k in low if "base" in k), None)
    year = next((low[k] for k in low if k in ("year", "tahun") or k.startswith("year")), None)
    by = defaultdict(set)
    for r in rows:
        by[(r.get(base) or "").strip() if base else ""].add((r.get(year) or "").strip() if year else "")
    items = {}
    for c in cols:
        if c in (base, year) or re.search(r"value|nilai|rm", c, re.I):
            continue
        vals = sorted({(r.get(c) or "").strip() for r in rows})
        if len(vals) <= 80:
            items[c] = vals
    return {"rows": len(rows), "columns": cols,
            "base_years": {b: [min(y), max(y), len(y)] for b, y in sorted(by.items())},
            "items": items}


def main(out):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    pkgs = {}
    for q in QUERIES:
        try:
            res = api("package_search", q=q, rows=200)
        except Exception as e:  # noqa: BLE001
            pkgs[f"error:{q}"] = str(e)
            continue
        for p in res["results"]:
            if KEEP.search(p.get("title", "") + " " + p.get("name", "")):
                pkgs[p["name"]] = p
    (out / "packages.json").write_text(json.dumps(pkgs, indent=1, ensure_ascii=False))
    summary = {}
    for name, p in pkgs.items():
        if name.startswith("error:"):
            continue
        entry = {"title": p.get("title"), "notes": p.get("notes"), "modified": p.get("metadata_modified"), "resources": []}
        for r in p.get("resources", []):
            url = r.get("url", "")
            rec = {"name": r.get("name"), "description": r.get("description"), "format": r.get("format"), "url": url}
            if url and (r.get("format", "").lower() == "csv" or url.lower().endswith(".csv")):
                try:
                    raw = get(url)
                    fn = re.sub(r"[^\w.-]+", "_", f"{name}__{r.get('id', '')[:8]}.csv")
                    (out / fn).write_bytes(raw)
                    rec["file"] = fn
                    rec["summary"] = summarise(raw)
                except Exception as e:  # noqa: BLE001
                    rec["error"] = str(e)
            entry["resources"].append(rec)
        summary[name] = entry
    (out / "summary.json").write_text(json.dumps(summary, indent=1, ensure_ascii=False))
    print(len(summary), "datasets")


if __name__ == "__main__":
    main(sys.argv[1])
