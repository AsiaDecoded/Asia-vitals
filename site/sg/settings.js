// Chart settings for the Singapore page: change a value here to change how a chart opens. One entry per card id.
//   start: first date shown when the page opens (YYYY-MM-DD); the slider still reaches the whole history.
//   view:  the toggle a chart opens on (the data-f value of one of its buttons).
// Titles, labels and table rows are in index.html (pencil editor); colours are in each chart's code.
window.JG_SETTINGS = {
  // GDP tab
  'g-growth': { start: '1995-01-01', view: 'real' },
  'g-orig': { start: '1995-01-01', view: 'real' },
  'g-levels': { start: '1995-01-01', view: 'real' },
  'g-defl': { start: '1995-01-01' },
  'g-contrib': { start: '1995-01-01', view: 'broad' },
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
  // Financial tab
  'fx-daily': { start: '2016-01-01' },
};
