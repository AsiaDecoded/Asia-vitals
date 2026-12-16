"""MOM files read by sg_labour (her approval, 15 Dec 2026: the pipeline may fetch MOM's StatShare and MOM's statistics
file host so that revisions come in on their own).

  Income statistical tables page (stats.mom.gov.sg/publications/statistical-tables-income/): lists the current links
    to MOM's xlsx files on isomer-user-content.by.gov.sg (the links change with each upload, so they are read from the
    page every run).
  mrsd_16_Total_wage_change.xlsx: total wage change, nominal, %, all industries including employer CPF (row "Total
    (Including Employer CPF)", every sheet: SSIC2000 1998-1999, SSIC2015 2000, SSIC2020 2001-). Only the total is used:
    the industry rows change classification in 2000 and 2001.
  mrsd_50_Res_Ind_income.xlsx, sheet "Incl CPF", block "Total": median gross monthly income from employment including
    employer CPF of full-time employed residents by industry, June, S$.
  StatShare (eservices.mom.gov.sg/statshare/api/public/charts/wage-change-and-bonus-quantum): total wage change
    including employer CPF, overall real (2009-), and nominal by industry (latest two years).

Each reader returns None when the source cannot be read; update() then keeps the copy in this folder and records a
warning.
"""
import io
import json
import re
import time
import urllib.request

PAGE = "https://stats.mom.gov.sg/publications/statistical-tables-income/"
PAGE_JV = "https://stats.mom.gov.sg/publications/statistical-tables-job-vacancy/"
PAGE_HRS = "https://stats.mom.gov.sg/publications/statistical-tables-hours-worked/"
PAGE_EMP = "https://stats.mom.gov.sg/publications/statistical-tables-employment/"
PAGE_RET = "https://stats.mom.gov.sg/publications/statistical-tables-retrenchment/"
PAGE_UR = "https://stats.mom.gov.sg/publications/statistical-tables-unemployment/"
PAGE_LFR = "https://stats.mom.gov.sg/Pages/Labour-Force-In-Singapore-{year}.aspx"
STATSHARE = "https://eservices.mom.gov.sg/statshare/api/public/charts/wage-change-and-bonus-quantum"
UA = {"User-Agent": "Mozilla/5.0 (asia-vitals data pipeline; github.com/AsiaDecoded)"}

# mrsd_50 industry label (code before the name, lower case) -> (sector, part) in sg_labour
MEDIAN_IND = {
    "overall industry": ("tot", ""), "c": ("mfg", ""), "f": ("con", ""), "g-u": ("svc", ""), "g": ("wr", ""), "h": ("ts", ""),
    "i": ("af", ""), "j": ("ic", ""), "k": ("fi", ""), "l": ("re", ""), "m": ("prof", ""), "n": ("adm", ""),
    "o,p": ("csp", "pubedu"), "q": ("csp", "health"), "r": ("csp", "arts"), "s-u": ("csp", "other"),
}
# StatShare industry name (lower case) -> (sector, part)
SS_IND = {
    "manufacturing": ("mfg", ""), "construction": ("con", ""), "wholesale trade": ("wr", "wholesale"),
    "retail trade": ("wr", "retail"), "transport & storage": ("ts", ""), "accommodation": ("af", "accommodation"),
    "food & beverage services": ("af", "fnb"), "information & communications": ("ic", ""),
    "finance & insurance services": ("fi", ""), "real estate services": ("re", ""), "professional services": ("prof", ""),
    "administrative & support services": ("adm", ""), "community, social & personal services": ("csp", ""),
}


def _get(url, tries=3):
    err = None
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            err = e
            time.sleep(3 * (i + 1))
    raise RuntimeError(f"{url}: {err!r}")


def _norm(t):
    return " ".join(str(t or "").replace("\xa0", " ").lower().split())


def links(page=PAGE):
    """{file name: url} of the xlsx files on a MOM statistical tables page (default: income)."""
    html = _get(page).decode("utf-8", "replace")
    out = {}
    for m in re.finditer(r'https://isomer-user-content\.by\.gov\.sg/[^"\'\s<>]+?/([A-Za-z0-9_]+\.(?:xlsx|csv))', html):
        out.setdefault(m.group(1), m.group(0))
    return out


def _book(raw):
    import openpyxl
    return openpyxl.load_workbook(io.BytesIO(raw), data_only=True, read_only=True)


def total_wage(raw):
    """{year: nominal total wage change incl. employer CPF} from mrsd_16_Total_wage_change.xlsx."""
    out = {}
    for ws in _book(raw).worksheets:
        years = None
        for row in ws.iter_rows(values_only=True):
            cells = list(row)
            ys = [c for c in cells[1:] if isinstance(c, (int, float)) and 1990 <= c <= 2100 and float(c).is_integer()]
            if years is None and _norm(cells[0]).startswith("industry") and ys:
                years = {i: int(c) for i, c in enumerate(cells) if i and isinstance(c, (int, float)) and 1990 <= c <= 2100}
                continue
            if years and _norm(cells[0]).startswith("total (including employer cpf)"):
                for i, y in years.items():
                    v = cells[i] if i < len(cells) else None
                    if isinstance(v, (int, float)):
                        out[y] = float(v)
                break
    return out


# mrsd_16 SSIC2020 sheet row (lower case, single spaces) -> sector key; the industry rows exclude employer CPF
WAGE16 = {
    "total (excluding employer cpf)": "tot", "manufacturing": "mfg", "construction": "con", "services": "svc",
    "wholesale trade": "wt", "retail trade": "rt", "transportation and storage": "ts", "accommodation": "acc",
    "food & beverage services": "fnb", "information and communications": "ic", "financial and insurance services": "fi",
    "real estate services": "re", "professional services": "prof", "administrative and support services": "adm",
    "community,social and personal services": "csp", "community, social and personal services": "csp",
}


def industry_wage(raw):
    """[(year, sector, value)]: total wage change excluding employer CPF, overall and by industry (SSIC 2020 sheet,
    2001-), from mrsd_16_Total_wage_change.xlsx."""
    book = _book(raw)
    ws = next((w for w in book.worksheets if "2020" in w.title), None)
    if ws is None:
        return []
    years, out = None, []
    for row in ws.iter_rows(values_only=True):
        cells = list(row)
        if years is None:
            if _norm(cells[0]).startswith("industry"):
                years = {i: int(c) for i, c in enumerate(cells) if isinstance(c, (int, float)) and 1990 <= c <= 2100}
            continue
        k = WAGE16.get(_norm(cells[0]))
        if not k:
            continue
        for i, y in years.items():
            v = cells[i] if i < len(cells) else None
            if isinstance(v, (int, float)):
                out.append((y, k, float(v)))
    return out


def median_income(raw, sheet="Incl CPF"):
    """[(year, sector, part, value)] from mrsd_50_Res_Ind_income.xlsx, sheet "Incl CPF" (or "Excl CPF"), block "Total"."""
    ws = _book(raw)[sheet]
    years, block, out = None, None, []
    for row in ws.iter_rows(values_only=True):
        cells = list(row)
        if years is None:
            ys = {i: int(c) for i, c in enumerate(cells) if isinstance(c, (int, float)) and 1990 <= c <= 2100}
            if len(ys) > 5:
                years = ys
            continue
        if cells and cells[0] not in (None, ""):
            block = _norm(cells[0])
        if block != "total":
            if out:
                break
            continue
        label = _norm(cells[1] if len(cells) > 1 else "")
        key = label if label == "overall industry" else label.split(" ")[0]
        m = MEDIAN_IND.get(key)
        if not m:
            continue
        for i, y in years.items():
            v = cells[i] if i < len(cells) else None
            if isinstance(v, (int, float)):
                out.append((y, m[0], m[1], float(v)))
    return out


def statshare():
    """(real total {year: %}, nominal by industry {((sector, part), year): %}) from MOM StatShare."""
    d = json.loads(_get(STATSHARE).decode("utf-8"))["data"]
    real, ind = {}, {}
    for r in d:
        if r.get("indicator") != "Wage Change" or r.get("wageType") != "Total":
            continue
        try:
            y, v = int(r["period"]), float(r["value"])
        except (KeyError, TypeError, ValueError):
            continue
        if r.get("breakdown") == "Overall" and r.get("measurement") == "Real":
            real[y] = v
        elif r.get("breakdown") == "Industry" and r.get("measurement") == "Nominal":
            m = SS_IND.get(_norm(r.get("industry")))
            if m:
                ind[(m, y)] = v
    return real, ind


def statshare_real_ind():
    """{(sector, part), year): %} real total wage change by industry from MOM StatShare, if it publishes one; logs the
    measurement/breakdown/wage-type combinations it has."""
    d = json.loads(_get(STATSHARE).decode("utf-8"))["data"]
    combos, out = {}, {}
    for r in d:
        c = (r.get("indicator"), r.get("breakdown"), r.get("measurement"), r.get("wageType"))
        try:
            y = int(r["period"])
        except (KeyError, TypeError, ValueError):
            continue
        lo, hi = combos.get(c, (y, y)); combos[c] = (min(lo, y), max(hi, y))
        if c == ("Wage Change", "Industry", "Real", "Total"):
            m = SS_IND.get(_norm(r.get("industry")))
            try:
                v = float(r["value"])
            except (KeyError, TypeError, ValueError):
                continue
            if m:
                out[(m, y)] = v
    print("StatShare series:", "; ".join(f"{'/'.join(str(x) for x in c)} {a}-{b}" for c, (a, b) in sorted(combos.items(), key=str)))
    return out


def paid_hours(raw):
    """{date: hours} average weekly total paid hours worked per employee, all industries ("TOTAL" row), quarterly (date =
    first month of the quarter), from mrsd_22: one sheet per SSIC edition, years across with Mar/Jun/Sep/Dec columns."""
    qmon = {"mar": 1, "jun": 4, "sep": 7, "dec": 10}
    out = {}
    for ws in _book(raw).worksheets:
        if ws.title.lower().startswith("contents"):
            continue
        cols = None
        for row in ws.iter_rows(values_only=True):
            cells = list(row)
            if cols is None and any(isinstance(c, int) and 1990 <= c <= 2100 for c in cells) and any(str(c).strip().lower() in qmon for c in cells):
                y, cols = None, {}
                for i, c in enumerate(cells):
                    if isinstance(c, int) and 1990 <= c <= 2100:
                        y = c
                    elif y and str(c).strip().lower() in qmon:
                        cols[i] = f"{y}-{qmon[str(c).strip().lower()]:02d}-01"
                continue
            if cols and any(str(c).strip().upper() == "TOTAL" for c in cells[:3]):
                for i, d in cols.items():
                    v = cells[i] if i < len(cells) else None
                    if isinstance(v, (int, float)):
                        out[d] = float(v)
                break
    return out


def monthly_ur(raw):
    """[(series, date, value)] unemployment rate, monthly, seasonally adjusted, from mrsd_82_monthly_sa_ur_line.csv:
    overall (urm_tot), residents (urm_res) and citizens (urm_cit), %."""
    import csv as _csv
    cols = {"seasonally_adjusted_overall_unemployment_rate": "urm_tot", "seasonally_adjusted_resident_unemployment_rate": "urm_res",
            "seasonally_adjusted_citizen_unemployment_rate": "urm_cit"}
    out = []
    for r in _csv.DictReader(io.StringIO(raw.decode("utf-8-sig", "replace"))):
        m = str(r.get("month") or "").strip()
        if not re.fullmatch(r"\d{4}-\d{2}", m):
            continue
        for c, k in cols.items():
            try:
                out.append((k, m + "-01", float(r[c])))
            except (KeyError, TypeError, ValueError):
                continue
    return out


def ltu_rate(raw):
    """{year: rate} resident long-term unemployment rate (at least 25 weeks), annual average, %, from mrsd_31_Res_LTU.xlsx
    (first sheet: years across, row "Rate (%)")."""
    ws = _book(raw).worksheets[0]
    years, out = None, {}
    for row in ws.iter_rows(values_only=True):
        cells = list(row)
        ys = {i: int(c) for i, c in enumerate(cells) if isinstance(c, (int, float)) and 1990 <= c <= 2100}
        if len(ys) > 5:
            years = ys
            continue
        if years and _norm(cells[0]).startswith("rate"):
            for i, y in years.items():
                v = cells[i] if i < len(cells) else None
                if isinstance(v, (int, float)):
                    out[y] = float(v)
    return out


def underemployment(raw):
    """{year: rate} resident time-related under-employment rate, June, % of employed residents, from the Labour Force in
    Singapore report, Section E, table E12 (years down, Total rate in the third column)."""
    for ws in _book(raw).worksheets:
        rows = [list(r) for r in ws.iter_rows(values_only=True)]
        head = " ".join(str(x) for r in rows[:6] for x in r if x).lower()
        if "time-related under-employed" not in head or "by sex" not in head:
            continue
        out = {}
        for r in rows:
            if r and isinstance(r[0], (int, float)) and 1990 <= r[0] <= 2100 and len(r) > 2 and isinstance(r[2], (int, float)):
                out[int(r[0])] = float(r[2])
        return out
    return {}


def emp_by_residence(raw):
    """{"emp_res_a": {year: '000}, "emp_nres_a": {...}} annual employment change, residents and non-residents (incl.
    migrant domestic workers), from mrsd_39's "Overall" block (years across)."""
    ws = _book(raw).worksheets[0]
    years, block, out = None, None, {"emp_res_a": {}, "emp_nres_a": {}}
    for row in ws.iter_rows(values_only=True):
        cells = list(row)
        ys = {i: int(c) for i, c in enumerate(cells) if isinstance(c, (int, float)) and 1990 <= c <= 2100}
        if years is None and len(ys) > 5:
            years = ys
            continue
        lab = _norm(cells[0] if cells else "")
        if years and lab and all(c is None for c in cells[1:]):
            block = lab
            continue
        if block != "overall":
            continue
        key = {"resident": "emp_res_a", "non-resident": "emp_nres_a"}.get(lab)
        if key:
            for i, y in years.items():
                v = cells[i] if i < len(cells) else None
                if isinstance(v, (int, float)):
                    out[key][y] = float(v)
    return out


def retrench_by_residence(raw):
    """{"ret_<tot|res|nres>_<n|i>": {year: value}} retrenched employees by residential status, annual: number (sheet
    "Number") and incidence per 1,000 employees (sheet "Incidence"), from mrsd_71 (years down; columns TOTAL, RESIDENT,
    NON-RESIDENT under a "YEAR" header)."""
    out = {}
    for ws in _book(raw).worksheets:
        suf = {"number": "n", "incidence": "i"}.get(ws.title.strip().lower())
        if not suf:
            continue
        cols = None
        for row in ws.iter_rows(values_only=True):
            cells = list(row)
            labs = [_norm(c) for c in cells]
            if cols is None and "year" in labs:
                cols = {i: {"total": "tot", "resident": "res", "non-resident": "nres"}[l] for i, l in enumerate(labs) if l in ("total", "resident", "non-resident")}
                continue
            if cols and cells and isinstance(cells[0], (int, float)) and 1990 <= cells[0] <= 2100:
                for i, k in cols.items():
                    v = cells[i] if i < len(cells) else None
                    if isinstance(v, (int, float)):
                        out.setdefault(f"ret_{k}_{suf}", {})[int(cells[0])] = float(v)
    return out


def income_pct(raw):
    """{"inc_p50_lv": {year: S$}, "inc_p20_lv": {...}} gross monthly income from employment incl. employer CPF of
    full-time employed residents, June, at the median and 20th percentile (mrsd_43, sheet "Res_income_incpf", block
    "Level (Dollars)"; years down, median in column 2, P20 in column 3). A year marked "a" (e.g. 2007a, a new basis)
    replaces the year's first row. The table's change blocks are multi-year averages only (e.g. 2015-2025)."""
    wb = _book(raw)
    ws = next((w for w in wb.worksheets if "incpf" in w.title.lower() and "exc" not in w.title.lower()), wb.worksheets[0])
    out, block = {}, None
    for row in ws.iter_rows(values_only=True):
        cells = list(row) + [None, None, None]
        if cells[0] is None and isinstance(cells[1], str) and cells[1].strip():
            block = _norm(cells[1])
            continue
        if not block or not block.startswith("level"):
            continue
        y0 = cells[0]
        if isinstance(y0, str) and re.fullmatch(r"\d{4}a", y0.strip()):
            y0 = int(y0.strip()[:4])
        if not isinstance(y0, (int, float)) or not 1990 <= y0 <= 2100:
            continue
        for col, p in ((1, "p50"), (2, "p20")):
            if isinstance(cells[col], (int, float)):
                out.setdefault(f"inc_{p}_lv", {})[int(y0)] = float(cells[col])
    return out


def median_all(raw):
    """{year: S$} median gross monthly income from employment incl. employer CPF of all employed residents (full-time
    and part-time), June, from mrsd_32 (first sheet; years down, "Including Employer CPF" block: Total, Full-Time,
    Part-Time; the total is column 2). Years marked n.a. (2000, 2005) are skipped."""
    ws = _book(raw).worksheets[0]
    out = {}
    for row in ws.iter_rows(values_only=True):
        cells = list(row) + [None, None]
        y0 = cells[0]
        if isinstance(y0, str) and re.fullmatch(r"\d{4}\w?", y0.strip()):
            y0 = int(y0.strip()[:4])
        if isinstance(y0, (int, float)) and 1990 <= y0 <= 2100 and isinstance(cells[1], (int, float)):
            out[int(y0)] = float(cells[1])
    return out


def emp_rate(raw):
    """{key: {year: %}} resident employment rate by age, June, from mrsd_30 (first sheet, years across; the first block,
    before "Male", is both sexes): total (15+), 25-64, 15-24, 25-54, 55-64, 65+."""
    ws = _book(raw).worksheets[0]
    keys = {"total": "er_tot", "25 to 64": "er_2564", "15 to 24": "er_1524", "25 to 54": "er_2554", "55 to 64": "er_5564", "65 & over": "er_65"}
    years, out = None, {}
    for row in ws.iter_rows(values_only=True):
        cells = list(row)
        ys = {i: int(c) for i, c in enumerate(cells) if isinstance(c, (int, float)) and 1990 <= c <= 2100}
        if years is None and len(ys) > 5:
            years = ys
            continue
        lab = _norm(cells[0] if cells else "")
        if years and lab == "male":
            break
        k = keys.get(lab)
        if years and k:
            for i, y in years.items():
                v = cells[i] if i < len(cells) else None
                if isinstance(v, (int, float)):
                    out.setdefault(k, {})[y] = float(v)
    return out


def _unused_dump(raw, n=40):
    """First rows of every sheet, for a first look at a file's layout (printed to the run log)."""
    out = []
    for ws in _book(raw).worksheets:
        out.append(f"== sheet {ws.title}")
        for i, row in enumerate(ws.iter_rows(values_only=True)):
            if i >= n:
                break
            if any(c is not None for c in row):
                out.append(repr([c for c in row][:14]))
    return "\n".join(out)


def vu_ratio(raw):
    """[(date, value)] job vacancy to unemployed person ratio, seasonally adjusted, from mrsd_36_JVUEMP.xlsx: quarterly
    (date = first month of the quarter) and annual averages (series vu_a, date YYYY-01-01)."""
    ws = _book(raw).worksheets[0]
    years, out = None, []
    qmon = {"march": 1, "june": 4, "september": 7, "december": 10}
    for row in ws.iter_rows(values_only=True):
        cells = list(row)
        ys = {i: int(c) for i, c in enumerate(cells) if isinstance(c, (int, float)) and 1990 <= c <= 2100}
        if years is None and len(ys) > 5:
            years = ys
            continue
        if not years:
            continue
        lab = _norm(cells[1] if len(cells) > 1 else "") or _norm(cells[0])
        if lab not in qmon and lab != "annual average":
            continue
        for i, y in years.items():
            v = cells[i] if i < len(cells) else None
            if isinstance(v, (int, float)):
                out.append(("vu_a" if lab == "annual average" else "vu", f"{y}-01-01" if lab == "annual average" else f"{y}-{qmon[lab]:02d}-01", float(v)))
    return out
