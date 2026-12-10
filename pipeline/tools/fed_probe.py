"""Probe (10 Dec 2026): Federal Reserve sources for the federal funds target range, for the Indonesia dashboard's
BI rate against Fed rate chart. Tries FRED's CSV download (DFEDTARU upper bound, DFEDTARL lower bound, DFEDTAR the
single target before 16 Dec 2008) and the New York Fed's rates API (EFFR with the target range). Saves what comes back
and a log to the folder named on the command line."""
import sys
import time
import urllib.request
from pathlib import Path

out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
log = []
URLS = {
    "fred_DFEDTARU.csv": "https://fred.stlouisfed.org/graph/fredgraph.csv?id=DFEDTARU",
    "fred_DFEDTARL.csv": "https://fred.stlouisfed.org/graph/fredgraph.csv?id=DFEDTARL",
    "fred_DFEDTAR.csv": "https://fred.stlouisfed.org/graph/fredgraph.csv?id=DFEDTAR",
    "fred_DFEDTARU_cosd.csv": "https://fred.stlouisfed.org/graph/fredgraph.csv?id=DFEDTARU&cosd=2008-12-16",
    "nyfed_effr.json": "https://markets.newyorkfed.org/api/rates/unsecured/effr/search.json?startDate=2026-10-01&endDate=2026-12-10",
    "nyfed_effr_long.csv": "https://markets.newyorkfed.org/api/rates/unsecured/effr/search.csv?startDate=2000-07-03&endDate=2026-12-10",
}
for name, url in URLS.items():
    for attempt in range(3):
        t = time.time()
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (asia-vitals)", "Accept": "*/*"})
            with urllib.request.urlopen(req, timeout=60) as r:
                b = r.read()
            (out / name).write_bytes(b)
            txt = b.decode("utf-8", "replace")
            lines = txt.splitlines()
            log.append(f"OK {name}: {len(b)} bytes, {len(lines)} lines, {time.time() - t:.1f}s (attempt {attempt + 1})")
            log.append("   head: " + " | ".join(lines[:3])[:400])
            log.append("   tail: " + " | ".join(lines[-3:])[:400])
            break
        except Exception as e:  # noqa: BLE001
            log.append(f"FAIL {name} attempt {attempt + 1}: {type(e).__name__}: {e} after {time.time() - t:.1f}s")
            time.sleep(5)
(out / "log.txt").write_text("\n".join(log) + "\n")
print("\n".join(log))
