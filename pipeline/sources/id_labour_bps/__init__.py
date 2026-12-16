"""Indonesia labour market, BPS-Statistics Indonesia (labour force survey, Sakernas), for the Labour & Income tab.

As published (WebAPI variables; national rows):
  ur        open unemployment rate, %: var 543 (annual 1986-2004, dated August; Feb and Aug 2005-), 1953 (Feb, Aug
            2011-), 2560 (quarterly 2025-), read by id_cons_alt.unemployment()
  ur_area   by area (urban, rural, total), %, annual (August): var 1178, 2015-
  ur_age    by age group, %, annual (August): var 1180, 2015-
  lfpr      participation rate by age group and total, 2018- (the table lists years from 1986 but returns data from 2018), %, Feb and Aug: var 714, to 2025; total also var 2518, 2025-
  lfpr_sex  participation by sex, %, annual (August): var 2200 (row INDONESIA), 2018-
  emp       employed, thousand: var 1953 / 2560 (Jumlah, Penduduk Bekerja)
  emp_sec   employed by industry (17 sectors, KBLI), persons, Feb and Aug: var 1971 ("Total" column, 2018-2019) and
            var 2479 (2020-; wins); both must agree where they overlap
  formal    formal employment share, urban and rural (2015-) and total (2018-), %, annual (August): var 1169
  under     under-employment rate, urban and rural (2015-) and total (2018-), %, annual (August): var 1182
  hours     employed by hours worked in the past week, persons, Feb and Aug: var 1006 ("Total" age row, from 2008)
  prod      growth of real GDP per worker, %, annual: var 1161 (row INDONESIA), 2011-
Calculated (named so in the series' calc column):
  emp_grp_chg  change in employment over a year (same survey month a year earlier), thousand, by group: agriculture
               (A), industry (B-F: mining, manufacturing, electricity and gas, water, construction), services (G-U)
  hours_lt35 / hours_ge45  share of the employed working under 35 hours / 45 hours or more in the past week, %
  erate_age    employment rate by age (employed / population of the age), % = participation x (1 - unemployment / 100),
               August, from var 714 (August) and var 1180

Writes data/id/labour/id_labour.csv (series, label, date, freq, value, unit, calc, var), long.csv, release.json,
release_row.json (code L<latest survey month>-<hash>). Discovery: discovery/bps79 (16 Dec 2026).
"""
import csv
import hashlib
import json
import re

from core import bps
from core.common import DATA, CheckFailed, read_json, write_long, write_release

NAME = "id_labour_bps"
DESCRIPTION = "Indonesia labour market (BPS Sakernas): unemployment, participation, employment by sector, formality, under-employment, hours, productivity"
OUT = DATA / "id" / "labour"
CSV = OUT / "id_labour.csv"
SOURCE = "BPS-Statistics Indonesia (Sakernas; WebAPI variables 543, 1953, 2560, 1178, 1180, 714, 2518, 2200, 1971, 2479, 1169, 1182, 1006, 1161)"
MON = {"februari": 2, "mei": 5, "agustus": 8, "november": 11}
SEC = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "MN", "O", "P", "Q", "RSTU"]
GRP = {"A": "agri", "B": "ind", "C": "ind", "D": "ind", "E": "ind", "F": "ind"}
AGES = ["15-19", "20-24", "25-29", "30-34", "35-39", "40-44", "45-49", "50-54", "55-59", "60+"]


def clean(s):
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", str(s or ""))).strip()


def month(r):
    lab = clean(r.get("turtahun_label")).lower()
    if lab in ("tahun", "tahunan"):
        return 8
    return MON.get(lab)


def area_key(lab):
    l = clean(lab).lower().replace(" ", "")
    if l in ("perkotaan", "kota", "urban"):
        return "urban"
    if l in ("perdesaan", "pedesaan", "desa", "rural"):
        return "rural"
    if l in ("perkotaan+perdesaan", "kota+desa", "jumlah", "total", "indonesia", "perkotaandanperdesaan"):
        return "total"
    return None


def is_total(lab):
    return clean(lab).lower().replace(" ", "") in ("total", "jumlah", "indonesia", "jumlah/total")


def age_key(lab):
    lab = clean(lab).lower().replace("keatas", "+").replace("tahun", "").replace(" ", "").replace("–", "-")
    if is_total(lab):
        return "total"
    return "60+" if lab.startswith("60") else lab


def sector_of(lab):
    """KBLI letter group for a BPS 17-sector label, by its words."""
    l = clean(lab).lower()
    pats = [("A", r"pertanian"), ("B", r"pertambangan"), ("C", r"industri pengolahan"), ("D", r"listrik"), ("E", r"air"),
            ("F", r"konstruksi"), ("G", r"perdagangan"), ("H", r"transportasi"), ("I", r"akomodasi"), ("J", r"informasi"),
            ("K", r"keuangan"), ("L", r"real estat"), ("MN", r"jasa perusahaan"), ("O", r"administrasi pemerintahan"),
            ("P", r"pendidikan"), ("Q", r"kesehatan"), ("RSTU", r"jasa lainnya")]
    for k, p in pats:
        if re.search(p, l):
            return k
    return None


def update(force=False, **_):
    from sources.id_cons_alt import unemployment
    OUT.mkdir(parents=True, exist_ok=True)
    state = read_json(OUT / "release.json", {}) or {}
    errors, warnings, rows = [], [], []

    def add(series, label, date, freq, value, unit, calc="", var=""):
        if value is not None:
            rows.append({"series": series, "label": label, "date": date, "freq": freq, "value": round(float(value), 4),
                         "unit": unit, "calc": calc, "var": var})

    # unemployment rate, total
    ur = unemployment()
    for k, v in sorted(ur.items()):
        add("ur", "Unemployment rate", f"{k}-01", "S", v, "%", var="543/1953/2560")
    # by area and by age (annual, August)
    _, recs = bps.var_data(1178)
    for r in recs:
        s = {"urban": "ur_urban", "rural": "ur_rural", "total": "ur_total_a"}.get(area_key(r["vervar_label"]))
        if s:
            add(s, {"ur_urban": "Urban", "ur_rural": "Rural", "ur_total_a": "Total"}[s], f"{r['year']}-08-01", "A", r["value"], "%", var="1178")
    ur_age = {}
    _, recs = bps.var_data(1180)
    for r in recs:
        a = age_key(r["vervar_label"])
        if a in AGES:
            add(f"ur_{a}", f"Age {a.replace('-', '–')}", f"{r['year']}-08-01", "A", r["value"], "%", var="1180")
            ur_age[(r["year"], a)] = r["value"]
    # participation by age and total (Feb, Aug), and total from var 2518 from 2025
    lfpr_age = {}
    _, recs = bps.var_data(714)
    for r in recs:
        m = month(r) if clean(r["turtahun_label"]).lower() != "tahunan" else None
        a = age_key(r["vervar_label"])
        if not m:
            continue
        if a == "total":
            add("lfpr", "Participation rate", f"{r['year']}-{m:02d}-01", "S", r["value"], "%", var="714")
        elif a in AGES:
            add(f"lfpr_{a}", f"Age {a.replace('-', '–')}", f"{r['year']}-{m:02d}-01", "S", r["value"], "%", var="714")
            if m == 8:
                lfpr_age[(r["year"], a)] = r["value"]
    have = {r["date"] for r in rows if r["series"] == "lfpr"}
    _, recs = bps.var_data(2518)
    for r in recs:
        m = month(r)
        if m and clean(r["vervar_label"]).lower() == "total":
            d = f"{r['year']}-{m:02d}-01"
            old = next((x for x in rows if x["series"] == "lfpr" and x["date"] == d), None)
            if old and abs(old["value"] - r["value"]) > 0.015:
                errors.append(f"participation {d}: var 714 {old['value']} vs var 2518 {r['value']}")
            if d not in have:
                if 55 <= r["value"] <= 80:
                    add("lfpr", "Participation rate", d, "S", r["value"], "%", var="2518")
                else:      # Feb 2026: the table's Total row gives 95.32, the share of the labour force employed
                    warnings.append(f"participation {d}: var 2518 Total {r['value']} outside 55-80, left out")
    _, recs = bps.var_data(2200)
    for r in recs:
        if clean(r["vervar_label"]).upper() == "INDONESIA":
            s = "lfpr_men" if "laki" in r["turvar_label"].lower() else "lfpr_women"
            add(s, "Men" if s == "lfpr_men" else "Women", f"{r['year']}-08-01", "A", r["value"], "%", var="2200")
    # employment, total (thousand)
    for vid in (1953, 2560):
        _, recs = bps.var_data(vid)
        for r in recs:
            m = month(r)
            if m and clean(r["turtahun_label"]).lower() != "tahunan" and r["turvar_label"] == "Penduduk Bekerja" and clean(r["vervar_label"]).startswith("Jumlah"):
                d = f"{r['year']}-{m:02d}-01"
                rows[:] = [x for x in rows if not (x["series"] == "emp" and x["date"] == d)]
                add("emp", "Employed", d, "S", r["value"], "thousand", var=str(vid))
    # employment by sector: var 1971 (Total column), var 2479 wins; overlaps must agree
    sec = {}
    _, recs = bps.var_data(1971)
    for r in recs:
        m, k = month(r), sector_of(r["vervar_label"])
        if m and clean(r["turtahun_label"]).lower() != "tahunan" and k and is_total(r["turvar_label"]):
            sec[(f"{r['year']}-{m:02d}-01", k)] = (r["value"], "1971")
    _, recs = bps.var_data(2479)
    for r in recs:
        m, k = month(r), sector_of(r["vervar_label"])
        if m and k:
            key = (f"{r['year']}-{m:02d}-01", k)
            if key in sec and abs(sec[key][0] - r["value"]) > 2:
                # Feb 2023: var 2479 drops a digit for trade (G) and education (P); var 1971 sums to the total
                warnings.append(f"employment {key}: var 1971 {sec[key][0]:.0f} vs var 2479 {r['value']:.0f}; var 1971 kept")
                continue
            sec[key] = (r["value"], "2479")
    dates = sorted({d for d, _ in sec})
    bad_dates = set()
    emp_tot = {r["date"]: r["value"] for r in rows if r["series"] == "emp"}
    for d in dates:
        got = [k for k in SEC if (d, k) in sec]
        if len(got) != 17:
            errors.append(f"employment by sector {d}: {len(got)} sectors")
            continue
        tot = sum(sec[(d, k)][0] for k in SEC) / 1000
        if d in emp_tot and abs(tot - emp_tot[d]) > 1:
            warnings.append(f"employment by sector {d}: sectors sum to {tot:.1f} thousand, var 1953 total {emp_tot[d]:.1f}; "
                            f"left out. Sectors: " + ", ".join(f"{k} {sec[(d, k)][0] / 1000:.0f} ({sec[(d, k)][1]})" for k in SEC))
            bad_dates.add(d)
            continue
        for k in SEC:
            add(f"emp_{k}", k, d, "S", sec[(d, k)][0] / 1000, "thousand", var=sec[(d, k)][1])
    # calculated: change over a year by group (same survey month a year earlier)
    for d in dates:
        p = f"{int(d[:4]) - 1}{d[4:]}"
        if p not in dates or d in bad_dates or p in bad_dates or any((x, k) not in sec for x in (d, p) for k in SEC):
            continue
        g = {"agri": 0.0, "ind": 0.0, "svc": 0.0}
        for k in SEC:
            g[GRP.get(k, "svc")] += (sec[(d, k)][0] - sec[(p, k)][0]) / 1000
        for s, lab in (("agri", "Agriculture"), ("ind", "Industry"), ("svc", "Services")):
            add(f"emp_chg_{s}", lab, d, "S", g[s], "thousand", "change over a year, summed sectors", "1971/2479")
        add("emp_chg", "Total", d, "S", sum(g.values()), "thousand", "change over a year, summed sectors", "1971/2479")
    # formal share, under-employment (annual, August)
    for vid, pre, unit in ((1169, "formal", "%"), (1182, "under", "%")):
        _, recs = bps.var_data(vid)
        for r in recs:
            s = area_key(r["vervar_label"])
            if s:
                add(f"{pre}_{s}", s.capitalize(), f"{r['year']}-08-01", "A", r["value"], unit, var=str(vid))
    # hours worked: shares of the employed (calculated from var 1006, "Total" age row)
    bands = {}
    _, recs = bps.var_data(1006)
    for r in recs:
        m = month(r)
        if m and clean(r["turtahun_label"]).lower() != "tahunan" and is_total(r["vervar_label"]):
            b = clean(r["turvar_label"])
            bands.setdefault(f"{r['year']}-{m:02d}-01", {})["Total" if is_total(b) else b] = r["value"]
    lo = lambda b: b.startswith("0") or re.fullmatch(r"(\d+)-(\d+)", b) and int(b.split("-")[1]) < 35
    hi = lambda b: (re.fullmatch(r"(\d+)-(\d+)", b) and int(b.split("-")[0]) >= 45) or b.endswith("+")
    for d, b in sorted(bands.items()):
        tot = b.get("Total")
        parts = {k: v for k, v in b.items() if k != "Total"}
        if not tot or not parts:
            continue
        if abs(sum(parts.values()) - tot) > max(5, tot * 1e-4):
            warnings.append(f"hours {d}: bands sum to {sum(parts.values()):.0f}, total {tot:.0f}")
            continue
        add("hours_lt35", "Under 35 hours", d, "S", 100 * sum(v for k, v in parts.items() if lo(k)) / tot, "%", "share of employed", "1006")
        add("hours_ge45", "45 hours or more", d, "S", 100 * sum(v for k, v in parts.items() if hi(k)) / tot, "%", "share of employed", "1006")
    # productivity: growth of real GDP per worker (annual)
    _, recs = bps.var_data(1161)
    for r in recs:
        if clean(r["vervar_label"]).upper() == "INDONESIA":
            add("prod", "Productivity", f"{r['year']}-01-01", "A", r["value"], "%", var="1161")
    # calculated: employment rate by age, August = participation x (1 - unemployment / 100)
    for (y, a), lf in sorted(lfpr_age.items()):
        u = ur_age.get((y, a))
        if u is not None:
            add(f"erate_{a}", f"Age {a.replace('-', '–')}", f"{y}-08-01", "A", lf * (1 - u / 100), "%", "participation x (1 - unemployment)", "714/1180")
    for y in sorted({y for y, _ in lfpr_age}):
        lf = next((r["value"] for r in rows if r["series"] == "lfpr" and r["date"] == f"{y}-08-01"), None)
        u = next((r["value"] for r in rows if r["series"] == "ur" and r["date"] == f"{y}-08-01"), None)
        if lf is not None and u is not None and y >= 2015:
            add("erate_total", "Total", f"{y}-08-01", "A", lf * (1 - u / 100), "%", "participation x (1 - unemployment)", "714/543")

    seen = {}
    for vid in (714, 1169, 1182, 1006):
        _, recs = bps.var_data(vid)
        for r in recs:
            seen.setdefault((vid, r["year"]), set()).add((clean(r["vervar_label"])[:24], clean(r["turvar_label"])[:14], clean(r["turtahun_label"])[:10]))
    # BPS publishes no national total in the older years of these tables: participation total from 2018 (age groups
    # from 1986), formal share and under-employment totals from 2018 (urban and rural from 2015), hours from 2008
    # var 714 lists years from 1986 but returns data only from 2018 (run of 16 Dec 2026)
    need = {"ur": 1990, "ur_urban": 2016, "lfpr": 2018, "lfpr_15-19": 2018, "emp_A": 2019, "formal_total": 2018,
            "formal_urban": 2016, "under_total": 2018, "under_urban": 2016, "hours_lt35": 2009, "prod": 2012}
    for s, y in need.items():
        ys = [r["date"] for r in rows if r["series"] == s]
        if not ys or ys[0][:4] > str(y):
            vid = {"lfpr": 714, "formal_total": 1169, "under_total": 1182, "hours_lt35": 1006}.get(s)
            yrs = sorted(k[1] for k in seen if k[0] == vid)[:2] if vid else []
            errors.append(f"{s}: starts {ys[:1]}, expected by {y}" + (f"; var {vid} labels {[sorted(seen[(vid, x)])[:6] for x in yrs]}" if yrs else ""))
    for r in rows:
        if r["unit"] == "%" and r["series"] not in ("prod",) and not r["series"].startswith("emp_chg") and not (0 <= r["value"] <= 100):
            errors.append(f"{r['series']} {r['date']}: {r['value']} outside 0-100")
    last = max(r["date"] for r in rows if r["series"] == "ur")
    if state.get("latest") and last < state["latest"]:
        errors.append(f"latest unemployment reading {last} before the stored {state['latest']}")
    if errors:
        raise CheckFailed(errors[:30])
    rows.sort(key=lambda r: (r["series"], r["date"]))
    fp = hashlib.sha256(json.dumps(rows, sort_keys=True).encode()).hexdigest()[:16]
    if state.get("fingerprint") == fp and not force:
        return {"updated": False, "code": state.get("code"), "summary": f"no change (latest {state.get('label')})"}
    cols = ["series", "label", "date", "freq", "value", "unit", "calc", "var"]
    with open(CSV, "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=cols, lineterminator="\n")
        w.writeheader()
        w.writerows(rows)
    code = f"L{last[:7]}-{fp[:6]}"
    mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][int(last[5:7]) - 1]
    nlong = write_long(({"country": "ID", "indicator": "labour", "series": r["series"], "label": r["label"], "measure": r["calc"] or "as published",
                         "area": "national", "freq": r["freq"], "date": r["date"], "value": r["value"], "unit": r["unit"],
                         "source": SOURCE, "release": code} for r in rows), OUT / "long.csv")
    write_release(OUT, {"code": code, "label": f"{mon} {last[:4]}", "latest": last}, warnings, len(rows), {"fingerprint": fp, "long_rows": nlong})
    g = lambda s, d=None: next((r["value"] for r in reversed(rows) if r["series"] == s and (d is None or r["date"] == d)), None)
    return {"updated": True, "code": code, "warnings": warnings,
            "summary": f"{len(rows)} values; unemployment {last[:7]} {g('ur')}%; participation {g('lfpr')}%; "
                       f"formal share {g('formal_total')}%; under-employment {g('under_total')}%; productivity {g('prod')}%; "
                       f"sectors {dates[0][:7]}..{dates[-1][:7]}"}
