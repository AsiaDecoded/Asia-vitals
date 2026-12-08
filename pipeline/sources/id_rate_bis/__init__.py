"""Indonesia central bank policy rate, daily, as published by the BIS (central bank policy rates, WS_CBPOL, from
Bank Indonesia): the BI Rate from 5 Jul 2005 to 18 Aug 2016, then the BI 7-day (reverse) repo rate, renamed BI-Rate in
2024. Asked for 8 Dec 2026 (Inflation and monetary policy tab). Not in SEKI (chapters I and II have no policy-rate
table); Bank Indonesia's own BI-Rate page lists decisions but is not a series. Deposit and lending facility rates are not
in the BIS dataset and are not built.

API: BIS SDMX v2 (stats.bis.org), CSV; no key. Weekend and holiday rows are NaN and are dropped.
"""
import csv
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
MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def get(tries=4):
    for i in range(tries):
        try:
            req = urllib.request.Request(URL, headers={"User-Agent": "asia-vitals", "Accept": "text/csv"})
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
    fp = hashlib.sha256(json.dumps(s, sort_keys=True).encode()).hexdigest()[:16]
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
    last = ds[-1]
    lc = ch[-1]
    code = f"R{last}"
    label = f"policy rate to {int(last[8:])} {MON[int(last[5:7]) - 1]} {last[:4]} (BIS, from Bank Indonesia)"
    with open(OUT / "id_policy_rate_latest.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(["date", "rate", "last_change_date", "last_change", "label"])
        w.writerow([last, s[last], lc[0], lc[2] if lc[2] is not None else "", label])
    nlong = write_long(({"country": "ID", "indicator": "policy_rate", "series": "bi_rate", "label": "Bank Indonesia policy rate",
                         "measure": "level", "area": "", "freq": "D", "date": d, "value": s[d], "unit": "% per year",
                         "source": SOURCE, "release": code} for d in ds), OUT / "long.csv")
    write_release(OUT, {"code": code, "label": label, "latest": last}, warnings, len(ds), {"fingerprint": fp, "long_rows": nlong})
    return {"updated": True, "code": code, "summary": f"{ds[0]}..{last}; {len(ch) - 1} changes; latest {s[last]}% (last change {lc[0]}, {lc[2]:+})"}
