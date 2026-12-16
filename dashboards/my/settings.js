// Chart settings for the Malaysia page: change a value here to change how a chart opens. One entry per card id.
//   start: first date shown when the page opens (YYYY-MM-DD); the slider still reaches the whole history.
//   view:  the toggle a chart opens on (the data-f value of one of its buttons, e.g. "Q" or "A").
//   show:  for the industry and expenditure charts, the view toggle (data-v: G growth, S shares, C contribution).
// Titles, labels and table rows are in index.html (pencil editor); colours are in each chart's code.
window.JG_SETTINGS = {
  // GDP tab
  'g-level': { start: '1947-01-01', view: 'real' },
  'g-pc': { start: '1947-01-01', view: 'real' },
  'g-scen': { start: '1996-01-01', base: 1996, horizon: 5, band: 1 },   // base: year indexed to 100; horizon: years ahead of the last year in DOSM's annual series; band: ppt for the +/- lines
  'g-growth': { start: '2016-01-01', view: 'Q', startAnnual: '1971-01-01' },
  'g-gni': { start: '1971-01-01', view: 'gdp' },
  'g-ind': { start: '2016-01-01', view: 'A', show: 'G' },
  'g-comp': { start: '2016-01-01', view: 'A', show: 'G' },
  // Labour and income tab (startM / startQ / startA: first date shown in that view)
  'l-ur': { view: 'M', startM: '2016-01-01', startQ: '2010-01-01', startA: '1982-01-01' },
  'l-emp': { view: 'M', startM: '2016-01-01', startA: '1982-01-01' },
  'l-ejw': { view: 'M', startM: '2016-01-01', startA: '1983-01-01' },
  'l-pw': { view: 'Q', startQ: '2016-01-01', startA: '2011-01-01' },
  'l-slack': { view: 'D', startD: '2016-01-01', startU: '2017-01-01' },
  'l-youth': { start: '2016-01-01' },
  'l-sex': { view: 'p_rate', start: '1982-01-01' },
  'l-hhinc': { view: 'income_median', start: '1970-01-01' },
  'l-hdebt': { view: 'gdp', start: '2006-01-01' },
  // Inflation tab
  'ppi-cpi': { start: '2011-01-01' },
  'cpi-measures': { start: '2019-01-01' },
  'ppi-ym': { start: '2017-02-01' },
  'ppi-sectors': { start: '2011-01-01' },
  'cpi-long-m': { start: '1981-01-01' },
  'cpi-long-a': { start: '1961-01-01' },
  // Financial tab
  'fx-daily': { start: '1971-01-01' },
};
