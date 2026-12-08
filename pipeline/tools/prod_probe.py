"""Probe: BPS production and activity series for the Alternate GDP page (industrial production, imports by use,
electricity), plus SEKI money and credit tables (M2, total loans)."""
import sys, pathlib, json, urllib.request
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from core import bps  # noqa: E402
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
log = []
for vid in (2077, 2084, 2086, 1837, 1838, 314, 640, 859, 2772):
    try:
        ys = sorted(bps.var_years(vid))
        log.append(f"== var {vid} years {ys}")
        meta, recs = bps.var_data(vid, years=set(ys[:1] + ys[-3:]))
        (out / f"var_{vid}.json").write_text(json.dumps({"meta": meta, "recs": recs}, ensure_ascii=False, default=str))
        log.append(f"   title {(meta or {}).get('var', {}).get('label')} unit {(meta or {}).get('var', {}).get('unit')} last_update {(meta or {}).get('last_update')}")
        log.append(f"   vervar {sorted({r['vervar_label'] for r in recs})[:30]}")
        log.append(f"   turvar {sorted({r['turvar_label'] for r in recs})[:30]}")
        log.append(f"   turtahun {sorted({(r['year'], r['turtahun_label']) for r in recs})[-20:]}")
        tot = [r for r in recs if any(w in str(r['vervar_label']).lower() for w in ('total', 'jumlah', 'indonesia', 'industri pengolahan', '10-33', 'c '))]
        for r in (tot or recs)[-30:]:
            log.append(f"   {r['year']} {r['turtahun_label']} | {r['vervar_label']} | {r['turvar_label']} | {r['value']}")
    except Exception as e:  # noqa: BLE001
        log.append(f"var {vid} ERR {e}")
for t in ("TABEL1_1", "TABEL1_2", "TABEL1_8", "TABEL1_9", "TABEL1_10"):
    try:
        b = urllib.request.urlopen(urllib.request.Request(f"https://www.bi.go.id/SEKI/tabel/{t}.xls", headers=bps.UA), timeout=120).read()
        (out / f"{t}.xls").write_bytes(b)
        import xlrd
        wb = xlrd.open_workbook(file_contents=b)
        log.append(f"== {t} sheets {wb.sheet_names()}")
        sh = wb.sheet_by_index(0)
        for i in range(min(sh.nrows, 45)):
            log.append("   " + " | ".join(str(c)[:28] for c in sh.row_values(i)[:6]) + " ... " + str(sh.row_values(i)[-1])[:20])
    except Exception as e:  # noqa: BLE001
        log.append(f"{t} ERR {e}")
(out / "log.txt").write_text("\n".join(log)); print("\n".join(log))
