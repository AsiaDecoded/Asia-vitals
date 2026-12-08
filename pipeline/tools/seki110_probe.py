"""Probe: SEKI I.10 layout (header rows and the total row of each sheet)."""
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from core import seki  # noqa: E402
import xlrd
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
b, lm = seki.download("1_10"); (out / "TABEL1_10.xls").write_bytes(b)
wb = xlrd.open_workbook(file_contents=b); log = [f"lm {lm}"]
for sh in wb.sheets():
    log.append(f"== {sh.name} {sh.nrows}x{sh.ncols}")
    for r in range(min(8, sh.nrows)):
        log.append(f"r{r}: " + repr([sh.cell_value(r, c) for c in range(sh.ncols)])[:1500])
    for r in range(sh.nrows):
        if any(str(sh.cell_value(r, c)).strip() == "Rupiah dan Valas" for c in range(4)):
            log.append(f"TOT r{r}: " + repr([sh.cell_value(r, c) for c in range(sh.ncols)])[:2500])
(out / "log.txt").write_text("\n".join(log)); print("\n".join(log))
