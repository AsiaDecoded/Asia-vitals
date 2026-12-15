#!/usr/bin/env bash
# Builds the public site into public/: the page files plus the latest data the pipeline committed.
# Cloudflare Pages: build command "bash site/build.sh", output directory "public".
set -euo pipefail
rm -rf public && mkdir -p public/sg/data
cp site/sg/*.html site/sg/*.js site/sg/*.css public/sg/ && rm -f public/sg/wrapper_*.html
cp data/sg/cpi/sg_cpi.csv data/sg/cpi/sg_cpi_series_weights.csv data/sg/cpi/sg_cpi_contrib.csv data/sg/cpi/sg_cpi_diffusion.csv data/sg/cpi/sg_cpi_items.csv public/sg/data/
cp data/sg/ppi/sg_ppi.csv public/sg/data/
cp data/sg/cpi/release_row.json public/sg/data/cpi_release.json
cp data/sg/cpi/mas_forecast.csv public/sg/data/
cp data/sg/cpi_hh/sg_cpi_hh.csv public/sg/data/
cp data/sg/ppi/release_row.json public/sg/data/ppi_release.json
cp data/sg/gdp/sg_gdp.csv data/sg/gdp/sg_gdp_exp.csv data/sg/gdp/sg_gdp_annual.csv data/sg/gdp/sg_gdp_ind_annual.csv data/sg/gdp/sg_gdp_exp_annual.csv data/sg/gdp/sg_gdp_td_contrib.csv data/sg/gdp/sg_gdp_exp_detail.csv data/sg/gdp/sg_gdp_wts.csv data/sg/gdp/sg_gdp_iip.csv data/sg/gdp/sg_gdp_pce_annual.csv data/sg/labour/sg_labour.csv data/sg/hh/sg_hh.csv public/sg/data/
cp data/sg/gdp/release_row.json public/sg/data/gdp_release.json
cp data/sg/fx/sg_fx_daily.csv public/sg/data/
cp data/sg/neer/sg_neer.csv public/sg/data/
cp data/sg/macro/sg_macro.csv public/sg/data/
cp data/sg/ext/sg_ext_monthly.csv data/sg/ext/sg_ext_bop.csv data/sg/ext/sg_ext_partners.csv data/sg/ext/sg_ext_table.csv public/sg/data/
cp data/sg/ext/release_row.json public/sg/data/ext_release.json
# root goes to the Singapore page for now
cat > public/index.html <<'HTML'
<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0; url=sg/"><title>Asia Decoded</title><a href="sg/">Singapore</a>
HTML
cat > public/_headers <<'HDR'
/sg/data/*
  Cache-Control: public, max-age=600
HDR
echo "built public/"
