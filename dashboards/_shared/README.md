# Shared page template

One copy of the page code for every country dashboard, so a style or chart-frame change is made once.
Taken from the Indonesia page (dashboards/id) on 11 Dec 2026. Page and heading rules: claude/dashboard-style.md
(project doc) and the asia-decoded-chart-style skill.

## Files
Shared (copied byte for byte into each page that uses the template; never edit a page's copy):
- `jg.js` — toolkit (window.JG): drawings, tabs, sliders, tooltips, start-up.
- `frame.js` — the house chart frame: `J.chart(id, o)` (lines, stacked bars, right axis, YTD points, forecasts,
  reference lines, bands), `J.legend`, `J.memo(dataset, build)`, `J.ready(id, ...)`, `J.years`, `J.annualRows`,
  `J.seg(card, stateKey)` for toggles, `J.setting(card, key, fallback)` for settings.js, colours `J.COL`.
- `sparktable.js` — `J.sparkTable(card, dataset)`: the State of the economy table (sparkline, latest, change,
  typical range). Still has two Indonesia-only cases inside (id_cons_monthly, QUARTERLY = ['invest']).
- `export.js` — PNG export of a card. `style.css` — page styles.

Per page (dashboards/<cc>/, written by that country's chat):
- `index.html` — all text: title, tabs, section headings, card titles, table rows, footnotes, sources (pencil editor).
- `settings.js` — chart settings by card id: `start` (opening window), `view` (opening toggle). Edit by hand.
- `page.js` or one file per tab (`gdp.js`, `cpi.js`, ...) — the page's drawings, using J.chart and J.sparkTable.

Start a new page from `skeleton/` (index.html, settings.js, page.js); replace the {{...}} placeholders.
Script order in index.html: settings.js, jg.js, frame.js, sparktable.js, the page's files, export.js.

## Changing shared code
1. Edit the file in dashboards/_shared/ (not a page's copy) and say why in the commit.
2. `python3 -I pipeline/tools/page_sync.py` copies it into every page listed in `pages.json`
   (`--check` lists pages whose copies differ).
3. Publish the changed files to each dashboard artifact (files/<name> in its database, as for any page edit).
4. Check one page in the viewer.
A change that only one country needs goes in that page's own files, not here.

## Pages on the template
Listed in `pages.json`. Add a page when it is rebuilt on the template. Indonesia still has its own copies
(external.js holds its frame); it moves over separately, once no chat is editing it.
