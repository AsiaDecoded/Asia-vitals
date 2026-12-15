"""Singapore macro table (State of the economy tab, asked for 10 Dec 2026): one long file of the headline macro
series, each at the frequency it is published, for the sparkline table. Modelled on id_macro.

Read from this repo's own files (their sources run first):
  GDP (SingStat, quarterly; data/sg/gdp/sg_gdp.csv): nominal and real GDP y/y, and real y/y of gross value added
    at basic prices, manufacturing, construction and services producing industries, as published (M015631).
  Merchandise exports and imports (Enterprise Singapore via SingStat M451001, S$; data/asia/trade/asia_trade.csv,
    source trade_sg), monthly: y/y on the same month a year earlier (CALCULATED, as on the Indonesia table).
  10-year US Treasury yield (US Treasury daily par yield curve; data/id/macro/id_ust10_daily.csv, kept by id_macro).
  CPI y/y, all items and MAS core (data/sg/cpi/sg_cpi.csv), monthly, as published.
  Straits Times Index (data/asia/eq/asia_eq_daily.csv, CNBC via eq_yahoo; not an official source) and S$ per US$
    (BIS; data/sg/fx/sg_fx_daily.csv): last close of each month (latest month: latest day).
Downloaded here (SingStat Table Builder, IMF API):
  M182342 total unemployment rate, seasonally adjusted, quarterly (end of period), as published.
  M183911 retrenched employees, total, quarterly, persons (Ministry of Manpower), as published.
  M183741 unit labour cost index of the overall economy (2015 = 100), quarterly: y/y on the same quarter a year earlier
    (CALCULATED; her request 15 Dec 2026: in the monetary section below MAS core inflation).
  M700071 10-year Singapore Government Securities bond yield, month-end, as published.
  M701211 official foreign reserves, US$ million, month-end, shown in US$ billion.
  M060171 balance of payments, quarterly, S$ million: goods balance and current account balance, each divided by
    the quarter's nominal GDP (M015651, not seasonally adjusted, via sg_gdp.csv) (CALCULATED, approved 10 Dec 2026).
  M060221 gross external debt, end of quarter, S$ million, divided by the last four quarters' nominal GDP
    (CALCULATED, approved 10 Dec 2026).
  IMF World Economic Outlook: general government net lending/borrowing (GGXCNL_NGDP) and gross debt (GGXWDG_NGDP),
    % of GDP, annual, actual years only (years up to the one before the edition's country update year).

Output data/sg/macro/sg_macro.csv: indicator, label, unit, measure (yoy, pct, level), better (up, down, none), dec,
freq (M, Q, A), date (first month of the period for Q; December for A), value, status, source, method.
"""
import csv
import gzip
import hashlib
import json
import time
import urllib.request
from pathlib import Path

from core import singstat
from core.common import DATA, RAW, CheckFailed, read_json, write_long, write_release

NAME = "sg_macro"
DESCRIPTION = "Singapore macro table: headline series at published frequency"
OUT = DATA / "sg" / "macro"
RAWDIR = RAW / "sg" / "macro"
WEO = "https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.RES/WEO/+/SGP.{code}.A?attributes=all"
TABLES = ["M182342", "M183911", "M700071", "M701211", "M060171", "M060221", "M183741"]
QM = {"1Q": "01", "2Q": "04", "3Q": "07", "4Q": "10"}
MON = {m: i + 1 for i, m in enumerate(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"])}

# key: (label, unit, measure, better, decimals)
META = {
    "gdp_nom": ("Nominal GDP", "% y/y", "yoy", "up", 1),
    "gdp": ("Real GDP", "% y/y", "yoy", "up", 1),
    "gva": ("Real gross value added", "% y/y", "yoy", "up", 1),
    "mfg": ("Manufacturing", "% y/y", "yoy", "up", 1),
    "cons": ("Construction", "% y/y", "yoy", "up", 1),
    "serv": ("Services producing industries", "% y/y", "yoy", "up", 1),
    "cpi": ("CPI", "% y/y", "yoy", "none", 1),
    "core": ("MAS core inflation", "% y/y", "yoy", "none", 1),
    "ulc": ("Unit labour cost", "% y/y", "yoy", "none", 1),
    "unemp": ("Unemployment rate", "%", "pct", "down", 1),
    "layoffs": ("Retrenchments", "Persons", "level", "down", 0),
    "gg_bal": ("General government balance", "% of GDP", "pct", "up", 1),
    "gg_debt": ("General government debt", "% of GDP", "pct", "down", 1),
    "x_nom": ("Merchandise exports, S$", "% y/y", "yoy", "up", 1),
    "m_nom": ("Merchandise imports, S$", "% y/y", "yoy", "none", 1),
    "tb": ("Goods balance", "% of GDP", "pct", "up", 1),
    "ca": ("Current account balance", "% of GDP", "pct", "up", 1),
    "reserves": ("Official foreign reserves", "US$ bn", "level", "up", 1),
    "ext_debt": ("Gross external debt", "% of GDP", "pct", "down", 0),
    "sti": ("Straits Times Index", "Index", "level", "up", 0),
    "y10": ("10-year government bond yield", "%", "pct", "none", 2),
    "ust10": ("10-year US Treasury yield", "%", "pct", "none", 2),
    "usdsgd": ("S$ per US$", "S$", "level", "none", 4),
}
INDUSTRY = {"gdp": "GDP", "gva": "Gross value added at basic prices", "mfg": "Manufacturing", "cons": "Construction", "serv": "Services producing industries"}


def rows_of(path):
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def num(x):
    try:
        return float(x) if x not in ("", None, "-", "na") else None
    except ValueError:
        return None


def pdate(key):
    """SingStat period key -> YYYY-MM-01 ('2026 3Q', '2026 Oct')."""
    y, p = key.split()
    return f"{y}-{QM[p]}-01" if p in QM else f"{y}-{MON[p]:02d}-01"


def row(table, pred):
    r = next((r for r in table["rows"] if pred(r)), None)
    if r is None:
        return {}
    return {pdate(c["key"]): num(c["value"]) for c in r["columns"] if num(c["value"]) is not None}


def imf_get(url, tries=4):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "asia-vitals", "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.loads(r.read())
        except Exception:  # noqa: BLE001
            if i == tries - 1:
                raise
            time.sleep(5 * (i + 1))


def weo(d):
    """({year: value}, country update year)."""
    st = d["data"]["structures"][0]
    times = [int(v.get("value") or v.get("id")) for v in st["dimensions"]["observation"][0]["values"]]
    s = next(iter(d["data"]["dataSets"][0]["series"].values()))
    sattr = [a["id"] for a in st["attributes"].get("series", [])]
    upd = None
    if "COUNTRY_UPDATE_DATE" in sattr:
        a = s["attributes"][sattr.index("COUNTRY_UPDATE_DATE")]
        if isinstance(a, int):
            vals = st["attributes"]["series"][sattr.index("COUNTRY_UPDATE_DATE")].get("values", [])
            a = (vals[a].get("value") or vals[a].get("id")) if a < len(vals) else None
        if isinstance(a, str) and a[-4:].isdigit():
            upd = int(a[-4:])
    out = {times[int(i)]: float(o[0]) for i, o in s["observations"].items() if o and o[0] not in (None, "")}
    return out, upd


def month_end(path, col, filt=None):
    out = {}
    for r in rows_of(path):
        if filt and not filt(r):
            continue
        v = num(r[col])
        if v is not None:
            out[r["date"][:7]] = (r["date"], v)
    return out


def update(force=False, from_dir=None, **_):
    OUT.mkdir(parents=True, exist_ok=True)
    RAWDIR.mkdir(parents=True, exist_ok=True)
    state = read_json(OUT / "release.json", {}) or {}
    errors, pts = [], []   # pts: (key, freq, date, value, status, source, method)

    # GDP (published y/y) and nominal GDP level for the ratios
    gdp_nom = {}
    for r in rows_of(DATA / "sg" / "gdp" / "sg_gdp.csv"):
        for k, comp in INDUSTRY.items():
            if r["component"] == comp and num(r["real_yoy"]) is not None:
                pts.append((k, "Q", r["date"], num(r["real_yoy"]), "", "SingStat", "published"))
        if r["component"] == "GDP":
            if num(r["nominal_yoy"]) is not None:
                pts.append(("gdp_nom", "Q", r["date"], num(r["nominal_yoy"]), "", "SingStat", "published"))
            if num(r["nominal_level_orig"]) is not None:
                gdp_nom[r["date"]] = num(r["nominal_level_orig"])

    for r in rows_of(DATA / "sg" / "cpi" / "sg_cpi.csv"):
        if r["area"] == "national" and r["series"] in ("all", "core") and num(r["yoy"]) is not None:
            pts.append(("cpi" if r["series"] == "all" else "core", "M", r["date"], num(r["yoy"]), "",
                        "SingStat" if r["series"] == "all" else "MAS", "published"))

    for k, path, col, filt, src in [
            ("sti", DATA / "asia" / "eq" / "asia_eq_daily.csv", "close", lambda r: r["economy"] == "SG", "CNBC (SGX)"),
            ("ust10", DATA / "id" / "macro" / "id_ust10_daily.csv", "y10", None, "US Treasury"),
            ("usdsgd", DATA / "sg" / "fx" / "sg_fx_daily.csv", "rate", None, "BIS")]:
        for ym, (d, v) in sorted(month_end(path, col, filt).items()):
            pts.append((k, "M", f"{ym}-01", v, f"as of {d}", src, "published"))

    # merchandise trade, S$, monthly: y/y on the same month a year earlier (calculated)
    tr = {"exports": {}, "imports": {}}
    for r in rows_of(DATA / "asia" / "trade" / "asia_trade.csv"):
        if r["economy"] == "SG" and r["partner"] == "WLD" and r["product"] == "TOTAL" and r["flow"] in tr and num(r["value"]) is not None:
            tr[r["flow"]][r["date"]] = num(r["value"])
    for k, flow in (("x_nom", "exports"), ("m_nom", "imports")):
        for d, v in sorted(tr[flow].items()):
            ago = tr[flow].get(f"{int(d[:4]) - 1}{d[4:]}")
            if ago:
                pts.append((k, "M", d, (v / ago - 1) * 100, "", "Enterprise Singapore via SingStat", "calculated"))

    # SingStat tables
    if from_dir:
        tb = {t: json.load(gzip.open(Path(from_dir) / f"{t}.json.gz", "rt")) for t in TABLES if (Path(from_dir) / f"{t}.json.gz").exists()}
    else:
        tb = {t: singstat.table(t) for t in TABLES}
    un = row(tb["M182342"], lambda r: r["rowText"].lower().startswith("total unemployment rate"))
    lay = row(tb["M183911"], lambda r: r["seriesNo"] == "1")
    y10 = row(tb["M700071"], lambda r: "10-year bond yield" in r["rowText"].lower())
    res = row(tb["M701211"], lambda r: r["seriesNo"] == "1")
    ca = row(tb["M060171"], lambda r: r["seriesNo"] == "1.1")
    gb = row(tb["M060171"], lambda r: r["seriesNo"] == "1.1.1")
    ed = row(tb["M060221"], lambda r: r["seriesNo"] == "1")
    for name, s in [("unemployment (M182342)", un), ("retrenchments (M183911 1)", lay), ("10-year yield (M700071)", y10), ("reserves (M701211)", res),
                    ("current account (M060171 1.1)", ca), ("goods balance (M060171 1.1.1)", gb), ("external debt (M060221 1)", ed)]:
        if len(s) < 20:
            errors.append(f"{name}: {len(s)} observations")
    for d, v in sorted(un.items()):
        pts.append(("unemp", "Q", d, v, "", "MOM via SingStat", "published"))
    ulc = row(tb["M183741"], lambda r: r["seriesNo"] == "1") if "M183741" in tb else {}
    if len(ulc) < 20:
        errors.append(f"unit labour cost (M183741 1): {len(ulc)} observations")
    for d, v in sorted(ulc.items()):
        ago = ulc.get(f"{int(d[:4]) - 1}{d[4:]}")
        if ago:
            pts.append(("ulc", "Q", d, (v / ago - 1) * 100, "", "SingStat", "calculated"))
    for d, v in sorted(lay.items()):
        pts.append(("layoffs", "Q", d, v, "", "MOM via SingStat", "published"))
    for d, v in sorted(y10.items()):
        pts.append(("y10", "M", d, v, "", "MAS via SingStat", "published"))
    for d, v in sorted(res.items()):
        pts.append(("reserves", "M", d, v / 1000, "", "MAS via SingStat", "published"))
    for d, v in sorted(ca.items()):
        if gdp_nom.get(d):
            pts.append(("ca", "Q", d, v / gdp_nom[d] * 100, "", "SingStat", "calculated"))
    for d, v in sorted(gb.items()):
        if gdp_nom.get(d):
            pts.append(("tb", "Q", d, v / gdp_nom[d] * 100, "", "SingStat", "calculated"))

    def back(d, n):
        t = int(d[:4]) * 12 + int(d[5:7]) - 1 - 3 * n
        return f"{t // 12}-{t % 12 + 1:02d}-01"
    for d, v in sorted(ed.items()):
        four = [gdp_nom.get(back(d, i)) for i in range(4)]
        if all(four):
            pts.append(("ext_debt", "Q", d, v / sum(four) * 100, "", "SingStat", "calculated"))

    # IMF WEO, actual years only
    imf = {}
    for k, code in (("gg_bal", "GGXCNL_NGDP"), ("gg_debt", "GGXWDG_NGDP")):
        if from_dir:
            d = json.load(open(Path(from_dir) / f"imf_weo_{code[:6].lower()}.json"))
        else:
            d = imf_get(WEO.format(code=code))
        imf[k] = d
        vals, upd = weo(d)
        if not upd:
            errors.append(f"IMF {code}: no country update date"); continue
        for y, v in sorted(vals.items()):
            if y <= upd - 1:
                pts.append((k, "A", f"{y}-12-01", v, "", "IMF WEO", "published"))

    by = {}
    for p in pts:
        by.setdefault(p[0], []).append(p)
    for k in META:
        n = len(by.get(k, []))
        if n < (8 if k in ("gg_bal", "gg_debt") else 20):
            errors.append(f"{k}: {n} observations")
    if errors:
        raise CheckFailed(errors[:20])
    for k in by:
        by[k].sort(key=lambda p: (p[2], p[1]))
    latest = {k: by[k][-1] for k in META}
    fp = hashlib.sha256(json.dumps([[p[0], p[1], p[2], round(p[3], 4), p[4]] for k in META for p in by[k]]).encode()).hexdigest()[:16]
    if state.get("fingerprint") == fp and not force:
        return {"updated": False, "code": state.get("code"), "summary": f"no change ({state.get('label')})"}
    with gzip.open(RAWDIR / f"inputs_{fp}.json.gz", "wt", encoding="utf-8") as f:
        json.dump({"singstat": tb, "imf": imf}, f, ensure_ascii=False)
    with open(OUT / "sg_macro.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(["indicator", "label", "unit", "measure", "better", "dec", "freq", "date", "value", "status", "source", "method"])
        for k, (label, unit, measure, better, dec) in META.items():
            for _, f, d, v, st, src, method in by[k]:
                w.writerow([k, label, unit, measure, better, dec, f, d, round(v, 4), st, src, method])
    newest = max(p[2] for p in latest.values())
    code = f"M{newest[:7]}-{fp[:6]}"
    label = (f"Latest: GDP {latest['gdp'][2][:7]}, CPI {latest['cpi'][2][:7]}, unemployment {latest['unemp'][2][:7]}, "
             f"balance of payments {latest['ca'][2][:7]}, reserves {latest['reserves'][2][:7]}")
    nlong = write_long(({"country": "SG", "indicator": "macro", "series": k, "label": META[k][0], "measure": META[k][2], "area": "",
                         "freq": p[1], "date": p[2], "value": p[3], "unit": META[k][1], "source": p[5], "release": code}
                        for k in META for p in by[k]), OUT / "long.csv")
    write_release(OUT, {"code": code, "label": label}, [], sum(len(v) for v in by.values()), {"fingerprint": fp, "long_rows": nlong})
    return {"updated": True, "code": code,
            "summary": "; ".join(f"{k} {latest[k][2][:7]} {latest[k][3]:,.2f}" for k in META)}
