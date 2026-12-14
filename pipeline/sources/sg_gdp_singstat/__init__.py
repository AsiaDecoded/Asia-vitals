"""Singapore GDP: SingStat quarterly national accounts, via the Table Builder API (no key).

Two files, both as published, with nothing calculated:

data/sg/gdp/sg_gdp.csv, GDP by industry (SSIC 2020), one row per quarter and industry:
  real_level / nominal_level            seasonally adjusted, S$ million (M015662 chained 2015 dollars, M015652 current)
  real_level_orig / nominal_level_orig  not seasonally adjusted, S$ million (M015661, M015651)
  real_qoq      q/q, seasonally adjusted, % (M015902)
  real_qoq_ann  q/q seasonally adjusted annualised, % (M015792)
  real_yoy / nominal_yoy  y/y, % (M015631)
  contrib_yoy   contribution to real GDP y/y growth, percentage points (M015671)
  deflator_index  GDP deflator by industry, 2015 = 100 (M015681)

data/sg/gdp/sg_gdp_exp.csv, expenditure on GDP, one row per quarter and component:
  real_level_orig  chained 2015 dollars, not seasonally adjusted, S$ million (M014811)
  real_level       chained 2015 dollars, seasonally adjusted, S$ million (M014812; fewer rows)
  nominal_level_orig  current prices, not seasonally adjusted, S$ million (M014871)
  deflator_index   expenditure deflators, 2015 = 100 (M015111)

data/sg/gdp/sg_gdp_annual.csv, annual GDP and GDP per capita from 1960, one row per year (date YYYY-01-01):
  gdp_real     GDP in chained 2015 dollars, S$ million (M015721 row 1)
  gdp_nominal  GDP at current prices, S$ million (M015031 row 1.4)
  gdp_usd      GDP at current prices, US$ million (M015101 row 91.4; SingStat converts at the year's average rate)
  pc_real / pc_real_usd   per capita GDP in chained 2015 dollars, S$ and US$ (M015891 rows 1 and 2)
  pc_nominal / pc_usd     per capita GDP at current prices, S$ and US$ (M015121 rows 2 and 92)

data/sg/gdp/sg_gdp_ind_annual.csv, annual GDP by broad industry from 1960 (date YYYY-01-01, component: GDP, goods, services,
  dwellings, taxes, and the key industries mfg, construction, wholesale (from 2005), transport, finance, and gross value added at basic prices, gva): real_level (chained 2015 dollars, M015721), nominal_level (current prices, M015731), contrib
  (contribution to real GDP growth, ppt, M015741, from 1961)

data/sg/gdp/sg_gdp_exp_annual.csv, annual expenditure on GDP from 1960 (date YYYY-01-01, series_no, component):
  real_level (chained 2015 dollars, M014911), nominal_level (current prices, M015021)
data/sg/gdp/sg_gdp_td_contrib.csv, contributions to growth in total demand (not GDP), ppt, as published: freq Q
  (M014831, from 1977) and A (M014941, from 1961); date, series_no, component (consumption and GFCF split into public
  and private), contrib

data/sg/gdp/sg_gdp_exp_detail.csv, quarterly detail under private consumption and GFCF (date, block, series_no,
  component, real_level_orig, nominal_level_orig; not seasonally adjusted, S$ million): block pce = private consumption
  by purpose (chained M014851, current M014881); block gfcf = GFCF by asset type and by public and private sector
  (chained M014841; current prices M014891 by asset type only, none by sector)

data/sg/gdp/sg_gdp_pce_annual.csv, annual private consumption by purpose from 1960 (date, series_no, component, real_level
  chained 2015 dollars M014951, nominal_level current prices M015041), S$ million, as published.

data/sg/gdp/sg_gdp_iip.csv, EDB index of industrial production by industry cluster (2025 = 100), y/y % as published, not
  seasonally adjusted, quarterly from 1984 (M355451; date, series_no, component, yoy): total, six clusters and segments.

data/sg/gdp/sg_gdp_wts.csv, Wholesale Trade Series sales volume, y/y % as published, not seasonally adjusted, from Q1
  2025 (date, block foreign/domestic, series_no, component, real_yoy): foreign (M602541) and domestic (M602481), total,
  total excluding petroleum and 12 product groups. Replaces the discontinued wholesale trade indices (M601962 etc.,
  to Q4 2024), which are not joined to it.

SingStat does not publish nominal q/q, deflator growth rates or q/q contributions; they are left out rather
than calculated. The release code is the date SingStat last updated the tables (G<yyyy-mm-dd>), so a revision to
the same quarter (advance estimate, then the full release) gets a new code.
"""
import csv
import gzip
import hashlib
import json
import re
from pathlib import Path

from core import singstat
from core.common import DATA, RAW, CheckFailed, read_json, write_long, write_release

NAME = "sg_gdp_singstat"
DESCRIPTION = "Singapore GDP by industry and expenditure (SingStat quarterly national accounts)"
OUT = DATA / "sg" / "gdp"
RAWDIR = RAW / "sg" / "gdp_singstat"
QM = {"1Q": "01", "2Q": "04", "3Q": "07", "4Q": "10"}

INDUSTRY = {  # field: table
    "real_level": "M015662", "nominal_level": "M015652",
    "real_level_orig": "M015661", "nominal_level_orig": "M015651",
    "real_qoq": "M015902", "real_qoq_ann": "M015792",
    "contrib_yoy": "M015671", "deflator_index": "M015681",
}
YOY = "M015631"  # 1.x nominal, 2.x real
ANNUAL = {  # field: (table, seriesNo)
    "gdp_real": ("M015721", "1"), "gdp_nominal": ("M015031", "1.4"), "gdp_usd": ("M015101", "91.4"),
    "pc_real": ("M015891", "1"), "pc_real_usd": ("M015891", "2"), "pc_nominal": ("M015121", "2"), "pc_usd": ("M015121", "92"),
}
ANN_COLS = ["date"] + list(ANNUAL)
ANN_IND = {"real_level": "M015721", "nominal_level": "M015731", "contrib": "M015741"}
EXP_ANN = {"real_level": "M014911", "nominal_level": "M015021"}
TD_CONTRIB = {"Q": "M014831", "A": "M014941"}
EXP_DETAIL = {"pce": ("M014851", "M014881"), "gfcf": ("M014841", "M014891")}
WTS = {"foreign": "M602541", "domestic": "M602481"}
IIP = "M355451"
PCE_ANN = {"real_level": "M014951", "nominal_level": "M015041"}
FORMAT = 3  # bump when the files written change (15 Dec 2026: annual private consumption by purpose added)
TD_NAMES = {"1": "Total demand", "1.1": "Total domestic demand", "1.1.1": "Final domestic demand",
            "1.1.1.1": "Consumption", "1.1.1.1.1": "Public consumption", "1.1.1.1.2": "Private consumption",
            "1.1.1.2": "Gross fixed capital formation", "1.1.1.2.1": "Public GFCF", "1.1.1.2.2": "Private GFCF",
            "1.1.2": "Changes in inventories", "1.2": "External demand"}
ANN_IND_ROWS = {"gdp": "GDP", "goods producing industries": "goods", "services producing industries": "services",
                "ownership of dwellings": "dwellings", "taxes on products": "taxes", "manufacturing": "mfg",
                "construction": "construction", "wholesale trade": "wholesale", "transportation & storage": "transport",
                "finance & insurance": "finance", "gross value added at basic prices": "gva"}
EXPEND = {"real_level_orig": "M014811", "real_level": "M014812", "nominal_level_orig": "M014871", "deflator_index": "M015111"}
IND_COLS = ["date", "component", "series_no", "order", "depth", "real_level", "nominal_level", "real_level_orig",
            "nominal_level_orig", "real_qoq", "real_qoq_ann", "real_yoy", "nominal_yoy", "contrib_yoy", "deflator_index"]
EXP_COLS = ["date", "component", "series_no", "order", "depth", "real_level_orig", "real_level", "nominal_level_orig",
            "deflator_index"]
# Display names; anything not listed keeps SingStat's row text.
NAMES = {
    "gdp": "GDP", "goods producing industries": "Goods producing industries",
    "services producing industries": "Services producing industries", "ownership of dwellings": "Ownership of dwellings",
    "gross value added at basic prices": "Gross value added at basic prices", "taxes on products": "Taxes on products",
    "real estate, professional services and administrative and support services":
        "Real estate, professional services and administrative & support services",
    "other services - others": "Other services, others", "other goods industries": "Other goods industries",
    "other services industries": "Other services industries", "total consumption expenditure": "Total consumption",
    "private consumption expenditure": "Private consumption", "government consumption expenditure": "Government consumption",
    "gross capital formation": "Gross capital formation", "gross fixed capital formation": "Gross fixed capital formation",
    "changes in inventories": "Changes in inventories", "net exports of goods and services": "Net exports of goods and services",
    "exports of goods and services": "Exports of goods and services", "exports of goods": "Exports of goods",
    "exports of services": "Exports of services", "imports of goods and services": "Imports of goods and services",
    "imports of goods": "Imports of goods", "imports of services": "Imports of services",
    "statistical discrepancy": "Statistical discrepancy",
}


def _key(text):
    t = text.strip().lower().replace("&", "and")
    t = re.sub(r"^add:\s*", "", t)
    t = re.sub(r"\s+", " ", t)
    if t.startswith("gdp"):
        return "gdp"
    return t


def _name(text):
    k = _key(text)
    if k in NAMES:
        return NAMES[k]
    t = text.strip()
    return t[0] + t[1:].lower().replace("&", "&")  # sentence case


def _date(key):
    y, q = key.split()
    return f"{y}-{QM[q]}-01"


def _series(rows):
    """{row key: {date: float}} plus {row key: (seriesNo, text)}."""
    out, info = {}, {}
    for r in rows:
        k = _key(r["rowText"])
        s = {}
        for c in r["columns"]:
            try:
                s[_date(c["key"])] = float(c["value"])
            except (ValueError, KeyError, TypeError):
                pass
        out[k] = s
        info[k] = (r["seriesNo"], r["rowText"])
    return out, info


def _load(tables, from_dir):
    if from_dir:
        d = Path(from_dir)
        return {t: json.load(gzip.open(d / f"{t}.json.gz", "rt")) for t in tables}
    return {t: singstat.table(t) for t in tables}


def _num(v):
    return "" if v is None else (int(v) if float(v).is_integer() and abs(v) >= 1000 else v)


def update(from_dir=None, **_):
    OUT.mkdir(parents=True, exist_ok=True)
    state = read_json(OUT / "release.json", {}) or {}
    tables = sorted(set(INDUSTRY.values()) | set(EXPEND.values()) | {YOY} | {t for t, _ in ANNUAL.values()} | set(ANN_IND.values()) | set(EXP_ANN.values()) | set(TD_CONTRIB.values()) | {t for pair in EXP_DETAIL.values() for t in pair} | set(WTS.values()) | {IIP} | set(PCE_ANN.values()))
    if from_dir:
        raw = _load(tables, from_dir)
        metas = {t: raw[t]["meta"] for t in tables}
    else:
        metas = {t: singstat.metadata(t) for t in tables}
    # FORMAT goes in the fingerprint so a change to the output files reruns the source without a new release
    stamp = json.dumps({"format": FORMAT, **{t: [m.get("dataLastUpdated"), m.get("endPeriod")] for t, m in metas.items()}}, sort_keys=True)
    fingerprint = hashlib.sha256(stamp.encode()).hexdigest()[:16]
    if fingerprint == state.get("fingerprint"):
        return {"updated": False, "code": state.get("code"), "summary": f"no change (latest {state.get('label')})"}
    if not from_dir:
        raw = _load(tables, None)

    errors = []
    # ---- industry
    base, info = _series(raw["M015661"]["rows"])
    order = list(info)
    ind = {f: _series(raw[t]["rows"])[0] for f, t in INDUSTRY.items()}
    yoy_nom, yoy_real = {}, {}
    for r in raw[YOY]["rows"]:
        s, _i = _series([r])
        (yoy_nom if r["seriesNo"].split(".")[0] == "1" else yoy_real).update(s)
    ind["nominal_yoy"], ind["real_yoy"] = yoy_nom, yoy_real
    for f, s in ind.items():
        missing = [k for k in order if k not in s and not (f == "contrib_yoy" and k == "gross value added at basic prices")]
        if missing:
            errors.append(f"industry {f}: no row for {missing}")
    gdp = ind["real_yoy"].get("gdp") or {}
    latest = max(gdp) if gdp else None
    if not latest:
        raise CheckFailed(["no real GDP y/y data"])
    for f in ("real_level", "real_qoq", "real_qoq_ann", "nominal_yoy", "contrib_yoy", "deflator_index"):
        if latest not in (ind[f].get("gdp") or {}):
            errors.append(f"GDP {f} has no value for {latest}")
    if state.get("latest_quarter") and latest < state["latest_quarter"]:
        errors.append(f"latest quarter {latest} is before the one stored ({state['latest_quarter']})")
    for f in ("real_qoq", "real_qoq_ann", "real_yoy", "nominal_yoy"):
        v = (ind[f].get("gdp") or {}).get(latest)
        if v is not None and not -60 < v < 80:
            errors.append(f"GDP {f} {latest} = {v} out of range")
    rows = []
    dates = sorted(set().union(*[s.keys() for s in base.values()]))
    for d in dates:
        for i, k in enumerate(order):
            vals = {f: (ind[f].get(k) or {}).get(d) for f in ind}
            if all(v is None for v in vals.values()):
                continue
            no, text = info[k]
            rows.append({"date": d, "component": _name(text), "series_no": no, "order": i, "depth": no.count("."), **vals})
    # ---- expenditure
    ebase, einfo = _series(raw["M014811"]["rows"])
    eorder = list(einfo)
    exp = {f: _series(raw[t]["rows"])[0] for f, t in EXPEND.items()}
    for f in ("nominal_level_orig", "deflator_index"):
        missing = [k for k in eorder if k not in exp[f] and k != "net exports of goods and services" and k != "statistical discrepancy"]
        if missing:
            errors.append(f"expenditure {f}: no row for {missing}")
    if latest not in (exp["real_level_orig"].get("gdp") or {}):
        errors.append(f"expenditure GDP has no value for {latest}")
    # ---- annual levels and per capita
    ann = {}
    for f, (t, sn) in ANNUAL.items():
        r = next((r for r in raw[t]["rows"] if r["seriesNo"] == sn), None)
        if r is None:
            errors.append(f"annual {f}: no row {sn} in {t}")
            continue
        for c in r["columns"]:
            try:
                v = float(str(c["value"]).replace(",", ""))
            except (TypeError, ValueError):
                continue
            if c["key"].isdigit():
                ann.setdefault(c["key"], {})[f] = v
    years = sorted(ann)
    if not years or years[0] > "1960" or any(f not in ann[years[-1]] for f in ANNUAL):
        errors.append(f"annual: years {years[:1]}..{years[-1:]}, latest has {sorted(ann[years[-1]]) if years else []}")
    for y in years:
        a = ann[y]
        if a.get("gdp_nominal") and a.get("gdp_usd") and not 0.2 < a["gdp_nominal"] / a["gdp_usd"] < 4:
            errors.append(f"annual {y}: S$ / US$ GDP ratio {a['gdp_nominal'] / a['gdp_usd']:.2f}")
    # ---- annual broad industries
    aind = {}
    for f, t in ANN_IND.items():
        for r in raw[t]["rows"]:
            txt = (r.get("rowText") or "").lower().replace("add: ", "").strip()
            key = "GDP" if txt.startswith("gdp") else ANN_IND_ROWS.get(txt)
            if not key:
                continue
            for c in r["columns"]:
                try:
                    v = float(str(c["value"]).replace(",", ""))
                except (TypeError, ValueError):
                    continue
                if c["key"].isdigit():
                    aind.setdefault((c["key"], key), {})[f] = v
    ly = max((y for y, _ in aind), default="")
    for key in ("GDP", "goods", "services", "dwellings", "taxes", "mfg", "construction", "wholesale", "transport", "finance"):
        got = aind.get((ly, key), {})
        if set(got) != set(ANN_IND):
            errors.append(f"annual industry {key} {ly}: has {sorted(got)}")
    for (y, key), a in aind.items():
        if key == "GDP" and "contrib" in a:
            parts = sum(aind.get((y, k), {}).get("contrib", 0) for k in ("goods", "services", "dwellings", "taxes"))
            if abs(parts - a["contrib"]) > 0.3:
                errors.append(f"annual contributions {y}: parts {parts:.2f} vs GDP {a['contrib']:.2f}")
    # ---- annual expenditure levels, and contributions to growth in total demand
    def _cells(r):
        for c in r["columns"]:
            try:
                yield c["key"], float(str(c["value"]).replace(",", ""))
            except (TypeError, ValueError):
                continue
    eann = {}
    for f, t in EXP_ANN.items():
        for r in raw[t]["rows"]:
            for k, v in _cells(r):
                if k.isdigit():
                    eann.setdefault((k, r["seriesNo"]), {"component": _name(r["rowText"])})[f] = v
    if not eann or any(f not in eann.get((max(y for y, _ in eann), "1"), {}) for f in EXP_ANN):
        errors.append("annual expenditure: latest year lacks GDP real or nominal level")
    tdc = []
    for fq, t in TD_CONTRIB.items():
        for r in raw[t]["rows"]:
            name = TD_NAMES.get(r["seriesNo"])
            if not name:
                errors.append(f"{t}: unexpected row {r['seriesNo']} {r.get('rowText')}")
                continue
            for k, v in _cells(r):
                d = f"{k}-01-01" if k.isdigit() else (_date(k) if " " in k else None)
                if d:
                    tdc.append((fq, d, r["seriesNo"], name, v))
    for fq in TD_CONTRIB:
        last = max((d for f2, d, *_ in tdc if f2 == fq), default="")
        parts = {sn: v for f2, d, sn, _, v in tdc if f2 == fq and d == last}
        tot = parts.get("1")
        sub = sum(parts.get(k, 0) for k in ("1.1.1.1.1", "1.1.1.1.2", "1.1.1.2.1", "1.1.1.2.2", "1.1.2", "1.2"))
        if tot is None or abs(sub - tot) > 0.5:
            errors.append(f"total demand contributions {fq} {last}: parts {sub:.1f} vs total {tot}")
    if errors:
        raise CheckFailed(errors)
    # ---- quarterly detail under private consumption and GFCF
    det = {}
    for block, (tr, tn) in EXP_DETAIL.items():
        for f, t in (("real_level_orig", tr), ("nominal_level_orig", tn)):
            for r in raw[t]["rows"]:
                for k, v in _cells(r):
                    if " " in k:
                        det.setdefault((block, r["seriesNo"], _date(k)), {"component": _name(r["rowText"])})[f] = v
    lastq = max(d for (_, _, d) in det) if det else ""
    for block, sn in (("pce", "1"), ("gfcf", "1"), ("gfcf", "2"), ("gfcf", "3")):
        if "real_level_orig" not in det.get((block, sn, lastq), {}):
            errors.append(f"expenditure detail {block} {sn}: no real level for {lastq}")
    if errors:
        raise CheckFailed(errors)
    with open(OUT / "sg_gdp_exp_detail.csv", "w", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["date", "block", "series_no", "component", "real_level_orig", "nominal_level_orig"])
        for (block, sn, d) in sorted(det, key=lambda x: (x[2], x[0], [int(p) for p in x[1].split(".")])):
            a = det[(block, sn, d)]
            w.writerow([d, block, sn, a["component"], "" if a.get("real_level_orig") is None else _num(a["real_level_orig"]),
                        "" if a.get("nominal_level_orig") is None else _num(a["nominal_level_orig"])])
    # ---- annual private consumption by purpose, as published
    pann = {}
    for f, t in PCE_ANN.items():
        for r in raw[t]["rows"]:
            for k, v in _cells(r):
                if k.isdigit():
                    pann.setdefault((int(k), r["seriesNo"]), {"component": _name(r["rowText"])})[f] = v
    py = max((y for (y, sn) in pann if sn == "1" and pann[(y, sn)].get("real_level") is not None), default=None)
    if py is None or (py, "1.1") not in pann:
        errors.append("annual private consumption: no latest year")
    if errors:
        raise CheckFailed(errors)
    with open(OUT / "sg_gdp_pce_annual.csv", "w", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["date", "series_no", "component", "real_level", "nominal_level"])
        for (y, sn) in sorted(pann, key=lambda x: (x[0], [int(p) for p in x[1].split(".")])):
            d = pann[(y, sn)]
            w.writerow([f"{y}-01-01", sn, d["component"], _num(d.get("real_level")), _num(d.get("nominal_level"))])
    # ---- Wholesale Trade Series, sales volume y/y as published
    wts = {}
    for block, t in WTS.items():
        for r in raw[t]["rows"]:
            for k, v in _cells(r):
                if " " in k and v is not None:
                    wts[(block, r["seriesNo"], _date(k))] = (_name(r["rowText"]), v)
    wlast = max(d for (_, _, d) in wts) if wts else ""
    for block in WTS:
        if (block, "1", wlast) not in wts:
            errors.append(f"wholesale trade {block}: no total for {wlast}")
    if errors:
        raise CheckFailed(errors)
    # ---- EDB index of industrial production by cluster, y/y as published
    iip = {}
    for r in raw[IIP]["rows"]:
        for k, v in _cells(r):
            if " " in k:
                iip[(r["seriesNo"], _date(k))] = (_name(r["rowText"]), v)
    ilast = max(d for (_, d) in iip) if iip else ""
    for sn in ("1", "1.1", "1.2", "1.3", "1.4", "1.5", "1.6"):
        if (sn, ilast) not in iip:
            errors.append(f"IIP {sn}: no y/y for {ilast}")
    if errors:
        raise CheckFailed(errors)
    with open(OUT / "sg_gdp_iip.csv", "w", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["date", "series_no", "component", "yoy"])
        for (sn, d) in sorted(iip, key=lambda x: (x[1], [int(p) for p in x[0].split(".")])):
            w.writerow([d, sn, iip[(sn, d)][0], _num(iip[(sn, d)][1])])
    with open(OUT / "sg_gdp_wts.csv", "w", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["date", "block", "series_no", "component", "real_yoy"])
        for (block, sn, d) in sorted(wts, key=lambda x: (x[2], x[0], [int(p) for p in x[1].split(".")])):
            w.writerow([d, block, sn, wts[(block, sn, d)][0], _num(wts[(block, sn, d)][1])])
    with open(OUT / "sg_gdp_exp_annual.csv", "w", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["date", "series_no", "component", "real_level", "nominal_level"])
        for (y, sn) in sorted(eann, key=lambda x: (x[0], [int(p) for p in x[1].split(".")])):
            a = eann[(y, sn)]
            w.writerow([f"{y}-01-01", sn, a["component"]] + ["" if a.get(c) is None else _num(a[c]) for c in EXP_ANN])
    with open(OUT / "sg_gdp_td_contrib.csv", "w", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["freq", "date", "series_no", "component", "contrib"])
        for row in sorted(tdc, key=lambda x: (x[0], x[1], [int(p) for p in x[2].split(".")])):
            w.writerow(list(row[:4]) + [_num(row[4])])
    with open(OUT / "sg_gdp_ind_annual.csv", "w", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["date", "component"] + list(ANN_IND))
        for (y, key) in sorted(aind):
            w.writerow([f"{y}-01-01", key] + ["" if aind[(y, key)].get(c) is None else _num(aind[(y, key)][c]) for c in ANN_IND])
    with open(OUT / "sg_gdp_annual.csv", "w", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(ANN_COLS)
        for y in years:
            w.writerow([f"{y}-01-01"] + ["" if ann[y].get(c) is None else _num(ann[y][c]) for c in ANNUAL])
    erows = []
    edates = sorted(set().union(*[s.keys() for s in ebase.values()]))
    for d in edates:
        for i, k in enumerate(eorder):
            vals = {f: (exp[f].get(k) or {}).get(d) for f in exp}
            if all(v is None for v in vals.values()):
                continue
            no, text = einfo[k]
            erows.append({"date": d, "component": _name(text), "series_no": no, "order": i, "depth": no.count("."), **vals})

    for path, cols, rs in ((OUT / "sg_gdp.csv", IND_COLS, rows), (OUT / "sg_gdp_exp.csv", EXP_COLS, erows)):
        with open(path, "w", newline="") as f:
            w = csv.writer(f, lineterminator="\n")
            w.writerow(cols)
            for r in rs:
                w.writerow(["" if r.get(c) is None else _num(r[c]) if isinstance(r.get(c), float) else r[c] for c in cols])

    upd = metas["M015631"].get("dataLastUpdated") or ""  # dd/mm/yyyy
    try:
        dd, mm, yy = upd.split("/")
        updated = f"{yy}-{mm}-{dd}"
    except ValueError:
        updated = ""
    code = f"G{updated}" if updated else f"G{latest[:7]}"
    qn = {"01": 1, "04": 2, "07": 3, "10": 4}[latest[5:7]]
    qname = {1: "Jan–Mar", 2: "Apr–Jun", 3: "Jul–Sep", 4: "Oct–Dec"}[qn]
    mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    upd_label = f"{int(updated[8:10])} {mon[int(updated[5:7]) - 1]} {updated[:4]}" if updated else ""
    label = f"{qname} {latest[:4]}" + (f", SingStat tables updated {upd_label}" if upd_label else "")

    units = {"real_level": "S$ million, chained 2015 dollars, SA", "nominal_level": "S$ million, current prices, SA",
             "real_level_orig": "S$ million, chained 2015 dollars, NSA", "nominal_level_orig": "S$ million, current prices, NSA",
             "real_qoq": "%", "real_qoq_ann": "%", "real_yoy": "%", "nominal_yoy": "%", "contrib_yoy": "ppt",
             "deflator_index": "index, 2015 = 100"}

    def long_rows():
        for r in rows:
            for meas, unit in units.items():
                yield {"country": "SG", "indicator": "gdp", "series": r["series_no"], "label": r["component"], "measure": meas,
                       "area": "national", "freq": "Q", "date": r["date"], "value": r.get(meas), "unit": unit,
                       "source": "Singapore Department of Statistics", "release": code}
    nlong = write_long(long_rows(), OUT / "long.csv")
    RAWDIR.mkdir(parents=True, exist_ok=True)
    (RAWDIR / f"{code}_{fingerprint}.json.gz").write_bytes(gzip.compress(json.dumps(raw, ensure_ascii=False).encode()))
    release = {"code": code, "label": label, "latest_quarter": latest, "data_updated": updated,
               "table": "SingStat " + ", ".join(tables)}
    write_release(OUT, release, [], len(rows), {"fingerprint": fingerprint, "long_rows": nlong, "expenditure_rows": len(erows)})
    return {"updated": True, "code": code, "summary": f"{label}: {len(rows)} industry rows, {len(erows)} expenditure rows"}
