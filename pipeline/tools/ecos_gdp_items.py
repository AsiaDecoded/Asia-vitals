"""One-off: item lists of ECOS national-accounts tables 200Y101-200Y145 (Korea GDP tab, 12 Dec 2026)."""
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from pipeline.core import ecos  # noqa: E402

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
res = {}
for n in range(101, 146):
    t = f"200Y{n:03d}"
    try:
        its = ecos._paged("StatisticItemList", [t])
    except Exception as ex:  # noqa: BLE001
        res[t] = {"error": repr(ex)[:300]}
        continue
    res[t] = [{k: r.get(k) for k in ("STAT_NAME", "ITEM_CODE", "ITEM_NAME", "P_ITEM_CODE", "CYCLE", "START_TIME",
                                      "END_TIME", "DATA_CNT", "UNIT_NAME")} for r in its]
res["_calls"] = ecos.CALLS["n"]
json.dump(res, open(os.path.join(OUT, "ecos_items.json"), "w"), ensure_ascii=False, indent=0)
print("calls", ecos.CALLS["n"])
