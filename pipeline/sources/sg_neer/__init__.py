"""Singapore dollar nominal effective exchange rate (S$NEER) for the MAS policy band chart (Inflation & monetary policy
tab; her request and approval of every estimate, 15 Dec 2026).

Downloaded here:
  MAS S$NEER index (1999-01-08 = 100), weekly averages, as published (www.mas.gov.sg statistics API, chart "sneer";
    the week is dated by its Friday): series neer_w.
  BIS daily bilateral exchange rates, national currency per US$ (WS_XRU, stats.bis.org) for the SGD and the basket
    currencies below.

Estimated here (ESTIMATES, approved 15 Dec 2026; MAS does not publish its basket or weights):
  Basket: UOB's published method (MN 15 Apr 2021): Singapore's main trading partners less the currencies pegged to the
    US$, 14 currencies (USD, CNY, EUR, MYR, JPY, AUD, GBP, IDR, KRW, THB, CHF, TWD, INR, PHP).
  Weights: least squares of the weekly change in MAS's published S$NEER (log) on the weekly change in the S$ against
    each basket currency (log of the weekly average of daily rates, Monday to Friday), with the weights non-negative and
    summing to one, over the latest 156 weeks: series w_<ccy> (date = last week used).
  Daily S$NEER: the basket index from daily rates, benchmarked to MAS's published weekly averages (each published week
    keeps MAS's level; the days within it follow the basket); days after MAS's latest week carry the basket's moves on
    from that week: series neer_d.
  The policy band (mid-point, slope, width) is drawn on the page from settings.js (MAS's decisions and the assumed
    sizes of "slight" changes), not here.

Output data/sg/neer/sg_neer.csv: date, series, value.
"""
import csv
import hashlib
import io
import json
import math
import time
import urllib.request
from datetime import date, timedelta

import numpy as np

from core.common import DATA, CheckFailed, read_json, write_release

NAME = "sg_neer"
DESCRIPTION = "Singapore S$NEER: MAS weekly as published, estimated daily index and basket weights"
OUT = DATA / "sg" / "neer"
MAS = "https://www.mas.gov.sg/api/v1/MAS/chart/rev/sneer?$count=5000&$start_index=0"
BIS = "https://stats.bis.org/api/v2/data/dataflow/BIS/WS_XRU/1.0/{key}?format=csv&startPeriod=2015-01-01"
UA = {"User-Agent": "Mozilla/5.0 (asia-vitals data pipeline; github.com/AsiaDecoded)", "Accept": "application/json, text/csv"}
# currency: BIS area
BASKET = {"USD": None, "CNY": "CN", "EUR": "XM", "MYR": "MY", "JPY": "JP", "AUD": "AU", "GBP": "GB", "IDR": "ID",
          "KRW": "KR", "THB": "TH", "CHF": "CH", "TWD": "TW", "INR": "IN", "PHP": "PH"}
WINDOW = 156     # weeks used to estimate the weights
START = "2019-01-01"


def _get(url, tries=4):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
                return r.read().decode("utf-8")
        except Exception:  # noqa: BLE001
            if i == tries - 1:
                raise
            time.sleep(5 * (i + 1))


def _bis(area, ccy):
    rows = csv.DictReader(io.StringIO(_get(BIS.format(key=f"D.{area}.{ccy}.A"))))
    return {r["TIME_PERIOD"]: float(r["OBS_VALUE"]) for r in rows if r.get("OBS_VALUE") not in (None, "", "NaN")}


def _simplex_ls(X, y, iters=20000):
    """min |y - Xw|^2 with w >= 0 and sum(w) = 1 (projected gradient)."""
    n = X.shape[1]
    w = np.full(n, 1.0 / n)
    L = 2 * np.linalg.norm(X, 2) ** 2 or 1.0
    for _ in range(iters):
        w = w - (2 * X.T @ (X @ w - y)) / L
        u = np.sort(w)[::-1]
        css = np.cumsum(u)
        k = np.nonzero(u * np.arange(1, n + 1) > (css - 1))[0][-1]
        w = np.maximum(w - (css[k] - 1) / (k + 1), 0)
    return w


def update(**_):
    OUT.mkdir(parents=True, exist_ok=True)
    state = read_json(OUT / "release.json", {}) or {}
    errors = []
    mas = {e["date"][:10]: float(e["value"]) for e in json.loads(_get(MAS))["elements"] if e.get("value") is not None}
    if len(mas) < 1000:
        errors.append(f"MAS S$NEER: {len(mas)} weeks")
    sgd = _bis("SG", "SGD")
    fx = {c: ({d: 1.0 for d in sgd} if a is None else _bis(a, c)) for c, a in BASKET.items()}
    for c, d in fx.items():
        if len(d) < 1000:
            errors.append(f"BIS {c}: {len(d)} days")
    if errors:
        raise CheckFailed(errors)
    ccys = list(BASKET)
    # log units of each basket currency per S$, days with every rate
    days = sorted(d for d in sgd if d >= START and all(d in fx[c] for c in ccys))
    lx = {d: np.array([math.log(fx[c][d] / sgd[d]) for c in ccys]) for d in days}
    # MAS week (Friday) of each day: Saturday to Friday
    def wk(d):
        t = date.fromisoformat(d)
        return (t + timedelta(days=(4 - t.weekday()) % 7)).isoformat()
    weeks = {}
    for d in days:
        weeks.setdefault(wk(d), []).append(lx[d])
    wavg = {w: np.mean(v, axis=0) for w, v in weeks.items()}
    common = sorted(w for w in wavg if w in mas)
    if len(common) < WINDOW + 1:
        raise CheckFailed([f"only {len(common)} weeks with both MAS and BIS data"])
    use = common[-(WINDOW + 1):]
    X = np.array([wavg[b] - wavg[a] for a, b in zip(use, use[1:])])
    y = np.array([math.log(mas[b] / mas[a]) for a, b in zip(use, use[1:])])
    wts = _simplex_ls(X, y)
    fit = 1 - np.sum((y - X @ wts) ** 2) / np.sum((y - y.mean()) ** 2)
    if fit < 0.8:
        errors.append(f"basket fit R2 {fit:.2f} below 0.8")
    f = {d: float(lx[d] @ wts) for d in days}              # log basket index
    fw = {w: float(np.mean([f[d] for d in days if wk(d) == w])) for w in weeks}
    rows = [{"date": d, "series": "neer_w", "value": v} for d, v in sorted(mas.items())]
    last_mas = max(w for w in mas if w in fw)
    for d in days:
        w = wk(d)
        base = w if w in mas else last_mas                 # benchmark to the MAS week, or carry on from the latest one
        rows.append({"date": d, "series": "neer_d", "value": round(mas[base] * math.exp(f[d] - fw[base]), 4)})
    rows += [{"date": use[-1], "series": f"w_{c}", "value": round(float(x) * 100, 2)} for c, x in zip(ccys, wts)]
    rows.append({"date": use[-1], "series": "fit_r2", "value": round(float(fit), 3)})
    if errors:
        raise CheckFailed(errors)
    rows.sort(key=lambda r: (r["series"], r["date"]))
    stamp = hashlib.sha256(json.dumps(rows, sort_keys=True).encode()).hexdigest()[:16]
    if stamp == state.get("fingerprint"):
        return {"updated": False, "code": state.get("code"), "summary": f"no change ({state.get('label')})"}
    with open(OUT / "sg_neer.csv", "w", newline="") as fh:
        wr = csv.DictWriter(fh, fieldnames=["date", "series", "value"], lineterminator="\n")
        wr.writeheader()
        wr.writerows(rows)
    lw, ld = max(mas), days[-1]
    code = f"N{lw}-{ld}"
    label = f"MAS S$NEER to week of {lw}, estimated daily to {ld} (fit R2 {fit:.2f})"
    print("S$NEER weights:", ", ".join(f"{c} {x * 100:.1f}" for c, x in sorted(zip(ccys, wts), key=lambda t: -t[1])))
    write_release(OUT, {"code": code, "label": label, "table": "MAS S$NEER (weekly), BIS WS_XRU daily; weights and daily index estimated"},
                  [], len(rows), {"fingerprint": stamp})
    return {"updated": True, "code": code, "summary": f"{label}: {len(rows)} rows"}
