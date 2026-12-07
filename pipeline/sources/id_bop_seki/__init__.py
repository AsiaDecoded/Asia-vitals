"""Indonesia foreign portfolio flows: balance-of-payments portfolio investment, US$ million, quarterly and annual from
2004, as published by Bank Indonesia in SEKI table V.7 (Transaksi Finansial: Investasi Portofolio). Asked for 7 Dec
2026 (Financial tab, "FII flows"). Liabilities = non-residents' net purchases of Indonesian securities: equity (private
sector, mainly listed shares), government debt securities (rupiah SBN and foreign-currency bonds, memo split), central
bank securities (SBI/SRBI) and private debt securities. Assets = residents' net purchases abroad (negative = outflow
in the BPM6 sign convention used by BI: assets are shown with the sign of the financial account balance).

Other routes checked 7 Dec 2026 (discovery bps36): IDX daily foreign net buy/sell (Cloudflare, 403 from Actions);
BI's weekly "Perkembangan Indikator Stabilitas Nilai Rupiah" release with non-resident flows in stocks, SBN and SRBI
(discontinued from March 2026); DJPPR monthly non-resident SBN holdings (files not listed by its web API).

The workbook has two sheets (2004-2010 and 2010 on). Each has a year row and a quarter row over the columns; the
column after Q4 with no quarter label is the published annual total. Quarter labels carry * (provisional) or **
(very provisional). The 2010 sheet wins where they overlap. "N/A" (public-sector equity) is blank.
"""
import csv
import hashlib
import json
import re

from core import seki
from core.common import DATA, RAW, CheckFailed, read_json, write_long, write_release

NAME = "id_bop_seki"
DESCRIPTION = "Indonesia portfolio investment flows (balance of payments), SEKI V.7"
OUT = DATA / "id" / "bop"
RAWDIR = RAW / "id" / "bop_seki"
SOURCE = "Bank Indonesia SEKI table V.7 (balance of payments, portfolio investment)"
# item number -> (key, English label) as used on the page
KEYS = {1: "total", 2: "assets", 3: "a_public", 4: "a_public_eq", 5: "a_public_debt", 6: "a_private", 7: "a_private_eq",
        8: "a_private_debt", 9: "liab", 10: "l_public", 11: "l_public_eq", 12: "l_public_debt", 13: "l_cb", 14: "l_gov",
        15: "l_gov_st", 16: "l_gov_lt", 17: "l_private", 18: "l_private_eq", 19: "l_private_debt", 20: "l_private_debt_st",
        21: "l_private_debt_lt", 23: "gov_debt_memo", 24: "gov_debt_idr", 25: "gov_debt_fx"}


def read_sheet(sh):
    """{(period, freq): {item: (value, status)}} and English labels by item."""
    hr = next(r for r in range(min(15, sh.nrows)) if any(str(sh.cell_value(r, c)).strip() == "KETERANGAN" for c in range(5)))
    itemcol = next(c for c in range(sh.ncols) if str(sh.cell_value(hr, c)).strip() == "ITEMS")
    rows = {}
    for r in range(hr + 2, sh.nrows):
        v = sh.cell_value(r, sh.ncols - 1)
        if isinstance(v, float) and int(v) in KEYS:
            rows[int(v)] = r
    labels = {k: str(sh.cell_value(r, itemcol)).strip() for k, r in rows.items()}
    cols, y, lastq = [], None, None
    for c in range(4, itemcol):
        yv = sh.cell_value(hr, c)
        if isinstance(yv, float) and 1990 < yv < 2100:
            y = int(yv)
        q = str(sh.cell_value(hr + 1, c)).strip()
        m = re.fullmatch(r"Q([1-4])(\**)", q)
        if m and y:
            st = {"": "", "*": "provisional", "**": "very provisional"}[m.group(2)]
            cols.append((c, f"{y}-Q{m.group(1)}", "Q", st)); lastq = (y, int(m.group(1)), st)
        elif not q and lastq and lastq[1] == 4 and lastq[0] == y and not any(p == str(y) for _, p, f, _ in cols if f == "A"):
            if isinstance(sh.cell_value(rows[1], c), float):
                cols.append((c, str(y), "A", lastq[2]))
    out = {}
    for c, p, f, st in cols:
        d = {}
        for k, r in rows.items():
            v = sh.cell_value(r, c)
            d[k] = (float(v), st) if isinstance(v, float) else (None, st)
        out[(p, f)] = d
    return out, labels


def update(force=False, **_):
    import xlrd  # noqa: PLC0415
    OUT.mkdir(parents=True, exist_ok=True)
    RAWDIR.mkdir(parents=True, exist_ok=True)
    state = read_json(OUT / "release.json", {}) or {}
    b, lm = seki.download("5_7")
    wb = xlrd.open_workbook(file_contents=b)
    data, labels = {}, {}
    for i in range(wb.nsheets):
        d, lab = read_sheet(wb.sheet_by_index(i))
        data.update(d)          # later sheet wins
        labels.update(lab)
    qs = sorted(p for p, f in data if f == "Q")
    ys = sorted(p for p, f in data if f == "A")
    errors, warnings = [], []
    if not qs or qs[0] > "2004-Q1":
        errors.append(f"quarters start {qs[:1]}")
    want, y, q = [], 2004, 1
    while qs and f"{y}-Q{q}" <= qs[-1]:
        want.append(f"{y}-Q{q}"); y, q = (y + 1, 1) if q == 4 else (y, q + 1)
    if [w for w in want if w not in qs]:
        errors.append(f"quarters missing: {[w for w in want if w not in qs][:6]}")
    val = lambda per, k: data[per][k][0]  # noqa: E731
    for per in data:
        g = lambda k: val(per, k) or 0.0  # noqa: E731
        for a, parts in [(1, (2, 9)), (2, (3, 6)), (9, (10, 17)), (12, (13, 14)), (17, (18, 19)), (23, (24, 25))]:
            if val(per, a) is None:
                errors.append(f"{per[0]}: item {a} blank"); continue
            if abs(g(a) - sum(g(p) for p in parts)) > 1.5:
                errors.append(f"{per[0]}: item {a} {g(a)} != items {parts} {sum(g(p) for p in parts):.2f}")
        if abs(g(14) - g(23)) > 1.5:
            errors.append(f"{per[0]}: government liabilities {g(14)} != memo {g(23)}")
    for yy in ys:
        qsum = sum(val((f"{yy}-Q{i}", "Q"), 1) or 0 for i in range(1, 5) if (f"{yy}-Q{i}", "Q") in data)
        if abs(qsum - val((yy, "A"), 1)) > 2:
            warnings.append(f"{yy}: quarters sum {qsum:.1f} vs annual {val((yy, 'A'), 1)}")
    if state.get("latest_quarter") and qs and qs[-1] < state["latest_quarter"]:
        errors.append(f"latest quarter {qs[-1]} before the stored {state['latest_quarter']}")
    if errors:
        raise CheckFailed(errors[:12])
    fp = hashlib.sha256(json.dumps({f"{p}|{f}": {k: v for k, v in d.items()} for (p, f), d in data.items()}, sort_keys=True).encode()).hexdigest()[:16]
    if state.get("fingerprint") == fp and not force:
        return {"updated": False, "code": state.get("code"), "summary": f"no change (latest {state.get('label')})"}
    (RAWDIR / "TABEL5_7.xls").write_bytes(b)
    def date(p, f):
        return f"{p[:4]}-{(int(p[-1]) - 1) * 3 + 1:02d}-01" if f == "Q" else f"{p}-01-01"
    order = sorted(data, key=lambda pf: (pf[1] != "Q", pf[0]))
    with open(OUT / "id_portfolio.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(["period", "freq", "date", "status"] + [KEYS[k] for k in KEYS])
        for p, f in order:
            d = data[(p, f)]
            w.writerow([p, f, date(p, f), d[1][1]] + ["" if d[k][0] is None else round(d[k][0], 2) for k in KEYS])
    with open(OUT / "id_portfolio_items.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(["item", "key", "label"])
        for k in KEYS:
            w.writerow([k, KEYS[k], labels.get(k, "")])
    last = qs[-1]
    code = f"B{last}"
    st = data[(last, "Q")][1][1]
    label = f"Q{last[-1]} {last[:4]}{' (' + st + ')' if st else ''}, SEKI V.7"
    nlong = write_long(({"country": "ID", "indicator": "bop_portfolio", "series": KEYS[k], "label": labels.get(k, ""),
                         "measure": "flow", "area": "", "freq": f, "date": date(p, f), "value": data[(p, f)][k][0],
                         "unit": "US$ million", "source": SOURCE, "release": code} for p, f in order for k in KEYS), OUT / "long.csv")
    write_release(OUT, {"code": code, "label": label, "latest_quarter": last, "last_modified": lm, "table": "SEKI V.7"},
                  warnings, len(data), {"fingerprint": fp, "long_rows": nlong})
    d = data[(last, "Q")]
    return {"updated": True, "code": code, "warnings": warnings,
            "summary": f"{qs[0]}..{last} ({len(qs)} quarters, {len(ys)} years); {last} liabilities {d[9][0]:,.0f}: equity {d[18][0]:,.0f}, government {d[14][0]:,.0f}, central bank {d[13][0]:,.0f}, private debt {d[19][0]:,.0f} (US$ mn)"}
