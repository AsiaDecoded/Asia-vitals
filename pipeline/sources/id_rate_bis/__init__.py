"""Indonesia central bank policy rate, daily, as published by the BIS (central bank policy rates, WS_CBPOL, from
Bank Indonesia): the BI Rate from 5 Jul 2005 to 18 Aug 2016, then the BI 7-day (reverse) repo rate, renamed BI-Rate in
2024. Asked for 8 Dec 2026 (Inflation and monetary policy tab). Not in SEKI (chapters I and II have no policy-rate
table); Bank Indonesia's own BI-Rate page lists decisions but is not a series. Deposit and lending facility rates are not
in the BIS dataset and are not built.

API: BIS SDMX v2 (stats.bis.org), CSV; no key. Weekend and holiday rows are NaN and are dropped.

Also (asked for 10 Dec 2026, Fed rate against the BI rate): the federal funds target, daily, as published by the
Federal Reserve Bank of New York with its effective federal funds rate (markets.newyorkfed.org, no key; business days
from 3 Jul 2000) -> id_fed_rate.csv (date, rate, lower): rate is the upper bound of the target range ("Target Rate
To"), and the single target before the range began on 16 Dec 2008 ("Target Rate From"); lower is the lower bound
(empty before the range). The BIS series for the United States is the range's midpoint and FRED did not answer from
the runner, so neither is used. If the download or its checks fail, the stored file is kept and the run warns; the
Indonesia series does not depend on it. The differential (BI rate less Fed rate) is calculated on the dashboard page,
not here.

Hand file in the same folder, not read here: id_rrr_manual.csv (Bank Indonesia's rupiah reserve requirement for
conventional commercial banks, one row per effective date, from Bank Indonesia regulations and Board of Governors
decisions; add a row when the requirement changes).
"""
import csv
import datetime as dt
import hashlib
import io
import json
import time
import urllib.request

from core.common import DATA, CheckFailed, read_json, write_long, write_release

NAME = "id_rate_bis"
DESCRIPTION = "Indonesia policy rate (BI Rate / BI 7-day repo rate), BIS, daily from 2005"
OUT = DATA / "id" / "rate"
SOURCE = "BIS, central bank policy rates (WS_CBPOL), from Bank Indonesia"
URL = "https://stats.bis.org/api/v2/data/dataflow/BIS/WS_CBPOL/1.0/D.ID?format=csv"
URL_US = "https://markets.newyorkfed.org/api/rates/unsecured/effr/search.csv?startDate=2000-07-03&endDate={today}"
MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def get(tries=4, url=URL):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "asia-vitals", "Accept": "text/csv"})
            with urllib.request.urlopen(req, timeout=180) as r:
                return list(csv.DictReader(io.StringIO(r.read().decode("utf-8"))))
        except Exception:  # noqa: BLE001
            if i == tries - 1:
                raise
            time.sleep(5 * (i + 1))


def update(force=False, **_):
    OUT.mkdir(parents=True, exist_ok=True)
    state = read_json(OUT / "release.json", {}) or {}
    rows = get()
    s = {r["TIME_PERIOD"]: float(r["OBS_VALUE"]) for r in rows if r["OBS_VALUE"] not in ("", "NaN")}
    ds = sorted(s)
    errors, warnings = [], []
    if not ds or ds[0] > "2005-07-31":
        errors.append(f"series starts {ds[:1]}")
    if s.get("2008-12-31") is None or not 9 <= s["2008-12-31"] <= 10:
        errors.append(f"31 Dec 2008 rate {s.get('2008-12-31')} outside 9-10 (BI Rate 9.25)")
    if any(not 2 <= v <= 15 for v in s.values()):
        errors.append("rates outside 2-15%")
    if state.get("latest") and ds and ds[-1] < state["latest"]:
        errors.append(f"latest day {ds[-1]} before the stored {state['latest']}")
    if errors:
        raise CheckFailed(errors)
    # federal funds target (New York Fed); a failure here keeps the stored file and warns
    us = {}
    try:
        for r in get(url=URL_US.format(today=dt.date.today().isoformat())):
            mm, dd, yy = r["Effective Date"].split("/")
            lo, hi = r["Target Rate From (%)"].strip(), r["Target Rate To (%)"].strip()
            if lo or hi:
                us[f"{yy}-{mm}-{dd}"] = (float(hi or lo), float(lo) if hi else None)
        du = sorted(us)
        bad = []
        if not du or du[0] > "2000-07-31":
            bad.append(f"starts {du[:1]}")
        if any(not 0 <= v[0] <= 25 or (v[1] is not None and not 0 <= v[0] - v[1] <= 0.5) for v in us.values()):
            bad.append("targets outside 0 to 25%, or a range wider than 0.5 points")
        if us.get("2007-06-29", (None,))[0] != 5.25:
            bad.append(f"29 Jun 2007 target {us.get('2007-06-29')} is not 5.25")
        if us.get("2008-12-16") != (0.25, 0.0):
            bad.append(f"16 Dec 2008 target range {us.get('2008-12-16')} is not 0 to 0.25")
        if state.get("latest_us") and du and du[-1] < state["latest_us"]:
            bad.append(f"latest day {du[-1]} before the stored {state['latest_us']}")
        if bad:
            warnings.append("Fed target not updated: " + "; ".join(bad)); us = {}
    except Exception as e:  # noqa: BLE001
        warnings.append(f"Fed target not downloaded: {type(e).__name__}: {e}"[:200])
    fp = hashlib.sha256(json.dumps([s, us], sort_keys=True).encode()).hexdigest()[:16]
    if state.get("fingerprint") == fp and not force:
        return {"updated": False, "code": state.get("code"), "summary": f"no change (latest {state.get('label')})"}
    # decision dates: days the rate changed (as observed in the daily series)
    ch, prev = [], None
    for d in ds:
        if s[d] != prev:
            ch.append((d, s[d], None if prev is None else round(s[d] - prev, 2)))
            prev = s[d]
    with open(OUT / "id_policy_rate.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(["date", "rate", "measure"])
        for d in ds:
            w.writerow([d, s[d], "BI Rate" if d <= "2016-08-18" else "BI 7-day reverse repo rate (BI-Rate)"])
    with open(OUT / "id_policy_rate_changes.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(["date", "rate", "change"])
        for d, v, c in ch:
            w.writerow([d, v, "" if c is None else c])
    if us:
        with open(OUT / "id_fed_rate.csv", "w", newline="", encoding="utf-8") as fh:
            w = csv.writer(fh, lineterminator="\n")
            w.writerow(["date", "rate", "lower"])
            for d in sorted(us):
                w.writerow([d, us[d][0], "" if us[d][1] is None else us[d][1]])
    last = ds[-1]
    lc = ch[-1]
    code = f"R{max([last] + ([max(us)] if us else []))}"   # also moves when only the US series has a new day
    label = f"policy rate to {int(last[8:])} {MON[int(last[5:7]) - 1]} {last[:4]} (BIS, from Bank Indonesia)"
    with open(OUT / "id_policy_rate_latest.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(["date", "rate", "last_change_date", "last_change", "label"])
        w.writerow([last, s[last], lc[0], lc[2] if lc[2] is not None else "", label])
    nlong = write_long(({"country": "ID", "indicator": "policy_rate", "series": "bi_rate", "label": "Bank Indonesia policy rate",
                         "measure": "level", "area": "", "freq": "D", "date": d, "value": s[d], "unit": "% per year",
                         "source": SOURCE, "release": code} for d in ds), OUT / "long.csv")
    extra = {"code": code, "label": label, "latest": last}
    us_note = "US not updated"
    if us:
        lu = max(us)
        extra["latest_us"] = lu
        us_note = f"US target (upper bound) {min(us)}..{lu}, latest {us[lu][0]}%"
    elif state.get("latest_us"):
        extra["latest_us"] = state["latest_us"]
    write_release(OUT, extra, warnings, len(ds), {"fingerprint": fp, "long_rows": nlong})
    return {"updated": True, "code": code, "warnings": warnings,
            "summary": f"{ds[0]}..{last}; {len(ch) - 1} changes; latest {s[last]}% (last change {lc[0]}, {lc[2]:+}); {us_note}"}
