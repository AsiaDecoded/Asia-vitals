"""Indonesia external sector (External tab, asked for 10 Dec 2026), from Bank Indonesia's SEKI chapter V:

  V.11 exports by country of destination and V.20 imports by country of origin: monthly, US$ thousand (customs
    data; exports fob, imports cif). Read: United States, China, ASEAN, European Union, Japan, the "Asia and Middle
    East" group and the total. CALCULATED: rest of Asia (and Middle East) = that group less ASEAN, Japan and China;
    rest of world = total less all of these; balance = exports less imports; y/y growth.
  V.1 balance of payments summary: quarterly, US$ million, as published, with BI's provisional marks; the current
    account as % of GDP and reserves in months of imports and government external debt payments are BI's own
    figures. CALCULATED: goods, services and goods-and-services balances as % of GDP in US$ (BPS nominal GDP at
    the quarter's average rupiah rate, as in id_macro).
  V.6 direct investment: quarterly, US$ million, as published: direct investment in Indonesia (BI's "PMA", by direction
    of investment) with its equity and debt parts, and direct investment abroad.
  V.9 official reserve assets: monthly, US$ million. CALCULATED: months of goods imports covered = reserves
    divided by average monthly imports (cif, V.20) over the latest 12 months.

Months are dated from the sheets' own headers (see month_cols); BI's provisional marks (*, **) are kept as status.

  V.13 and V.14 non-oil-and-gas exports by commodity: monthly, US$ thousand and thousand tonnes. Read: agriculture,
    manufacturing, palm oil, iron and steel (a separate row from 2017), coal (with lignite) and the total.
    CALCULATED: other manufactures, and "other" = BPS's total exports (from id_trade_bps, with its oil and gas
    figure) less every named group. Groups bi_coal, bi_palm, bi_manuf_other and bi_total are Bank Indonesia's own
    figures for every month of its tables (from 2005), for shares of its non-oil-and-gas total with no BPS figure in
    them. Written to id_export_commodity.csv (date, measure, group, label, unit, value).

Output data/id/ext/: id_trade_partner.csv (date, flow, partner, label, value in US$ million, yoy, status), id_ext_bop.csv (the
balance of payments rows in the macro-table layout: indicator, label, unit, measure, better, dec, freq, date,
value, status, source, method), id_reserves.csv (date, reserves_bn, imports_avg_bn, cover_months).
"""
import csv
import hashlib
import json
import re

from core import seki
from core.common import DATA, RAW, CheckFailed, read_json, write_long, write_release
from sources.id_macro import seki_quarterly

NAME = "id_ext_seki"
DESCRIPTION = "Indonesia external sector: trade by partner, balance of payments, reserves (Bank Indonesia SEKI V)"
OUT = DATA / "id" / "ext"
RAWDIR = RAW / "id" / "ext"

PARTNERS = {"us": r"amerika serikat", "china": r"republik rakyat (cina|tiongkok)", "asean": r"asean", "eu": r"uni eropa",
            "japan": r"jepang", "asia": r"asia dan timur tengah"}
PLABEL = {"us": "US", "china": "China", "asean": "ASEAN", "eu": "EU", "japan": "Japan", "rest_asia": "Rest of Asia", "row": "RoW", "total": "Total"}
# balance of payments rows: item number in V.1 -> (key, label, better). "better" colours the table's change arrows:
# a higher balance is marked better; imports and financial-account flows are not judged ("none")
BOP = {1: ("ca", "Current account", "up"), 2: ("goods", "Goods", "up"), 3: ("goods_x", "Goods exports", "up"), 4: ("goods_m", "Goods imports", "none"),
       17: ("services", "Services", "up"), 20: ("primary", "Primary income", "up"), 23: ("secondary", "Secondary income", "up"),
       26: ("capital", "Capital account", "up"), 29: ("financial", "Financial account", "none"), 32: ("fdi", "Direct investment", "none"),
       35: ("portfolio", "Portfolio investment", "none"), 40: ("derivatives", "Financial derivatives", "none"), 41: ("other", "Other investment", "none"),
       47: ("errors", "Net errors and omissions", "none"), 48: ("overall", "Overall balance", "up"), 54: ("reserves", "Reserve assets position", "up")}
EXTRA = {55: "cover_bi", 56: "ca_gdp_bi"}


def rows_of(path):
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


MON = {"jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "mei": 5, "jun": 6, "jul": 7, "aug": 8, "agu": 8, "ags": 8, "sep": 9,
       "oct": 10, "okt": 10, "nov": 11, "dec": 12, "des": 12}
STATUS = {"": "", "*": "provisional", "**": "very provisional"}


def month_cols(sh, wb):
    """{column: ('YYYY-MM', status)} for a SEKI sheet with monthly columns. Older sheets date each column with an
    Excel date. The current sheets name the months (Jan ... Dec, * provisional, ** very provisional) with a column
    of annual totals after each December and label the year on one column of each year (its first month in older
    years, its last in recent ones), so months are counted on from the first year and every year label must agree."""
    import xlrd  # noqa: PLC0415
    best = []
    for hr in range(min(12, sh.nrows)):
        d = [(c, v) for c in range(1, sh.ncols) for v in [sh.cell_value(hr, c)]      # first-of-month Excel dates, not data
             if isinstance(v, float) and 30000 < v < 60000 and v.is_integer() and xlrd.xldate_as_tuple(v, wb.datemode)[2] == 1]
        if len(d) > len(best):
            best = d
    if len(best) >= 24:
        return {c: ("%04d-%02d" % xlrd.xldate_as_tuple(v, wb.datemode)[:2], "") for c, v in best}
    for hr in range(min(12, sh.nrows)):
        names = []
        for c in range(1, sh.ncols):
            m = re.fullmatch(r"([A-Za-z]{3})[a-z]*\s*(\**)", str(sh.cell_value(hr, c)).strip())
            if m and m.group(1).lower() in MON:
                names.append((c, MON[m.group(1).lower()], STATUS.get(m.group(2), "provisional")))
        if len(names) < 12:
            continue
        runs, last = [[]], 0
        for c, mo, st in names:
            if mo <= last:
                runs.append([])
            runs[-1].append((c, mo, st))
            last = mo
        base = set()
        for r in range(max(0, hr - 3), hr):
            for c in range(1, sh.ncols):
                v = sh.cell_value(r, c)
                if isinstance(v, float) and 1990 < v < 2100:
                    i = next((i for i, run in enumerate(runs) if run[0][0] <= c <= run[-1][0]), None)
                    if i is not None:
                        base.add(int(v) - i)
        if len(base) != 1 or any(len(run) != 12 for run in runs[:-1]):
            raise CheckFailed([f"sheet {sh.name}: month columns not dated (year labels give first years {sorted(base)}; months per year {[len(r) for r in runs]})"])
        y0 = base.pop()
        return {c: (f"{y0 + i}-{mo:02d}", st) for i, run in enumerate(runs) for c, mo, st in run}
    return {}


def monthly(b, pattern):
    """{'YYYY-MM': (value, status)} for the row whose label matches, from every sheet (later sheets win)."""
    import xlrd  # noqa: PLC0415
    wb = xlrd.open_workbook(file_contents=b)
    rx = re.compile(rf"^(?:[IVX]+\.\s*)?{pattern}(?:\s*\(.*\))?\s*[\d)*¹²³]*$", re.I)
    out = {}
    for sh in wb.sheets():
        cols = month_cols(sh, wb)
        if not cols:
            continue
        row = next((r for r in range(sh.nrows) for c in range(min(4, sh.ncols))
                    if isinstance(sh.cell_value(r, c), str) and rx.match(sh.cell_value(r, c).strip())), None)
        if row is None:
            continue
        for c, (m, st) in cols.items():
            v = sh.cell_value(row, c)
            if isinstance(v, float):
                out[m] = (v, st)
    return out


COMMODITY = {      # group -> label pattern of its row in V.13 (values) and V.14 (volumes); labels differ between sheets
    "agri": r"(?:A\.\s*)?Hasil pertanian",
    "manuf": r"(?:B\.\s*)?Hasil (?:industri|manufaktur)",
    "palm": r"Minyak (?:kelapa )?sawit",
    "iron": r"Besi\s*/\s*baja",
    "coal": r"Batubara",
    "lignite": r"Lignit",
    "total": r"(?:III\.\s*)?Jumlah(?:, fob)?",
}
CLABEL = {"coal": "Coal", "palm": "Palm oil", "iron": "Iron and steel", "manuf_other": "Other manufactures", "agri": "Agriculture",
          "oil_gas": "Oil and gas", "other": "Other", "total": "Total",
          "bi_coal": "Coal (Bank Indonesia)", "bi_palm": "Palm oil (Bank Indonesia)", "bi_manuf_other": "Manufactures less palm oil (Bank Indonesia)",
          "bi_total": "Non-oil and gas total (Bank Indonesia)"}


def by_commodity(table):
    """{group: {'YYYY-MM': value}} from a SEKI non-oil-and-gas export table by commodity (V.13 values, US$ thousand;
    V.14 volumes, thousand tonnes): the rows in COMMODITY, read from every sheet (later sheets win). Lignite is a
    separate row only in the current sheet (older sheets count it in coal), so coal here is coal plus lignite; iron
    and steel is a separate row only in the current sheet (from 2017)."""
    b, lm = seki.download(table)
    got = {k: {m: v for m, (v, _) in monthly(b, p).items()} for k, p in COMMODITY.items()}
    coal = {m: v + got["lignite"].get(m, 0.0) for m, v in got["coal"].items()}
    return {"agri": got["agri"], "manuf": got["manuf"], "palm": got["palm"], "iron": got["iron"], "coal": coal, "total": got["total"]}, lm, b


def by_partner(table, total):
    b, lm = seki.download(table)
    got = {k: monthly(b, p) for k, p in PARTNERS.items()}
    got["total"] = monthly(b, total)
    return got, lm, b


def update(force=False, **_):
    OUT.mkdir(parents=True, exist_ok=True)
    RAWDIR.mkdir(parents=True, exist_ok=True)
    state = read_json(OUT / "release.json", {}) or {}
    errors, warnings = [], []

    # ---- trade by partner, monthly (US$ thousand -> million)
    flows, stamps, raws, status = {}, {}, {}, {"exports": {}, "imports": {}}
    for flow, table, total in (("exports", "5_11", r"jumlah,? fob"), ("imports", "5_20", r"jumlah,? cif")):
        got, stamps[flow], raws[table] = by_partner(table, total)
        miss = [k for k, v in got.items() if len(v) < 60]
        if miss:
            errors.append(f"{flow} (V.{table[2:]}): rows not read or too short: {miss}")
            continue
        months = sorted(set(got["total"]))
        out = {}
        for m in months:
            v = {k: got[k][m][0] if m in got[k] else None for k in got}
            if any(x is None for x in v.values()):
                continue
            rest_asia = v["asia"] - v["asean"] - v["japan"] - v["china"]
            row = v["total"] - v["us"] - v["eu"] - v["asia"]
            if rest_asia < -1 or row < -1:
                errors.append(f"{flow} {m}: parts exceed their total ({v})")
            out[m] = {"us": v["us"], "china": v["china"], "asean": v["asean"], "eu": v["eu"], "japan": v["japan"],
                      "rest_asia": rest_asia, "row": row, "total": v["total"]}
            out[m] = {k: x / 1000 for k, x in out[m].items()}
            status[flow][m] = got["total"][m][1]
        flows[flow] = out
    if errors:
        raise CheckFailed(errors[:12])
    months = sorted(set(flows["exports"]) & set(flows["imports"]))
    flows["balance"] = {m: {k: flows["exports"][m][k] - flows["imports"][m][k] for k in PLABEL} for m in months}
    gaps = [a for a, b in zip(months, months[1:]) if (int(b[:4]) * 12 + int(b[5:])) - (int(a[:4]) * 12 + int(a[5:])) != 1]
    if gaps:
        warnings.append(f"trade by partner: months missing after {gaps[:8]}")
    trade = []
    for flow in ("exports", "imports", "balance"):
        for m in sorted(flows[flow]):
            ago = f"{int(m[:4]) - 1}{m[4:]}"
            for k in PLABEL:
                v, a = flows[flow][m][k], flows[flow].get(ago, {}).get(k)
                st = status["exports"].get(m, "") or status["imports"].get(m, "") if flow == "balance" else status[flow].get(m, "")
                trade.append({"date": f"{m}-01", "flow": flow, "partner": k, "label": PLABEL[k], "value": round(v, 3),
                              "yoy": "" if flow == "balance" or not a or a <= 0 else round((v / a - 1) * 100, 3), "status": st})

    # ---- balance of payments, quarterly (V.1)
    bop, lm1, b1, seen = seki_quarterly("5_1", set(BOP) | set(EXTRA))
    if len(bop[1]) < 40:
        errors.append(f"V.1 not read: {seen}")
        raise CheckFailed(errors)
    qdate = lambda q: f"{q[:4]}-{(int(q[-1]) - 1) * 3 + 1:02d}-01"  # noqa: E731
    gdp = {r["date"]: float(r["nominal_level"]) for r in rows_of(DATA / "id" / "gdp" / "id_gdp.csv") if int(r["code"]) == 800 and r["nominal_level"] not in ("", None)}
    fx = {r["date"][:7]: float(r["avg"]) for r in rows_of(DATA / "id" / "fx" / "id_fx_monthly.csv") if r["avg"] not in ("", None)}
    gdp_usd = {}
    for d, v in gdp.items():
        y, m0 = int(d[:4]), int(d[5:7])
        rates = [fx.get(f"{y}-{m0 + i:02d}") for i in range(3)]
        if all(rates):
            gdp_usd[f"{y}-Q{(m0 - 1) // 3 + 1}"] = v / (sum(rates) / 3) * 1000      # US$ million
    table = []     # macro-table layout
    def add(key, label, unit, measure, better, dec, q, v, st, method):
        table.append({"indicator": key, "label": label, "unit": unit, "measure": measure, "better": better, "dec": dec, "freq": "Q",
                      "date": qdate(q), "value": round(v, 4), "status": st, "source": "Bank Indonesia" + (", BPS" if method == "calculated" else ""), "method": method})
    for item, (key, label, better) in BOP.items():
        for q, (v, st) in sorted(bop[item].items()):
            add(key, label, "US$ bn", "level", better, 1, q, v / 1000, st, "published")
    for q in sorted(bop[2]):
        if q in bop[17]:
            add("gs", "Goods and services", "US$ bn", "level", "up", 1, q, (bop[2][q][0] + bop[17][q][0]) / 1000, bop[2][q][1], "calculated")
        if q in gdp_usd:
            for key, label, items in (("goods_gdp", "Goods balance", (2,)), ("services_gdp", "Services balance", (17,)), ("gs_gdp", "Goods and services balance", (2, 17))):
                if all(q in bop[i] for i in items):
                    add(key, label, "% of GDP", "pct", "up", 1, q, sum(bop[i][q][0] for i in items) / gdp_usd[q] * 100, bop[2][q][1], "calculated")
    for q, (v, st) in sorted(bop[56].items()):
        add("ca_gdp", "Current account balance", "% of GDP", "pct", "up", 1, q, v, st, "published")
    # ---- direct investment by direction (V.6): in Indonesia (PMA) and abroad, with the equity / debt split of inflows
    fdi, lm6, b6, seen6 = seki_quarterly("5_6", {1, 12, 15, 16, 17})
    seen += seen6
    if len(fdi[15]) < 40:
        errors.append(f"V.6 direct investment in Indonesia not read: {seen6}")
        raise CheckFailed(errors)
    for item, key, label, better in ((15, "fdi_in", "Direct investment in Indonesia", "up"), (16, "fdi_in_equity", "Direct investment in Indonesia: equity capital", "up"),
                                     (17, "fdi_in_debt", "Direct investment in Indonesia: debt instruments", "none"), (12, "fdi_abroad", "Direct investment abroad", "none")):
        for q, (v, st) in sorted(fdi[item].items()):
            add(key, label, "US$ bn", "level", better, 1, q, v / 1000, st, "published")
    for q, (v, _) in fdi[1].items():
        if q in bop[32] and abs(v - bop[32][q][0]) > 1.5:
            warnings.append(f"{q}: direct investment V.6 {v:,.1f} vs V.1 {bop[32][q][0]:,.1f}")
    for q in fdi[15]:
        parts = [fdi[i].get(q, (None,))[0] for i in (16, 17)]
        if None not in parts and abs(sum(parts) - fdi[15][q][0]) > 1.5:
            errors.append(f"{q}: direct investment in Indonesia: equity + debt {sum(parts):.1f} vs {fdi[15][q][0]}")
    for q, (v, st) in sorted(bop[55].items()):
        add("cover_bi", "Reserves, months of imports and government external debt payments", "Months", "level", "up", 1, q, v, st, "published")
    for q, (v, _) in bop[1].items():
        if q in gdp_usd and q in bop[56] and q >= "2016-Q1" and abs(v / gdp_usd[q] * 100 - bop[56][q][0]) > 0.25:
            warnings.append(f"{q}: current account / GDP calculated {v / gdp_usd[q] * 100:.2f}% vs BI {bop[56][q][0]}%")
    for q in bop[1]:        # the summary's own sums
        parts = [bop[i].get(q, (None,))[0] for i in (2, 17, 20, 23)]
        if None not in parts and abs(sum(parts) - bop[1][q][0]) > 1.5:
            errors.append(f"{q}: goods + services + incomes {sum(parts):.1f} vs current account {bop[1][q][0]}")

    # ---- exports by commodity group, monthly: values (V.13, US$ thousand -> million) and volumes (V.14, thousand
    # tonnes), non-oil and gas; oil and gas and the total from BPS (data/id/trade/id_trade.csv). CALCULATED: other
    # manufactures = manufacturing less palm oil and iron and steel; other = BPS total less every named group (other
    # mining, other goods, and the difference between BI's and BPS's non-oil-and-gas totals).
    bps_m = {}
    with open(DATA / "id" / "trade" / "id_trade.csv", newline="", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            if r["series"] in ("exports_total", "exports_oilgas", "exports_total_vol", "exports_oilgas_vol"):
                bps_m.setdefault(r["series"], {})[r["date"][:7]] = float(r["value"])
    commodity, cstamp = [], {}
    for measure, tbl, scale, tot, og, unit in (("value", "5_13", 1000.0, "exports_total", "exports_oilgas", "US$ million"),
                                                ("volume", "5_14", 1.0, "exports_total_vol", "exports_oilgas_vol", "thousand tonnes")):
        g, cstamp[measure], raws[tbl] = by_commodity(tbl)
        short = [k for k in ("agri", "manuf", "palm", "coal", "total") if len(g[k]) < 60]
        if short:
            errors.append(f"V.{tbl[2:]} exports by commodity: rows not read or too short: {short}")
            continue
        off = [m for m in g["total"] if m in bps_m.get(tot, {}) and m in bps_m.get(og, {})
               and abs(g["total"][m] / scale / (bps_m[tot][m] - bps_m[og][m]) - 1) > 0.05]
        if off:
            warnings.append(f"exports by commodity ({measure}): BI's non-oil-and-gas total differs from BPS's by more than 5% in {len(off)} months, e.g. {off[:4]}")
        # Bank Indonesia only (groups bi_...), every month of its tables: coal (with lignite), palm oil, other
        # manufactures (manufactures less palm oil) and its own non-oil-and-gas total
        for m in sorted(g["total"]):
            if any(m not in g[k] for k in ("manuf", "palm", "coal")):
                continue
            for k, x in (("bi_coal", g["coal"][m]), ("bi_palm", g["palm"][m]), ("bi_manuf_other", g["manuf"][m] - g["palm"][m]), ("bi_total", g["total"][m])):
                commodity.append({"date": f"{m}-01", "measure": measure, "group": k, "label": CLABEL[k], "unit": unit, "value": round(x / scale, 3)})
        for m in sorted(g["total"]):
            if m not in bps_m.get(tot, {}) or m not in bps_m.get(og, {}) or any(m not in g[k] for k in ("agri", "manuf", "palm", "coal")):
                continue
            v = {k: g[k][m] / scale for k in ("agri", "manuf", "palm", "coal")}
            iron = g["iron"].get(m)
            row = {"coal": v["coal"], "palm": v["palm"], "iron": None if iron is None else iron / scale,
                   "manuf_other": v["manuf"] - v["palm"] - (0.0 if iron is None else iron / scale), "agri": v["agri"], "oil_gas": bps_m[og][m]}
            row["other"] = bps_m[tot][m] - sum(x for x in row.values() if x is not None)
            row["total"] = bps_m[tot][m]
            for k, x in row.items():
                if x is not None:
                    commodity.append({"date": f"{m}-01", "measure": measure, "group": k, "label": CLABEL[k], "unit": unit, "value": round(x, 3)})
    if errors:
        raise CheckFailed(errors[:12])

    # ---- reserves, monthly (V.9), and months of imports (calculated)
    b9, lm9 = seki.download("5_9")
    res = {m: v for m, (v, _) in monthly(b9, r"total").items()}
    if len(res) < 60:
        errors.append(f"V.9 reserves: {len(res)} months read")
    imports = {m: flows["imports"][m]["total"] for m in flows["imports"]}
    reserves = []
    for m in sorted(res):
        y, mo = int(m[:4]), int(m[5:])
        last12 = [imports.get(f"{(y * 12 + mo - 1 - i) // 12}-{(y * 12 + mo - 1 - i) % 12 + 1:02d}") for i in range(12)]
        avg = sum(last12) / 12 if all(x is not None for x in last12) else None
        reserves.append({"date": f"{m}-01", "reserves_bn": round(res[m] / 1000, 3), "imports_avg_bn": "" if avg is None else round(avg / 1000, 3),
                         "cover_months": "" if avg is None else round(res[m] / avg, 2)})
    for q, (v, _) in bop[54].items():       # quarter-end reserves in V.9 against the balance-of-payments memo row
        m = f"{q[:4]}-{int(q[-1]) * 3:02d}"
        if m in res and q >= "2016-Q1" and abs(res[m] - v) > 5:
            warnings.append(f"{q}: reserves V.9 {res[m]:,.0f} vs V.1 memo {v:,.0f}")
    if errors:
        raise CheckFailed(errors[:12])

    lt, lq, lr = months[-1], max(bop[1]), max(res)
    if state.get("trade") and lt < state["trade"]:
        raise CheckFailed([f"trade: latest {lt} is before the stored {state['trade']}"])
    fp = hashlib.sha256(json.dumps([[r["date"], r["flow"], r["partner"], r["value"]] for r in trade[-2000:]] + [[r["indicator"], r["date"], r["value"], r["status"]] for r in table]
                                   + [[r["date"], r["reserves_bn"]] for r in reserves] + [[r["date"], r["measure"], r["group"], r["value"]] for r in commodity[-1500:]]).encode()).hexdigest()[:16]
    if state.get("fingerprint") == fp and not force:
        return {"updated": False, "code": state.get("code"), "summary": f"no change ({state.get('label')})"}
    for name, rows in (("id_trade_partner.csv", trade), ("id_ext_bop.csv", table), ("id_reserves.csv", reserves), ("id_export_commodity.csv", commodity)):
        with open(OUT / name, "w", newline="", encoding="utf-8") as fh:
            w = csv.DictWriter(fh, fieldnames=list(rows[0]), lineterminator="\n")
            w.writeheader()
            w.writerows(rows)
    for t, b in list(raws.items()) + [("5_1", b1), ("5_6", b6), ("5_9", b9)]:
        (RAWDIR / f"TABEL{t}.xls").write_bytes(b)
    code = f"X{lt}-{fp[:6]}"
    label = f"Trade by partner to {lt}; balance of payments to {lq}; reserves to {lr}"
    nlong = write_long(({"country": "ID", "indicator": "ext", "series": r["indicator"], "label": r["label"], "measure": r["measure"], "area": "", "freq": "Q",
                         "date": r["date"], "value": r["value"], "unit": r["unit"], "source": r["source"], "release": code} for r in table), OUT / "long.csv")
    write_release(OUT, {"code": code, "label": label, "seki_v1": lm1, "seki_v6": lm6, "seki_v9": lm9, "seki_v11": stamps["exports"], "seki_v20": stamps["imports"]}, warnings,
                  len(trade) + len(table) + len(reserves), {"fingerprint": fp, "long_rows": nlong, "trade": lt, "bop": lq, "reserves": lr, "sheets": seen})
    x, im = flows["exports"][lt], flows["imports"][lt]
    cov = [r for r in reserves if r["cover_months"] != ""][-1]
    return {"updated": True, "code": code, "warnings": warnings,
            "summary": f"trade {months[0]}..{lt}: exports {x['total']:,.0f}, imports {im['total']:,.0f} US$ mn; exports by partner {json.dumps({k: round(v) for k, v in x.items()})}; "
                       f"BoP {min(bop[1])}..{lq}: CA {bop[1][lq][0]:,.0f}, goods {bop[2][lq][0]:,.0f}, services {bop[17][lq][0]:,.0f}, FDI in Indonesia {fdi[15][max(fdi[15])][0]:,.0f} ({max(fdi[15])}); "
                       f"reserves {min(res)}..{lr} {res[lr]:,.0f}, cover {cov['cover_months']} months ({cov['date'][:7]}) | {seen}"}
