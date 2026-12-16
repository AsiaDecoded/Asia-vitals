"""Which months of DOSM's monthly trade release tables (storage.dosm.gov.my/trade/trade_YYYY-MM_headline_en.xlsx) exist?

  python -I pipeline/tools/dosm_trade_xlsx_range_probe.py OUTDIR

Requests every month from Jan 2010 to the current month and records status and size; saves the sheet names and
the first rows of the earliest file found, to see whether the layout changed over time.
"""
import datetime as dt
import json
import sys
import urllib.request
from pathlib import Path

UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"}


def get(u):
    try:
        with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, b""
    except Exception as e:  # noqa: BLE001
        return repr(e)[:120], b""


def main(out):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    rep, today = {}, dt.date.today()
    y, m = 2010, 1
    while (y, m) <= (today.year, today.month):
        ym = f"{y}-{m:02d}"
        code, b = get(f"https://storage.dosm.gov.my/trade/trade_{ym}_headline_en.xlsx")
        rep[ym] = {"status": code, "bytes": len(b)}
        if code == 200 and b and ym in ("2015-01", "2018-01", "2020-01", "2022-01", "2024-01") or (code == 200 and not any(v["status"] == 200 for k, v in rep.items() if k < ym)):
            (out / f"trade_{ym}_headline_en.xlsx").write_bytes(b)
        m += 1
        if m == 13:
            y, m = y + 1, 1
    (out / "report.json").write_text(json.dumps(rep, indent=1))
    ok = [k for k, v in rep.items() if v["status"] == 200]
    print(len(ok), ok[:3], ok[-3:], [k for k in rep if k >= (ok[0] if ok else "") and rep[k]["status"] != 200][:20])


if __name__ == "__main__":
    main(sys.argv[1])
