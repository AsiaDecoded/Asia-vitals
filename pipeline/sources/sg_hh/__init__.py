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
  MOM mrsd_82_monthly_sa_ur_line.csv (unemployment tables page): unemployment rate, monthly, SA, overall/resident/citizen.
  MOM mrsd_31_Res_LTU.xlsx: resident long-term unemployment rate (at least 25 weeks), annual average.
  MOM Labour Force in Singapore report, Section E table E12: resident time-related under-employment rate, June.
  MOM mrsd_39 (employment tables page): annual employment change by residential status, '000.
  MOM mrsd_71 (retrenchment tables page): retrenchments by residential status, annual, number and incidence.
  MOM mrsd_43 (income tables page): income from employment incl. employer CPF of full-time employed residents, P50, P20.
  MOM mrsd_30 (employment tables page): resident employment rate by age, June.
  M016071 share of income components of GDP at current prices, annual (%): compensation of employees, gross operating surplus, taxes less subsidies.
  MOM mrsd_22 (stats.mom.gov.sg hours worked tables page): average weekly total paid hours worked per employee, all
    industries, quarterly (her request 15 Dec 2026): series hours.
  17920 average annual government transfers per household member among resident households by type of dwelling
    (S$ a year; Key Household Income Trends; rows are years, columns dwelling types): series tr_<dwelling>.

C030001 government transfers per household member by transfer type, 2015-2025 (series trt_reg, trt_adhoc, trt_kind).
C030026 average monthly household market income per household member by income source and deciles, 2015-2025 (hi_*).

Output data/sg/hh/sg_hh.csv: date (first month of the period; YYYY-01-01 for annual), series, value.
"""
import csv
import datetime
import hashlib
import json
import re
import urllib.parse

from core import singstat
from core.common import DATA, CheckFailed, read_json, write_release

NAME = "sg_hh"
DESCRIPTION = "Singapore unemployment, earnings, household income, saving and borrowing"
OUT = DATA / "sg" / "hh"

# series key: (table, row text, lower case, exact)
SERIES = {
    # shares of income components of GDP at current prices, %, annual, as published (DOS M016071; her request 16 Dec 2026)
    "gdpi_coe": ("M016071", "compensation of employees"),
    "gdpi_gos": ("M016071", "gross operating surplus"),
    "gdpi_tax": ("M016071", "taxes less subsidies on production & on imports"),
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


# Real change in gross monthly income from employment (incl. employer CPF) of full-time employed residents, %, from MOM's
# Labour Force in Singapore advance release (27 Nov 2026), for the year before MOM's tables (mrsd_43) carry its level:
# median (P50) and 20th percentile (P20). Typed in from the release (her request 16 Dec 2026); the page uses these only
# for years with no mrsd_43 level. Add the next year's from its advance release each November.
INCOME_ADVANCE = {2026: {"inc_p50_real_adv": 2.2, "inc_p20_real_adv": 1.3}}
# Levels from the same release (report PDF, section 5.1), S$, incl. employer CPF (her request 16 Dec 2026): written as
# inc_p50_lv / inc_p20_lv only while mrsd_43 has no level for that year, so the table replaces them once it carries it.
INCOME_ADVANCE_LV = {2026: {"inc_p50_lv": 6021.0, "inc_p20_lv": 3270.0}}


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
    rows += [{"date": f"{y}-01-01", "series": k, "value": v} for y, d in INCOME_ADVANCE.items() for k, v in d.items()]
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
    # average weekly total paid hours worked per employee, all industries, quarterly, as published (MOM table mrsd_22 on
    # the hours worked tables page; data.gov.sg's copy has no total row)
    try:
        from sources.sg_labour import mom
        hl = mom.links(mom.PAGE_HRS)
        k22 = next(k for k in hl if k.startswith("mrsd_22"))
        ph = mom.paid_hours(mom._get(hl[k22]))
        if len(ph) < 40:
            errors.append(f"mrsd_22: {len(ph)} quarters of paid hours read")
        rows += [{"date": d, "series": "hours", "value": v} for d, v in sorted(ph.items())]
    except Exception as e:  # noqa: BLE001
        errors.append(f"MOM paid hours not read: {e!r}")
    # unemployment, monthly, seasonally adjusted: overall, residents and citizens, as published (MOM mrsd_82, from April
    # 2020); resident long-term unemployment rate (unemployed at least 25 weeks), annual average (mrsd_31, from 1992);
    # resident time-related under-employment rate, June (Labour Force in Singapore report, table E12, from 2015). Her
    # request, 16 Dec 2026 (Labour tab, new chart next to Chart 1).
    try:
        from sources.sg_labour import mom
        ul = mom.links(mom.PAGE_UR)
        n0 = len(rows)
        rows += [{"date": d, "series": k, "value": v} for k, d, v in mom.monthly_ur(mom._get(ul["mrsd_82_monthly_sa_ur_line.csv"]))]
        if len(rows) - n0 < 60:
            errors.append(f"mrsd_82: {len(rows) - n0} monthly unemployment values read")
        ltu = mom.ltu_rate(mom._get(ul["mrsd_31_Res_LTU.xlsx"]))
        if len(ltu) < 25:
            errors.append(f"mrsd_31: {len(ltu)} years of long-term unemployment read")
        rows += [{"date": f"{y}-07-01", "series": "ltu", "value": v} for y, v in sorted(ltu.items())]
        ue = {}
        for y in range(datetime.date.today().year, datetime.date.today().year - 3, -1):
            try:
                ll = mom.links(mom.PAGE_LFR.format(year=y))
            except Exception:  # noqa: BLE001
                continue
            ke = next((k for k in ll if "SectionE" in k), None)
            if ke:
                ue = mom.underemployment(mom._get(ll[ke]))
                if ue:
                    break
        if len(ue) < 10:
            errors.append(f"Labour Force report table E12: {len(ue)} years of under-employment read")
        rows += [{"date": f"{y}-06-01", "series": "ue", "value": v} for y, v in sorted(ue.items())]
    except Exception as e:  # noqa: BLE001
        errors.append(f"MOM unemployment, long-term unemployment or under-employment not read: {e!r}")
    # annual employment change by residential status, '000 (MOM mrsd_39, "Overall" block: Resident, Non-Resident incl.
    # migrant domestic workers, which add to the total), from 1991, as published (her request 16 Dec 2026). MOM publishes
    # no quarterly series of the split (only figures in the Labour Market Report text).
    try:
        from sources.sg_labour import mom
        el = mom.links(mom.PAGE_EMP)
        k39 = next(k for k in el if k.startswith("mrsd_39") and k.endswith(".xlsx"))
        rs = mom.emp_by_residence(mom._get(el[k39]))
        for k in ("emp_res_a", "emp_nres_a"):
            if len(rs.get(k, {})) < 30:
                errors.append(f"mrsd_39: {len(rs.get(k, {}))} years of {k}")
            rows += [{"date": f"{y}-01-01", "series": k, "value": v} for y, v in sorted(rs.get(k, {}).items())]
    except Exception as e:  # noqa: BLE001
        errors.append(f"MOM employment change by residential status not read: {e!r}")
    # retrenchments by residential status, annual, number and incidence (per 1,000 employees): total, residents,
    # non-residents (MOM mrsd_71, from 2007, as published; her request 16 Dec 2026)
    try:
        from sources.sg_labour import mom
        rl = mom.links(mom.PAGE_RET)
        k71 = next(k for k in rl if k.startswith("mrsd_71") and k.endswith(".xlsx"))
        rr = mom.retrench_by_residence(mom._get(rl[k71]))
        for k in ("ret_tot_n", "ret_res_n", "ret_nres_n", "ret_tot_i", "ret_res_i", "ret_nres_i"):
            if len(rr.get(k, {})) < 15:
                errors.append(f"mrsd_71: {len(rr.get(k, {}))} years of {k}")
            rows += [{"date": f"{y}-01-01", "series": k, "value": v} for y, v in sorted(rr.get(k, {}).items())]
    except Exception as e:  # noqa: BLE001
        errors.append(f"MOM retrenchment by residential status not read: {e!r}")
    # gross monthly income from employment incl. employer CPF of full-time employed residents, June, S$, at the median
    # (P50) and 20th percentile (P20), as published (MOM mrsd_43, from 1996; her request 16 Dec 2026). MOM's table gives
    # real change only as multi-year averages, so annual real growth is calculated on the page.
    try:
        from sources.sg_labour import mom
        il = mom.links(mom.PAGE)
        k43 = next(k for k in il if k.startswith("mrsd_43") and k.endswith(".xlsx"))
        inc = mom.income_pct(mom._get(il[k43]))
        for k in ("inc_p50_lv", "inc_p20_lv"):
            if len(inc.get(k, {})) < 25:
                errors.append(f"mrsd_43: {len(inc.get(k, {}))} years of {k}")
            rows += [{"date": f"{y}-01-01", "series": k, "value": v} for y, v in sorted(inc.get(k, {}).items())]
            for y, d in INCOME_ADVANCE_LV.items():
                if k in d and y not in inc.get(k, {}):
                    rows.append({"date": f"{y}-01-01", "series": k, "value": d[k]})
    except Exception as e:  # noqa: BLE001
        errors.append(f"MOM income percentiles not read: {e!r}")
    # median gross monthly income from employment incl. employer CPF of all employed residents (full-time and
    # part-time), June, S$, as published (MOM mrsd_32, from 1996; her request 16 Dec 2026)
    try:
        from sources.sg_labour import mom
        il = mom.links(mom.PAGE)
        k32 = next(k for k in il if k.startswith("mrsd_32") and k.endswith(".xlsx"))
        ma = mom.median_all(mom._get(il[k32]))
        if len(ma) < 25:
            errors.append(f"mrsd_32: {len(ma)} years of inc_all_lv")
        rows += [{"date": f"{y}-01-01", "series": "inc_all_lv", "value": v} for y, v in sorted(ma.items())]
    except Exception as e:  # noqa: BLE001
        errors.append(f"MOM median income of all employed residents not read: {e!r}")
    # resident employment rate by age, June, % (MOM mrsd_30, from 1991; her request 16 Dec 2026)
    try:
        from sources.sg_labour import mom
        el = mom.links(mom.PAGE_EMP)
        k30 = next(k for k in el if k.startswith("mrsd_30") and k.endswith(".xlsx"))
        er = mom.emp_rate(mom._get(el[k30]))
        for k in ("er_tot", "er_2564", "er_1524", "er_65"):
            if len(er.get(k, {})) < 25:
                errors.append(f"mrsd_30: {len(er.get(k, {}))} years of {k}")
        rows += [{"date": f"{y}-01-01", "series": k, "value": v} for k, d in er.items() for y, v in sorted(d.items())]
    except Exception as e:  # noqa: BLE001
        errors.append(f"MOM employment rate not read: {e!r}")
    # government transfers per household member by transfer type, S$ a year, resident households (SingStat C030001,
    # 2015-2025, as published; her request 16 Dec 2026): regular, ad-hoc, in-kind
    try:
        dd = singstat._get(f"{singstat.BASE}/tabledata/C030001?limit=5000").get("Data") or {}
        kmap = {"regular": "trt_reg", "ad-hoc": "trt_adhoc", "transfers in-kind": "trt_kind"}
        n0 = len(rows)
        for r in dd.get("row") or []:
            y = str(r.get("rowText", "")).strip()[:4]
            if not y.isdigit():
                continue
            for col in r.get("columns") or []:
                lab = _norm(col.get("key")).lower()
                k = next((v for kk, v in kmap.items() if lab.startswith(kk)), None)
                try:
                    if k:
                        rows.append({"date": f"{y}-01-01", "series": k, "value": float(str(col.get("value")).replace(",", ""))})
                except (TypeError, ValueError):
                    continue
        if len(rows) - n0 < 30:
            errors.append(f"C030001: {len(rows) - n0} transfer-type values read")
    except Exception as e:  # noqa: BLE001
        errors.append(f"SingStat C030001 (transfers by type) not read: {e!r}")
    # average monthly household market income per household member by income source, all resident households and
    # deciles, S$ (SingStat C030026, 2015-2025, as published; her request 16 Dec 2026): hi_<src>_<group>, src tot (total
    # market income), emp (employment), inv (investment), rent, oth; group tot or d1..d10
    try:
        dd = singstat._get(f"{singstat.BASE}/tabledata/C030026?limit=5000").get("Data") or {}
        smap = {"total": "tot", "employment income": "emp", "investment income": "inv", "rental income": "rent", "other income": "oth"}
        n0 = len(rows)
        for r in dd.get("row") or []:
            src = smap.get(_norm(r.get("rowText")).lower())
            if not src:
                continue
            for yc in r.get("columns") or []:
                y = str(yc.get("key", "")).strip()[:4]
                if not y.isdigit():
                    continue
                for gc in yc.get("columns") or []:
                    g = _norm(gc.get("key")).lower()
                    m = re.match(r"(\d+)(st|nd|rd|th) decile", g)
                    grp = "tot" if g == "total" else (f"d{m.group(1)}" if m else None)
                    try:
                        if grp:
                            rows.append({"date": f"{y}-01-01", "series": f"hi_{src}_{grp}", "value": float(str(gc.get("value")).replace(",", ""))})
                    except (TypeError, ValueError):
                        continue
        if len(rows) - n0 < 300:
            errors.append(f"C030026: {len(rows) - n0} income-source values read")
    except Exception as e:  # noqa: BLE001
        errors.append(f"SingStat C030026 (market income by source) not read: {e!r}")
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
