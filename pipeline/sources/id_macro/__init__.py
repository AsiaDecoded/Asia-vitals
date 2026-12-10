"""Indonesia macro table (State of the economy tab, asked for 9 Dec 2026): one long file of the headline macro
series, each at the frequency it is published, for the sparkline table.

Read from this repo's own files (their sources run first):
  GDP (BPS, quarterly; data/id/gdp/id_gdp.csv): real y/y as published for GDP (code 800), household consumption
    (100), government consumption (300), gross fixed capital formation (400), exports and imports of goods and
    services (600, 700) and of goods (610, 710); nominal GDP y/y CALCULATED from the published nominal level.
  Gross value added by industry (BPS, quarterly; data/id/gdp/id_gdp_industry.csv; asked for 10 Dec 2026): real y/y as
    published for gross value added at basic prices (code 99001), agriculture, forestry and fishing (11000), mining
    and quarrying (12000), manufacturing (13000) and construction (16000). Services y/y CALCULATED: the sum of the
    2010-price levels of the eleven industries G to R,S,T,U (17000 to 27000: wholesale and retail trade,
    transportation and storage, accommodation and food services, information and communication, financial and
    insurance services, real estate, business services, public administration, education, human health and social
    work, other services) against the same sum a year earlier. Electricity and gas (14000) and water supply (15000)
    are in gross value added but in none of the five rows.
  Goods exports (fob) and imports (cif), US$ (BPS customs data, monthly; data/id/trade/id_trade_dash.csv, series
    exports_total and imports_total; asked for 10 Dec 2026): y/y CALCULATED from the published monthly values (value
    against the same month a year earlier). id_trade_bps runs before this source.
  CPI y/y (BPS via SEKI; data/id/cpi/id_cpi.csv, series all) and core CPI y/y (BPS release;
    data/id/cpi_bps/id_cpi_bps.csv, series core, from Oct 2022), monthly, as published.
  Unemployment rate (BPS Sakernas; data/id/cons/id_cons_monthly.csv), survey months.
  Layoffs, persons a month (Ministry of Manpower, JKP; same file, from Jan 2025), as published, with its provisional
    mark; months marked very provisional are left out (asked for 10 Dec 2026).
  Policy rate (BIS; data/id/rate/id_policy_rate.csv): the rate on the last day of each month (latest month: latest day).
  General government balance, % of GDP (IMF WEO, annual; data/id/fiscal_imf/id_fiscal_imf.csv), actual years only.
  General government debt, % of GDP (data/id/debt/id_debt_gg.csv): year-ends and the latest quarter.
  JCI (data/id/jci/id_jci_daily.csv) and rupiah per US$ (data/id/fx/id_fx_daily.csv): last close of each month.
Downloaded here:
  Bank Indonesia SEKI V.1 (balance of payments summary, quarterly, US$ million): current account as % of GDP as
    published (memo row); goods balance, divided by GDP in US$ (CALCULATED: BPS nominal GDP / quarter-average rupiah
    rate, data/id/fx/id_fx_monthly.csv).
  Bank Indonesia SEKI VI.1 (external debt position, quarterly, US$ million): total, divided by the last four
    quarters' GDP in US$ (CALCULATED).
  Official reserve assets, monthly, US$ (Bank Indonesia's reserves template, via IMF IRFCL: IRFCLDT1_IRFCL65_USD).
  10-year government bond yield (Ministry of Finance, DJPPR daily benchmark quotations; data/id/djppr/
    id_yield_daily.csv, source id_sbn_djppr): last quote of each month.
  10-year US Treasury yield (US Treasury, daily par yield curve rates, the "10 Yr" column; one CSV per year from
    home.treasury.gov, no key; asked for 10 Dec 2026): kept in data/id/macro/id_ust10_daily.csv (date, y10), business
    days from 2 Jan 1990; each run downloads the years from the last stored day's year on (every year on the first
    run). Last quote of each month, as published. A failed download keeps the stored file and warns.

Output data/id/macro/id_macro.csv: indicator, label, unit, measure (yoy, pct, level), better (up, down, none), dec
(decimals shown), freq (M, Q, A), date (first month of the period for Q; December for A), value, status, source,
method (published / calculated).
"""
import csv
import hashlib
import json
import re
import time
import urllib.request

from core import seki
from core.common import DATA, RAW, CheckFailed, read_json, write_long, write_release

NAME = "id_macro"
DESCRIPTION = "Indonesia macro table: headline series at published frequency"
OUT = DATA / "id" / "macro"
RAWDIR = RAW / "id" / "macro"
UST = ("https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/"
       "{y}/all?type=daily_treasury_yield_curve&field_tdr_date_value={y}&page&_format=csv")
IRFCL = "https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.STA/IRFCL/+/IDN.IRFCLDT1_IRFCL65_USD.S1XS1311.M"

# key: (label, unit, measure, better, decimals)
META = {
    "gdp_nom": ("Nominal GDP", "% y/y", "yoy", "up", 1),
    "gdp": ("Real GDP", "% y/y", "yoy", "up", 1),
    "hh": ("Household consumption", "% y/y", "yoy", "up", 1),
    "gov": ("Government consumption", "% y/y", "yoy", "none", 1),
    "gfcf": ("Gross fixed capital formation", "% y/y", "yoy", "up", 1),
    "xgs": ("Exports of goods and services", "% y/y", "yoy", "up", 1),
    "mgs": ("Imports of goods and services", "% y/y", "yoy", "none", 1),
    "xg": ("Exports of goods", "% y/y", "yoy", "up", 1),
    "mg": ("Imports of goods", "% y/y", "yoy", "none", 1),
    "gva": ("Real gross value added", "% y/y", "yoy", "up", 1),
    "gva_agri": ("Agriculture, forestry and fishing", "% y/y", "yoy", "up", 1),
    "gva_mining": ("Mining and quarrying", "% y/y", "yoy", "up", 1),
    "gva_mfg": ("Manufacturing", "% y/y", "yoy", "up", 1),
    "gva_cons": ("Construction", "% y/y", "yoy", "up", 1),
    "gva_serv": ("Services", "% y/y", "yoy", "up", 1),
    "x_nom": ("Goods exports, US$", "% y/y", "yoy", "up", 1),
    "m_nom": ("Goods imports, US$", "% y/y", "yoy", "none", 1),
    "cpi": ("CPI", "% y/y", "yoy", "none", 2),
    "core": ("Core CPI", "% y/y", "yoy", "none", 2),
    "unemp": ("Unemployment rate", "%", "pct", "down", 2),
    "layoffs": ("Layoffs", "Persons", "level", "down", 0),
    "policy": ("Policy rate", "%", "pct", "none", 2),
    "gg_bal": ("General government balance", "% of GDP", "pct", "up", 1),
    "gg_debt": ("General government debt", "% of GDP", "pct", "down", 1),
    "tb": ("Goods trade balance", "% of GDP", "pct", "up", 1),
    "ca": ("Current account balance", "% of GDP", "pct", "up", 1),
    "reserves": ("FX reserves", "US$ bn", "level", "up", 1),
    "ext_debt": ("External debt", "% of GDP", "pct", "down", 1),
    "jci": ("Jakarta Composite Index", "Index", "level", "up", 0),
    "y10": ("10-year government bond yield", "%", "pct", "none", 2),
    "ust10": ("10-year US Treasury yield", "%", "pct", "none", 2),
    "usdidr": ("Rupiah per US$", "Rp", "level", "none", 0),
}
GDP_CODES = {"gdp": 800, "hh": 100, "gov": 300, "gfcf": 400, "xgs": 600, "mgs": 700, "xg": 610, "mg": 710}
GVA_CODES = {"gva": 99001, "gva_agri": 11000, "gva_mining": 12000, "gva_mfg": 13000, "gva_cons": 16000}
SERVICE_CODES = tuple(range(17000, 28000, 1000))   # G to R,S,T,U: eleven industries


def rows_of(path):
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def num(x):
    try:
        return float(x) if x not in ("", None) else None
    except ValueError:
        return None


def seki_quarterly(table, want):
    """{item number: {'YYYY-Qn': (value, status)}} from a SEKI workbook whose sheets have a year row and a quarter
    row (Q1..Q4, * provisional, ** very provisional) over the columns and item numbers in the last column."""
    import xlrd  # noqa: PLC0415
    b, lm = seki.download(table)
    wb = xlrd.open_workbook(file_contents=b)
    out, seen = {k: {} for k in want}, []
    for i in range(wb.nsheets - 1, wb.nsheets):   # the current sheet only: older sheets number their items differently
        sh = wb.sheet_by_index(i)
        hr = next((r for r in range(min(15, sh.nrows)) if any(str(sh.cell_value(r, c)).strip().upper() == "KETERANGAN" for c in range(min(6, sh.ncols)))), None)
        if hr is None:
            seen.append(f"{sh.name}: no KETERANGAN row"); continue
        rows = {}
        for r in range(hr + 1, sh.nrows):
            v = sh.cell_value(r, sh.ncols - 1)
            if isinstance(v, float) and v.is_integer() and int(v) in want and int(v) not in rows:
                rows[int(v)] = r
        y, n = None, 0
        for c in range(1, sh.ncols - 1):
            yv = sh.cell_value(hr, c)
            if isinstance(yv, float) and 1990 < yv < 2100:
                y = int(yv)
            elif isinstance(yv, str) and re.fullmatch(r"\s*(19|20)\d\d\**\s*", yv):
                y = int(yv.strip().strip("*"))
            m = re.fullmatch(r"Q\s*([1-4])\s*(\**)", str(sh.cell_value(hr + 1, c)).strip())
            if not (m and y):
                continue
            st = {"": "", "*": "provisional", "**": "very provisional"}.get(m.group(2), "provisional")
            for k, r in rows.items():
                v = sh.cell_value(r, c)
                if isinstance(v, float):
                    out[k][f"{y}-Q{m.group(1)}"] = (v, st); n += 1
        seen.append(f"{sh.name}: header row {hr}, items {sorted(rows)}, {n} values")
    return out, lm, b, seen


def imf_monthly(url, tries=4):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "asia-vitals", "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=120) as r:
                d = json.loads(r.read())
            break
        except Exception:  # noqa: BLE001
            if i == tries - 1:
                raise
            time.sleep(5 * (i + 1))
    st = d["data"]["structures"][0]
    times = [v.get("id") or v.get("value") for v in st["dimensions"]["observation"][0]["values"]]
    series = d["data"]["dataSets"][0]["series"]
    if len(series) != 1:
        raise CheckFailed([f"IMF IRFCL: {len(series)} series returned, expected 1"])
    s = next(iter(series.values()))
    out = {}
    for i, o in s["observations"].items():
        m = re.fullmatch(r"(\d{4})-M?(\d{2})", str(times[int(i)]))
        if m and o and o[0] not in (None, ""):
            out[f"{m.group(1)}-{m.group(2)}"] = float(o[0])
    return out


def ust10_daily(warnings, today=None):
    """Extend data/id/macro/id_ust10_daily.csv (date, y10) with the Treasury's yearly files from the last stored
    day's year to this year; returns the file's path. A year that does not download stops the extension there (the
    stored file is kept as it is and the run warns)."""
    import datetime as dt  # noqa: PLC0415
    import io  # noqa: PLC0415
    path = OUT / "id_ust10_daily.csv"
    have = {r["date"]: r["y10"] for r in rows_of(path)} if path.exists() else {}
    y0 = int(max(have)[:4]) if have else 1990
    new = {}
    try:
        for y in range(y0, (today or dt.date.today()).year + 1):
            for i in range(3):
                try:
                    req = urllib.request.Request(UST.format(y=y), headers={"User-Agent": "Mozilla/5.0 asia-vitals", "Accept": "text/csv"})
                    with urllib.request.urlopen(req, timeout=90) as r:
                        body = r.read().decode("utf-8", "replace").lstrip("\ufeff")
                    break
                except Exception:  # noqa: BLE001
                    if i == 2:
                        raise
                    time.sleep(5 * (i + 1))
            got = 0
            for r in csv.DictReader(io.StringIO(body)):
                m = re.fullmatch(r"(\d{2})/(\d{2})/(\d{4})", (r.get("Date") or "").strip())
                v = num(r.get("10 Yr"))
                if m and v is not None:
                    if not 0 < v < 20:
                        raise ValueError(f"10-year yield {v} on {r['Date']}")
                    new[f"{m.group(3)}-{m.group(1)}-{m.group(2)}"] = v
                    got += 1
            if not got and y < (today or dt.date.today()).year:
                raise ValueError(f"no 10-year rows for {y}")
            time.sleep(0.3)
    except Exception as e:  # noqa: BLE001
        warnings.append(f"US Treasury 10-year yield not updated: {type(e).__name__}: {e}"[:200])
        return path
    if new:
        have.update({d: v for d, v in new.items()})
        with open(path, "w", newline="", encoding="utf-8") as fh:
            w = csv.writer(fh, lineterminator="\n")
            w.writerow(["date", "y10"])
            for d in sorted(have):
                w.writerow([d, have[d]])
    return path


def month_end(path, col):
    """{'YYYY-MM': (date, value)}: the last dated value of each month in a daily file."""
    out = {}
    for r in rows_of(path):
        v = num(r[col])
        if v is not None:
            out[r["date"][:7]] = (r["date"], v)
    return out


def qdate(q):
    return f"{q[:4]}-{(int(q[-1]) - 1) * 3 + 1:02d}-01"


def update(force=False, **_):
    OUT.mkdir(parents=True, exist_ok=True)
    RAWDIR.mkdir(parents=True, exist_ok=True)
    state = read_json(OUT / "release.json", {}) or {}
    errors, warnings, pts = [], [], []   # pts: (key, freq, date, value, status, source, method)

    # GDP
    gdp = rows_of(DATA / "id" / "gdp" / "id_gdp.csv")
    nominal = {}
    for r in gdp:
        code = int(r["code"])
        for k, c in GDP_CODES.items():
            if code == c and num(r["real_yoy"]) is not None:
                pts.append((k, "Q", r["date"], num(r["real_yoy"]), "", "BPS", "published"))
        if code == 800 and num(r["nominal_level"]) is not None:
            nominal[r["date"]] = num(r["nominal_level"])
    for d, v in sorted(nominal.items()):
        ago = nominal.get(f"{int(d[:4]) - 1}{d[4:]}")
        if ago:
            pts.append(("gdp_nom", "Q", d, (v / ago - 1) * 100, "", "BPS", "calculated"))

    # gross value added by industry: published y/y; services = sum of eleven industries' real levels (calculated)
    serv = {}
    for r in rows_of(DATA / "id" / "gdp" / "id_gdp_industry.csv"):
        code = int(r["code"])
        for k, c in GVA_CODES.items():
            if code == c and num(r["real_yoy"]) is not None:
                pts.append((k, "Q", r["date"], num(r["real_yoy"]), "", "BPS", "published"))
        if code in SERVICE_CODES and num(r["real_level"]) is not None:
            serv.setdefault(r["date"], {})[code] = num(r["real_level"])
    serv = {d: sum(v.values()) for d, v in serv.items() if len(v) == len(SERVICE_CODES)}
    for d, v in sorted(serv.items()):
        ago = serv.get(f"{int(d[:4]) - 1}{d[4:]}")
        if ago:
            pts.append(("gva_serv", "Q", d, (v / ago - 1) * 100, "", "BPS", "calculated"))
    gq, vq = {p[2] for p in pts if p[0] == "gdp"}, {p[2] for p in pts if p[0] == "gva"}
    if gq and vq and max(gq) != max(vq):
        warnings.append(f"gross value added ends {max(vq)[:7]}, GDP {max(gq)[:7]}")
    for k in ("gva_agri", "gva_mining", "gva_mfg", "gva_cons", "gva_serv"):
        kq = {p[2] for p in pts if p[0] == k}
        if vq and (not kq or max(kq) != max(vq)):
            errors.append(f"{k}: latest quarter {max(kq)[:7] if kq else 'none'}, gross value added {max(vq)[:7]}")

    # customs trade values, monthly: y/y on the same month a year earlier (calculated)
    tr = {"exports_total": {}, "imports_total": {}}
    for r in rows_of(DATA / "id" / "trade" / "id_trade_dash.csv"):
        if r["series"] in tr and num(r["value"]) is not None:
            tr[r["series"]][r["date"]] = num(r["value"])
    for k, sname in (("x_nom", "exports_total"), ("m_nom", "imports_total")):
        for d, v in sorted(tr[sname].items()):
            ago = tr[sname].get(f"{int(d[:4]) - 1}{d[4:]}")
            if ago:
                pts.append((k, "M", d, (v / ago - 1) * 100, "", "BPS", "calculated"))

    # prices, unemployment
    for r in rows_of(DATA / "id" / "cpi" / "id_cpi.csv"):
        if r["series"] == "all" and num(r["yoy"]) is not None:
            pts.append(("cpi", "M", r["date"], num(r["yoy"]), "", "BPS", "published"))
    for r in rows_of(DATA / "id" / "cpi_bps" / "id_cpi_bps.csv"):
        if r["series"] == "core" and num(r["yoy"]) is not None:
            pts.append(("core", "M", r["date"], num(r["yoy"]), "", "BPS", "published"))
    for r in rows_of(DATA / "id" / "cons" / "id_cons_monthly.csv"):
        if r["indicator"] == "unemployment" and num(r["value"]) is not None:
            pts.append(("unemp", "M", r["date"], num(r["value"]), "", "BPS", "published"))
        # layoffs (Kemnaker, as in the bottom-up table): months the ministry marks very provisional are left out
        if r["indicator"] == "layoffs" and num(r["value"]) is not None and (r.get("x_status") or "") != "very provisional":
            pts.append(("layoffs", "M", r["date"], num(r["value"]), r.get("x_status") or "", "Ministry of Manpower (Kemnaker)", "published"))

    # month-end market series
    ust = ust10_daily(warnings)
    for k, path, col, src in [("policy", DATA / "id" / "rate" / "id_policy_rate.csv", "rate", "Bank Indonesia via BIS"),
                              ("jci", DATA / "id" / "jci" / "id_jci_daily.csv", "close", "Yahoo Finance (IDX)"),
                              ("usdidr", DATA / "id" / "fx" / "id_fx_daily.csv", "usd_idr", "BIS"),
                              ("y10", DATA / "id" / "djppr" / "id_yield_daily.csv", "y10", "Ministry of Finance (DJPPR)"),
                              ("ust10", ust, "y10", "US Treasury")]:
        if not path.exists():
            continue
        for ym, (d, v) in sorted(month_end(path, col).items()):
            pts.append((k, "M", f"{ym}-01", v, f"as of {d}", src, "published"))

    # fiscal
    for r in rows_of(DATA / "id" / "fiscal_imf" / "id_fiscal_imf.csv"):
        if not r.get("imf_projection") and num(r["value"]) is not None:
            pts.append(("gg_bal", "A", f"{r['year']}-12-01", num(r["value"]), "", "IMF WEO", "published"))
    for r in rows_of(DATA / "id" / "debt" / "id_debt_gg.csv"):
        if num(r["debt_pct_gdp"]) is not None:
            q = re.fullmatch(r"(\d{4})-Q([1-4])", r["period"])
            pts.append(("gg_debt", "Q" if q else "A", qdate(r["period"]) if q else f"{r['period']}-12-01", num(r["debt_pct_gdp"]), "",
                        "IMF WEO to 2013, SUSPI from 2014", "published" if int(r["period"][:4]) < 2014 else "calculated"))

    # GDP in US$ million by quarter: nominal GDP (Rp bn) / quarter-average rupiah rate * 1000
    fx = {r["date"][:7]: num(r["avg"]) for r in rows_of(DATA / "id" / "fx" / "id_fx_monthly.csv")}
    gdp_usd = {}
    for d, v in nominal.items():
        y, m0 = int(d[:4]), int(d[5:7])
        rates = [fx.get(f"{y}-{m0 + i:02d}") for i in range(3)]
        if all(rates):
            gdp_usd[f"{y}-Q{(m0 - 1) // 3 + 1}"] = v / (sum(rates) / 3) * 1000

    # balance of payments (SEKI V.1): 1 current account, 2 goods, 54 reserves position, 56 current account % of GDP
    bop, lm1, b1, seen1 = seki_quarterly("5_1", {1, 2, 54, 56})
    if not bop[1] or not bop[2]:
        errors.append(f"SEKI V.1 not read: {seen1}")
    for q, (v, st) in sorted(bop[56].items()):
        pts.append(("ca", "Q", qdate(q), v, st, "Bank Indonesia", "published"))
    for q, (v, st) in sorted(bop[2].items()):
        if q in gdp_usd:
            pts.append(("tb", "Q", qdate(q), v / gdp_usd[q] * 100, st, "Bank Indonesia, BPS", "calculated"))
    for q, (v, _) in bop[1].items():     # check: own current account ratio against BI's published one
        if q in gdp_usd and q in bop[56] and q >= "2016-Q1" and abs(v / gdp_usd[q] * 100 - bop[56][q][0]) > 0.25:
            warnings.append(f"{q}: current account / GDP calculated {v / gdp_usd[q] * 100:.2f}% vs BI {bop[56][q][0]}%")

    # external debt (SEKI VI.1): 15 total
    ed, lm2, b2, seen2 = seki_quarterly("6_1", {15})
    if not ed[15]:
        errors.append(f"SEKI VI.1 not read: {seen2}")
    def shift(q, n):
        t = int(q[:4]) * 4 + int(q[-1]) - 1 + n
        return f"{t // 4}-Q{t % 4 + 1}"
    for q, (v, st) in sorted(ed[15].items()):
        four = [gdp_usd.get(shift(q, -i)) for i in range(4)]
        if all(four):
            pts.append(("ext_debt", "Q", qdate(q), v / sum(four) * 100, st, "Bank Indonesia, BPS", "calculated"))

    # reserves, monthly (IMF IRFCL, from Bank Indonesia's template); quarter-ends checked against the BoP memo row
    res = imf_monthly(IRFCL)
    for ym, v in sorted(res.items()):
        pts.append(("reserves", "M", f"{ym}-01", v / 1e9, "", "Bank Indonesia via IMF", "published"))
    for q, (v, _) in bop[54].items():
        ym = f"{q[:4]}-{int(q[-1]) * 3:02d}"
        if ym in res and q >= "2016-Q1" and abs(res[ym] / 1e6 - v) > 500:
            warnings.append(f"{q}: reserves IMF {res[ym] / 1e6:,.0f} vs SEKI V.1 {v:,.0f} (US$ mn)")

    by = {}
    for p in pts:
        by.setdefault(p[0], []).append(p)
    for k in META:
        n = len(by.get(k, []))
        need = 8 if k in ("gg_bal", "gg_debt") else 12 if k == "layoffs" else 20   # layoffs: the series starts Jan 2025
        if n < need:
            errors.append(f"{k}: {n} observations")
    if errors:
        raise CheckFailed(errors[:20])
    for k in by:
        by[k].sort(key=lambda p: (p[2], p[1]))
    latest = {k: by[k][-1] for k in META}
    fp = hashlib.sha256(json.dumps([[p[0], p[1], p[2], round(p[3], 4), p[4]] for k in META for p in by[k]]).encode()).hexdigest()[:16]
    if state.get("fingerprint") == fp and not force:
        return {"updated": False, "code": state.get("code"), "summary": f"no change ({state.get('label')})"}
    (RAWDIR / "TABEL5_1.xls").write_bytes(b1)
    (RAWDIR / "TABEL6_1.xls").write_bytes(b2)
    with open(OUT / "id_macro.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(["indicator", "label", "unit", "measure", "better", "dec", "freq", "date", "value", "status", "source", "method"])
        for k, (label, unit, measure, better, dec) in META.items():
            for _, f, d, v, st, src, method in by[k]:
                w.writerow([k, label, unit, measure, better, dec, f, d, round(v, 4), st, src, method])
    newest = max(p[2] for p in latest.values())
    code = f"M{newest[:7]}-{fp[:6]}"
    label = f"Latest: GDP {latest['gdp'][2][:7]}, CPI {latest['cpi'][2][:7]}, balance of payments {latest['ca'][2][:7]}, reserves {latest['reserves'][2][:7]}"
    nlong = write_long(({"country": "ID", "indicator": "macro", "series": k, "label": META[k][0], "measure": META[k][2], "area": "",
                         "freq": p[1], "date": p[2], "value": p[3], "unit": META[k][1], "source": p[5], "release": code}
                        for k in META for p in by[k]), OUT / "long.csv")
    write_release(OUT, {"code": code, "label": label, "seki_v1": lm1, "seki_vi1": lm2}, warnings, sum(len(v) for v in by.values()),
                  {"fingerprint": fp, "long_rows": nlong, "sheets": seen1 + seen2})
    return {"updated": True, "code": code, "warnings": warnings,
            "summary": "; ".join(f"{k} {latest[k][2][:7]} {latest[k][3]:,.2f}" for k in META) + f" | {seen1} {seen2}"}
