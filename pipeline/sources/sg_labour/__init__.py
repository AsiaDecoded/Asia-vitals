"""Singapore sector labour table (State of the economy tab, asked for 15 Dec 2026): for each of 11 sectors, annual
real gross value added (to rank sectors by growth), year-end employment, productivity growth and MOM's total wage
change, all as published. The dashboard calculates the growth rates, the ranking and real wages.

Downloaded here:
  SingStat Table Builder M015721: GDP in chained (2015) dollars by industry, annual, S$ million (GVA by sector).
  SingStat Table Builder M015771: changes in value added per worker in chained (2015) dollars, by industry, annual, %.
  SingStat Table Builder M182841: employment (persons) by sector, as at year-end, annual, '000 (Ministry of Manpower).
  SingStat Table Builder M183901: changes in employment by sector, annual, persons (MOM): parts of community, social &
    personal services (SUBS) and the contribution chart's sectors (EMPC).
  SingStat Table Builder M016011: compensation of employees by industry, current prices, annual, S$ million (measure coe).
  SingStat Table Builder M183891: the same as M183901, quarterly (measure emp_chg_q, date = first month of the quarter), EMPC sectors.
  data.gov.sg d_661bf51b24d91dff23c053fc461c0923: MOM's retrenched employees by industry, annual, persons (measure ret_a).
  SingStat Table Builder M183911: retrenched employees by industry, quarterly, persons (measure ret_q, RETQ sectors), as published.
  data.gov.sg d_e5848828d6a14d35a8b7eea7e15a149e: total wage (nominal) changes by industry, annual, % (MOM Survey on
    Annual Wage Changes: private establishments with at least 10 employees, full-time resident employees in
    continuous employment); a year not yet on data.gov.sg is taken from MOM's Report on Wage Practices (REPORT below).
    MOM splits wholesale and retail trade, and accommodation and food & beverage services;
    both parts are kept (part = wholesale/retail, accommodation/fnb). data.gov.sg allowed by her, 15 Dec 2026.

Read from MOM each run (mom.py; her approval 15 Dec 2026): total wage change 1998- (mrsd_16), real total wage change
2009- and the latest industry wage changes (StatShare), median income by industry (mrsd_50). Kept in this folder as
fallbacks when MOM cannot be reached: WAGE_TOTAL, WAGE_TOTAL_REAL, REPORT, median_income.csv, mrsd_16_Total_wage_change.xlsx.

Output data/sg/labour/sg_labour.csv: date (YYYY-01-01), sector, part, measure (gva_real, prod_yoy, emp, emp_chg, emp_chg_q, wage_nominal, median_income),
value. Sectors: mfg, con, wr, ts, af, ic, fi, re, prof, adm, csp (community, social & personal services =
other services industries in the national accounts).
"""
import csv
import hashlib
import json
import time
import urllib.request
from pathlib import Path

from core import singstat
from core.common import DATA, CheckFailed, read_json, write_release

from . import mom

NAME = "sg_labour"
DESCRIPTION = "Singapore sector labour table: GVA, employment, productivity, wage change by sector"
OUT = DATA / "sg" / "labour"
WAGES = "https://data.gov.sg/api/action/datastore_search?resource_id=d_e5848828d6a14d35a8b7eea7e15a149e&limit=5000"
# MOM's number of retrenched employees by industry, annual (data.gov.sg d_661bf51b24d91dff23c053fc461c0923), persons, as
# published: the annual view of the employment change and retrenchments chart (her request 15 Dec 2026); measure ret_a
RETA = "https://data.gov.sg/api/action/datastore_search?resource_id=d_661bf51b24d91dff23c053fc461c0923&limit=5000"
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
    # overall: GVA at basic prices and total productivity as published; employment is the sum of the published
    # manufacturing, construction, services and others rows (calculated, M182841 has no total row)
    "tot": ("gross value added at basic prices", "total (based on gdp in chained (2015) dollars)", None),
}
EMP_PARTS = ("manufacturing", "construction", "services", "others")
# quarterly employment change (M183891) for every sector and the total (her request 15 Dec 2026: the sector range chart)
EMPQ = {"tot": "total changes in employment", "mfg": "manufacturing", "con": "construction",
        "wr": "wholesale & retail trade", "ts": "transportation & storage", "af": "accommodation & food services",
        "ic": "information & communications", "fi": "financial & insurance services", "re": "real estate services",
        "prof": "professional services", "adm": "administrative & support services", "csp": "other services industries",
        "svc": "services producing industries", "wt": "wholesale trade", "rt": "retail trade", "acc": "accommodation",
        "fnb": "food & beverage services", "pad": "public administration & defence", "edu": "education",
        "hss": "health & social services", "aer": "arts, entertainment & recreation", "oth": "other services - others"}
# retrenched employees by industry (M183911), quarterly, persons (her request 15 Dec 2026: retrenchments beside employment
# change in the sector range chart); MOM combines public administration with education ("pae")
RETQ = {"tot": "total", "mfg": "manufacturing", "con": "construction", "svc": "services",
        "wt": "wholesale trade", "rt": "retail trade", "ts": "transportation and storage",
        "af": "accommodation and food services", "acc": "accommodation", "fnb": "food & beverage services",
        "ic": "information and communications", "fi": "financial and insurance services", "re": "real estate services",
        "prof": "professional services", "adm": "administrative and support services",
        "csp": "community, social and personal services", "pae": "public administration & education",
        "hss": "health & social services", "aer": "arts, entertainment & recreation",
        "oth": "other community, social & personal services"}
# sectors in the employment contribution chart (her choice 15 Dec 2026: top three, manufacturing, rest = total less these)
EMPC = {"tot": "total changes in employment", "mfg": "manufacturing", "con": "construction",
        "adm": "administrative & support services", "csp": "other services industries"}
# compensation of employees rows (M016011) by (sector, part); wage parts as MOM splits them
COE = {("tot", ""): "total", ("mfg", ""): "manufacturing", ("con", ""): "construction",
       ("wr", "wholesale"): "wholesale trade", ("wr", "retail"): "retail trade", ("ts", ""): "transportation & storage",
       ("af", "accommodation"): "accommodation", ("af", "fnb"): "food & beverage services",
       ("ic", ""): "information & communications", ("fi", ""): "finance & insurance", ("re", ""): "real estate",
       ("prof", ""): "professional services", ("adm", ""): "administrative & support services",
       ("csp", ""): "other services industries"}
# parts of community, social & personal services (her request, 15 Dec 2026): GVA and productivity as published; MOM
# publishes employment changes for them, not levels (M183901, persons, annual, as published: measure emp_chg)
SUBS = {
    "csp_pad": "public administration & defence", "csp_edu": "education", "csp_hss": "health & social services",
    "csp_aer": "arts, entertainment & recreation", "csp_oth": "other services - others",
}
# MOM total wage change incl. employer CPF, all industries, %: nominal 1998-2025 from MOM's table mrsd_16_Total_wage_change.xlsx
# (she attached it 15 Dec 2026; row "Total (Including Employer CPF)", sheets SSIC2000 1998-1999, SSIC2015 2000, SSIC2020
# 2001-2025), real (deflated by MOM with CPI all items) 2009-2025 as published on MOM's StatShare (chart "Total Wage Change", wage-change-and-bonus-quantum, read 15 Dec 2026;
# the same figures as the Report on Wage Practices 2025, Chart A1, for 2015-2025). data.gov.sg's industry table has no
# total. Typed in; update each May. Real is stored as sector tot, measure wage_real (her request 15 Dec 2026).
WAGE_TOTAL = {1998: -0.4, 1999: -5.8, 2000: 8.1, 2001: 5.2, 2002: 0.0, 2003: 0.8, 2004: 1.6, 2005: 4.3, 2006: 4.5,
              2007: 6.6, 2008: 4.9, 2009: -0.4, 2010: 5.7, 2011: 6.1, 2012: 4.2, 2013: 5.3, 2014: 4.9, 2015: 4.9, 2016: 3.1, 2017: 3.8,
              2018: 4.6, 2019: 3.9, 2020: 1.2, 2021: 3.9, 2022: 6.5, 2023: 5.2, 2024: 5.6, 2025: 4.9}
WAGE_TOTAL_REAL = {2009: -1.0, 2010: 2.9, 2011: 0.8, 2012: -0.4, 2013: 2.9, 2014: 3.9, 2015: 5.4, 2016: 3.6, 2017: 3.2,
                   2018: 4.2, 2019: 3.3, 2020: 1.4, 2021: 1.6, 2022: 0.4, 2023: 0.4, 2024: 3.2, 2025: 4.0}
# MOM ind2 (normalised: lower case, single spaces) -> (sector, part)
WAGE_IND = {
    "manufacturing": ("mfg", ""), "construction": ("con", ""), "wholesale trade": ("wr", "wholesale"),
    "retail trade": ("wr", "retail"), "transport and storage": ("ts", ""), "accommodation": ("af", "accommodation"),
    "food beverage services": ("af", "fnb"), "information and communications": ("ic", ""),
    "financial and insurance services": ("fi", ""), "real estate services": ("re", ""),
    "professional services": ("prof", ""), "administrative and support services": ("adm", ""),
    "community social and personal services": ("csp", ""),
}

# MOM total wage change incl. employer CPF by industry, %, for a year data.gov.sg does not have yet (her request, 15 Dec
# 2026), as published on MOM's StatShare (Total Wage Change, Industry breakdown, read 15 Dec 2026; it gives finance &
# insurance 6.0 and retail 4.2 for 2025); data.gov.sg's own figures replace these once posted.
REPORT = {"year": 2025, "url": "https://eservices.mom.gov.sg/statshare (Total Wage Change, by industry)",
          "values": {("mfg", ""): 4.1, ("con", ""): 4.0, ("wr", "wholesale"): 4.4, ("wr", "retail"): 4.2, ("ts", ""): 4.9,
                     ("af", "accommodation"): 3.9, ("af", "fnb"): 3.9, ("ic", ""): 4.7, ("fi", ""): 6.0, ("re", ""): 5.3,
                     ("prof", ""): 5.1, ("adm", ""): 7.5, ("csp", ""): 5.0}}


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


def _wages(url=WAGES):
    err = None
    for i in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90) as r:
                return json.loads(r.read().decode("utf-8"))["result"]["records"]
        except Exception as e:  # noqa: BLE001
            err = e
            time.sleep(3 * (i + 1))
    raise RuntimeError(f"data.gov.sg request failed: {err!r}")


def update(**_):
    OUT.mkdir(parents=True, exist_ok=True)
    state = read_json(OUT / "release.json", {}) or {}
    g, p, e, ec = (_annual(singstat.table(t), t) for t in ("M015721", "M015771", "M182841", "M183901"))
    recs = _wages()
    rows, errors = [], []
    for k, (gt, pt, et) in SECTORS.items():
        for meas, src, txt in (("gva_real", g, gt), ("prod_yoy", p, pt), ("emp", e, et)):
            if txt is None:     # overall employment: sum of the four sector rows, years where all four are published
                parts = [e.get(x) or {} for x in EMP_PARTS]
                d = {y: round(sum(q[y] for q in parts), 1) for y in parts[0] if all(y in q for q in parts)}
            else:
                d = src.get(txt)
            if not d:
                errors.append(f"{k}: no row '{txt}' for {meas}")
                continue
            rows += [{"date": f"{y}-01-01", "sector": k, "part": "", "measure": meas, "value": v} for y, v in sorted(d.items())]
    # employment change by sector for the contribution chart (her request, 15 Dec 2026): annual M183901 and quarterly
    # M183891, persons, as published (industry rows from 2017)
    q = {_norm(r["rowText"]): r["columns"] for r in singstat.table("M183891")["rows"]}
    for k, txt in EMPQ.items():
        cols = q.get(txt)
        if not cols:
            errors.append(f"{k}: no row '{txt}' in M183891")
            continue
        for c in cols:
            key, v = c.get("key", ""), c.get("value")
            try:
                y, n, v = int(key[:4]), int(key.split()[1][0]), float(str(v).replace(",", ""))
            except (TypeError, ValueError, IndexError):
                continue
            rows.append({"date": f"{y}-{3 * n - 2:02d}-01", "sector": k, "part": "", "measure": "emp_chg_q", "value": v})
    # retrenchments by industry (M183911), persons, as published; the first row of each name (industry rows only)
    rq = {}
    for r in singstat.table("M183911")["rows"]:
        rq.setdefault(_norm(r["rowText"]), r["columns"])
    for k, txt in RETQ.items():
        cols = rq.get(txt)
        if not cols:
            errors.append(f"{k}: no row '{txt}' in M183911")
            continue
        for c in cols:
            key, v = c.get("key", ""), c.get("value")
            try:
                y, n, v = int(key[:4]), int(key.split()[1][0]), float(str(v).replace(",", ""))
            except (TypeError, ValueError, IndexError):
                continue
            rows.append({"date": f"{y}-{3 * n - 2:02d}-01", "sector": k, "part": "", "measure": "ret_q", "value": v})
    # annual retrenchments (MOM via data.gov.sg), the total and the industries named as in RETQ
    try:
        names, odd = {v: k for k, v in RETQ.items()}, set()
        for r in _wages(RETA):
            ind, y, v = _norm(r.get("industry")), r.get("year"), str(r.get("retrench") or "").replace(",", "")
            try:
                y, v = int(y), float(v)
            except (TypeError, ValueError):
                continue
            k = names.get(ind)
            if not k:
                odd.add(ind)
                continue
            rows.append({"date": f"{y}-01-01", "sector": k, "part": "", "measure": "ret_a", "value": v})
        recs = _wages(RETA)
        print("annual retrenchments sample:", [r for r in recs if _norm(r.get("industry")) in ("total", "manufacturing")][-4:], len(recs))
        if not any(r["measure"] == "ret_a" and r["sector"] == "tot" for r in rows):
            errors.append("annual retrenchments: no total row on data.gov.sg")
        if odd:
            print("annual retrenchments: industries not mapped:", "; ".join(sorted(odd)))
    except RuntimeError as e:
        errors.append(f"annual retrenchments: {e}")
    for k, txt in EMPC.items():
        d = ec.get(txt)
        if not d:
            errors.append(f"{k}: no row '{txt}' in M183901")
        else:
            rows += [{"date": f"{y}-01-01", "sector": k, "part": "", "measure": "emp_chg", "value": v} for y, v in sorted(d.items())]
    # compensation of employees by industry, current prices, annual, S$ million (M016011), as published: the weights for
    # the contribution to real wage growth chart (her choice 15 Dec 2026: wage-bill shares)
    coe = _annual(singstat.table("M016011"), "M016011")
    for (k, part), txt in COE.items():
        d = coe.get(txt)
        if not d:
            errors.append(f"{k} {part}: no row '{txt}' in M016011")
            continue
        rows += [{"date": f"{y}-01-01", "sector": k, "part": part, "measure": "coe", "value": v} for y, v in sorted(d.items())]
    for k, txt in SUBS.items():
        for meas, src in (("gva_real", g), ("prod_yoy", p), ("emp_chg", ec)):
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
    # MOM's own files (her approval 15 Dec 2026), read each run so that revisions come in; the typed copies in this file
    # (WAGE_TOTAL, WAGE_TOTAL_REAL, REPORT, median_income.csv) are used only when MOM cannot be reached
    try:
        mlinks = mom.links()
    except Exception as e:  # noqa: BLE001
        mlinks = {}
        warnings.append(f"MOM income tables page not read ({e!r}); kept copies used")
    total, raw16 = None, None
    if "mrsd_16_Total_wage_change.xlsx" in mlinks:
        try:
            raw16 = mom._get(mlinks["mrsd_16_Total_wage_change.xlsx"])
            total = mom.total_wage(raw16) or None
        except Exception as e:  # noqa: BLE001
            warnings.append(f"MOM total wage change file not read ({e!r})")
    # total wage change EXCLUDING employer CPF, overall and by industry (MOM's industry rows exclude CPF), 2001-, for the
    # wage range chart (her request 15 Dec 2026): measure wage_x; the kept copy of the file is used if MOM is not read
    if raw16 is None:
        raw16 = Path(__file__).with_name("mrsd_16_Total_wage_change.xlsx").read_bytes()
        warnings.append("industry wage change (excl. CPF): kept copy of mrsd_16 used")
    rows += [{"date": f"{y}-01-01", "sector": k, "part": "", "measure": "wage_x", "value": v} for y, k, v in mom.industry_wage(raw16)]
    if not total:
        total = WAGE_TOTAL
        warnings.append("total wage change: typed copy (WAGE_TOTAL) used, MOM file not read")
    for y, v in total.items():
        wage[(("tot", ""), y)] = v
    try:
        real, ss_ind = mom.statshare()
    except Exception as e:  # noqa: BLE001
        real, ss_ind = {}, {}
        warnings.append(f"MOM StatShare not read ({e!r}); typed copies used")
    if not real:
        real = WAGE_TOTAL_REAL
    rows += [{"date": f"{y}-01-01", "sector": "tot", "part": "", "measure": "wage_real", "value": v} for y, v in sorted(real.items())]
    if not ss_ind:
        ss_ind = {(m, REPORT["year"]): v for m, v in REPORT["values"].items()}
    # industry years StatShare has and data.gov.sg does not yet (data.gov.sg first; a year is filled only when
    # data.gov.sg has no industry figure for it at all)
    dg_years = {y for (m, y) in wage if m[0] != "tot"}
    added = sorted({y for (m, y) in ss_ind if y not in dg_years})
    for (m, y), v in ss_ind.items():
        if y in added:
            wage[(m, y)] = v
    if added:
        warnings.append(f"wage change by industry {added}: from MOM StatShare, not yet on data.gov.sg")
    rows += [{"date": f"{y}-01-01", "sector": m[0], "part": m[1], "measure": "wage_nominal", "value": v} for (m, y), v in wage.items()]
    # median gross monthly income from employment incl. employer CPF, full-time employed residents, by industry, June
    # (MOM Comprehensive Labour Force Survey, table mrsd_50_Res_Ind_income.xlsx, sheet "Incl CPF", as published). MOM
    # hosts the file on a site the pipeline does not reach, so it is kept here (median_income.csv, from the file she
    # attached on 15 Dec 2026, 2001-2025) and replaced by hand after MOM's January release. Community, social & personal
    # services has no combined median: its parts are kept (pubedu, health, arts, other).
    med = None
    if "mrsd_50_Res_Ind_income.xlsx" in mlinks:
        try:
            med = mom.median_income(mom._get(mlinks["mrsd_50_Res_Ind_income.xlsx"])) or None
        except Exception as e:  # noqa: BLE001
            warnings.append(f"MOM median income file not read ({e!r})")
    if med:
        rows += [{"date": f"{y}-01-01", "sector": sec, "part": part, "measure": "median_income", "value": v} for y, sec, part, v in med]
    else:
        warnings.append("median income: kept copy (median_income.csv) used, MOM file not read")
        with open(Path(__file__).with_name("median_income.csv"), newline="") as f:
            rows += [{**r, "value": float(r["value"])} for r in csv.DictReader(f)]
    unmapped = sorted({f"{_norm(r.get('ind1'))}|{_norm(r.get('ind2'))}" for r in recs if not WAGE_IND.get(_norm(r.get("ind2")))})
    if unmapped:
        warnings.append("wage change: data.gov.sg rows not used: " + "; ".join(unmapped))
    missing = set(WAGE_IND.values()) - seen
    if missing:
        errors.append(f"wage change: no data for {sorted(missing)}")
    if errors:
        raise CheckFailed(errors)
    momsrc = [w for w in warnings if "MOM" in w and ("not read" in w or "copy" in w)]
    print("   MOM sources:", "read (income tables page, mrsd_16, mrsd_50, StatShare)" if not momsrc else "; ".join(momsrc))
    rows.sort(key=lambda r: (r["measure"], r["sector"], r["part"], r["date"]))
    stamp = hashlib.sha256(json.dumps(rows, sort_keys=True).encode()).hexdigest()[:16]
    if stamp == state.get("fingerprint"):
        return {"updated": False, "code": state.get("code"), "summary": f"no change ({state.get('label')})"}
    ly = {m: max(r["date"][:4] for r in rows if r["measure"] == m) for m in ("gva_real", "prod_yoy", "emp", "wage_nominal")}
    with open(OUT / "sg_labour.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["date", "sector", "part", "measure", "value"], lineterminator="\n")
        w.writeheader()
        w.writerows(rows)
    lq = max(r["date"] for r in rows if r["measure"] == "emp_chg_q")
    code = "L" + "-".join(ly[m] for m in ("gva_real", "emp", "wage_nominal")) + f"-Q{lq[:4]}{(int(lq[5:7]) + 2) // 3}"
    label = f"GVA and employment to {ly['gva_real']}, productivity to {ly['prod_yoy']}, wage change to {ly['wage_nominal']}"
    write_release(OUT, {"code": code, "label": label, "table": "SingStat M015721, M015771, M182841, M183901, M183891, M183911, M016011; MOM via data.gov.sg, MOM StatShare and MOM income tables"},
                  warnings, len(rows), {"fingerprint": stamp})
    return {"updated": True, "code": code, "summary": f"{label}: {len(rows)} rows"}
