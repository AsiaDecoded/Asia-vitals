"""Probe MoSPI's NAS API for the back series on the 2022-23 base (released 31 Dec 2026).
Writes <out>/summary.json and the raw rows per query. Run by mospi-discover.yml."""
import json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from core import mospi  # noqa: E402

out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
summary = []
for by in ["2022-23", "2011-12"]:
    for series in ["Back", "Current"]:
        for ind in ["22", "5", "21", "1"]:
            q = {"base_year": by, "series": series, "frequency_code": "Annually", "indicator_code": ind}
            try:
                rows, total = mospi.paged("/api/nas/getNASData", q, max_pages=120)
                years = sorted({str(r.get("year") or r.get("fiscal_year") or "") for r in rows})
                summary.append({**q, "total": total, "rows": len(rows), "first": years[:2], "last": years[-2:],
                                "keys": sorted(rows[0].keys()) if rows else []})
                (out / f"{by}_{series}_{ind}.json").write_text(json.dumps(rows))
            except Exception as e:  # noqa: BLE001
                summary.append({**q, "error": str(e)[:300]})
(out / "summary.json").write_text(json.dumps(summary, indent=1))
print(json.dumps(summary, indent=1)[:6000])
