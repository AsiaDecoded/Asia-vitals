"""Probe: BPS monthly trade press releases (2025-2026): the imports-by-use table in the PDF text."""
import sys, pathlib, re, json
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from core import bps  # noqa: E402
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
log = []
rel = bps.rows("list/model/pressrelease/domain/0000/lang/ind", stop=lambda r: (r.get("rl_date") or "9999") < "2025-01-01")
tr = [r for r in rel if re.search(r"(?i)^ekspor", r.get("title") or "") and re.search(r"(?i)impor", r.get("title") or "") and not re.search(r"(?i)indeks harga", r.get("title") or "")]
for r in tr:
    log.append(f"{r.get('rl_date')} | {r.get('title')} | {r.get('pdf')}")
(out / "list.json").write_text(json.dumps(tr, ensure_ascii=False))
for i, r in enumerate(tr[:1] + tr[11:12]):
    try:
        t = bps.pdf_text(bps.download(r["pdf"]))
        (out / f"brs_{i}.txt").write_text(t)
        for m in re.finditer(r"(?i)bahan\s+baku", t):
            log.append(f"--- {r['rl_date']} at {m.start()}: " + t[max(0, m.start() - 300): m.start() + 500].replace("\n", " ⏎ "))
    except Exception as e:  # noqa: BLE001
        log.append(f"ERR {r.get('pdf')} {e}")
(out / "log.txt").write_text("\n".join(log)); print("\n".join(log))
