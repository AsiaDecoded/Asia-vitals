"""Probe (10 Dec 2026): BPS domestic tourist trips (perjalanan wisatawan nusantara), variables 1189 (by province of
origin) and 2201 (by province of destination): years on offer, period labels, the national row and its monthly values.

  BPS_KEY=... python -I pipeline/tools/wisnus_probe.py OUTDIR
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from core import bps  # noqa: E402


def main(out):
    out = Path(out); out.mkdir(parents=True, exist_ok=True)
    text, log = [], {}
    for vid in (1189, 2201):
        try:
            years = bps.var_years(vid)
            meta, recs = bps.var_data(vid)
        except Exception as e:  # noqa: BLE001
            log[str(vid)] = repr(e)
            continue
        clean = lambda s: re.sub(r"<[^>]+>", "", s or "").strip()
        text.append(f"### var {vid}: {json.dumps((meta or {}).get('var'), ensure_ascii=False)}")
        text.append(f"years: {sorted(years)}; last_update {(meta or {}).get('last_update')}; {len(recs)} values")
        text.append("vervar labels: " + " | ".join(sorted({clean(r['vervar_label']) for r in recs})))
        text.append("turvar labels: " + " | ".join(sorted({clean(r['turvar_label']) for r in recs})))
        text.append("period labels: " + " | ".join(sorted({clean(r['turtahun_label']) for r in recs})))
        for r in recs:
            lab = clean(r["vervar_label"])
            if lab.lower() in ("indonesia", "total", "jumlah", "nasional"):
                text.append(f"  {r['year']} | {clean(r['turtahun_label'])} | {lab} | {clean(r['turvar_label'])} | {r['value']} | {r['unit']}")
        # the sum of the provinces, by period, for the latest two years (to compare with the national row)
        ys = sorted({r["year"] for r in recs})[-2:]
        tot = {}
        for r in recs:
            if r["year"] in ys and clean(r["vervar_label"]).lower() not in ("indonesia", "total", "jumlah", "nasional"):
                k = (r["year"], clean(r["turtahun_label"]))
                tot[k] = tot.get(k, 0.0) + r["value"]
        text += [f"  sum of other rows {k[0]} {k[1]}: {v:.0f}" for k, v in sorted(tot.items())]
    (out / "wisnus.txt").write_text("\n".join(text))
    (out / "log.json").write_text(json.dumps(log, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main(sys.argv[1])
