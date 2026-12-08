"""Probe: BPS unemployment-rate tables for a longer national series (vars 543, 520, 1177, 1178, 1179)."""
import sys, pathlib, json
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from core import bps  # noqa: E402
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
log = []
for vid in (543, 520, 1177, 1178, 1179):
    try:
        ys = sorted(bps.var_years(vid))
        meta, recs = bps.var_data(vid)
        (out / f"var_{vid}.json").write_text(json.dumps({"meta": meta, "recs": recs}, ensure_ascii=False, default=str))
        log.append(f"var {vid} years {ys[:3]}..{ys[-3:]} n={len(ys)} recs {len(recs)}")
        vv = sorted({str(r.get('vervar_label')) for r in recs}); tv = sorted({str(r.get('turvar_label')) for r in recs})
        log.append(f"   vervar {vv[:6]}..{vv[-4:]} turvar {tv[:8]}")
        for r in recs:
            lab = str(r.get('vervar_label')).upper()
            if lab in ("INDONESIA", "JUMLAH", "TOTAL", "INDONESIA "):
                log.append(f"   {r.get('year')} {r.get('turtahun_label')} | {r.get('vervar_label')} | {r.get('turvar_label')} | {r.get('value')}")
    except Exception as e:  # noqa: BLE001
        log.append(f"var {vid} ERR {e}")
(out / "log.txt").write_text("\n".join(log)); print("\n".join(log))
