"""SUSPI probe (31 Dec 2026): lists every sheet of the latest SUSPI release's workbooks (Rp and US$) with each sheet's
title rows, row labels (first non-empty text cell of each row) and the period headers, and dumps every sheet as CSV,
so the public corporations (SOE) tables can be read. Output: <dir>/suspi_layout.txt and <dir>/csv/<book>__<sheet>.csv."""
import csv
import io
import re
import sys
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from pipeline.sources.id_debt_suspi import INDEX, PAGE, ROMAN, get, zip_of  # noqa: E402

out = Path(sys.argv[1]); (out / "csv").mkdir(parents=True, exist_ok=True)
import openpyxl  # noqa: E402

idx = get(INDEX).decode("utf-8", "replace")
rel = sorted({(int(y), ROMAN[q]) for q, y in re.findall(r"SUSPI_TW(IV|III|II|I)_(\d{4})\.aspx", idx)})
ly, lq = rel[-1]
page = PAGE.format(q={v: k for k, v in ROMAN.items()}[lq], y=ly)
z = zip_of(page)
lines = [f"latest release {ly} Q{lq}: {page}", f"zip {z}"]
zb = get(z)
(out / "suspi_latest.zip").write_bytes(zb)
with zipfile.ZipFile(io.BytesIO(zb)) as zf:
    for n in zf.namelist():
        lines.append(f"\n##### file {n}")
        if not n.lower().endswith(".xlsx"):
            continue
        wb = openpyxl.load_workbook(io.BytesIO(zf.read(n)), read_only=True, data_only=True)
        for ws in wb.worksheets:
            rows = [list(r) for r in ws.iter_rows(values_only=True)]
            lines.append(f"\n=== sheet '{ws.title}' rows={len(rows)}")
            for r in rows[:8]:
                cells = [str(c).strip() for c in r if c is not None and str(c).strip()]
                if cells:
                    lines.append("  head: " + " | ".join(cells[:14]))
            for i, r in enumerate(rows):
                lab = next((str(c).strip() for c in r if isinstance(c, str) and c.strip()), None)
                nums = [c for c in r if isinstance(c, (int, float))]
                if lab:
                    lines.append(f"  r{i}: {lab[:110]} | n={len(nums)} last={nums[-1] if nums else ''}")
            safe = re.sub(r"[^A-Za-z0-9._-]", "_", f"{Path(n).stem}__{ws.title}")[:120]
            with open(out / "csv" / f"{safe}.csv", "w", newline="", encoding="utf-8") as f:
                csv.writer(f).writerows([["" if c is None else c for c in r] for r in rows])
(out / "suspi_layout.txt").write_text("\n".join(lines), encoding="utf-8")
print("\n".join(lines[:200]))
