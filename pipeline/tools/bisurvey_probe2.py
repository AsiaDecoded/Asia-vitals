"""Probe round 2: which BI SK/SPE report PDFs exist by month (2017-2026) and the Kemnaker Satu Data API."""
import sys, pathlib, re, urllib.request
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
MON = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"]
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36"}
def get(url, n=None):
    try:
        r = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60)
        return r.status, (r.read(n) if n else r.read()), r.headers.get("Content-Type", "")
    except Exception as e:
        return getattr(e, "code", "ERR"), str(e).encode(), ""
log = []
for kind in ("SK", "SPE"):
    for y in range(2017, 2027):
        row = []
        for m in range(12):
            st, b, ct = get(f"https://www.bi.go.id/id/publikasi/laporan/Documents/{kind}-{MON[m]}-{y}.pdf", 8)
            row.append("P" if b[:4] == b"%PDF" else ".")
        log.append(f"{kind} {y} {''.join(row)}")
        print(log[-1], flush=True)
# Kemnaker SPA: find API base in the JS bundles
st, b, ct = get("https://satudata.kemnaker.go.id/data/kumpulan-data/3973")
html = b.decode("utf-8", "replace")
for js in re.findall(r'src="(/static/js/[^"]+)"', html):
    st, jb, ct = get("https://satudata.kemnaker.go.id" + js)
    t = jb.decode("utf-8", "replace")
    (out / js.rsplit("/", 1)[-1]).write_text(t)
    log.append(f"js {js} {st} {len(t)}")
    for m in sorted(set(re.findall(r"https?://[A-Za-z0-9.\-]+(?:/[A-Za-z0-9_\-./]*)?", t))):
        if "kemnaker" in m or "api" in m:
            log.append(f"   url {m}")
    for m in sorted(set(re.findall(r'["\'`](/[A-Za-z0-9_\-]*(?:api|data|kumpulan|dataset|resource)[A-Za-z0-9_\-/]*)["\'`]', t)))[:200]:
        log.append(f"   path {m}")
(out / "log.txt").write_text("\n".join(log)); print("\n".join(log[-80:]))
