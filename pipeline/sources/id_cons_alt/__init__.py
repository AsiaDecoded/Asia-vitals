"""Indonesia alternate GDP, consumption: high-frequency real/volume indicators, monthly, as published, with y/y
(calculated: value / same month a year earlier - 1). Asked for 8 Dec 2026 (Alternate GDP tab, consumption table).

Columns (all volumes or real, except consumer credit, which is deflated by CPI: calculated):
- air: domestic air passengers, all airports (BPS WebAPI var 2349, row TOTAL), persons
- rail: rail passengers (BPS var 2353, row "Penumpang (000)"), thousand persons
- sea: domestic sea passengers at five main ports (BPS var 69; the five ports summed: calculated, BPS gives no total)
- tourists: foreign tourist arrivals (BPS var 1150, row Total)
- motorcycles: domestic distribution (AISI website table, from 2021)
- cars: motor vehicle wholesales, total (Gaikindo; history from a CEIC export the user supplied,
  raw/id/cars/ceic_gaikindo_wholesales.xlsx, CEIC id 13839901; later months entered by hand from Gaikindo's
  monthly image in data/id/cons/id_cars_manual.csv, which wins where both have a month). Fuel split (gasoline,
  diesel, hybrid, PHEV, BEV) kept for the hover; the parts do not add to the total before 2026.
- credit_real: consumer loans of commercial and rural banks, rupiah and foreign currency (SEKI I.10), Rp billion,
  y/y deflated by the published CPI y/y (SEKI headline, data/id/cpi/id_cpi.csv): (1 + loans y/y) / (1 + CPI y/y) - 1,
  calculated. The value column is the nominal stock. Bank groups reclassified Jan 2025; the total is not affected.
Bank Indonesia's retail sales index and consumer survey come from their PDFs (separate step, not yet built).
"""
import csv
import datetime as dt
import hashlib
import json
import re
import urllib.request

from core import bps, seki
from core.common import DATA, RAW, CheckFailed, read_json, write_long, write_release

NAME = "id_cons_alt"
DESCRIPTION = "Indonesia consumption indicators for the alternate GDP tab (BPS, AISI, Gaikindo, SEKI)"
OUT = DATA / "id" / "cons"
MON_ID = {"januari": 1, "februari": 2, "maret": 3, "april": 4, "mei": 5, "juni": 6, "juli": 7, "agustus": 8,
          "september": 9, "oktober": 10, "november": 11, "desember": 12}
MON_EN = {m: i + 1 for i, m in enumerate(["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"])}
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36"}
LABELS = {
    "air": ("Air passengers, domestic", "persons", "BPS"),
    "rail": ("Rail passengers", "thousand persons", "BPS"),
    "sea": ("Sea passengers, domestic (5 main ports)", "persons", "BPS; five ports summed (calculated)"),
    "tourists": ("Foreign tourist arrivals", "visits", "BPS"),
    "motorcycles": ("Motorcycle sales, domestic", "units", "AISI"),
    "cars": ("Motor vehicle wholesales", "units", "Gaikindo (CEIC export to Oct 2026, then Gaikindo by hand)"),
    "credit_real": ("Consumer credit, real", "Rp billion at CPI prices", "Bank Indonesia SEKI I.10 / CPI (calculated)"),
}


def bps_monthly(vid, pick, need=1):
    """{YYYY-MM: value} for the rows chosen by pick(vervar_label), summed if several; months with fewer than
    `need` rows present are dropped (so a sum never mixes different sets of ports)."""
    _, recs = bps.var_data(vid)
    out, n = {}, {}
    for r in recs:
        m = MON_ID.get((r["turtahun_label"] or "").strip().lower())
        if not m or not pick(re.sub(r"<[^>]+>", "", r["vervar_label"] or "").strip()):
            continue
        k = f"{r['year']}-{m:02d}"
        out[k] = out.get(k, 0.0) + r["value"]
        n[k] = n.get(k, 0) + 1
    return {k: v for k, v in out.items() if n[k] >= need}


def aisi():
    with urllib.request.urlopen(urllib.request.Request("https://www.aisi.or.id/statistic/", headers=UA), timeout=60) as r:
        h = r.read().decode("utf8", "ignore")
    t = re.sub(r"<script.*?</script>|<style.*?</style>", " ", h, flags=re.S)
    t = re.sub(r"<[^>]+>", " ", t)
    t = re.sub(r"\s+", " ", t)
    out = {}
    # one block per year; older years have only Domestic and Export columns, "OKT" for October, and "," or "."
    # as thousands separators
    for blk in re.split(r"Year (?=\d{4} Month)", t)[1:]:
        y = int(blk[:4])
        body = re.split(r"\bT(?:otal|OTAL)\b", blk)[0]
        for mon, dom in re.findall(r"\b(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|AGU|SEP|OCT|OKT|NOV|DEC|DES) ([\d.,]+)", body):
            mon = {"OKT": "OCT", "AGU": "AUG", "DES": "DEC"}.get(mon, mon)
            out[f"{y}-{MON_EN[mon]:02d}"] = float(re.sub(r"[.,]", "", dom))
    return out


def cars():
    import openpyxl  # noqa: PLC0415
    ws = openpyxl.load_workbook(RAW / "id" / "cars" / "ceic_gaikindo_wholesales.xlsx", data_only=True).worksheets[0]
    head = [str(c or "") for c in next(ws.iter_rows(values_only=True))]
    keys = {"Motor Vehicle Sales: Wholesales": "total", "Motor Vehicle Sales: Wholesales: Gasoline": "gasoline",
            "Motor Vehicle Sales: Wholesales: Diesel": "diesel", "Motor Vehicle Sales: Wholesales: Hybrid": "hybrid",
            "Motor Vehicle Sales: Wholesales: PHEV": "phev", "Motor Vehicle Sales: Wholesales: BEV": "bev"}
    col = {keys[h]: i for i, h in enumerate(head) if h in keys}
    if "total" not in col:
        raise CheckFailed(["car export: no total column"])
    out = {}
    for r in ws.iter_rows(values_only=True):
        if isinstance(r[0], (dt.datetime, dt.date)) and r[col["total"]] is not None:
            out[r[0].strftime("%Y-%m")] = {k: (float(r[i]) if r[i] is not None else None) for k, i in col.items()}
    with open(OUT / "id_cars_manual.csv", encoding="utf-8") as fh:
        for r in csv.DictReader(fh):
            if r.get("date") and r.get("total"):
                out[r["date"][:7]] = {"total": float(r["total"]), **{k: (float(r[k]) if r.get(k) else None) for k in ("ice_non_lcgc", "ev", "lcgc")}}
    return out


def credit_real():
    import xlrd  # noqa: PLC0415
    b, _ = seki.download("1_10")
    wb = xlrd.open_workbook(file_contents=b)
    loans = {}
    for sh in wb.sheets():
        # year row and month row above the data; the "Rupiah dan Valas" total row
        tot = next((r for r in range(sh.nrows) if any(str(sh.cell_value(r, c)).strip() == "Rupiah dan Valas" for c in range(4))), None)
        mrow = next((r for r in range(min(15, sh.nrows)) if sum(str(sh.cell_value(r, c)).strip()[:3] in ("Jan", "Feb", "Mar", "Apr", "Jun", "Jul", "Sep", "Nov") for c in range(sh.ncols)) >= 6), None)
        if tot is None or mrow is None:
            continue
        mi = {"Jan": 1, "Feb": 2, "Mar": 3, "Apr": 4, "Mei": 5, "May": 5, "Jun": 6, "Jul": 7, "Agu": 8, "Aug": 8,
              "Sep": 9, "Okt": 10, "Oct": 10, "Nov": 11, "Des": 12, "Dec": 12}
        # month columns split into runs (a new run when the month does not increase); each run takes the year label
        # found inside it (the label sits at the start of a year in older sheets and at its end in the current one)
        runs, cur, last = [], [], 0
        for c in range(sh.ncols):
            m = mi.get(str(sh.cell_value(mrow, c)).strip().rstrip("*")[:3])
            if not m:
                continue
            if m <= last:
                runs.append(cur)
                cur = []
            cur.append((c, m))
            last = m
        runs.append(cur)
        for run in runs:
            ys = {int(v) for c, _ in run for v in [sh.cell_value(mrow - 1, c)] if isinstance(v, float) and 1990 < v < 2100}
            if len(ys) != 1:
                continue
            y = ys.pop()
            for c, m in run:
                v = sh.cell_value(tot, c)
                if isinstance(v, float) and v > 0:
                    loans[f"{y}-{m:02d}"] = v
    cpi = {}   # published CPI y/y (SEKI), so no base splicing is needed
    with open(DATA / "id" / "cpi" / "id_cpi.csv", encoding="utf-8") as fh:
        for r in csv.DictReader(fh):
            if r["series"] == "all" and r["yoy"]:
                cpi[r["date"][:7]] = float(r["yoy"])
    return loans, cpi


def yoy(s, k):
    y, m = int(k[:4]), int(k[5:])
    p = f"{y - 1}-{m:02d}"
    return round((s[k] / s[p] - 1) * 100, 2) if p in s and s[p] else None


def update(force=False, **_):
    OUT.mkdir(parents=True, exist_ok=True)
    state = read_json(OUT / "release.json", {}) or {}
    errors, warnings = [], []
    S = {}
    try:
        S["air"] = bps_monthly(2349, lambda l: l == "TOTAL")
        S["rail"] = bps_monthly(2353, lambda l: l.startswith("Penumpang"))
        S["sea"] = bps_monthly(69, lambda l: True, need=5)
        S["tourists"] = bps_monthly(1150, lambda l: l == "Total")
    except Exception as e:  # noqa: BLE001
        errors.append(f"BPS: {e}")
    try:
        S["motorcycles"] = aisi()
    except Exception as e:  # noqa: BLE001
        warnings.append(f"AISI not read ({e}); motorcycles kept from the last file")
        old = {}
        try:
            with open(OUT / "id_cons_monthly.csv", encoding="utf-8") as fh:
                old = {r["date"][:7]: float(r["value"]) for r in csv.DictReader(fh) if r["indicator"] == "motorcycles" and r["value"]}
        except FileNotFoundError:
            pass
        S["motorcycles"] = old
    car = cars()
    S["cars"] = {k: v["total"] for k, v in car.items()}
    loans, cpi = credit_real()
    # real credit y/y = (1 + loans y/y) / (1 + published CPI y/y) - 1 (calculated)
    ln = {}
    for k in loans:
        y, m = int(k[:4]), int(k[5:])
        p = f"{y - 1}-{m:02d}"
        if p in loans and k in cpi:
            ln[k] = round(((loans[k] / loans[p]) / (1 + cpi[k] / 100) - 1) * 100, 2)
    for k, s in S.items():
        if len(s) < 24:
            errors.append(f"{k}: only {len(s)} months")
    if errors:
        raise CheckFailed(errors)
    rows = []
    for k in ["air", "rail", "sea", "tourists", "motorcycles", "cars"]:
        for d in sorted(S[k]):
            extra = car.get(d, {}) if k == "cars" else {}
            rows.append({"indicator": k, "date": f"{d}-01", "value": S[k][d], "yoy": yoy(S[k], d),
                         **{f"x_{a}": extra.get(a) for a in ("gasoline", "diesel", "hybrid", "phev", "bev", "ice_non_lcgc", "ev", "lcgc") if extra.get(a) is not None}})
    for d in sorted(loans):
        rows.append({"indicator": "credit_real", "date": f"{d}-01", "value": round(loans[d], 1), "yoy": ln.get(d)})
    latest = {k: max(S[k]) for k in S}
    latest["credit_real"] = max(ln) if ln else None
    fp = hashlib.sha256(json.dumps(rows, sort_keys=True, default=str).encode()).hexdigest()[:16]
    if state.get("fingerprint") == fp and not force:
        return {"updated": False, "code": state.get("code"), "summary": "no change"}
    cols = ["indicator", "label", "unit", "source", "date", "value", "yoy", "x_gasoline", "x_diesel", "x_hybrid", "x_phev", "x_bev", "x_ice_non_lcgc", "x_ev", "x_lcgc"]
    with open(OUT / "id_cons_monthly.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=cols, lineterminator="\n", extrasaction="ignore")
        w.writeheader()
        for r in rows:
            lab = LABELS[r["indicator"]]
            w.writerow({**r, "label": lab[0], "unit": lab[1], "source": lab[2]})
    code = "C" + max(v for v in latest.values() if v)
    nlong = write_long(({"country": "ID", "indicator": "cons_hf", "series": r["indicator"], "label": LABELS[r["indicator"]][0],
                         "measure": "level", "area": "", "freq": "M", "date": r["date"], "value": r["value"],
                         "unit": LABELS[r["indicator"]][1], "source": LABELS[r["indicator"]][2], "release": code} for r in rows), OUT / "long.csv")
    NM = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
    ml = lambda ym: f"{NM[int(ym[5:7]) - 1]} {ym[:4]}"
    common = min(v for v in latest.values() if v)
    ahead = [LABELS[k][0].split(",")[0].lower() for k, v in latest.items() if v and v > common]
    label = f"Latest data: {ml(common)}" + (f" ({', '.join(ahead)} {ml(max(latest.values()))})" if ahead else "")
    write_release(OUT, {"code": code, "label": label, "latest": latest},
                  warnings, len(rows), {"fingerprint": fp, "long_rows": nlong})
    return {"updated": True, "code": code, "summary": "; ".join(f"{k} {min(S[k]) if k in S else min(ln)}..{v}" for k, v in latest.items()), "warnings": warnings}
