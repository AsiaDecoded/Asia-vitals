"""Probe: Kemnaker Satu Data layoffs (Tenaga Kerja ter-PHK): dataset list and workbook layouts."""
import sys, pathlib, json, urllib.request, urllib.parse, io
import openpyxl
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36"}
API = "https://satudata.kemnaker.go.id/api/v1/data/"
def get(u, data=None):
    h = dict(UA)
    if data is not None:
        h["Content-Type"] = "application/json"; data = json.dumps(data).encode()
    return urllib.request.urlopen(urllib.request.Request(u, data=data, headers=h), timeout=90).read()
log = []
items = []
for p in range(1, 4):
    j = json.loads(get(API + f"list_data?page={p}&limit=100&search=PHK"))
    items += j["data"]["data"]
    if len(items) >= j["data"]["total"]:
        break
items = [x for x in items if "PHK" in x["judul"]]
(out / "list.json").write_text(json.dumps([{k: x.get(k) for k in ("id", "judul", "file", "created_at", "updated_at")} for x in items], ensure_ascii=False, indent=1))
log.append(f"{len(items)} PHK datasets")
for x in items:
    log.append(f"  {x['id']} | {x['judul']} | {x['created_at'][:10]}")
want = [x for x in items if any(s in x["judul"] for s in ("Januari-November Tahun 2026", "Januari-Desember Tahun 2025", "Tahun 2024", "Tahun 2023", "Tahun 2022", "Tahun 2021"))][:12]
for x in want:
    try:
        b = get(x["file"].replace(" ", "%20"))
        (out / f"phk_{x['id']}.xlsx").write_bytes(b)
        wb = openpyxl.load_workbook(io.BytesIO(b), data_only=True)
        log.append(f"== {x['id']} {x['judul']} {len(b)} bytes sheets {wb.sheetnames}")
        for ws in wb.worksheets[:4]:
            log.append(f"  -- {ws.title} {ws.max_row}x{ws.max_column}")
            for r in ws.iter_rows(min_row=1, max_row=min(ws.max_row, 30), values_only=True):
                if any(v is not None for v in r):
                    log.append("    " + repr(r)[:400])
    except Exception as e:  # noqa: BLE001
        log.append(f"== {x['id']} ERR {e}")
(out / "log.txt").write_text("\n".join(log)); print("\n".join(log))
