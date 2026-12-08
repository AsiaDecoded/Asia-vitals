"""Probe: high-frequency real consumption indicators for Indonesia (alternate GDP page).
1. BPS WebAPI: list all national dynamic variables; keep titles matching passengers, tourists, real wages,
   manufacturing production, electricity, fuel; latest years and a data sample for each hit.
2. Outside sites: Gaikindo, AISI, PLN statistics, BPH Migas, BI consumer survey and retail sales survey listings.
3. SEKI I.10 consumption loans (row labels).
"""
import json, re, sys, pathlib, urllib.request
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from core import bps, seki  # noqa: E402
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
log = []
PAT = re.compile(r"penumpang|wisatawan|wisman|kunjungan|upah riil|upah nominal|buruh tani|buruh bangunan|produksi industri|industri manufaktur|IBS|listrik|bahan bakar|BBM|kendaraan|impor barang konsumsi|kredit konsumsi", re.I)
try:
    vs = bps.rows("list/model/var/domain/0000/lang/ind")
    (out / "vars_all.json").write_text(json.dumps([{k: v.get(k) for k in ("var_id", "title", "sub_name", "unit")} for v in vs], ensure_ascii=False))
    hits = [v for v in vs if PAT.search((v.get("title") or "") + " " + (v.get("sub_name") or ""))]
    log.append(f"vars {len(vs)}, hits {len(hits)}")
    for v in hits:
        vid = v["var_id"]
        try:
            yrs = bps.var_years(vid)
        except Exception as e:  # noqa: BLE001
            yrs = f"ERR {e}"
        log.append(f"  var {vid} | {v.get('sub_name')} | {v.get('title')} | unit {v.get('unit')} | years {yrs[-3:] if isinstance(yrs, list) else yrs}")
        if isinstance(yrs, list) and yrs:
            try:
                recs = bps.var_data(vid, yrs[-1:])
                (out / f"var_{vid}.json").write_text(json.dumps(recs[:400], ensure_ascii=False, default=str))
                log.append(f"     {len(recs)} recs latest year; sample {str(recs[:2])[:300]}")
            except Exception as e:  # noqa: BLE001
                log.append(f"     data ERR {str(e)[:120]}")
except Exception as e:  # noqa: BLE001
    log.append(f"BPS ERR {e}")
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36"}
for name, u in [("gaikindo", "https://www.gaikindo.or.id/indonesian-automobile-industry-data/"), ("gaikindo2", "https://www.gaikindo.or.id/"),
                ("aisi", "https://www.aisi.or.id/statistic/"), ("aisi2", "https://www.aisi.or.id/"),
                ("pln", "https://web.pln.co.id/statics/uploads/2025/05/Statistik-PLN-2024.pdf"), ("pln2", "https://web.pln.co.id/stakeholder/laporan-statistik"),
                ("bphmigas", "https://www.bphmigas.go.id/"), ("esdm_hb", "https://www.esdm.go.id/id/publikasi/handbook-of-energy-economic-statistics-of-indonesia"),
                ("bi_sk", "https://www.bi.go.id/id/publikasi/laporan/Default.aspx?tid=survei-konsumen"), ("bi_spe", "https://www.bi.go.id/id/publikasi/laporan/Default.aspx?tid=survei-penjualan-eceran"),
                ("bi_sk_pdf", "https://www.bi.go.id/en/publikasi/laporan/Documents/Consumer-Survey-October-2026.pdf"),
                ("bi_spe_pdf", "https://www.bi.go.id/en/publikasi/laporan/Documents/Retail-Sales-Survey-September-2026.pdf.pdf")]:
    try:
        with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60) as r:
            b = r.read(); ct = r.headers.get("Content-Type", "")
        (out / (name + (".pdf" if b[:4] == b"%PDF" else ".html"))).write_bytes(b)
        log.append(f"OK {name} {len(b)} {ct[:30]} {u}")
    except Exception as e:  # noqa: BLE001
        log.append(f"ERR {name} {type(e).__name__} {str(e)[:80]} {u}")
try:
    import xlrd
    b, lm = seki.download("1_10"); wb = xlrd.open_workbook(file_contents=b); sh = wb.sheet_by_index(wb.nsheets - 1)
    log.append(f"SEKI 1_10 [{sh.name}] {sh.nrows}x{sh.ncols} lm {lm}: " + " | ".join(str(sh.cell_value(r, 1)).strip()[:40] for r in range(sh.nrows) if str(sh.cell_value(r, 1)).strip())[:900])
except Exception as e:  # noqa: BLE001
    log.append(f"SEKI ERR {e}")
(out / "log.txt").write_text("\n".join(log) + "\n"); print("\n".join(log))
