"""Probe: Bank Indonesia Consumer Survey (SK) and Retail Sales Survey (SPE) report PDFs and their tables."""
import sys, pathlib, subprocess, urllib.request, ssl
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
MON = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"]
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36"}
log = []
def get(url):
    try:
        r = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60)
        return r.status, r.read(), r.headers.get("Content-Type", "")
    except Exception as e:
        return getattr(e, "code", "ERR"), str(e).encode(), ""
cands = []
for kind in ["SK", "SPE"]:
    for y, m in [(2026, 10), (2026, 9), (2025, 10), (2024, 10), (2022, 10), (2020, 10)]:
        nm = MON[m - 1]
        for base in ["https://www.bi.go.id/id/publikasi/laporan/Documents/", "https://www.bi.go.id/en/publikasi/laporan/Documents/"]:
            cands.append((kind, y, m, f"{base}{kind}-{nm}-{y}.pdf"))
        cands.append((kind, y, m, f"https://www.bi.go.id/id/publikasi/laporan/Pages/{kind}-{nm}-{y}.aspx"))
cands += [("idx", 0, 0, "https://www.bi.go.id/id/publikasi/laporan/default.aspx"),
          ("idx", 0, 0, "https://www.bi.go.id/id/statistik/ekonomi-keuangan/survei/Default.aspx"),
          ("idx", 0, 0, "https://www.bi.go.id/id/publikasi/ruang-media/news-release/Pages/sp_2824626.aspx"),
          ("idx", 0, 0, "https://www.bi.go.id/id/publikasi/ruang-media/news-release/Pages/sp_2824526.aspx")]
for kind, y, m, u in cands:
    st, b, ct = get(u)
    name = u.rsplit("/", 1)[-1].replace("?", "_")
    log.append(f"{st} {len(b)} {ct} {u}")
    if st == 200 and len(b) > 1000:
        p = out / f"{kind}_{name}"; p.write_bytes(b)
        if b[:4] == b"%PDF":
            t = subprocess.run(["pdftotext", "-layout", str(p), "-"], capture_output=True, text=True).stdout
            (out / (p.name + ".txt")).write_text(t)
            log.append(f"   pages~{t.count(chr(12))} chars {len(t)}")
(out / "log.txt").write_text("\n".join(log)); print("\n".join(log))

# Round 2 (same run): unemployment (BPS WebAPI) and layoffs (Kemnaker Satu Data).
import json, re
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from core import bps  # noqa: E402
log2 = []
for vid in (2560, 1953, 520, 2562):
    try:
        yrs = bps.var_years(vid); ys = sorted(yrs)
        log2.append(f"var {vid} years {ys}")
        meta, recs = bps.var_data(vid, ys[-3:] if len(ys) > 3 else ys)
        (out / f"var_{vid}.json").write_text(json.dumps({"meta": meta, "recs": recs[:800]}, ensure_ascii=False, default=str))
        labs = sorted({(r.get("vervar_label"), r.get("turtahun_label")) for r in recs}, key=str)[:60]
        log2.append(f"   {len(recs)} recs; labels {labs}")
        log2.append(f"   sample {str(recs[:3])[:600]}")
    except Exception as e:  # noqa: BLE001
        log2.append(f"var {vid} ERR {e}")
for u in ["https://satudata.kemnaker.go.id/data/kumpulan-data/3973",
          "https://satudata.kemnaker.go.id/data/kumpulan-data",
          "https://satudata.kemnaker.go.id/api/data/kumpulan-data/3973",
          "https://satudata.kemnaker.go.id/api/kumpulan-data/3973",
          "https://satudata.kemnaker.go.id/"]:
    st, b, ct = get(u)
    log2.append(f"{st} {len(b)} {ct} {u}")
    if st == 200:
        nm = re.sub(r"[^A-Za-z0-9]+", "_", u)[-60:]
        (out / f"kemnaker_{nm}.html").write_bytes(b[:3_000_000])
        txt = b.decode("utf-8", "replace")
        for m in sorted(set(re.findall(r"""(?:href|src)=["']([^"']+)["']""", txt)))[:300]:
            if re.search(r"api|\.js|xlsx|csv|download|unduh|3973", m, re.I):
                log2.append(f"   link {m}")
        for m in sorted(set(re.findall(r"https?://[^\s\"'<>]*api[^\s\"'<>]*", txt)))[:50]:
            log2.append(f"   api {m}")
(out / "log2.txt").write_text("\n".join(log2)); print("\n".join(log2))
