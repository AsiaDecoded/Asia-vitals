"""Probe (10 Dec 2026), two questions for the Indonesia dashboard:
1. Bank Indonesia SSKI Table 14 (capital market indicators): layout of the period headers and the row "Nilai Neto
   Transaksi Beli Investor Asing" in the current file and in archived edition zips (monthly foreign equity flows).
2. Bank Indonesia's monthly reserves releases: where the "months of imports" figures can be read (infographic PDFs by
   name; the news-release list through SharePoint's REST API).

  python -I pipeline/tools/flow_cover_probe.py OUTDIR
"""
import io
import json
import re
import subprocess
import sys
import tempfile
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path

import xlrd

UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"}
DOC = "https://www.bi.go.id/{lang}/statistik/ekonomi-keuangan/sski/Documents/{name}"
BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"]


def fetch(url, accept=None, timeout=120):
    h = dict(UA)
    if accept:
        h["Accept"] = accept
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=timeout) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, b""
    except Exception as e:  # noqa: BLE001
        return None, repr(e).encode()


def cell(v):
    return f"{v:.6g}" if isinstance(v, float) else str(v).strip()[:28]


def dump14(body, name):
    out = [f"### {name} ({len(body)} bytes)"]
    try:
        wb = xlrd.open_workbook(file_contents=body)
    except Exception as e:  # noqa: BLE001
        return out + [f"not xls: {e!r}"]
    for sh in wb.sheets():
        head = " ".join(str(v) for r in range(min(6, sh.nrows)) for v in sh.row_values(r) if isinstance(v, str)).lower()
        if wb.nsheets > 1 and "pasar modal" not in head and "capital market" not in head:
            continue
        out.append(f"## sheet {sh.name} ({sh.nrows}x{sh.ncols})")
        for r in range(min(9, sh.nrows)):
            out.append(f"H{r} | " + " | ".join(cell(v) for v in sh.row_values(r)))
        for r in range(9, sh.nrows):
            vals = sh.row_values(r)
            lab = " ".join(str(v) for v in vals[:4] if isinstance(v, str)).lower()
            if "investor asing" in lab or "foreign investor" in lab or "neto transaksi" in lab:
                out.append(f"{r} | " + " | ".join(cell(v) for v in vals))
    return out


def part1(out, log):
    text = []
    st, body = fetch(DOC.format(lang="id", name="Tabel_14.xls"))
    log["Tabel_14.xls"] = {"status": st, "bytes": len(body)}
    if st == 200:
        text += dump14(body, "current Tabel_14.xls")
        (out / "Tabel_14.xls").write_bytes(body)
    eds = ["SSKI_November_2026", "SSKI_Oktober_2026"] + [f"SSKI_Desember_{y}" for y in range(2025, 2014, -1)] + ["SSKI_Juni_2022", "SSKI_Juni_2021", "SSKI_Juni_2020"]
    for ed in eds:
        got = None
        for lang in ("id", "en"):
            st, body = fetch(DOC.format(lang=lang, name=ed + ".zip"))
            if st == 200 and body[:2] == b"PK":
                got = body
                break
            log[f"{ed}@{lang}"] = {"status": st, "bytes": len(body), "head": body[:8].hex()}
        if not got:
            text.append(f"### {ed}: no zip")
            continue
        z = zipfile.ZipFile(io.BytesIO(got))
        names = z.namelist()
        text.append(f"### {ed}: files {names[:12]}")
        for n in names:
            if n.lower().endswith((".xls", ".xlsx")):
                text += dump14(z.read(n), f"{ed} / {n}")
        print(ed, names[:3], flush=True)
    (out / "table14.txt").write_text("\n".join(text))


def pdftext(b):
    with tempfile.NamedTemporaryFile(suffix=".pdf") as f:
        f.write(b); f.flush()
        try:
            return subprocess.run(["pdftotext", "-layout", f.name, "-"], capture_output=True, timeout=60).stdout.decode("utf-8", "replace")
        except Exception as e:  # noqa: BLE001
            return f"pdftotext failed: {e!r}"


def part2(out, log):
    text = []
    base = "https://www.bi.go.id/id/edukasi/Documents/"
    for y in range(2026, 2017, -1):
        for m in range(12, 0, -1):
            if (y, m) > (2026, 11):
                continue
            b = BULAN[m - 1]
            hit = None
            for name in (f"Infografis-Cadangan-Devisa-{b}-{y}.pdf", f"Infografis-Cadangan-Devisa-{b}-{y}-.pdf", f"Infografis-Cadev-{b}_{y}.pdf",
                         f"Infografis-Cadev-{b}-{y}.pdf", f"Infografis_Cadangan_Devisa_{b}_{y}.pdf", f"Infografis-Cadangan-Devisa-{b}{y}.pdf"):
                st, body = fetch(base + name, timeout=60)
                if st == 200 and body[:4] == b"%PDF":
                    hit = (name, body)
                    break
            if not hit:
                text.append(f"{y}-{m:02d}: no infographic by the names tried")
                continue
            t = pdftext(hit[1])
            flat = re.sub(r"\s+", " ", t)
            nums = re.findall(r"(\d+[.,]\d+)\s*[Bb]ulan", flat)
            pos = re.findall(r"(\d{2,3}[.,]\d)\s*(?:[Mm]iliar|$)", flat)[:4]
            text.append(f"{y}-{m:02d}: {hit[0]} ({len(hit[1])} bytes, {len(t)} chars) bulan={nums} near-miliar={pos}")
        print("infographics", y, flush=True)
    # the news-release list
    api = ("https://www.bi.go.id/id/publikasi/ruang-media/news-release/_api/web/lists/getbytitle('Pages')/items?"
           + urllib.parse.urlencode({"$select": "Title,FileRef,Created", "$filter": "substringof('Cadangan Devisa',Title)", "$top": "400", "$orderby": "Created desc"}))
    for acc in ("application/json;odata=verbose", "application/json;odata=nometadata"):
        st, body = fetch(api, accept=acc)
        log[f"rest {acc}"] = {"status": st, "bytes": len(body), "head": body[:300].decode("utf-8", "replace")}
        if st == 200 and body[:1] in (b"{", b"["):
            (out / "news_list.json").write_bytes(body)
            try:
                d = json.loads(body)
                items = d.get("d", {}).get("results") or d.get("value") or []
                text.append(f"REST list: {len(items)} items")
                text += [f"  {i.get('Created', '')[:10]} | {i.get('Title')} | {i.get('FileRef')}" for i in items[:400]]
            except Exception as e:  # noqa: BLE001
                text.append(f"REST list not parsed: {e!r}")
            break
    for u in ("https://www.bi.go.id/id/publikasi/ruang-media/news-release/Pages/sp_280426.aspx",
              "https://www.bi.go.id/id/publikasi/ruang-media/news-release/default.aspx"):
        st, body = fetch(u)
        t = body.decode("utf-8", "replace")
        m = re.search(r"setara dengan pembiayaan[^.]{0,200}", t)
        log[u] = {"status": st, "bytes": len(body), "cover": m.group(0) if m else None, "sp_links": sorted(set(re.findall(r"sp_\d+\.aspx", t)))[:40]}
    (out / "cover.txt").write_text("\n".join(text))


def part3(out, log):
    """US 10-year Treasury yield: the Treasury's daily par yield curve CSV by year; the New York Fed target range."""
    text = []
    for y in (2026, 2025, 2005, 1990):
        u = ("https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/"
             f"{y}/all?type=daily_treasury_yield_curve&field_tdr_date_value={y}&page&_format=csv")
        st, body = fetch(u, timeout=90)
        lines = body.decode("utf-8", "replace").splitlines()
        text.append(f"treasury {y}: status {st}, {len(body)} bytes, {len(lines)} lines")
        text += ["   " + ln[:260] for ln in lines[:3] + lines[-2:]]
        if st == 200 and y == 2026:
            (out / "treasury_2026.csv").write_bytes(body)
    for name, u in (("nyfed_effr_json", "https://markets.newyorkfed.org/api/rates/unsecured/effr/search.json?startDate=2026-11-01&endDate=2026-12-10"),
                    ("nyfed_effr_csv_long", "https://markets.newyorkfed.org/api/rates/unsecured/effr/search.csv?startDate=2000-07-03&endDate=2026-12-10")):
        st, body = fetch(u, timeout=90)
        lines = body.decode("utf-8", "replace").splitlines()
        text.append(f"{name}: status {st}, {len(body)} bytes, {len(lines)} lines")
        text += ["   " + ln[:400] for ln in lines[:3] + lines[-2:]]
    (out / "us.txt").write_text("\n".join(text))


def main(out):
    out = Path(out); out.mkdir(parents=True, exist_ok=True)
    log = {}
    for part in (part3, part1, part2):
        try:
            part(out, log)
        except Exception as e:  # noqa: BLE001
            log[part.__name__] = repr(e)
    (out / "log.json").write_text(json.dumps(log, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main(sys.argv[1])
