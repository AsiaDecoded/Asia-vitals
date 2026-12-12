"""One-off probe for the Korea GDP tab (Korea chat, 12 Dec 2026): KOSIS vs ECOS for BoK national accounts.

Writes JSON/text results to <outdir>. Usage: python -I pipeline/tools/kosis_gdp_probe.py discovery/kr_gdp
"""
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from pipeline.core import ecos  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else "discovery/kr_gdp"
os.makedirs(OUT, exist_ok=True)
UA = {"User-Agent": "Mozilla/5.0 (asia-vitals data pipeline; github.com/AsiaDecoded)"}
RES = {}


def fetch(url, n=4000):
    try:
        req = urllib.request.Request(url, headers=UA)
        with urllib.request.urlopen(req, timeout=40) as r:
            body = r.read()
            return {"status": r.status, "len": len(body), "ctype": r.headers.get("Content-Type"),
                    "head": body[:n].decode("utf-8", "replace")}
    except urllib.error.HTTPError as e:
        return {"status": e.code, "head": e.read()[:n].decode("utf-8", "replace")}
    except Exception as e:  # noqa: BLE001
        return {"error": repr(e)}


def save(name, obj):
    with open(os.path.join(OUT, name), "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)


# ---- KOSIS: access without a key ----
k = {}
k["openapi_guide"] = fetch("https://kosis.kr/openapi/index/index.jsp", 3000)
k["openapi_guide_eng"] = fetch("https://kosis.kr/openapi/eng/index.jsp", 3000)
param = ("https://kosis.kr/openapi/Param/statisticsParameterData.do?method=getList&apiKey={key}"
         "&itmId=ALL&objL1=ALL&objL2=&format=json&jsonVD=Y&prdSe=Q&newEstPrdCnt=4&orgId=301&tblId={tbl}")
for key in ["", "sample", "test"]:
    k[f"param_key_{key or 'none'}"] = fetch(param.format(key=key, tbl="DT_200Y106"), 1500)
k["stathtml_200Y106"] = fetch("https://kosis.kr/statHtml/statHtml.do?orgId=301&tblId=DT_200Y106", 2000)
k["stathtml_eng_200Y106"] = fetch("https://kosis.kr/statHtml/statHtml.do?orgId=301&tblId=DT_200Y106&language=en", 2000)
# Signup pages (foreign membership)
for nm, u in [("join_kr", "https://kosis.kr/oneid/cmmn/login/MemberJoin.do"),
              ("join_eng", "https://kosis.kr/eng/member/memberJoin.do"),
              ("openapi_apply", "https://kosis.kr/openapi/mypage/myAPIKeyInfo.jsp")]:
    r = fetch(u, 20000)
    r["mentions_foreign"] = sorted(set(re.findall(r"[^<>\n]{0,40}(?:외국인|foreign|Foreign)[^<>\n]{0,40}", r.get("head", ""))))[:20]
    r["head"] = r.get("head", "")[:1500]
    k[nm] = r
# Which BoK tables exist on KOSIS (statHtml page title per table id)
tabs = {}
for t in ["DT_200Y101", "DT_200Y102", "DT_200Y103", "DT_200Y104", "DT_200Y105", "DT_200Y106", "DT_200Y107",
          "DT_200Y108", "DT_200Y109", "DT_200Y110", "DT_200Y111", "DT_200Y112", "DT_200Y113", "DT_200Y123",
          "DT_200Y125", "DT_200Y001", "DT_200Y002", "DT_200Y003"]:
    r = fetch(f"https://kosis.kr/statHtml/statHtml.do?orgId=301&tblId={t}", 30000)
    h = r.get("head", "")
    m = re.search(r"<title>(.*?)</title>", h, re.S)
    tabs[t] = {"status": r.get("status"), "error": r.get("error"), "title": m.group(1).strip() if m else None,
               "len": r.get("len")}
    time.sleep(0.5)
k["tables"] = tabs
save("kosis.json", k)

# ---- ECOS: national-accounts tables, items, latest periods, rows ----
e = {"key": "sample" if ecos.KEY == "sample" else "own", "page": ecos.PAGE}
c0 = ecos.CALLS["n"]
try:
    tl = ecos._paged("StatisticTableList", ["200Y"])
except Exception as ex:  # noqa: BLE001
    tl = [{"error": repr(ex)}]
e["table_list_calls"] = ecos.CALLS["n"] - c0
e["tables"] = [{k_: r.get(k_) for k_ in ("STAT_CODE", "STAT_NAME", "CYCLE", "SRCH_YN", "P_STAT_CODE")} for r in tl]
gdp = [r["STAT_CODE"] for r in tl if r.get("SRCH_YN") == "Y" and r.get("STAT_CODE", "").startswith("200Y1")]
det = {}
for t in gdp:
    c0 = ecos.CALLS["n"]
    try:
        its = ecos._paged("StatisticItemList", [t])
    except Exception as ex:  # noqa: BLE001
        det[t] = {"error": repr(ex)}
        continue
    d = {"item_calls": ecos.CALLS["n"] - c0, "n_items": len(its),
         "items": [{k_: r.get(k_) for k_ in ("ITEM_CODE", "ITEM_NAME", "P_ITEM_CODE", "CYCLE", "START_TIME",
                                               "END_TIME", "DATA_CNT", "UNIT_NAME")} for r in its]}
    det[t] = d
    time.sleep(0.2)
e["detail"] = det
# Latest value check: GDP Q, last 4 quarters, original real/nominal and SA real
latest = {}
for t, it in [("200Y106", "1400"), ("200Y105", "1400"), ("200Y108", "10601"), ("200Y104", "1400")]:
    try:
        latest[t] = ecos._paged("StatisticSearch", [t, "Q", "2025Q1", "2026Q4", it])
    except Exception as ex:  # noqa: BLE001
        latest[t] = repr(ex)
e["latest"] = latest
e["total_calls"] = ecos.CALLS["n"]
save("ecos.json", e)
print("done", ecos.CALLS["n"], "ECOS calls")
