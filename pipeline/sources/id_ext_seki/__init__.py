"""Indonesia external sector (External tab, asked for 10 Dec 2026), from Bank Indonesia's SEKI chapter V:

  V.11 exports by country of destination and V.20 imports by country of origin: monthly, US$ thousand (customs
    data; exports fob, imports cif). Read: United States, China, ASEAN, European Union, Japan, the "Asia and Middle
    East" group and the total. CALCULATED: rest of Asia (and Middle East) = that group less ASEAN, Japan and China;
    rest of world = total less all of these; balance = exports less imports; y/y growth.
  V.1 balance of payments summary: quarterly, US$ million, as published, with BI's provisional marks; the current
    account as % of GDP and reserves in months of imports and government external debt payments are BI's own
    figures. CALCULATED: goods, services and goods-and-services balances as % of GDP in US$ (BPS nominal GDP at
    the quarter's average rupiah rate, as in id_macro).
  V.9 official reserve assets: monthly, US$ million. CALCULATED: months of goods imports covered = reserves
    divided by average monthly imports (cif, V.20) over the latest 12 months.

Output data/id/ext/: id_trade_partner.csv (date, flow, partner, value in US$ million, yoy), id_ext_bop.csv (the
balance of payments rows in the macro-table layout: indicator, label, unit, measure, better, dec, freq, date,
value, status, source, method), id_reserves.csv (date, reserves_bn, imports_avg_bn, cover_months).
"""
import csv
import hashlib
import json
import re

from core import seki
from core.common import DATA, RAW, CheckFailed, read_json, write_long, write_release
from sources.id_cons_alt import seki_monthly
from sources.id_macro import seki_quarterly

NAME = "id_ext_seki"
DESCRIPTION = "Indonesia external sector: trade by partner, balance of payments, reserves (Bank Indonesia SEKI V)"
OUT = DATA / "id" / "ext"
RAWDIR = RAW / "id" / "ext"

PARTNERS = {"us": r"amerika serikat", "china": r"republik rakyat (cina|tiongkok)", "asean": r"asean", "eu": r"uni eropa",
            "japan": r"jepang", "asia": r"asia dan timur tengah"}
PLABEL = {"us": "US", "china": "China", "asean": "ASEAN", "eu": "EU", "japan": "Japan", "rest_asia": "Rest of Asia", "row": "RoW", "total": "Total"}
# balance of payments rows: item number in V.1 -> (key, label, better)
BOP = {1: ("ca", "Current account", "up"), 2: ("goods", "Goods", "up"), 3: ("goods_x", "Goods exports", "up"), 4: ("goods_m", "Goods imports", "none"),
       17: ("services", "Services", "up"), 20: ("primary", "Primary income", "up"), 23: ("secondary", "Secondary income", "up"),
       26: ("capital", "Capital account", "up"), 29: ("financial", "Financial account", "up"), 32: ("fdi", "Direct investment", "up"),
       35: ("portfolio", "Portfolio investment", "up"), 40: ("derivatives", "Financial derivatives", "none"), 41: ("other", "Other investment", "up"),
       47: ("errors", "Net errors and omissions", "none"), 48: ("overall", "Overall balance", "up"), 54: ("reserves", "Reserve assets position", "up")}
EXTRA = {55: "cover_bi", 56: "ca_gdp_bi"}


def rows_of(path):
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def find(pattern):
    rx = re.compile(rf"^{pattern}\s*[\d)*¹²³]*$", re.I)
    return lambda labels: next((i for i, l in enumerate(labels) if rx.match(l.strip())), None)


def by_partner(table, total):
    b, lm = seki.download(table)
    got = {k: seki_monthly(b, find(p)) for k, p in PARTNERS.items()}
    got["total"] = seki_monthly(b, find(total))
    return got, lm, b


def update(force=False, **_):
    OUT.mkdir(parents=True, exist_ok=True)
    RAWDIR.mkdir(parents=True, exist_ok=True)
    state = read_json(OUT / "release.json", {}) or {}
    errors, warnings = [], []

    # ---- trade by partner, monthly (US$ thousand -> million)
    flows, stamps, raws = {}, {}, {}
    for flow, table, total in (("exports", "5_11", r"jumlah,? fob"), ("imports", "5_20", r"jumlah,? cif")):
        got, stamps[flow], raws[table] = by_partner(table, total)
        miss = [k for k, v in got.items() if len(v) < 60]
        if miss:
            errors.append(f"{flow} (V.{table[2:]}): rows not read or too short: {miss}")
            continue
        months = sorted(set(got["total"]))
        out = {}
        for m in months:
            v = {k: got[k].get(m) for k in got}
            if any(x is None for x in v.values()):
                continue
            rest_asia = v["asia"] - v["asean"] - v["japan"] - v["china"]
            row = v["total"] - v["us"] - v["eu"] - v["asia"]
            if rest_asia < -1 or row < -1:
                errors.append(f"{flow} {m}: parts exceed their total ({v})")
            out[m] = {"us": v["us"], "china": v["china"], "asean": v["asean"], "eu": v["eu"], "japan": v["japan"],
                      "rest_asia": rest_asia, "row": row, "total": v["total"]}
            out[m] = {k: x / 1000 for k, x in out[m].items()}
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
                trade.append({"date": f"{m}-01", "flow": flow, "partner": k, "label": PLABEL[k], "value": round(v, 3),
                              "yoy": "" if flow == "balance" or not a or a <= 0 else round((v / a - 1) * 100, 3)})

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
    for q, (v, st) in sorted(bop[55].items()):
        add("cover_bi", "Reserves, months of imports and government external debt payments", "Months", "level", "up", 1, q, v, st, "published")
    for q, (v, _) in bop[1].items():
        if q in gdp_usd and q in bop[56] and q >= "2016-Q1" and abs(v / gdp_usd[q] * 100 - bop[56][q][0]) > 0.25:
            warnings.append(f"{q}: current account / GDP calculated {v / gdp_usd[q] * 100:.2f}% vs BI {bop[56][q][0]}%")
    for q in bop[1]:        # the summary's own sums
        parts = [bop[i].get(q, (None,))[0] for i in (2, 17, 20, 23)]
        if None not in parts and abs(sum(parts) - bop[1][q][0]) > 1.5:
            errors.append(f"{q}: goods + services + incomes {sum(parts):.1f} vs current account {bop[1][q][0]}")

    # ---- reserves, monthly (V.9), and months of imports (calculated)
    b9, lm9 = seki.download("5_9")
    res = seki_monthly(b9, find(r"total"))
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
                                   + [[r["date"], r["reserves_bn"]] for r in reserves]).encode()).hexdigest()[:16]
    if state.get("fingerprint") == fp and not force:
        return {"updated": False, "code": state.get("code"), "summary": f"no change ({state.get('label')})"}
    for name, rows in (("id_trade_partner.csv", trade), ("id_ext_bop.csv", table), ("id_reserves.csv", reserves)):
        with open(OUT / name, "w", newline="", encoding="utf-8") as fh:
            w = csv.DictWriter(fh, fieldnames=list(rows[0]), lineterminator="\n")
            w.writeheader()
            w.writerows(rows)
    for t, b in list(raws.items()) + [("5_1", b1), ("5_9", b9)]:
        (RAWDIR / f"TABEL{t}.xls").write_bytes(b)
    code = f"X{lt}-{fp[:6]}"
    label = f"Trade by partner to {lt}; balance of payments to {lq}; reserves to {lr}"
    nlong = write_long(({"country": "ID", "indicator": "ext", "series": r["indicator"], "label": r["label"], "measure": r["measure"], "area": "", "freq": "Q",
                         "date": r["date"], "value": r["value"], "unit": r["unit"], "source": r["source"], "release": code} for r in table), OUT / "long.csv")
    write_release(OUT, {"code": code, "label": label, "seki_v1": lm1, "seki_v9": lm9, "seki_v11": stamps["exports"], "seki_v20": stamps["imports"]}, warnings,
                  len(trade) + len(table) + len(reserves), {"fingerprint": fp, "long_rows": nlong, "trade": lt, "bop": lq, "reserves": lr, "sheets": seen})
    x, im = flows["exports"][lt], flows["imports"][lt]
    return {"updated": True, "code": code, "warnings": warnings,
            "summary": f"trade {months[0]}..{lt}: exports {x['total']:,.0f}, imports {im['total']:,.0f} US$ mn; exports by partner {json.dumps({k: round(v) for k, v in x.items()})}; "
                       f"BoP {min(bop[1])}..{lq}: CA {bop[1][lq][0]:,.0f}, goods {bop[2][lq][0]:,.0f}, services {bop[17][lq][0]:,.0f}; "
                       f"reserves {min(res)}..{lr} {res[lr]:,.0f}, cover {reserves[-1]['cover_months']} months | {seen}"}
