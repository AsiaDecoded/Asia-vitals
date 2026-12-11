"""Indonesia GDP per capita, annual, BPS-Statistics Indonesia, as published (nothing calculated).

  Rp: WebAPI variable 288, "[Seri 2010] Produk Domestik Regional Bruto Per Kapita", row INDONESIA (the national total
      the table carries beside the provinces), Rp thousand, at current prices (Harga Berlaku) and 2010 prices (Harga
      Konstan 2010), from 2010. BPS's annual GDP press release states the same figure in Rp million (2025: Rp83,747.73
      thousand; the release: Rp83.7 million).
  US$: table 7 (PDB Per Kapita Indonesia) of BPS's annual GDP press release each February ("Ekonomi Indonesia Tahun ...
      Tumbuh ..." / "... Triwulan IV ..."): current-price GDP per capita in US$ for the latest three years; the newest
      release gives each year's figure. Releases from Feb 2020 are found by keyword; Feb 2017 to Feb 2019 by release id. US$ from 2014.
      Release texts kept in raw/id/gdp_pc/ so later runs download only new releases.

Writes data/id/gdp/id_gdp_pc.csv (year, rp_current, rp_constant, usd, usd_release) and data/id/gdp_pc/long.csv,
release.json, release_row.json (code P<latest year>-<hash>).
Discovery: discovery/bps73 and bps74 (11 Dec 2026). Released with the annual GDP release in early February.
"""
import csv
import gzip
import hashlib
import html
import json
import re

from core import bps
from core.common import DATA, RAW, CheckFailed, read_json, write_long, write_release

NAME = "id_gdp_pc"
DESCRIPTION = "Indonesia GDP per capita, annual (BPS): Rp thousand at current and 2010 prices, US$ from the annual GDP release"
OUT = DATA / "id" / "gdp_pc"
CSV = DATA / "id" / "gdp" / "id_gdp_pc.csv"
RAWDIR = RAW / "id" / "gdp_pc"
SOURCE = "BPS-Statistics Indonesia (WebAPI variable 288; annual GDP press release, table 7)"
VAR = 288
TITLE = re.compile(r"(?i)ekonomi indonesia (tahun|triwulan iv|20\d\d )|pertumbuhan ekonomi indonesia (tahun|triwulan iv)")


def _num(tok):
    return float(re.sub(r"[.\s]", "", tok).replace(",", "."))


def rp_rows():
    """{year: {'rp_current': v, 'rp_constant': v}} from variable 288, row INDONESIA."""
    meta, recs = bps.var_data(VAR)
    out = {}
    for x in recs:
        if x["vervar_label"].strip().upper() != "INDONESIA" or x["turtahun_label"].strip().lower() not in ("tahun", "tahunan"):
            continue
        k = "rp_current" if "berlaku" in x["turvar_label"].lower() else "rp_constant" if "konstan" in x["turvar_label"].lower() else None
        if k:
            out.setdefault(x["year"], {})[k] = x["value"]
    return out, meta


def usd_table(text):
    """{year: usd} from table 7 of a release: the header row of years, then the 'Nilai (US$)' or 'Nilai (USD)' row."""
    lines = text.splitlines()
    # the title is on the "Tabel 7" line or the line after it (releases to Feb 2021); "Per Kapita" or "Perkapita"
    i = next((k for k in range(len(lines)) if re.search(r"Tabel\s+\d+", lines[k])
              and re.search(r"(?i)PDB Per\s*Kapita Indonesia", " ".join(lines[k:k + 2]))), None)
    if i is None:
        return {}
    years, out = None, {}
    for l in lines[i + 1:i + 25]:
        ys = re.findall(r"\b(20\d\d)\b", l)
        if years is None and len(ys) >= 2 and not re.search(r"(?i)kapita", l):  # not the title ("Tahun 2017–2019")
            years = [int(y) for y in ys]
        m = re.search(r"Nilai\s*\((?:US\$|USD)\)\s+(.*)", l)
        if m and years:
            vals = re.findall(r"\d{1,3}(?:[. ]\d{3})*,\d+", m.group(1))  # thousands by "." or, to Feb 2021, a space
            if len(vals) == len(years):
                out = {y: _num(v) for y, v in zip(years, vals)}
            break
    return out


def usd_rows(warnings):
    RAWDIR.mkdir(parents=True, exist_ok=True)
    rel = {}
    paths = [f"list/model/pressrelease/domain/0000/lang/ind/keyword/{kw.replace(' ', '%20')}"
             for kw in ("ekonomi indonesia tahun", "ekonomi indonesia", "pertumbuhan ekonomi indonesia", "produk domestik bruto")]
    for path in paths:
        try:
            found = bps.rows(path)
        except RuntimeError as e:
            warnings.append(f"press-release list not read: {str(e)[:160]}")
            continue
        for r in found:
            if TITLE.search(r.get("title") or "") and (r.get("rl_date") or "")[5:7] in ("01", "02", "03"):
                rel[r.get("brs_id")] = r
    # Feb 2017-Feb 2019 releases are not in the WebAPI lists; fetched by id (bps.go.id/pressrelease/2017/02/06/1363, 2018/02/05/1519, 2019/02/06/1619)
    for bid in ("1363", "1519", "1619"):
        if bid in rel:
            continue
        try:
            d = bps.call(f"view/model/pressrelease/domain/0000/lang/ind/id/{bid}").get("data") or {}
            if isinstance(d, dict) and d.get("pdf"):
                rel[bid] = {"brs_id": bid, "rl_date": d.get("rl_date"), "title": d.get("title"), "pdf": d["pdf"]}
            else:
                warnings.append(f"release {bid}: view call gave no PDF link")
        except RuntimeError as e:
            warnings.append(f"release {bid}: view call failed: {str(e)[:160]}")
    warnings.append("annual GDP releases found: " + ", ".join(sorted((r.get("rl_date") or "")[:7] for r in rel.values())))
    out = {}
    for r in sorted(rel.values(), key=lambda r: r.get("rl_date") or ""):  # newest last: it replaces earlier figures
        p = RAWDIR / f"brs_{r.get('brs_id')}.txt.gz"
        if p.exists():
            text = gzip.open(p, "rt", encoding="utf-8").read()
        elif r.get("pdf"):
            text = bps.pdf_text(bps.download(r["pdf"]))
            with gzip.open(p, "wt", encoding="utf-8") as fh:
                fh.write(text)
        else:
            warnings.append(f"release {r.get('rl_date')} ({r.get('brs_id')}): no PDF link in the list")
            continue
        t = usd_table(text)
        if not t:
            warnings.append(f"release {r.get('rl_date')} ({r.get('brs_id')}): table 7 US$ row not read")
        for y, v in t.items():
            if y in out and abs(out[y][0] - v) > 0.05:
                warnings.append(f"US$ {y}: {out[y][0]} ({out[y][1]}) revised to {v} ({r.get('rl_date')})")
            out[y] = (v, r.get("rl_date"))
        # the release text also states the latest year's Rp figure, which must match variable 288 (checked in update)
        m = re.search(r"PDB per kapita mencapai Rp\s?([\d.,]+) juta", re.sub(r"\s+", " ", html.unescape(text)))
        if m and t:
            out.setdefault("_rp", {})[max(t)] = _num(m.group(1))
    return out


def update(force=False, **_):
    OUT.mkdir(parents=True, exist_ok=True)
    state = read_json(OUT / "release.json", {}) or {}
    errors, warnings = [], []
    rp, meta = rp_rows()
    usd = usd_rows(warnings)
    rp_check = usd.pop("_rp", {})
    years = sorted(rp)
    if not years or years[0] > 2010 or len(years) < 15:
        errors.append(f"variable {VAR}: INDONESIA row has {len(years)} years ({years[:1]}..{years[-1:]})")
    for y in years:
        if set(rp[y]) != {"rp_current", "rp_constant"}:
            errors.append(f"{y}: {sorted(rp[y])} only")
    # Rp million in each release, one decimal: the latest release must match variable 288; earlier releases gave
    # first estimates that BPS has since revised (2021: Rp62.2 million in Feb 2022, Rp62,259.1 thousand now)
    for y, v in rp_check.items():
        if y in rp and abs(rp[y].get("rp_current", 0) / 1000 - v) > 0.051:
            msg = f"{y}: release says Rp{v} million, variable {VAR} Rp{rp[y].get('rp_current')} thousand"
            (errors if y == max(rp_check) else warnings).append(msg if y == max(rp_check) else msg + " (revised since)")
    if not usd or min(usd) > 2019:
        errors.append(f"US$ series: years {sorted(usd)}")
    if state.get("latest") and years and years[-1] < int(state["latest"]):
        errors.append(f"latest year {years[-1]} before the stored {state['latest']}")
    if errors:
        raise CheckFailed(errors)
    out = [{"year": y, "rp_current": rp[y]["rp_current"], "rp_constant": rp[y]["rp_constant"],
            "usd": usd[y][0] if y in usd else "", "usd_release": usd[y][1] if y in usd else ""} for y in years]
    fp = hashlib.sha256(json.dumps(out, sort_keys=True).encode()).hexdigest()[:16]
    if state.get("fingerprint") == fp and not force:
        return {"updated": False, "code": state.get("code"), "summary": f"no change (latest {state.get('label')})"}
    CSV.parent.mkdir(parents=True, exist_ok=True)
    with open(CSV, "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(["year", "rp_current", "rp_constant", "usd", "usd_release"])
        for r in out:
            w.writerow([r[k] for k in ("year", "rp_current", "rp_constant", "usd", "usd_release")])
    last = out[-1]
    code = f"P{last['year']}-{fp[:6]}"
    names = {"rp_current": ("GDP per capita, current prices", "Rp thousand"), "rp_constant": ("GDP per capita, 2010 prices", "Rp thousand"),
             "usd": ("GDP per capita, current prices, US$", "US$")}
    nlong = write_long(({"country": "ID", "indicator": "gdp_pc", "series": k, "label": names[k][0], "measure": "level", "area": "national",
                         "freq": "A", "date": f"{r['year']}-01-01", "value": r[k] if r[k] != "" else None, "unit": names[k][1],
                         "source": SOURCE, "release": code} for r in out for k in names), OUT / "long.csv")
    write_release(OUT, {"code": code, "label": str(last["year"]), "latest": str(last["year"])}, warnings, len(out),
                  {"fingerprint": fp, "long_rows": nlong, "var_updated": (meta or {}).get("last_update")})
    return {"updated": True, "code": code, "warnings": warnings,
            "summary": f"{out[0]['year']}..{last['year']}: {last['year']} Rp{last['rp_current']} thousand (current), "
                       f"Rp{last['rp_constant']} thousand (2010 prices), US${last['usd']}; US$ from {min(usd)}"}
