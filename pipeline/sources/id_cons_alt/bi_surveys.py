"""Bank Indonesia survey reports (PDF): Retail Sales Survey (Survei Penjualan Eceran, SPE) and Consumer Survey
(Survei Konsumen, SK). bi.go.id/id/publikasi/laporan/Documents/<SPE|SK>-<Bulan>-<Tahun>.pdf.

SPE: the appendix tables print about 22-34 months; table 1 is the real sales index (IPR, 2010 = 100) and table 2
its y/y growth, both as published. Columns marked * are BI's projection for the latest month and are dropped.
SK: reports up to about 2022 print table 1 (IKK and sub-indices, about 34 months) as text; later reports print the
tables as images, so the month's IKK is read from the report's opening paragraph ("IKK <Bulan> <Tahun> ...
sebesar 119,9"). Later reports win where months overlap.
"""
import re
import subprocess
import tempfile
import urllib.request

MON = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"]
ABBR = {"jan": 1, "feb": 2, "mar": 3, "apr": 4, "mei": 5, "jun": 6, "juni": 6, "jul": 7, "juli": 7, "agt": 8, "ags": 8,
        "agu": 8, "agust": 8, "agst": 8, "agus": 8, "sep": 9, "sept": 9, "okt": 10, "nov": 11, "des": 12}
MON_ID = {m.lower(): i + 1 for i, m in enumerate(MON)}
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36"}
NUM = re.compile(r"\(?-?\d+(?:[.,]\d+)?\)?")


def url(kind, y, m):
    return f"https://www.bi.go.id/id/publikasi/laporan/Documents/{kind}-{MON[m - 1]}-{y}.pdf"


def _get(u):
    return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=90).read()


def fetch_text(kind, y, m):
    """Report text, or None if no report is found. File names vary (SK-Juli-2026.pdf, Survei-Konsumen-Juli-2025.pdf,
    Laporan-Survei-Konsumen-Januari-2025.pdf, Survei_Konsumen_Maret_2025.pdf), so when the usual name fails the
    report's page (Pages/<SK|SPE>-<Bulan>-<Tahun>.aspx) is read for its PDF link. The site answers 200 with an HTML
    page for files it does not have."""
    b = None
    try:
        b = _get(url(kind, y, m))
    except Exception:  # noqa: BLE001
        pass
    if not b or b[:4] != b"%PDF":
        b = None
        try:
            page = _get(f"https://www.bi.go.id/id/publikasi/laporan/Pages/{kind}-{MON[m - 1]}-{y}.aspx").decode("utf-8", "replace")
        except Exception:  # noqa: BLE001
            return None
        links = re.findall(r'href="([^"]*/publikasi/laporan/Documents/[^"]+?\.pdf)"', page, re.I)
        links = [u for u in links if MON[m - 1].lower() in u.lower() and str(y) in u and "infografis" not in u.lower()]
        for u in links:
            u = u if u.startswith("http") else "https://www.bi.go.id" + u
            try:
                c = _get(u.replace(" ", "%20"))
            except Exception:  # noqa: BLE001
                continue
            if c[:4] == b"%PDF":
                b = c
                break
    if not b:
        return None
    with tempfile.NamedTemporaryFile(suffix=".pdf") as f:
        f.write(b); f.flush()
        return subprocess.run(["pdftotext", "-layout", f.name, "-"], capture_output=True, text=True).stdout


def num(tok):
    t = tok.strip()
    neg = t.startswith("(") or t.startswith("-")
    t = t.strip("()-").replace(",", ".")
    try:
        v = float(t)
    except ValueError:
        return None
    return -v if neg else v


def month_header(line):
    """List of (month, projected) if the line is a row of month names, else None."""
    toks = line.split()
    if len(toks) < 6:
        return None
    out, i = [], 0
    while i < len(toks):  # a run of month names; trailing change columns ("Sep-Agt", "(Okt-Sep)") end it
        t = toks[i]
        if t == "*" and out:  # older layouts print the projection mark apart ("Nov *")
            out[-1] = (out[-1][0], True); i += 1
            continue
        # some 2018 reports split letters ("F eb", "S ep t", "Ju n i"): join up to three pieces
        for n in (3, 2, 1):
            w = "".join(toks[i:i + n])
            if w.rstrip("*").lower() in ABBR:
                break
        else:
            break
        out.append((ABBR[w.rstrip("*").lower()], w.endswith("*")))
        i += n
    return out if len(out) >= 6 else None


def years_in(line):
    return [int(y) for y in re.findall(r"\b(20\d\d)\b", line)]


def month_tables(text):
    """Each monthly table as {'dates': [(YYYY-MM, projected)], 'rows': {label: [values]}}."""
    lines = text.splitlines()
    tables = []
    for i, ln in enumerate(lines):
        hdr = month_header(ln)
        if not hdr:
            continue
        ys = []
        for j in range(i - 1, max(-1, i - 5), -1):
            ys = years_in(lines[j])
            if ys:
                break
        if not ys:
            continue
        # years by runs of months: a new year whenever the month does not increase
        y, prev, dates = ys[0], 0, []
        for m, proj in hdr:
            if m <= prev:
                if prev != 12:  # change columns after the table repeat month names ("Okt Nov*")
                    break
                y += 1
            prev = m
            dates.append((f"{y}-{m:02d}", proj))
        rows = {}
        for ln2 in lines[i + 1:i + 40]:
            if month_header(ln2):
                break
            m = re.match(r"\s*(-?\s*[A-Za-z][A-Za-z&/,.()\- ]*?)\s{2,}(\(?-?\d.*)$", ln2)
            if not m:
                continue
            vals = [num(t) for t in NUM.findall(m.group(2))]
            if len(vals) >= len(dates):
                rows[re.sub(r"\s+", " ", m.group(1)).strip(" -")] = vals[:len(dates)]
        if rows:
            tables.append({"dates": dates, "rows": rows})
    return tables


def spe(text):
    """({YYYY-MM: IPR level}, {YYYY-MM: IPR y/y %}) from one SPE report, actual months only."""
    lev, yoy = {}, {}
    tot = lambda t: next((v for k, v in t["rows"].items() if re.sub(r"\s", "", k).upper() == "INDEKSTOTAL"), None)
    tabs = [t for t in month_tables(text) if tot(t)]
    for i, t in enumerate(tabs):
        v = tot(t)
        if min(v) > 30:  # the level table; the next table is its y/y growth
            for (d, proj), x in zip(t["dates"], v):
                if not proj:
                    lev[d] = x
            if i + 1 < len(tabs) and tabs[i + 1]["dates"] == t["dates"]:
                for (d, proj), x in zip(tabs[i + 1]["dates"], tot(tabs[i + 1])):
                    if not proj:
                        yoy[d] = x
            break
    return lev, yoy


def sk(text, y, m):
    """{YYYY-MM: IKK} from one SK report: table 1 where printed as text, plus the opening paragraph's month."""
    out = {}
    for t in month_tables(text):  # table 1 only: its first row is the IKK
        v = t["rows"].get("Indeks Keyakinan Konsumen (IKK)")
        if v:
            out = {d: x for (d, _), x in zip(t["dates"], v)}
            break
    narr = None
    # the opening paragraph sits in a two-column layout that pdftotext interleaves, so anchor on the level clause
    # ("berada pada level optimis (indeks >100) sebesar 119,9"), whose first occurrence is the month's IKK
    flat = re.sub(r"\s+", " ", text[:8000])
    mm = re.search(r"\(indeks\s*[<>]\s*100\)\s*sebesar\s*(\d+[.,]\d)", flat)
    if mm and (MON[m - 1] in flat[:mm.end() + 200] or MON[m - 1].upper() in flat[:400]):
        narr = float(mm.group(1).replace(",", "."))
    k = f"{y}-{m:02d}"
    if narr is not None and k in out and abs(out[k] - narr) > 0.05:
        raise ValueError(f"SK {k}: table {out[k]} vs text {narr}")
    if narr is not None:
        out[k] = narr
    return out
