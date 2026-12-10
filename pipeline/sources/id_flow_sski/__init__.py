"""Indonesia: foreign investors' share transactions on the Indonesia Stock Exchange, monthly, Rp billion, as published
by Bank Indonesia in SSKI (Statistik Sistem Keuangan Indonesia), Table 14, capital market indicators: net purchases
("Nilai Neto Transaksi Beli Investor Asing"), purchases and sales. Bank Indonesia compiles the table from Indonesia
Stock Exchange and OJK data ("Sumber: BEI dan OJK (diolah)"). Asked for 10 Dec 2026 (monthly foreign equity flows,
Financial tab).

The current Tabel_14.xls has one sheet: a year row (the row that starts "KOMPONEN") over a month row; annual columns
from 2016 and monthly columns from Jan 2021. A column is monthly when the month row names a month, annual when only
the year row is filled. Rupiah values as published. Months that have dropped out of the current file are kept from
the stored file (status "earlier file"). Months before 2021 are in older SSKI editions and are not read.

US dollars (CALCULATED, asked for 10 Dec 2026): net_usd, US$ million = net purchases in Rp billion / the month's
average rupiah per US$ (BIS, data/id/fx/id_fx_monthly.csv, column avg) x 1,000. Annual rows (freq A): the year's
twelve monthly US$ figures added up where the table has the months (2021 on); for earlier years the published annual
rupiah total / the average of that year's twelve monthly average rates. The year in progress is an annual row with
status "YTD": the months published so far added up (rupiah and US$), with the months named in the ytd column.

Output data/id/flow/: id_equity_flow.csv (freq M/A, date, net, buy, sell in Rp billion, rate, net_usd, status, ytd,
method), id_equity_flow_annual.csv (year, net, buy, sell, as published), long.csv, release files. Raw workbook in
raw/id/flow_sski/.
"""
import csv
import hashlib
import json
import time
import urllib.request

from core.common import DATA, RAW, CheckFailed, read_json, write_long, write_release

NAME = "id_flow_sski"
DESCRIPTION = "Indonesia foreign investors' share transactions (net, purchases, sales), monthly, SSKI Table 14"
OUT = DATA / "id" / "flow"
RAWDIR = RAW / "id" / "flow_sski"
SOURCE = "Bank Indonesia SSKI Table 14 (Indonesia Stock Exchange and OJK data)"
URL = "https://www.bi.go.id/id/statistik/ekonomi-keuangan/sski/Documents/Tabel_14.xls"
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
      "Accept": "application/vnd.ms-excel,*/*;q=0.8"}
MON = {"jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "mei": 5, "jun": 6, "jul": 7, "aug": 8, "agu": 8, "ags": 8,
       "sep": 9, "oct": 10, "okt": 10, "nov": 11, "dec": 12, "des": 12}
ROWS = {"net": "nilai neto transaksi beli investor asing", "buy": "nilai transaksi beli investor asing",
        "sell": "nilai transaksi jual investor asing"}
NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def download(tries=3):
    err = None
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(URL, headers=UA), timeout=120) as r:
                body = r.read()
                if not body.startswith(b"\xd0\xcf\x11\xe0"):
                    raise ValueError(f"Tabel_14.xls is not an Excel file ({body[:60]!r})")
                return body, r.headers.get("Last-Modified")
        except Exception as e:  # noqa: BLE001, PERF203
            err = e
            time.sleep(5 * (i + 1))
    raise RuntimeError(f"SSKI Tabel_14.xls: {err}")


def _year(v):
    s = str(int(v)) if isinstance(v, float) and v == int(v) else str(v).strip()
    return int(s) if s.isdigit() and 1990 <= int(s) <= 2100 else None


def read(sh):
    """(monthly {key: {YYYY-MM: value}}, annual {key: {year: value}}) from the sheet."""
    hr = next((r for r in range(min(15, sh.nrows)) if str(sh.cell_value(r, 0)).strip().upper().startswith("KOMPONEN")), None)
    if hr is None:
        raise CheckFailed(["SSKI Table 14: header row (KOMPONEN) not found"])
    cols, year, last = [], None, {}
    for c in range(3, sh.ncols):
        y = _year(sh.cell_value(hr, c))
        m = MON.get(str(sh.cell_value(hr + 1, c)).strip().lower()[:3])
        if y:
            year = y
        if m and year:
            if last.get(year, 0) + 1 != m:
                raise CheckFailed([f"SSKI Table 14: month columns of {year} out of order at column {c}"])
            last[year] = m
            cols.append((c, f"{year}-{m:02d}"))
        elif y:
            cols.append((c, y))
    rows = {}
    for r in range(hr + 2, sh.nrows):
        lab = " ".join(str(sh.cell_value(r, 1)).lower().split())
        for k, want in ROWS.items():
            if lab == want and k not in rows:
                rows[k] = r
    miss = [k for k in ROWS if k not in rows]
    if miss:
        raise CheckFailed([f"SSKI Table 14: rows not found: {miss}"])
    mo, an = {k: {} for k in ROWS}, {k: {} for k in ROWS}
    for k, r in rows.items():
        for c, p in cols:
            v = sh.cell_value(r, c)
            if isinstance(v, float):
                (mo if isinstance(p, str) else an)[k][p] = v
    return mo, an


def update(force=False, **_):
    import xlrd  # noqa: PLC0415
    OUT.mkdir(parents=True, exist_ok=True)
    RAWDIR.mkdir(parents=True, exist_ok=True)
    state = read_json(OUT / "release.json", {}) or {}
    b, lm = download()
    mo, an = read(xlrd.open_workbook(file_contents=b).sheet_by_index(0))
    net = mo["net"]
    ms = sorted(net)
    errors, warnings = [], []
    if len(ms) < 48:
        errors.append(f"only {len(ms)} months of net purchases")
    want = []
    if ms:
        y, m = int(ms[0][:4]), int(ms[0][5:])
        while f"{y}-{m:02d}" <= ms[-1]:
            want.append(f"{y}-{m:02d}")
            y, m = (y + 1, 1) if m == 12 else (y, m + 1)
    gaps = [k for k in want if k not in net]
    if gaps:
        errors.append(f"months missing: {gaps[:6]}")
    off = [k for k in ms if k in mo["buy"] and k in mo["sell"] and abs(mo["buy"][k] - mo["sell"][k] - net[k]) > 1]
    if off:
        errors.append(f"purchases less sales differ from the net row by over Rp 1 bn in {off[:6]}")
    if state.get("latest_month") and ms and ms[-1] < state["latest_month"]:
        errors.append(f"latest month {ms[-1]} before the stored {state['latest_month']}")
    if errors:
        raise CheckFailed(errors)
    for y in sorted(an["net"]):
        mm = [net.get(f"{y}-{m:02d}") for m in range(1, 13)]
        if all(v is not None for v in mm) and abs(sum(mm) - an["net"][y]) > max(5, abs(an["net"][y]) * 0.005):
            warnings.append(f"{y}: months add to {sum(mm):,.0f}, annual column {an['net'][y]:,.0f}")
    # months no longer in the current file stay as stored
    old = {}
    try:
        with open(OUT / "id_equity_flow.csv", encoding="utf-8") as fh:
            old = {r["date"][:7]: r for r in csv.DictReader(fh) if r.get("freq", "M") == "M" and r["date"][:7] < ms[0]}
    except FileNotFoundError:
        pass
    fx = {}
    try:
        with open(DATA / "id" / "fx" / "id_fx_monthly.csv", encoding="utf-8") as fh:
            fx = {r["date"][:7]: float(r["avg"]) for r in csv.DictReader(fh) if r.get("avg")}
    except FileNotFoundError:
        warnings.append("data/id/fx/id_fx_monthly.csv not found: no US$ figures")
    rnd = lambda v: "" if v is None else round(v, 1)
    usd = lambda v, k: None if v in (None, "") or k not in fx else float(v) / fx[k] * 1000
    out = [{"freq": "M", "date": f"{k}-01", "net": r["net"], "buy": r["buy"], "sell": r["sell"], "status": "earlier file"} for k, r in sorted(old.items())]
    out += [{"freq": "M", "date": f"{k}-01", "net": rnd(net[k]), "buy": rnd(mo["buy"].get(k)), "sell": rnd(mo["sell"].get(k)), "status": ""} for k in ms]
    mu = {}
    for r in out:
        k = r["date"][:7]
        mu[k] = usd(r["net"], k)
        r.update({"rate": fx.get(k, ""), "net_usd": rnd(mu[k]), "ytd": "", "method": "published; US$ calculated at the month's average rate"})
    nofx = [k for k, v in mu.items() if v is None]
    if nofx:
        warnings.append(f"no monthly average rupiah rate for {nofx[:6]}: US$ figure left blank")
    mnet = {r["date"][:7]: float(r["net"]) for r in out}
    years = sorted(set(an["net"]) | {int(k[:4]) for k in mnet})
    for y in years:
        mk = [f"{y}-{m:02d}" for m in range(1, 13)]
        have = [k for k in mk if k in mnet]
        row = {"freq": "A", "date": f"{y}-01-01", "buy": rnd(an["buy"].get(y)), "sell": rnd(an["sell"].get(y)), "rate": "", "status": "", "ytd": ""}
        if y in an["net"]:
            row["net"] = rnd(an["net"][y])
            if len(have) == 12 and all(mu[k] is not None for k in mk):
                row.update({"net_usd": rnd(sum(mu[k] for k in mk)), "method": "published; US$: the twelve monthly figures added up"})
            elif all(k in fx for k in mk):
                avg = sum(fx[k] for k in mk) / 12
                row.update({"rate": round(avg, 2), "net_usd": rnd(an["net"][y] / avg * 1000), "method": "published; US$: annual total at the average of the year's monthly average rates"})
            else:
                row.update({"net_usd": "", "method": "published"})
        elif have and have == mk[:len(have)] and all(mu[k] is not None for k in have):
            row.update({"net": rnd(sum(mnet[k] for k in have)), "buy": "", "sell": "", "net_usd": rnd(sum(mu[k] for k in have)), "status": "YTD",
                        "ytd": f"{NAMES[0]}–{NAMES[len(have) - 1]}" if len(have) > 1 else NAMES[0], "method": "calculated: the months published so far added up"})
        else:
            continue
        out.append(row)
    fp = hashlib.sha256(json.dumps([out, an], sort_keys=True, default=str).encode()).hexdigest()[:16]
    if state.get("fingerprint") == fp and not force:
        return {"updated": False, "code": state.get("code"), "summary": f"no change (latest {state.get('label')})"}
    (RAWDIR / "Tabel_14.xls").write_bytes(b)
    with open(OUT / "id_equity_flow.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=["freq", "date", "net", "buy", "sell", "rate", "net_usd", "status", "ytd", "method"], lineterminator="\n")
        w.writeheader()
        w.writerows(out)
    with open(OUT / "id_equity_flow_annual.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(["year", "net", "buy", "sell"])
        for y in sorted(an["net"]):
            w.writerow([y, rnd(an["net"][y]), rnd(an["buy"].get(y)), rnd(an["sell"].get(y))])
    code = f"E{ms[-1]}"
    label = f"foreign equity flows to {NAMES[int(ms[-1][5:]) - 1]} {ms[-1][:4]} (SSKI Table 14)"
    nlong = write_long(({"country": "ID", "indicator": "equity_flow", "series": k, "label": lab, "measure": "level", "area": "",
                         "freq": "M", "date": r["date"], "value": r[k], "unit": "Rp billion", "source": SOURCE, "release": code}
                        for r in out if r["freq"] == "M" for k, lab in (("net", "Foreign investors' net share purchases"), ("buy", "Foreign investors' share purchases"),
                                                    ("sell", "Foreign investors' share sales")) if r[k] != ""), OUT / "long.csv")
    write_release(OUT, {"code": code, "label": label, "latest_month": ms[-1], "last_modified": lm, "table": "SSKI Table 14"},
                  warnings, len(ms) + len(old), {"fingerprint": fp, "long_rows": nlong})
    return {"updated": True, "code": code, "warnings": warnings,
            "summary": f"{out[0]['date'][:7]}..{ms[-1]}; latest net Rp {net[ms[-1]]:,.0f} bn" + (f" (US$ {mu[ms[-1]]:,.0f} mn)" if mu.get(ms[-1]) is not None else "") + f"; annual {min(an['net'])}-{max(an['net'])}"}
