"""SSKI Table 15 layout across editions: full period headers and the ownership and yield rows, from the current file
and archived edition zips.

  python -I pipeline/tools/sski_probe2.py OUTDIR
"""
import io
import json
import sys
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

import xlrd

UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"}
DOC = "https://www.bi.go.id/{lang}/statistik/ekonomi-keuangan/sski/Documents/{name}"
EDITIONS = ["SSKI_Oktober_2026", "SSKI_Desember_2024", "SSKI_Desember_2022", "SSKI_Desember_2021", "SSKI_Desember_2020", "SSKI_Desember_2019",
            "SSKI_Desember_2018", "SSKI_Desember_2017", "SSKI_Desember_2016", "SSKI_Juni_2016", "SSKI_Februari_2016", "SSKI_Januari_2016"]
KEYS = ("kepemilikan sbn", "institusi negara", "non residen", "10 tahun", "bank indonesia", "asing", "ownership")


def fetch(url):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, b""
    except Exception as e:  # noqa: BLE001
        return None, repr(e).encode()


def cell(v):
    return f"{v:.6g}" if isinstance(v, float) else str(v).strip()[:30]


def table15(body, name):
    out = [f"### {name} ({len(body)} bytes)"]
    try:
        wb = xlrd.open_workbook(file_contents=body)
    except Exception as e:  # noqa: BLE001
        return out + [f"not xls: {e!r}"]
    for sh in wb.sheets():
        out.append(f"## sheet {sh.name} ({sh.nrows}x{sh.ncols})")
        for r in range(min(8, sh.nrows)):
            out.append(f"H{r} | " + " | ".join(cell(v) for v in sh.row_values(r)))
        for r in range(8, sh.nrows):
            vals = sh.row_values(r)
            lab = " ".join(str(v) for v in vals[:4] if isinstance(v, str)).lower()
            if any(k in lab for k in KEYS):
                out.append(f"{r} | " + " | ".join(cell(v) for v in vals))
    return out


def main(out):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    log, text = {}, []
    st, body = fetch(DOC.format(lang="id", name="Tabel_15.xls"))
    log["current"] = {"status": st, "bytes": len(body)}
    if st == 200:
        text += table15(body, "current Tabel_15.xls")
    for ed in EDITIONS:
        got = None
        for lang in ("en", "id"):
            for ext in (".zip", ".rar"):
                st, body = fetch(DOC.format(lang=lang, name=ed + ext))
                if st == 200 and body[:2] == b"PK":
                    got = (lang, ext, body)
                    break
                log[f"{ed}{ext}@{lang}"] = {"status": st, "bytes": len(body), "head": body[:8].hex()}
            if got:
                break
        if not got:
            text.append(f"### {ed}: no zip")
            continue
        z = zipfile.ZipFile(io.BytesIO(got[2]))
        names = z.namelist()
        log[ed] = {"lang": got[0], "files": names[:60]}
        hits = [n for n in names if "15" in n and n.lower().endswith((".xls", ".xlsx"))]
        text.append(f"### {ed}: {len(names)} files, table 15 candidates {hits}")
        for n in hits[:2]:
            text += table15(z.read(n), f"{ed} / {n}")
        print(ed, len(names), hits, flush=True)
    (out / "table15.txt").write_text("\n".join(text))
    (out / "log.json").write_text(json.dumps(log, indent=1))


if __name__ == "__main__":
    main(sys.argv[1])
