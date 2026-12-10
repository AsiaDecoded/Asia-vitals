"""Indonesia alternate GDP, consumption: high-frequency real/volume indicators, monthly, as published, with y/y
(calculated: value / same month a year earlier - 1). Asked for 8 Dec 2026 (Alternate GDP tab, consumption table).

Columns (all volumes or real, except consumer credit, which is deflated by CPI: calculated):
- air: domestic air passengers, all airports (BPS WebAPI var 2349, row TOTAL), persons
- rail: rail passengers (BPS var 2353, row "Penumpang (000)"), thousand persons
- sea: domestic sea passengers at five main ports (BPS var 69; the five ports summed: calculated, BPS gives no total)
- tourists: foreign tourist arrivals (BPS var 1150, row Total)
- dom_tourists: domestic tourist trips (perjalanan wisatawan nusantara; BPS var 1189, trips by province of origin,
  row INDONESIA), monthly from Jan 2019 (BPS counts them from mobile positioning data from 2019; the annual
  survey figures for 2015-2018 in the same table are not used)
- motorcycles: domestic distribution (AISI website table, from 2021)
- cars: motor vehicle wholesales, total (Gaikindo; history from a CEIC export the user supplied,
  raw/id/cars/ceic_gaikindo_wholesales.xlsx, CEIC id 13839901; later months entered by hand from Gaikindo's
  monthly image in data/id/cons/id_cars_manual.csv, which wins where both have a month). Fuel split (gasoline,
  diesel, hybrid, PHEV, BEV) kept for the hover; the parts do not add to the total before 2026.
- ip: BPS monthly production index of large and medium manufacturing (var 2077, KBLI 2020, 2010 = 100, row
  JUMLAH), Jan 2010-; y/y calculated.
- imports_raw: BPS imports of raw materials and auxiliary goods, US$ million CIF (var 2356, broad economic categories,
  the TOTAL IMPOR BAHAN BAKU row; the table runs Jan 2021-Dec 2025), later months from BPS's monthly trade press
  releases (table 9, imports by use; each also revises the month before); nominal, y/y calculated.
- loans, loans_real, m2: SEKI I.1 (monetary survey): bank loans to the private sector (the loans line under claims
  on the private sector), Mar 2001-, and broad money M2, 1989-, Rp billion, all of I.1's monthly sheets; y/y
  calculated; loans_real y/y = (1 + y/y) / (1 + published CPI y/y) - 1 (calculated).
- ip_q: quarterly average of the monthly industrial production index (complete quarters), y/y calculated.
- mfg_va, mfg_xfb: real manufacturing value added (GDP by industry, code 13000) and manufacturing less food and
  beverages (13000 - 13020), Rp billion at 2010 prices, from data/id/gdp/id_gdp_industry.csv (id_gdp_bps);
  y/y calculated (equals BPS's published y/y for manufacturing). All three dated at the quarter's middle month.
- imports_cap: BPS imports of capital goods, US$ million CIF (var 2356, the TOTAL IMPOR BARANG MODAL row, 2021-2025),
  later months from the monthly trade releases (table 9, row Barang Modal); nominal, y/y calculated.
- cement: domestic cement consumption, thousand tonnes, Indonesia Cement Association (ASI), monthly 2010-, hand file
  data/id/cons/id_cement_manual.csv (from CEIC's copy, series 13536901; CEIC notes its figures from Jan 2016 come
  from other sources than ASI directly, aggregate only).
- cv, trucks: Gaikindo wholesales, units, monthly 2010-, hand file data/id/cons/id_cv_manual.csv (pick-ups under
  5 t, trucks 5-24 t and over 24 t, buses 5-24 t and over 24 t, from CEIC's copies of Gaikindo's series); cv = all
  five, trucks = trucks 5 t and over.
- invest, invest_ddi, invest_fdi: BKPM/Ministry of Investment realisation, quarterly 2010-, hand file
  data/id/cons/id_invest_manual.csv (domestic Rp bn, foreign US$ mn, from CEIC's copies); total (calculated) =
  domestic + foreign x the quarter's average rupiah rate (BIS, data/id/fx/id_fx_monthly.csv); dated mid-quarter.
- lu_total, lu_inv, lu_wc, lu_cons: bank loans by use, rupiah and foreign currency, all banks incl. rural banks, Rp
  billion: SEKI I.4 total, I.6 investment, I.8 working capital (current sheets' "Jumlah (1 s.d. 5)" row; older
  sheets: the five bank groups summed), I.10 consumption; nominal y/y calculated. Warns if the three uses miss the
  total by over 0.5%.
- palm: palm oil production, crude palm oil + palm kernel oil, thousand tonnes, GAPKI (Indonesian Palm Oil
  Association) monthly, from the hand file data/id/cons/id_palm_manual.csv (Jan 2020-; history from CEIC's copy
  of GAPKI's series, later months from GAPKI's releases); y/y calculated.
- ppi_mfg: BPS producer price inflation, manufacturing (section C), % y/y as published, quarterly (var 2276,
  2016 = 100; the WebAPI has 2023-), dated at the quarter's middle month; value = yoy.
- credit_real: consumer loans of commercial and rural banks, rupiah and foreign currency (SEKI I.10), Rp billion,
  y/y deflated by the published CPI y/y (SEKI headline, data/id/cpi/id_cpi.csv): (1 + loans y/y) / (1 + CPI y/y) - 1,
  calculated. The value column is the nominal stock. Bank groups reclassified Jan 2025; the total is not affected.
- retail: Bank Indonesia Retail Sales Survey, real sales index (IPR, 2010 = 100) and its y/y, as published in the
  report's appendix tables (BI's projection for the latest month dropped). Report PDFs, see bi_surveys.py.
- confidence: Bank Indonesia Consumer Survey, consumer confidence index (IKK; above 100 = optimistic), as published.
  A level: the table compares it with the previous month and a year earlier, not its growth. Months before
  Aug 2019 (2010 on) from your CEIC export of BI's series (raw/id/cons/ceic_ikk.xlsx, CEIC 277372502); where both
  exist the report value is used and the two must agree within 0.05 (they matched for all 88 months, 8 Dec 2026).
- ike, iek, iep, ieklk, ieku: consumer survey sub-indices, as published, Aug 2019 on: current economic conditions
  (IKE), consumer expectations (IEK) and IEK's components, expected income (IEP), job availability (IEKLK) and
  business activity (IEKU). From the reports' tables where printed as text, else their paragraphs; IEK must equal
  the mean of its three components within 0.15 (BI's method), else the month is left out.
- unemployment: BPS open unemployment rate, %, as published: February and August from 2011 (WebAPI var 1953),
  quarterly (February, May, August, November) from 2025 (var 2560, wins where both have a quarter). A level; lower is better.
- wages_real: BPS Sakernas average net monthly wage of employees (buruh/karyawan/pegawai), Rp, as published:
  February and August 2015-2025 (var 1521), plus November 2025 (var 2563, quarterly), then 2026 on (var 2846,
  KBLI 2025 industries, row "Jumlah"). The yoy column is real growth (calculated): (1 + wage y/y) / (1 + published
  CPI y/y for that month) - 1; y/y only where the same month a year earlier was surveyed.
- layoffs: Ministry of Manpower (Kemnaker) Satu Data, workers who reported a layoff in the job-loss insurance system
  (JKP), persons, by month of layoff, from Jan 2025 (the JKP series; earlier years were compiled differently and are
  not joined). Each year from its latest workbook: the full-year file for past years (fixed at a cut-off) and the
  year-to-date file for the current year, whose months are provisional (*) or very provisional (**): workers have six
  months to report, so recent months are revised up. Status kept in x_status.
Report texts are cached in raw/id/bi_surveys/ so a report is downloaded once.
"""
import gzip
import csv
import datetime as dt
import hashlib
import json
import re
import urllib.request
import zlib

from core import bps, seki
from core.common import DATA, RAW, CheckFailed, read_json, write_long, write_release

from . import bi_surveys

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
    "dom_tourists": ("Domestic tourist trips", "trips", "BPS"),
    "motorcycles": ("Motorcycle sales, domestic", "units", "AISI"),
    "cars": ("Motor vehicle wholesales", "units", "Gaikindo (CEIC export to Oct 2026, then Gaikindo by hand)"),
    "credit_real": ("Consumer credit, real", "Rp billion at CPI prices", "Bank Indonesia SEKI I.10 / CPI (calculated)"),
    "retail": ("Retail sales, real (IPR)", "index, 2010 = 100", "Bank Indonesia Retail Sales Survey"),
    "confidence": ("Consumer confidence (IKK)", "index (above 100 = optimistic)", "Bank Indonesia Consumer Survey"),
    "unemployment": ("Unemployment rate", "% of labour force", "BPS Sakernas"),
    "ike": ("Current economic conditions index (IKE)", "index", "Bank Indonesia Consumer Survey"),
    "iek": ("Consumer expectations index (IEK)", "index", "Bank Indonesia Consumer Survey"),
    "iep": ("Expected income index (IEP)", "index", "Bank Indonesia Consumer Survey"),
    "ieklk": ("Expected job availability index (IEKLK)", "index", "Bank Indonesia Consumer Survey"),
    "ieku": ("Expected business activity index (IEKU)", "index", "Bank Indonesia Consumer Survey"),
    "layoffs": ("Layoffs", "persons", "Ministry of Manpower (Kemnaker)"),
    "wages_real": ("Wages, real", "Rp a month (nominal); yoy real", "BPS Sakernas / CPI (calculated)"),
    # production and activity (the page's first sub-section)
    "ip": ("Industrial production, large and medium manufacturing", "index, 2010 = 100", "BPS"),
    "imports_raw": ("Imports of raw materials and auxiliary goods", "US$ million (CIF)", "BPS"),
    "loans_real": ("Bank loans to the private sector, real", "Rp billion (nominal); yoy real", "Bank Indonesia SEKI I.1 / CPI (calculated)"),
    "loans": ("Bank loans to the private sector", "Rp billion", "Bank Indonesia SEKI I.1"),
    "m2": ("Broad money (M2)", "Rp billion", "Bank Indonesia SEKI I.1"),
    "ip_q": ("Industrial production, quarterly average of the monthly index (dated mid-quarter)", "index, 2010 = 100", "BPS (calculated)"),
    "mfg_va": ("Manufacturing value added, real (dated mid-quarter)", "Rp billion, 2010 prices", "BPS GDP"),
    "mfg_xfb": ("Manufacturing value added excluding food and beverages, real (dated mid-quarter)", "Rp billion, 2010 prices", "BPS GDP (calculated)"),
    "imports_cap": ("Imports of capital goods", "US$ million (CIF)", "BPS"),
    "cement": ("Cement consumption, domestic", "thousand tonnes", "Indonesia Cement Association (ASI)"),
    "cv": ("Commercial vehicle wholesales (pick-ups, trucks, buses)", "units", "Gaikindo"),
    "trucks": ("Truck wholesales (5 tonnes and over)", "units", "Gaikindo"),
    "invest": ("Investment realisation, total (dated mid-quarter)", "Rp billion", "BKPM / Ministry of Investment (calculated)"),
    "invest_ddi": ("Investment realisation, domestic (dated mid-quarter)", "Rp billion", "BKPM / Ministry of Investment"),
    "invest_fdi": ("Investment realisation, foreign (dated mid-quarter)", "US$ million", "BKPM / Ministry of Investment"),
    "lu_total": ("Bank loans, total (rupiah and foreign currency, all banks)", "Rp billion", "Bank Indonesia SEKI I.4"),
    "lu_inv": ("Bank loans, investment", "Rp billion", "Bank Indonesia SEKI I.6"),
    "lu_wc": ("Bank loans, working capital", "Rp billion", "Bank Indonesia SEKI I.8"),
    "lu_cons": ("Bank loans, consumption", "Rp billion", "Bank Indonesia SEKI I.10"),
    "palm": ("Palm oil production, CPO and PKO", "thousand tonnes", "GAPKI"),
    "ppi_mfg": ("Producer prices, manufacturing (quarterly, dated mid-quarter)", "% y/y", "BPS"),
}
# how the table reads each column: growth (y/y) or level, and which direction is better
MEASURE = {"ike": ("level", "up"), "iek": ("level", "up"), "iep": ("level", "up"), "ieklk": ("level", "up"),
           "ieku": ("level", "up"), "confidence": ("level", "up"), "unemployment": ("level", "down"), "layoffs": ("level", "down")}
RAWBI = RAW / "id" / "bi_surveys"


def bi_text(kind, y, m, misses, retry):
    """Cached report text, else download (unless a recent miss); None if BI has no report under that name."""
    f = RAWBI / f"{kind}-{y}-{m:02d}.txt.gz"
    if f.exists():
        return gzip.decompress(f.read_bytes()).decode("utf-8")
    key = f"{kind}-{y}-{m:02d}"
    # a missed month is tried again on about one run in ten (the site sometimes answers with its HTML page)
    if key in misses and not retry and zlib.crc32((key + dt.date.today().isoformat()).encode()) % 10:
        return None
    t = bi_surveys.fetch_text(kind, y, m)
    if t is None:
        misses.add(key)
        return None
    RAWBI.mkdir(parents=True, exist_ok=True)
    f.write_bytes(gzip.compress(t.encode("utf-8")))
    misses.discard(key)
    return t


def nxt(y, m, n):
    t = y * 12 + m - 1 + n
    return t // 12, t % 12 + 1


def bi_series(misses, start=2017):
    """Retail sales (level, y/y) and consumer confidence from the report PDFs, walking back from the latest month:
    a report is read only for a month that later reports do not already cover; later reports win."""
    today = dt.date.today()
    months = [(y, m) for y in range(start, today.year + 1) for m in range(1, 13) if (y, m) <= (today.year, today.month)]
    recent = set(months[-4:])
    ipr, ipr_y, ikk = {}, {}, {}
    # reports already cached are read first, newest first (a report covers up to about 33 earlier months)
    for f in sorted(RAWBI.glob("SPE-*.txt.gz"), reverse=True):
        lev, gr = bi_surveys.spe(gzip.decompress(f.read_bytes()).decode("utf-8"))
        for k, v in lev.items():
            if k >= "2016-01":
                ipr.setdefault(k, v)
        for k, v in gr.items():
            if k >= "2016-01":
                ipr_y.setdefault(k, v)
    for y, m in reversed(months):
        d = f"{y}-{m:02d}"
        if d < "2016-01":
            continue
        # a report gives its own month only as BI's projection, so an uncovered month is read from the next reports
        cands = [(y, m)] if (y, m) in recent and not (RAWBI / f"SPE-{y}-{m:02d}.txt.gz").exists() else [] if d in ipr_y else [nxt(y, m, 1), nxt(y, m, 2), (y, m)]
        for yy, mm in cands:
            if d in ipr_y and (y, m) not in recent:
                break
            if (yy, mm) > (today.year, today.month):
                continue
            t = bi_text("SPE", yy, mm, misses, (yy, mm) in recent)
            if t:
                lev, gr = bi_surveys.spe(t)
                # reports before Oct 2017 print their tables as images: the series starts in Jan 2016
                lev = {k: v for k, v in lev.items() if k >= "2016-01"}
                gr = {k: v for k, v in gr.items() if k >= "2016-01"}
                for k, v in lev.items():
                    ipr.setdefault(k, v)
                for k, v in gr.items():
                    ipr_y.setdefault(k, v)
        # consumer survey: kept from Aug 2019 (2018-19 reports are scanned images; the 2017 table layout misreads);
        # an uncovered month is also looked for in the next two reports' tables
        if d >= "2019-08":
            cands = [(y, m)] if (y, m) in recent else [] if d in ikk else [(y, m), nxt(y, m, 1), nxt(y, m, 2)]
            for yy, mm in cands:
                if d in ikk and (y, m) not in recent:
                    break
                if (yy, mm) > (today.year, today.month):
                    continue
                t = bi_text("SK", yy, mm, misses, (yy, mm) in recent)
                if t:
                    for k, v in bi_surveys.sk(t, yy, mm).items():
                        if k >= "2019-08":
                            ikk.setdefault(k, v)
    return ipr, ipr_y, ikk


def bi_sub():
    """Consumer survey sub-indices from the cached report texts, Aug 2019 on, newest report first."""
    sub = {k: {} for k in bi_surveys.SUB}
    for f in sorted(RAWBI.glob("SK-*.txt.gz"), reverse=True):
        y, m = int(f.name[3:7]), int(f.name[8:10])
        if (y, m) < (2019, 8):
            continue
        for k, d in bi_surveys.sk_sub(gzip.decompress(f.read_bytes()).decode("utf-8"), y, m).items():
            for kk, v in d.items():
                if kk >= "2019-08":
                    sub[k].setdefault(kk, v)
    return sub


KEM = "https://satudata.kemnaker.go.id/api/v1/data/"


def layoffs():
    """({YYYY-MM: persons}, {YYYY-MM: status}) from the latest Kemnaker workbook for each year from 2025."""
    import io
    import openpyxl
    items = []
    for p in range(1, 4):
        j = json.loads(urllib.request.urlopen(urllib.request.Request(KEM + f"list_data?page={p}&limit=100&search=PHK", headers=UA), timeout=90).read())
        items += j["data"]["data"]
        if len(items) >= j["data"]["total"]:
            break
    best = {}
    for x in items:
        mm = re.search(r"Ter-PHK,\s*Januari-(\w+) Tahun (\d{4})", x["judul"], re.I)
        if not mm or int(mm.group(2)) < 2025 or mm.group(1).lower() not in MON_ID:
            continue
        y, last = int(mm.group(2)), MON_ID[mm.group(1).lower()]
        if y not in best or (last, x["created_at"]) > best[y][0]:
            best[y] = ((last, x["created_at"]), x)
    val, status = {}, {}
    for y, (_, x) in sorted(best.items()):
        b = urllib.request.urlopen(urllib.request.Request(x["file"].replace(" ", "%20"), headers=UA), timeout=90).read()
        ws = openpyxl.load_workbook(io.BytesIO(b), data_only=True).worksheets[0]
        hdr = None
        for r in ws.iter_rows(values_only=True):
            if r and str(r[0] or "").strip().upper() == "PROVINSI":
                hdr = [str(c or "").strip() for c in r]
            elif hdr and r and str(r[0] or "").strip().upper() == "TOTAL":
                for h, v in zip(hdr[1:], r[1:]):
                    m = MON_ID.get(h.rstrip("*").lower())
                    if m and isinstance(v, (int, float)):
                        k = f"{y}-{m:02d}"
                        val[k] = float(v)
                        status[k] = "very provisional" if h.endswith("**") else "provisional" if h.endswith("*") else ""
                break
        if not hdr:
            raise CheckFailed([f"layoffs {y}: no PROVINSI/TOTAL rows in {x['judul']}"])
    return val, status


def wages():
    """{YYYY-MM: average net monthly wage, Rp}: var 1521 (Rata-Rata), 2563 (Rata-Rata, wins), 2846 (Jumlah, wins)."""
    out = {}
    for vid, row in ((1521, "Rata-Rata"), (2563, "Rata-Rata"), (2846, "Jumlah")):
        _, recs = bps.var_data(vid)
        for r in recs:
            if str(r.get("vervar_label", "")).strip() != row or r.get("value") is None:
                continue
            m = MON_ID.get((r["turtahun_label"] or "").strip().lower())
            if m:
                k = f"{r['year']}-{m:02d}"
                if k in out and abs(out[k] - r["value"]) > 1:
                    raise CheckFailed([f"wages {k}: {out[k]} vs var {vid} {r['value']}"])
                out[k] = r["value"]
    return out


def ikk_ceic():
    """{YYYY-MM: IKK} from the CEIC export of Bank Indonesia's series (277372502), hand-supplied."""
    import datetime as _dt
    import openpyxl
    f = RAW / "id" / "cons" / "ceic_ikk.xlsx"
    out = {}
    if f.exists():
        for r in openpyxl.load_workbook(f, data_only=True, read_only=True).worksheets[0].iter_rows(values_only=True):
            if r and isinstance(r[0], _dt.datetime) and isinstance(r[1], (int, float)):
                out[r[0].strftime("%Y-%m")] = float(r[1])
    return out


def unemployment():
    """{YYYY-MM: rate}: var 543 (row INDONESIA: annual 1986-2004, dated August; Feb and Aug from 2005),
    var 1953 (Feb, Aug, 2011-) and var 2560 (quarterly, 2025-; wins). All as published; overlaps must agree."""
    out = {}
    _, recs = bps.var_data(543)
    for r in recs:
        if str(r.get("vervar_label", "")).strip().upper() != "INDONESIA" or r.get("value") is None:
            continue
        lab = (r["turtahun_label"] or "").strip().lower()
        m = 8 if lab == "tahunan" else MON_ID.get(lab)
        if m:
            out[f"{r['year']}-{m:02d}"] = r["value"]
    for vid in (1953, 2560):
        _, recs = bps.var_data(vid)
        for r in recs:
            if r.get("turvar_label") != "Pengangguran" or not str(r.get("vervar_label", "")).startswith("Persentase"):
                continue
            m = MON_ID.get((r["turtahun_label"] or "").strip().lower())
            if m and r.get("value") is not None:
                k = f"{r['year']}-{m:02d}"
                if k in out and abs(out[k] - r["value"]) > 0.005:
                    raise CheckFailed([f"unemployment {k}: var 1953 {out[k]} vs var 2560 {r['value']}"])
                out[k] = r["value"]
    return out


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


SEKI_MON = {"jan": 1, "feb": 2, "mar": 3, "apr": 4, "mei": 5, "may": 5, "jun": 6, "jul": 7, "agu": 8, "ags": 8, "aug": 8,
            "sep": 9, "okt": 10, "oct": 10, "nov": 11, "des": 12, "dec": 12}


def _seki_label(sh, r):
    return re.sub(r"\s+", " ", " ".join(str(sh.cell_value(r, c)).strip() for c in range(min(4, sh.ncols))
                                        if isinstance(sh.cell_value(r, c), str))).strip()


def seki_monthly(b, find):
    """{YYYY-MM: value} from a SEKI workbook, every sheet with monthly columns (later sheets win). find(labels)
    gives the data row's index from the row labels (text in the first four columns). Columns are dated from Excel
    dates in the header rows above the data row (the row with most of them), or from month names whose year is
    the one labelled within the same run of months (at a year's start in older sheets, at its end in the current one)."""
    import xlrd  # noqa: PLC0415
    wb = xlrd.open_workbook(file_contents=b)
    out = {}
    for sh in wb.sheets():
        row = find([_seki_label(sh, r) for r in range(sh.nrows)])
        if row is None or row == []:
            continue
        first = min(row) if isinstance(row, list) else row
        cols = {}
        sers = [[(c, v) for c in range(3, sh.ncols) for v in [sh.cell_value(hr, c)] if isinstance(v, float) and 30000 < v < 60000]
                for hr in range(min(12, first))]
        best = max(sers, key=len) if sers else []
        if len(best) >= 6:
            for c, v in best:
                y, m = xlrd.xldate_as_tuple(v, wb.datemode)[:2]
                cols[c] = f"{y}-{m:02d}"
            # some sheets switch from Excel dates to month names part-way, with the year in a row above that column
            hb = sers.index(best)
            for c in range(3, sh.ncols):
                k = str(sh.cell_value(hb, c)).strip().lower().rstrip("*")[:3]
                if c not in cols and isinstance(sh.cell_value(hb, c), str) and k in SEKI_MON:
                    ys = [v for rr in range(max(0, hb - 2), hb) for v in [sh.cell_value(rr, c)] if isinstance(v, float) and 1960 < v < 2100]
                    if ys:
                        cols[c] = f"{int(ys[-1])}-{SEKI_MON[k]:02d}"
        else:
            for hr in range(min(12, first)):
                names = [(c, SEKI_MON[k]) for c in range(3, sh.ncols) for k in [str(sh.cell_value(hr, c)).strip().lower().rstrip("*")[:3]]
                         if isinstance(sh.cell_value(hr, c), str) and k in SEKI_MON]
                if len(names) < 6:
                    continue
                runs, cur, last = [], [], 0
                for c, m in names:
                    if m <= last:
                        runs.append(cur)
                        cur = []
                    cur.append((c, m))
                    last = m
                runs.append(cur)
                for run in runs:
                    ys = {int(v) for c, _ in run for rr in range(max(0, hr - 2), hr) for v in [sh.cell_value(rr, c)]
                          if isinstance(v, float) and 1960 < v < 2100}
                    if len(ys) == 1:
                        y = ys.pop()
                        cols.update({c: f"{y}-{m:02d}" for c, m in run})
                break
        rows_ = row if isinstance(row, list) else [row]
        for c, k in cols.items():
            vs = [sh.cell_value(r_, c) for r_ in rows_]
            if all(isinstance(v, float) for v in vs) and sum(vs) > 0:
                out[k] = sum(vs)
    return dict(sorted(out.items()))


RAWTR = RAW / "id" / "trade_brs"
NUM_ID = re.compile(r"-?\d{1,3}(?:\.\d{3})+,\d+|-?\d+,\d+")


def imports_raw_releases(after, warnings, label=r"Bahan Baku/Penolong", name="raw-material"):
    """Imports of raw materials and auxiliary goods for months after `after` (the WebAPI table ends earlier), from
    BPS's monthly trade press releases, table 9 (imports by use), row Bahan Baku/Penolong: year-ago month, previous
    month, this month, two year-to-date sums, then % changes. This month's value, and the previous month's as revised.
    Kept only where the published y/y matches the two published values (within 0.05pp). Texts cached."""
    RAWTR.mkdir(parents=True, exist_ok=True)
    rel = {}
    for r in bps.rows("list/model/pressrelease/domain/0000/lang/ind", stop=lambda r: (r.get("rl_date") or "9999") < after + "-15"):
        t = r.get("title") or ""
        if not re.match(r"(?i)ekspor", t) or "impor" not in t.lower() or re.search(r"(?i)indeks harga", t) or not r.get("pdf"):
            continue
        m = re.search(r"(?i)(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)\s+(\d{4})", t)
        if m:
            ym = f"{m.group(2)}-{MON_ID[m.group(1).lower()]:02d}"
            if ym > after and ym not in rel:
                rel[ym] = r["pdf"]
    out = {}
    for ym in sorted(rel):
        f = RAWTR / f"{ym}.txt.gz"
        if f.exists():
            text = gzip.decompress(f.read_bytes()).decode("utf-8")
        else:
            try:
                text = bps.pdf_text(bps.download(rel[ym]))
            except Exception as e:  # noqa: BLE001
                warnings.append(f"trade release {ym} not read ({e})")
                continue
            f.write_bytes(gzip.compress(text.encode("utf-8")))
        row = next((ln for ln in text.splitlines() if re.match(r"\s*" + label + r"\s", ln) and len(NUM_ID.findall(ln)) >= 9), None)
        if not row:
            warnings.append(f"trade release {ym}: imports-by-use row not found")
            continue
        n = [float(t.replace(".", "").replace(",", ".")) for t in NUM_ID.findall(row)]
        if abs((n[2] / n[0] - 1) * 100 - n[5]) > 0.05:
            warnings.append(f"trade release {ym}: {name} imports y/y {n[5]} does not match its values; skipped")
            continue
        y, m = int(ym[:4]), int(ym[5:])
        out[f"{y - (m == 1)}-{(m - 2) % 12 + 1:02d}"] = n[1]
        out[ym] = n[2]
    return out


PALM = OUT / "id_palm_manual.csv"
CEMENT = OUT / "id_cement_manual.csv"
CV = OUT / "id_cv_manual.csv"
INVEST = OUT / "id_invest_manual.csv"
FXM = DATA / "id" / "fx" / "id_fx_monthly.csv"


def investment_hand(warnings):
    """Cement, commercial vehicles and investment realisation from the hand files (history read from CEIC's copies
    of the national series; later months by hand from ASI, Gaikindo and BKPM releases).
    Returns monthly cement, cv, trucks and quarterly (mid-quarter key) invest, invest_ddi, invest_fdi."""
    M, Q = {}, {}
    if CEMENT.exists():
        M["cement"] = {r["date"][:7]: float(r["cement"]) for r in csv.DictReader(CEMENT.open()) if r["cement"]}
    if CV.exists():
        cv, tr = {}, {}
        for r in csv.DictReader(CV.open()):
            f = lambda k: float(r[k]) if r[k] else 0.0  # noqa: E731  bus >24t: blank before 2016 and in months with none
            cv[r["date"][:7]] = f("pickup") + f("truck_5_24") + f("truck_24") + f("bus_5_24") + f("bus_24")
            tr[r["date"][:7]] = f("truck_5_24") + f("truck_24")
        M["cv"], M["trucks"] = cv, tr
    if INVEST.exists():
        fx = {r["date"][:7]: float(r["avg"]) for r in csv.DictReader(FXM.open())} if FXM.exists() else {}
        ddi, fdi, tot = {}, {}, {}
        for r in csv.DictReader(INVEST.open()):
            y, m = int(r["quarter_end"][:4]), int(r["quarter_end"][5:7])
            k = f"{y}-{m - 1:02d}"
            ddi[k], fdi[k] = float(r["ddi_idr_bn"]), float(r["fdi_usd_mn"])
            rates = [fx.get(f"{y}-{m - i:02d}") for i in (0, 1, 2)]
            if all(rates):
                tot[k] = ddi[k] + fdi[k] * (sum(rates) / 3) / 1000  # US$ mn x Rp per US$ / 1000 = Rp bn
            else:
                warnings.append(f"investment realisation {k}: no rupiah rate for the whole quarter; total left blank")
        Q.update({"invest": tot, "invest_ddi": ddi, "invest_fdi": fdi})
    return M, Q


def palm(warnings):
    """Palm oil production (crude palm oil + palm kernel oil), thousand tonnes, GAPKI monthly, from the hand file
    data/id/cons/id_palm_manual.csv (history read from CEIC's GAPKI series; later months from GAPKI's releases).
    Warns where a month's CPO equals the same month a year earlier (GAPKI's Apr-Jun 2026 CPO figures repeat 2025's)."""
    if not PALM.exists():
        return {}
    rows = list(csv.DictReader(PALM.open()))
    c = {r["date"][:7]: float(r["cpo"]) for r in rows if r["cpo"]}
    out = {r["date"][:7]: float(r["cpo"]) + float(r["pko"]) for r in rows if r["cpo"] and r["pko"]}
    same = [k for k in c if f"{int(k[:4]) - 1}{k[4:]}" in c and c[k] == c[f"{int(k[:4]) - 1}{k[4:]}"]]
    if same:
        warnings.append(f"palm oil: CPO equal to the same month a year earlier in {', '.join(sorted(same))} (as published by GAPKI)")
    return out


GDPIND = DATA / "id" / "gdp" / "id_gdp_industry.csv"


def mfg_quarterly():
    """Real manufacturing value added (code 13000) and manufacturing less food and beverages (13000 - 13020),
    Rp billion at 2010 prices, quarterly, from id_gdp_bps's file; keyed by the quarter's middle month."""
    if not GDPIND.exists():
        return {}, {}
    lv = {}
    for r in csv.DictReader(GDPIND.open()):
        if r["code"] in ("13000", "13020") and r["real_level"]:
            lv[(r["code"], r["date"][:7])] = float(r["real_level"])
    mid = lambda d: f"{d[:4]}-{int(d[5:7]) + 1:02d}"  # noqa: E731  quarter start month + 1
    mfg = {mid(d): v for (c, d), v in lv.items() if c == "13000"}
    xfb = {mid(d): v - lv[("13020", d)] for (c, d), v in lv.items() if c == "13000" and ("13020", d) in lv}
    return mfg, xfb


def ppi_mfg():
    """BPS producer price inflation y/y, manufacturing (section C), quarterly, as published (var 2276, 2016 = 100),
    keyed by the quarter's middle month."""
    _, recs = bps.var_data(2276)
    q = {"triwulan i": 2, "triwulan ii": 5, "triwulan iii": 8, "triwulan iv": 11}
    return {f"{r['year']}-{q[lab]:02d}": r["value"] for r in recs
            for lab in [(r["turtahun_label"] or "").strip().lower()]
            if lab in q and re.sub(r"<[^>]+>", "", r["vervar_label"] or "").strip().upper().startswith("C. INDUSTRI PENGOLAHAN")}


def money_credit():
    """M2 and bank loans to the private sector (claims on the private sector: loans), SEKI I.1, Rp billion."""
    b, _ = seki.download("1_1")
    m2 = seki_monthly(b, lambda labs: next((i for i, l in enumerate(labs) if re.search(r"uang beredar luas ?\(m2\)", l, re.I)), None))

    def loans_row(labs):
        t = next((i for i, l in enumerate(labs) if re.search(r"tagihan kepada sektor swasta", l, re.I)), None)
        return None if t is None else next((i for i in range(t + 1, min(t + 4, len(labs))) if labs[i].lower().startswith("pinjaman")), None)
    return m2, seki_monthly(b, loans_row)


GROUPS = ("bank persero", "bank pemerintah daerah", "bank swasta nasional", "bank asing dan bank campuran", "bank perkreditan rakyat")


def loans_by_use():
    """Bank loans, rupiah and foreign currency, Rp billion, all banks incl. rural banks: total (SEKI I.4), investment
    (I.6) and working capital (I.8). Current sheets: the "6. Jumlah (1 s.d. 5)" row; older sheets have no total
    row, so the five bank groups are summed (a sheet counts only if all five are there)."""
    def find(labs):
        j = next((i for i, l in enumerate(labs) if re.search(r"jumlah \(1 s\.d\. 5\)", l, re.I)), None)
        if j is not None:
            return j
        g = []
        for name in GROUPS:
            i = next((i for i, l in enumerate(labs) if re.sub(r"^[\d.\s]*", "", l).lower().startswith(name)), None)
            if i is None:
                return None
            g.append(i)
        return g
    return {k: seki_monthly(seki.download(n)[0], find) for k, n in (("total", "1_4"), ("inv", "1_6"), ("wc", "1_8"))}


def real_yoy(s, cpi):
    """(1 + nominal y/y) / (1 + published CPI y/y) - 1, % (calculated)."""
    out = {}
    for k in s:
        p = f"{int(k[:4]) - 1}{k[4:]}"
        if p in s and k in cpi:
            out[k] = round(((s[k] / s[p]) / (1 + cpi[k] / 100) - 1) * 100, 2)
    return out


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
        S["dom_tourists"] = bps_monthly(1189, lambda l: l.upper() == "INDONESIA")
        S["ip"] = bps_monthly(2077, lambda l: l.upper() == "JUMLAH")
        S["imports_raw"] = bps_monthly(2356, lambda l: l.lower().startswith("total impor") and "bahan baku" in l.lower())
        if S["imports_raw"]:
            S["imports_raw"].update(imports_raw_releases(max(S["imports_raw"]), warnings))
        S["imports_cap"] = bps_monthly(2356, lambda l: l.lower().startswith("total impor") and "modal" in l.lower())
        if S["imports_cap"]:
            S["imports_cap"].update(imports_raw_releases(max(S["imports_cap"]), warnings, r"Barang Modal", "capital-goods"))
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
    misses = set(state.get("bi_misses", []))
    try:
        ipr, ipr_y, ikk = bi_series(misses)
        hist = ikk_ceic()
        bad = [f"{k}: report {ikk[k]} vs CEIC {v}" for k, v in hist.items() if k in ikk and abs(ikk[k] - v) > 0.05]
        if bad:
            raise CheckFailed(["consumer confidence, reports vs CEIC export: " + "; ".join(bad[:5])])
        for k, v in hist.items():
            ikk.setdefault(k, v)
        S["retail"], S["confidence"] = ipr, ikk
        sub = bi_sub()
        bad = [d for d in sub["iek"] if all(d in sub[c] for c in ("iep", "ieklk", "ieku"))
               and abs((sub["iep"][d] + sub["ieklk"][d] + sub["ieku"][d]) / 3 - sub["iek"][d]) > 0.15]
        for d in bad:
            for c in ("iep", "ieklk", "ieku"):
                sub[c].pop(d, None)
        if bad:
            warnings.append(f"consumer survey components left out where IEK is not their mean: {bad}")
        S.update(sub)
    except Exception as e:  # noqa: BLE001
        errors.append(f"BI surveys: {e}")
        ipr_y = {}
    try:
        S["unemployment"] = unemployment()
    except CheckFailed:
        raise
    except Exception as e:  # noqa: BLE001
        errors.append(f"unemployment: {e}")
    try:
        S["wages_real"] = wages()
    except CheckFailed:
        raise
    except Exception as e:  # noqa: BLE001
        errors.append(f"wages: {e}")
    try:
        S["layoffs"], lay_st = layoffs()
    except CheckFailed:
        raise
    except Exception as e:  # noqa: BLE001
        warnings.append(f"Kemnaker not read ({e}); layoffs kept from the last file")
        lay_st = {}
        try:
            with open(OUT / "id_cons_monthly.csv", encoding="utf-8") as fh:
                for r in csv.DictReader(fh):
                    if r["indicator"] == "layoffs" and r["value"]:
                        S.setdefault("layoffs", {})[r["date"][:7]] = float(r["value"]); lay_st[r["date"][:7]] = r.get("x_status", "")
        except FileNotFoundError:
            pass
        S.setdefault("layoffs", {})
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
    m2, ploans = money_credit()
    nom = lambda s: {k: g for k in s for g in [yoy(s, k)] if g is not None}  # noqa: E731
    # loans: real y/y (the table) and nominal y/y (the credit chart); M2: nominal y/y
    MC = {"loans_real": (ploans, real_yoy(ploans, cpi)), "loans": (ploans, nom(ploans)), "m2": (m2, nom(m2))}
    # bank loans by use (nominal y/y); consumption from I.10 (credit_real's source); total = the three (checked)
    try:
        lu = loans_by_use()
        MC.update({"lu_total": (lu["total"], nom(lu["total"])), "lu_inv": (lu["inv"], nom(lu["inv"])),
                   "lu_wc": (lu["wc"], nom(lu["wc"])), "lu_cons": (loans, nom(loans))})
        off = [k for k in lu["total"] if k in lu["inv"] and k in lu["wc"] and k in loans
               and abs(lu["total"][k] - lu["inv"][k] - lu["wc"][k] - loans[k]) > 0.005 * lu["total"][k]]
        if off:
            warnings.append(f"loans by use: investment + working capital + consumption differs from total by over 0.5% in {len(off)} months ({off[0]}..{off[-1]})")
    except Exception as e:  # noqa: BLE001
        warnings.append(f"loans by use not read ({e})")
    try:
        ppi = ppi_mfg()
    except Exception as e:  # noqa: BLE001
        ppi = {}
        warnings.append(f"producer prices not read ({e})")
    for k, (lv, g) in MC.items():
        if len(g) < 24:
            errors.append(f"{k}: only {len(g)} months")
    for k, s in S.items():
        if len(s) < {"unemployment": 8, "layoffs": 12, "wages_real": 8}.get(k, 24):
            errors.append(f"{k}: only {len(s)} months")
    if errors:
        raise CheckFailed(errors)
    rows = []
    for k in ["air", "rail", "sea", "tourists", "dom_tourists", "motorcycles", "cars", "ip", "imports_raw", "imports_cap"]:
        for d in sorted(S[k]):
            extra = car.get(d, {}) if k == "cars" else {}
            rows.append({"indicator": k, "date": f"{d}-01", "value": S[k][d], "yoy": yoy(S[k], d),
                         **{f"x_{a}": extra.get(a) for a in ("gasoline", "diesel", "hybrid", "phev", "bev", "ice_non_lcgc", "ev", "lcgc") if extra.get(a) is not None}})
    for k in ["retail", "confidence", "unemployment", "layoffs", "ike", "iek", "iep", "ieklk", "ieku"]:
        for d in sorted(S.get(k, {})):
            g = ipr_y.get(d) if k == "retail" else yoy(S[k], d) if k == "layoffs" else None
            rows.append({"indicator": k, "date": f"{d}-01", "value": S[k][d], "yoy": g,
                         **({"x_status": lay_st.get(d, "")} if k == "layoffs" else {})})
    for d in sorted(S["wages_real"]):
        w = S["wages_real"]
        p = f"{int(d[:4]) - 1}{d[4:]}"
        g = round(((w[d] / w[p]) / (1 + cpi[d] / 100) - 1) * 100, 2) if p in w and d in cpi else None
        rows.append({"indicator": "wages_real", "date": f"{d}-01", "value": w[d], "yoy": g})
    for d in sorted(loans):
        rows.append({"indicator": "credit_real", "date": f"{d}-01", "value": round(loans[d], 1), "yoy": ln.get(d)})
    for k, (lv, g) in MC.items():
        for d in sorted(lv):
            rows.append({"indicator": k, "date": f"{d}-01", "value": round(lv[d], 1), "yoy": g.get(d)})
    # quarterly: industrial production (average of complete quarters) and manufacturing value added
    ipq = {}
    for y in sorted({k[:4] for k in S.get("ip", {})}):
        for qn in range(4):
            ms = [f"{y}-{qn * 3 + i:02d}" for i in (1, 2, 3)]
            if all(m in S["ip"] for m in ms):
                ipq[f"{y}-{qn * 3 + 2:02d}"] = sum(S["ip"][m] for m in ms) / 3
    mfg, xfb = mfg_quarterly()
    if not mfg:
        warnings.append("manufacturing value added: data/id/gdp/id_gdp_industry.csv not found")
    for k, s_ in (("ip_q", ipq), ("mfg_va", mfg), ("mfg_xfb", xfb)):
        for d in sorted(s_):
            rows.append({"indicator": k, "date": f"{d}-01", "value": round(s_[d], 2), "yoy": yoy(s_, d)})
    IM, IQ = investment_hand(warnings)
    for k, s_ in {**IM, **IQ}.items():
        for d in sorted(s_):
            rows.append({"indicator": k, "date": f"{d}-01", "value": round(s_[d], 2), "yoy": yoy(s_, d)})
    pl = palm(warnings)
    for d in sorted(pl):
        rows.append({"indicator": "palm", "date": f"{d}-01", "value": round(pl[d], 1), "yoy": yoy(pl, d)})
    for d in sorted(ppi):
        rows.append({"indicator": "ppi_mfg", "date": f"{d}-01", "value": ppi[d], "yoy": ppi[d]})
    latest = {k: max(S[k]) for k in S}
    latest.update({k: max(g) if g else None for k, (lv, g) in MC.items()})
    latest["credit_real"] = max(ln) if ln else None
    fp = hashlib.sha256(json.dumps(rows, sort_keys=True, default=str).encode()).hexdigest()[:16]
    if state.get("fingerprint") == fp and not force:
        return {"updated": False, "code": state.get("code"), "summary": "no change"}
    cols = ["indicator", "label", "unit", "source", "measure", "better", "date", "value", "yoy", "x_gasoline", "x_diesel", "x_hybrid", "x_phev", "x_bev", "x_ice_non_lcgc", "x_ev", "x_lcgc", "x_status"]
    with open(OUT / "id_cons_monthly.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=cols, lineterminator="\n", extrasaction="ignore")
        w.writeheader()
        for r in rows:
            lab = LABELS[r["indicator"]]
            ms = MEASURE.get(r["indicator"], ("yoy", "up"))
            w.writerow({**r, "label": lab[0], "unit": lab[1], "source": lab[2], "measure": ms[0], "better": ms[1]})
    code = "C" + max(v for v in latest.values() if v)
    nlong = write_long(({"country": "ID", "indicator": "cons_hf", "series": r["indicator"], "label": LABELS[r["indicator"]][0],
                         "measure": "level", "area": "", "freq": "M", "date": r["date"], "value": r["value"],
                         "unit": LABELS[r["indicator"]][1], "source": LABELS[r["indicator"]][2], "release": code} for r in rows), OUT / "long.csv")
    NM = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
    ml = lambda ym: f"{NM[int(ym[5:7]) - 1]} {ym[:4]}"
    # label: the month most indicators have reached, and which are ahead or behind (unemployment is quarterly: left out)
    mon = {k: v for k, v in latest.items() if v and k not in ("unemployment", "wages_real", "ike", "iek", "iep", "ieklk", "ieku")}
    common = max(set(mon.values()), key=lambda v: (list(mon.values()).count(v), v))
    diff = sorted({v for v in mon.values() if v != common})
    label = f"Latest month: {ml(common)}" + "".join(
        f"; {ml(v)} for {', '.join(LABELS[k][0].split(',')[0].split(' (')[0].lower() for k, x in mon.items() if x == v)}" for v in diff)
    write_release(OUT, {"code": code, "label": label, "latest": latest},
                  warnings, len(rows), {"fingerprint": fp, "long_rows": nlong, "bi_misses": sorted(misses)})
    return {"updated": True, "code": code, "summary": "; ".join(f"{k} {min(S[k]) if k in S else min(ln)}..{v}" for k, v in latest.items()), "warnings": warnings}
