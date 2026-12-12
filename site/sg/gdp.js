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

  // Chart 3, GDP growth, on the Malaysia page's model: Quarterly (real and nominal GDP y/y as published, M015631; deflator
  // y/y calculated from the published index), q/q SA (real GDP, M015902) and Annual (y/y of SingStat's annual levels from
  // 1961, deflator from their ratio, all calculated, with a YTD point from the quarterly levels, not seasonally adjusted).
  J.seg('g-growth', 'g-growth');
  J.drawing('g-growth-chart', () => {
    const v = J.state['g-growth'], g = G();
    J.startOver['g-growth'] = v === 'A' ? J.setting('g-growth', 'startAnnual', '1961-01-01') : J.setting('g-growth', 'start', '2016-01-01');
    if (v === 'A') {
      const a = A(); if (!J.ready('g-growth', g, a)) return;
      J.state.annual['g-growth'] = true;
      const r = a.gdp_real || [], n = a.gdp_nominal || [], nm = new Map(n.map((x) => [x.date, x.v]));
      const real = annChange(r), nom = annChange(n);
      const dl = r.filter((x) => nm.get(x.date)).map((x) => ({ date: x.date, v: nm.get(x.date) / x.v })), defl = annChange(dl);
      const yr = ytdQ(real, (s) => pct(s('real_level_orig'), s('real_level_orig', true)));
      const yn = ytdQ(nom, (s) => pct(s('nominal_level_orig'), s('nominal_level_orig', true)));
      const yd = ytdQ(defl, (s) => pct(s('nominal_level_orig') / s('real_level_orig'), s('nominal_level_orig', true) / s('real_level_orig', true)));
      if (yr) real.push(yr); if (yn) nom.push(yn); if (yd) defl.push(yd);
      J.chart('g-growth', { off: 'g-growth-A', unit: '% y/y', zero: true, a: true, aria: 'Singapore GDP growth, annual', series: [
        { key: 'real', name: 'Real GDP', color: BLUE, suf: '%', rows: real },
        { key: 'nom', name: 'Nominal GDP', color: RED, suf: '%', rows: nom },
        { key: 'defl', name: 'GDP deflator', color: YELLOW, suf: '%', rows: defl }] });
      return;
    }
    if (!J.ready('g-growth', g)) return;
    J.state.annual['g-growth'] = false;
    if (v === 'S') {
      J.chart('g-growth', { off: 'g-growth-S', unit: '% q/q, seasonally adjusted', zero: true, q: true, aria: 'Singapore real GDP growth, seasonally adjusted, quarterly', series: [
        { key: 'sa', name: 'Real GDP, SA', color: BLUE, bar: true, suf: '%', rows: g.real_qoq || [] }] });
      return;
    }
    const ix = g.deflator_index || [], at = new Map(ix.map((x) => [x.date, x.v]));
    const defl = ix.map((x) => { const p = at.get(`${+x.date.slice(0, 4) - 1}${x.date.slice(4)}`); return p ? { date: x.date, v: (x.v / p - 1) * 100 } : null; }).filter(Boolean);
    J.chart('g-growth', { off: 'g-growth-Q', unit: '% y/y', zero: true, q: true, aria: 'Singapore GDP growth, quarterly', series: [
      { key: 'real', name: 'Real GDP', color: BLUE, suf: '%', rows: g.real_yoy || [] },
      { key: 'nom', name: 'Nominal GDP', color: RED, suf: '%', rows: g.nominal_yoy || [] },
      { key: 'defl', name: 'GDP deflator', color: YELLOW, suf: '%', rows: defl }] });
  });
  // Charts 5 and 6: GDP level, not seasonally adjusted and seasonally adjusted, S$ million per quarter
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
  // Chart 4: GDP deflator, 2015 = 100 (published as an index), and its y/y change on the right axis (calculated: the index
  // against the same quarter a year earlier; SingStat publishes no deflator growth rate)
  J.drawing('g-defl-chart', () => {
    const g = G(); if (!J.ready('g-defl', g)) return;
    const ix = g.deflator_index || [], at = new Map(ix.map((r) => [r.date, r.v]));
    const yoy = ix.map((r) => { const p = at.get(`${+r.date.slice(0, 4) - 1}${r.date.slice(4)}`); return p ? { date: r.date, v: (r.v / p - 1) * 100 } : null; }).filter(Boolean);
    J.chart('g-defl', { unit: '2015 = 100', unitR: '% y/y', q: true, aria: 'Singapore GDP deflator and its y/y change', series: [
      { key: 'v', name: 'Deflator', color: NAVY, rows: ix },
      { key: 'y', name: 'y/y (RHS)', color: RED, right: true, suf: '%', rows: yoy }] });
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
    t.setAttribute('text-anchor', 'middle'); t.setAttribute('class', 'g-lbl-svg'); t.style.fill = tp.getAttribute('stroke') || RED;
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
  // Each chart: a "Series" dropdown (any combination, ticked in index.html) and a Level | Annual change toggle.
  // Annual change: y/y of the annual levels (calculated). YTD point (calculated) for real and nominal GDP: the quarters of
  // the latest year so far, summed (SingStat quarterly levels, not seasonally adjusted, sg_gdp), against the same quarters a
  // year earlier. No YTD for US$ or per capita: SingStat publishes neither quarterly.
  const MONQ = ['Mar', 'Jun', 'Sep', 'Dec'];
  // YTD (calculated) from SingStat's quarterly GDP: the quarters of the latest year so far against the same quarters a year
  // earlier; f(sum) takes a summing function s(field, prevYear) and returns the growth. null when the year is complete.
  const ytdQ = (ann, f) => {
    const g = G(); if (!g || g === 'bad') return null;
    const q = g.real_level_orig || []; if (!q.length) return null;
    const last = q[q.length - 1].date, Y = +last.slice(0, 4), n = (+last.slice(5, 7) + 2) / 3;
    if (n === 4 || ann.some((r) => +r.date.slice(0, 4) === Y)) return null;
    const s = (field, prev) => { const v = (g[field] || []).filter((r) => +r.date.slice(0, 4) === (prev ? Y - 1 : Y) && +r.date.slice(5, 7) <= 3 * n); return v.length === n ? d3.sum(v, (r) => r.v) : null; };
    const v = f(s);
    return v == null || !isFinite(v) ? null : { date: `${Y}-01-01`, v, h: true, t: `Jan–${MONQ[n - 1]} ${Y}` };
  };
  const pct = (a, b) => (a != null && b ? (a / b - 1) * 100 : null);
  const annChange = (lv) => { const at = new Map(lv.map((r) => [+r.date.slice(0, 4), r.v])); return lv.filter((r) => at.get(+r.date.slice(0, 4) - 1)).map((r) => ({ date: r.date, v: (r.v / at.get(+r.date.slice(0, 4) - 1) - 1) * 100 })); };

  // Chart 1, GDP level: "Series" dropdown (any combination, ticked in index.html) and Level | Annual change.
  // Annual change: y/y of the annual levels (calculated), with a YTD point for real and nominal (from quarterly levels,
  // not seasonally adjusted); none for US$, which SingStat publishes annually only.
  const LV = [['real', 'gdp_real', 'Real', NAVY, 'real_level_orig'], ['nominal', 'gdp_nominal', 'Nominal', RED, 'nominal_level_orig'], ['usd', 'gdp_usd', 'US$', BLUE]];
  J.state['g-gdplv'] = J.state['g-gdplv'] || J.setting('g-gdplv', 'view', 'level');
  J.seg('g-gdplv', 'g-gdplv');
  const lvOff = () => J.state.extOff['g-gdplv-dd'] || (J.state.extOff['g-gdplv-dd'] = { nominal: true, usd: true });
  J.drawing('g-gdplv-chart', () => {
    const a = A(); if (!J.ready('g-gdplv', a)) return;
    J.state.annual['g-gdplv'] = true;
    const off = lvOff(), chg = J.state['g-gdplv'] === 'change';
    document.querySelectorAll('#g-gdplv-dd input[data-k]').forEach((x) => { x.checked = !off[x.dataset.k]; });
    const on = LV.filter(([k]) => !off[k]), series = [];
    let anyTrend = false;
    on.forEach(([k, f, name, color, qf]) => {
      const lv = (a[f] || []).map((r) => ({ date: r.date, v: r.v / 1000 }));
      if (chg) {
        const rows = annChange(lv), y = qf ? ytdQ(rows, (s) => pct(s(qf), s(qf, true))) : null; if (y) rows.push(y);
        series.push({ key: k, name, color, suf: '%', rows });
        return;
      }
      series.push({ key: k, name, color, dec: 0, rows: lv });
      const tr = k === 'real' ? trendOf(lv) : null;
      if (tr) { anyTrend = true; series.push({ key: 'real_tr', ok: k, name: 'Pre-Covid trend', color, dash: '5 4', dec: 0, nolegend: true, nodots: true, rows: tr }); }
    });
    const unit = chg ? '% y/y' : on.every(([k]) => k !== 'usd') ? 'S$ bn' : on.every(([k]) => k === 'usd') ? 'US$ bn' : 'S$ bn, US$ bn';
    J.chart('g-gdplv', { off: 'g-gdplv-key', plain: true, a: true, zero: chg, unit, aria: `Singapore GDP, ${chg ? 'annual change' : 'level'}`, series });
    trendLabel('g-gdplv', 'g-gdplv-trendlbl', anyTrend);
  });
  { const dd = document.getElementById('g-gdplv-dd');
    if (dd) {
      dd.addEventListener('change', (e) => { const x = e.target.closest('input[data-k]'); if (!x) return; lvOff()[x.dataset.k] = !x.checked; dash.draw('g-gdplv-chart'); });
      document.addEventListener('click', (e) => { if (dd.hasAttribute('open') && !dd.contains(e.target)) dd.removeAttribute('open'); });
    } }

  // Chart 2, GDP per capita: Real and Nominal in the tick-box legend; S$ | US$ and Level | Annual change toggles.
  // Annual change: y/y of the annual levels (calculated); no YTD (per capita GDP is published annually only).
  J.seg('g-gdppc-cur', 'g-gdppc-cur');
  J.state['g-gdppc'] = J.state['g-gdppc'] || J.setting('g-gdppc', 'view', 'level');
  J.seg('g-gdppc', 'g-gdppc');
  { const el = document.getElementById('g-gdppc-cur-seg'); if (el) el.addEventListener('click', () => dash.draw('g-gdppc-chart')); }
  J.drawing('g-gdppc-chart', () => {
    const a = A(); if (!J.ready('g-gdppc', a)) return;
    J.state.annual['g-gdppc'] = true;
    const usd = J.state['g-gdppc-cur'] === 'usd', chg = J.state['g-gdppc'] === 'change', dec = 1;
    const lv = (f) => (a[f] || []).map((r) => ({ date: r.date, v: r.v / 1000 }));
    const real = lv(usd ? 'pc_real_usd' : 'pc_real'), nom = lv(usd ? 'pc_usd' : 'pc_nominal');
    const series = chg
      ? [{ key: 'real', name: 'Real', color: NAVY, suf: '%', rows: annChange(real) }, { key: 'nominal', name: 'Nominal', color: RED, suf: '%', rows: annChange(nom) }]
      : [{ key: 'real', name: 'Real', color: NAVY, dec, rows: real }, { key: 'nominal', name: 'Nominal', color: RED, dec, rows: nom }];
    const tr = chg ? null : trendOf(real);
    if (tr) series.push({ key: 'real_tr', ok: 'real', name: 'Pre-Covid trend', color: NAVY, dash: '5 4', dec, nolegend: true, nodots: true, rows: tr });
    J.chart('g-gdppc', { off: `g-gdppc-${chg ? 'c' : 'l'}`, a: true, zero: chg, unit: chg ? '% y/y' : usd ? "US$ '000" : "S$ '000",
      aria: `Singapore GDP per capita, ${usd ? 'US$' : 'S$'}, ${chg ? 'annual change' : 'level'}`, series });
    trendLabel('g-gdppc', 'g-gdppc-trendlbl', !!tr && !(J.state.extOff[`g-gdppc-l`] || {}).real);
  });
})();
