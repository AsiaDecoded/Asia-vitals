"""Probe: BPS average net monthly wage of employees (Sakernas): vars 1521 (Feb/Aug) and 2563 (quarterly)."""
import sys, pathlib, json
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from core import bps  # noqa: E402
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
log = []
for vid in (1521, 2563):
    try:
        yrs = bps.var_years(vid); ys = sorted(yrs)
        meta, recs = bps.var_data(vid)
        (out / f"var_{vid}.json").write_text(json.dumps({"meta": meta, "recs": recs}, ensure_ascii=False, default=str))
        log.append(f"var {vid} years {ys} recs {len(recs)}")
        labs = sorted({(r.get("vervar_label"), r.get("turvar_label"), r.get("turtahun_label")) for r in recs}, key=str)
        log.append(f"   labels {labs[:40]}")
        for r in recs:
            if "Indonesia" in str(r.get("vervar_label")) or "INDONESIA" in str(r.get("vervar_label")) or len(labs) < 40:
                log.append(f"   {r.get('year')} {r.get('turtahun_label')} | {r.get('vervar_label')} | {r.get('turvar_label')} | {r.get('value')}")
    except Exception as e:  # noqa: BLE001
        log.append(f"var {vid} ERR {e}")
(out / "log.txt").write_text("\n".join(log)); print("\n".join(log))
