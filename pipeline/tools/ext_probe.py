"""Indonesia External tab: saves the SEKI chapter V workbooks the page reads (V.1 balance of payments, V.9 reserves,
V.11 exports by destination, V.20 imports by origin, V.14 and V.23 trade volumes) as published, so their layouts
can be read offline.

  python -I pipeline/tools/ext_probe.py OUTDIR
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from core import seki  # noqa: E402

out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
for t in ("5_1", "5_9", "5_11", "5_20", "5_14", "5_23", "5_2"):
    try:
        b, lm = seki.download(t)
        (out / f"TABEL{t}.xls").write_bytes(b)
        print(t, len(b), lm)
    except Exception as e:  # noqa: BLE001
        print(t, "failed", repr(e))
