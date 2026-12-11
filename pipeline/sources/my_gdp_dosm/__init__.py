"""Malaysia GDP: DOSM national accounts from OpenDOSM's catalogue files (no key), 2015 prices, as published.

Asked for 11 Dec 2026 (GDP tab, mirroring Indonesia's). Discovery: pipeline/tools/dosm_gdp_probe.py, output on the
discovery branch under discovery/dosm_gdp (27 GDP datasets listed).

Quarterly (Q1 2015-; y/y from Q1 2016), RM million:
  gdp/gdp_qtr_real_demand_sub.csv, gdp_qtr_nominal_demand_sub.csv: GDP by expenditure (e0 GDP, e1 private
    consumption incl. NPISH, with 9 purposes; e2 government consumption; e3 GFCF by asset and by public/private;
    e4 changes in inventories and valuables; e5 exports, e6 imports, each goods and services). Level, y/y, q/q.
  gdp_qtr_real_supply_sub.csv, gdp_qtr_nominal_supply_sub.csv: GDP by kind of economic activity (p1 agriculture,
    p2 mining and quarrying, p3 manufacturing, p4 construction, p5 services, p6 import duties, with sub-sectors).
  gdp_qtr_real_sa_demand.csv, gdp_qtr_real_sa_supply.csv: seasonally adjusted real level and q/q (no SA inventories).
Annual (2015-2025), same breakdowns, real and nominal, level and y/y: gdp_annual_{real,nominal}_{demand,supply}_sub.csv.
Annual long history: gdp_gni_annual_nominal.csv (1947-) and gdp_gni_annual_real.csv (1970-): GDP, GNI and per capita
  (RM), level and y/y.
Labels from gdp_lookup.csv. Nothing calculated. DOSM publishes no shares, contributions, deflators, year-to-date
growth or US$ figures in the catalogue.

Output data/my/gdp/: my_gdp.csv (quarterly), my_gdp_annual.csv (annual 2015-), my_gdp_gni_annual.csv (long annual
GDP, GNI, per capita), long.csv, release.json, release_row.json.
my_gdp.csv / my_gdp_annual.csv columns: date, side (expenditure, production), code, component, level (0 GDP, 1, 2, 3
...), order, real_level, nominal_level, real_yoy, real_qoq, nominal_yoy, nominal_qoq, sa_level, sa_qoq (annual: no q/q,
no SA).
"""
import csv
import gzip
import hashlib
import json

from core import dosm
from core.common import DATA, RAW, CheckFailed, read_json, write_long, write_release

NAME = "my_gdp_dosm"
DESCRIPTION = "Malaysia GDP by expenditure and by activity, quarterly and annual, real and nominal (DOSM, 2015 prices)"
OUT = DATA / "my" / "gdp"
RAWDIR = RAW / "my" / "gdp_dosm"
SOURCE = "Department of Statistics Malaysia"
FILES = {
    "q_real_e": "gdp/gdp_qtr_real_demand_sub.csv", "q_nom_e": "gdp/gdp_qtr_nominal_demand_sub.csv",
    "q_real_p": "gdp/gdp_qtr_real_supply_sub.csv", "q_nom_p": "gdp/gdp_qtr_nominal_supply_sub.csv",
    "q_sa_e": "gdp/gdp_qtr_real_sa_demand.csv", "q_sa_p": "gdp/gdp_qtr_real_sa_supply.csv",
    "a_real_e": "gdp/gdp_annual_real_demand_sub.csv", "a_nom_e": "gdp/gdp_annual_nominal_demand_sub.csv",
    "a_real_p": "gdp/gdp_annual_real_supply_sub.csv", "a_nom_p": "gdp/gdp_annual_nominal_supply_sub.csv",
    "gni_nom": "gdp/gdp_gni_annual_nominal.csv", "gni_real": "gdp/gdp_gni_annual_real.csv",
    "lookup": "gdp/gdp_lookup.csv",
}
COLS = ["date", "side", "code", "component", "level", "order", "real_level", "nominal_level", "real_yoy", "real_qoq",
        "nominal_yoy", "nominal_qoq", "sa_level", "sa_qoq"]
QS = ["2015-01-01"]


def key(c):
    """Sort codes as DOSM orders them: e0, e1, e1.1.01, ... e10 after e9."""
    return [int(x) if x.isdigit() else x for x in c[1:].split(".")]


def side_of(c):
    return "expenditure" if c.startswith("e") else "production"


def collect(t, files, field_col, shape):
    """{(date, code): {field: value}} from DOSM long files; shape: [(file key, prefix 'real'|'nominal'|'sa')]."""
    out = {}
    for fk, pre in files:
        for r in t[fk]:
            code = (r.get("type") or r.get("sector") or "").strip()
            v = dosm.num(r["value"])
            if not code or v is None:
                continue
            f = {"abs": "level", "growth_yoy": "yoy", "growth_qoq": "qoq"}.get(r["series"])
            if f:
                out.setdefault((r["date"], code), {})[f"{pre}_{f}"] = v
    return out


def qprev(d, n):
    t = int(d[:4]) * 4 + (int(d[5:7]) - 1) // 3 - n
    return f"{t // 4}-{t % 4 * 3 + 1:02d}-01"


def update(force=False, **_):
    OUT.mkdir(parents=True, exist_ok=True)
    state = read_json(OUT / "release.json", {}) or {}
    raw = {k: dosm.raw_csv(p) for k, p in FILES.items()}
    fingerprint = hashlib.sha256(b"".join(raw[k] for k in sorted(raw))).hexdigest()[:16]
    if fingerprint == state.get("fingerprint") and not force:
        return {"updated": False, "code": state.get("code"), "summary": f"no change ({state.get('label')})"}
    t = {k: dosm.rows(v) for k, v in raw.items()}
    # a few lookup rows (manufacturing groups p3.1-p3.7) have the Malay and English names the wrong way round
    names = {}
    for r in t["lookup"]:
        en, bm = r["desc_en"].strip(), r["desc_bm"].strip()
        names[r["code"].strip()] = bm if (" dan " in f" {en} " and " dan " not in f" {bm} ") else en
    names["e1"] = "Private consumption"
    names["e2"] = "Government consumption"
    names["e3"] = "Gross fixed capital formation"
    names["e6"] = "Imports of goods and services"
    names["e6.1"] = "Imports of goods"
    names["e6.2"] = "Imports of services"
    names["e0"] = names["p0"] = "GDP"
    names["p6"] = "Import duties"

    q = collect(t, [("q_real_e", "real"), ("q_nom_e", "nominal"), ("q_real_p", "real"), ("q_nom_p", "nominal"),
                    ("q_sa_e", "sa"), ("q_sa_p", "sa")], None, None)
    a = collect(t, [("a_real_e", "real"), ("a_nom_e", "nominal"), ("a_real_p", "real"), ("a_nom_p", "nominal")], None, None)
    errors, warnings = [], []

    def table(rec, quarterly):
        codes = sorted({c for (_, c) in rec}, key=lambda c: (c[0], key(c)))
        order = {c: i for i, c in enumerate(codes)}
        depth = {}
        for c in codes:                          # depth below the nearest code present (e1.1.04 sits under e1: e1.1 is not published)
            par = c.rsplit(".", 1)[0] if "." in c else None
            while par and par not in depth:
                par = par.rsplit(".", 1)[0] if "." in par else None
            depth[c] = 0 if c in ("e0", "p0") else (depth[par] + 1 if par else 1)
        rows = []
        for (d, c), v in rec.items():
            if c == "p0":                       # the production file's GDP row duplicates e0
                continue
            rows.append({"date": d, "side": "total" if c == "e0" else side_of(c), "code": c, "component": names.get(c, c),
                         "level": depth[c], "order": order[c],
                         "real_level": v.get("real_level"), "nominal_level": v.get("nominal_level"),
                         "real_yoy": v.get("real_yoy"), "real_qoq": v.get("real_qoq") if quarterly else None,
                         "nominal_yoy": v.get("nominal_yoy"), "nominal_qoq": v.get("nominal_qoq") if quarterly else None,
                         "sa_level": v.get("sa_level") if quarterly else None, "sa_qoq": v.get("sa_qoq") if quarterly else None})
        rows.sort(key=lambda r: (r["date"], r["order"]))
        return rows

    qrows, arows = table(q, True), table(a, False)

    # checks: the production GDP row equals the expenditure GDP row; parts add to GDP; published y/y matches levels;
    # no gaps; the latest quarter present on both sides and in the SA files
    def lv(rec, d, c, f="real_level"):
        return rec.get((d, c), {}).get(f)
    qd = sorted({d for (d, c) in q if c == "e0" and lv(q, d, "e0") is not None})
    if not qd or qd[0] != QS[0]:
        errors.append(f"quarters start {qd[:1]}")
    want = [qprev(qd[-1], n) for n in range(len(qd) - 1, -1, -1)] if qd else []
    if qd != want:
        errors.append("gap in the quarterly GDP level")
    last = qd[-1] if qd else None
    for d in qd:
        for f in ("real_level", "nominal_level"):
            e, p = lv(q, d, "e0", f), lv(q, d, "p0", f)
            parts_e = [lv(q, d, c, f) for c in ("e1", "e2", "e3", "e4", "e5", "e6")]
            parts_p = [lv(q, d, f"p{i}", f) for i in range(1, 7)]
            if e is None or p is None or abs(e - p) > 1:
                errors.append(f"{d} {f}: expenditure GDP {e} vs production GDP {p}")
            if None in parts_e or abs(sum(parts_e[:5]) - parts_e[5] - e) > 5:
                errors.append(f"{d} {f}: expenditure parts do not add to GDP")
            if None in parts_p or abs(sum(parts_p) - e) > 5:
                errors.append(f"{d} {f}: sectors do not add to GDP")
    if last:
        for c in ("e0", "e1", "e2", "e3", "e5", "e6", "p1", "p2", "p3", "p4", "p5", "p6"):
            v = q.get((last, c), {})
            for f in ("real_level", "nominal_level", "real_yoy", "real_qoq", "nominal_yoy", "sa_level", "sa_qoq"):
                if v.get(f) is None:
                    errors.append(f"{last} {c}: {f} missing")
        if state.get("latest") and last < state["latest"]:
            errors.append(f"latest quarter {last} before the stored {state['latest']}")
    big = []
    for (d, c), v in q.items():
        b = q.get((qprev(d, 4), c), {})
        for f in ("real", "nominal"):
            y, x0, x1 = v.get(f"{f}_yoy"), b.get(f"{f}_level"), v.get(f"{f}_level")
            if y is None or not x0 or x1 is None or c.startswith("e4") or abs(x0) < 1000:
                continue
            gap = abs((x1 / x0 - 1) * 100 - y)
            if gap > 0.15:
                big.append(f"{d} {c} {f}: {y} vs {(x1 / x0 - 1) * 100:.2f}")
    if len(big) > 20:
        errors.append(f"{len(big)} published y/y differ from the levels by more than 0.15pp, e.g. {big[:3]}")
    elif big:
        warnings.append(f"{len(big)} published y/y differ from the levels by more than 0.15pp: {big[:5]}")
    ad = sorted({d for (d, c) in a if c == "e0"})
    if not ad or ad[0] != "2015-01-01":
        errors.append(f"annual years start {ad[:1]}")
    for d in ad:
        e, p = lv(a, d, "e0"), lv(a, d, "p0")
        if e is None or p is None or abs(e - p) > 5:
            errors.append(f"{d}: annual expenditure GDP {e} vs production GDP {p}")

    # long annual GDP, GNI, per capita
    gni = {}
    for fk, pre in (("gni_nom", "nominal"), ("gni_real", "real")):
        for r in t[fk]:
            m = "level" if r["series"] == "abs" else "yoy" if r["series"] == "growth_yoy" else None
            if not m:
                continue
            g = gni.setdefault(r["date"][:4], {"year": r["date"][:4]})
            for c in ("gdp", "gni", "gdp_capita", "gni_capita"):
                g[f"{c}_{pre}_{m}"] = dosm.num(r.get(c))
    gcols = ["year"] + [f"{c}_{pre}_{m}" for pre in ("nominal", "real") for c in ("gdp", "gni", "gdp_capita", "gni_capita") for m in ("level", "yoy")]
    grows = [gni[y] for y in sorted(gni)]
    # the long file is updated in February, the annual accounts in May: a revision can sit in one and not yet the other
    vint = []
    for d in ad:
        g, acc = gni.get(d[:4], {}).get("gdp_nominal_level"), lv(a, d, "e0", "nominal_level")
        if g is None or not acc:
            errors.append(f"{d[:4]}: nominal GDP missing in the long annual file or the annual accounts")
        elif abs(g / acc - 1) > 0.02:
            errors.append(f"{d[:4]}: long annual nominal GDP {g:,.0f} vs annual accounts {acc:,.0f} (over 2% apart)")
        elif abs(g - acc) > 50:
            vint.append(d[:4])
    if vint:
        warnings.append(f"long annual GDP file differs slightly from the annual accounts for {', '.join(vint)} (DOSM updates it in February, the accounts in May)")
    if "1970" not in gni or gni["1970"].get("gdp_real_level") is None:
        errors.append("long annual real GDP does not reach back to 1970")
    if errors:
        raise CheckFailed(errors[:25])

    def write(path, cols, rows):
        with open(path, "w", newline="", encoding="utf-8") as fh:
            w = csv.writer(fh, lineterminator="\n")
            w.writerow(cols)
            for r in rows:
                w.writerow(["" if r.get(c) is None else r[c] for c in cols])
    write(OUT / "my_gdp.csv", COLS, qrows)
    write(OUT / "my_gdp_annual.csv", COLS, arows)
    write(OUT / "my_gdp_gni_annual.csv", gcols, grows)

    qn = (int(last[5:7]) - 1) // 3 + 1
    code = f"Q{last[:4]}Q{qn}-{fingerprint[:6]}"
    label = f"Q{qn} {last[:4]}"

    def long_rows():
        for rows, freq in ((qrows, "Q"), (arows, "A")):
            for r in rows:
                for m, unit in (("real_level", "RM mn, 2015 prices"), ("nominal_level", "RM mn"), ("real_yoy", "%"), ("real_qoq", "%"),
                                ("nominal_yoy", "%"), ("sa_level", "RM mn, 2015 prices, SA"), ("sa_qoq", "%")):
                    yield {"country": "MY", "indicator": "gdp", "series": r["code"], "label": r["component"], "measure": m,
                           "area": r["side"], "freq": freq, "date": r["date"], "value": r.get(m), "unit": unit, "source": SOURCE, "release": code}
        for r in grows:
            for c in gcols[1:]:
                yield {"country": "MY", "indicator": "gdp_gni", "series": c, "label": c.replace("_", " "), "measure": c.rsplit("_", 1)[1],
                       "area": "national", "freq": "A", "date": f"{r['year']}-01-01", "value": r.get(c),
                       "unit": "%" if c.endswith("yoy") else ("RM" if "capita" in c else "RM mn"), "source": SOURCE, "release": code}
    nlong = write_long(long_rows(), OUT / "long.csv")
    RAWDIR.mkdir(parents=True, exist_ok=True)
    (RAWDIR / f"{code}.json.gz").write_bytes(gzip.compress(json.dumps({k: v.decode("utf-8-sig") for k, v in raw.items()}).encode()))
    m = dosm.meta("gdp_qtr_real")
    if state.get("latest") == last:
        warnings.append("revisions within the stored quarters")
    write_release(OUT, {"code": code, "label": label, "latest": last, "latest_year": ad[-1][:4],
                        "dosm_last_updated": m.get("last_updated"), "dosm_next_update": m.get("next_update"),
                        "table": "OpenDOSM gdp_qtr_* and gdp_annual_* (2015 prices), gdp_gni_annual_*"},
                  warnings, len(qrows) + len(arows) + len(grows), {"fingerprint": fingerprint, "long_rows": nlong})
    g = q[(last, "e0")]
    return {"updated": True, "code": code, "warnings": warnings,
            "summary": f"{label}: real GDP {g['real_yoy']}% y/y, SA {g['sa_qoq']}% q/q, nominal {g['nominal_yoy']}% y/y; "
                       f"{len(qrows)} quarterly, {len(arows)} annual, {len(grows)} long-annual rows"}
