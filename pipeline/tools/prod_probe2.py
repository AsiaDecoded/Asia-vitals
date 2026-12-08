"""Probe: SEKI chapter I tables (money supply, loans by use): titles, sheets and row labels."""
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from core import seki  # noqa: E402
import xlrd  # noqa: E402
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
log = []
for n in ("1_1", "1_2", "1_3", "1_4", "1_5", "1_6", "1_7", "1_8", "1_9", "1_11", "1_12"):
    try:
        b, lm = seki.download(n)
        (out / f"TABEL{n}.xls").write_bytes(b)
        wb = xlrd.open_workbook(file_contents=b)
        log.append(f"== {n} lm {lm} sheets {wb.sheet_names()}")
        sh = wb.sheet_by_index(wb.nsheets - 1)
        for r in range(min(sh.nrows, 40)):
            v = sh.row_values(r)
            lab = " / ".join(str(x).strip()[:60] for x in v[:4] if str(x).strip())
            nums = [x for x in v if isinstance(x, float)]
            log.append(f"   r{r}: {lab[:150]} | n={len(nums)} last={nums[-3:] if nums else ''}")
    except Exception as e:  # noqa: BLE001
        log.append(f"{n} ERR {e}")
(out / "log.txt").write_text("\n".join(log)); print("\n".join(log))
