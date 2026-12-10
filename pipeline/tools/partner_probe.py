"""Indonesia trade by partner before 2005: BPS static and dynamic tables of exports by destination and imports by
origin (annual), listed and saved, to see whether 2001 can be read from BPS.

  BPS_KEY=... python -I pipeline/tools/partner_probe.py OUTDIR
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from core import bps  # noqa: E402

out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
found = {}
for kw in ("negara tujuan", "negara asal", "ekspor menurut negara", "impor menurut negara"):
    for model in ("statictable", "var"):
        try:
            rows = list(bps.rows(f"list/model/{model}/domain/0000/lang/ind/keyword/{kw.replace(' ', '%20')}"))
        except Exception as e:  # noqa: BLE001
            print(model, kw, "failed", repr(e)); continue
        (out / f"list_{model}_{kw.replace(' ', '_')}.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1))
        print(model, kw, len(rows), flush=True)
        for r in rows:
            found[(model, r.get("table_id") or r.get("var_id"))] = r.get("title")
(out / "found.json").write_text(json.dumps([[m, i, t] for (m, i), t in found.items()], ensure_ascii=False, indent=1))
want = re.compile(r"(?i)(nilai|volume)?\s*(ekspor|impor).*menurut negara")
n = 0
for (model, i), title in found.items():
    if not want.search(title or "") or n >= 14:
        continue
    n += 1
    try:
        if model == "statictable":
            d = bps.call(f"view/model/statictable/domain/0000/id/{i}/lang/ind")
            (out / f"static_{i}.json").write_text(json.dumps(d, ensure_ascii=False)[:1_500_000])
        else:
            d = bps.call(f"list/model/th/domain/0000/var/{i}")
            (out / f"var_{i}_years.json").write_text(json.dumps(d, ensure_ascii=False))
        print("saved", model, i, title, flush=True)
    except Exception as e:  # noqa: BLE001
        print(model, i, "failed", repr(e))
