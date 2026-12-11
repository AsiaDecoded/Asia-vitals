"""Probe (11 Dec 2026): BPS GDP per capita (PDB per kapita), annual, Rp thousand and US$, as published.

1. WebAPI variables and static tables whose titles mention per capita (keywords "per kapita", "perkapita", "per capita").
2. Data of every variable found whose title names PDB / Produk Domestik Bruto (all years, every row), written raw.
3. Annual GDP growth by expenditure for 2013-2017, missing from WebAPI variables 108 (growth) and 109 (deflator growth):
   the raw answers of 108 and 109 for those years (which periods come back), and variables and static tables with
   "laju pertumbuhan" and "pengeluaran" in the title, to find another BPS table carrying the annual rates.

Usage: python pipeline/tools/gdppc_probe.py OUTDIR    (needs BPS_KEY)
"""
import json
import re
import sys
import urllib.parse
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from core import bps  # noqa: E402

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "discovery/bps73")
OUT.mkdir(parents=True, exist_ok=True)
LOG = open(OUT / "log.txt", "w")


def log(*a):
    s = " ".join(str(x) for x in a)
    print(s)
    LOG.write(s + "\n")
    LOG.flush()


found = {}
for kw in ("per kapita", "perkapita", "per capita"):
    for model, key in (("var", "var_id"), ("statictable", "table_id")):
        for lang in ("ind", "eng"):
            path = f"list/model/{model}/lang/{lang}/domain/0000/keyword/{urllib.parse.quote(kw)}"
            try:
                rs = bps.rows(path)
            except Exception as e:  # noqa: BLE001
                log("FAIL", path, str(e)[:200])
                continue
            log(path, len(rs))
            for r in rs:
                t = r.get("title") or r.get("var_title") or ""
                k = (model, r.get(key))
                if k not in found:
                    found[k] = r
                    log("   ", model, r.get(key), "|", t[:150], "|", r.get("sub_name") or r.get("subj") or "", "|", r.get("unit") or "", "|", r.get("updt_date") or "")
(OUT / "found.json").write_text(json.dumps([{"model": m, "id": i, **r} for (m, i), r in found.items()], indent=1, ensure_ascii=False, default=str))

for (model, vid), r in found.items():
    t = (r.get("title") or "")
    if model != "var" or not re.search(r"(?i)\bPDB\b|produk domestik bruto|gross domestic product|\bGDP\b", t):
        continue
    try:
        meta, recs = bps.var_data(int(vid))
        log("== var", vid, t[:120], "records", len(recs), "unit", (meta or {}).get("var", {}).get("unit"))
        years = sorted({x["year"] for x in recs})
        log("   years", years[:3], "...", years[-3:], "rows", sorted({x["vervar_label"] for x in recs})[:12], "turvar", sorted({x["turvar_label"] for x in recs})[:8],
            "periods", sorted({x["turtahun_label"] for x in recs})[:8])
        (OUT / f"var_{vid}.json").write_text(json.dumps({"meta": meta, "records": recs}, ensure_ascii=False, default=str))
        for x in [x for x in recs if x["year"] >= max(years) - 2][:30]:
            log("   ", x["year"], x["vervar_label"][:50], "|", x["turvar_label"][:40], "|", x["turtahun_label"], "|", x["value"], x["unit"])
    except Exception as e:  # noqa: BLE001
        log("var FAIL", vid, str(e)[:200])
log("== 3. annual growth 2013-2017")
for vid in (108, 109):
    try:
        meta, recs = bps.var_data(vid, years={2013, 2014, 2015, 2016, 2017, 2018})
        per = {}
        for x in recs:
            if x["vervar"] in ("800", 800):
                per.setdefault(x["year"], set()).add(f'{x["turvar_label"]}/{x["turtahun_label"]}')
        for y in sorted(per):
            log("  var", vid, y, sorted(per[y]))
    except Exception as e:  # noqa: BLE001
        log("  var FAIL", vid, str(e)[:200])
for kw in ("laju pertumbuhan produk domestik bruto", "laju pertumbuhan pdb", "pertumbuhan pdb menurut pengeluaran"):
    for model, key in (("var", "var_id"), ("statictable", "table_id")):
        path = f"list/model/{model}/lang/ind/domain/0000/keyword/{urllib.parse.quote(kw)}"
        try:
            rs = bps.rows(path)
        except Exception as e:  # noqa: BLE001
            log("FAIL", path, str(e)[:200])
            continue
        log(path, len(rs))
        for r in rs:
            t = r.get("title") or ""
            if re.search(r"(?i)pengeluaran|expenditure", t):
                log("   ", model, r.get(key), "|", t[:160], "|", r.get("updt_date") or "")
log("done")
