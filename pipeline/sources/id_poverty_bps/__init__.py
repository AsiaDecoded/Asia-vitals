"""Indonesia poverty line (garis kemiskinan), BPS, rupiah per person per month, as published: urban and rural from
1976, national (urban + rural) where BPS's tables give it. Asked for 9 Dec 2026 (Socioeconomic tab).

BPS WebAPI (key BPS_KEY):
  - Static table 1494 (Jumlah Penduduk Miskin, Persentase Penduduk Miskin dan Garis Kemiskinan, 1970-2017): urban and
    rural lines for each survey year. 1976-1996 on the old standard; BPS revised the standard in December 1998 and
    recalculated 1996, so 1996 appears twice (old, then new). Reference month February, except 1998 (December) and
    March from 2006.
  - Dynamic table 195 (Garis Kemiskinan Menurut Provinsi dan Daerah): row INDONESIA, urban and rural, March and
    September, from March 2013. Where both tables give a period the static table is used; a difference is a warning
    (table 195 repeats the rural figure as the urban one for September 2013).
  - Poverty press releases (Profil Kemiskinan di Indonesia): the national (urban + rural) line, which neither table
    carries, read from each release's abstract ("Garis Kemiskinan pada Maret 2026 tercatat sebesar Rp669.235,00",
    or "naik ... dari Rp... pada September 2025 menjadi Rp... pada Maret 2026"), or from the release's PDF text where
    the abstract does not state it. Kept only where it lies between the rural and urban lines of the same period.
    Abstracts are kept in raw/id/poverty_bps/releases.json.gz, PDF texts in raw/id/poverty_bps/brs/.
Nothing is calculated.
"""
import csv
import gzip
import hashlib
import html
import json
import re

from core import bps
from core.common import DATA, RAW, CheckFailed, read_json, write_long, write_release

NAME = "id_poverty_bps"
DESCRIPTION = "Indonesia poverty line (BPS), rupiah per person per month: urban, rural and national, as published"
OUT = DATA / "id" / "poverty"
RAWDIR = RAW / "id" / "poverty_bps"
SOURCE = "BPS-Statistics Indonesia (WebAPI: static table 1494, dynamic table 195, poverty press releases)"
STATIC = 1494
VAR = 195
MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def intnum(cell):
    """'4 522' / '385.621' / '385 621,00' -> 4522 / 385621; None if not a whole rupiah amount."""
    s = re.sub(r"[,.]\d{1,2}$", "", cell.strip())
    s = re.sub(r"[\s. ]", "", s)
    return int(s) if re.fullmatch(r"\d{3,7}", s) else None


def static_lines():
    """[(date, label, standard, urban, rural)] from static table 1494, in table order."""
    d = bps.call(f"view/model/statictable/domain/0000/lang/ind/id/{STATIC}")["data"]
    t = html.unescape(d["table"])
    RAWDIR.mkdir(parents=True, exist_ok=True)
    with gzip.open(RAWDIR / f"static_{STATIC}.html.gz", "wt", encoding="utf-8") as fh:
        fh.write(t)
    out, seen96 = [], False
    for r in re.findall(r"(?s)<tr[^>]*>(.*?)</tr>", t):
        cells = [re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", c)).strip() for c in re.findall(r"(?s)<t[dh][^>]*>(.*?)</t[dh]>", r)]
        if len(cells) < 3:
            continue
        m = re.search(r"(19|20)\d{2}", cells[0])
        if not m:
            continue
        y = int(m.group(0))
        u, ru = intnum(cells[-2]), intnum(cells[-1])
        if u is None or ru is None:
            continue
        lab = cells[0].lower()
        mon = next((n for k, n in bps.MONTHS_ID.items() if k in lab), None)
        if mon is None:
            mon = 12 if y == 1998 else 3 if y >= 2006 else 2
        std = "old" if y < 1996 or (y == 1996 and not seen96) else "new"
        if y == 1996:
            seen96 = True
        out.append((f"{y}-{mon:02d}-01", cells[0], std, u, ru))
    return out, d.get("updt_date")


def area_of(label):
    s = (label or "").lower()
    k, d = "perkotaan" in s or "kota" in s, "perdesaan" in s or "pedesaan" in s or "desa" in s
    if k and d or "jumlah" in s or "total" in s:
        return "national"
    return "urban" if k else "rural" if d else None


def dynamic_lines():
    """{date: {area: value}} for INDONESIA from dynamic table 195 (March and September rounds)."""
    meta, recs = bps.var_data(VAR)
    ind = [r for r in recs if "indonesia" in (r["vervar_label"] or "").lower()]
    with gzip.open(RAWDIR / f"var_{VAR}_indonesia.json.gz", "wt", encoding="utf-8") as fh:
        json.dump({"meta": meta, "rows": ind}, fh, ensure_ascii=False)
    out, skipped = {}, set()
    for r in ind:
        a = area_of(r["turvar_label"])
        lab = (r["turtahun_label"] or "").lower()
        mon = 3 if "maret" in lab else 9 if "september" in lab else None
        if a is None or mon is None:
            skipped.add(f"{r['turvar_label']} / {r['turtahun_label']}")
            continue
        out.setdefault(f"{r['year']}-{mon:02d}-01", {})[a] = int(round(r["value"]))
    return out, meta, sorted(skipped)


RP = r"Rp\.?\s?(\d{2,3}(?:[.\s]\d{3})+|\d{5,7})(?:,\d{1,2}|,-)?"
MONRE = "(" + "|".join(bps.MONTHS_ID) + ")"


def _read(low, out):
    """National line(s) stated in a release's text (lower case, single spaces), added to out."""
    for m in re.finditer(r"garis kemiskinan pada (?:bulan )?" + MONRE + r" (\d{4})\s*(?:tercatat|adalah)?\s*(?:sebesar )?" + RP.lower(), low):
        out.setdefault(f"{m.group(2)}-{bps.MONTHS_ID[m.group(1)]:02d}-01", int(re.sub(r"\D", "", m.group(3))))
    for m in re.finditer(r"dari " + RP.lower() + r"[^.;]{0,60}?pada (?:bulan )?" + MONRE + r" (\d{4}) menjadi " + RP.lower() + r"[^.;]{0,60}?pada (?:bulan )?" + MONRE + r" (\d{4})", low):
        if "garis kemiskinan" in low[max(0, m.start() - 200): m.start()]:
            out.setdefault(f"{m.group(3)}-{bps.MONTHS_ID[m.group(2)]:02d}-01", int(re.sub(r"\D", "", m.group(1))))
            out.setdefault(f"{m.group(6)}-{bps.MONTHS_ID[m.group(5)]:02d}-01", int(re.sub(r"\D", "", m.group(4))))


def national_lines():
    """{date: value} for the national line, from BPS's poverty press releases: the abstract, or the release's PDF
    text where the abstract does not state the line for the release's own period; and a note."""
    rel = {}
    try:
        for kw in ("miskin", "kemiskinan"):
            for r in bps.rows(f"list/model/pressrelease/domain/0000/lang/ind/keyword/{kw}"):
                if re.search(r"(?i)persentase penduduk miskin|profil kemiskinan di indonesia", r.get("title") or ""):
                    rel[r.get("brs_id")] = r
    except Exception as e:  # noqa: BLE001
        if not rel:
            return {}, f"press release list not read: {str(e)[:120]}"
    # releases before 2020 are not found by keyword: the whole list is walked once, back to 2010, and kept
    oldp = RAWDIR / "releases_old.json.gz"
    walk = ""
    try:
        if oldp.exists():
            older = json.load(gzip.open(oldp, "rt", encoding="utf-8"))
        else:
            older = [r for r in bps.rows("list/model/pressrelease/domain/0000/lang/ind", stop=lambda r: (r.get("rl_date") or "9999") < "2010-01-01")
                     if re.search(r"(?i)persentase penduduk miskin|profil kemiskinan di indonesia", r.get("title") or "")]
            with gzip.open(oldp, "wt", encoding="utf-8") as fh:
                json.dump(older, fh, ensure_ascii=False)
        for r in older:
            rel.setdefault(r.get("brs_id"), r)
    except Exception as e:  # noqa: BLE001
        walk = f"; older releases not read ({str(e)[:100]})"
    (RAWDIR / "brs").mkdir(parents=True, exist_ok=True)
    out, kept, pdfs = {}, [], 0
    for r in sorted(rel.values(), key=lambda r: r.get("rl_date") or "", reverse=True):
        ab = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", html.unescape(r.get("abstract") or "")))
        kept.append({"brs_id": r.get("brs_id"), "rl_date": r.get("rl_date"), "title": r.get("title"), "abstract": ab})
        _read(ab.lower(), out)
        m = re.search(r"(?i)" + MONRE + r"\s+(\d{4})", r.get("title") or "")
        own = f"{m.group(2)}-{bps.MONTHS_ID[m.group(1).lower()]:02d}-01" if m else None
        if own and own not in out and r.get("pdf"):
            path = RAWDIR / "brs" / f"{r.get('brs_id')}.txt.gz"
            try:
                if path.exists():
                    text = gzip.open(path, "rt", encoding="utf-8").read()
                else:
                    text = bps.pdf_text(bps.download(r["pdf"]))
                    with gzip.open(path, "wt", encoding="utf-8") as fh:
                        fh.write(text)
                pdfs += 1
                _read(re.sub(r"\s+", " ", text).lower(), out)
            except Exception:  # noqa: BLE001
                pass
    with gzip.open(RAWDIR / "releases.json.gz", "wt", encoding="utf-8") as fh:
        json.dump({"releases": kept}, fh, ensure_ascii=False)
    return out, f"{len(rel)} poverty releases listed ({pdfs} read from the PDF), national line read for {len(out)} periods" + walk


def update(force=False, **_):
    OUT.mkdir(parents=True, exist_ok=True)
    RAWDIR.mkdir(parents=True, exist_ok=True)
    state = read_json(OUT / "release.json", {}) or {}
    errors, warnings = [], []
    stat, stat_updated = static_lines()
    dyn, meta, skipped = dynamic_lines()
    if not stat:
        errors.append(f"static table {STATIC}: no rows read")
    if not dyn:
        errors.append(f"dynamic table {VAR}: no INDONESIA rows read (labels skipped: {skipped[:6]})")
    if errors:
        raise CheckFailed(errors)
    rows = {}  # (date, standard) -> row
    for date, label, std, u, ru in stat:
        rows[(date, std)] = {"date": date, "standard": std, "national": "", "urban": u, "rural": ru, "table": f"static {STATIC}"}
    for date, v in sorted(dyn.items()):
        k = (date, "new")
        old = rows.get(k)
        if old:  # the static table is used; table 195 only checks it
            for a in ("urban", "rural"):
                if a in v and abs(v[a] - old[a]) > 1:
                    warnings.append(f"{date} {a}: static table {old[a]} used; dynamic table gives {v[a]}")
            continue
        if "urban" not in v or "rural" not in v:
            warnings.append(f"{date}: dynamic table has {sorted(v)} only; left out")
            continue
        rows[k] = {"date": date, "standard": "new", "national": "", "urban": v["urban"], "rural": v["rural"], "table": f"dynamic {VAR}"}
    nat, natnote = national_lines()
    for date, n in sorted(nat.items()):
        r = rows.get((date, "new"))
        if r and r["rural"] <= n <= r["urban"]:
            r["national"] = n
        else:
            warnings.append(f"{date}: national line {n} from a release not used ({'no table row' if not r else 'outside rural-urban'})")
    out = [rows[k] for k in sorted(rows, key=lambda k: (k[0], 0 if k[1] == "old" else 1))]
    years = {r["date"][:4] for r in out}
    for y in ("1976", "1996", "1998", "2010", "2020"):
        if y not in years:
            errors.append(f"no reading for {y}")
    for r in out:
        if not (r["urban"] and r["rural"] and 2000 <= r["rural"] <= r["urban"] <= 5_000_000):
            errors.append(f"{r['date']} {r['standard']}: urban {r['urban']}, rural {r['rural']} out of range or order")
        if r["national"] != "" and not r["rural"] <= r["national"] <= r["urban"]:
            errors.append(f"{r['date']}: national {r['national']} not between rural and urban")
    last = out[-1]
    if state.get("latest") and last["date"] < state["latest"]:
        errors.append(f"latest reading {last['date']} before the stored {state['latest']}")
    if errors:
        raise CheckFailed(errors)
    skipped = [x for x in skipped if "tahunan" not in x.lower()]
    if skipped:
        warnings.append("dynamic table labels not used: " + "; ".join(skipped[:8]))
    fp = hashlib.sha256(json.dumps(out, sort_keys=True).encode()).hexdigest()[:16]
    if state.get("fingerprint") == fp and not force:
        return {"updated": False, "code": state.get("code"), "summary": f"no change (latest {state.get('label')})"}
    with open(OUT / "id_poverty_line.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(["date", "period", "standard", "national", "urban", "rural", "table"])
        for r in out:
            w.writerow([r["date"], f"{MON[int(r['date'][5:7]) - 1]} {r['date'][:4]}", r["standard"], r["national"], r["urban"], r["rural"], r["table"]])
    code = f"P{last['date'][:7]}"
    label = f"{MON[int(last['date'][5:7]) - 1]} {last['date'][:4]}"
    names = {"national": "National (urban + rural)", "urban": "Urban", "rural": "Rural"}
    nlong = write_long(({"country": "ID", "indicator": "poverty_line", "series": f"{a}_{r['standard']}", "label": f"Poverty line, {names[a].lower()}",
                         "measure": "level", "area": a, "freq": "S", "date": r["date"], "value": r[a] if r[a] != "" else None,
                         "unit": "Rp per person per month", "source": SOURCE, "release": code} for r in out for a in names), OUT / "long.csv")
    nat = [r for r in out if r["national"] != ""]
    write_release(OUT, {"code": code, "label": label, "latest": last["date"]}, warnings, len(out),
                  {"fingerprint": fp, "long_rows": nlong, "static_updated": stat_updated, "dynamic_updated": (meta or {}).get("last_update")})
    return {"updated": True, "code": code, "warnings": warnings,
            "summary": f"{out[0]['date']}..{last['date']}, {len(out)} readings; national from {nat[0]['date'] if nat else 'none'}; "
                       f"latest urban {last['urban']}, rural {last['rural']}, national {last['national']}; {natnote}"}
