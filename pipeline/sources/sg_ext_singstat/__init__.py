"""Singapore External tab (asked for 12 Dec 2026): merchandise trade, balance of payments, reserves, investment position.

Read from this repo's own files (their sources run first), not downloaded again:
  data/sg/trade/trade_sg.csv (source trade_sg; Enterprise Singapore via SingStat, S$ plus US$ at BIS rates):
    total exports, domestic exports, re-exports and imports (M451001), by market (M451491, M451501, M451511; exports by
    market and EU are trade_sg's sums), electronics domestic exports (M450981) and re-exports (M451131).
  data/sg/gdp/sg_gdp.csv: nominal GDP, current prices, not seasonally adjusted (M015651), for the % of GDP ratios.
  data/sg/macro/sg_macro.csv: gross external debt % of GDP (M060221, as sg_macro calculates it) for the table.
  data/sg/fx/sg_fx_daily.csv: BIS daily S$ per US$, averaged by month (core.trade.fx_monthly).
Downloaded here (SingStat Table Builder):
  M451001 rows trade_sg does not keep (it keeps the totals only): oil and non-oil domestic exports (4.1, 4.2: NODX)
    and oil and non-oil re-exports (5.1, 5.2), S$ thousand.
  M450981 row 2, non-electronic products (non-electronics NODX; trade_sg keeps row 1, electronics).
  M451481 merchandise trade at 2023 prices, not seasonally adjusted: total imports (2) and exports (3) (a table
    trade_sg does not read).
  M060171 balance of payments, quarterly, S$ million (the table sg_macro reads), all rows used here.
  M060241 international investment position, end of quarter, S$ million (from Q4 2013).
  M701211 official foreign reserves, US$ million, end of month (the table sg_macro reads).
Calculated (approved 12 Dec 2026): US$ at BIS rates (monthly flows at the month's average rate, quarterly flows at the
quarter's average of the monthly rates, end-quarter positions at the quarter's last month); balance of payments items
as % of the quarter's nominal GDP; investment position as % of the last four quarters' nominal GDP; NODX y/y and the
contributions of electronics and non-electronics NODX to it (both published in M450981, adding to NODX); reserves import
cover (reserves / average monthly merchandise imports, US$, over the last 12 months).

Outputs (data/sg/ext/):
  sg_ext_monthly.csv  series, date, sgd_mn, usd_mn, value, unit, method, table
  sg_ext_bop.csv      series, date, sgd_mn, usd_mn, pct_gdp, table (quarterly; IIP positions at end-quarter)
  sg_ext_partners.csv flow, partner, date, usd_mn (US, CN, HK, TW, KR, JP, MY, ID, EU and WLD, from trade_sg.csv)
  sg_ext_table.csv    the balance of payments sparkline table, in sg_macro's layout
"""
import csv
import gzip
import hashlib
import json
from pathlib import Path

from core import singstat, trade
from core.common import DATA, RAW, CheckFailed, read_json, write_long, write_release

NAME = "sg_ext_singstat"
DESCRIPTION = "Singapore External tab: NODX, oil, 2023-price trade, balance of payments, IIP, reserves (SingStat)"
OUT = DATA / "sg" / "ext"
RAWDIR = RAW / "sg" / "ext"
MON = {m: i + 1 for i, m in enumerate(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"])}
QM = {"1Q": "01", "2Q": "04", "3Q": "07", "4Q": "10"}
PARTNERS = ["WLD", "US", "CN", "HK", "TW", "KR", "JP", "MY", "ID", "EU"]

# trade rows trade_sg.csv does not hold: (series, table, seriesNo); all S$ thousand
TRADE = [("oil_dx", "M451001", "4.1"), ("nodx", "M451001", "4.2"), ("oil_rx", "M451001", "5.1"), ("norx", "M451001", "5.2"),
         ("nodx_nonelec", "M450981", "2"), ("imports_real", "M451481", "2"), ("exports_real", "M451481", "3")]
BOP_ROWS = {        # M060171 seriesNo -> series
    "1": "overall", "1.1": "ca", "1.1.1": "goods", "1.1.1.1": "goods_x", "1.1.1.2": "goods_m", "1.1.2": "services",
    "1.1.2.1": "svc_x", "1.1.2.2": "svc_m", "1.1.3": "primary", "1.1.4": "secondary", "1.2": "capfin", "1.2.2": "fin",
    "1.2.2.1": "fin_direct", "1.2.2.2": "fin_portfolio", "1.2.2.3": "fin_deriv", "1.2.2.4": "fin_other", "1.3": "errors",
    "2": "reserve_assets",
}
SVC = {"3": "transport", "4": "travel", "5": "insurance", "8": "financial", "9": "telecom", "10": "ip", "12": "business"}
IIP_ROWS = {"1": "iip_net", "1.1": "iip_assets", "1.2": "iip_liab"}


def num(x):
    try:
        return float(str(x).replace(",", "")) if x not in ("", None, "-", "na") else None
    except ValueError:
        return None


def pdate(key):
    y, p = key.split()
    return f"{y}-{QM[p]}-01" if p in QM else f"{y}-{MON[p]:02d}-01"


def rowmap(table, pred):
    r = next((r for r in table["rows"] if pred(r)), None)
    if r is None:
        return {}
    return {pdate(c["key"]): num(c["value"]) for c in r["columns"] if num(c["value"]) is not None}


def rows_of(path):
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def qkey(d):
    m = (int(d[5:7]) - 1) // 3 * 3 + 1
    return f"{d[:4]}-{m:02d}-01"


def back(d, months):
    t = int(d[:4]) * 12 + int(d[5:7]) - 1 - months
    return f"{t // 12}-{t % 12 + 1:02d}-01"


def update(force=False, from_dir=None, **_):
    OUT.mkdir(parents=True, exist_ok=True)
    RAWDIR.mkdir(parents=True, exist_ok=True)
    state = read_json(OUT / "release.json", {}) or {}
    errors = []
    fx = trade.fx_monthly("sg")                       # 'YYYY-MM' -> S$ per US$
    fxq = {}
    for ym, r in fx.items():
        fxq.setdefault(qkey(ym + "-01"), []).append(r)
    fxq = {q: sum(v) / len(v) for q, v in fxq.items() if len(v) == 3}

    # ---- monthly trade --------------------------------------------------------------------------------------------
    mon = []      # (series, date, sgd_mn, usd_mn, value, unit, method, table)
    tr = {}
    for r in rows_of(DATA / "sg" / "trade" / "trade_sg.csv"):
        if r["product"] not in ("TOTAL", "electronic_products") or r["partner"] not in PARTNERS:
            continue
        v, u = num(r["value"]), num(r["usd_mn"])
        if v is None:
            continue
        sgd = v / 1000 if r["unit"] == "SGD thousand" else v
        tr[(r["flow"], r["partner"], r["product"], r["date"])] = (sgd, u, r["series"].split()[0])
    for (flow, p, prod, d), (sgd, u, tid) in sorted(tr.items()):
        if p == "WLD":
            key = flow if prod == "TOTAL" else ("nodx_elec" if flow == "domestic_exports" else "rx_elec")
            mon.append((key, d, sgd, u, None, "", "published (US$ calculated at BIS rates)", f"{tid} via trade_sg"))
    tables = {}
    for t in sorted({t for _, t, _ in TRADE} | {"M060171", "M060241", "M701211"}):
        tables[t] = json.load(gzip.open(Path(from_dir) / f"{t}.json.gz", "rt")) if from_dir else singstat.table(t)
    for key, tid, sn in TRADE:
        s = rowmap(tables[tid], lambda r, sn=sn: r["seriesNo"] == sn)
        if len(s) < 240:
            errors.append(f"{key} ({tid} {sn}): {len(s)} observations")
        unit = (next((r.get("uoM") for r in tables[tid]["rows"] if r["seriesNo"] == sn), "") or "").lower()
        if "thousand" not in unit:
            errors.append(f"{key} ({tid} {sn}): unit {unit}")
        scale = 1 / 1000
        for d, v in sorted(s.items()):
            sgd = v * scale
            rate = fx.get(d[:7])
            mon.append((key, d, sgd, sgd / rate if rate else None, None, "", "published (US$ calculated at BIS rates)", tid))
    bym = {}
    for m in mon:
        bym.setdefault(m[0], {})[m[1]] = m
    # NODX y/y and the contributions of electronics and non-electronics NODX (calculated; both parts published)
    nd, el, ne = bym.get("nodx", {}), bym.get("nodx_elec", {}), bym.get("nodx_nonelec", {})
    for d, m in sorted(nd.items()):
        ago = nd.get(back(d, 12))
        if not ago:
            continue
        mon.append(("nodx_yoy", d, None, None, (m[2] / ago[2] - 1) * 100, "% y/y", "calculated", "M451001"))
        for k, part in (("nodx_elec_ctb", el), ("nodx_nonelec_ctb", ne)):
            if d in part and back(d, 12) in part:
                mon.append((k, d, None, None, (part[d][2] - part[back(d, 12)][2]) / ago[2] * 100, "ppt", "calculated", "M450981, M451001"))
        if d in el and d in ne and abs(el[d][2] + ne[d][2] - m[2]) > 0.5:
            errors.append(f"{d}: electronics plus non-electronics NODX {el[d][2] + ne[d][2]:.1f} is not NODX {m[2]:.1f}")
    # reserves (published, US$ million) and import cover (calculated)
    res = rowmap(tables["M701211"], lambda r: r["seriesNo"] == "1")
    imp = {d: m[3] for d, m in bym.get("imports", {}).items() if m[3]}
    for d, v in sorted(res.items()):
        mon.append(("reserves", d, None, v, None, "US$ million", "published", "M701211"))
        last12 = [imp.get(back(d, i)) for i in range(12)]
        if all(last12):
            mon.append(("import_cover", d, None, None, v / (sum(last12) / 12), "months", "calculated", "M701211, M451001"))
    for k, n in (("nodx", 240), ("oil_dx", 240), ("reserves", 240), ("import_cover", 120), ("nodx_yoy", 200)):
        have = sum(1 for m in mon if m[0] == k)
        if have < n:
            errors.append(f"{k}: {have} months")

    # ---- quarterly balance of payments and investment position ----------------------------------------------------
    gdp = {r["date"]: num(r["nominal_level_orig"]) for r in rows_of(DATA / "sg" / "gdp" / "sg_gdp.csv") if r["component"] == "GDP" and num(r["nominal_level_orig"])}
    bop = []      # (series, date, sgd_mn, usd_mn, pct_gdp, table)
    for sn, key in BOP_ROWS.items():
        s = rowmap(tables["M060171"], lambda r, sn=sn: r["seriesNo"] == sn)
        if len(s) < (40 if key == "fin_deriv" else 100):
            errors.append(f"M060171 {sn} {key}: {len(s)} quarters")
        for d, v in sorted(s.items()):
            bop.append((key, d, v, v / fxq[d] if d in fxq else None, v / gdp[d] * 100 if gdp.get(d) else None, "M060171"))
    for flow, base in (("x", "1.1.2.1"), ("m", "1.1.2.2")):
        for sub, key in SVC.items():
            s = rowmap(tables["M060171"], lambda r, sn=f"{base}.{sub}": r["seriesNo"] == sn)
            if len(s) < 40:
                errors.append(f"M060171 {base}.{sub}: {len(s)} quarters")
            for d, v in sorted(s.items()):
                bop.append((f"svc_{flow}_{key}", d, v, v / fxq[d] if d in fxq else None, None, "M060171"))
    for sn, key in IIP_ROWS.items():
        s = rowmap(tables["M060241"], lambda r, sn=sn: r["seriesNo"] == sn)
        if len(s) < 40:
            errors.append(f"M060241 {sn}: {len(s)} quarters")
        for d, v in sorted(s.items()):
            rate = fx.get(back(d, -2)[:7])            # the quarter's last month
            four = [gdp.get(back(d, 3 * i)) for i in range(4)]
            bop.append((key, d, v, v / rate if rate else None, v / sum(four) * 100 if all(four) else None, "M060241"))
    if errors:
        raise CheckFailed(errors[:20])

    # ---- partners (from trade_sg.csv, US$) ----------------------------------------------------------------------
    part = [(flow, p, d, u) for (flow, p, prod, d), (sgd, u, tid) in sorted(tr.items())
            if prod == "TOTAL" and flow in ("exports", "imports") and u is not None and d >= "2003-01-01"]

    # ---- the balance of payments sparkline table (sg_macro layout) ----------------------------------------------
    META = {
        "ca": ("Current account balance", "% of GDP", "pct", "up", 1), "goods": ("Goods balance", "% of GDP", "pct", "up", 1),
        "services": ("Services balance", "% of GDP", "pct", "up", 1), "primary": ("Primary income balance", "% of GDP", "pct", "up", 1),
        "secondary": ("Secondary income balance", "% of GDP", "pct", "up", 1), "fin": ("Financial account (net)", "% of GDP", "pct", "none", 1),
        "fin_direct": ("Direct investment", "% of GDP", "pct", "none", 1), "fin_portfolio": ("Portfolio investment", "% of GDP", "pct", "none", 1),
        "fin_other": ("Other investment", "% of GDP", "pct", "none", 1), "reserve_assets": ("Reserve assets", "% of GDP", "pct", "none", 1),
        "overall": ("Overall balance", "% of GDP", "pct", "up", 1), "iip_net": ("Net international investment position", "% of GDP", "pct", "up", 0),
        "reserves": ("Official foreign reserves", "US$ bn", "level", "up", 1), "import_cover": ("Import cover", "Months", "level", "up", 1),
        "ext_debt": ("Gross external debt", "% of GDP", "pct", "down", 0),
    }
    tab = []
    for key, d, sgd, usd, pct, tid in bop:
        if key in META and pct is not None:
            tab.append((key, "Q", d, pct, "SingStat", "calculated"))
    for key, d, sgd, usd, val, unit, method, tid in mon:
        if key == "reserves":
            tab.append((key, "M", d, usd / 1000, "MAS via SingStat", "published"))
        elif key == "import_cover":
            tab.append((key, "M", d, val, "MAS, Enterprise Singapore via SingStat", "calculated"))
    for r in rows_of(DATA / "sg" / "macro" / "sg_macro.csv"):
        if r["indicator"] == "ext_debt":
            tab.append(("ext_debt", r["freq"], r["date"], float(r["value"]), "SingStat", "calculated"))

    payload = [sorted(mon, key=lambda m: (m[0], m[1])), sorted(bop, key=lambda b: (b[0], b[1])), part]
    fp = hashlib.sha256(json.dumps(payload, default=str).encode()).hexdigest()[:16]
    lastm = max(m[1] for m in mon if m[0] == "nodx")
    lastq = max(b[1] for b in bop if b[0] == "ca")
    code = f"X{lastm[:7]}q{lastq[:7]}-{fp[:6]}"
    if state.get("fingerprint") == fp and not force:
        return {"updated": False, "code": state.get("code"), "summary": f"no change ({state.get('label')})"}
    with gzip.open(RAWDIR / f"inputs_{fp}.json.gz", "wt", encoding="utf-8") as f:
        json.dump(tables, f, ensure_ascii=False)
    rnd = lambda v, n=4: "" if v is None else round(v, n)  # noqa: E731
    with open(OUT / "sg_ext_monthly.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(["series", "date", "sgd_mn", "usd_mn", "value", "unit", "method", "table"])
        for m in payload[0]:
            w.writerow([m[0], m[1], rnd(m[2]), rnd(m[3]), rnd(m[4]), m[5], m[6], m[7]])
    with open(OUT / "sg_ext_bop.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(["series", "date", "sgd_mn", "usd_mn", "pct_gdp", "table"])
        for b in payload[1]:
            w.writerow([b[0], b[1], rnd(b[2]), rnd(b[3]), rnd(b[4]), b[5]])
    with open(OUT / "sg_ext_partners.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(["flow", "partner", "date", "usd_mn"])
        for p in part:
            w.writerow([p[0], p[1], p[2], rnd(p[3])])
    with open(OUT / "sg_ext_table.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(["indicator", "label", "unit", "measure", "better", "dec", "freq", "date", "value", "status", "source", "method"])
        for key, (label, unit, measure, better, dec) in META.items():
            for k, f, d, v, src, method in sorted(t for t in tab if t[0] == key):
                w.writerow([key, label, unit, measure, better, dec, f, d, round(v, 4), "", src, method])
    label = f"Latest: merchandise trade {lastm[:7]}, balance of payments {lastq[:7]}"
    nlong = write_long(({"country": "SG", "indicator": "ext", "series": m[0], "label": m[0], "measure": "level" if m[4] is None else "rate",
                         "area": "", "freq": "M", "date": m[1], "value": m[2] if m[4] is None and m[2] is not None else (m[4] if m[4] is not None else m[3]),
                         "unit": "S$ million" if m[4] is None and m[2] is not None else (m[5] or "US$ million"), "source": m[7], "release": code}
                        for m in payload[0]), OUT / "long.csv")
    write_release(OUT, {"code": code, "label": label}, [], len(mon) + len(bop) + len(part), {"fingerprint": fp, "long_rows": nlong})
    return {"updated": True, "code": code, "summary": f"{label}; {len(mon)} monthly, {len(bop)} quarterly, {len(part)} partner rows"}
