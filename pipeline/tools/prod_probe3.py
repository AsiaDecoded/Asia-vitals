"""Probe: SEKI chapter V table titles (imports by broad economic category) and their latest months."""
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from core import seki  # noqa: E402
import xlrd  # noqa: E402
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
log = []
for i in range(1, 40):
    n = f"5_{i}"
    try:
        b, lm = seki.download(n, tries=1)
    except Exception as e:  # noqa: BLE001
        log.append(f"{n} ERR {str(e)[:80]}"); continue
    wb = xlrd.open_workbook(file_contents=b)
    sh = wb.sheet_by_index(wb.nsheets - 1)
    title = next((str(v) for r in range(4) for v in sh.row_values(r) if isinstance(v, str) and len(v.strip()) > 8), "")
    log.append(f"== {n} lm {lm} sheets {wb.sheet_names()} | {title[:140]}")
    if "impor" in title.lower() or "import" in title.lower():
        (out / f"TABEL{n}.xls").write_bytes(b)
        for r in range(min(sh.nrows, 30)):
            v = sh.row_values(r)
            log.append("   r%d: %s | %s" % (r, " / ".join(str(x).strip()[:40] for x in v[:4] if str(x).strip())[:120], [x for x in v if isinstance(x, (float, str)) and str(x).strip()][-4:]))
(out / "log.txt").write_text("\n".join(log)); print("\n".join(log))
