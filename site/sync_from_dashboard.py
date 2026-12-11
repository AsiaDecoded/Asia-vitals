"""Copy the claude.ai Singapore dashboard's page into site/sg/.

  python3 site/sync_from_dashboard.py DIR

DIR holds the dashboard's files/ documents saved as JSON (ArtifactData list, collection "files", out_dir), one per
page file (index.html.json, style.css.json, jg.js.json, ...). The page body goes between site/sg/wrapper_head.html and
wrapper_tail.html (page head, theme tokens, d3, shim.js); its own script and style tags are kept.
"""
import json
import sys
from pathlib import Path

src = Path(sys.argv[1])
here = Path(__file__).resolve().parent / "sg"
names = sorted(p.name[:-5] for p in src.glob("*.json"))
for n in names:
    text = json.loads((src / f"{n}.json").read_text())["text"]
    if n == "index.html":
        (here / n).write_text((here / "wrapper_head.html").read_text() + text + (here / "wrapper_tail.html").read_text())
    else:
        (here / n).write_text(text)
print("synced", ", ".join(names))
