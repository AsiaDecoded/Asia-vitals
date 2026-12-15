"""Singapore sector labour table (State of the economy tab, asked for 15 Dec 2026): for each of 11 sectors, annual
real gross value added (to rank sectors by growth), year-end employment, productivity growth and MOM's total wage
change, all as published. The dashboard calculates the growth rates, the ranking and real wages.

Downloaded here:
  SingStat Table Builder M015721: GDP in chained (2015) dollars by industry, annual, S$ million (GVA by sector).
  SingStat Table Builder M015771: changes in value added per worker in chained (2015) dollars, by industry, annual, %.
  SingStat Table Builder M182841: employment (persons) by sector, as at year-end, annual, '000 (Ministry of Manpower).
  data.gov.sg d_e5848828d6a14d35a8b7eea7e15a149e: total wage (nominal) changes by industry, annual, % (MOM Survey on
    Annual Wage Changes: private establishments with at least 10 employees, full-time resident employees in
    continuous employment). MOM splits wholesale and retail trade, and accommodation and food & beverage services;
    both parts are kept (part = wholesale/retail, accommodation/fnb). data.gov.sg allowed by her, 15 Dec 2026.

Output data/sg/labour/sg_labour.csv: date (YYYY-01-01), sector, part, measure (gva_real, prod_yoy, emp, wage_nominal),
value. Sectors: mfg, con, wr, ts, af, ic, fi, re, prof, adm, csp (community, social & personal services =
other services industries in the national accounts).
"""
import csv
import hashlib
import json
import time
import urllib.request

from core import singstat
from core.common import DATA, CheckFailed, read_json, write_release

NAME = "sg_labour"
DESCRIPTION = "Singapore sector labour table: GVA, employment, productivity, wage change by sector"
OUT = DATA / "sg" / "labour"
WAGES = "https://data.gov.sg/api/action/datastore_search?resource_id=d_e5848828d6a14d35a8b7eea7e15a149e&limit=5000"
UA = {"User-Agent": "Mozilla/5.0 (asia-vitals data pipeline; github.com/AsiaDecoded)", "Accept": "application/json"}

# sector: (row text in M015721, row text in M015771, row text in M182841)
SECTORS = {
    "mfg": ("manufacturing", "manufacturing", "manufacturing"),
    "con": ("construction", "construction", "construction"),
    "wr": ("wholesale & retail trade", "wholesale & retail trade", "wholesale and retail trade"),
    "ts": ("transportation & storage", "transportation & storage", "transportation and storage"),
    "af": ("accommodation & food services", "accommodation & food services", "accommodation and food services"),
    "ic": ("information & communications", "information & communications", "information and communications"),
    "fi": ("finance & insurance", "finance & insurance", "financial and insurance services"),
    "re": ("real estate", "real estate", "real estate services"),
    "prof": ("professional services", "professional services", "professional services"),
    "adm": ("administrative & support services", "administrative & support services", "administrative and support services"),
    "csp": ("other services industries", "other services industries", "community, social and personal services"),
}
# MOM ind2 (normalised: lower case, single spaces) -> (sector, part)
WAGE_IND = {
    "manufacturing": ("mfg", ""), "construction": ("con", ""), "wholesale trade": ("wr", "wholesale"),
    "retail trade": ("wr", "retail"), "transport and storage": ("ts", ""), "accommodation": ("af", "accommodation"),
    "food beverage services": ("af", "fnb"), "information and communications": ("ic", ""),
    "financial and insurance services": ("fi", ""), "real estate services": ("re", ""),
    "professional services": ("prof", ""), "administrative and support services": ("adm", ""),
    "community social and personal services": ("csp", ""),
}


def _norm(t):
    return " ".join((t or "").lower().split())


def _annual(t, col):
    """{normalised row text: {year: value}} for an annual SingStat table."""
    out = {}
    for r in t["rows"]:
        d = {}
        for c in r["columns"]:
            try:
                d[int(c["key"])] = float(str(c["value"]).replace(",", ""))
            except (TypeError, ValueError):
                continue
        out.setdefault(_norm(r["rowText"]), d)
    return out


def _wages():
    err = None
    for i in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(WAGES, headers=UA), timeout=90) as r:
                return json.loads(r.read().decode("utf-8"))["result"]["records"]
        except Exception as e:  # noqa: BLE001
            err = e
            time.sleep(3 * (i + 1))
    raise RuntimeError(f"data.gov.sg request failed: {err!r}")


def update(**_):
    OUT.mkdir(parents=True, exist_ok=True)
    state = read_json(OUT / "release.json", {}) or {}
    g, p, e = (_annual(singstat.table(t), t) for t in ("M015721", "M015771", "M182841"))
    recs = _wages()
    rows, errors = [], []
    for k, (gt, pt, et) in SECTORS.items():
        for meas, src, txt in (("gva_real", g, gt), ("prod_yoy", p, pt), ("emp", e, et)):
            d = src.get(txt)
            if not d:
                errors.append(f"{k}: no row '{txt}' for {meas}")
                continue
            rows += [{"date": f"{y}-01-01", "sector": k, "part": "", "measure": meas, "value": v} for y, v in sorted(d.items())]
    seen, wage, warnings = set(), {}, []
    for r in sorted(recs, key=lambda r: int(r.get("_id") or 0)):
        m = WAGE_IND.get(_norm(r.get("ind2")))
        try:
            v = float(r.get("twc"))
        except (TypeError, ValueError):
            continue
        if m:
            seen.add(m)
            y = int(r["year"])
            if (m, y) in wage:
                # data.gov.sg repeats a year for an industry and skips the next (construction: 2023 twice, no 2024,
                # 15 Dec 2026; the second value, 5.5, is MOM's 2024 figure in its Report on Wage Practices 2024, Table A2).
                # The later record goes to the missing next year, and the release records a warning.
                if (m, y + 1) in wage or not any(int(x.get("year")) == y + 1 for x in recs):
                    errors.append(f"wage change: {m} {y} given twice")
                    continue
                warnings.append(f"wage change: {m[0]}{'/' + m[1] if m[1] else ''} {y} given twice on data.gov.sg; second value ({v}) used for {y + 1}")
                y += 1
            wage[(m, y)] = v
    rows += [{"date": f"{y}-01-01", "sector": m[0], "part": m[1], "measure": "wage_nominal", "value": v} for (m, y), v in wage.items()]
    missing = set(WAGE_IND.values()) - seen
    if missing:
        errors.append(f"wage change: no data for {sorted(missing)}")
    if errors:
        raise CheckFailed(errors)
    rows.sort(key=lambda r: (r["measure"], r["sector"], r["part"], r["date"]))
    stamp = hashlib.sha256(json.dumps(rows, sort_keys=True).encode()).hexdigest()[:16]
    if stamp == state.get("fingerprint"):
        return {"updated": False, "code": state.get("code"), "summary": f"no change ({state.get('label')})"}
    ly = {m: max(r["date"][:4] for r in rows if r["measure"] == m) for m in ("gva_real", "prod_yoy", "emp", "wage_nominal")}
    with open(OUT / "sg_labour.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["date", "sector", "part", "measure", "value"], lineterminator="\n")
        w.writeheader()
        w.writerows(rows)
    code = "L" + "-".join(ly[m] for m in ("gva_real", "emp", "wage_nominal"))
    label = f"GVA and employment to {ly['gva_real']}, productivity to {ly['prod_yoy']}, wage change to {ly['wage_nominal']}"
    write_release(OUT, {"code": code, "label": label, "table": "SingStat M015721, M015771, M182841; MOM via data.gov.sg"},
                  warnings, len(rows), {"fingerprint": stamp})
    return {"updated": True, "code": code, "summary": f"{label}: {len(rows)} rows"}
