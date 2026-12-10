"""Indonesia government securities, daily, from the Ministry of Finance's debt office (DJPPR; asked for 10 Dec 2026:
"search other sources like ministry of finance"):

  Benchmark quotations ("Daftar Kuotasi Harga SUN Seri Benchmark", daily data from primary dealers): price and yield
    of the benchmark government bonds (5, 10, 15, 20 years; 7 and 30 years in some early years), from 20 Mar 2007.
    The 10-year yield is the "10 Y" column; the benchmark series changes each year (FR0108 in 2026).
  Ownership of tradable rupiah government securities ("Kepemilikan SBN Domestik yang Dapat Diperdagangkan"): Rp
    trillion by holder; monthly Jan 2007 to Dec 2013, daily from 2 Jan 2014. Read: total, Bank Indonesia (the
    "Institusi Negara" / "Institusi Pemerintah" row: net of securities used in monetary operations with banks) and
    non-residents. Shares of the total are CALCULATED here (DJPPR prints the same percentages in its part B).

The files are attachments of two pages of djppr.kemenkeu.go.id, listed by the site's page API
(api-djppr.kemenkeu.go.id/web/api/v1/page?url=<page>) and downloaded from .../media/<id>: Excel workbooks for
earlier years, PDFs (read with pdftotext -layout) for 2025 and 2026, one ownership PDF per month. Parsed values are
cached by file id in raw/id/djppr/cache.json; files for the current year are read again on each run.

Output data/id/djppr/: id_yield_daily.csv (date, y5, y10, y15, y20, %), id_sbn_ownership.csv (date, freq D/M, total,
bi, foreign in Rp trillion, bi_share, foreign_share in %).
"""
import calendar
import csv
import hashlib
import io
import json
import re
import subprocess
import tempfile
import time
import urllib.request
from datetime import date, datetime

from core.common import DATA, RAW, CheckFailed, read_json, write_long, write_release

NAME = "id_sbn_djppr"
DESCRIPTION = "Indonesia government bond yields and SBN ownership, daily (Ministry of Finance, DJPPR)"
OUT = DATA / "id" / "djppr"
RAWDIR = RAW / "id" / "djppr"
API = "https://api-djppr.kemenkeu.go.id/web/api/v1/"
QUOTES = "daftarkuotasihargasbnseribenchmarkmingguan"
OWNERS = "kepemilikansbndomestikyangdapatdiperdagangkan"
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36", "Accept": "application/json, */*"}
GUID = re.compile(r"[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}")
MON = {"jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "mei": 5, "jun": 6, "jul": 7, "aug": 8, "agu": 8, "ags": 8, "agt": 8,
       "sep": 9, "oct": 10, "okt": 10, "nov": 11, "dec": 12, "des": 12}
DAY = re.compile(r"\b(\d{1,2})-([A-Za-z]{3})-(\d{2})\b")


def fetch(url, tries=4):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180) as r:
                return r.read()
        except Exception:  # noqa: BLE001
            if i == tries - 1:
                raise
            time.sleep(5 * (i + 1))


def listing(slug):
    """[(media id, the texts just before it on the page)] in page order (newest first)."""
    d = json.loads(fetch(API + "page?url=" + slug))
    content = d.get("Data", {}).get("PageContentLive") or ""
    if isinstance(content, str):
        try:
            content = json.loads(content)
        except ValueError:
            pass
    items, last = [], []

    def walk(o):
        if isinstance(o, dict):
            for v in o.values():
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)
        elif isinstance(o, str):
            g = GUID.search(o)
            if g and "media" in o:
                items.append((g.group(0).upper(), " / ".join(last[-3:])))
                last.clear()
            elif 0 < len(o) < 200 and not o.startswith(("http", "{", "<")):
                last.append(o.strip())
    walk(content)
    return items


def pdf_text(body):
    with tempfile.NamedTemporaryFile(suffix=".pdf") as f:
        f.write(body)
        f.flush()
        return subprocess.run(["pdftotext", "-layout", f.name, "-"], capture_output=True, check=True).stdout.decode("utf-8", "replace")


def number(tok):
    """A printed number in Indonesian (1.234,56) or English (1,234.56) form; (x) is negative."""
    neg = tok.startswith("(") or tok.startswith("-")
    t = tok.strip("()-% ")
    if re.search(r",\d{1,4}$", t) and not re.search(r"\.\d{1,2}$", t):
        t = t.replace(".", "").replace(",", ".")
    else:
        t = t.replace(",", "")
    try:
        return -float(t) if neg else float(t)
    except ValueError:
        return None


def cell_date(v):
    if isinstance(v, datetime):
        return v.date()
    if isinstance(v, date):
        return v
    if isinstance(v, str):
        m = re.fullmatch(r"\s*([A-Za-z]{3})[a-z]*\.?\s*'?\s*(\d{2})\s*", v)       # "Oct '07": a month, dated at its last day
        if m and m.group(1).lower() in MON:
            y, mo = 2000 + int(m.group(2)), MON[m.group(1).lower()]
            return date(y, mo, calendar.monthrange(y, mo)[1])
        m = DAY.search(v)
        if m and m.group(2).lower() in MON:
            return date(2000 + int(m.group(3)), MON[m.group(2).lower()], int(m.group(1)))
    return None


# ---- quotations -----------------------------------------------------------------------------------------------
def quotes_xlsx(body):
    import openpyxl  # noqa: PLC0415
    out, notes = {}, []
    wb = openpyxl.load_workbook(io.BytesIO(body), read_only=True, data_only=True)
    for ws in wb.worksheets:
        rows = [list(r) for r in ws.iter_rows(values_only=True)]
        hr = next((i for i, r in enumerate(rows[:12]) if r and isinstance(r[0], str) and r[0].strip().lower().startswith("tanggal")), None)
        if hr is None:
            notes.append(f"sheet {ws.title}: no header")
            continue
        tenors = {}
        for c, v in enumerate(rows[hr]):
            m = re.fullmatch(r"\s*(\d{1,2})\s*Y\s*", str(v or ""), re.I)
            if m:
                tenors[int(m.group(1))] = c + 1          # the yield sits right of the price
        year = int(ws.title) if re.fullmatch(r"(19|20)\d\d", ws.title.strip()) else None
        n = 0
        for r in rows[hr + 1:]:
            d = cell_date(r[0]) if r else None
            if not d:
                continue
            if year and d.year != year:                   # a mistyped year in the sheet for <year>
                d = d.replace(year=year)
            rec = {}
            for t, c in tenors.items():
                v = r[c] if c < len(r) else None
                if isinstance(v, (int, float)) and v > 0:
                    rec[f"y{t}"] = round(v * 100 if v < 1 else v, 4)
            if rec:
                out[d.isoformat()] = rec
                n += 1
        notes.append(f"sheet {ws.title}: tenors {sorted(tenors)}, {n} days")
    return out, notes


def quotes_pdf(body):
    out, heads, tenors = {}, [], []
    for line in pdf_text(body).splitlines():
        ts = [(m.end(), int(m.group(1))) for m in re.finditer(r"\b(\d{1,2})\s*Y\b", line)]
        if len(ts) >= 2 and "%" not in line and not DAY.search(line):
            tenors = [t for _, t in ts]
        ys = [m.end() for m in re.finditer(r"Yield", line)]
        if len(ys) >= 2:
            heads = ys
        d = DAY.search(line)
        if not (d and heads and tenors and d.group(2).lower() in MON and line[:d.start()].strip() == ""):
            continue
        rec = {}
        for m in re.finditer(r"(\d+[.,]\d+)\s*%", line):
            k = min(range(len(heads)), key=lambda i: abs(heads[i] - m.end()))      # the Yield column it sits under
            if k < len(tenors) and abs(heads[k] - m.end()) < 12:
                rec[f"y{tenors[k]}"] = number(m.group(1))
        if rec:
            out[date(2000 + int(d.group(3)), MON[d.group(2).lower()], int(d.group(1))).isoformat()] = rec
    return out, [f"pdf: tenors {tenors}, {len(out)} days"]


# ---- ownership ------------------------------------------------------------------------------------------------
def pick(label):
    t = re.sub(r"\s+", " ", label.strip().lower())
    if t.startswith(("institusi negara", "institusi pemerintah")):
        return "bi"
    if t.startswith(("non residen", "asing", "foreign", "offshore")):
        return "foreign"
    if t.startswith("total"):
        return "total"
    return None


def owners_xlsx(body):
    import openpyxl  # noqa: PLC0415
    out, notes = {}, []
    wb = openpyxl.load_workbook(io.BytesIO(body), read_only=True, data_only=True)
    for ws in wb.worksheets:
        rows = [list(r) for r in ws.iter_rows(values_only=True)]
        cols, pct, n0 = {}, False, len(out)
        for i, r in enumerate(rows):
            label = next((v for v in r[:2] if isinstance(v, str) and v.strip()), "")
            if re.search(r"persentase|percentage", label, re.I):
                pct, cols = True, {}
                continue
            if re.search(r"triliun|trillion", label, re.I):
                pct, cols = False, {}
                continue
            dates = {c: cell_date(v) for c, v in enumerate(r) if c >= 1 and cell_date(v)}
            if len(dates) >= 1 and pick(label) is None and not any(isinstance(v, (int, float)) and not isinstance(v, bool) for v in r[1:]):
                nxt = rows[i + 1] if i + 1 < len(rows) else []
                tot = [c for c, v in enumerate(nxt) if isinstance(v, str) and v.strip().upper() == "TOTAL"]
                if tot:            # SUN | SBSN | TOTAL under each date: the date applies to the columns from it rightwards
                    ds = sorted(dates)
                    cols = {c: dates[max(d for d in ds if d <= c)] for c in tot if any(d <= c for d in ds)}
                else:
                    cols = dates
                continue
            k = pick(label)
            if k and cols and not pct:
                for c, d in cols.items():
                    v = r[c] if c < len(r) else None
                    if isinstance(v, (int, float)) and not isinstance(v, bool):
                        out.setdefault(d.isoformat(), {}).setdefault(k, float(v))
        notes.append(f"{ws.title}:{len(out) - n0}")
    return out, ["sheets " + " ".join(notes)]


TOK = re.compile(r"(?<![\w.,])(\(?\d{1,3}(?:[.,]\d{3})*[.,]\d{2}\)?|-)(?![\w.,])")


def owners_pdf(body):
    """The PDF prints a wide sheet over several pages. Each page has a dates line, a "SUN SBSN TOTAL" line and 15
    rows of numbers (labels are printed apart, or not at all on later pages); a date's three columns can be split
    between pages. So values are taken by position: the number ending under each TOTAL heading, dated by the date
    printed at or left of it; rows by their order (bank, conventional, sharia, state institutions, BI net, BI
    gross, used in monetary operations, non-bank, mutual funds, insurance and pension funds, non-residents, of which
    foreign governments, individuals, others, total), which is checked through the table's own sums. Part B
    (percentages) is told apart by its total row of 100s."""
    blocks, cur, dates = [], None, []
    for line in pdf_text(body).splitlines():
        ds = [(m.start(), date(2000 + int(m.group(3)), MON[m.group(2).lower()], int(m.group(1)))) for m in DAY.finditer(line) if m.group(2).lower() in MON]
        toks = [(m.end(), 0.0 if m.group(1) == "-" else number(m.group(1))) for m in TOK.finditer(line)]
        if ds and len(toks) < 3:
            dates, cur = ds, None
            continue
        tots = [m.end() for m in re.finditer(r"\bTOTAL\b", line)]
        if tots and dates and len(toks) < 3 and "SBSN" in line:
            cur = {"cols": [(p, max((d for d in dates if d[0] <= p), default=(None, None))[1]) for p in tots], "rows": []}
            blocks.append(cur)
            continue
        if cur is not None and len(toks) >= 3:
            cur["rows"].append(toks)
    out, skipped = {}, 0
    for b in blocks:
        rows = b["rows"]
        if len(rows) != 15:
            skipped += 1
            continue
        for p, d in b["cols"]:
            if d is None:
                continue
            v = []
            for r in rows:
                e, x = min(r, key=lambda t: abs(t[0] - p))
                v.append(x if abs(e - p) <= 7 else None)
            if any(x is None for x in v) or abs(v[14] - 100) < 0.01:
                continue
            if abs(v[0] + v[3] + v[7] - v[14]) > 0.06 or abs(v[8] + v[9] + v[10] + v[12] + v[13] - v[7]) > 0.06:
                skipped += 1
                continue
            out.setdefault(d.isoformat(), {"bi": v[3], "foreign": v[10], "total": v[14]})
    return out, [f"pdf: {len(out)} days" + (f", {skipped} blocks or columns not read" if skipped else "")]


def update(force=False, **_):
    OUT.mkdir(parents=True, exist_ok=True)
    RAWDIR.mkdir(parents=True, exist_ok=True)
    state = read_json(OUT / "release.json", {}) or {}
    cache = read_json(RAWDIR / "cache.json", {}) or {}
    this_year = str(date.today().year)
    warnings, notes = [], []

    def read(slug, kind, want, parse_xlsx, parse_pdf):
        items = [(g, t) for g, t in listing(slug) if want(t)]
        if not items:
            raise CheckFailed([f"{slug}: no files listed"])
        fresh = 0
        for g, t in items:
            current = this_year in t
            if g in cache and not (current and fresh < 3):
                continue
            body = fetch(API + "media/" + g)
            if body[:2] == b"PK":
                data, n = parse_xlsx(body)
            elif body[:4] == b"%PDF":
                data, n = parse_pdf(body)
            else:
                warnings.append(f"{t}: neither a workbook nor a PDF")
                continue
            cache[g] = {"kind": kind, "title": t, "data": data}
            notes.append(f"{t}: {'; '.join(n)}"[:300])
            if current:
                fresh += 1
        merged = {}
        for g, t in reversed(items):                # oldest first, so newer files win
            if g in cache:
                for d, rec in cache[g]["data"].items():
                    merged.setdefault(d, {}).update(rec)
        return merged

    quotes = read(QUOTES, "quote", lambda t: "kuotasi harga" in t.lower() and "sbsn" not in t.lower(), quotes_xlsx, quotes_pdf)
    owners = read(OWNERS, "own", lambda t: "kepemilikan sbn" in t.lower(), owners_xlsx, owners_pdf)
    (RAWDIR / "cache.json").write_text(json.dumps(cache, sort_keys=True))

    errors = []
    yrows = [dict(date=d, **quotes[d]) for d in sorted(quotes) if "y10" in quotes[d]]
    for r in yrows:
        if not 2 < r["y10"] < 25:
            errors.append(f"{r['date']}: 10-year yield {r['y10']}")
    orows = []
    for d in sorted(owners):
        o = owners[d]
        if not all(k in o for k in ("total", "bi", "foreign")) or o["total"] <= 0:
            continue
        if not (0 <= o["bi"] <= o["total"] and 0 <= o["foreign"] <= o["total"]):
            errors.append(f"{d}: holdings outside the total {o}")
            continue
        orows.append({"date": d, "total": o["total"], "bi": o["bi"], "foreign": o["foreign"],
                      "bi_share": o["bi"] / o["total"] * 100, "foreign_share": o["foreign"] / o["total"] * 100})
    for i, r in enumerate(orows):                    # monthly until daily data begin (gaps of more than ten days either side)
        prev = orows[i - 1]["date"] if i else None
        r["freq"] = "D" if prev and (date.fromisoformat(r["date"]) - date.fromisoformat(prev)).days <= 10 else "M"
    if len(yrows) < 4000:
        errors.append(f"only {len(yrows)} days of 10-year yields: {notes[:6]}")
    if len(orows) < 2500:
        errors.append(f"only {len(orows)} ownership dates: {notes[-8:]}")
    for name, rows in (("yield", yrows), ("ownership", orows)):
        if rows and state.get(name) and rows[-1]["date"] < state[name]:
            errors.append(f"{name}: latest {rows[-1]['date']} is before the stored {state[name]}")
        if rows and (date.today() - date.fromisoformat(rows[-1]["date"])).days > 45:
            warnings.append(f"{name}: latest date {rows[-1]['date']} is more than 45 days old")
    if errors:
        raise CheckFailed(errors[:20])
    # months with no data at all, once each series has started
    for name, rows in (("yield", yrows), ("ownership", orows)):
        have = {r["date"][:7] for r in rows}
        y, m = int(rows[0]["date"][:4]), int(rows[0]["date"][5:7])
        miss = []
        while f"{y}-{m:02d}" <= rows[-1]["date"][:7]:
            if f"{y}-{m:02d}" not in have:
                miss.append(f"{y}-{m:02d}")
            y, m = (y, m + 1) if m < 12 else (y + 1, 1)
        if miss:
            warnings.append(f"{name}: no data for months {miss[:24]}{' …' if len(miss) > 24 else ''}")

    fp = hashlib.sha256(json.dumps([[r["date"], r["y10"]] for r in yrows] + [[r["date"], round(r["total"], 3), round(r["bi"], 3), round(r["foreign"], 3)] for r in orows]).encode()).hexdigest()[:16]
    if state.get("fingerprint") == fp and not force:
        return {"updated": False, "code": state.get("code"), "summary": f"no change ({state.get('label')})"}
    with open(OUT / "id_yield_daily.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(["date", "y5", "y10", "y15", "y20"])
        for r in yrows:
            w.writerow([r["date"]] + ["" if r.get(k) is None else r[k] for k in ("y5", "y10", "y15", "y20")])
    with open(OUT / "id_sbn_ownership.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(["date", "freq", "total", "bi", "foreign", "bi_share", "foreign_share"])
        for r in orows:
            w.writerow([r["date"], r["freq"]] + [round(r[k], 4) for k in ("total", "bi", "foreign", "bi_share", "foreign_share")])
    ly, lo = yrows[-1], orows[-1]
    code = f"J{max(ly['date'], lo['date'])}"
    label = f"10-year yield to {ly['date']}; SBN ownership to {lo['date']}"
    last = {}                                          # long file: the last value of each month
    for r in yrows:
        last[("y10", r["date"][:7])] = (r["date"], r["y10"])
    for r in orows:
        last[("bi_share", r["date"][:7])] = (r["date"], r["bi_share"])
        last[("foreign_share", r["date"][:7])] = (r["date"], r["foreign_share"])
    LAB = {"y10": "10-year government bond yield, end of month", "bi_share": "Bank Indonesia share of tradable rupiah SBN, end of month",
           "foreign_share": "Non-resident share of tradable rupiah SBN, end of month"}
    nlong = write_long(({"country": "ID", "indicator": "sbn", "series": k, "label": LAB[k], "measure": "level", "area": "", "freq": "M",
                         "date": f"{ym}-01", "value": v, "unit": "%", "source": "DJPPR", "release": code}
                        for (k, ym), (_, v) in sorted(last.items())), OUT / "long.csv")
    write_release(OUT, {"code": code, "label": label}, warnings, len(yrows) + len(orows),
                  {"fingerprint": fp, "long_rows": nlong, "yield": ly["date"], "ownership": lo["date"], "notes": notes[:60]})
    return {"updated": True, "code": code, "warnings": warnings,
            "summary": f"yield {yrows[0]['date']}..{ly['date']} ({len(yrows)} days), latest 10y {ly['y10']:.2f}%; ownership {orows[0]['date']}..{lo['date']} "
                       f"({len(orows)} dates, {sum(r['freq'] == 'D' for r in orows)} daily), latest BI {lo['bi_share']:.1f}%, non-resident {lo['foreign_share']:.1f}% of Rp {lo['total']:,.0f} trn | "
                       + " || ".join(notes)[:2500]}
