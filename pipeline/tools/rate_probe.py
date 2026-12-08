"""Probe: Indonesia policy rates. SEKI chapter I tables (find BI Rate / BI-7DRR / facility rows) and BIS WS_CBPOL."""
import sys, re, pathlib, urllib.request
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36"}
log = []
def get(u):
    try:
        with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60) as r:
            b = r.read(); log.append(f"OK {len(b):>9} {u}"); return b
    except Exception as e:
        log.append(f"ERR {type(e).__name__} {str(e)[:80]} {u}"); return None
import xlrd
pat = re.compile(r"BI.?7|BI Rate|BI-Rate|Reverse Repo|Deposit Facility|Lending Facility|FASBI|Suku Bunga Kebijakan|policy rate|SBI", re.I)
for ch in ["1", "2"]:
    for n in range(1, 40):
        b = get(f"https://www.bi.go.id/SEKI/tabel/TABEL{ch}_{n}.xls")
        if not b or b[:4] != b"\xd0\xcf\x11\xe0":
            continue
        wb = xlrd.open_workbook(file_contents=b)
        hits = []
        for sh in wb.sheets():
            title = " ".join(str(sh.cell_value(r, c)).strip() for r in range(min(5, sh.nrows)) for c in range(min(3, sh.ncols)) if str(sh.cell_value(r, c)).strip())[:150]
            for r in range(sh.nrows):
                for c in range(min(4, sh.ncols)):
                    v = str(sh.cell_value(r, c))
                    if pat.search(v):
                        hits.append(f"[{sh.name}] r{r}: {v.strip()[:70]}")
            log.append(f"   {ch}_{n} [{sh.name}] {sh.nrows}x{sh.ncols} {title}")
        if hits:
            (out / f"TABEL{ch}_{n}.xls").write_bytes(b)
            log.append(f"   HITS {ch}_{n}: " + " | ".join(hits[:12]))
for u in ["https://stats.bis.org/api/v2/data/dataflow/BIS/WS_CBPOL/1.0/D.ID?format=csv", "https://stats.bis.org/api/v2/data/dataflow/BIS/WS_CBPOL/1.0/M.ID?format=csv"]:
    b = get(u)
    if b:
        (out / ("cbpol_" + u.split("/")[-1].split("?")[0] + ".csv")).write_bytes(b)
        t = b.decode("utf8", "ignore").splitlines(); log.append(f"   {len(t)} lines; first {t[1][:160] if len(t)>1 else ''}; last {t[-1][:160]}")
b = get("https://www.bi.go.id/en/statistik/indikator/bi-rate.aspx")
if b: (out / "bi_rate.html").write_bytes(b)
(out / "log.txt").write_text("\n".join(log) + "\n"); print("\n".join(log))
