# South Korea dashboard (Claude Dashboard artifact) — page source

Master copy of the page files published to https://claude.ai/artifact/S4pjmR7Ys4dMV5vLZBhJd5 (documents `files/<name>` in the artifact's database). Edit here, commit, then upload these files; the live files must match them. The data comes from `data/kr/...` via the daily scheduled task.

On the shared template since 12 Dec 2026 (dashboards/_shared/; `kr` in pages.json): `jg.js`, `frame.js`, `sparktable.js`, `export.js` and `style.css` are synced copies (`python3 -I pipeline/tools/page_sync.py kr`), never edited here. Page files: `index.html` (all text), `settings.js` (chart opening windows and views), `gdp.js` (GDP tab), `cpi.js` (Inflation and monetary policy tab), `page.js` (Financial tab).

Datasets: `kr_gdp`, `kr_gdp_annual`, `kr_gdp_main`, `kr_gdp_main_annual` (data/kr/gdp/), `kr_gdp_release` (data/kr/gdp/release_row.json); `kr_cpi`, `kr_cpi_series_weights`, `kr_cpi_contrib`, `kr_cpi_diffusion`, `kr_cpi_items` (data/kr/cpi/), `kr_ppi` (data/kr/ppi/kr_ppi.csv), `cpi_release` and `ppi_release` (the release_row.json files); `kr_fx_daily` (data/kr/fx/).
