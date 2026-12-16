"""Why do METS Online calls fail from GitHub Actions? (SSL UNEXPECTED_EOF since at least 10 Dec 2026)

  python -I pipeline/tools/mets_tls_probe.py OUTDIR

Tries the METS home page and its classification-query API with several TLS settings (default; TLS 1.2 only; TLS 1.3
only; OpenSSL security level 1; legacy server connect), records the runner's public IP and what curl and openssl
s_client see, and saves one small query's answer when any setting works. Writes OUTDIR/report.json and text files.
"""
import json
import socket
import ssl
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

HOST = "metsonline.dosm.gov.my"
HOME = f"https://{HOST}/"
API = f"https://{HOST}/api/Trade/classification-query"
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"}
BODY = {"tradeClass": "classification", "hsType": "HS2_digit", "flowTypes": ["exports"], "frequencyType": "MONTHLY",
        "years": ["2026"], "months": ["01", "02"], "products": [{"codeValue": "85", "codeName": ""}]}


def ctx(kind):
    c = ssl.create_default_context()
    if kind == "tls12":
        c.minimum_version = c.maximum_version = ssl.TLSVersion.TLSv1_2
    elif kind == "tls13":
        c.minimum_version = ssl.TLSVersion.TLSv1_3
    elif kind == "seclevel1":
        c.set_ciphers("DEFAULT:@SECLEVEL=1")
    elif kind == "legacy":
        c.options |= getattr(ssl, "OP_LEGACY_SERVER_CONNECT", 0x4)
        c.set_ciphers("DEFAULT:@SECLEVEL=1")
    elif kind == "noverify":
        c.check_hostname = False
        c.verify_mode = ssl.CERT_NONE
    return c


def attempt(url, kind, body=None, headers=None):
    t = time.time()
    try:
        data = json.dumps(body).encode() if body else None
        h = {**UA, **(headers or {})}
        if body:
            h["Content-Type"] = "application/json"
        rq = urllib.request.Request(url, data=data, headers=h)
        with urllib.request.urlopen(rq, timeout=60, context=ctx(kind)) as r:
            b = r.read()
            return {"ok": True, "status": r.status, "bytes": len(b), "secs": round(time.time() - t, 1), "head": b[:300].decode("utf-8", "replace")}, b
    except Exception as e:  # noqa: BLE001
        return {"ok": False, "error": repr(e)[:400], "secs": round(time.time() - t, 1)}, None


def run(cmd):
    try:
        p = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
        return (p.stdout + "\n" + p.stderr)[-6000:]
    except Exception as e:  # noqa: BLE001
        return repr(e)


def main(out):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    rep = {}
    try:
        rep["dns"] = sorted({a[4][0] for a in socket.getaddrinfo(HOST, 443)})
    except Exception as e:  # noqa: BLE001
        rep["dns"] = repr(e)
    rep["runner_ip"] = run(["curl", "-s", "--max-time", "20", "https://api.ipify.org"]).strip()[:60]
    rep["openssl"] = ssl.OPENSSL_VERSION
    for kind in ("default", "tls12", "tls13", "seclevel1", "legacy", "noverify"):
        rep[f"home_{kind}"], _ = attempt(HOME, kind)
        res, b = attempt(API, kind, BODY, {"Accept": "application/json", "Origin": f"https://{HOST}", "Referer": HOME})
        rep[f"api_{kind}"] = res
        if b:
            (out / f"api_{kind}.json").write_bytes(b[:200000])
    (out / "curl_home.txt").write_text(run(["curl", "-sv", "--max-time", "40", "-o", "/dev/null", HOME]))
    (out / "curl_api.txt").write_text(run(["curl", "-sv", "--max-time", "40", "-H", "Content-Type: application/json",
                                           "-d", json.dumps(BODY), API]))
    (out / "s_client.txt").write_text(run(["bash", "-c", f"echo | timeout 30 openssl s_client -connect {HOST}:443 -servername {HOST} -brief 2>&1 | head -40"]))
    (out / "report.json").write_text(json.dumps(rep, indent=1))
    print(json.dumps(rep, indent=1)[:4000])


if __name__ == "__main__":
    main(sys.argv[1])
