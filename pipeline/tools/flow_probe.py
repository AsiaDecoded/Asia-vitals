"""Probe: foreign (non-resident) portfolio flows for Indonesia.
1. BI weekly press releases "Perkembangan Indikator Stabilitas Nilai Rupiah" (stopped Mar 2026): fetch a few, save text.
2. SEKI chapter V (balance of payments) tables: list sheet names/titles to find portfolio investment.
3. DJPPR web API pages that may list the monthly non-resident SBN holdings files.
4. IDX foreign trading summary endpoints (expected Cloudflare 403).
5. BI Statistik indicator pages for weekly SRBI.
"""
import json, re, sys, time, pathlib, urllib.request, io
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36", "Accept-Language": "id,en"}
log = []
def get(url, name=None, data=None, hdr=None):
    try:
        req = urllib.request.Request(url, headers={**UA, **(hdr or {})}, data=data)
        with urllib.request.urlopen(req, timeout=60) as r:
            b = r.read(); ct = r.headers.get("Content-Type", "")
        if name: (out / name).write_bytes(b)
        log.append(f"OK {len(b):>9} {ct[:30]:30} {url}")
        return b
    except Exception as e:
        log.append(f"ERR {type(e).__name__} {str(e)[:80]} {url}")
        return None
# 1 press releases
for sp in ["sp_280126", "sp_281826", "sp_282326", "sp_284726", "sp_2730625", "sp_2728425"]:
    b = get(f"https://www.bi.go.id/id/publikasi/ruang-media/news-release/Pages/{sp}.aspx", f"{sp}.html")
    if b:
        t = re.sub(r"<[^>]+>", " ", b.decode("utf8", "ignore")); t = re.sub(r"\s+", " ", t)
        m = [x for x in re.split(r"(?<=\.)\s", t) if re.search(r"nonresiden|jual neto|beli neto", x, re.I)]
        (out / f"{sp}.txt").write_text("\n".join(m))
# archive listing of press releases
get("https://www.bi.go.id/id/publikasi/ruang-media/news-release/default.aspx", "sp_list.html")
# 2 SEKI chapter V
try:
    import xlrd
    for n in ["5_1", "5_2", "5_3", "5_4", "5_5", "5_6", "5_7", "5_8", "5_9", "5_10", "5_11", "5_12", "5_13", "5_14", "5_15", "5_16", "5_17", "5_18", "5_19", "5_20", "5_21", "5_22", "5_23", "5_24", "5_25", "5_26", "5_27", "5_28", "5_29", "5_30", "5_31", "5_32", "5_33", "5_34", "5_35", "5_36"]:
        b = get(f"https://www.bi.go.id/SEKI/tabel/TABEL{n}.xls")
        if not b or b[:4] != b"\xd0\xcf\x11\xe0":
            continue
        (out / f"TABEL{n}.xls").write_bytes(b)
        wb = xlrd.open_workbook(file_contents=b)
        for sh in wb.sheets():
            head = " | ".join(str(sh.cell_value(r, c)).strip() for r in range(min(6, sh.nrows)) for c in range(min(4, sh.ncols)) if str(sh.cell_value(r, c)).strip())
            hits = [str(sh.cell_value(r, c)).strip() for r in range(sh.nrows) for c in range(min(3, sh.ncols)) if re.search(r"portfolio|portofolio", str(sh.cell_value(r, c)), re.I)]
            log.append(f"   SEKI {n} [{sh.name}] {sh.nrows}x{sh.ncols}: {head[:200]} || portfolio rows: {hits[:6]}")
except Exception as e:
    log.append(f"SEKI ERR {e}")
# 3 DJPPR
for u in ["page?url=kepemilikansbn", "page?url=kepemilikan-sbn", "page?url=sbn-kepemilikan", "page?url=data-kepemilikan-sbn", "page?url=investor", "menu", "page?url=statistik"]:
    get(f"https://api-djppr.kemenkeu.go.id/web/api/v1/{u}", "djppr_" + re.sub(r"\W", "_", u) + ".json")
# 4 IDX
for u in ["https://www.idx.co.id/primary/TradingSummary/GetForeignTrading?length=10&start=0", "https://www.idx.co.id/id/data-pasar/ringkasan-perdagangan/ringkasan-investor-asing/"]:
    get(u, None, hdr={"Referer": "https://www.idx.co.id/"})
# 5 BI SRBI weekly
get("https://www.bi.go.id/id/statistik/indikator/default.aspx", "bi_indikator.html")
(out / "log.txt").write_text("\n".join(log) + "\n"); print("\n".join(log))
