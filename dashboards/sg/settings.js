// Chart settings for the Singapore page: change a value here to change how a chart opens. One entry per card id.
//   start: first date shown when the page opens (YYYY-MM-DD); the slider still reaches the whole history.
//   view:  the toggle a chart opens on (the data-f value of one of its buttons).
// Titles, labels and table rows are in index.html (pencil editor); colours are in each chart's code.
window.JG_SETTINGS = {
  // GDP tab
  'g-scen': { start: '1996-01-01', base: 1996, horizon: 5, band: 1 },   // base: year indexed to 100; horizon: years ahead; band: ppt for the +/- lines
  'l-ur': { start: '2000-01-01' },
  'l-slack': { start: '2015-01-01' },
  'l-ret': { start: '2007-01-01' },
  'l-ejw': { start: '1991-01-01' },
  'l-pw': { start: '2001-01-01' },
  'l-er': { start: '2000-01-01' },
  'l-vu': { start: '2000-01-01' },
  'l-lfpr': { start: '2000-01-01' },
  'l-emp': { start: '2017-01-01' },
  'l-inc': { start: '2015-01-01', view: 'L' },
  'l-tr': { start: '2003-01-01' },
  'l-hdebt': { start: '2000-01-01' },
  'l-hrs': { start: '1998-01-01' },
  'l-sav': { start: '2000-01-01' },
  'l-cred': { start: '2000-01-01' },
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
  // S$NEER policy band (estimates, approved 15 Dec 2026): MAS's decisions since the 30 Mar 2020 re-centring, with the
  // assumed slope (% a year) after each; recentre: mid-point set to the estimated S$NEER that day; width: +/- % around it
  'c-neer': { start: '2020-01-01', width: 2, decisions: [
    { date: '2020-03-30', slope: 0, recentre: true },
    { date: '2021-10-14', slope: 0.5 },
    { date: '2022-01-25', slope: 1.0 },
    { date: '2022-04-14', slope: 1.5, recentre: true },
    { date: '2022-07-14', recentre: true },
    { date: '2022-10-14', recentre: true },
    { date: '2025-01-24', slope: 1.0 },
    { date: '2025-04-14', slope: 0.5 },
    { date: '2026-04-14', slope: 1.0 },
    { date: '2026-07-27', slope: 1.25 },
  ] },
};
