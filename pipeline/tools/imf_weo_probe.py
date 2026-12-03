"""Prints what the IMF SDMX WEO API returns for the codes the Asia GDP chart needs (probe, log only)."""
import json, urllib.request
B = "https://api.imf.org/external/sdmx/3.0/"
def get(u):
    try:
        req = urllib.request.Request(u, headers={"User-Agent": "asia-vitals", "Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=120) as r:
            return json.loads(r.read())
    except Exception as e:
        return {"error": f"{type(e).__name__}: {e}"}
def summ(d):
    if "error" in d: return d["error"]
    st = d["data"]["structures"][0]; ser = d["data"]["dataSets"][0]["series"]
    dims = st["dimensions"]["series"]; tv = [v["value"] for v in st["dimensions"]["observation"][0]["values"]]
    out = []
    for k, s in ser.items():
        idx = [int(i) for i in k.split(":")]
        lab = ".".join(dims[j]["values"][i]["id"] for j, i in enumerate(idx))
        obs = sorted((tv[int(i)], o[0]) for i, o in s["observations"].items())
        out.append(f"{lab}: n={len(obs)} first={obs[:2]} last={obs[-3:]}")
    return "\n".join(out)
for key in ["JPN+TWN+HKG+CHN+IND+VNM.NGDP_RPCH.A", "G001+W00+WEOWORLD+G110+001.NGDP_RPCH.A", "JPN+TWN.PPPGDP.A", "G001.PPPGDP.A"]:
    print("==", key); print(summ(get(B + "data/dataflow/IMF.RES/WEO/+/" + key)))
cl = get(B + "structure/dataflow/IMF.RES/WEO/+?references=descendants&detail=full")
if "error" in cl: print("structure:", cl["error"])
else:
    for c in cl.get("data", {}).get("codelists", []):
        for code in c.get("codes", []):
            n = json.dumps(code.get("name", code.get("names", "")))
            if "World" in n or "world" in n: print(c["id"], code["id"], n[:80])
