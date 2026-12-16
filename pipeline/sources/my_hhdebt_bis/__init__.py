"""Malaysia household debt, quarterly, as published by the BIS (total credit statistics, WS_TC): credit to households
and non-profit institutions serving households from all sectors, market value, adjusted for breaks, as % of GDP
(unit 770) and in ringgit billions (XDC). Asked for 16 Dec 2026 (Malaysia Labour and income tab, household debt chart).

API: BIS SDMX v2 (stats.bis.org), CSV; no key. Key Q.MY.H.A.M.{770,XDC}.A.
Output data/my/hhdebt/my_hhdebt.csv (date, debt_gdp, debt_rm_bn), long.csv, release.json, release_row.json.
Checks: both series present, quarterly with no gaps, latest quarter in both, % of GDP between 10 and 150.
"""
import csv
import hashlib
import io
import time
import urllib.request

from core.common import DATA, CheckFailed, read_json, write_long, write_release

NAME = "my_hhdebt_bis"
DESCRIPTION = "Malaysia household debt (credit to households and NPISHs), BIS total credit statistics, quarterly"
OUT = DATA / "my" / "hhdebt"
SOURCE = "BIS, total credit statistics (WS_TC)"
URL = "https://stats.bis.org/api/v2/data/dataflow/BIS/WS_TC/~/Q.MY.H.A.M.770+XDC.A?format=csv"


def get(tries=4):
    for i in range(tries):
        try:
            req = urllib.request.Request(URL, headers={"User-Agent": "asia-vitals", "Accept": "text/csv"})
            with urllib.request.urlopen(req, timeout=180) as r:
                return r.read()
        except Exception:  # noqa: BLE001
            if i == tries - 1:
                raise
            time.sleep(5 * (i + 1))


def qdate(p):
    # "2025-Q4" or "2025-10-01" -> first day of the quarter
    p = p.strip()
    if "Q" in p:
        y, q = p.split("-Q")
        return f"{y}-{(int(q) - 1) * 3 + 1:02d}-01"
    return p[:7] + "-01"


def qprev(d):
    t = int(d[:4]) * 4 + (int(d[5:7]) - 1) // 3 - 1
    return f"{t // 4}-{t % 4 * 3 + 1:02d}-01"


def update(force=False, **_):
    OUT.mkdir(parents=True, exist_ok=True)
    state = read_json(OUT / "release.json", {}) or {}
    raw = get()
    fingerprint = hashlib.sha256(raw).hexdigest()[:16]
    if fingerprint == state.get("fingerprint") and not force:
        return {"updated": False, "code": state.get("code"), "summary": f"no change ({state.get('label')})"}
    rows = list(csv.DictReader(io.StringIO(raw.decode("utf-8-sig"))))
    S = {"770": {}, "XDC": {}}
    for r in rows:
        u = r.get("UNIT_TYPE", "")
        v = r.get("OBS_VALUE", "")
        if u in S and v not in ("", "NaN"):
            S[u][qdate(r["TIME_PERIOD"])] = float(v)
    errors = []
    for u, s in S.items():
        if not s:
            errors.append(f"no observations for unit {u}")
    if errors:
        raise CheckFailed(errors)
    ds = sorted(S["770"])
    for a, b in zip(ds, ds[1:]):
        if qprev(b) != a:
            errors.append(f"gap in % of GDP between {a} and {b}")
            break
    if max(S["XDC"]) != ds[-1]:
        errors.append(f"latest quarter differs: % of GDP {ds[-1]}, RM {max(S['XDC'])}")
    bad = [d for d in ds if not 10 <= S["770"][d] <= 150]
    if bad:
        errors.append(f"% of GDP out of range in {bad[:3]}")
    if state.get("latest") and ds[-1] < state["latest"]:
        errors.append(f"latest quarter {ds[-1]} before the stored {state['latest']}")
    if errors:
        raise CheckFailed(errors)
    dates = sorted(set(S["770"]) | set(S["XDC"]))
    with open(OUT / "my_hhdebt.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(["date", "debt_gdp", "debt_rm_bn"])
        for d in dates:
            w.writerow([d, S["770"].get(d, ""), "" if d not in S["XDC"] else S["XDC"][d]])
    last = ds[-1]
    qn = (int(last[5:7]) - 1) // 3 + 1
    code = f"D{last[:4]}Q{qn}-{fingerprint[:6]}"
    label = f"Q{qn} {last[:4]}"

    def long_rows():
        for d in dates:
            for u, m, unit in (("770", "debt_gdp", "% of GDP"), ("XDC", "debt_rm_bn", "RM bn")):
                if d in S[u]:
                    yield {"country": "MY", "indicator": "household_debt", "series": m, "label": "Credit to households and NPISHs",
                           "measure": m, "area": "national", "freq": "Q", "date": d, "value": S[u][d], "unit": unit,
                           "source": SOURCE, "release": code}
    nlong = write_long(long_rows(), OUT / "long.csv")
    write_release(OUT, {"code": code, "label": label, "latest": last, "table": "BIS WS_TC Q.MY.H.A.M.770/XDC.A"},
                  [], len(dates), {"fingerprint": fingerprint, "long_rows": nlong})
    return {"updated": True, "code": code, "warnings": [],
            "summary": f"{label}: household debt {S['770'][last]}% of GDP, RM {S['XDC'].get(last)} bn; from {ds[0]}"}
