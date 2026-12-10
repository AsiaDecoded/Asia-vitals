"""Indonesia merchandise trade: BPS monthly exports and imports and quarterly export and import price indices,
from the BPS WebAPI dynamic tables (key: repository secret BPS_KEY). As published, nothing calculated.

Monthly (US$ million; exports FOB, imports CIF; volumes in thousand tonnes):
  196 exports, 497 imports, 498 trade balance (Jan 2017 on in the WebAPI);
  1753, 1754 exports and imports by oil and gas / non-oil and gas; 2172, 2173 the same in volume;
  2309, 2359 exports and imports by SITC section (Jan 2022 on);
  2356 imports by broad economic category (consumption goods, raw materials, capital goods and their parts).
Quarterly (2023 = 100, from Q1 2024; BPS rebased from 2010 = 100 in March 2025):
  2487, 2490 export and import price indices (oil and gas, non-oil and gas, total); 2488, 2491 q/q; 2489, 2492 y/y.

Volumes before January 2012 (not in the WebAPI): total exports from January 2000 are read from the hand file
data/id/trade/id_trade_vol_manual.csv: BPS figures as carried by CEIC, whose annual sums equal BPS's own annual
table (static table 1009) for 2001-2007 and 2009-2011; for 2000 and 2008, where they do not (1.1% lower, 0.4%
higher), CEIC's months are scaled so that the year adds up to BPS's annual total (calculated; BPS has no monthly
figures online for those years). Import volumes start with the WebAPI in January 2012.

Annual volumes (series exports_vol_annual, imports_vol_annual, dated 1 January of the year), thousand tonnes, as
published: exports from the total row of static table 1009 (by destination, from 2000) and, for 1986-1999, the
same table's total as printed in BPS's statistical yearbooks (hand file data/id/trade/id_export_vol_yearbook.csv);
imports from the total row of variable 1837 (by use of goods, from 1989).

Imports by use (consumption goods, raw materials and auxiliary goods, capital goods; US$ million, cif), series
imports_consumer, imports_raw, imports_capital: variable 2356 covers January 2021 to December 2025. Earlier months
(from April 1997) and the annual figures from 1988 (series ..._annual) are from BPS's monthly bulletin "Indikator
Ekonomi", table 6.14 (import values by broad economic category), entered from the bulletins into the hand file
data/id/trade/id_import_use_bulletin.csv (each month from the latest issue read that prints it, with the issue
named; read with pipeline/tools/imp_use_probe.py, the March, June, September and December issues of 1999-2026).
A month is entered only where the three groups add up to the printed total, and that total equals BPS's monthly
total imports (variable 1753) except in five months that BPS revised afterwards (noted in the file). Later months are from table 9 of the monthly trade press releases (this month and
the month before, as revised). Annual volumes by use (series ..._vol_annual), thousand tonnes, from variable 1837
(from 1989).

Checks against the press release: the title of each monthly release states exports and imports in US$ billion
(two decimals); the latest month must round to those. Releases: monthly, about the 1st to the 15th of the
second month after the reference month (Aug 2026 on 1 Oct 2026), 11:00 Jakarta; price indices quarterly.
"""
import csv
import gzip
import hashlib
import json
import re

from core import bps
from core.common import DATA, RAW, CheckFailed, read_json, write_long, write_release

NAME = "id_trade_bps"
DESCRIPTION = "Indonesia trade (BPS): monthly exports, imports and balance by oil-gas and SITC; quarterly trade price indices"
OUT = DATA / "id" / "trade"
RAWDIR = RAW / "id" / "trade_bps"
SOURCE = "BPS-Statistics Indonesia (WebAPI)"
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
SITC = ["Food and live animals", "Beverages and tobacco", "Crude materials, inedible, except fuels",
        "Mineral fuels, lubricants and related materials", "Animal and vegetable oils, fats and waxes",
        "Chemicals and related products", "Manufactured goods classified chiefly by material",
        "Machinery and transport equipment", "Miscellaneous manufactured articles",
        "Commodities and transactions not classified elsewhere"]
UNIT_V, UNIT_T = "US$ million", "thousand tonnes"


def _split(label):
    s = (label or "").lower().replace("-", "").replace(" ", "")
    if s.startswith("nonmigas"):
        return "nonoilgas"
    if s.startswith("migas"):
        return "oilgas"
    if s.startswith("jumlah") or s == "indonesia":
        return "total"
    return None


UNIT_WANT = {UNIT_V: "juta us$", UNIT_T: "ribu ton"}
SKIPPED = {}


def monthly_series(raw):
    """{(series, date): (label, unit, value)} for the monthly variables. A year whose stated unit is not the one
    expected (US$ million, thousand tonnes) is left out, not converted (the trade balance is stated in US$ billion,
    one decimal, in some years)."""
    out = {}
    SKIPPED.clear()

    def put(series, label, unit, r):
        freq, date = bps.period_of(r)
        if freq != "M":
            return
        if (r.get("unit") or "").lower().replace(" ", "") != UNIT_WANT[unit].replace(" ", ""):
            SKIPPED.setdefault(series, set()).add(f"{r['year']} ({r.get('unit')})")
            return
        out[(series, date)] = (label, unit, r["value"])

    for vid, flow in ((196, "exports"), (497, "imports"), (498, "balance")):
        for r in raw[vid][1]:
            put(f"{flow}_total", {"exports": "Exports", "imports": "Imports", "balance": "Trade balance"}[flow], UNIT_V, r)
    for vid, flow, unit, suf in ((1753, "exports", UNIT_V, ""), (1754, "imports", UNIT_V, ""),
                                 (2172, "exports", UNIT_T, "_vol"), (2173, "imports", UNIT_T, "_vol")):
        for r in raw[vid][1]:
            k = _split(r["vervar_label"])
            if not k:
                continue
            lab = {"total": "Total", "oilgas": "Oil and gas", "nonoilgas": "Non-oil and gas"}[k]
            put(f"{flow}_{k}{suf}", f"{flow.capitalize()}: {lab}{' (volume)' if suf else ''}", unit, r)
    for vid, flow in ((2309, "exports"), (2359, "imports")):
        for r in raw[vid][1]:
            m = re.match(r"\s*(\d)\.", r["vervar_label"] or "")
            if m:
                put(f"{flow}_sitc{m.group(1)}", f"{flow.capitalize()}: SITC {m.group(1)} {SITC[int(m.group(1))]}", UNIT_V, r)
            elif _split(r["vervar_label"]) == "total":
                put(f"{flow}_sitc_total", f"{flow.capitalize()}: SITC total", UNIT_V, r)
    for r in raw[2356][1]:
        lab = re.sub(r"\s+", " ", (r["vervar_label"] or "").strip())
        put(f"imports_bec{int(r['vervar']):02d}", f"Imports by use: {lab}", UNIT_V, r)
    return out


BEC_TOTALS = {"konsumsi": ("imports_consumer", "Imports: consumption goods"),
              "bahan baku": ("imports_raw", "Imports: raw materials and auxiliary goods"),
              "barang modal": ("imports_capital", "Imports: capital goods")}


def bec_totals(m):
    """The three 'TOTAL IMPOR ...' rows of variable 2356 under stable names (the rows between them keep BPS's
    Indonesian labels; the dashboard shows only the three totals)."""
    out = {}
    for (s, d), (lab, unit, v) in m.items():
        if not s.startswith("imports_bec") or not lab.lower().startswith("imports by use: total impor"):
            continue
        for key, (name, label) in BEC_TOTALS.items():
            if key in lab.lower():
                out[(name, d)] = (label, unit, v)
    return out


def price_series(raw):
    """{(series, date): {index, qoq, yoy}} for the quarterly export and import price indices."""
    out = {}
    for vid, flow, field in ((2487, "export", "index"), (2488, "export", "qoq"), (2489, "export", "yoy"),
                             (2490, "import", "index"), (2491, "import", "qoq"), (2492, "import", "yoy")):
        for r in raw[vid][1]:
            freq, date = bps.period_of(r)
            if freq != "Q":
                continue
            k = _split(r["vervar_label"]) or "total"
            out.setdefault((f"{flow}_{k}", date), {})[field] = r["value"]
    return out


def manual_volumes(m):
    """Total export and import volumes for months before the WebAPI's first (January 2012), from the hand file
    data/id/trade/id_trade_vol_manual.csv (date, exports_vol, imports_vol, source): BPS figures as carried by CEIC,
    thousand tonnes. Only months the WebAPI does not have are added; returns how many."""
    path = OUT / "id_trade_vol_manual.csv"
    if not path.exists():
        return 0
    n = 0
    with open(path, newline="", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            for col, series, label in (("exports_vol", "exports_total_vol", "Exports: Total (volume)"), ("imports_vol", "imports_total_vol", "Imports: Total (volume)")):
                if r.get(col) not in ("", None) and (series, r["date"]) not in m:
                    m[(series, r["date"])] = (label, UNIT_T, float(r[col]))
                    n += 1
    return n


def _idn(s):
    """A number as BPS's static tables print it (225.102,8)."""
    s = (s or "").strip().replace(".", "").replace(",", ".")
    try:
        return float(s)
    except ValueError:
        return None


def annual_volumes():
    """Annual export and import volumes, thousand tonnes, as published by BPS: ({year: value}, {year: value}, notes).
    Exports: the total row of static table 1009 (export volume by destination, from 2000). Imports: the total row of
    variable 1837 (import volume by use of goods, from 1989), which equals the sum of the monthly series in every
    full year; variable 1493 (by SITC group, from 2010) is read only to report where it differs (2021 and 2022)."""
    import html  # noqa: PLC0415
    notes = []
    d = bps.call("view/model/statictable/domain/0000/id/1009/lang/ind")
    tab = html.unescape(d["data"]["table"])
    rows = []
    for tr in re.findall(r"<tr[^>]*>(.*?)</tr>", tab, re.S):
        cells = [re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", c)).strip() for c in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", tr, re.S)]
        if any(cells):
            rows.append(cells)
    years = [int(c) for r in rows if r[0].lower().startswith("negara") for c in r[1:] if re.fullmatch(r"(19|20)\d\d", c)]
    total = next((r for r in rows if r[0].strip().lower() == "jumlah"), None)
    vals = [_idn(c) for c in (total or [])[1:]]
    ex = {}
    if total and len(vals) == len(years) and None not in vals and years == list(range(years[0], years[0] + len(years))):
        ex = dict(zip(years, vals))
    else:
        notes.append(f"static table 1009: total row not read ({len(years)} years, {len(vals)} values)")

    # before 2000: the same table's total as printed in BPS's statistical yearbooks, entered by hand
    book = OUT / "id_export_vol_yearbook.csv"
    if book.exists():
        with open(book, newline="", encoding="utf-8") as f:
            for r in csv.DictReader(f):
                y, v = int(r["year"]), float(r["exports_vol"])
                if y in ex:
                    if abs(ex[y] - v) > 0.05:
                        notes.append(f"export volume {y}: yearbook {v:,.1f} vs static table 1009 {ex[y]:,.1f}")
                else:
                    ex[y] = v

    def totals(vid):
        _meta, recs = bps.var_data(vid)
        out, labels = {}, set()
        for r in recs:
            lab = (r.get("vervar_label") or "").strip()
            labels.add(lab[:40])
            if re.match(r"(?i)^(jumlah|total)\b", lab) and (r.get("unit") or "").lower().replace(" ", "") == "ributon" and r.get("value") is not None:
                out[int(r["year"])] = float(r["value"])
        return out, sorted(labels)
    im, labels = totals(1837)
    sitc, _ = totals(1493)
    if not im:
        notes.append(f"variable 1837 (imports by use): no total row ({labels[:6]}); variable 1493 used instead")
        im = sitc
    else:
        off = [f"{y}: {im[y]:,.0f} vs {sitc[y]:,.0f}" for y in sorted(set(im) & set(sitc)) if abs(sitc[y] / im[y] - 1) > 0.005]
        if off:
            notes.append(f"import volume: the SITC table (1493) differs from the by-use table (1837, used) in {off}")
    return ex, im, notes


USE = {"consumer": ("Imports: consumption goods", r"Barang Konsumsi", "konsumsi"),
       "raw": ("Imports: raw materials and auxiliary goods", r"Bahan Baku/Penolong", "bahan baku"),
       "capital": ("Imports: capital goods", r"Barang Modal", "modal")}
BULLETIN = OUT / "id_import_use_bulletin.csv"


def imports_by_use(m, warnings):
    """Adds to m the imports-by-use history and the months after the WebAPI table (see the module docstring).
    Returns a short summary. Nothing is added for a month unless all three groups are read; the three must add up
    to BPS's total imports for the month within 0.1% or a warning is raised (not for the months the hand file notes
    as revised by BPS after the bulletin last printed them)."""
    have = sorted(d for (s, d) in m if s == "imports_raw")
    added = {"bulletin": 0, "releases": 0, "annual": 0, "volume": 0}
    known = set()      # months whose total BPS revised after the bulletin last printed the split (noted in the file)
    if BULLETIN.exists():
        with open(BULLETIN, newline="", encoding="utf-8") as f:
            for r in csv.DictReader(f):
                vals = {g: float(r[g]) for g in USE}
                if r["freq"] == "A":
                    for g, (lab, _row, _k) in USE.items():
                        m[(f"imports_{g}_annual", r["date"])] = (f"{lab}, annual", UNIT_V, vals[g])
                    added["annual"] += 1
                elif ("imports_raw", r["date"]) not in m:
                    for g, (lab, _row, _k) in USE.items():
                        m[(f"imports_{g}", r["date"])] = (lab, UNIT_V, vals[g])
                    added["bulletin"] += 1
                    if "revised" in (r.get("note") or ""):
                        known.add(r["date"])
                else:
                    off = [g for g in USE if abs(vals[g] / m[(f"imports_{g}", r["date"])][2] - 1) > 0.02]
                    if off:
                        warnings.append(f"imports by use {r['date'][:7]}: bulletin differs from the WebAPI table by more than 2% for {off}")
    else:
        warnings.append("imports by use: hand file id_import_use_bulletin.csv not found; history before 2021 left out")
    if have:      # months after the WebAPI table: the trade press releases
        from ..id_cons_alt import imports_raw_releases  # noqa: PLC0415
        after, got = have[-1][:7], {}
        for g, (_lab, row, _k) in USE.items():
            got[g] = imports_raw_releases(after, warnings, row, g)
        for ym in sorted(set(got["raw"]) & set(got["consumer"]) & set(got["capital"])):
            if ym > after:
                for g, (lab, _row, _k) in USE.items():
                    m[(f"imports_{g}", f"{ym}-01")] = (lab, UNIT_V, got[g][ym])
                added["releases"] += 1
    ds = sorted(d for (s, d) in m if s == "imports_raw")
    gaps = [b for a, b in zip(ds, ds[1:]) if (int(b[:4]) * 12 + int(b[5:7])) - (int(a[:4]) * 12 + int(a[5:7])) != 1]
    if gaps:
        warnings.append(f"imports by use: months missing before {gaps[:8]}")
    off = []
    for d in ds:
        tot = m.get(("imports_total", d))
        s = sum(m[(f"imports_{g}", d)][2] for g in USE)
        if tot and d not in known and abs(s / tot[2] - 1) > 0.001:
            off.append(f"{d[:7]} ({s:,.1f} vs {tot[2]:,.1f})")
    if off:
        warnings.append(f"imports by use: the three groups differ from total imports by more than 0.1% in {len(off)} months, e.g. {off[:6]}")
    try:      # annual volumes by use
        _meta, recs = bps.var_data(1837)
        for r in recs:
            lab = (r.get("vervar_label") or "").lower()
            g = next((g for g, (_l, _row, k) in USE.items() if k in lab), None)
            if g and (r.get("unit") or "").lower().replace(" ", "") == "ributon" and r.get("value") is not None:
                m[(f"imports_{g}_vol_annual", f"{int(r['year'])}-01-01")] = (f"{USE[g][0]} (volume), annual", UNIT_T, float(r["value"]))
                added["volume"] += 1
    except Exception as e:  # noqa: BLE001
        warnings.append(f"imports by use, annual volumes (variable 1837): {e}")
    return (f"imports by use {ds[0][:7]}..{ds[-1][:7]} ({added['bulletin']} months from the bulletin file, {added['releases']} from releases), "
            f"{added['annual']} annual rows, {added['volume'] // 3} years of volumes; {len(known)} months where BPS later revised the total") if ds else "imports by use: none"


def release_titles():
    """{YYYY-MM: (exports bn, imports bn, release date)} from the monthly trade release titles."""
    out = {}
    pat = re.compile(r"(?i)ekspor dan impor indonesia\s+([a-z]+)\s+(\d{4}).*?usd\s*([\d.,]+)\s*miliar.*?usd\s*([\d.,]+)\s*miliar")
    for r in bps.rows("list/model/pressrelease/domain/0000/lang/ind", stop=lambda r: (r.get("rl_date") or "9999") < "2024-01"):
        m = pat.search(r.get("title") or "")
        if m and m.group(1).lower() in bps.MONTHS_ID:
            ym = f"{m.group(2)}-{bps.MONTHS_ID[m.group(1).lower()]:02d}"
            out.setdefault(ym, (bps.num(m.group(3)), bps.num(m.group(4)), r.get("rl_date")))
    return out


def checks(m, p, titles):
    errors, warnings = [], []
    dates = sorted({d for s, d in m if s == "exports_total"})
    if not dates:
        return ["no monthly exports"], warnings
    latest = dates[-1]
    for s in ("exports_total", "imports_total"):
        if (s, latest) not in m:
            errors.append(f"latest month {latest}: {s} missing")
    late = [s for s in ("balance_total", "exports_oilgas", "exports_nonoilgas", "imports_oilgas", "imports_nonoilgas",
                        "exports_sitc_total", "imports_sitc_total") if (s, latest) not in m]
    if late:      # BPS fills the detail tables after the headline ones
        warnings.append(f"latest month {latest}: not yet published: {late}")
    y0 = int(dates[0][:4])
    want = [f"{y}-{mm:02d}-01" for y in range(y0, int(latest[:4]) + 1) for mm in range(1, 13) if f"{y}-{mm:02d}-01" <= latest]
    miss = [d for d in want if d >= dates[0] and ("exports_total", d) not in m]
    if miss:
        errors.append(f"exports missing for {miss[:8]}")
    v = lambda s, d: m[(s, d)][2] if (s, d) in m else None  # noqa: E731
    bad, dropped = [], []
    for d in want:
        x, im, b = v("exports_total", d), v("imports_total", d), v("balance_total", d)
        if None not in (x, im, b) and abs(x - im - b) > 0.25:
            # the balance table states US$ million but carries US$ billion in some years: those values are left out
            if abs(b * 1000 - (x - im)) <= 60:
                del m[("balance_total", d)]
                dropped.append(d)
            else:
                bad.append(f"{d} balance {b} vs {x - im:.1f}")
        for flow in ("exports", "imports"):
            t, o, n = v(f"{flow}_total", d), v(f"{flow}_oilgas", d), v(f"{flow}_nonoilgas", d)
            if None not in (t, o, n) and abs(o + n - t) > 0.25:
                bad.append(f"{d} {flow}: oil-gas + non-oil {o + n:.1f} vs {t}")
            st = v(f"{flow}_sitc_total", d)
            secs = [v(f"{flow}_sitc{i}", d) for i in range(10)]
            if st is not None and t is not None and abs(st - t) > 2.0:  # SITC tables are rounded to US$ 1 mn
                bad.append(f"{d} {flow}: SITC total {st} vs {t}")
            if st is not None and None not in secs and abs(sum(secs) - st) > 1.0:
                warnings.append(f"{d} {flow}: SITC sections sum to {sum(secs):.1f}, total {st}")
    if dropped:
        warnings.append(f"trade balance left out for {len(dropped)} months ({dropped[0]} to {dropped[-1]}): published in US$ billion under a US$ million label")
    if bad:      # the detail tables are revised on their own timetable, so they can differ from the headline tables
        warnings.append(f"published totals do not add up in {len(bad)} cases: {bad[:6]}")
    ym = latest[:7]
    if ym in titles:
        xb, mb, _ = titles[ym]
        if round(v("exports_total", latest) / 1000, 2) != xb or round(v("imports_total", latest) / 1000, 2) != mb:
            errors.append(f"{ym}: WebAPI exports {v('exports_total', latest)}, imports {v('imports_total', latest)} "
                          f"vs release title US$ {xb} bn and {mb} bn")
    else:
        warnings.append(f"{ym}: no release title found to check the latest month against")
    for ymx, (xb, mb, _d) in titles.items():
        x, im = v("exports_total", ymx + "-01"), v("imports_total", ymx + "-01")
        if x is not None and ymx != ym and (abs(x / 1000 - xb) > 0.006 or abs(im / 1000 - mb) > 0.006):
            warnings.append(f"{ymx}: WebAPI {x}/{im} differs from the release title {xb}/{mb} bn (revised since)")
    pq = sorted({d for s, d in p if s == "export_total"})
    if not pq:
        errors.append("no export price index")
    else:
        for s in ("export_total", "import_total"):
            f = p.get((s, pq[-1]), {})
            if "index" not in f or "yoy" not in f:
                errors.append(f"{s} {pq[-1]}: index or y/y missing")
        for (s, d), f in p.items():
            pd_ = f"{int(d[:4]) - 1}{d[4:]}"
            if "yoy" in f and "index" in f and "index" in p.get((s, pd_), {}):
                calc = (f["index"] / p[(s, pd_)]["index"] - 1) * 100
                if abs(calc - f["yoy"]) > 0.02:
                    warnings.append(f"{s} {d}: y/y {f['yoy']} vs index {calc:.2f}")
    return errors, warnings


def update(force=False, **_):
    OUT.mkdir(parents=True, exist_ok=True)
    RAWDIR.mkdir(parents=True, exist_ok=True)
    state = read_json(OUT / "release.json", {}) or {}
    years = bps.var_years(196)
    meta, recs = bps.var_data(196, years={max(years)})
    months = sorted(bps.period_of(r)[1] for r in recs if bps.period_of(r)[0] == "M")
    pyears = bps.var_years(2487)
    pmeta, precs = bps.var_data(2487, years={max(pyears)})
    pq = sorted(bps.period_of(r)[1] for r in precs if bps.period_of(r)[0] == "Q")
    if not months:
        raise CheckFailed(["WebAPI variable 196: no monthly exports in the latest year"])
    latest, platest = months[-1], (pq[-1] if pq else None)
    if (state.get("latest_month") == latest and state.get("latest_quarter_prices") == platest
            and state.get("last_update") == (meta or {}).get("last_update") and not force):
        return {"updated": False, "code": state.get("code"), "summary": f"no change (latest {state.get('label')})"}
    raw = {}
    for vid in (196, 497, 498, 1753, 1754, 2172, 2173, 2309, 2359, 2356, 2487, 2488, 2489, 2490, 2491, 2492):
        raw[vid] = bps.var_data(vid)
    m = monthly_series(raw)
    m.update(bec_totals(m))
    hand = manual_volumes(m)
    ex_a, im_a, anotes = annual_volumes()
    for series, label, vals in (("exports_vol_annual", "Exports: Total (volume), annual", ex_a), ("imports_vol_annual", "Imports: Total (volume), annual", im_a)):
        for y, v in vals.items():
            m[(series, f"{y}-01-01")] = (label, UNIT_T, v)
    p = price_series(raw)
    titles = release_titles()
    errors, warnings = checks(m, p, titles)
    use_note = imports_by_use(m, warnings)
    warnings += [f"{s}: years left out, unit not US$ million / thousand tonnes: {sorted(y)}" for s, y in SKIPPED.items()]
    warnings += anotes
    if len(ex_a) < 20 or len(im_a) < 10:
        errors.append(f"annual volumes: exports {len(ex_a)} years, imports {len(im_a)} years")
    for flow, vals in (("exports", ex_a), ("imports", im_a)):      # annual tables against the sum of the monthly series
        for y, v in sorted(vals.items()):
            ms = [m[(f"{flow}_total_vol", f"{y}-{mm:02d}-01")][2] for mm in range(1, 13) if (f"{flow}_total_vol", f"{y}-{mm:02d}-01") in m]
            if len(ms) == 12 and abs(sum(ms) / v - 1) > 0.01:
                warnings.append(f"{flow} volume {y}: annual table {v:,.0f} vs sum of months {sum(ms):,.0f}")
    for s in ("exports_total_vol", "imports_total_vol"):       # the hand file must meet the WebAPI series with no gap
        ds = sorted(d for (ss, d) in m if ss == s)
        gaps = [b for a, b in zip(ds, ds[1:]) if (int(b[:4]) * 12 + int(b[5:7])) - (int(a[:4]) * 12 + int(a[5:7])) != 1]
        if gaps:
            errors.append(f"{s}: months missing before {gaps[:6]}")
    if state.get("latest_month") and latest < state["latest_month"]:
        errors.append(f"latest month {latest} is before the one stored ({state['latest_month']})")
    if errors:
        raise CheckFailed(errors)

    rel = {ym + "-01": d for ym, (_x, _m, d) in titles.items()}
    rows = [{"date": d, "series": s, "label": lab, "unit": unit, "value": val, "release_date": rel.get(d, "")}
            for (s, d), (lab, unit, val) in sorted(m.items(), key=lambda kv: (kv[0][1], kv[0][0]))]
    cols = ["date", "series", "label", "unit", "value", "release_date"]
    with open(OUT / "id_trade.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(cols)
        for r in rows:
            w.writerow([r[c] for c in cols])
    # dashboard copy: the series the page draws (BEC detail rows left out)
    keep = [r for r in rows if not r["series"].startswith("imports_bec")]
    with open(OUT / "id_trade_dash.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(cols[:5])
        for r in keep:
            w.writerow([r[c] for c in cols[:5]])
    plab = {"total": "", "oilgas": ": oil and gas", "nonoilgas": ": non-oil and gas"}
    prow = []
    for (s, d), f in sorted(p.items(), key=lambda kv: (kv[0][1], kv[0][0])):
        flow, k = s.split("_", 1)
        prow.append({"date": d, "series": s, "label": f"{flow.capitalize()} price index{plab[k]}",
                     "index": f.get("index"), "qoq": f.get("qoq"), "yoy": f.get("yoy")})
    pcols = ["date", "series", "label", "index", "qoq", "yoy"]
    with open(OUT / "id_trade_prices.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(pcols)
        for r in prow:
            w.writerow(["" if r[c] is None else r[c] for c in pcols])
    with gzip.open(RAWDIR / "webapi.json.gz", "wt", encoding="utf-8") as fh:
        json.dump({str(k): {"meta": mm, "records": rr} for k, (mm, rr) in raw.items()}, fh, ensure_ascii=False)

    code = "T" + latest[:7]
    label = f"{MONTHS[int(latest[5:7]) - 1]} {latest[:4]}"

    def long_rows():
        for r in rows:
            yield {"country": "ID", "indicator": "trade", "series": r["series"], "label": r["label"], "measure": "value",
                   "area": "national", "freq": "A" if r["series"].endswith("_annual") else "M", "date": r["date"], "value": r["value"], "unit": r["unit"],
                   "source": SOURCE, "release": code}
        for r in prow:
            for f, unit in (("index", "index, 2023 = 100"), ("qoq", "% q/q"), ("yoy", "% y/y")):
                yield {"country": "ID", "indicator": "trade_prices", "series": r["series"], "label": r["label"],
                       "measure": f, "area": "national", "freq": "Q", "date": r["date"], "value": r[f], "unit": unit,
                       "source": SOURCE, "release": code}
    nlong = write_long(long_rows(), OUT / "long.csv")
    fp = hashlib.sha256(json.dumps(rows + prow, sort_keys=True).encode()).hexdigest()[:16]
    x = m[("exports_total", latest)][2]
    im = m[("imports_total", latest)][2]
    write_release(OUT, {"code": code, "label": label, "latest_month": latest, "latest_quarter_prices": platest,
                        "last_update": (meta or {}).get("last_update"),
                        "release_date": rel.get(latest, ""),
                        "table": "BPS WebAPI: exports and imports (196, 497, 498, 1753, 1754, 2172, 2173, 2309, 2359, "
                                 "2356); export and import price indices (2487-2492)"},
                  warnings, len(rows), {"fingerprint": fp, "long_rows": nlong})
    return {"updated": True, "code": code, "summary": f"{label}: exports US$ {x:,.1f} mn, imports US$ {im:,.1f} mn; "
            f"prices to {platest}; annual volumes: exports {min(ex_a)}-{max(ex_a)}, imports {min(im_a)}-{max(im_a)}; "
            f"{hand} volume months from the hand file; {use_note}", "warnings": warnings}
