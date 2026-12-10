"""Indonesia export and import volumes before 2012: what BPS's WebAPI holds (dynamic tables' years and periods,
static tables, publications).

  BPS_KEY=... python -I pipeline/tools/vol_probe.py OUTDIR
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from core import bps  # noqa: E402

out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)


def save(name, fn):
    try:
        d = fn()
        (out / f"{name}.json").write_text(json.dumps(d, ensure_ascii=False, indent=1)[:2_000_000])
        print(name, "ok", len(d) if hasattr(d, "__len__") else "", flush=True)
        return d
    except Exception as e:  # noqa: BLE001
        print(name, "failed", repr(e)[:200], flush=True)
        return None


for vid in (1492, 1493, 2172, 2173, 1753, 1837, 2311, 2316, 2324):
    yrs = save(f"years_{vid}", lambda v=vid: bps.call(f"list/model/th/domain/0000/var/{v}"))
    save(f"periods_{vid}", lambda v=vid: bps.call(f"list/model/turth/domain/0000/var/{v}"))
for vid in (1492, 1493):
    ys = bps.var_years(vid)
    save(f"data_{vid}_first", lambda v=vid, y=min(ys): bps.var_data(v, years={y}))
    save(f"data_{vid}_last", lambda v=vid, y=max(ys): bps.var_data(v, years={y}))
for kw in ("volume ekspor", "volume impor", "berat bersih", "ekspor impor", "nilai ekspor", "perdagangan luar negeri", "neraca perdagangan"):
    for model in ("statictable", "publication"):
        save(f"list_{model}_{kw.replace(' ', '_')}", lambda m=model, k=kw: bps.rows(f"list/model/{m}/domain/0000/lang/ind/keyword/{k.replace(' ', '%20')}"))
for kw in ("indikator ekonomi", "buletin statistik perdagangan luar negeri ekspor", "statistik perdagangan luar negeri"):
    save(f"list_publication_{kw.replace(' ', '_')}", lambda k=kw: bps.rows(f"list/model/publication/domain/0000/lang/ind/keyword/{k.replace(' ', '%20')}"))
