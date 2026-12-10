"""BPS annual import volume totals: variable 1493 (by SITC group) and variable 1837 (by use of goods), every year.

  BPS_KEY=... python -I pipeline/tools/vol_probe3.py OUTDIR
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from core import bps  # noqa: E402

out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
for vid in (1493, 1837, 1492):
    meta, recs = bps.var_data(vid)
    (out / f"var_{vid}.json").write_text(json.dumps({"meta": meta, "records": recs}, ensure_ascii=False))
    print(vid, len(recs), flush=True)
