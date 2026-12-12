"""South Korea GDP: Bank of Korea national accounts via ECOS (public sample key, 10 rows a call), chained 2020 won.

Asked for 12 Dec 2026 (GDP tab, mirroring Indonesia's). KOSIS republishes the same BoK tables but its API needs a key
that requires a Korean mobile number (probe: pipeline/tools/kosis_gdp_probe.py, discovery/kr_gdp), so ECOS is used.

ECOS tables (quarterly 1960Q1-, annual 1953-; KRW bn):
  200Y106 / 200Y105  GDP by economic activity, original series, real / nominal, Q and A
  200Y110 / 200Y109  expenditure on GDP, original series, real / nominal, Q and A
  200Y104            GDP by activity, seasonally adjusted, real, Q (GDP level only)
  200Y102            main quarterly indicators (published %): SA q/q and original y/y for GDP and main parts,
                     nominal GDP SA q/q and y/y (2010-), GNI, GDP deflator y/y
  200Y101            main annual indicators: GDP and GNI in won and US$, per capita in won and US$, real and
                     nominal growth, GDP deflator and its change
  200Y111            GDP deflator (2020=100), Q and A
  200Y124 / 200Y126  contributions to real growth by activity / expenditure, original series (y/y), Q and A
  200Y123 / 200Y125  contributions to real SA q/q growth by activity / expenditure, Q
ECOS holds only the latest vintage (advance estimate ~4 weeks after the quarter, preliminary ~2 months after).

y/y: BoK's published rate where 200Y102 has it (yoy_published = 1); otherwise from the original-series levels
(the way BoK derives its rates; checked against every published rate). q/q (SA) is published only (200Y102).

Store raw/kr/ecos/gdp.json.gz: {"table:cycle": {item: {"name", "unit", "values": {period: float}}}}. A run makes two
calls to see whether the headline rates changed; if so it re-fetches the latest 12 quarters and 5 years of every
series, and the full history of any series whose revision reaches the start of that window.

Output data/kr/gdp/: kr_gdp.csv (quarterly by component), kr_gdp_annual.csv, kr_gdp_main.csv (quarterly headline
rates), kr_gdp_main_annual.csv (annual totals, US$, per capita, deflator), long.csv, release.json, release_row.json.
"""
import csv
import gzip
import hashlib
import json
import time
from concurrent.futures import ThreadPoolExecutor

from core import ecos
from core.common import DATA, RAW, CheckFailed, read_json, write_long, write_release

NAME = "kr_gdp_ecos"
DESCRIPTION = "South Korea GDP by activity and expenditure, quarterly and annual, real and nominal (Bank of Korea via ECOS)"
OUT = DATA / "kr" / "gdp"
STORE = RAW / "kr" / "ecos" / "gdp.json.gz"
SOURCE = "Bank of Korea"
Q0, A0 = "1960Q1", "1953"
# Bank of Korea release checks (press releases): quarter -> {key: published %}
PUBLISHED = {"2026Q3": {"gdp_qoq": 1.1, "gdp_yoy": 3.5, "nominal_qoq": 3.9, "nominal_yoy": 29.7, "deflator_yoy": 25.3,
                        "mfg_qoq": 2.6, "construction_qoq": 3.3, "services_qoq": 0.0, "private_qoq": -0.2,
                        "government_qoq": 1.8, "cons_inv_qoq": 1.2, "equip_qoq": 4.6, "gni_real_qoq": 3.8}}
# (the release's exports +2.9% and imports +3.2% are goods and services; ECOS 200Y102 publishes goods only: 3.1, 3.1)

# (code, ecos item, label, level, parent)
PROD = [
    ("p1101", "1101", "Agriculture, forestry and fishing", 1, None),
    ("p1102", "1102", "Mining and quarrying", 1, None),
    ("p1103", "1103", "Manufacturing", 1, None),
    ("p1104", "1104", "Electricity, gas and water supply", 1, None),
    ("p1105", "1105", "Construction", 1, None),
    ("p1117", "1117", "Services", 1, None),
    ("p1106", "1106", "Wholesale and retail trade, accommodation and food", 2, "p1117"),
    ("p1107", "1107", "Transportation and storage", 2, "p1117"),
    ("p1108", "1108", "Finance and insurance", 2, "p1117"),
    ("p1109", "1109", "Real estate", 2, "p1117"),
    ("p1114", "1114", "Information and communication", 2, "p1117"),
    ("p1115", "1115", "Business services", 2, "p1117"),
    ("p1110", "1110", "Public administration and defence", 2, "p1117"),
    ("p1111", "1111", "Education", 2, "p1117"),
    ("p1112", "1112", "Health and social work", 2, "p1117"),
    ("p1113", "1113", "Culture and other services", 2, "p1117"),
    ("p1200", "1200", "Gross value added", 1, None),
    ("p1300", "1300", "Net taxes on products", 1, None),
]
EXP = [
    ("e1010110", "1010110", "Private consumption", 1, None),
    ("e1010111", "1010111", "Households", 2, "e1010110"),
    ("e1010112", "1010112", "Non-profit institutions serving households", 2, "e1010110"),
    ("e1010120", "1010120", "Government consumption", 1, None),
    ("e1020110", "1020110", "Gross fixed capital formation", 1, None),
    ("e1020111", "1020111", "Construction investment", 2, "e1020110"),
    ("e1020112", "1020112", "Equipment investment", 2, "e1020110"),
    ("e1020113", "1020113", "Intellectual property products", 2, "e1020110"),
    ("e1020114", "1020114", "Private GFCF", 2, "e1020110"),
    ("e1020115", "1020115", "Public GFCF", 2, "e1020110"),
    ("e1020120", "1020120", "Changes in inventories and valuables", 1, None),
    ("e10301", "10301", "Exports of goods and services", 1, None),
    ("e1030110", "1030110", "Goods", 2, "e10301"),
    ("e1030120", "1030120", "Services", 2, "e10301"),
    ("e10401", "10401", "Imports of goods and services", 1, None),
    ("e1040110", "1040110", "Goods", 2, "e10401"),
    ("e1040120", "1040120", "Services", 2, "e10401"),
    ("e10501", "10501", "Statistical discrepancy", 1, None),
]
# contribution-only rows (200Y126 / 200Y125)
EXP_SUM = [("x1060140", "1060140", "Domestic demand", 1, None), ("x1060150", "1060150", "Net exports", 1, None)]
GDP_P, GDP_E = "1400", "10601"
EXTRA_P = [("1600", "GDI"), ("1800", "GNI")]          # levels only
# 200Y102 published rates: our code -> (SA q/q item, original y/y item)
PUB102 = {"gdp": ("10111", "10211"), "p1101": ("10113", "10212"), "p1103": ("10114", "10213"),
          "p1104": (None, "10214"), "p1105": ("10115", "10215"), "p1117": ("10116", "10216"),
          "e1010110": ("10122", "10222"), "e1010120": ("10128", "10228"), "e1020112": ("10123", "10223"),
          "e1020111": ("10124", "10224"), "e1030110": ("10125", "10225"), "e1040110": ("10126", "10226")}
MAIN102 = {"ict_qoq": "10117", "non_ict_qoq": "10118", "non_agri_qoq": "10112", "domestic_ex_inv_qoq": "10127",
           "domestic_ex_inv_yoy": "10227", "nominal_qoq": "60111", "nominal_yoy_pub": "60211",
           "gni_nominal_qoq": "20111", "gni_real_qoq": "20112", "gni_nominal_yoy": "20121", "gni_real_yoy": "20122",
           "deflator_yoy": "301"}
MAIN101 = {"gdp_nominal": "10101", "gdp_usd_100m": "1010101", "gni_nominal": "10102", "gni_usd_100m": "1010201",
           "gdp_pc_10k": "10107", "gdp_pc_usd": "1010701", "gni_pc_10k": "10106", "gni_pc_usd": "1010601",
           "real_growth": "20101", "nominal_growth": "50101", "deflator": "90103", "deflator_change": "9010301"}


def specs():
    """[(table, cycle, item)] to keep in the store."""
    out = []
    pi = [c[1] for c in PROD] + [GDP_P] + [i for i, _ in EXTRA_P]
    ei = [c[1] for c in EXP] + [GDP_E]
    for t in ("200Y106", "200Y105"):
        out += [(t, cy, i) for cy in ("Q", "A") for i in pi]
    for t in ("200Y110", "200Y109"):
        out += [(t, cy, i) for cy in ("Q", "A") for i in ei]
    out += [("200Y104", "Q", GDP_P)]
    out += [("200Y111", cy, GDP_P) for cy in ("Q", "A")]
    items102 = sorted({i for pair in PUB102.values() for i in pair if i} | set(MAIN102.values()))
    out += [("200Y102", "Q", i) for i in items102]
    out += [("200Y101", "A", i) for i in MAIN101.values()]
    contrib_p = [c[1] for c in PROD if c[1] not in ("1200",)] + [GDP_P]
    contrib_e = [c[1] for c in EXP] + [c[1] for c in EXP_SUM] + [GDP_E]
    out += [("200Y124", cy, i) for cy in ("Q", "A") for i in contrib_p]
    out += [("200Y126", cy, i) for cy in ("Q", "A") for i in contrib_e]
    out += [("200Y123", "Q", i) for i in contrib_p]
    out += [("200Y125", "Q", i) for i in contrib_e]
    return out


def qshift(p, n):
    t = int(p[:4]) * 4 + int(p[5]) - 1 + n
    return f"{t // 4}Q{t % 4 + 1}"


def qdate(p):
    return f"{p[:4]}-{(int(p[5]) - 1) * 3 + 1:02d}-01"


def load():
    if STORE.exists():
        with gzip.open(STORE, "rt") as f:
            return json.load(f)
    return {}


def save(store):
    STORE.parent.mkdir(parents=True, exist_ok=True)
    with gzip.open(STORE, "wt", compresslevel=9) as f:
        json.dump(store, f, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def fetch(table, cycle, item, start, end):
    rows = ecos._paged("StatisticSearch", [table, cycle, start, end, item])
    vals, name, unit = {}, None, None
    for r in rows:
        v = r.get("DATA_VALUE")
        if v in (None, "", "-"):
            continue
        vals[r["TIME"]] = float(v)
        name, unit = r.get("ITEM_NAME1") or name, r.get("UNIT_NAME") or unit
    return vals, name, unit


def refresh(store, latest_q, latest_a, force_full=False):
    """Bring every spec up to date. Returns (n changed values, n full re-fetches)."""
    jobs = []
    for t, cy, i in specs():
        s = store.get(f"{t}:{cy}", {}).get(i)
        if s is None or force_full or not s.get("values"):
            jobs.append((t, cy, i, Q0 if cy == "Q" else A0, True))
        else:
            jobs.append((t, cy, i, qshift(latest_q, -11) if cy == "Q" else str(int(latest_a) - 4), False))
    changed, full = 0, 0

    def run(j):
        t, cy, i, start, is_full = j
        end = latest_q if cy == "Q" else latest_a
        vals, name, unit = fetch(t, cy, i, start, end)
        s = store.get(f"{t}:{cy}", {}).get(i) or {}
        old = s.get("values", {})
        if not is_full and vals and start in vals and start in old and abs(old[start] - vals[start]) > 1e-9:
            vals, name, unit = fetch(t, cy, i, Q0 if cy == "Q" else A0, end)   # revision reaches back further
            is_full = True
        return j, vals, name, unit, is_full

    with ThreadPoolExecutor(5) as ex:
        for (t, cy, i, start, _), vals, name, unit, is_full in ex.map(run, jobs):
            tab = store.setdefault(f"{t}:{cy}", {})
            s = tab.setdefault(i, {"name": name, "unit": unit, "values": {}})
            s["name"], s["unit"] = name or s.get("name"), unit or s.get("unit")
            if is_full:
                full += 1
                changed += sum(1 for k, v in vals.items() if s["values"].get(k) != v) + sum(1 for k in s["values"] if k not in vals)
                s["values"] = vals
            else:
                for k, v in vals.items():
                    if s["values"].get(k) != v:
                        changed += 1
                        s["values"][k] = v
    return changed, full


def update(force=False, full=False, **_):
    OUT.mkdir(parents=True, exist_ok=True)
    state = read_json(OUT / "release.json", {}) or {}
    store = load()
    # headline probe: SA q/q and y/y of real GDP, last 8 quarters (2 calls)
    now_q = time.strftime("%Y") + "Q4"
    probe = {}
    for item in PUB102["gdp"]:
        probe[item], _, _ = fetch("200Y102", "Q", item, qshift(now_q, -7), now_q)
    latest_q = max(probe["10111"])
    sig = hashlib.sha256(json.dumps(probe, sort_keys=True).encode()).hexdigest()[:16]
    if sig == state.get("probe") and not force and not full and store:
        return {"updated": False, "code": state.get("code"), "summary": f"no change ({state.get('label')})"}
    latest_a = str(int(latest_q[:4]) - 1) if latest_q[5] != "4" else latest_q[:4]
    changed, nfull = refresh(store, latest_q, latest_a, force_full=full)

    def v(t, cy, i, p):
        return store.get(f"{t}:{cy}", {}).get(i, {}).get("values", {}).get(p)

    errors, warnings = [], []
    # ---- quarterly / annual component tables ----
    comps = [("total", "gdp", "GDP", 0, None, GDP_P, GDP_E)] + \
            [("production", c, lab, lv, par, it, None) for c, it, lab, lv, par in PROD] + \
            [("expenditure", c, lab, lv, par, None, it) for c, it, lab, lv, par in EXP] + \
            [("expenditure_summary", c, lab, lv, par, None, it) for c, it, lab, lv, par in EXP_SUM]

    def periods(cy):
        return sorted(store.get(f"200Y106:{cy}", {}).get(GDP_P, {}).get("values", {}))

    def build(cy):
        ps = periods(cy)
        rows = []
        for order, (side, code, lab, lvl, par, pit, eit) in enumerate(comps):
            rt, nt, it = ("200Y106", "200Y105", pit) if pit else ("200Y110", "200Y109", eit)
            ct = "200Y124" if pit else "200Y126"
            st = "200Y123" if pit else "200Y125"
            for p in ps:
                prev = qshift(p, -4) if cy == "Q" else str(int(p) - 1)
                rl, nl = v(rt, cy, it, p), v(nt, cy, it, p)
                rp, np_ = v(rt, cy, it, prev), v(nt, cy, it, prev)
                ry = round((rl / rp - 1) * 100, 1) if rl is not None and rp and side != "expenditure_summary" and code not in ("e1020120", "e10501") else None
                ny = round((nl / np_ - 1) * 100, 1) if nl is not None and np_ and code not in ("e1020120", "e10501") else None
                pub = PUB102.get(code) if cy == "Q" else None
                qoq, ypub = None, 0
                if pub:
                    if pub[0]:
                        qoq = v("200Y102", "Q", pub[0], p)
                    py = v("200Y102", "Q", pub[1], p)
                    if py is not None:
                        if ry is not None and abs(py - ry) > 0.15:
                            warnings.append(f"{p} {code}: published y/y {py} vs levels {ry}")
                        ry, ypub = py, 1
                if code == "gdp" and cy == "A" and v("200Y101", "A", MAIN101["real_growth"], p) is not None:
                    py = v("200Y101", "A", MAIN101["real_growth"], p)
                    if ry is not None and abs(py - ry) > 0.15:
                        warnings.append(f"{p} GDP: published annual growth {py} vs levels {ry}")
                    ry, ypub = py, 1
                row = {"date": qdate(p) if cy == "Q" else f"{p}-01-01", "side": side, "code": code, "component": lab,
                       "level": lvl, "parent": par or "", "order": order, "real_level": rl, "nominal_level": nl,
                       "real_yoy": ry, "nominal_yoy": ny, "yoy_published": ypub,
                       "contrib_yoy": v(ct, cy, eit or pit, p) if code != "gdp" else None}
                if cy == "Q":
                    row["real_qoq_sa"] = qoq
                    row["contrib_qoq_sa"] = v(st, "Q", eit or pit, p) if code != "gdp" else None
                if all(row.get(k) is None for k in ("real_level", "nominal_level", "contrib_yoy", "contrib_qoq_sa")):
                    continue
                rows.append(row)
        rows.sort(key=lambda r: (r["date"], r["order"]))
        return rows, ps

    qrows, qps = build("Q")
    arows, aps = build("A")
    QCOLS = ["date", "side", "code", "component", "level", "parent", "order", "real_level", "nominal_level", "real_yoy",
             "yoy_published", "real_qoq_sa", "nominal_yoy", "contrib_yoy", "contrib_qoq_sa"]
    ACOLS = ["date", "side", "code", "component", "level", "parent", "order", "real_level", "nominal_level", "real_yoy",
             "yoy_published", "nominal_yoy", "contrib_yoy"]

    # ---- headline tables ----
    main_q = []
    for p in qps:
        r = {"date": qdate(p), "gdp_real": v("200Y106", "Q", GDP_P, p), "gdp_nominal": v("200Y105", "Q", GDP_P, p),
             "gdp_sa_real": v("200Y104", "Q", GDP_P, p), "gdp_real_qoq_sa": v("200Y102", "Q", "10111", p),
             "gdp_real_yoy": v("200Y102", "Q", "10211", p), "deflator": v("200Y111", "Q", GDP_P, p),
             "gdi_real": v("200Y106", "Q", "1600", p), "gni_real": v("200Y106", "Q", "1800", p),
             "gni_nominal": v("200Y105", "Q", "1800", p), "gva_real": v("200Y106", "Q", "1200", p)}
        for k, it in MAIN102.items():
            r[k] = v("200Y102", "Q", it, p)
        prev = qshift(p, -4)
        n0, n1 = v("200Y105", "Q", GDP_P, prev), r["gdp_nominal"]
        r["nominal_yoy"] = r["nominal_yoy_pub"] if r["nominal_yoy_pub"] is not None else (round((n1 / n0 - 1) * 100, 1) if n0 and n1 else None)
        r["nominal_yoy_published"] = 1 if r["nominal_yoy_pub"] is not None else 0
        g0, g1 = v("200Y106", "Q", "1200", prev), r["gva_real"]
        r["gva_real_yoy"] = round((g1 / g0 - 1) * 100, 1) if g0 and g1 else None
        for k in ("gdi_real", "gni_real"):
            a0 = v("200Y106", "Q", "1600" if k == "gdi_real" else "1800", prev)
            r[f"{k}_yoy"] = round((r[k] / a0 - 1) * 100, 1) if a0 and r[k] else None
        main_q.append(r)
    MQCOLS = ["date", "gdp_real", "gdp_nominal", "gdp_sa_real", "gdp_real_qoq_sa", "gdp_real_yoy", "nominal_qoq",
              "nominal_yoy", "nominal_yoy_published", "deflator", "deflator_yoy", "gva_real", "gva_real_yoy",
              "gdi_real", "gdi_real_yoy", "gni_real", "gni_real_yoy", "gni_nominal", "gni_real_qoq", "gni_nominal_qoq",
              "gni_nominal_yoy", "non_agri_qoq", "ict_qoq", "non_ict_qoq", "domestic_ex_inv_qoq", "domestic_ex_inv_yoy"]
    main_a = []
    for p in aps:
        r = {"year": p}
        for k, it in MAIN101.items():
            r[k] = v("200Y101", "A", it, p)
        r["gdp_usd_bn"] = r.pop("gdp_usd_100m") / 10 if r.get("gdp_usd_100m") is not None else None
        r["gni_usd_bn"] = r.pop("gni_usd_100m") / 10 if r.get("gni_usd_100m") is not None else None
        r["gdp_pc_krw"] = r.pop("gdp_pc_10k") * 10000 if r.get("gdp_pc_10k") is not None else None
        r["gni_pc_krw"] = r.pop("gni_pc_10k") * 10000 if r.get("gni_pc_10k") is not None else None
        r["gdp_real"] = v("200Y106", "A", GDP_P, p)
        r["gva_real"] = v("200Y106", "A", "1200", p)
        r["gdi_real"] = v("200Y106", "A", "1600", p)
        r["gni_real"] = v("200Y106", "A", "1800", p)
        r["deflator_q"] = v("200Y111", "A", GDP_P, p)
        main_a.append(r)
    MACOLS = ["year", "gdp_nominal", "gdp_real", "real_growth", "nominal_growth", "deflator", "deflator_change",
              "gdp_usd_bn", "gdp_pc_krw", "gdp_pc_usd", "gni_nominal", "gni_usd_bn", "gni_pc_krw", "gni_pc_usd",
              "gva_real", "gdi_real", "gni_real"]

    # ---- checks ----
    if not qps or qps[0] != Q0:
        errors.append(f"quarters start {qps[:1]}")
    if qps and qps != [qshift(qps[0], n) for n in range(len(qps))]:
        errors.append("gap in the quarterly GDP level")
    if qps and qps[-1] != latest_q:
        errors.append(f"latest quarter {qps[-1]} in 200Y106 vs {latest_q} in 200Y102")
    for t in ("200Y105", "200Y110", "200Y109", "200Y104"):
        it = GDP_E if t in ("200Y110", "200Y109") else GDP_P
        if v(t, "Q", it, latest_q) is None:
            errors.append(f"{t} has no {latest_q}")
    if state.get("latest") and qps and qps[-1] < state["latest"]:
        errors.append(f"latest quarter {qps[-1]} before the stored {state['latest']}")
    for p in qps[-12:]:
        g, ge = v("200Y105", "Q", GDP_P, p), v("200Y109", "Q", GDP_E, p)
        if g is None or ge is None or abs(g - ge) > 1:
            errors.append(f"{p}: nominal GDP by activity {g} vs by expenditure {ge}")
            continue
        parts = sum(v("200Y105", "Q", it, p) or 0 for it in ("1101", "1102", "1103", "1104", "1105", "1117", "1300"))
        if abs(parts - g) > 5:
            errors.append(f"{p}: nominal industries add to {parts:,.1f}, GDP {g:,.1f}")
        e = [v("200Y109", "Q", it, p) or 0 for it in ("1010110", "1010120", "1020110", "1020120", "10301", "10401", "10501")]
        if abs(sum(e[:5]) - e[5] + e[6] - g) > 5:
            errors.append(f"{p}: nominal expenditure parts do not add to GDP")
        sq = v("200Y102", "Q", "10111", p)
        s0, s1 = v("200Y104", "Q", GDP_P, qshift(p, -1)), v("200Y104", "Q", GDP_P, p)
        if sq is not None and s0 and s1 and abs((s1 / s0 - 1) * 100 - sq) > 0.15:
            errors.append(f"{p}: published SA q/q {sq} vs SA level {(s1 / s0 - 1) * 100:.2f}")
    for p in aps[-10:]:
        a1, a2 = v("200Y101", "A", MAIN101["gdp_nominal"], p), v("200Y105", "A", GDP_P, p)
        if a1 is not None and a2 is not None and abs(a1 - a2) > 1:
            errors.append(f"{p}: annual nominal GDP 200Y101 {a1} vs 200Y105 {a2}")
    # BoK's published rates for early years were computed on older bases, so only the last ten years are held to them
    recent = [w for w in warnings if "published" in w and w[:4] >= str(int(latest_q[:4]) - 10)]
    if len(recent) > 5:
        errors.append(f"{len(recent)} published y/y in the last ten years differ from the levels, e.g. {recent[:3]}")
    old = sum(1 for w in warnings if "published" in w) - len(recent)
    if old:
        warnings = [w for w in warnings if not ("published" in w and w[:4] < str(int(latest_q[:4]) - 10))]
        warnings.append(f"{old} published y/y before {int(latest_q[:4]) - 10} differ from the levels by more than 0.15pp (older bases)")
    check = {"gdp_qoq": ("200Y102", "10111"), "gdp_yoy": ("200Y102", "10211"), "nominal_qoq": ("200Y102", "60111"),
             "nominal_yoy": ("200Y102", "60211"), "deflator_yoy": ("200Y102", "301"), "mfg_qoq": ("200Y102", "10114"),
             "construction_qoq": ("200Y102", "10115"), "services_qoq": ("200Y102", "10116"),
             "private_qoq": ("200Y102", "10122"), "government_qoq": ("200Y102", "10128"),
             "cons_inv_qoq": ("200Y102", "10124"), "equip_qoq": ("200Y102", "10123"),
             "gni_real_qoq": ("200Y102", "20112")}
    for p, figs in PUBLISHED.items():
        for k, want in figs.items():
            got = v(*check[k][:1], "Q", check[k][1], p)
            if got is None or abs(got - want) > 0.05:
                (errors if p == latest_q else warnings).append(f"{p} {k}: ECOS {got} vs BoK release {want}")
    if errors:
        save(store)          # keep what was fetched so a re-run does not fetch it again
        raise CheckFailed(errors[:25])

    def write(path, cols, rows):
        with open(path, "w", newline="", encoding="utf-8") as fh:
            w = csv.writer(fh, lineterminator="\n")
            w.writerow(cols)
            for r in rows:
                w.writerow(["" if r.get(c) is None else (round(r[c], 4) if isinstance(r[c], float) else r[c]) for c in cols])
    write(OUT / "kr_gdp.csv", QCOLS, qrows)
    write(OUT / "kr_gdp_annual.csv", ACOLS, arows)
    write(OUT / "kr_gdp_main.csv", MQCOLS, main_q)
    write(OUT / "kr_gdp_main_annual.csv", MACOLS, main_a)
    save(store)

    fp = hashlib.sha256(json.dumps([qrows[-80:], main_q[-8:]], sort_keys=True, default=str).encode()).hexdigest()[:6]
    code = f"Q{latest_q}-{fp}"
    label = f"Q{latest_q[5]} {latest_q[:4]}"

    def long_rows():
        for rows, freq, cols in ((qrows, "Q", QCOLS), (arows, "A", ACOLS)):
            for r in rows:
                for m in cols[7:]:
                    if m == "yoy_published":
                        continue
                    unit = "KRW bn, chained 2020" if m == "real_level" else "KRW bn" if m == "nominal_level" else ("pp" if m.startswith("contrib") else "%")
                    yield {"country": "KR", "indicator": "gdp", "series": r["code"], "label": r["component"], "measure": m,
                           "area": r["side"], "freq": freq, "date": r["date"], "value": r.get(m), "unit": unit,
                           "source": SOURCE, "release": code}
        for r in main_q:
            for m in MQCOLS[1:]:
                yield {"country": "KR", "indicator": "gdp_main", "series": m, "label": m.replace("_", " "), "measure": m,
                       "area": "national", "freq": "Q", "date": r["date"], "value": r.get(m), "unit": "", "source": SOURCE, "release": code}
        for r in main_a:
            for m in MACOLS[1:]:
                yield {"country": "KR", "indicator": "gdp_main", "series": m, "label": m.replace("_", " "), "measure": m,
                       "area": "national", "freq": "A", "date": f"{r['year']}-01-01", "value": r.get(m), "unit": "",
                       "source": SOURCE, "release": code}
    nlong = write_long(long_rows(), OUT / "long.csv")
    write_release(OUT, {"code": code, "label": label, "latest": latest_q, "latest_year": aps[-1] if aps else None,
                        "table": "ECOS 200Y101, 102, 104, 105, 106, 109, 110, 111, 123-126"},
                  warnings[:40], len(qrows) + len(arows), {"probe": sig, "long_rows": nlong, "ecos_calls": ecos.CALLS["n"],
                                                           "values_changed": changed, "full_refetches": nfull})
    m = main_q[-1]
    return {"updated": True, "code": code, "warnings": warnings[:10],
            "summary": f"{label}: real GDP {m['gdp_real_qoq_sa']}% q/q SA, {m['gdp_real_yoy']}% y/y; nominal {m['nominal_yoy']}% y/y; "
                       f"{len(qrows)} quarterly, {len(arows)} annual rows; {ecos.CALLS['n']} ECOS calls, {nfull} full series fetches"}
