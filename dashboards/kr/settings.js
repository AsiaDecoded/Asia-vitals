// Chart settings for the South Korea page: change a value here to change how a chart opens. One entry per card id.
//   start: first date shown when the page opens (YYYY-MM-DD); the slider still reaches the whole history.
//   startAnnual: the same for a chart's annual view.
//   view:  the toggle a chart opens on (the data-f value of one of its buttons, e.g. "Q" or "A").
//   show:  the opening view of the Growth | Shares | Contribution toggle (data-v: G, S, C).
// Colours, titles, labels and table rows are not here: titles and labels are in index.html (pencil editor),
// colours come from the chart-style skill palette in each chart's code.
window.JG_SETTINGS = {
  'g-level': { view: 'real', start: '1953-01-01' },
  'g-pc': { view: 'nominal', start: '1953-01-01' },
  'g-growth': { view: 'Q', start: '2016-01-01', startAnnual: '1954-01-01' },
  'g-gva': { view: 'Q', start: '2016-01-01', startAnnual: '1954-01-01' },
  'g-ind': { view: 'Q', show: 'G', start: '2016-01-01', startAnnual: '2000-01-01' },
  'g-comp': { view: 'Q', show: 'G', start: '2016-01-01', startAnnual: '2000-01-01' },
};
