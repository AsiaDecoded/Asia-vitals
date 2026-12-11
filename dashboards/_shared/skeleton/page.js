// {{Economy}} page: this page's own drawings. Shared code (jg.js, frame.js, sparktable.js, export.js, style.css) is
// synced from dashboards/_shared/ and must not be edited here. One tab per file once a tab grows (gdp.js, cpi.js, ...).
(() => {
  const J = window.JG;
  const { NAVY, RED } = J.COL;

  // State of the economy table: rows are in index.html (data-k = indicator in the dataset).
  J.drawing('m-macro-table', () => J.sparkTable('m-macro', '{{cc}}_macro'));

  // Example chart on the house frame: real GDP growth, quarterly. A card with a toggle (div.jg-seg id="<card>-seg")
  // calls J.seg('<card>', '<stateKey>') here and reads J.state['<stateKey>'] in its drawing.
  J.drawing('g-growth-chart', () => {
    const rows = J.memo('{{cc}}_gdp', (data) => data.map((r) => ({ date: String(r.date).slice(0, 10), v: J.num(r.real_yoy) })).filter((r) => r.v != null));
    if (!J.ready('g-growth', rows)) return;
    J.chart('g-growth', { unit: '% y/y', q: true, series: [{ key: 'real', name: 'Real GDP', color: NAVY, rows }] });
  });
})();
