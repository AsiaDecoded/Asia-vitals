"""Probe round 2: data for the BPS consumption variables, BPS wage tables, Gaikindo monthly post, SEKI I.10 labels."""
import json, re, sys, pathlib, urllib.request
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from core import bps, seki  # noqa: E402
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
log = []
for vid in [2349, 2350, 2353, 69, 1150, 88]:
    try:
        yrs = sorted(bps.var_years(vid))
        meta, recs = bps.var_data(vid, yrs[-2:])
        (out / f"var_{vid}.json").write_text(json.dumps({"meta": meta, "recs": recs}, ensure_ascii=False, default=str))
        rowsl = sorted({r["vervar_label"] for r in recs})
        log.append(f"var {vid}: years {yrs[0]}..{yrs[-1]}; {len(recs)} recs; rows {len(rowsl)}: {rowsl[:12]}; periods {sorted({r['turtahun_label'] for r in recs})[:14]}; last_update {meta and meta.get('last_update')}")
    except Exception as e:  # noqa: BLE001
        log.append(f"var {vid} ERR {str(e)[:150]}")
# wage tables: subjects and static tables mentioning upah
try:
    subs = bps.rows("list/model/subject/domain/0000/lang/ind")
    (out / "subjects.json").write_text(json.dumps(subs, ensure_ascii=False))
    log.append("subjects: " + "; ".join(f"{s.get('sub_id')}:{s.get('title')}" for s in subs)[:3000])
    st = bps.rows("list/model/statictable/domain/0000/lang/ind/keyword/upah")
    (out / "static_upah.json").write_text(json.dumps(st, ensure_ascii=False))
    log.append("static upah: " + " | ".join(f"{t.get('table_id')}:{t.get('title')}:{t.get('updt_date')}" for t in st)[:3000])
    v2 = bps.rows("list/model/var/domain/0000/lang/ind/keyword/upah")
    log.append("vars upah: " + " | ".join(f"{t.get('var_id')}:{t.get('title')}" for t in v2)[:2000])
except Exception as e:  # noqa: BLE001
    log.append(f"wage ERR {str(e)[:150]}")
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36"}
for name, u in [("gk_oct", "https://www.gaikindo.or.id/indonesias-automotive-whole-sales-by-vehicle-type-october-2026/"),
                ("gk_cat", "https://www.gaikindo.or.id/category/statistik/")]:
    try:
        with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60) as r:
            b = r.read()
        (out / f"{name}.html").write_bytes(b)
        h = b.decode("utf8", "ignore")
        links = sorted(set(re.findall(r'(?:href|src)="([^"]+\.(?:pdf|xlsx?|png|jpe?g)[^"]*)"', h, re.I)))
        log.append(f"OK {name} {len(b)} links {[l for l in links if 'upload' in l][:10]}")
    except Exception as e:  # noqa: BLE001
        log.append(f"ERR {name} {e}")
try:
    import xlrd
    b, lm = seki.download("1_10"); wb = xlrd.open_workbook(file_contents=b)
    for sh in wb.sheets():
        labs = [" / ".join(str(sh.cell_value(r, c)).strip() for c in range(4) if str(sh.cell_value(r, c)).strip()) for r in range(sh.nrows)]
        log.append(f"SEKI 1_10 [{sh.name}] {sh.nrows}x{sh.ncols}: " + " || ".join(l[:60] for l in labs if l)[:1500])
        log.append("   last cols header: " + str([sh.cell_value(r, sh.ncols - 2) for r in range(min(8, sh.nrows))]))
except Exception as e:  # noqa: BLE001
    log.append(f"SEKI ERR {e}")
(out / "log.txt").write_text("\n".join(log) + "\n"); print("\n".join(log))
