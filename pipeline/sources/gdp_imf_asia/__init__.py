"""Long-run real GDP growth for the Asia dashboard's GDP tab (asked 3 Dec 2026): the world, an Asia-12 aggregate and the
12 economies, annual from 1980, IMF World Economic Outlook, as published.

Indicators: NGDP_RPCH (GDP, constant prices, % change) for the 12 economies and the world (G001); PPPGDP (GDP at
purchasing power parity, current international $) for the 12, used only as weights.
Asia-12 growth (calculated): weighted average of the 12 economies' growth rates, weights = each economy's PPP GDP in the
same year as a share of the 12's total, the IMF's own method for the world and its country-group composites. A year
gets an Asia-12 figure only if all 12 economies have both series.
Years from the WEO's current year onward are IMF projections (flag projection = y). India is on a fiscal-year basis
in the WEO (as published).

API: IMF SDMX 3.0 (api.imf.org, no key; the DataMapper API refuses GitHub's runners). Separate from the Asia energy
balance dashboard, which reads the same IMF series by hand.
"""
import csv
import datetime as dt
import hashlib
import json
import time
import urllib.request

from core.common import DATA, CheckFailed, read_json, write_long, write_release

NAME = "gdp_imf_asia"
DESCRIPTION = "Real GDP growth, world, Asia-12 and 12 economies, annual from 1980, IMF World Economic Outlook"
OUT = DATA / "asia" / "gdp_long"
SOURCE = "IMF, World Economic Outlook (NGDP_RPCH; PPPGDP for Asia-12 weights)"
ECON = {"JP": ("JPN", "Japan"), "KR": ("KOR", "South Korea"), "TW": ("TWN", "Taiwan"), "CN": ("CHN", "China"),
        "HK": ("HKG", "Hong Kong"), "SG": ("SGP", "Singapore"), "MY": ("MYS", "Malaysia"), "TH": ("THA", "Thailand"),
        "ID": ("IDN", "Indonesia"), "PH": ("PHL", "Philippines"), "VN": ("VNM", "Vietnam"), "IN": ("IND", "India")}
BASE = "https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.RES/WEO/+/"


def get(url, tries=4):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "asia-vitals", "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.loads(r.read())
        except Exception:  # noqa: BLE001
            if i == tries - 1:
                raise
            time.sleep(5 * (i + 1))


def parse(d):
    """{(country, indicator): {year: value}} and {country: series attributes} from an SDMX-JSON 2.0 response."""
    st = d["data"]["structures"][0]
    dims = st["dimensions"]["series"]
    times = [int(v["value"]) for v in st["dimensions"]["observation"][0]["values"]]
    sattr = st.get("attributes", {}).get("series", [])
    out, attrs = {}, {}
    for key, s in d["data"]["dataSets"][0]["series"].items():
        ids = {dims[j]["id"]: dims[j]["values"][int(i)]["id"] for j, i in enumerate(key.split(":"))}
        c = ids.get("COUNTRY") or next(iter(ids.values()))
        ind = ids.get("INDICATOR") or list(ids.values())[1]
        out[(c, ind)] = {times[int(i)]: float(o[0]) for i, o in s["observations"].items() if o and o[0] not in (None, "")}
        a = {}
        for k, v in zip(sattr, s.get("attributes", [])):
            if isinstance(v, str):
                a[k["id"]] = v
            elif v is not None and k.get("values"):
                x = k["values"][v]
                a[k["id"]] = x.get("value", x.get("id", x.get("name")))
        attrs[(c, ind)] = a
    return out, attrs


def update(force=False, **_):
    OUT.mkdir(parents=True, exist_ok=True)
    state = read_json(OUT / "release.json", {}) or {}
    iso = "+".join(v[0] for v in ECON.values())
    g, ga = parse(get(BASE + f"{iso}+G001.NGDP_RPCH.A"))
    p, _ = parse(get(BASE + f"{iso}.PPPGDP.A"))
    errors, warnings = [], []
    for e, (c, nm) in list(ECON.items()) + [("WLD", ("G001", "World"))]:
        s = g.get((c, "NGDP_RPCH"), {})
        if not s or min(s) > 1980 or max(s) < dt.date.today().year:
            errors.append(f"{nm}: NGDP_RPCH years {min(s) if s else '-'}-{max(s) if s else '-'} (need 1980 to this year)")
        if e != "WLD" and not p.get((c, "PPPGDP")):
            errors.append(f"{nm}: no PPPGDP")
    if errors:
        raise CheckFailed(errors)
    # WEO current year: projections start here (the October WEO estimates the previous year)
    cur = dt.date.today().year
    rows = []
    for e, (c, nm) in ECON.items():
        for y, v in sorted(g[(c, "NGDP_RPCH")].items()):
            if y >= 1980:
                rows.append({"economy": e, "name": nm, "year": y, "real_yoy": round(v, 3),
                             "ppp_gdp_bn": round(p[(c, "PPPGDP")].get(y, 0) / 1e9, 3) or "", "projection": "y" if y >= cur else "",
                             "basis": "IMF WEO" + (", fiscal years" if e == "IN" else "")})
    for y, v in sorted(g[("G001", "NGDP_RPCH")].items()):
        if y >= 1980:
            rows.append({"economy": "WLD", "name": "World", "year": y, "real_yoy": round(v, 3), "ppp_gdp_bn": "",
                         "projection": "y" if y >= cur else "", "basis": "IMF WEO"})
    years = sorted({r["year"] for r in rows if r["economy"] in ECON})
    for y in years:
        pts = [(g[(c, "NGDP_RPCH")].get(y), p[(c, "PPPGDP")].get(y)) for c, _ in ECON.values()]
        if any(a is None or b is None for a, b in pts):
            continue
        tot = sum(b for _, b in pts)
        rows.append({"economy": "A12", "name": "Asia-12", "year": y, "real_yoy": round(sum(a * b for a, b in pts) / tot, 3),
                     "ppp_gdp_bn": round(tot / 1e9, 3), "projection": "y" if y >= cur else "",
                     "basis": "calculated: PPP-GDP-weighted average of the 12 (IMF method)"})
    if sum(r["economy"] == "A12" for r in rows) < 40:
        raise CheckFailed(["Asia-12: fewer than 40 years with all 12 economies"])
    # sanity: world growth within the usual range outside 2009 and 2020
    for r in rows:
        if r["economy"] == "WLD" and r["year"] not in (2009, 2020) and not -3 < r["real_yoy"] < 8:
            warnings.append(f"World {r['year']}: {r['real_yoy']}% (outside -3..8)")
    upd = sorted({a.get("COUNTRY_UPDATE_DATE", "") for a in ga.values() if a.get("COUNTRY_UPDATE_DATE")})
    fp = hashlib.sha256(json.dumps(rows, sort_keys=True).encode()).hexdigest()
    if state.get("fingerprint") == fp and not force:
        return {"updated": False, "code": state.get("code"), "summary": f"no change ({state.get('label')})"}
    cols = ["economy", "name", "year", "real_yoy", "ppp_gdp_bn", "projection", "basis"]
    with open(OUT / "asia_gdp_long.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=cols, lineterminator="\n")
        w.writeheader()
        w.writerows(rows)
    code = "W" + fp[:10]
    last = max(r["year"] for r in rows)
    label = f"IMF WEO, 1980-{last}, projections from {cur}" + (f" (country updates to {upd[-1]})" if upd else "")
    nlong = write_long(({"country": r["economy"], "indicator": "gdp_long", "series": "NGDP_RPCH", "label": "Real GDP growth",
                         "measure": "projection" if r["projection"] else "yoy", "area": "", "freq": "A",
                         "date": f"{r['year']}-01-01", "value": r["real_yoy"], "unit": "%", "source": SOURCE,
                         "release": code} for r in rows), OUT / "long.csv")
    write_release(OUT, {"code": code, "label": label, "first_projection": cur, "source": NAME, "table": "IMF.RES/WEO"},
                  warnings, len(rows), {"fingerprint": fp, "long_rows": nlong})
    return {"updated": True, "code": code, "summary": label, "warnings": warnings}
