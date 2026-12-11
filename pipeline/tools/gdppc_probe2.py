"""Probe (11 Dec 2026), second pass: BPS national GDP per capita, annual, Rp and US$, as published.
The first pass (bps73) found no current national GDP per capita variable in the WebAPI; static tables 1865 and 1866
stop in 2016. This pass reads:
1. WebAPI variable 288 ([Seri 2010] PDRB per kapita, Rp thousand): every row label, looking for a national total row.
2. Static tables 1865 and 1866 (view), raw.
3. BPS's annual GDP press releases ("Ekonomi Indonesia Tahun ... Tumbuh ..."), 2011-2026: the abstract and the PDF text,
   lines that state GDP per capita (PDB per kapita ... Rp ... juta ... US$ ...).

Usage: python pipeline/tools/gdppc_probe2.py OUTDIR    (needs BPS_KEY)
"""
import gzip
import html
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from core import bps  # noqa: E402

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "discovery/bps74")
OUT.mkdir(parents=True, exist_ok=True)
LOG = open(OUT / "log.txt", "w")


def log(*a):
    s = " ".join(str(x) for x in a)
    print(s)
    LOG.write(s + "\n")
    LOG.flush()


log("== 1. var 288")
try:
    meta, recs = bps.var_data(288)
    labs = sorted({x["vervar_label"] for x in recs})
    log("records", len(recs), "years", sorted({x["year"] for x in recs})[:2], sorted({x["year"] for x in recs})[-2:], "unit", (meta or {}).get("var", {}).get("unit"))
    log("row labels", len(labs), labs[:6], labs[-6:])
    log("turvar", sorted({x["turvar_label"] for x in recs}), "periods", sorted({x["turtahun_label"] for x in recs}))
    nat = [x for x in recs if re.search(r"(?i)indonesia|nasional|jumlah|total|34 prov|38 prov", x["vervar_label"])]
    for x in sorted(nat, key=lambda x: (x["vervar_label"], x["year"], x["turvar_label"])):
        log("  ", x["vervar_label"], x["year"], x["turvar_label"], x["turtahun_label"], x["value"])
    (OUT / "var_288.json").write_text(json.dumps({"meta": meta, "records": recs}, ensure_ascii=False, default=str))
except Exception as e:  # noqa: BLE001
    log("var 288 FAIL", str(e)[:200])

log("== 2. static tables")
for tid in (1865, 1866):
    try:
        d = bps.call(f"view/model/statictable/lang/ind/domain/0000/id/{tid}")
        data = d.get("data") or {}
        log(tid, data.get("title"), "updated", data.get("updt_date"))
        t = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " | ", html.unescape(data.get("table") or "")))
        (OUT / f"static_{tid}.txt").write_text(t)
        log("   ", t[:1500])
    except Exception as e:  # noqa: BLE001
        log(tid, "FAIL", str(e)[:200])

log("== 3. annual GDP press releases")
rel = {}
for kw in ("ekonomi indonesia tahun", "pertumbuhan ekonomi indonesia", "produk domestik bruto"):
    try:
        for r in bps.rows(f"list/model/pressrelease/domain/0000/lang/ind/keyword/{kw.replace(' ', '%20')}"):
            t = r.get("title") or ""
            if re.search(r"(?i)ekonomi indonesia (tahun|triwulan iv)|pertumbuhan ekonomi indonesia tahun", t):
                rel[r.get("brs_id")] = r
    except Exception as e:  # noqa: BLE001
        log("list FAIL", kw, str(e)[:200])
log("releases found", len(rel))
PC = re.compile(r"(?i)per\s*kapita")
for r in sorted(rel.values(), key=lambda r: r.get("rl_date") or ""):
    ab = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", html.unescape(r.get("abstract") or "")))
    log("--", r.get("rl_date"), r.get("brs_id"), "|", (r.get("title") or "")[:120])
    for m in re.finditer(r"[^.]*per\s*kapita[^.]*\.", ab, re.I):
        log("   abstract:", m.group(0).strip()[:300])
    url = r.get("pdf")
    if not url:
        log("   no pdf link")
        continue
    try:
        t = bps.pdf_text(bps.download(url))
        with gzip.open(OUT / f"brs_{r.get('brs_id')}.txt.gz", "wt") as f:
            f.write(t)
        lines = t.splitlines()
        hits = [i for i, l in enumerate(lines) if PC.search(l)]
        for i in hits[:6]:
            log("   pdf:", " / ".join(x.strip() for x in lines[max(0, i - 1):i + 2])[:320])
    except Exception as e:  # noqa: BLE001
        log("   pdf FAIL", str(e)[:200])
log("done")
