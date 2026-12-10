"""Imports by use (consumer goods, raw materials, capital goods): history from BPS's monthly bulletin "Indikator
Ekonomi", table 6.14 (import values by broad economic category, US$ million; about 13-15 months an issue, annual
rows back to 1993), read from the March, June, September and December issues of each year, the first issue online
(January 1999) and the latest. Saves the table page(s) of each issue as
text, the rows it could read as a CSV, and a page image where a row could not be read. Also lists BPS variables and
static tables on imports by use.

  BPS_KEY=... python -I pipeline/tools/imp_use_probe.py OUTDIR
"""
import csv
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from core import bps  # noqa: E402

out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)

for kw in ("penggunaan barang", "barang ekonomi", "barang konsumsi", "barang modal"):
    for model, key in (("var", "var_id"), ("statictable", "table_id")):
        try:
            rs = bps.rows(f"list/model/{model}/domain/0000/lang/ind/keyword/{kw.replace(' ', '%20')}")
            (out / f"list_{model}_{kw.replace(' ', '_')}.json").write_text(json.dumps(rs, ensure_ascii=False, indent=1))
            for r in rs:
                print(model, r.get(key), "|", (r.get("title") or "")[:140], "|", r.get("sub_name") or r.get("subj") or "", flush=True)
        except Exception as e:  # noqa: BLE001
            print(model, kw, "failed", repr(e)[:200], flush=True)

MONTHS = {"januari": 1, "februari": 2, "pebruari": 2, "maret": 3, "april": 4, "mei": 5, "juni": 6, "juli": 7, "agustus": 8,
          "september": 9, "oktober": 10, "november": 11, "nopember": 11, "desember": 12}
NUM = re.compile(r"^\d{1,3}(?:\d{3})*[.,]\d$")


def cells(line):
    """The numbers of a table line: cells are 2+ spaces apart, thousands are spaced ('1 146.1' or '2 166,3')."""
    got = []
    for c in re.split(r"\s{2,}", line.strip()):
        c = c.replace(" ", "")
        if NUM.match(c):
            got.append(float(c.replace(",", ".")))
    if len(got) > 4:      # some issues print a '0.0' filler after each value
        got = [x for x in got if x != 0.0]
    return got


def parse(page):
    """[(year, month or 0 for an annual row, consumer, raw, capital, total, ok)] and the lines that look like rows but
    could not be read."""
    rows, bad, year = [], [], None
    for line in page.split("\n"):
        s = line.strip()
        m = re.match(r"^((?:19|20)\d\d)\b(.*)$", s)
        if m:
            year = int(m.group(1))
            v = cells(m.group(2))
            if len(v) == 4:
                rows.append((year, 0, *v, abs(v[0] + v[1] + v[2] - v[3]) <= 0.25))
            elif m.group(2).strip():
                bad.append(line)
            continue
        w = re.match(r"^([A-Za-z]+)\b(.*)$", s)
        if not w or w.group(1).lower() not in MONTHS:
            continue
        v = cells(w.group(2))
        if len(v) == 4 and year:
            rows.append((year, MONTHS[w.group(1).lower()], *v, abs(v[0] + v[1] + v[2] - v[3]) <= 0.25))
        else:
            bad.append(line)
    return rows, bad


def wanted(title):
    m = re.match(r"(?i)^indikator ekonomi\s+(\w+)\s+((?:19|20)\d\d)\s*$", title)
    if not m or m.group(1).lower() not in MONTHS:
        return None
    mo, y = MONTHS[m.group(1).lower()], int(m.group(2))
    return (y, mo)


pubs = bps.rows("list/model/publication/domain/0000/lang/ind/keyword/indikator%20ekonomi")
issues = {}
for p in pubs:
    k = wanted((p.get("title") or "").strip())
    if k and p.get("pdf"):
        issues.setdefault(k, p)
latest = max(issues)
pick = sorted(k for k in issues if k == latest or k == (1999, 1) or k[1] in (3, 6, 9, 12))
print(len(issues), "issues listed;", len(pick), "to read; latest", latest, flush=True)

allrows = []
for y, mo in pick:
    p, name = issues[(y, mo)], f"ie_{y}_{mo:02d}"
    try:
        b = bps.download(p["pdf"])
        with tempfile.NamedTemporaryFile(suffix=".pdf") as f:
            f.write(b)
            f.flush()
            txt = subprocess.run(["pdftotext", "-layout", f.name, "-"], capture_output=True, check=True).stdout.decode("utf-8", "replace")
            pages = txt.split("\f")
            hits = [i for i, pg in enumerate(pages) if re.search(r"(?i)GOLONGAN\s+BARANG\s+EKONOMI|BROAD\s+ECONOMIC\s+CATEGOR", pg)
                    and not re.search(r"\.{8}", pg) and sum(1 for ln in pg.split("\n") if re.match(r"(?i)^\s*(" + "|".join(MONTHS) + r")\b", ln)) >= 6]
            rows, bad = [], []
            for i in hits:
                r, bd = parse(pages[i])
                rows += r
                bad += bd
            (out / f"{name}.txt").write_text("\f".join(pages[i] for i in hits))
            nbad = len(bad) + sum(1 for r in rows if not r[-1])
            if hits and (nbad or sum(1 for r in rows if r[1]) < 12):
                for i in hits:
                    raw = subprocess.run(["pdftotext", "-raw", "-f", str(i + 1), "-l", str(i + 1), f.name, "-"], capture_output=True, check=True).stdout.decode("utf-8", "replace")
                    (out / f"{name}_p{i + 1}_raw.txt").write_text(raw)
                    subprocess.run(["pdftoppm", "-r", "80", "-gray", "-f", str(i + 1), "-l", str(i + 1), "-png", f.name, str(out / f"{name}_p")], check=True)
        mrows = sorted((r[0], r[1]) for r in rows if r[1])
        print(f"{y}-{mo:02d}", len(b), "bytes; pages", [i + 1 for i in hits], "; monthly rows", len(mrows), mrows[:1], mrows[-1:],
              "; annual rows", sum(1 for r in rows if not r[1]), "; unread", nbad, flush=True)
        allrows += [(f"{y}-{mo:02d}", *r) for r in rows]
    except Exception as e:  # noqa: BLE001
        print(f"{y}-{mo:02d}", "failed", repr(e)[:200], flush=True)

with open(out / "rows.csv", "w", newline="") as f:
    w = csv.writer(f)
    w.writerow(["issue", "year", "month", "consumer", "raw", "capital", "total", "adds_up"])
    w.writerows(allrows)
print(len(allrows), "rows saved", flush=True)
