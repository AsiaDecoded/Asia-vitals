"""Indonesia government securities: ownership of tradable rupiah SBN and the 10-year yield, from Bank Indonesia's
Indonesia Financial System Statistics (SSKI), Table 15 "Indicators of Central Government Debt" (asked for 10 Dec 2026:
"access the data from original source BI").

Each monthly SSKI edition is one zip holding one workbook: bi.go.id/id/statistik/ekonomi-keuangan/sski/Documents/
SSKI_<Bulan>_<Tahun>.zip (the Tabel_15.xls linked on the SSKI page itself stops at December 2024). Table 15 gives
year-ends for some earlier years and about four years of months, so the latest edition and each December edition
found are read and joined, later editions winning.

Rows read (as published, Rp billion and %):
  Ownership of traded rupiah government securities (SBN): total, state institutions (Bank Indonesia, net of SBN used
    in monetary operations with banks, per BI's footnote) and non-residents. Source of BI's table: BI-SSSS.
  Yield of the 10-year benchmark government bond (SUN): average of primary dealers' mid quotes.
Shares of the total are CALCULATED here.

Output data/id/sbn/id_sbn_holders.csv: date (first of month), period (M = from a monthly column, A = from a
year-end column), total, bi, foreign, bi_share, foreign_share, y10, edition.
"""
import csv
import hashlib
import io
import json
import re
import time
import urllib.error
import urllib.request
import zipfile
from datetime import date

from core.common import DATA, RAW, CheckFailed, read_json, write_long, write_release

NAME = "id_sbn_sski"
DESCRIPTION = "Indonesia SBN ownership and 10-year yield (Bank Indonesia SSKI Table 15)"
OUT = DATA / "id" / "sbn"
RAWDIR = RAW / "id" / "sski"
URL = "https://www.bi.go.id/id/statistik/ekonomi-keuangan/sski/Documents/SSKI_{m}_{y}.zip"
BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"]
MONTHS = {"jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "mei": 5, "jun": 6, "jul": 7, "aug": 8, "agt": 8, "ags": 8, "agu": 8,
          "sep": 9, "oct": 10, "okt": 10, "nov": 11, "dec": 12, "des": 12}
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"}
SERIES = ("total", "bi", "foreign", "y10")


def fetch_zip(y, m, tries=3):
    """The edition's workbook bytes, or None when BI has no zip under that name (it answers with an HTML page)."""
    url = URL.format(m=BULAN[m - 1], y=y)
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180) as r:
                body = r.read()
            if body[:2] != b"PK":
                return None
            z = zipfile.ZipFile(io.BytesIO(body))
            names = [n for n in z.namelist() if n.lower().endswith(".xlsx")]
            return z.read(names[0]) if names else None
        except urllib.error.HTTPError:
            return None
        except Exception:  # noqa: BLE001
            if i == tries - 1:
                return None
            time.sleep(5 * (i + 1))
    return None


def table15(body):
    """{series: {'YYYY-MM': (value, 'M' or 'A')}} from an edition workbook, and a line describing what was read."""
    import openpyxl  # noqa: PLC0415
    wb = openpyxl.load_workbook(io.BytesIO(body), read_only=True, data_only=True)
    for ws in wb.worksheets:
        rows = [list(r) for r in ws.iter_rows(values_only=True, max_row=140)]
        low = lambda r: " ".join(str(v).strip().lower() for v in r[:5] if isinstance(v, str))  # noqa: E731
        hr = next((i for i, r in enumerate(rows[:15]) if any(isinstance(v, str) and v.strip().upper() == "KOMPONEN" for v in r[:4])), None)
        tr = next((i for i, r in enumerate(rows) if "kepemilikan sbn rupiah" in low(r)), None)
        if hr is None or tr is None:
            continue
        # columns: a year with no month under it is a year-end; a month takes the year last seen
        cols, year = {}, None
        for c in range(len(rows[hr])):
            yv, mv = rows[hr][c], rows[hr + 1][c] if c < len(rows[hr + 1]) else None
            ym = re.fullmatch(r"\s*((?:19|20)\d\d)\**\s*", str(int(yv)) if isinstance(yv, (int, float)) else str(yv or ""))
            if ym:
                year = int(ym.group(1))
            mk = re.sub(r"[^a-z]", "", str(mv or "").lower())[:3]
            if mk in MONTHS and year:
                cols[c] = (f"{year}-{MONTHS[mk]:02d}", "M")
            elif ym and not mk:
                cols[c] = (f"{year}-12", "A")
        find = {"total": tr}
        for i in range(tr + 1, min(tr + 16, len(rows))):
            t = low(rows[i])
            if t.startswith("institusi negara") and "bi" not in find:
                find["bi"] = i
            if t.startswith("non residen") and "foreign" not in find:
                find["foreign"] = i
        find["y10"] = next((i for i, r in enumerate(rows) if i > tr and low(r).startswith("10 tahun")), None)
        out = {k: {} for k in SERIES}
        for k, i in find.items():
            if i is None:
                continue
            for c, (p, f) in cols.items():
                v = rows[i][c] if c < len(rows[i]) else None
                if isinstance(v, (int, float)) and (f == "M" or p not in out[k]):
                    if f == "M" or p not in out[k]:
                        out[k][p] = (float(v), f)
        ms = sorted(p for p, f in cols.values() if f == "M")
        return out, f"sheet {ws.title}: months {ms[0] if ms else '-'}..{ms[-1] if ms else '-'}, year-ends {sorted(p[:4] for p, f in cols.values() if f == 'A')}, rows {find}"
    return None, f"no Table 15 sheet among {[w.title for w in wb.worksheets][:40]}"


def update(force=False, **_):
    OUT.mkdir(parents=True, exist_ok=True)
    RAWDIR.mkdir(parents=True, exist_ok=True)
    state = read_json(OUT / "release.json", {}) or {}
    cache = read_json(RAWDIR / "editions.json", {}) or {}     # values read from editions already seen
    today = date.today()
    warnings, notes = [], []

    # the latest edition: walk back from this month until a zip opens
    latest, y, m = None, today.year, today.month
    for _ in range(8):
        key = f"{y}-{m:02d}"
        body = fetch_zip(y, m)
        if body:
            got, note = table15(body)
            notes.append(f"{key}: {note}")
            if got:
                cache[key] = {k: {p: list(v) for p, v in got[k].items()} for k in SERIES}
                latest = key
                break
        y, m = (y, m - 1) if m > 1 else (y - 1, 12)
    if not latest:
        raise CheckFailed([f"no SSKI edition read: {notes}"])
    # history: each December edition back to 2015, read once
    for yy in range(int(latest[:4]) - 1, 2014, -1):
        key = f"{yy}-12"
        if key in cache:
            continue
        body = fetch_zip(yy, 12)
        if not body:
            cache[key] = None
            continue
        got, note = table15(body)
        notes.append(f"{key}: {note}")
        cache[key] = {k: {p: list(v) for p, v in got[k].items()} for k in SERIES} if got else None
    (RAWDIR / "editions.json").write_text(json.dumps(cache, indent=0, sort_keys=True))

    merged = {k: {} for k in SERIES}      # later editions win; a monthly value beats a year-end one
    used = {}
    for ed in sorted(e for e, v in cache.items() if v):
        for k in SERIES:
            for p, (v, f) in cache[ed][k].items():
                old = merged[k].get(p)
                if old is None or f == "M" or old[1] == "A":
                    merged[k][p] = (v, f, ed)
                    used[ed] = True
    periods = sorted(set().union(*[set(merged[k]) for k in SERIES]))
    rows, errors = [], []
    for p in periods:
        g = {k: merged[k].get(p) for k in SERIES}
        tot, bi, fo, y10 = (g[k][0] if g[k] else None for k in SERIES)
        if tot and bi is not None and fo is not None and not (0 <= bi <= tot and 0 <= fo <= tot):
            errors.append(f"{p}: holdings outside the total ({bi}, {fo}, {tot})")
        if y10 is not None and not 2 < y10 < 20:
            errors.append(f"{p}: 10-year yield {y10}")
        f = "M" if any(g[k] and g[k][1] == "M" for k in SERIES) else "A"
        ed = max(g[k][2] for k in SERIES if g[k])
        rows.append({"date": f"{p}-01", "period": f, "total": tot, "bi": bi, "foreign": fo,
                     "bi_share": bi / tot * 100 if tot and bi is not None else None,
                     "foreign_share": fo / tot * 100 if tot and fo is not None else None, "y10": y10, "edition": ed})
    monthly = [r for r in rows if r["period"] == "M"]
    if len(monthly) < 36:
        errors.append(f"only {len(monthly)} monthly observations: {notes}")
    if not rows or rows[-1]["y10"] is None or rows[-1]["foreign_share"] is None:
        errors.append(f"latest period incomplete: {rows[-1] if rows else None}; {notes}")
    if state.get("latest") and rows and rows[-1]["date"] < state["latest"]:
        errors.append(f"latest {rows[-1]['date']} is before the stored {state['latest']}")
    if errors:
        raise CheckFailed(errors[:20])
    ms = [r["date"][:7] for r in monthly]
    gaps = [a for a, b in zip(ms, ms[1:]) if (int(b[:4]) * 12 + int(b[5:])) - (int(a[:4]) * 12 + int(a[5:])) != 1]
    if gaps:
        warnings.append(f"months missing after {gaps[:8]} (editions not found on BI's site)")
    missing = sorted(e for e, v in cache.items() if v is None)
    if missing:
        warnings.append(f"no zip under the usual name for editions {missing}")

    fp = hashlib.sha256(json.dumps([[r["date"], r["total"], r["bi"], r["foreign"], r["y10"]] for r in rows]).encode()).hexdigest()[:16]
    if state.get("fingerprint") == fp and not force:
        return {"updated": False, "code": state.get("code"), "summary": f"no change ({state.get('label')})"}
    cols = ["date", "period", "total", "bi", "foreign", "bi_share", "foreign_share", "y10", "edition"]
    with open(OUT / "id_sbn_holders.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(cols)
        for r in rows:
            w.writerow(["" if r[c] is None else (round(r[c], 4) if isinstance(r[c], float) else r[c]) for c in cols])
    last = rows[-1]
    code = f"S{last['date'][:7]}"
    label = f"SSKI {BULAN[int(latest[5:]) - 1]} {latest[:4]} edition; data to {last['date'][:7]}"
    LAB = {"bi_share": "Bank Indonesia share of traded rupiah SBN", "foreign_share": "Non-resident share of traded rupiah SBN", "y10": "10-year government bond yield"}
    nlong = write_long(({"country": "ID", "indicator": "sbn", "series": k, "label": LAB[k], "measure": "level", "area": "", "freq": "M",
                         "date": r["date"], "value": r[k], "unit": "%", "source": "Bank Indonesia SSKI", "release": code}
                        for r in rows for k in LAB if r[k] is not None), OUT / "long.csv")
    write_release(OUT, {"code": code, "label": label, "latest": last["date"]}, warnings, len(rows),
                  {"fingerprint": fp, "long_rows": nlong, "editions": sorted(used), "notes": notes})
    return {"updated": True, "code": code, "warnings": warnings,
            "summary": f"{rows[0]['date'][:7]}..{last['date'][:7]}, {len(monthly)} months, {len(rows) - len(monthly)} year-ends; latest 10y {last['y10']:.2f}%, "
                       f"BI {last['bi_share']:.1f}%, non-resident {last['foreign_share']:.1f}% | {notes}"}
