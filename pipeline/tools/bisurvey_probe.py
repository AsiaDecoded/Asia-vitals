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
