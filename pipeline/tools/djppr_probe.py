"""DJPPR (Ministry of Finance debt office): daily benchmark quotations (10-year yield) and SBN ownership files.

Reads the site's page API for the two listing pages, saves the JSON, lists every attachment (title, description,
media id), downloads a sample of the files and describes them (type, sheets and first rows for Excel; the raw file
for PDFs, to be read with pdftotext).

  python -I pipeline/tools/djppr_probe.py OUTDIR
"""
import io
import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36", "Accept": "application/json, */*"}
API = "https://api-djppr.kemenkeu.go.id/web/api/v1/"
PAGES = ["daftarkuotasihargasbnseribenchmarkmingguan", "kepemilikansbndomestikyangdapatdiperdagangkan",
         "kepemilikansbnrupiahyangdapatdiperdagangkanolehnonresiden", "perdaganganondomestikseribenchmark", "posisisbn"]
GUID = re.compile(r"[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}")


def fetch(url):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180) as r:
            return r.status, r.read(), dict(r.headers)
    except urllib.error.HTTPError as e:
        return e.code, e.read()[:2000], {}
    except Exception as e:  # noqa: BLE001
        return None, repr(e).encode(), {}


def walk(o, path=""):
    """Every string in a JSON value, with its key path."""
    if isinstance(o, dict):
        for k, v in o.items():
            yield from walk(v, f"{path}.{k}")
    elif isinstance(o, list):
        for i, v in enumerate(o):
            yield from walk(v, f"{path}[{i}]")
    elif isinstance(o, str):
        yield path, o


def describe(body, name):
    out = [f"### {name}: {len(body)} bytes, head {body[:8]!r}"]
    if body[:4] == b"%PDF":
        return out + ["pdf"], "pdf"
    try:
        if body[:2] == b"PK":
            import openpyxl  # noqa: PLC0415
            wb = openpyxl.load_workbook(io.BytesIO(body), read_only=True, data_only=True)
            for ws in wb.worksheets[:12]:
                out.append(f"## sheet {ws.title} ({ws.max_row}x{ws.max_column})")
                for i, r in enumerate(ws.iter_rows(values_only=True, max_row=14)):
                    out.append(f"{i} | " + " | ".join("" if v is None else str(v)[:22] for v in r[:16]))
            out.append(f"sheets: {[w.title for w in wb.worksheets]}")
            return out, "xlsx"
        if body[:4] == b"\xd0\xcf\x11\xe0":
            import xlrd  # noqa: PLC0415
            wb = xlrd.open_workbook(file_contents=body)
            for sh in wb.sheets()[:12]:
                out.append(f"## sheet {sh.name} ({sh.nrows}x{sh.ncols})")
                for i in range(min(14, sh.nrows)):
                    out.append(f"{i} | " + " | ".join(str(v)[:22] for v in sh.row_values(i)[:16]))
            out.append(f"sheets: {wb.sheet_names()}")
            return out, "xls"
    except Exception as e:  # noqa: BLE001
        out.append(f"error {e!r}")
    return out + [body[:300].decode("utf-8", "replace")], "other"


SAMPLE = {"quote_2026": "6CA1AC3A-5295-4C32-AFC0-485B196F4584", "quote_2025": "6AFE5AF2-CD9C-406C-8D0F-9DBCD6DF1830",
          "quote_2024": "365E46F3-1E88-4BBF-8FE1-751C9F76A830", "quote_2019": "84D2E746-5192-49B5-BEB5-AA5BEDFE01FB",
          "quote_2016": "510A426F-8734-4F59-8C52-A55CF116E362", "quote_2010_15": "05F00F8F-9246-48F8-BB49-FE32E16A4382",
          "quote_2007_09": "B36AFA5C-3BDA-4E07-8C1A-81AB29F1C507", "own_2024": "B2E477EE-E69E-4B94-A643-E31D928EE80A",
          "own_2020": "BB865060-7790-46A6-AC04-2AB6B0DDBD88", "own_2016": "A7B36C6B-355F-4B29-AE2D-928FEB9CED18",
          "own_2025_dec": "2CF5C29C-969A-414E-A54F-9FD03174AAEA", "own_2025_jan": "863CD8EA-3EA2-4FFF-8C76-973A576F4B87"}


def main(out):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    text, log = [], {}
    for name, g in SAMPLE.items():
        st, body, hd = fetch(API + "media/" + g)
        desc, kind = describe(body, f"{name} / {g} ({hd.get('Content-Type')}, {hd.get('Content-Disposition')})")
        text += desc
        log[name] = {"status": st, "bytes": len(body), "kind": kind}
        if kind == "pdf" and len(body) < 4_000_000:
            (out / f"{name}.pdf").write_bytes(body)
        if kind in ("xlsx", "xls"):
            try:
                if kind == "xlsx":
                    import openpyxl  # noqa: PLC0415
                    wb = openpyxl.load_workbook(io.BytesIO(body), read_only=True, data_only=True)
                    for ws in wb.worksheets[:6]:
                        rows = list(ws.iter_rows(values_only=True))
                        text.append(f"## {name} sheet {ws.title}: {len(rows)} rows; last rows:")
                        for r in rows[-4:]:
                            text.append(" | ".join("" if v is None else str(v)[:22] for v in r[:20]))
                        for i, r in enumerate(rows[14:40]):
                            text.append(f"{i + 14} | " + " | ".join("" if v is None else str(v)[:22] for v in r[:20]))
            except Exception as e:  # noqa: BLE001
                text.append(f"error {e!r}")
        print(name, log[name], flush=True)
    (out / "djppr2.txt").write_text("\n".join(text))
    (out / "log.json").write_text(json.dumps(log, indent=1))


def main_pages(out):

    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    log, text = {}, []
    for slug in PAGES:
        st, body, _ = fetch(API + "page?url=" + slug)
        log[slug] = {"status": st, "bytes": len(body)}
        (out / f"page_{slug}.json").write_bytes(body[:3_000_000])
        try:
            d = json.loads(body)
        except Exception as e:  # noqa: BLE001
            text.append(f"# {slug}: not JSON ({e!r})")
            continue
        content = d.get("Data", {}).get("PageContentLive") or ""
        try:
            content = json.loads(content) if isinstance(content, str) else content
        except Exception:  # noqa: BLE001
            pass
        items, last = [], []
        for path, s in walk(content):
            if GUID.search(s) and "media" in s:
                items.append((GUID.search(s).group(0), " / ".join(x for x in last[-3:])))
                last = []
            elif 0 < len(s) < 160 and not s.startswith(("http", "{", "<")):
                last.append(s.strip())
        text.append(f"# {slug}: title {d.get('Data', {}).get('Title')!r}, {len(items)} files")
        text += [f"{g} | {t}" for g, t in items]
        log[slug]["files"] = len(items)
        # sample: the first three files (newest), the middle one and the last two (oldest)
        pick = items[:3] + items[len(items) // 2:len(items) // 2 + 1] + items[-2:]
        for g, t in dict.fromkeys(pick):
            st2, b2, hd = fetch(API + "media/" + g)
            desc, kind = describe(b2, f"{slug} / {t} / {g} ({hd.get('Content-Type')}, {hd.get('Content-Disposition')})")
            text += desc
            if kind == "pdf" and len(b2) < 3_000_000:
                (out / f"{g}.pdf").write_bytes(b2)
        print(slug, log[slug], flush=True)
    (out / "djppr.txt").write_text("\n".join(text))
    (out / "log.json").write_text(json.dumps(log, indent=1))


if __name__ == "__main__":
    main(sys.argv[1])
