"""Malaysia macro table (State of the economy page, asked for 10 Dec 2026, rows as in Indonesia's table): one long
file of the headline macro series, each at the frequency it is published, for the sparkline table.

Downloaded here (DOSM and BNM open data, no key):
  GDP (DOSM, quarterly, 2015 prices; storage.dosm.gov.my/gdp): y/y as published ("growth_yoy") for nominal GDP
    (gdp_qtr_nominal), real GDP, private consumption (e1), government consumption (e2), gross fixed capital formation
    (e3), exports and imports of goods and services (e5, e6) and of goods (e5.1, e6.1) (gdp_qtr_real_demand_sub), and
    real value added of agriculture (p1), mining and quarrying (p2), manufacturing (p3), construction (p4) and
    services (p5) (gdp_qtr_real_supply). DOSM's y/y starts in Q1 2016. DOSM publishes no total gross value added
    (GDP = the five sectors plus import duties), so there is no such row.
  Unemployment rate (DOSM labour force survey, monthly; labour/lfs_month.csv, u_rate), as published.
  Goods exports and imports (DOSM external trade, customs basis, ringgit, monthly; trade/trade_headline.csv): y/y as
    published. Trade balance: the three months of the quarter summed and divided by nominal GDP (CALCULATED).
  Current account (DOSM balance of payments, quarterly, RM million; bop/bop_balance.csv, account ca) divided by
    nominal GDP of the quarter (CALCULATED).
  External debt (BNM, quarterly, ringgit; data.bnm.gov.my external_debt_quarterly, all instruments, maturities and
    sectors) divided by the last four quarters' nominal GDP (CALCULATED).
  International reserves (BNM, US$, twice a month; international_reserves_biweekly): the last position of each month.
  10-year Malaysian Government Securities benchmark yield (BNM, daily close; benchmark_yields_daily, mgs 10y): the
    last close of each month.
  Policy rate (BIS central bank policy rates, WS_CBPOL, from BNM; overnight policy rate from 26 Apr 2004): the rate
    on the last day of each month.
  General government net lending/borrowing and gross debt, % of GDP (IMF WEO, annual; GGXCNL_NGDP, GGXWDG_NGDP): the
    response carries no actual/projection flag, so years up to the year before the IMF's country update are kept.
Read from this repo's own files (their sources run first):
  CPI and core CPI y/y (DOSM; data/my/cpi/my_cpi.csv, series overall and core_overall), as published.
  FBM KLCI (data/asia/eq/asia_eq_daily.csv, economy MY) and ringgit per US$ (data/my/fx/my_fx_daily.csv): last close
    of each month. 10-year US Treasury yield (data/id/macro/id_ust10_daily.csv, kept by id_macro): last quote of
    each month.

Output data/my/macro/my_macro.csv: indicator, label, unit, measure (yoy, pct, level), better (up, down, none), dec
(decimals shown), freq (M, Q, A), date (first month of the period for Q; December for A), value, status, source,
method (published / calculated).
"""
import csv
import hashlib
import io
import json
import re
import time
import urllib.request

from core import dosm
from core.common import DATA, CheckFailed, read_json, write_long, write_release

NAME = "my_macro"
DESCRIPTION = "Malaysia macro table: headline series at published frequency"
OUT = DATA / "my" / "macro"
BNM = "https://data.bnm.gov.my/dataset/{}.csv"
BIS = "https://stats.bis.org/api/v2/data/dataflow/BIS/WS_CBPOL/1.0/D.MY?format=csv"
WEO = "https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.RES/WEO/+/MYS.{}.A?attributes=all"

# key: (label, unit, measure, better, decimals)
META = {
    "gdp_nom": ("Nominal GDP", "% y/y", "yoy", "up", 1),
    "gdp": ("Real GDP", "% y/y", "yoy", "up", 1),
    "hh": ("Private consumption", "% y/y", "yoy", "up", 1),
    "gov": ("Government consumption", "% y/y", "yoy", "none", 1),
    "gfcf": ("Gross fixed capital formation", "% y/y", "yoy", "up", 1),
    "xgs": ("Exports of goods and services", "% y/y", "yoy", "up", 1),
    "mgs": ("Imports of goods and services", "% y/y", "yoy", "none", 1),
    "xg": ("Exports of goods", "% y/y", "yoy", "up", 1),
    "mg": ("Imports of goods", "% y/y", "yoy", "none", 1),
    "gva_agri": ("Agriculture", "% y/y", "yoy", "up", 1),
    "gva_mining": ("Mining and quarrying", "% y/y", "yoy", "up", 1),
    "gva_mfg": ("Manufacturing", "% y/y", "yoy", "up", 1),
    "gva_cons": ("Construction", "% y/y", "yoy", "up", 1),
    "gva_serv": ("Services", "% y/y", "yoy", "up", 1),
    "unemp": ("Unemployment rate", "%", "pct", "down", 1),
    "cpi": ("CPI", "% y/y", "yoy", "none", 1),
    "core": ("Core CPI", "% y/y", "yoy", "none", 1),
    "policy": ("Policy rate", "%", "pct", "none", 2),
    "gg_bal": ("General government balance", "% of GDP", "pct", "up", 1),
    "gg_debt": ("General government debt", "% of GDP", "pct", "down", 1),
    "x_nom": ("Goods exports, ringgit", "% y/y", "yoy", "up", 1),
    "m_nom": ("Goods imports, ringgit", "% y/y", "yoy", "none", 1),
    "tb": ("Goods trade balance", "% of GDP", "pct", "up", 1),
    "ca": ("Current account balance", "% of GDP", "pct", "up", 1),
    "reserves": ("International reserves", "US$ bn", "level", "up", 1),
    "ext_debt": ("External debt", "% of GDP", "pct", "down", 1),
    "klci": ("FBM KLCI", "Index", "level", "up", 0),
    "y10": ("10-year government bond yield", "%", "pct", "none", 2),
    "ust10": ("10-year US Treasury yield", "%", "pct", "none", 2),
    "usdmyr": ("Ringgit per US$", "RM", "level", "none", 4),
}
DEMAND = {"gdp": "e0", "hh": "e1", "gov": "e2", "gfcf": "e3", "xgs": "e5", "mgs": "e6", "xg": "e5.1", "mg": "e6.1"}
SUPPLY = {"gva_agri": "p1", "gva_mining": "p2", "gva_mfg": "p3", "gva_cons": "p4", "gva_serv": "p5"}
ANNUAL = ("gg_bal", "gg_debt")


def get(url, accept="text/csv", tries=4):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (asia-vitals data pipeline; github.com/AsiaDecoded)", "Accept": accept})
            with urllib.request.urlopen(req, timeout=180) as r:
                return r.read()
        except Exception:  # noqa: BLE001
            if i == tries - 1:
                raise
            time.sleep(5 * (i + 1))


def table(b):
    return list(csv.DictReader(io.StringIO(b.decode("utf-8-sig"))))


def local(path):
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def num(x):
    try:
        return float(x) if x not in ("", None, "NaN") else None
    except ValueError:
        return None


def weo(code):
    """({year: value}, year of the IMF's country update or None)."""
    d = json.loads(get(WEO.format(code), "application/json"))
    st = d["data"]["structures"][0]
    times = [int(v.get("value") or v.get("id")) for v in st["dimensions"]["observation"][0]["values"]]
    series = d["data"]["dataSets"][0]["series"]
    if len(series) != 1:
        raise CheckFailed([f"IMF WEO {code}: {len(series)} series returned, expected 1"])
    s = next(iter(series.values()))
    vals = {times[int(i)]: float(o[0]) for i, o in s["observations"].items() if o and o[0] not in (None, "")}
    upd = None
    for k, a in zip(st.get("attributes", {}).get("series", []), s.get("attributes", [])):
        if k["id"] == "COUNTRY_UPDATE_DATE" and isinstance(a, str):
            m = re.search(r"(20\d\d)", a)
            upd = int(m.group(1)) if m else None
    return vals, upd


def month_last(pairs):
    """{'YYYY-MM': (date, value)}: the last dated value of each month, from (date, value) pairs."""
    out = {}
    for d, v in sorted(pairs):
        out[d[:7]] = (d, v)
    return out


def update(force=False, **_):
    OUT.mkdir(parents=True, exist_ok=True)
    state = read_json(OUT / "release.json", {}) or {}
    errors, warnings, pts = [], [], []   # pts: (key, freq, date, value, status, source, method)
    DS = "DOSM"

    # GDP: published y/y
    nominal = {}
    for r in dosm.rows(dosm.raw_csv("gdp/gdp_qtr_nominal.csv")):
        v = num(r["value"])
        if v is None:
            continue
        if r["series"] == "growth_yoy":
            pts.append(("gdp_nom", "Q", r["date"], v, "", DS, "published"))
        elif r["series"] == "abs":
            nominal[r["date"]] = v                       # RM million
    inv = {c: k for k, c in DEMAND.items()}
    for r in dosm.rows(dosm.raw_csv("gdp/gdp_qtr_real_demand_sub.csv")):
        if r["series"] == "growth_yoy" and r["type"] in inv and num(r["value"]) is not None:
            pts.append((inv[r["type"]], "Q", r["date"], num(r["value"]), "", DS, "published"))
    inv = {c: k for k, c in SUPPLY.items()}
    for r in dosm.rows(dosm.raw_csv("gdp/gdp_qtr_real_supply.csv")):
        if r["series"] == "growth_yoy" and r["sector"] in inv and num(r["value"]) is not None:
            pts.append((inv[r["sector"]], "Q", r["date"], num(r["value"]), "", DS, "published"))

    # labour, prices
    for r in dosm.rows(dosm.raw_csv("labour/lfs_month.csv")):
        if num(r["u_rate"]) is not None:
            pts.append(("unemp", "M", r["date"], num(r["u_rate"]), "", DS, "published"))
    for r in local(DATA / "my" / "cpi" / "my_cpi.csv"):
        k = {"overall": "cpi", "core_overall": "core"}.get(r["series"])
        if k and num(r["yoy"]) is not None:
            pts.append((k, "M", r["date"], num(r["yoy"]), "", DS, "published"))

    # trade (customs, ringgit): published y/y; balance summed by quarter over nominal GDP
    bal = {}
    for r in dosm.rows(dosm.raw_csv("trade/trade_headline.csv")):
        if r["series"] == "growth_yoy":
            for k, c in (("x_nom", "exports"), ("m_nom", "imports")):
                if num(r[c]) is not None:
                    pts.append((k, "M", r["date"], num(r[c]), "", DS, "published"))
        elif r["series"] == "abs" and num(r["balance"]) is not None:
            bal[r["date"][:7]] = num(r["balance"]) / 1e6     # RM million
    for d, g in sorted(nominal.items()):
        y, m0 = int(d[:4]), int(d[5:7])
        three = [bal.get(f"{y}-{m0 + i:02d}") for i in range(3)]
        if all(v is not None for v in three):
            pts.append(("tb", "Q", d, sum(three) / g * 100, "", DS, "calculated"))

    # current account / GDP
    for r in dosm.rows(dosm.raw_csv("bop/bop_balance.csv")):
        if r["account"] == "ca" and num(r["balance"]) is not None and r["date"] in nominal:
            pts.append(("ca", "Q", r["date"], num(r["balance"]) / nominal[r["date"]] * 100, "", DS, "calculated"))

    # external debt / last four quarters' GDP
    def back(d, n):
        t = int(d[:4]) * 4 + (int(d[5:7]) - 1) // 3 - n
        return f"{t // 4}-{t % 4 * 3 + 1:02d}-01"
    for r in table(get(BNM.format("external_debt_quarterly"))):
        if r["instrument"] == r["maturity"] == r["sector"] == "total" and num(r["value"]) is not None:
            four = [nominal.get(back(r["date"], i)) for i in range(4)]
            if all(four):
                pts.append(("ext_debt", "Q", r["date"], num(r["value"]) / 1e6 / sum(four) * 100, "", "BNM, DOSM", "calculated"))

    # month-end series
    res = month_last((r["date"], num(r["value"]) / 1e9) for r in table(get(BNM.format("international_reserves_biweekly")))
                     if r["item"] == "international_reserves" and num(r["value"]) is not None)
    y10 = month_last((r["date"], num(r["close"])) for r in table(get(BNM.format("benchmark_yields_daily")))
                     if r["instrument"] == "mgs" and r["tenure"] == "10y" and num(r["close"]) is not None)
    pol = month_last((r["TIME_PERIOD"], num(r["OBS_VALUE"])) for r in table(get(BIS))
                     if num(r["OBS_VALUE"]) is not None and r["TIME_PERIOD"] >= "2004-04-26")
    klci = month_last((r["date"], num(r["close"])) for r in local(DATA / "asia" / "eq" / "asia_eq_daily.csv")
                      if r["economy"] == "MY" and num(r["close"]) is not None)
    fx = month_last((r["date"], num(r["rate"])) for r in local(DATA / "my" / "fx" / "my_fx_daily.csv") if num(r["rate"]) is not None)
    ust = {}
    p = DATA / "id" / "macro" / "id_ust10_daily.csv"
    if p.exists():
        ust = month_last((r["date"], num(r["y10"])) for r in local(p) if num(r["y10"]) is not None)
    else:
        warnings.append("no data/id/macro/id_ust10_daily.csv (kept by id_macro): 10-year US Treasury row empty")
    for k, s, src in (("reserves", res, "BNM"), ("y10", y10, "BNM"), ("policy", pol, "BNM via BIS"),
                      ("klci", klci, "CNBC"), ("usdmyr", fx, "BIS"), ("ust10", ust, "US Treasury")):
        for ym, (d, v) in sorted(s.items()):
            pts.append((k, "M", f"{ym}-01", v, f"as of {d}", src, "published"))

    # fiscal (IMF WEO): years before the year of the IMF's country update
    for k, code in (("gg_bal", "GGXCNL_NGDP"), ("gg_debt", "GGXWDG_NGDP")):
        vals, upd = weo(code)
        if not upd:
            warnings.append(f"IMF WEO {code}: no country update date; years before the newest GDP year kept")
            upd = int(max(nominal)[:4])
        for y, v in sorted(vals.items()):
            if y < upd:
                pts.append((k, "A", f"{y}-12-01", v, "", "IMF WEO", "published"))

    by = {}
    for q in pts:
        by.setdefault(q[0], []).append(q)
    for k in META:
        n = len(by.get(k, []))
        if k == "ust10" and not ust:
            continue
        if n < (8 if k in ANNUAL else 20):
            errors.append(f"{k}: {n} observations")
    chk = {q[2]: q[3] for q in by.get("gdp", [])}
    if chk and not -20 < chk[max(chk)] < 25:
        errors.append(f"real GDP y/y {chk[max(chk)]}")
    for k, lo, hi in (("reserves", 50, 400), ("ext_debt", 30, 120), ("usdmyr", 2, 7), ("y10", 1, 9), ("policy", 1, 5)):
        v = by[k][-1][3] if by.get(k) else None
        if v is None or not lo <= v <= hi:
            errors.append(f"{k}: latest {v} outside {lo}-{hi}")
    if errors:
        raise CheckFailed(errors[:20])
    keys = [k for k in META if by.get(k)]
    for k in keys:
        by[k].sort(key=lambda q: (q[2], q[1]))
    latest = {k: by[k][-1] for k in keys}
    fp = hashlib.sha256(json.dumps([[q[0], q[1], q[2], round(q[3], 4), q[4]] for k in keys for q in by[k]]).encode()).hexdigest()[:16]
    if state.get("fingerprint") == fp and not force:
        return {"updated": False, "code": state.get("code"), "summary": f"no change ({state.get('label')})"}
    with open(OUT / "my_macro.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(["indicator", "label", "unit", "measure", "better", "dec", "freq", "date", "value", "status", "source", "method"])
        for k in keys:
            label, unit, measure, better, dec = META[k]
            for _, f, d, v, st, src, method in by[k]:
                w.writerow([k, label, unit, measure, better, dec, f, d, round(v, 4), st, src, method])
    newest = max(q[2] for q in latest.values())
    code = f"M{newest[:7]}-{fp[:6]}"
    label = (f"Latest: GDP {latest['gdp'][2][:7]}, CPI {latest['cpi'][2][:7]}, trade {latest['x_nom'][2][:7]}, "
             f"balance of payments {latest['ca'][2][:7]}, reserves {latest['reserves'][4][6:]}")
    nlong = write_long(({"country": "MY", "indicator": "macro", "series": k, "label": META[k][0], "measure": META[k][2], "area": "",
                         "freq": q[1], "date": q[2], "value": q[3], "unit": META[k][1], "source": q[5], "release": code}
                        for k in keys for q in by[k]), OUT / "long.csv")
    write_release(OUT, {"code": code, "label": label}, warnings, sum(len(by[k]) for k in keys), {"fingerprint": fp, "long_rows": nlong})
    return {"updated": True, "code": code, "warnings": warnings,
            "summary": "; ".join(f"{k} {latest[k][2][:7]} {latest[k][3]:,.2f}" for k in keys)}
