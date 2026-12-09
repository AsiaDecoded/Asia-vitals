"""Indonesia macro table, round 2: 10-year government bond yield and monthly reserves.

IMF SDMX 3.0 (MFS_IR interest rates, IL international liquidity, IRFCL reserves template) for IDN from 2025, saved in
full and summarised (one line per series: its dimension values and last observations); stooq's 10-year yield CSV.

  python -I pipeline/tools/macro_probe2.py OUTDIR
"""
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"}
IMF = "https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.STA/{flow}/+/{key}?c[TIME_PERIOD]=ge:2025-01&attributes=none"
PAGES = {
    "imf_mfs_ir.json": IMF.format(flow="MFS_IR", key="IDN.*.M"),
    "imf_il.json": IMF.format(flow="IL", key="IDN.*.M"),
    "imf_il2.json": IMF.format(flow="IL", key="IDN.*.*.M"),
    "imf_irfcl.json": IMF.format(flow="IRFCL", key="IDN.*.*.M"),
    "imf_irfcl2.json": IMF.format(flow="IRFCL", key="IDN.*.M"),
    "imf_mfs_ir_all.json": "https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.STA/MFS_IR/+/IDN?c[TIME_PERIOD]=ge:2026-01",
    "imf_il_all.json": "https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.STA/IL/+/IDN?c[TIME_PERIOD]=ge:2026-01",
    "imf_irfcl_all.json": "https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.STA/IRFCL/+/IDN?c[TIME_PERIOD]=ge:2026-01",
    "stooq_10y_m.csv": "https://stooq.com/q/d/l/?s=10yidy.b&i=m",
    "stooq_10y_d.csv": "https://stooq.com/q/d/l/?s=10yidy.b&i=d",
    "investing.html": "https://www.investing.com/rates-bonds/indonesia-10-year-bond-yield-historical-data",
    "abo.json": "https://asianbondsonline.adb.org/data-portal/get-data.php?economy=ID&indicator=Yld_10yr",
}


def fetch(url):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()[:5000]
    except Exception as e:  # noqa: BLE001
        return None, repr(e).encode()


def summarise(body):
    d = json.loads(body)
    st = d["data"]["structures"][0]
    dims = st["dimensions"].get("series", []) + st["dimensions"].get("observation", [])
    names = [x["id"] for x in dims]
    vals = [x["values"] for x in dims]
    ds = d["data"]["dataSets"][0]
    out = ["dims: " + ", ".join(f"{n}({len(v)})" for n, v in zip(names, vals))]
    series = {}
    if "series" in ds:
        ns = len(st["dimensions"].get("series", []))
        tp = st["dimensions"]["observation"][0]["values"]
        for sk, s in ds["series"].items():
            key = " | ".join(f"{vals[i][int(p)]['id']}" for i, p in enumerate(sk.split(":")))
            nm = " | ".join(str(vals[i][int(p)].get("name", ""))[:60] for i, p in enumerate(sk.split(":")))
            obs = sorted(((tp[int(k)]["id"] if "id" in tp[int(k)] else tp[int(k)].get("value"), v[0]) for k, v in s["observations"].items()))
            series[key] = (nm, obs[-3:])
            del ns
    else:
        t = names.index("TIME_PERIOD")
        for ok, v in ds["observations"].items():
            p = [int(x) for x in ok.split(":")]
            key = " | ".join(vals[i][p[i]]["id"] for i in range(len(p)) if i != t)
            nm = " | ".join(str(vals[i][p[i]].get("name", ""))[:60] for i in range(len(p)) if i != t)
            tv = vals[t][p[t]]
            series.setdefault(key, (nm, []))[1].append((tv.get("id") or tv.get("value"), v[0]))
        series = {k: (n, sorted(o)[-3:]) for k, (n, o) in series.items()}
    for k in sorted(series):
        out.append(f"{k} || {series[k][0]} || {series[k][1]}")
    return "\n".join(out)


def main(out):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    log = {}
    for name, url in PAGES.items():
        st, body = fetch(url)
        log[name] = {"status": st, "bytes": len(body or b"")}
        if name.endswith(".json") and name.startswith("imf") and st == 200:
            try:
                (out / name.replace(".json", ".txt")).write_text(summarise(body))
            except Exception as e:  # noqa: BLE001
                log[name]["error"] = repr(e)
                (out / name).write_bytes(body[:300000])
        else:
            (out / name).write_bytes((body or b"")[:300000])
        print(name, log[name], flush=True)
    (out / "log.json").write_text(json.dumps(log, indent=1))


if __name__ == "__main__":
    main(sys.argv[1])
