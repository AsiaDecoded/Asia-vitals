// Chart settings for the Singapore page: change a value here to change how a chart opens. One entry per card id.
//   start: first date shown when the page opens (YYYY-MM-DD); the slider still reaches the whole history.
//   view:  the toggle a chart opens on (the data-f value of one of its buttons).
// Titles, labels and table rows are in index.html (pencil editor); colours are in each chart's code.
window.JG_SETTINGS = {
  // GDP tab
  'g-scen': { start: '1996-01-01', base: 1996, horizon: 5, band: 1 },   // base: year indexed to 100; horizon: years ahead; band: ppt for the +/- lines
  'l-ur': { start: '2000-01-01' },
  'l-ejw': { start: '1991-01-01' },
  'l-pw': { start: '2001-01-01', view: 'Q' },
  'l-er': { start: '2000-01-01' },
  'l-vu': { start: '2000-01-01' },
  'l-lfpr': { start: '2000-01-01' },
  'l-emp': { start: '2017-01-01' },
  'l-inc': { start: '2015-01-01', view: 'L' },
  'l-tr': { start: '2003-01-01' },
  'l-hdebt': { start: '2000-01-01' },
  'l-ulc': { start: '1992-01-01', view: 'Q' },
  'l-sav': { start: '2000-01-01' },
  'l-cred': { start: '2000-01-01' },
  'm-sector': { base: 2023, start: 2015 },   // Labour sector table: ranking base year, first sparkline year
  'g-gdplv': { start: '1960-01-01' },
  'g-gdppc': { start: '1960-01-01', view: 'level' },
  'g-gdppc-cur': { view: 'sgd' },
  'g-growth': { start: '2016-01-01', startAnnual: '1961-01-01', view: 'Q' },
  'g-gva': { start: '2016-01-01', startAnnual: '1961-01-01', view: 'Q' },
  'g-defl': { start: '1995-01-01' },
  'g-contrib': { start: '2005-01-01', view: 'A', show: 'G' },
  'g-keyind': { start: '2005-01-01', view: 'A', show: 'G' },
  'g-pce': { start: '2005-01-01', view: 'A', show: 'G' },
  'g-expc': { start: '2005-01-01', view: 'A', show: 'G' },
  // Inflation tab
  'ppi-cpi': { start: '2016-01-01' },
  'cpi-measures': { start: '2016-01-01' },
  'cpi-momentum': { start: '2016-01-01', view: 'all_sa' },
  'gs-yoy': { start: '2016-01-01' },
  'cpi-diffusion': { start: '2016-01-01' },
  'cpi-contrib': { start: '2016-01-01' },
  'core-contrib': { start: '2016-01-01' },
  'cpi-drivers': { start: '2016-01-01', view: 'food' },
  'cpi-svc': { start: '2016-01-01', view: 'svc_health' },
  'cpi-hh': { start: '2016-01-01', view: 'all' },
  'cpi-movers': { view: '3' },
  // External tab
  'x-trade': { start: '2005-01-01', view: 'value' },
  'x-tb': { start: '2005-01-01', view: 'monthly' },
  'x-nodx': { start: '2016-01-01' },
  'x-type': { start: '2005-01-01', view: 'level' },
  'x-elec': { start: '2005-01-01', view: '3mma' },
  'x-pie': { view: 'exports' },
  'x-mkt': { start: '2016-01-01', view: 'exports' },
  'x-ca': { start: '2005-01-01' },
  'x-svc': { start: '2010-01-01', view: 'x' },
  'x-fin': { start: '2005-01-01' },
  'x-res': { start: '2005-01-01' },
  'x-iip': { start: '2013-10-01', view: 'pct' },
  // Financial tab
  'fx-daily': { start: '2016-01-01' },
};
