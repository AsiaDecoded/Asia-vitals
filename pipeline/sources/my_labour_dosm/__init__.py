"""Malaysia labour market, wages and productivity: DOSM files from OpenDOSM's catalogue (no key), as published.

Asked for 16 Dec 2026 (Labour & Income tab, modelled on Singapore's). Discovery: pipeline/tools/dosm_labour_probe.py,
output on the discovery branch under discovery/dosm_labour.

Monthly (Labour Force Survey, '000 persons and %):
  labour/lfs_month.csv (2010-): labour force, employed, unemployed, outside the labour force, participation rate,
    employment-to-population ratio, unemployment rate. lfs_month_sa.csv: the same, seasonally adjusted (no outside LF,
    no EP ratio). lfs_month_status.csv (2016-): employed by status (employer, employee, own account, unpaid family).
    lfs_month_duration.csv (2016-): unemployed, actively unemployed by duration (<3, 3-6, 6-12, >12 months), inactively
    unemployed. lfs_month_youth.csv (2016-): unemployed and unemployment rate aged 15-24 and 15-30.
  labour/formal_wages.csv (2022-): formal-sector employees and median monthly wage (RM), all employees.
Quarterly: lfs_qtr.csv (2010-); lfs_qtr_tru_sex.csv, lfs_qtr_sru_sex.csv (2017-): time-related and skills-related
  underemployment, rate and persons, all; productivity_qtr.csv (2015-): overall (p0) value added per employed person
  and per hour, level and y/y.
Annual: lfs_year.csv (1982-, no 1991 or 1994); wages_age.csv (2010-): median and mean monthly salaries and wages,
  all ages, both sexes; wages_real_state.csv: real median and mean (2010 prices), Malaysia; productivity_annual.csv
  (2015-): overall, level and y/y.
DOSM notes a break in January 2025, when the LFS moved to the 2020 Census population base. Nothing calculated.

Added 16 Dec 2026: labour/lfs_year_sex.csv (participation, employment-to-population ratio and unemployment rate by sex,
annual from 1982) into my_labour_a; labour/formal_wages_percentile.csv (formal-sector monthly wage percentiles P10-P90, RM,
2022-) into my_labour_m (fw_p10..fw_p90); hies/hh_income.csv (mean and median monthly gross household income, RM,
nominal, survey years 1970-; citizens only from 1989; Peninsular Malaysia only in 1970 and 1974) -> my_hh_income.csv.

Output data/my/labour/: my_labour_m.csv, my_labour_q.csv, my_labour_a.csv, my_hh_income.csv, long.csv, release.json, release_row.json.
"""
import csv
import gzip
import hashlib
import json

from core import dosm
from core.common import DATA, RAW, CheckFailed, read_json, write_long, write_release

NAME = "my_labour_dosm"
DESCRIPTION = "Malaysia labour force, unemployment, underemployment, wages and productivity (DOSM, as published)"
OUT = DATA / "my" / "labour"
RAWDIR = RAW / "my" / "labour_dosm"
SOURCE = "Department of Statistics Malaysia"
FILES = {
    "m": "labour/lfs_month.csv", "m_sa": "labour/lfs_month_sa.csv", "m_status": "labour/lfs_month_status.csv",
    "m_dur": "labour/lfs_month_duration.csv", "m_youth": "labour/lfs_month_youth.csv", "m_wage": "labour/formal_wages.csv",
    "q": "labour/lfs_qtr.csv", "q_tru": "labour/lfs_qtr_tru_sex.csv", "q_sru": "labour/lfs_qtr_sru_sex.csv",
    "q_prod": "labour/productivity_qtr.csv",
    "a": "labour/lfs_year.csv", "a_wage": "labour/wages_age.csv", "a_rwage": "labour/wages_real_state.csv",
    "a_prod": "labour/productivity_annual.csv", "a_sex": "labour/lfs_year_sex.csv",
    "m_pct": "labour/formal_wages_percentile.csv", "hh": "hies/hh_income.csv",
}
LFS = ["lf", "lf_employed", "lf_unemployed", "lf_outside", "p_rate", "ep_ratio", "u_rate"]
MCOLS = (["date"] + LFS + ["sa_lf", "sa_employed", "sa_unemployed", "sa_p_rate", "sa_u_rate",
         "emp_employer", "emp_employee", "emp_own_account", "emp_unpaid_family",
         "unemp_active", "unemp_active_3mo", "unemp_active_6mo", "unemp_active_12mo", "unemp_active_long", "unemp_inactive",
         "unemp_15_24", "u_rate_15_24", "unemp_15_30", "u_rate_15_30", "fw_employees", "fw_wage_median"]
         + [f"fw_p{k}" for k in range(10, 100, 10)])
QCOLS = (["date"] + LFS + ["tru_rate", "tru_persons", "sru_rate", "sru_persons",
         "prod_emp", "prod_hour", "prod_emp_yoy", "prod_hour_yoy"])
ACOLS = (["date"] + LFS + ["wage_median", "wage_mean", "wage_median_real", "wage_mean_real",
         "prod_emp", "prod_hour", "prod_emp_yoy", "prod_hour_yoy"]
         + [f"{c}_{x}" for x in ("male", "female") for c in ("p_rate", "ep_ratio", "u_rate")])
HCOLS = ["date", "income_mean", "income_median"]


def mprev(d, n):
    t = int(d[:4]) * 12 + int(d[5:7]) - 1 - n
    return f"{t // 12}-{t % 12 + 1:02d}-01"


def update(force=False, **_):
    OUT.mkdir(parents=True, exist_ok=True)
    state = read_json(OUT / "release.json", {}) or {}
    raw = {k: dosm.raw_csv(p) for k, p in FILES.items()}
    fingerprint = hashlib.sha256(b"".join(raw[k] for k in sorted(raw))).hexdigest()[:16]
    if fingerprint == state.get("fingerprint") and not force:
        return {"updated": False, "code": state.get("code"), "summary": f"no change ({state.get('label')})"}
    t = {k: dosm.rows(v) for k, v in raw.items()}
    n = dosm.num
    M, Q, A = {}, {}, {}

    def put(tab, d, **kv):
        r = tab.setdefault(d, {"date": d})
        r.update({k: v for k, v in kv.items() if v is not None})

    for r in t["m"]:
        put(M, r["date"], **{c: n(r.get(c)) for c in LFS})
    for r in t["m_sa"]:
        put(M, r["date"], sa_lf=n(r.get("lf")), sa_employed=n(r.get("lf_employed")), sa_unemployed=n(r.get("lf_unemployed")),
            sa_p_rate=n(r.get("p_rate")), sa_u_rate=n(r.get("u_rate")))
    for r in t["m_status"]:
        if r.get("variable") == "persons":
            put(M, r["date"], emp_employer=n(r.get("employed_employer")), emp_employee=n(r.get("employed_employee")),
                emp_own_account=n(r.get("employed_own_account")), emp_unpaid_family=n(r.get("employed_unpaid_family")))
    for r in t["m_dur"]:
        put(M, r["date"], **{c.replace("unemployed", "unemp"): n(r.get(c)) for c in
                             ("unemployed_active", "unemployed_active_3mo", "unemployed_active_6mo", "unemployed_active_12mo",
                              "unemployed_active_long", "unemployed_inactive")})
    for r in t["m_youth"]:
        put(M, r["date"], unemp_15_24=n(r.get("unemployed_15_24")), u_rate_15_24=n(r.get("u_rate_15_24")),
            unemp_15_30=n(r.get("unemployed_15_30")), u_rate_15_30=n(r.get("u_rate_15_30")))
    for r in t["m_wage"]:
        if r.get("sex") == "both" and r.get("ethnicity") == "overall" and r.get("age") == "overall":
            put(M, r["date"], fw_employees=n(r.get("employees")), fw_wage_median=n(r.get("wages_median")))
    for r in t["m_pct"]:
        put(M, r["date"], **{f"fw_p{k}": n(r.get(f"p{k}")) for k in range(10, 100, 10)})
    for r in t["a_sex"]:
        if r.get("sex") in ("male", "female"):
            put(A, r["date"], **{f"{c}_{r['sex']}": n(r.get(c)) for c in ("p_rate", "ep_ratio", "u_rate")})
    H = {r["date"]: {"date": r["date"], "income_mean": n(r.get("income_mean")), "income_median": n(r.get("income_median"))}
         for r in t["hh"]}
    for r in t["q"]:
        put(Q, r["date"], **{c: n(r.get(c)) for c in LFS})
    for fk, k in (("q_tru", "tru"), ("q_sru", "sru")):
        for r in t[fk]:
            if r.get("sex") == "overall" and r.get("variable") in ("rate", "persons"):
                put(Q, r["date"], **{f"{k}_{r['variable']}": n(r.get(k))})
    for tab, fk in ((Q, "q_prod"), (A, "a_prod")):
        for r in t[fk]:
            if r.get("sector") != "p0":
                continue
            sfx = "" if r.get("series") == "abs" else "_yoy" if r.get("series") == "growth_yoy" else None
            if sfx is None:
                continue
            put(tab, r["date"], **{f"prod_emp{sfx}": n(r.get("output_employment")), f"prod_hour{sfx}": n(r.get("output_hour"))})
    for r in t["a"]:
        put(A, r["date"], **{c: n(r.get(c)) for c in LFS})
    for r in t["a_wage"]:
        if r.get("sex") == "both" and r.get("age") == "overall":
            put(A, r["date"], wage_median=n(r.get("wages_median")), wage_mean=n(r.get("wages_mean")))
    for r in t["a_rwage"]:
        if r.get("state") == "Malaysia":
            put(A, r["date"], wage_median_real=n(r.get("wages_median_real")), wage_mean_real=n(r.get("wages_mean_real")))

    errors, warnings = [], []
    md = sorted(d for d, r in M.items() if r.get("u_rate") is not None)
    if not md or md[0] != "2010-01-01":
        errors.append(f"monthly LFS starts {md[:1]}")
    if md and md != [mprev(md[-1], k) for k in range(len(md) - 1, -1, -1)]:
        errors.append("gap in the monthly LFS")
    last = md[-1] if md else None
    if last:
        r = M[last]
        for c in ("lf", "lf_employed", "lf_unemployed", "u_rate", "sa_u_rate", "emp_employee"):
            if r.get(c) is None:
                errors.append(f"{last}: {c} missing")
        if state.get("latest") and last < state["latest"]:
            errors.append(f"latest month {last} before the stored {state['latest']}")
    bad = [d for d, r in M.items() if None not in (r.get("lf"), r.get("lf_unemployed"), r.get("u_rate"))
           and r["lf"] and abs(r["lf_unemployed"] / r["lf"] * 100 - r["u_rate"]) > 0.15]
    if len(bad) > 3:
        errors.append(f"unemployment rate differs from unemployed / labour force in {len(bad)} months, e.g. {bad[:3]}")
    stat = [d for d, r in M.items() if None not in (r.get("lf_employed"), r.get("emp_employee"), r.get("emp_own_account"),
                                                   r.get("emp_employer"), r.get("emp_unpaid_family"))
            and abs(r["emp_employer"] + r["emp_employee"] + r["emp_own_account"] + r["emp_unpaid_family"] - r["lf_employed"]) > 1]
    if stat:
        warnings.append(f"employment by status does not add to employed in {len(stat)} months (rounding), e.g. {stat[:3]}")
    ad = sorted(d for d, r in A.items() if r.get("u_rate") is not None)
    if not ad or ad[0] != "1982-01-01":
        errors.append(f"annual LFS starts {ad[:1]}")
    qd = sorted(d for d, r in Q.items() if r.get("u_rate") is not None)
    if not qd or qd[0] != "2010-01-01":
        errors.append(f"quarterly LFS starts {qd[:1]}")
    if not any(r.get("prod_emp_yoy") is not None for r in Q.values()):
        errors.append("quarterly productivity missing")
    if not any(r.get("fw_wage_median") is not None for r in M.values()):
        errors.append("formal-sector median wage missing")
    if not any(r.get("wage_median_real") is not None for r in A.values()):
        errors.append("real wages missing")
    if not any(r.get("p_rate_female") is not None for r in A.values()):
        errors.append("participation by sex missing")
    if not any(r.get("fw_p50") is not None for r in M.values()):
        errors.append("formal-sector wage percentiles missing")
    hd = sorted(d for d, r in H.items() if r["income_mean"] is not None)
    if not hd or hd[0] != "1970-01-01":
        errors.append(f"household income starts {hd[:1]}")
    if errors:
        raise CheckFailed(errors[:25])

    def write(path, cols, tab):
        with open(path, "w", newline="", encoding="utf-8") as fh:
            w = csv.writer(fh, lineterminator="\n")
            w.writerow(cols)
            for d in sorted(tab):
                w.writerow(["" if tab[d].get(c) is None else tab[d][c] for c in cols])
    write(OUT / "my_labour_m.csv", MCOLS, M)
    write(OUT / "my_labour_q.csv", QCOLS, Q)
    write(OUT / "my_labour_a.csv", ACOLS, A)
    write(OUT / "my_hh_income.csv", HCOLS, H)

    code = f"M{last[:7].replace('-', '')}-{fingerprint[:6]}"
    label = f"{last[:7]}"
    units = {"lf": "'000", "lf_employed": "'000", "lf_unemployed": "'000", "lf_outside": "'000"}

    def long_rows():
        for tab, cols, freq in ((M, MCOLS, "M"), (Q, QCOLS, "Q"), (A, ACOLS, "A"), (H, HCOLS, "A")):
            for d in sorted(tab):
                for c in cols[1:]:
                    v = tab[d].get(c)
                    if v is None:
                        continue
                    unit = "%" if ("rate" in c or "ratio" in c or c.endswith("yoy")) else "RM" if ("wage" in c or "income" in c or c.startswith(("prod", "fw_p"))) else units.get(c, "'000")
                    yield {"country": "MY", "indicator": "labour", "series": c, "label": c.replace("_", " "), "measure": c,
                           "area": "national", "freq": freq, "date": d, "value": v, "unit": unit, "source": SOURCE, "release": code}
    nlong = write_long(long_rows(), OUT / "long.csv")
    RAWDIR.mkdir(parents=True, exist_ok=True)
    (RAWDIR / f"{code}.json.gz").write_bytes(gzip.compress(json.dumps({k: v.decode("utf-8-sig") for k, v in raw.items()}).encode()))
    m = dosm.meta("lfs_month")
    write_release(OUT, {"code": code, "label": label, "latest": last, "latest_quarter": qd[-1], "latest_year": ad[-1][:4],
                        "dosm_last_updated": m.get("last_updated"), "dosm_next_update": m.get("next_update"),
                        "table": "OpenDOSM lfs_*, formal_wages, wages_age, wages_real_state, productivity_*"},
                  warnings, len(M) + len(Q) + len(A), {"fingerprint": fingerprint, "long_rows": nlong})
    r = M[last]
    return {"updated": True, "code": code, "warnings": warnings,
            "summary": f"{label}: unemployment {r.get('u_rate')}% ({r.get('sa_u_rate')}% SA), employed {r.get('lf_employed')}k; "
                       f"{len(M)} monthly, {len(Q)} quarterly, {len(A)} annual rows"}
