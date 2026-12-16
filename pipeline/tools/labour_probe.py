"""Probe (16 Dec 2026): BPS WebAPI labour-force (Sakernas) and related variables, for the Indonesia Labour & Income tab.
Lists every variable of the labour subjects and every variable whose title matches labour keywords; for each, saves
its periods, dimensions and the national rows of its two latest years.

Usage: BPS_KEY=... python -I pipeline/tools/labour_probe.py OUTDIR
"""
import json
import re
import sys
import pathlib

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from core import bps  # noqa: E402

out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "discovery/bps79")
out.mkdir(parents=True, exist_ok=True)
LOG = open(out / "log.txt", "w")
KW = re.compile(r"(?i)pengangguran|angkatan kerja|bekerja|penduduk usia kerja|setengah|paruh waktu|setengah penganggur|"
                r"jam kerja|informal|formal|upah|gaji|pendapatan bersih|lapangan pekerjaan|status pekerjaan|"
                r"tenaga kerja|TPAK|TPT|kesempatan kerja|buruh|nilai tukar petani|upah minimum|rasio gini|pengeluaran per kapita")


def log(*a):
    s = " ".join(str(x) for x in a)
    print(s, flush=True)
    LOG.write(s + "\n")
    LOG.flush()


# 1. subjects
subs = bps.rows("list/model/subject/domain/0000")
(out / "subjects.json").write_text(json.dumps(subs, ensure_ascii=False, indent=1))
lab_subs = [s for s in subs if re.search(r"(?i)tenaga kerja|upah|pendapatan|kemiskinan|konsumsi|pengeluaran|ketimpangan|pertanian", s.get("title", ""))]
log("labour-ish subjects", [(s.get("sub_id"), s.get("title")) for s in lab_subs])

# 2. variables: those subjects, plus a keyword pass over every variable
vars_ = {}
for s in lab_subs:
    for v in bps.rows(f"list/model/var/domain/0000/subject/{s['sub_id']}"):
        vars_[v["var_id"]] = v
allv = bps.rows("list/model/var/domain/0000")
for v in allv:
    if KW.search(v.get("title", "")):
        vars_[v["var_id"]] = v
log("variables", len(vars_), "of", len(allv))
(out / "vars.json").write_text(json.dumps(vars_, ensure_ascii=False, indent=1))

# 3. per variable: years, dimensions, national rows of the two latest years
summ = []
for vid in sorted(vars_, key=int):
    v = vars_[vid]
    try:
        yrs = sorted(bps.var_years(vid))
        if not yrs:
            continue
        meta, recs = bps.var_data(vid, years=set(yrs[-2:]))
        nat = [r for r in recs if re.search(r"(?i)indonesia", str(r.get("vervar_label")))] or recs[:60]
        summ.append({"var": vid, "title": v.get("title"), "sub": v.get("sub_name") or v.get("sub_id"), "unit": v.get("unit"),
                     "years": [yrs[0], yrs[-1], len(yrs)],
                     "vervar": [x["label"] for x in (meta or {}).get("vervar", [])][:40],
                     "turvar": [x["label"] for x in (meta or {}).get("turvar", [])][:40],
                     "turtahun": [x["label"] for x in (meta or {}).get("turtahun", [])],
                     "sample": [(r["year"], r["turtahun_label"], r["vervar_label"], r["turvar_label"], r["value"]) for r in nat[:80]]})
        log(vid, yrs[0], "-", yrs[-1], "|", v.get("title"))
    except Exception as e:  # noqa: BLE001
        log(vid, "ERR", str(e)[:120], "|", v.get("title"))
    (out / "summary.json").write_text(json.dumps(summ, ensure_ascii=False, indent=1))
