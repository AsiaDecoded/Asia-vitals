"""Singapore labour market and household charts (Labour tab, asked for 15 Dec 2026): unemployment, average earnings,
household market income, personal saving and household borrowing, as published.

Downloaded here (SingStat Table Builder):
  M182342 unemployment rate, end of quarter, seasonally adjusted: total, resident, citizen (%).
  M182941 average monthly nominal earnings per employee, overall economy, annual (S$; MOM, from CPF data).
  M182581 change in average monthly nominal earnings per employee on a year earlier, annual (%).
  M810871 key indicators on household market income among resident households, annual: median monthly household
    market income, per household and per household member (S$), and their real changes (%).
  M016082 personal disposable income at current prices, quarterly, seasonally adjusted: personal disposable income
    and personal saving (S$ million), personal saving rate (%).
  M700981 household sector balance sheet, end of quarter (S$ million): liabilities, mortgage loans, personal loans
    (motor vehicle, credit/charge cards, others).
  M182201 resident labour force participation rate, end June, annual, %: total and ages 15-24, 25-64, 65 & over (the
    first block of the table, both sexes).
  M183741 / M183761 unit labour cost index of the overall economy (2015 = 100), quarterly and annual.
  M015701 / M015691 value added per worker in chained 2015 dollars, whole economy, quarterly: change on a year earlier
    (%) and level.
  MOM mrsd_36_JVUEMP.xlsx (stats.mom.gov.sg job vacancy tables page): job vacancy to unemployed person ratio, SA.
  MOM average weekly total paid hours worked per employee, quarterly (data.gov.sg d_357028a04b32f526d0ce43b162fa8e23;
    her request 15 Dec 2026): series hours (all industries).
  17920 average annual government transfers per household member among resident households by type of dwelling
    (S$ a year; Key Household Income Trends; rows are years, columns dwelling types): series tr_<dwelling>.

Kept here: TRANSFER_TYPES, transfers per household member by type (Key Household Income Trends 2025, Chart 7).

Output data/sg/hh/sg_hh.csv: date (first month of the period; YYYY-01-01 for annual), series, value.
"""
import csv
import hashlib
import json

from core import singstat
from core.common import DATA, CheckFailed, read_json, write_release

NAME = "sg_hh"
DESCRIPTION = "Singapore unemployment, earnings, household income, saving and borrowing"
OUT = DATA / "sg" / "hh"

# series key: (table, row text, lower case, exact)
SERIES = {
    "ur_tot": ("M182342", "total unemployment rate, (sa)"),
    "ur_res": ("M182342", "resident unemployment rate, (sa)"),
    "ur_cit": ("M182342", "citizen unemployment rate, (sa)"),
    "earn": ("M182941", "overall economy"),
    "earn_yoy": ("M182581", "overall economy"),
    "inc_med": ("M810871", "median monthly household market income"),
    "inc_med_real": ("M810871", "real change in median monthly household market income"),
    "inc_pm": ("M810871", "median monthly household market income per household member"),
    "inc_pm_real": ("M810871", "real change in median monthly household market income per household member"),
    "pdi": ("M016082", "personal disposable income (nominal)"),
    "saving": ("M016082", "personal saving"),
    "saving_rate": ("M016082", "personal saving rate"),
    "lfpr_tot": ("M182201", "total resident participation rate"),
    "lfpr_1524": ("M182201", "15 - 24 years"),
    "lfpr_2564": ("M182201", "25 - 64 years"),
    "lfpr_65": ("M182201", "65 years & over"),
    "ulc_q": ("M183741", "unit labour cost of overall economy"),
    "ulc_a": ("M183761", "unit labour cost of overall economy"),
    "prod_q": ("M015701", "total (based on gdp in chained (2015) dollars)"),
    "prod_q_lv": ("M015691", "total (based on gdp in chained (2015) dollars)"),
    "liab": ("M700981", "liabilities"),
    "mortgage": ("M700981", "mortgage loans"),
    "personal": ("M700981", "personal loans"),
}


def _norm(t):
    return " ".join((t or "").lower().split())


def _date(key):
    k = str(key).strip()
    if len(k) == 4 and k.isdigit():
        return f"{k}-01-01"
    y, q = k.split()
    return f"{int(y)}-{3 * int(q[0]) - 2:02d}-01"


# 17920 column (lower case, footnote marks dropped) -> series
DWELL = {"total": "tr_tot", "hdb 1- & 2- room flats": "tr_h12", "hdb 3-room flats": "tr_h3", "hdb 4-room flats": "tr_h4",
         "hdb 5-room & executive flats": "tr_h5", "condominiums & other apartments": "tr_condo", "landed properties": "tr_landed"}


def _transfers(errors):
    d = (singstat._get(f"{singstat.BASE}/tabledata/17920?limit=5000").get("Data") or {}).get("row") or []
    out = []
    for r in d:
        y = str(r.get("rowText", "")).strip()
        if not (len(y) == 4 and y.isdigit()):
            continue
        for c in r.get("columns") or []:
            k = _norm(str(c.get("key", "")).split("/")[0].rstrip("0123456789"))
            if k in DWELL:
                try:
                    out.append({"date": f"{y}-01-01", "series": DWELL[k], "value": float(str(c["value"]).replace(",", ""))})
                except (TypeError, ValueError):
                    pass
    got = {r["series"] for r in out}
    errors += [f"17920: no column for {v}" for v in DWELL.values() if v not in got]
    return out


# Government transfers per household member by type, S$ a year (her request, 15 Dec 2026): SingStat publishes the
# split only in Key Household Income Trends 2025 (Occasional Paper, Chart 7; pp-s32), for 2024 and 2025, not in Table
# Builder. Typed in from the paper; update by hand from the next edition (February).
TRANSFER_TYPES = {
    "trt_reg": {2024: 1653, 2025: 1891},    # regular government contributions
    "trt_adhoc": {2024: 1861, 2025: 964},   # ad-hoc government contributions
    "trt_kind": {2024: 4211, 2025: 4445},   # transfers in-kind
}


def update(**_):
    OUT.mkdir(parents=True, exist_ok=True)
    state = read_json(OUT / "release.json", {}) or {}
    tables = {t: {} for t in {t for t, _ in SERIES.values()}}
    for t in tables:
        for r in singstat.table(t)["rows"]:
            tables[t].setdefault(_norm(r["rowText"]), r["columns"])
    rows, errors = [], []
    for k, (t, txt) in SERIES.items():
        cols = tables[t].get(txt)
        if not cols:
            errors.append(f"{k}: no row '{txt}' in {t}")
            continue
        for c in cols:
            try:
                v = float(str(c.get("value")).replace(",", ""))
                rows.append({"date": _date(c.get("key")), "series": k, "value": v})
            except (TypeError, ValueError, IndexError):
                continue
    rows += _transfers(errors)
    # job vacancy to unemployed person ratio, SA (MOM mrsd_36_JVUEMP.xlsx, as published; her approval of MOM's file host,
    # 15 Dec 2026): quarterly (vu) and annual average (vu_a)
    try:
        from sources.sg_labour import mom
        jl = mom.links(mom.PAGE_JV)
        vu = mom.vu_ratio(mom._get(jl["mrsd_36_JVUEMP.xlsx"]))
        if not vu:
            errors.append("mrsd_36: no job vacancy to unemployed ratio read")
        rows += [{"date": d, "series": k, "value": v} for k, d, v in vu]
    except Exception as e:  # noqa: BLE001
        errors.append(f"MOM job vacancy to unemployed ratio not read: {e!r}")
    # average weekly total paid hours worked per employee, quarterly, as published (MOM via data.gov.sg)
    try:
        import re
        from sources.sg_labour import _wages
        recs = _wages("https://data.gov.sg/api/action/datastore_search?resource_id=d_357028a04b32f526d0ce43b162fa8e23&limit=10000")
        names = sorted({_norm(r.get("industry")) for r in recs})
        print("paid hours industries:", "; ".join(names))
        tot = next((n for n in ("total", "overall", "all industries") if n in names), None)
        n = 0
        for r in recs:
            m = re.match(r"(\d{4})\D*Q?([1-4])", str(r.get("quarter", "")))
            if not m or _norm(r.get("industry")) != tot:
                continue
            try:
                v = float(str(r.get("total_paid_hours")).replace(",", ""))
            except (TypeError, ValueError):
                continue
            rows.append({"date": f"{m.group(1)}-{3 * int(m.group(2)) - 2:02d}-01", "series": "hours", "value": v}); n += 1
        if n < 40:
            errors.append(f"paid hours: {n} quarters read (total row {tot!r}; first record {recs[:1]})")
    except Exception as e:  # noqa: BLE001
        errors.append(f"MOM paid hours not read: {e!r}")
    rows += [{"date": f"{y}-01-01", "series": k, "value": float(v)} for k, d in TRANSFER_TYPES.items() for y, v in d.items()]
    if errors:
        raise CheckFailed(errors)
    rows.sort(key=lambda r: (r["series"], r["date"]))
    stamp = hashlib.sha256(json.dumps(rows, sort_keys=True).encode()).hexdigest()[:16]
    if stamp == state.get("fingerprint"):
        return {"updated": False, "code": state.get("code"), "summary": f"no change ({state.get('label')})"}
    last = {k: max(r["date"] for r in rows if r["series"] == k) for k in ("ur_tot", "inc_med", "saving_rate", "liab")}
    with open(OUT / "sg_hh.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["date", "series", "value"], lineterminator="\n")
        w.writeheader()
        w.writerows(rows)
    code = "H" + "-".join(last[k][:7] for k in ("ur_tot", "saving_rate", "liab")) + "-" + last["inc_med"][:4]
    label = (f"unemployment to {last['ur_tot'][:7]}, saving rate to {last['saving_rate'][:7]}, household balance sheet to "
             f"{last['liab'][:7]}, household income to {last['inc_med'][:4]}")
    write_release(OUT, {"code": code, "label": label, "table": "SingStat " + ", ".join(sorted(tables) + ["17920"])}, [], len(rows),
                  {"fingerprint": stamp})
    return {"updated": True, "code": code, "summary": f"{label}: {len(rows)} rows"}
