"""Indonesia macro table: current account, trade balance, reserves, external debt, 10-year yield.

Downloads SEKI chapter III, V and VI tables and writes, for each, its sheet names and the row labels with the last
three numbers on each row (so the right table and row can be picked). Also tries 10-year yield sources.

  python -I pipeline/tools/macro_probe.py OUTDIR
"""
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

import xlrd

UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"}
TABLES = [f"3_{i}" for i in range(1, 13)] + [f"5_{i}" for i in range(1, 41)] + [f"6_{i}" for i in range(1, 12)]
PAGES = {
    "fred_irlt.csv": "https://fred.stlouisfed.org/graph/fredgraph.csv?id=IRLTLT01IDM156N",
    "oecd_irlt.csv": "https://sdmx.oecd.org/public/rest/data/OECD.SDD.STES,DSD_KEI@DF_KEI,4.0/IDN.M.IRLT.PA._Z._Z._Z?format=csvfile",
    "imf_ifs_bond.json": "https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.STA/MFS_IR/+/IDN.*.M?dimensionAtObservation=AllDimensions",
    "imf_ir_flows.json": "https://api.imf.org/external/sdmx/3.0/structure/dataflow/IMF.STA/*/+",
    "worldgovbonds.html": "https://www.worldgovernmentbonds.com/bond-historical-data/indonesia/10-years/",
    "bi_sbn_yield.html": "https://www.bi.go.id/id/statistik/indikator/imbal-hasil-sbn.aspx",
    "seki_index.html": "https://www.bi.go.id/id/statistik/ekonomi-keuangan/seki/Default.aspx",
    "sulni.html": "https://www.bi.go.id/id/statistik/ekonomi-keuangan/sulni/Default.aspx",
}


def fetch(url):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()[:5000]
    except Exception as e:  # noqa: BLE001
        return None, repr(e).encode()


def describe(body):
    wb = xlrd.open_workbook(file_contents=body)
    out = []
    for sh in wb.sheets():
        rows = []
        for r in range(sh.nrows):
            vals = sh.row_values(r)
            labels = [str(v).strip() for v in vals[:4] if isinstance(v, str) and str(v).strip()]
            nums = [v for v in vals if isinstance(v, float)]
            if labels or nums:
                rows.append(f"{r:3d} | {' | '.join(labels)[:120]} | {nums[-3:] if nums else ''}")
        out.append(f"## sheet {sh.name} ({sh.nrows}x{sh.ncols})\n" + "\n".join(rows[:140]))
    return "\n".join(out)


def main(out):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    log = {}
    for n in TABLES:
        st, body = fetch(f"https://www.bi.go.id/SEKI/tabel/TABEL{n}.xls")
        ok = bool(body) and body.startswith(b"\xd0\xcf\x11\xe0")
        log[n] = {"status": st, "excel": ok, "bytes": len(body or b"")}
        if ok:
            try:
                (out / f"TABEL{n}.txt").write_text(describe(body))
            except Exception as e:  # noqa: BLE001
                log[n]["error"] = repr(e)
        print(n, log[n], flush=True)
    for name, url in PAGES.items():
        st, body = fetch(url)
        log[name] = {"status": st, "bytes": len(body or b"")}
        (out / name).write_bytes((body or b"")[:400000])
        print(name, log[name], flush=True)
    (out / "log.json").write_text(json.dumps(log, indent=1))


if __name__ == "__main__":
    main(sys.argv[1])
