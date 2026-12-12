// Singapore GDP tab: SingStat quarterly national accounts, all as published (sg_gdp, sg_gdp_exp; source sg_gdp_singstat in
// AsiaDecoded/asia-vitals). Rebuilt on the shared template (11 Dec 2026) with the same tiles, charts and tables as before.

const SG_N = (v) => (v === '' || v == null ? null : Number(v));

dash.calc('gdp_series', {
  title: 'GDP series',
  description: 'The GDP rows of sg_gdp only, with text cells read as numbers.',
  inputs: ['sg_gdp'],
  fn: (sg_gdp) => sg_gdp.filter((r) => r.component === 'GDP').map((r) => ({
    date: r.date,
    real_level: SG_N(r.real_level), nominal_level: SG_N(r.nominal_level),
    real_level_orig: SG_N(r.real_level_orig), nominal_level_orig: SG_N(r.nominal_level_orig),
    real_qoq: SG_N(r.real_qoq), real_qoq_ann: SG_N(r.real_qoq_ann), real_yoy: SG_N(r.real_yoy),
    nominal_yoy: SG_N(r.nominal_yoy), deflator_index: SG_N(r.deflator_index),
  })).sort((a, b) => (a.date < b.date ? -1 : 1)),
});

dash.calc('gdp_latest', {
  title: 'Latest quarter and the one before',
  description: 'The last quarter of the GDP series beside the previous quarter, for the headline figures.',
  inputs: ['gdp_series'],
  fn: (gdp_series) => {
    const a = gdp_series[gdp_series.length - 1], b = gdp_series[gdp_series.length - 2];
    const o = { date: a.date };
    ['real_qoq', 'real_qoq_ann', 'real_yoy', 'nominal_yoy', 'deflator_index'].forEach((k) => { o[k] = a[k]; o[k + '_prev'] = b[k]; });
    return [o];
  },
});

dash.calc('components_latest', {
  title: 'Industries, latest quarter',
  description: 'Every industry row of sg_gdp in the latest quarter, as published.',
  inputs: ['sg_gdp'],
  fn: (sg_gdp) => {
    const last = sg_gdp.reduce((m, r) => (r.date > m ? r.date : m), '');
    return sg_gdp.filter((r) => r.date === last).sort((x, y) => Number(x.order) - Number(y.order)).map((r) => ({
      component: r.component, series_no: r.series_no, date: r.date, depth: Number(r.depth),
      real_level: SG_N(r.real_level), real_qoq: SG_N(r.real_qoq), real_qoq_ann: SG_N(r.real_qoq_ann), real_yoy: SG_N(r.real_yoy),
      nominal_yoy: SG_N(r.nominal_yoy), contrib_yoy: SG_N(r.contrib_yoy), deflator_index: SG_N(r.deflator_index),
    }));
  },
});

dash.calc('expenditure_latest', {
  title: 'Expenditure, latest quarter',
  description: 'Every expenditure component of sg_gdp_exp in the latest quarter, as published.',
  inputs: ['sg_gdp_exp'],
  fn: (sg_gdp_exp) => {
    const last = sg_gdp_exp.reduce((m, r) => (r.date > m ? r.date : m), '');
    return sg_gdp_exp.filter((r) => r.date === last).sort((x, y) => Number(x.order) - Number(y.order)).map((r) => ({
      component: r.component, series_no: r.series_no, date: r.date, depth: Number(r.depth),
      real_level_orig: SG_N(r.real_level_orig), real_level: SG_N(r.real_level), nominal_level_orig: SG_N(r.nominal_level_orig),
      deflator_index: SG_N(r.deflator_index),
    }));
  },
});

(() => {
  const J = window.JG;
  const { NAVY, BLUE, RED } = J.COL;
  const YELLOW = '#FFC000', GREEN = '#92D050', GREY = '#495057', LGREY = '#ADB5BD', PURPLE = '#7030A0', LRED = '#F1A9A0', DBLUE = '#1F4E79', MGREY = '#A6A6A6';
  const qName = (d) => `Q${Math.floor((+d.slice(5, 7) - 1) / 3) + 1} ${d.slice(0, 4)}`;
  const one = (id) => { const D = dash.data(id); return D.status === 'ok' && D.data.length ? D.data : null; };

  // one pass over sg_gdp (J.memo caches by dataset): GDP series by field (g) and contributions to real y/y by industry (c), [{date, v}]
  const M = () => J.memo('sg_gdp', (d) => {
    const g = {}, c = {};
    d.forEach((r) => {
      if (r.component === 'GDP') Object.keys(r).forEach((k) => { const v = J.num(r[k]); if (v == null || ['order', 'depth'].includes(k)) return; (g[k] = g[k] || []).push({ date: r.date, v }); });
      const v = J.num(r.contrib_yoy); if (v != null) (c[r.component] = c[r.component] || []).push({ date: r.date, v });
    });
    [g, c].forEach((o) => Object.values(o).forEach((a) => a.sort((x, y) => (x.date < y.date ? -1 : 1))));
    // levels in S$ billion (the published S$ million divided by 1,000) so the axis labels fit
    ['real_level', 'nominal_level', 'real_level_orig', 'nominal_level_orig'].forEach((k) => { g[`${k}_bn`] = (g[k] || []).map((r) => ({ date: r.date, v: r.v / 1000 })); });
    return { g, c };
  });
  const G = () => { const m = M(); return m && m !== 'bad' ? m.g : m; };
  const C = () => { const m = M(); return m && m !== 'bad' ? m.c : m; };

  // tiles: each figure is a drawing; the words are in index.html
  J.drawing('g-tile', (s) => { const a = one('gdp_latest'); s.classList.remove('dash-skeleton'); const v = a ? a[0][s.dataset.field] : null; s.textContent = v == null ? '—' : J.f1(v); });

  // takeaway: the words are in index.html; the quarter, verbs, figures and industry names are drawings
  const PARTS = ['Manufacturing', 'Construction', 'Utilities', 'Other goods industries', 'Wholesale & retail trade', 'Transportation & storage',
    'Accommodation & food services', 'Information & communications', 'Finance & insurance',
    'Real estate, professional services and administrative & support services', 'Other services industries', 'Ownership of dwellings', 'Taxes on products'];
  const SHORT = { 'Other goods industries': 'other goods', 'Wholesale & retail trade': 'wholesale and retail trade', 'Transportation & storage': 'transport and storage',
    'Accommodation & food services': 'accommodation and food', 'Information & communications': 'information and communications', 'Finance & insurance': 'finance and insurance',
    'Real estate, professional services and administrative & support services': 'real estate and business services', 'Other services industries': 'other services',
    'Ownership of dwellings': 'ownership of dwellings', 'Taxes on products': 'taxes on products' };
  const ranked = () => {
    const c = one('components_latest'); if (!c) return null;
    const parts = c.filter((r) => PARTS.includes(r.component) && r.contrib_yoy != null);
    return { up: parts.filter((r) => r.contrib_yoy > 0).sort((x, y) => y.contrib_yoy - x.contrib_yoy), down: parts.filter((r) => r.contrib_yoy < 0).sort((x, y) => x.contrib_yoy - y.contrib_yoy) };
  };
  const pick = (el) => { const r = ranked(); if (!r) return null; const k = +el.dataset.rank; return k < 0 ? r.down[0] : r.up[k]; };
  J.drawing('g-tk-q', (el) => { const a = one('gdp_latest'); el.textContent = a ? qName(a[0].date) : '—'; });
  J.drawing('g-tk-verb', (el) => { const a = one('gdp_latest'); const v = a ? a[0][el.dataset.field] : null; el.textContent = v == null ? '—' : v >= 0 ? 'grew' : 'shrank'; });
  J.drawing('g-tk-abs', (el) => { const a = one('gdp_latest'); const v = a ? a[0][el.dataset.field] : null; el.textContent = v == null ? '—' : J.f1(Math.abs(v)); });
  J.drawing('g-tk-ind', (el) => { const r = pick(el); el.textContent = r ? (SHORT[r.component] || r.component.toLowerCase()) : '—'; });
  J.drawing('g-tk-c', (el) => { const r = pick(el); el.textContent = r ? J.f1(r.contrib_yoy) : '—'; });
  dash.onData(() => {      // sentences the data rules out are hidden (not rewritten)
    const r = ranked(), up = document.getElementById('g-tk-up'), dr = document.getElementById('g-tk-drag');
    if (up) up.hidden = !r || r.up.length < 2;
    if (dr) dr.hidden = !r || !r.down.length;
  });

  // Chart 3: real GDP q/q seasonally adjusted annualised (bars) and y/y (line); nominal: y/y only (SingStat publishes no nominal q/q)
  J.seg('g-growth', 'g-growth');
  J.drawing('g-growth-chart', () => {
    const g = G(); if (!J.ready('g-growth', g)) return;
    const real = J.state['g-growth'] !== 'nominal';
    J.chart('g-growth', { unit: '%', q: true, zero: true, aria: 'Singapore GDP growth', series: real
      ? [{ key: 'yoy', name: 'y/y', color: RED, suf: '%', rows: g.real_yoy || [] },
        { key: 'ann', name: 'q/q annualised, SA', color: BLUE, bar: true, suf: '%', rows: g.real_qoq_ann || [] }]
      : [{ key: 'nyoy', name: 'y/y', color: RED, suf: '%', rows: g.nominal_yoy || [] }] });
  });
  // Charts 4 and 5: GDP level, not seasonally adjusted and seasonally adjusted, S$ million per quarter
  const level = (card, field) => {
    J.seg(card, card);
    J.drawing(`${card}-chart`, () => {
      const g = G(); if (!J.ready(card, g)) return;
      const real = J.state[card] !== 'nominal';
      J.chart(card, { unit: 'S$ bn per quarter', q: true, aria: 'Singapore GDP level', series: [
        { key: 'v', name: real ? 'Real, chained 2015 dollars' : 'Nominal, current prices', color: real ? BLUE : RED, dec: 1, nolegend: true, rows: g[`${real ? 'real' : 'nominal'}_${field}_bn`] || [] }] });
    });
  };
  level('g-orig', 'level_orig');
  level('g-levels', 'level');
  // Chart 6: GDP deflator, 2015 = 100 (published as an index only)
  J.drawing('g-defl-chart', () => {
    const g = G(); if (!J.ready('g-defl', g)) return;
    J.chart('g-defl', { unit: 'index, 2015 = 100', q: true, aria: 'Singapore GDP deflator', series: [
      { key: 'v', name: 'GDP deflator', color: BLUE, nolegend: true, rows: g.deflator_index || [] }] });
  });
  // Chart 7: SingStat's published contributions to real GDP y/y by industry (stacked) and real GDP y/y (line)
  const SETS = {
    broad: [['Goods producing industries', 'Goods', BLUE], ['Services producing industries', 'Services', YELLOW], ['Ownership of dwellings', 'Dwellings', GREEN], ['Taxes on products', 'Taxes', GREY]],
    goods: [['Manufacturing', 'Manufacturing', BLUE], ['Construction', 'Construction', NAVY], ['Utilities', 'Utilities', PURPLE], ['Other goods industries', 'Other goods', LGREY],
      ['Services producing industries', 'Services', YELLOW], ['Ownership of dwellings', 'Dwellings', GREEN], ['Taxes on products', 'Taxes', GREY]],
    services: [['Goods producing industries', 'Goods', BLUE], ['Wholesale & retail trade', 'Wholesale & retail', YELLOW], ['Transportation & storage', 'Transport', NAVY],
      ['Accommodation & food services', 'Accomm. & food', LRED], ['Information & communications', 'Info & comms', PURPLE], ['Finance & insurance', 'Finance', GREEN],
      ['Real estate, professional services and administrative & support services', 'Real estate & business', LGREY], ['Other services industries', 'Other services', DBLUE],
      ['Ownership of dwellings', 'Dwellings', GREY], ['Taxes on products', 'Taxes', MGREY]],
  };
  J.seg('g-contrib', 'g-contrib');
  J.drawing('g-contrib-chart', () => {
    const c = C(), g = G(); if (!J.ready('g-contrib', c, g)) return;
    const set = SETS[J.state['g-contrib']] || SETS.broad;
    const d0 = (c[set[0][0]] || [{ date: '9999' }])[0].date;
    J.chart('g-contrib', { unit: 'ppt', q: true, zero: true, aria: 'Contributions to real GDP growth, y/y', series:
      [{ key: 'gdp', name: 'Real GDP, y/y', color: RED, suf: '%', top: true, rows: (g.real_yoy || []).filter((r) => r.date >= d0) }]
        .concat(set.slice().reverse().map(([k, n, col], i) => ({ key: k, name: n, color: col, bar: true, z: set.length - i, dec: 1, suf: 'ppt', rows: c[k] || [] }))) });
  });

  // Tables 1 and 2: rows and labels in index.html (<tr data-k="series_no">); this fills the cells and the quarter
  const fill = (calc, tid, fmt) => {
    const tbl = document.getElementById(tid); if (!tbl) return;
    const D = dash.data(calc), rows = Array.from(tbl.querySelectorAll('tbody tr[data-k]'));
    const by = new Map(D.status === 'ok' ? D.data.map((r) => [r.series_no, r]) : []);
    rows.forEach((tr) => tr.querySelectorAll('td[data-c]').forEach((td) => {
      const r = by.get(tr.dataset.k), v = r ? r[td.dataset.c] : null;
      td.textContent = v == null ? '' : fmt(td.dataset.c, v);
      td.classList.toggle('neg', v != null && v < 0);
    }));
  };
  J.drawing('g-comp-table', () => fill('components_latest', 'g-comp-tbl', (c, v) => (c === 'real_level' ? d3.format(',.1f')(v) : J.f1(v))));
  J.drawing('g-exp-table', () => fill('expenditure_latest', 'g-exp-tbl', (c, v) => (c === 'deflator_index' ? J.f1(v) : d3.format(',.1f')(v))));
  J.drawing('g-table-q', (el) => { const c = one('components_latest'); el.textContent = c ? qName(c[0].date) : '—'; });
  J.drawing('g-exp-q', (el) => { const c = one('expenditure_latest'); el.textContent = c ? qName(c[0].date) : '—'; });

  // Charts 1 and 2: annual GDP level and per capita from 1960 (sg_gdp_annual: SingStat M015721, M015031, M015101, M015891,
  // M015121), real (chained 2015 dollars), nominal (current prices) and US$ (current prices; per capita also real), as SingStat publishes them.
  // Pre-Covid trend (calculated) on the real views: the 2019 value carried forward at the average annual growth of
  // 2014-2019 ((2019 / 2014)^(1/5) - 1), dashed, to the last year shown. As on the Malaysia page.
  const A = () => J.memo('sg_gdp_annual', (d) => {
    const o = {};
    d.forEach((r) => Object.keys(r).forEach((k) => { if (k === 'date') return; const v = J.num(r[k]); if (v != null) (o[k] = o[k] || []).push({ date: String(r.date).slice(0, 10), v }); }));
    Object.values(o).forEach((a) => a.sort((x, y) => (x.date < y.date ? -1 : 1)));
    return o;
  });
  function trendOf(main) {
    const at = (y) => main.find((r) => r.date.startsWith(String(y)));
    const b0 = at(2014), b1 = at(2019); if (!b0 || !b1) return null;
    const g = Math.pow(b1.v / b0.v, 1 / 5), last = +main[main.length - 1].date.slice(0, 4);
    const rows = []; for (let y = 2019; y <= last; y++) rows.push({ date: `${y}-01-01`, v: b1.v * Math.pow(g, y - 2019) });
    return rows;
  }
  // the trend's label: the text of the page element lblId (hidden; edit it with the pencil), drawn into the chart so the
  // PNG carries it, above the dashed line, turned to its direction, centred between two gridlines
  function trendLabel(id, lblId, on) {
    const lbl = document.getElementById(lblId); if (!lbl) return;
    lbl.style.visibility = 'hidden';
    const svg = document.querySelector(`#${id}-chart svg`);
    const tp = on && svg && [...svg.querySelectorAll('path')].find((p) => p.getAttribute('stroke-dasharray') === '5 4');
    if (!tp) return;
    const Ln = tp.getTotalLength();
    const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    t.setAttribute('text-anchor', 'middle'); t.setAttribute('class', 'g-lbl-svg'); t.style.fill = RED;
    t.style.stroke = '#fff'; t.style.strokeWidth = '4px'; t.style.paintOrder = 'stroke'; t.style.strokeLinejoin = 'round';
    t.textContent = lbl.textContent; svg.appendChild(t);
    const at = (f) => {
      const a = tp.getPointAtLength(Ln * Math.max(0, f - 0.05)), c = tp.getPointAtLength(Ln * Math.min(1, f + 0.05)), m = tp.getPointAtLength(Ln * f);
      t.setAttribute('transform', `translate(${m.x},${m.y}) rotate(${Math.atan2(c.y - a.y, c.x - a.x) * 180 / Math.PI}) translate(0,-8)`);
      return t.getBoundingClientRect();
    };
    const grid = [...svg.querySelectorAll('line')].filter((l) => l.getAttribute('y1') === l.getAttribute('y2') && +l.getAttribute('x2') - +l.getAttribute('x1') > 100)
      .map((l) => l.getBoundingClientRect().top).sort((x, y) => x - y);
    const mids = grid.slice(1).map((y, i) => (y + grid[i]) / 2);
    let best = 0.6, bestD = Infinity;
    if (mids.length) for (let f = 0.4; f <= 0.8001; f += 0.02) { const b = at(f), cy = (b.top + b.bottom) / 2, d = Math.min(...mids.map((y) => Math.abs(y - cy))); if (d < bestD) { bestD = d; best = f; } }
    at(best);
  }
  const VIEW = {
    'g-level': { real: ['gdp_real', 'Real GDP', 'S$ bn, chained 2015 dollars', 0], nominal: ['gdp_nominal', 'Nominal GDP', 'S$ bn', 0], usd: ['gdp_usd', 'Nominal GDP, US$', 'US$ bn', 0] },
    'g-pc': { real: ['pc_real', 'Real GDP per capita', "S$ '000, chained 2015 dollars", 1], nominal: ['pc_nominal', 'GDP per capita', "S$ '000", 1], real_usd: ['pc_real_usd', 'Real GDP per capita, US$', "US$ '000, chained 2015 dollars", 1], usd: ['pc_usd', 'GDP per capita, US$', "US$ '000", 1] },
  };
  const TWORD = { real: 'real', nominal: 'nominal', real_usd: 'real', usd: 'nominal' };
  ['g-level', 'g-pc'].forEach((card) => {
    J.seg(card, card);
    J.drawing(`${card}-chart`, () => {
      const a = A(); if (!J.ready(card, a)) return;
      J.state.annual[card] = true;
      const v = J.state[card] in VIEW[card] ? J.state[card] : 'real', [k, name, unit, dec] = VIEW[card][v];
      const main = (a[k] || []).map((r) => ({ date: r.date, v: r.v / 1000 }));
      const series = [{ key: 'v', name, color: RED, dec, nolegend: true, rows: main }];
      const tr = v === 'real' || v === 'real_usd' ? trendOf(main) : null;
      if (tr) series.push({ key: 'trend', name: 'Pre-Covid trend', color: RED, dash: '5 4', dec, nolegend: true, nodots: true, rows: tr });
      J.chart(card, { unit, a: true, aria: `Singapore ${name}, annual`, series });
      trendLabel(card, `${card}-trendlbl`, !!tr);
      dash.draw(`${card}-t`);      // the title's real/nominal word follows the toggle
    });
    J.drawing(`${card}-t`, (el) => { el.textContent = TWORD[J.state[card]] || 'real'; });
  });
})();
