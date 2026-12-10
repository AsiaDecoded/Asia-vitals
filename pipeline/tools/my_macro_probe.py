"""Malaysia macro table (State of the economy page): probe candidate sources and save the responses.

  python -I pipeline/tools/my_macro_probe.py OUTDIR

DOSM catalogue files (GDP, labour force, balance of payments, trade), BIS policy rate, IMF WEO fiscal, IMF IRFCL
reserves, IMF MFS_IR yields, BNM OpenAPI and pages (MGS yields, Monthly Highlights and Statistics tables), World Bank
QEDS external debt. For each CSV: header, first and last rows, and distinct values of category columns.
"""
import csv
import io
import json
import re
import sys
import urllib.request
from pathlib import Path

UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"}
S = "https://storage.dosm.gov.my"
CSVS = {
    "gdp_qtr_real": f"{S}/gdp/gdp_qtr_real.csv",
    "gdp_qtr_nominal": f"{S}/gdp/gdp_qtr_nominal.csv",
    "gdp_qtr_real_demand": f"{S}/gdp/gdp_qtr_real_demand.csv",
    "gdp_qtr_real_demand_sub": f"{S}/gdp/gdp_qtr_real_demand_sub.csv",
    "gdp_qtr_nominal_demand": f"{S}/gdp/gdp_qtr_nominal_demand.csv",
    "gdp_lookup": f"{S}/gdp/gdp_lookup.csv",
    "lfs_month": f"{S}/labour/lfs_month.csv",
    "lfs_month_sa": f"{S}/labour/lfs_month_sa.csv",
    "lfs_month_b": f"{S}/lfs/lfs_month.csv",
    "bop_balance": f"{S}/bop/bop_balance.csv",
    "trade_headline": f"{S}/trade/trade_headline.csv",
    "gdp_qtr_real_supply": f"{S}/gdp/gdp_qtr_real_supply.csv",
    "bnm_reserves_biweekly": "https://data.bnm.gov.my/dataset/international_reserves_biweekly.csv",
    "bnm_reserves_monthly": "https://data.bnm.gov.my/dataset/external_reserves_monthly.csv",
    "bnm_extdebt_q": "https://data.bnm.gov.my/dataset/external_debt_quarterly.csv",
    "bnm_yields": "https://data.bnm.gov.my/dataset/benchmark_yields_daily.csv",
    "bnm_opr": "https://data.bnm.gov.my/dataset/opr_decisions.csv",
    "bnm_fedfin_q": "https://data.bnm.gov.my/dataset/federal_finance_quarterly.csv",
    "bis_cbpol": "https://stats.bis.org/api/v2/data/dataflow/BIS/WS_CBPOL/1.0/D.MY?format=csv",
}
PAGES = {
    "cat_bnm_extdebt.html": "https://data.bnm.gov.my/data-catalogue/external_debt_quarterly",
    "cat_bnm_reserves.html": "https://data.bnm.gov.my/data-catalogue/international_reserves_biweekly",
    "cat_gdp_qtr_real.html": "https://open.dosm.gov.my/data-catalogue/gdp_qtr_real",
    "cat_gdp_qtr_nominal.html": "https://open.dosm.gov.my/data-catalogue/gdp_qtr_nominal",
    "cat_gdp_qtr_real_demand.html": "https://open.dosm.gov.my/data-catalogue/gdp_qtr_real_demand",
    "cat_gdp_qtr_nominal_demand.html": "https://open.dosm.gov.my/data-catalogue/gdp_qtr_nominal_demand",
    "cat_gdp_lookup.html": "https://open.dosm.gov.my/data-catalogue/gdp_lookup",
    "cat_lfs_month.html": "https://open.dosm.gov.my/data-catalogue/lfs_month",
    "cat_trade_headline.html": "https://open.dosm.gov.my/data-catalogue/trade_headline",
    "cat_bop_balance.html": "https://open.dosm.gov.my/data-catalogue/bop_balance",
    "weo_bal.json": "https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.RES/WEO/+/MYS.GGXCNL_NGDP.A?attributes=all",
    "weo_debt.json": "https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.RES/WEO/+/MYS.GGXWDG_NGDP.A?attributes=all",
    "irfcl.json": "https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.STA/IRFCL/+/MYS.IRFCLDT1_IRFCL65_USD.S1XS1311.M",
    "mfs_ir.json": "https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.STA/MFS_IR/+/MYS.*.M?dimensionAtObservation=AllDimensions",
    "bnm_opr.json": "https://api.bnm.gov.my/public/opr",
    "bnm_api_home.html": "https://apikijang.bnm.gov.my/",
    "bnm_gsy.html": "https://www.bnm.gov.my/government-securities-yield",
    "bnm_mhs_2026.html": "https://www.bnm.gov.my/msb-2026",
    "bnm_mhs_oct2026.html": "https://www.bnm.gov.my/-/monthly-highlights-statistics-in-october-2026",
    "bnm_mhs_sep2026.html": "https://www.bnm.gov.my/-/monthly-highlights-statistics-in-september-2026",
    "bnm_quarterly.html": "https://www.bnm.gov.my/quarterly-statistics",
    "bnm_sdds.html": "https://www.bnm.gov.my/sdds",
    "bnm_opendata.html": "https://www.bnm.gov.my/open-data",
    "wb_qeds.json": "https://api.worldbank.org/v2/country/MYS/indicator/DT.DOD.DECT.CD.GG.AR.US?source=22&format=json&per_page=200",
}


def get(u, accept=None):
    h = dict(UA)
    if accept:
        h["Accept"] = accept
    with urllib.request.urlopen(urllib.request.Request(u, headers=h), timeout=120) as r:
        return r.read()


def main(out):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    summary = {}
    for k, u in CSVS.items():
        try:
            b = get(u)
            (out / f"{k}.csv").write_bytes(b)
            rows = list(csv.DictReader(io.StringIO(b.decode("utf-8-sig"))))
            cats = {c: sorted({r[c] for r in rows})[:60] for c in (rows[0].keys() if rows else []) if c not in ("date", "value") and len({r[c] for r in rows}) < 60}
            summary[k] = {"n": len(rows), "head": rows[:3], "tail": rows[-6:], "cats": cats}
        except Exception as e:  # noqa: BLE001
            summary[k] = {"error": repr(e)}
    for k, u in PAGES.items():
        try:
            b = get(u, "application/vnd.BNM.API.v1+json" if "api.bnm" in u else None)
            (out / k).write_bytes(b)
            info = {"bytes": len(b)}
            t = b.decode("utf-8", "replace")
            if k.endswith(".html"):
                info["storage"] = sorted(set(re.findall(r"https://storage\.dosm\.gov\.my/[\w/.-]+", t)))[:20]
                info["links"] = sorted(set(re.findall(r'href="([^"]+\.(?:xlsx?|csv|pdf))"', t, re.I)))[:200]
                for f in ("last_updated", "next_update", "data_as_of"):
                    m = re.search(r'"%s":"([^"]*)"' % f, t)
                    if m:
                        info[f] = m.group(1)
            else:
                info["start"] = t[:1500]
            summary[k] = info
        except Exception as e:  # noqa: BLE001
            summary[k] = {"error": repr(e)}
    (out / "summary.json").write_text(json.dumps(summary, indent=1, ensure_ascii=False))
    print(json.dumps({k: (v.get("error") or v.get("n") or v.get("bytes")) for k, v in summary.items()}, indent=1))


if __name__ == "__main__":
    main(*sys.argv[1:])
