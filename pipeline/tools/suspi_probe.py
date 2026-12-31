"""SUSPI probe (31 Dec 2026): lists every sheet of the latest SUSPI release's workbooks (Rp and US$) with each sheet's
title rows, row labels (first non-empty text cell of each row) and the period headers, and dumps every sheet as CSV,
so the public corporations (SOE) tables can be read. Output: <dir>/suspi_layout.txt and <dir>/csv/<book>__<sheet>.csv."""
import csv
import io
import re
import sys
import zipfile
from pathlib import Path

import importlib.util  # noqa: E402
PIPE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PIPE))
spec = importlib.util.spec_from_file_location("suspi_src", PIPE / "sources" / "id_debt_suspi" / "__init__.py")
src = importlib.util.module_from_spec(spec); spec.loader.exec_module(src)
INDEX, PAGE, ROMAN, get, zip_of = src.INDEX, src.PAGE, src.ROMAN, src.get, src.zip_of

out = Path(sys.argv[1]); (out / "csv").mkdir(parents=True, exist_ok=True)
import openpyxl  # noqa: E402

lines = []
try:
    idx = get(INDEX).decode("utf-8", "replace")
    (out / "index.html").write_text(idx, encoding="utf-8")
    rel = sorted({(int(y), ROMAN[q]) for q, y in re.findall(r"SUSPI_TW(IV|III|II|I)_(\d{4})", idx, re.I)})
except Exception as e:  # noqa: BLE001
    rel = []; lines.append(f"index failed: {e!r}")
# newest first: the index's latest, then known recent release pages
cands = ([PAGE.format(q={v: k for k, v in ROMAN.items()}[rel[-1][1]], y=rel[-1][0])] if rel else []) + [
    PAGE.format(q=q, y=y) for y, q in ((2026, "III"), (2026, "II"), (2026, "I"), (2025, "IV"))]
page = z = None
for c in cands:
    try:
        z = zip_of(c)
    except Exception as e:  # noqa: BLE001
        lines.append(f"{c}: {e!r}"); continue
    if z:
        page = c; break
    lines.append(f"{c}: no zip link")
lines += [f"release page {page}", f"zip {z}"]
if not z:
    (out / "suspi_layout.txt").write_text("\n".join(lines), encoding="utf-8"); print("\n".join(lines)); sys.exit(0)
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
