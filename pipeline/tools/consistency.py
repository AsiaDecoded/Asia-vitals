"""Repo consistency and failure checks, run at the end of every update workflow run (lines go into run_report.txt).

  python3 -I pipeline/tools/consistency.py                      # wiring checks only
  python3 -I pipeline/tools/consistency.py --streak FILE REPORT # also update the failure history FILE from REPORT

Wiring: every source folder is registered, on the release calendar and in the README; nothing registered or on the
calendar is missing; shared page files match their copies (page_sync --check).
Failures: a source that failed in two or more runs in a row is reported with the date it first failed.
Each problem is one line starting "ACTION:", which the daily dashboard refresh passes on to Pri.
"""
import json, re, subprocess, sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
NOT_REGISTERED_OK = {"id_gdp_wdi"}                 # built, deliberately unused
OFF_CALENDAR_OK = {"in_cu_rbi", "sg_mas_forecast"}  # run by hand / read by the refresh task
README_LISTED_AS = {}  # source -> the name it is listed under in README.md, if different


def registry():
    src = (ROOT / "pipeline/sources/__init__.py").read_text()
    body = src[src.index("SOURCES = ["):].split("]", 1)[0]
    return re.findall(r'"([a-z0-9_]+)"', body)


def wiring():
    out = []
    reg = registry()
    folders = {p.name for p in (ROOT / "pipeline/sources").iterdir() if p.is_dir() and not p.name.startswith("_")}
    cal = json.loads((ROOT / "pipeline/release_calendar.json").read_text())["groups"]
    on_cal = {s for g in cal.values() for s in g.get("sources", [])}
    readme = (ROOT / "README.md").read_text()
    for f in sorted(folders - set(reg) - NOT_REGISTERED_OK):
        out.append(f"ACTION: source {f} has a folder but is not registered in pipeline/sources/__init__.py")
    for s in reg:
        if s not in folders:
            out.append(f"ACTION: source {s} is registered but has no folder pipeline/sources/{s}")
        if s not in on_cal and s not in OFF_CALENDAR_OK:
            out.append(f"ACTION: source {s} is registered but on no group in pipeline/release_calendar.json, so it never runs")
        if not re.search(r"\b" + re.escape(README_LISTED_AS.get(s, s)) + r"\b", readme):
            out.append(f"ACTION: source {s} has no row in README.md")
    for s in sorted(on_cal - set(reg)):
        out.append(f"ACTION: source {s} is on the release calendar but not registered")
    if len(reg) != len(set(reg)):
        dup = sorted({s for s in reg if reg.count(s) > 1})
        out.append(f"ACTION: registered twice: {', '.join(dup)}")
    r = subprocess.run([sys.executable, "-I", str(ROOT / "pipeline/tools/page_sync.py"), "--check"], capture_output=True, text=True)
    if r.returncode:
        out += [f"ACTION: shared page file out of step: {l}" for l in r.stdout.splitlines() if "differs" in l or "no folder" in l]
    return out


def streak(hist_file, report_file):
    """Keep {source: {"runs": n, "since": date}} of consecutive failed runs; report sources failing 2+ runs."""
    hist = {}
    p = Path(hist_file)
    if p.exists():
        try:
            hist = json.loads(p.read_text())
        except ValueError:
            hist = {}
    rep = Path(report_file).read_text() if Path(report_file).exists() else ""
    m = re.search(r"^result: updated=(.*) failed=(.*)$", rep, re.M)
    if not m:
        return [], hist
    ran = set(re.findall(r"^== ([a-z0-9_]+)", rep, re.M))
    failed = set(re.findall(r"'([a-z0-9_]+)'", m.group(2)))
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    for s in ran:
        if s in failed:
            h = hist.get(s) or {"runs": 0, "since": today}
            hist[s] = {"runs": h["runs"] + 1, "since": h["since"]}
        else:
            hist.pop(s, None)
    out = [f"ACTION: {s} has failed in {h['runs']} runs in a row since {h['since']}: its latest data is not being updated"
           for s, h in sorted(hist.items()) if h["runs"] >= 2]
    p.write_text(json.dumps(hist, indent=1, sort_keys=True))
    return out, hist


if __name__ == "__main__":
    lines = wiring()
    if "--streak" in sys.argv:
        i = sys.argv.index("--streak")
        lines += streak(sys.argv[i + 1], sys.argv[i + 2])[0]
    if lines:
        print("\n".join(lines))
