"""Malaysia GDP tab: list every GDP / national-accounts dataset in the OpenDOSM catalogue and save each one.

  python -I pipeline/tools/dosm_gdp_probe.py OUTDIR

Reads the catalogue listing page, keeps the ids that are national accounts (category, or gdp/gni/gfcf/per capita/
deflator in the id or title), then for each: the catalogue page's metadata (title, frequency, coverage, last and next
update, caveat, fields and their descriptions, file links) and the CSV itself (saved, with distinct values of each
category column and the first and last dates). Also saves DOSM release-calendar pages, for GDP release dates.
Writes OUTDIR/catalogue.json (every id seen, with title and category), OUTDIR/summary.json and the CSVs.
"""
import csv
import io
import json
import re
import sys
import urllib.request
from pathlib import Path

UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"}
CAT = "https://open.dosm.gov.my/data-catalogue"
KEEP = re.compile(r"gdp|gni|gfcf|capita|deflator|national.?account|expenditure|value.?added|gva|kdnk", re.I)
EXTRA_IDS = ["gdp_lookup", "gdp_qtr_real_sa", "gdp_qtr_real_sa_supply", "gdp_qtr_real_sa_demand", "gdp_gni_annual_nominal",
             "gdp_gni_annual_real", "gdp_annual_nominal_supply", "gdp_annual_real_supply", "gdp_annual_nominal_demand",
             "gdp_annual_real_demand", "gdp_annual_nominal_income", "gdp_qtr_nominal_supply", "gdp_qtr_nominal_demand_granular",
             "gdp_qtr_nominal_supply_granular", "gdp_qtr_real_supply_granular", "gdp_annual_nominal_demand_granular",
             "gdp_annual_real_demand_granular", "gdp_annual_nominal_supply_granular", "gdp_annual_real_supply_granular"]
PAGES = {
    "dosm_calendar.html": "https://www.dosm.gov.my/portal-main/release-calendar",
    "dosm_calendar_2027.html": "https://www.dosm.gov.my/portal-main/release-calendar?year=2027",
    "open_calendar.html": "https://open.dosm.gov.my/publications/upcoming",
    "api_catalogue.json": "https://api.data.gov.my/data-catalogue?meta=true&limit=2000",
}


def get(u):
    with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=120) as r:
        return r.read()


def next_data(html):
    m = re.search(rb'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', html, re.S)
    return json.loads(m.group(1)) if m else None


def walk(o, found):
    """Collect {id: {title, category}} from any dict that has an id and a title."""
    if isinstance(o, dict):
        i, t = o.get("id"), o.get("title")
        if isinstance(i, str) and isinstance(t, str) and re.fullmatch(r"[a-z0-9_]+", i):
            found.setdefault(i, {"title": t, "category": o.get("category") or o.get("subcategory") or ""})
        for v in o.values():
            walk(v, found)
    elif isinstance(o, list):
        for v in o:
            walk(v, found)


def main(out):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    found, notes = {}, []
    for u in (CAT, CAT + "?source=DOSM", CAT + "?category=national_accounts"):
        try:
            b = get(u)
            d = next_data(b)
            walk(d, found)
            for i in re.findall(rb"/data-catalogue/([a-z0-9_]+)", b):
                found.setdefault(i.decode(), {"title": "", "category": ""})
        except Exception as e:  # noqa: BLE001
            notes.append(f"{u}: {e!r}")
    for k, u in PAGES.items():
        try:
            b = get(u)
            (out / k).write_bytes(b)
            if k == "api_catalogue.json":
                try:
                    walk(json.loads(b), found)
                except Exception:  # noqa: BLE001
                    pass
        except Exception as e:  # noqa: BLE001
            notes.append(f"{u}: {e!r}")
    (out / "catalogue.json").write_text(json.dumps(found, indent=1, ensure_ascii=False))
    ids = sorted({i for i, v in found.items() if KEEP.search(i) or KEEP.search(v["title"]) or "national" in str(v["category"]).lower()} | set(EXTRA_IDS))
    summary = {"notes": notes, "catalogue_ids": len(found), "kept": ids, "datasets": {}}
    for i in ids:
        rec = {}
        try:
            d = next_data(get(f"{CAT}/{i}"))
            p = d["props"]["pageProps"] if d else {}
            for f in ("title", "description", "frequency", "data_as_of", "last_updated", "next_update", "caveat", "link_csv", "link_parquet"):
                if p.get(f) is not None:
                    rec[f] = p[f]
            rec["fields"] = [(f.get("name"), (f.get("description") or "")[:300]) for f in p.get("fields", [])]
            rec["translations"] = {k: v for k, v in (p.get("translations") or {}).items() if isinstance(v, str)}
        except Exception as e:  # noqa: BLE001
            rec["page_error"] = repr(e)
        link = rec.get("link_csv")
        if link:
            try:
                b = get(link)
                (out / f"{i}.csv").write_bytes(b)
                rows = list(csv.DictReader(io.StringIO(b.decode("utf-8-sig"))))
                cols = list(rows[0].keys()) if rows else []
                rec["n"], rec["columns"] = len(rows), cols
                dates = sorted({r.get("date", "") for r in rows if r.get("date")})
                rec["first_date"], rec["last_date"] = (dates[0], dates[-1]) if dates else ("", "")
                rec["cats"] = {c: sorted({r[c] for r in rows})[:200] for c in cols if c not in ("date", "value") and len({r[c] for r in rows}) <= 200}
                rec["tail"] = rows[-3:]
            except Exception as e:  # noqa: BLE001
                rec["csv_error"] = repr(e)
        summary["datasets"][i] = rec
    (out / "summary.json").write_text(json.dumps(summary, indent=1, ensure_ascii=False))
    for i, r in summary["datasets"].items():
        print(i, r.get("frequency"), r.get("first_date"), r.get("last_date"), r.get("n"), r.get("last_updated"), r.get("next_update"),
              r.get("page_error") or r.get("csv_error") or "")
    print("notes", notes)


if __name__ == "__main__":
    main(*sys.argv[1:])
