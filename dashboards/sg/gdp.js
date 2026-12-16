// Singapore GDP tab: SingStat quarterly national accounts, all as published (sg_gdp, sg_gdp_exp; source sg_gdp_singstat in
// AsiaDecoded/asia-vitals). Rebuilt on the shared template (11 Dec 2026) with the same tiles, charts and tables as before.

const SG_N = (v) => (v === '' || v == null ? null : Number(v));

// GDP by industry and expenditure table (Indonesia's layout). Row keys: i + SingStat industry series number (sg_gdp),
// e + expenditure series number (sg_gdp_exp). Balancing items have no meaningful y/y: shown as % of nominal GDP.
const SG_BAL = /inventories|net exports|discrepancy/i;
const SG_IDX = (rows, f) => { const m = new Map(); rows.forEach((r) => { const v = SG_N(r[f]); if (v != null) m.set(`${r.series_no}|${r.date}`, v); }); return m; };
const SG_BACK = (d, y) => `${+d.slice(0, 4) - y}${d.slice(4)}`;
dash.calc('gdp_table', {
  title: 'GDP by industry and expenditure, quarterly',
  description: 'One row per component and quarter: industries real y/y as published (M015631); expenditure components real y/y calculated from the chained real level, not seasonally adjusted (M014811); changes in inventories, net exports and the statistical discrepancy as % of nominal GDP (calculated). Imports have no better direction.',
  inputs: ['sg_gdp', 'sg_gdp_exp', 'sg_gdp_exp_detail', 'sg_gdp_wts', 'sg_gdp_iip'],
  fn: (sg_gdp, sg_gdp_exp, sg_gdp_exp_detail, sg_gdp_wts, sg_gdp_iip) => {
    const out = [];
    sg_gdp_iip.forEach((r) => { const v = SG_N(r.yoy); if (v != null) out.push({ indicator: `m${r.series_no}`, measure: 'yoy', better: 'up', dec: 1, freq: 'Q', date: r.date, value: v }); });
    sg_gdp_wts.forEach((r) => { const v = SG_N(r.real_yoy); if (v != null) out.push({ indicator: `w${r.block[0]}${r.series_no}`, measure: 'yoy', better: 'up', dec: 1, freq: 'Q', date: r.date, value: v }); });
    const DR = SG_IDX(sg_gdp_exp_detail.map((r) => ({ ...r, series_no: `${r.block}|${r.series_no}` })), 'real_level_orig');
    sg_gdp_exp_detail.forEach((r) => {
      const sn = `${r.block}|${r.series_no}`, a = DR.get(`${sn}|${r.date}`), b = DR.get(`${sn}|${SG_BACK(r.date, 1)}`);
      if (a > 0 && b > 0) out.push({ indicator: `${r.block === 'pce' ? 'p' : 'f'}${r.series_no}`, measure: 'yoy', better: 'up', dec: 1, freq: 'Q', date: r.date, value: (a / b - 1) * 100 });
    });
    sg_gdp.forEach((r) => { const v = SG_N(r.real_yoy); if (v != null) out.push({ indicator: `i${r.series_no}`, measure: 'yoy', better: 'up', dec: 1, freq: 'Q', date: r.date, value: v }); });
    const R = SG_IDX(sg_gdp_exp, 'real_level_orig'), N = SG_IDX(sg_gdp_exp, 'nominal_level_orig');
    sg_gdp_exp.forEach((r) => {
      const k = `e${r.series_no}`;
      if (SG_BAL.test(r.component)) {
        const v = N.get(`${r.series_no}|${r.date}`), g = N.get(`1|${r.date}`);
        if (v != null && g) out.push({ indicator: k, measure: 'pct', better: 'none', dec: 1, freq: 'Q', date: r.date, value: (v / g) * 100 });
        return;
      }
      const a = R.get(`${r.series_no}|${r.date}`), b = R.get(`${r.series_no}|${SG_BACK(r.date, 1)}`);
      if (a != null && b > 0 && a > 0) out.push({ indicator: k, measure: 'yoy', better: /imports/i.test(r.component) ? 'none' : 'up', dec: 1, freq: 'Q', date: r.date, value: (a / b - 1) * 100 });
    });
    // domestic demand (her request 16 Dec 2026): total consumption plus gross capital formation, real levels (chained 2015
    // dollars, not seasonally adjusted) summed, y/y (calculated; chained levels do not add exactly, so it is close, not exact)
    const DD = (d) => { const c = R.get(`1.1|${d}`), k = R.get(`1.2|${d}`); return c != null && k != null ? c + k : null; };
    Array.from(new Set(sg_gdp_exp.map((r) => r.date))).forEach((d) => {
      const a = DD(d), b = DD(SG_BACK(d, 1));
      if (a > 0 && b > 0) out.push({ indicator: 'edd', measure: 'yoy', better: 'up', dec: 1, freq: 'Q', date: d, value: (a / b - 1) * 100 });
    });
    return out;
  },
});
dash.calc('gdp_table_4q', {
  title: 'Shares and contributions, latest four quarters',
  description: 'Per component (calculated): share of nominal GDP, the mean of the latest four quarters of nominal value / nominal GDP x 100 (current prices, not seasonally adjusted); contribution to real GDP y/y, the mean of the latest four quarters of SingStat\'s published contributions (industries only: the levels are chained, so none is calculated for expenditure).',
  inputs: ['sg_gdp', 'sg_gdp_exp', 'sg_gdp_exp_detail'],
  fn: (sg_gdp, sg_gdp_exp, sg_gdp_exp_detail) => {
    const mean = (v) => (v.length === 4 && v.every((x) => x != null) ? v.reduce((a, x) => a + x, 0) / 4 : null);
    const out = [];
    { // detail under private consumption and GFCF: shares of the expenditure-side nominal GDP
      const G = SG_IDX(sg_gdp_exp, 'nominal_level_orig');
      const q4 = Array.from(new Set(sg_gdp_exp.filter((r) => r.series_no === '1' && SG_N(r.nominal_level_orig) != null).map((r) => r.date))).sort().slice(-4);
      const N = SG_IDX(sg_gdp_exp_detail.map((r) => ({ ...r, series_no: `${r.block}|${r.series_no}` })), 'nominal_level_orig');
      Array.from(new Set(sg_gdp_exp_detail.map((r) => `${r.block}|${r.series_no}`))).forEach((sn) => {
        const share = mean(q4.map((d) => { const v = N.get(`${sn}|${d}`), g = G.get(`1|${d}`); return v == null || !g ? null : (v / g) * 100; }));
        const [blk, no] = sn.split('|');
        out.push({ code: `${blk === 'pce' ? 'p' : 'f'}${no}`, share_4q: share, contrib_4q: null });
      });
    }
    [['i', sg_gdp, true], ['e', sg_gdp_exp, false]].forEach(([pre, rows, ind]) => {
      const q4 = Array.from(new Set(rows.filter((r) => r.series_no === '1' && SG_N(r.nominal_level_orig) != null).map((r) => r.date))).sort().slice(-4);
      const N = SG_IDX(rows, 'nominal_level_orig'), C = ind ? SG_IDX(rows, 'contrib_yoy') : null;
      Array.from(new Set(rows.map((r) => r.series_no))).forEach((sn) => {
        const share = mean(q4.map((d) => { const v = N.get(`${sn}|${d}`), g = N.get(`1|${d}`); return v == null || !g ? null : (v / g) * 100; }));
        const contrib = C && sn !== '1' ? mean(q4.map((d) => (C.has(`${sn}|${d}`) ? C.get(`${sn}|${d}`) : null))) : null;
        out.push({ code: `${pre}${sn}`, share_4q: share, contrib_4q: contrib });
      });
      if (!ind) { // domestic demand: total consumption plus gross capital formation, nominal, as a share of nominal GDP
        const share = mean(q4.map((d) => { const c = N.get(`1.1|${d}`), k = N.get(`1.2|${d}`), g = N.get(`1|${d}`); return c == null || k == null || !g ? null : ((c + k) / g) * 100; }));
        out.push({ code: 'edd', share_4q: share, contrib_4q: null });
      }
    });
    return out;
  },
});
dash.calc('gdp_cagr5', {
  title: 'Five-year compound growth, real',
  description: 'Per component (calculated): compound annual growth of the real level, chained 2015 dollars, not seasonally adjusted, in the latest quarter against the same quarter five years earlier, (latest / earlier)^(1/5) - 1, in %. None for balancing items or non-positive levels.',
  inputs: ['sg_gdp', 'sg_gdp_exp', 'sg_gdp_exp_detail'],
  fn: (sg_gdp, sg_gdp_exp, sg_gdp_exp_detail) => {
    const out = [];
    { // detail under private consumption and GFCF
      const R = SG_IDX(sg_gdp_exp_detail.map((r) => ({ ...r, series_no: `${r.block}|${r.series_no}` })), 'real_level_orig');
      const last = sg_gdp_exp_detail.reduce((m, r) => (r.date > m ? r.date : m), '');
      Array.from(new Set(sg_gdp_exp_detail.map((r) => `${r.block}|${r.series_no}`))).forEach((sn) => {
        const a = R.get(`${sn}|${last}`), b = R.get(`${sn}|${SG_BACK(last, 5)}`), [blk, no] = sn.split('|');
        out.push({ code: `${blk === 'pce' ? 'p' : 'f'}${no}`, cagr: a > 0 && b > 0 ? (Math.pow(a / b, 0.2) - 1) * 100 : null });
      });
    }
    [['i', sg_gdp], ['e', sg_gdp_exp]].forEach(([pre, rows]) => {
      const last = rows.filter((r) => r.series_no === '1' && SG_N(r.real_level_orig) != null).reduce((m, r) => (r.date > m ? r.date : m), '');
      const R = SG_IDX(rows, 'real_level_orig'), names = new Map(rows.map((r) => [r.series_no, r.component]));
      names.forEach((comp, sn) => {
        const a = R.get(`${sn}|${last}`), b = R.get(`${sn}|${SG_BACK(last, 5)}`);
        out.push({ code: `${pre}${sn}`, cagr: a > 0 && b > 0 && !SG_BAL.test(comp) ? (Math.pow(a / b, 0.2) - 1) * 100 : null });
      });
      if (pre === 'e') { // domestic demand: summed real levels of total consumption and gross capital formation
        const s = (d) => { const c = R.get(`1.1|${d}`), k = R.get(`1.2|${d}`); return c != null && k != null ? c + k : null; };
        const a = s(last), b = s(SG_BACK(last, 5));
        out.push({ code: 'edd', cagr: a > 0 && b > 0 ? (Math.pow(a / b, 0.2) - 1) * 100 : null });
      }
    });
    return out;
  },
});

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

// 5-year CAGR (calculated, her request 14 Dec 2026): real level, not seasonally adjusted (chained 2015 dollars), in the
// latest quarter against the same quarter five years earlier, (latest / earlier)^(1/5) - 1, in %.
const SG_CAGR5 = (rows, last) => {
  const was = `${+last.slice(0, 4) - 5}${last.slice(4)}`, m = new Map();
  rows.forEach((r) => { if (r.date === was) m.set(r.series_no, SG_N(r.real_level_orig)); });
  // none for balancing items (changes in inventories, net exports, statistical discrepancy) or non-positive levels
  const SKIP = /inventories|net exports|discrepancy/i;
  return (r) => { const a = SG_N(r.real_level_orig), b = m.get(r.series_no); return a > 0 && b > 0 && !SKIP.test(r.component) ? (Math.pow(a / b, 1 / 5) - 1) * 100 : null; };
};

dash.calc('components_latest', {
  title: 'Industries, latest quarter',
  description: 'Every industry row of sg_gdp in the latest quarter, as published, and the 5-year CAGR of real GDP (calculated: real level, not seasonally adjusted, against the same quarter five years earlier).',
  inputs: ['sg_gdp'],
  fn: (sg_gdp) => {
    const last = sg_gdp.reduce((m, r) => (r.date > m ? r.date : m), ''), cagr = SG_CAGR5(sg_gdp, last);
    return sg_gdp.filter((r) => r.date === last).sort((x, y) => Number(x.order) - Number(y.order)).map((r) => ({
      component: r.component, series_no: r.series_no, date: r.date, depth: Number(r.depth),
      real_level: SG_N(r.real_level), real_qoq: SG_N(r.real_qoq), real_qoq_ann: SG_N(r.real_qoq_ann), real_yoy: SG_N(r.real_yoy),
      nominal_yoy: SG_N(r.nominal_yoy), contrib_yoy: SG_N(r.contrib_yoy), deflator_index: SG_N(r.deflator_index), cagr5: cagr(r),
    }));
  },
});

dash.calc('expenditure_latest', {
  title: 'Expenditure, latest quarter',
  description: 'Every expenditure component of sg_gdp_exp in the latest quarter, as published, and the 5-year CAGR of the real level (calculated: not seasonally adjusted, against the same quarter five years earlier).',
  inputs: ['sg_gdp_exp'],
  fn: (sg_gdp_exp) => {
    const last = sg_gdp_exp.reduce((m, r) => (r.date > m ? r.date : m), ''), cagr = SG_CAGR5(sg_gdp_exp, last);
    return sg_gdp_exp.filter((r) => r.date === last).sort((x, y) => Number(x.order) - Number(y.order)).map((r) => ({
      component: r.component, series_no: r.series_no, date: r.date, depth: Number(r.depth),
      real_level_orig: SG_N(r.real_level_orig), real_level: SG_N(r.real_level), nominal_level_orig: SG_N(r.nominal_level_orig),
      deflator_index: SG_N(r.deflator_index), cagr5: cagr(r),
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
    const g = {}, c = {}, b = {};
    const BROAD = ['GDP', 'Goods producing industries', 'Services producing industries', 'Ownership of dwellings', 'Taxes on products', 'Manufacturing', 'Construction', 'Wholesale trade', 'Transportation & storage', 'Finance & insurance', 'Gross value added at basic prices'];
    d.forEach((r) => {
      if (BROAD.includes(r.component)) ['real_yoy', 'real_qoq', 'real_level_orig', 'nominal_level_orig', 'contrib_yoy'].forEach((k) => { const v = J.num(r[k]); if (v == null) return; const o = (b[r.component] = b[r.component] || {}); (o[k] = o[k] || []).push({ date: r.date, v }); });
      if (r.component === 'GDP') Object.keys(r).forEach((k) => { const v = J.num(r[k]); if (v == null || ['order', 'depth'].includes(k)) return; (g[k] = g[k] || []).push({ date: r.date, v }); });
      const v = J.num(r.contrib_yoy); if (v != null) (c[r.component] = c[r.component] || []).push({ date: r.date, v });
    });
    [g, c].concat(Object.values(b)).forEach((o) => Object.values(o).forEach((a) => a.sort((x, y) => (x.date < y.date ? -1 : 1))));
    // levels in S$ billion (the published S$ million divided by 1,000) so the axis labels fit
    ['real_level', 'nominal_level', 'real_level_orig', 'nominal_level_orig'].forEach((k) => { g[`${k}_bn`] = (g[k] || []).map((r) => ({ date: r.date, v: r.v / 1000 })); });
    return { g, c, b };
  });
  const B = () => { const m = M(); return m && m !== 'bad' ? m.b : m; };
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
    const hu = !r || r.up.length < 2, hd = !r || !r.down.length;   // set only on change: a repeat set is a mutation
    if (up && up.hidden !== hu) up.hidden = hu;
    if (dr && dr.hidden !== hd) dr.hidden = hd;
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
  // Table, GDP by industry and expenditure: rows and labels in index.html (<tr data-k="i|e + series number">);
  // J.sparkTable fills the sparkline, latest value and typical range; this fills contribution, share and CAGR cells.
  J.drawing('g-gtab-table', () => {
    J.sparkTable('g-gtab', 'gdp_table');
    const T = dash.data('gdp_table_4q'), C = dash.data('gdp_cagr5');
    const by = T.status === 'ok' ? new Map(T.data.map((r) => [r.code, r])) : new Map();
    const cg = C.status === 'ok' ? new Map(C.data.map((r) => [r.code, r.cagr])) : new Map();
    const f = (v) => (v == null ? '' : J.f1(v).replace(/^-0\.0$/, '0.0'));
    document.querySelectorAll('#g-gtab-table tbody tr[data-k]').forEach((tr) => {
      const r = by.get(tr.dataset.k);
      tr.querySelectorAll('[data-c="share"], [data-c="contrib"], [data-c="cagr"]').forEach((td) => {
        const c = td.dataset.c;
        td.textContent = f(c === 'cagr' ? cg.get(tr.dataset.k) : r ? r[c === 'share' ? 'share_4q' : 'contrib_4q'] : null);
      });
    });
  });
  // collapsible group headings (Industry, Expenditure): the button is in the HTML; only aria-expanded and hidden change
  document.querySelectorAll('#g-gtab-table tr.g-grp').forEach((g) => {
    const b = g.querySelector('.g-grp-btn'); if (!b) return;
    b.addEventListener('click', () => {
      const open = b.getAttribute('aria-expanded') !== 'true';
      b.setAttribute('aria-expanded', String(open));
      const ddOpen = (document.querySelector('#g-gtab-table .g-dd-btn') || { getAttribute: () => 'true' }).getAttribute('aria-expanded') === 'true';
      for (let r = g.nextElementSibling; r && !r.classList.contains('g-grp') && !r.classList.contains('gdp'); r = r.nextElementSibling) {
        const h = !open || (r.classList.contains('dd-c') && !ddOpen); if (r.hidden !== h) r.hidden = h;
      }
    });
  });
  // Domestic demand row (her request 16 Dec 2026): its button folds the rows marked dd-c (consumption and capital
  // formation, with their detail); only aria-expanded and hidden change
  document.querySelectorAll('#g-gtab-table .g-dd-btn').forEach((b) => b.addEventListener('click', () => {
    const open = b.getAttribute('aria-expanded') !== 'true';
    b.setAttribute('aria-expanded', String(open));
    document.querySelectorAll('#g-gtab-table tr.dd-c').forEach((r) => { if (r.hidden !== !open) r.hidden = !open; });
  }));
  J.drawing('g-table-q', (el) => { const c = one('components_latest'); el.textContent = c ? qName(c[0].date) : '—'; });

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
  function trendOf(main, to) {
    const at = (y) => main.find((r) => r.date.startsWith(String(y)));
    const b0 = at(2014), b1 = at(2019); if (!b0 || !b1) return null;
    const g = Math.pow(b1.v / b0.v, 1 / 5), last = to || +main[main.length - 1].date.slice(0, 4);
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

  // Chart 1, GDP level: "Series" dropdown (any combination, ticked in index.html); no legend (her choice, 12 Dec 2026).
  const LV = [['real', 'gdp_real', 'Real GDP', NAVY], ['nominal', 'gdp_nominal', 'Nominal GDP', RED], ['usd', 'gdp_usd', 'Nominal GDP, US$', BLUE]];
  const lvOff = () => J.state.extOff['g-gdplv-dd'] || (J.state.extOff['g-gdplv-dd'] = { nominal: true, usd: true });
  J.drawing('g-gdplv-chart', () => {
    const a = A(); if (!J.ready('g-gdplv', a)) return;
    J.state.annual['g-gdplv'] = true;
    const off = lvOff();
    document.querySelectorAll('#g-gdplv-dd input[data-k]').forEach((x) => { x.checked = !off[x.dataset.k]; });
    const on = LV.filter(([k]) => !off[k]), series = [];
    let anyTrend = false;
    on.forEach(([k, f, name, color]) => {
      const lv = (a[f] || []).map((r) => ({ date: r.date, v: r.v / 1000 }));
      series.push({ key: k, name, color, dec: 0, nolegend: true, rows: lv });
      const tr = k === 'real' ? trendOf(lv) : null;
      if (tr) { anyTrend = true; series.push({ key: 'real_tr', name: 'Pre-Covid trend', color, dash: '5 4', dec: 0, nolegend: true, nodots: true, rows: tr }); }
    });
    const unit = on.every(([k]) => k !== 'usd') ? 'S$ bn' : on.every(([k]) => k === 'usd') ? 'US$ bn' : 'S$ bn, US$ bn';
    J.chart('g-gdplv', { off: 'g-gdplv-key', a: true, unit, aria: 'Singapore GDP level, annual', series });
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
  // Chart 5, GDP by broad industry: goods producing, services producing, ownership of dwellings, taxes on products.
  // Growth: real y/y, quarterly as published (M015631), annual from the chained annual levels (M015721; calculated, with a
  // YTD point from the quarterly levels, not seasonally adjusted). Shares: % of nominal GDP (calculated; M015651 quarterly,
  // M015731 annual, YTD from the quarters). Contribution: SingStat's published contributions to real GDP growth (M015671
  // quarterly, M015741 annual): the levels are chained, so the parts are not added up here; no YTD for that reason.
  const AI = () => J.memo('sg_gdp_ind_annual', (d) => {
    const o = {};
    d.forEach((r) => ['real_level', 'nominal_level', 'contrib'].forEach((k) => { const v = J.num(r[k]); if (v == null) return; const c = (o[r.component] = o[r.component] || {}); (c[k] = c[k] || []).push({ date: String(r.date).slice(0, 10), v }); }));
    Object.values(o).forEach((c) => Object.values(c).forEach((a) => a.sort((x, y) => (x.date < y.date ? -1 : 1))));
    return o;
  });
  // colours in the template's order by legend position: blue, red, yellow, green, grey, navy, light grey
  const BPARTS = [['goods', 'Goods producing industries', 'Goods', RED], ['services', 'Services producing industries', 'Services', YELLOW],
    ['dwellings', 'Ownership of dwellings', 'Dwellings', NAVY], ['taxes', 'Taxes on products', 'Taxes', LGREY]];
  { const el = document.getElementById('g-contrib-vseg');
    if (el) {
      const btns = Array.from(el.querySelectorAll('button'));
      J.state['g-contribV'] = J.setting('g-contrib', 'show', (btns.find((x) => x.getAttribute('aria-pressed') === 'true') || btns[0]).dataset.v);
      btns.forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.v === J.state['g-contribV'])));
      el.addEventListener('click', (e) => { const x = e.target.closest('button'); if (!x) return; J.state['g-contribV'] = x.dataset.v; btns.forEach((y) => y.setAttribute('aria-pressed', String(y === x))); dash.draw('g-contrib-chart'); });
    } }
  J.seg('g-contrib', 'g-contrib');
  J.drawing('g-contrib-chart', () => {
    const view = J.state['g-contribV'] || 'G', An = J.state['g-contrib'] === 'A', b = B(), ai = AI();
    if (!J.ready('g-contrib', b, ai)) return;
    J.state.annual['g-contrib'] = An;
    const qv = (comp, f) => ((b[comp] || {})[f] || []);
    const av = (key, f) => ((ai[key] || {})[f] || []);
    const shareRows = (num, den) => { const m = new Map(den.map((r) => [r.date, r.v])); return num.filter((r) => m.get(r.date)).map((r) => ({ date: r.date, v: (r.v / m.get(r.date)) * 100 })); };
    // annual rows for a part (or GDP): key = file key, comp = sg_gdp component name
    const annRows = (key, comp) => {
      if (view === 'C') return av(key, 'contrib');
      if (view === 'S') {
        const rows = shareRows(av(key, 'nominal_level'), av('GDP', 'nominal_level'));
        const y = ytdQ(rows, () => { const s2 = (c, prev) => { const g = qv(c, 'nominal_level_orig'), Y = +((G().real_level_orig || []).slice(-1)[0] || { date: '0' }).date.slice(0, 4), n = (+((G().real_level_orig || []).slice(-1)[0] || { date: '0000-00' }).date.slice(5, 7) + 2) / 3; const v = g.filter((r) => +r.date.slice(0, 4) === (prev ? Y - 1 : Y) && +r.date.slice(5, 7) <= 3 * n); return v.length === n ? d3.sum(v, (r) => r.v) : null; }; const a = s2(comp), t = s2('GDP'); return a != null && t ? (a / t) * 100 : null; });
        if (y) rows.push(y);
        return rows;
      }
      const rows = annChange(av(key, 'real_level'));
      const y = ytdQ(rows, () => { const s2 = (c, prev) => { const g = qv(c, 'real_level_orig'), last = (G().real_level_orig || []).slice(-1)[0], Y = +last.date.slice(0, 4), n = (+last.date.slice(5, 7) + 2) / 3; const v = g.filter((r) => +r.date.slice(0, 4) === (prev ? Y - 1 : Y) && +r.date.slice(5, 7) <= 3 * n); return v.length === n ? d3.sum(v, (r) => r.v) : null; }; return pct(s2(comp), s2(comp, true)); });
      if (y) rows.push(y);
      return rows;
    };
    const qRows = (comp) => (view === 'C' ? qv(comp, 'contrib_yoy') : view === 'S' ? shareRows(qv(comp, 'nominal_level_orig'), qv('GDP', 'nominal_level_orig')) : qv(comp, 'real_yoy'));
    const rows = (key, comp) => (An ? annRows(key, comp) : qRows(comp));
    const gdpLine = An ? (view === 'C' ? av('GDP', 'contrib') : annRows('GDP', 'GDP')) : qv('GDP', 'real_yoy');
    const aria = `Singapore GDP by broad industry, ${view === 'S' ? 'shares of nominal GDP' : view === 'C' ? 'contributions to real growth' : 'real growth'}, ${An ? 'annual' : 'quarterly'}`;
    // Services ex WT (services less wholesale trade), in shares and contributions, which subtract exactly (nominal
    // shares and SingStat's published contributions add up). Wholesale trade is published from 2005 (contributions
    // 2006 annual, 2007 quarterly). Not in growth (chained levels do not add up; her choice 15 Dec).
    const ws = rows('wholesale', 'Wholesale trade'), wm = new Map(ws.map((r) => [r.date, r.v])), d0 = (ws[0] || { date: '9999' }).date;
    const minus = (rs) => rs.filter((r) => wm.has(r.date)).map((r) => ({ ...r, v: r.v - wm.get(r.date) }));
    const SVX = ['svx', 'Services ex WT', GREEN], WT = ['wholesale', 'Wholesale', GREY];
    // legend order: GDP, Goods, Services, Services ex WT, WT, Dwellings, Taxes (each where the view has it)
    if (view === 'S') {
      J.chart('g-contrib', { off: `g-contrib-S${An ? 'A' : 'Q'}`, unit: '% of GDP', q: !An, a: An, aria,
        series: [['goods', 'Goods', RED, rows('goods', 'Goods producing industries')], ['services', 'Services', YELLOW, rows('services', 'Services producing industries')],
          [...SVX, minus(rows('services', 'Services producing industries'))]]
          .map(([k, name, color, rs]) => ({ key: k, name, color, suf: '%', rows: rs })) });
    } else if (view === 'C') {
      const on = (rs) => rs.filter((r) => r.date >= d0);
      // stack from the bottom: goods, services ex WT, WT, dwellings, taxes
      const parts = [['goods', 'Goods', RED, on(rows('goods', 'Goods producing industries'))], [...SVX, minus(rows('services', 'Services producing industries'))],
        [...WT, ws], ['dwellings', 'Dwellings', NAVY, on(rows('dwellings', 'Ownership of dwellings'))], ['taxes', 'Taxes', LGREY, on(rows('taxes', 'Taxes on products'))]];
      J.chart('g-contrib', { off: `g-contrib-C${An ? 'A' : 'Q'}`, unit: 'ppt', zero: true, q: !An, a: An, aria,
        series: [{ key: 'gdp', name: 'GDP y/y', color: BLUE, top: true, suf: '%', rows: gdpLine.filter((r) => r.date >= d0) }]
          .concat(parts.map(([k, name, color, rs], i) => ({ key: k, name, color, bar: true, z: i, suf: ' ppt', rows: rs }))) });
    } else {
      const P = BPARTS.map(([k, c, name, color]) => ({ key: k, name, color, suf: '%', rows: rows(k, c) }));
      J.chart('g-contrib', { off: `g-contrib-G${An ? 'A' : 'Q'}`, unit: '% y/y', zero: true, q: !An, a: An, aria,
        series: [{ key: 'gdp', name: 'GDP', color: BLUE, suf: '%', rows: gdpLine }].concat(P.filter((x) => x.key !== 'taxes')) });
    }
  });

  // Chart 2, real GDP and real GVA growth: Quarterly (y/y as published, M015631), q/q SA (as published, M015902) and Annual
  // (y/y of SingStat's annual chained levels from 1961, calculated, with a YTD point from the quarterly NSA levels).
  J.seg('g-gva', 'g-gva');
  J.drawing('g-gva-chart', () => {
    const v = J.state['g-gva'], b = B(), GV = 'Gross value added at basic prices';
    J.startOver['g-gva'] = v === 'A' ? J.setting('g-gva', 'startAnnual', '1961-01-01') : J.setting('g-gva', 'start', '2016-01-01');
    const qv = (c, f) => ((b[c] || {})[f] || []);
    const leg = (gdp, gva, suf) => [{ key: 'gdp', name: 'Real GDP', color: BLUE, suf, rows: gdp }, { key: 'gva', name: 'Real GVA', color: RED, suf, rows: gva }];
    if (v === 'A') {
      const ai = AI(); if (!J.ready('g-gva', b, ai)) return;
      J.state.annual['g-gva'] = true;
      const last = (qv('GDP', 'real_level_orig').slice(-1)[0] || { date: '0000-00' }), Y = +last.date.slice(0, 4), n = (+last.date.slice(5, 7) + 2) / 3;
      const s2 = (c, prev) => { const v2 = qv(c, 'real_level_orig').filter((r) => +r.date.slice(0, 4) === (prev ? Y - 1 : Y) && +r.date.slice(5, 7) <= 3 * n); return v2.length === n ? d3.sum(v2, (r) => r.v) : null; };
      const ann = (key, c) => { const rows = annChange(((ai[key] || {}).real_level) || []); const y = ytdQ(rows, () => pct(s2(c), s2(c, true))); if (y) rows.push(y); return rows; };
      J.chart('g-gva', { off: 'g-gva-A', unit: '% y/y', zero: true, a: true, plain: true, aria: 'Singapore real GDP and GVA growth, annual', series: leg(ann('GDP', 'GDP'), ann('gva', GV), '%') });
      return;
    }
    if (!J.ready('g-gva', b)) return;
    J.state.annual['g-gva'] = false;
    const f = v === 'S' ? 'real_qoq' : 'real_yoy';
    J.chart('g-gva', { off: `g-gva-${v}`, unit: v === 'S' ? '% q/q, seasonally adjusted' : '% y/y', zero: true, q: true, plain: true,
      aria: `Singapore real GDP and GVA growth, ${v === 'S' ? 'q/q seasonally adjusted' : 'y/y'}, quarterly`, series: leg(qv('GDP', f), qv(GV, f), '%') });
  });

  // Chart 6, private consumption by purpose: Growth (real y/y from chained levels; quarterly NSA, annual with YTD) and
  // Shares (% of total private consumption at current prices; food = food & non-alcoholic beverages + alcoholic beverages
  // & tobacco + food serving services), all calculated from SingStat's published levels. Series dropdown picks the lines.
  const PCE = [['food', ['1.1'], 'Food', BLUE], ['fsvc', ['1.11'], 'Food svcs', RED], ['housing', ['1.4'], 'Housing', YELLOW], ['transport', ['1.7'], 'Transport', GREEN],
    ['recreation', ['1.9'], 'Recreation', GREY], ['abroad', ['1.14'], 'Abroad', NAVY]];
  const PCE_FOOD_S = ['1.1', '1.2', '1.11'];
  const PQ = () => J.memo('sg_gdp_exp_detail', (d) => {      // quarterly pce rows: {sn: {r: Map, n: Map}}
    const o = {};
    d.forEach((r) => { if (r.block !== 'pce') return; const x = (o[r.series_no] = o[r.series_no] || { r: new Map(), n: new Map() }); const a = J.num(r.real_level_orig), b = J.num(r.nominal_level_orig); if (a != null) x.r.set(r.date, a); if (b != null) x.n.set(r.date, b); });
    return o;
  });
  const PA = () => J.memo('sg_gdp_pce_annual', (d) => {
    const o = {};
    d.forEach((r) => { const x = (o[r.series_no] = o[r.series_no] || { r: new Map(), n: new Map() }); const a = J.num(r.real_level), b = J.num(r.nominal_level); if (a != null) x.r.set(r.date, a); if (b != null) x.n.set(r.date, b); });
    return o;
  });
  const pceOff = () => J.state.extOff['g-pce-dd'] || (J.state.extOff['g-pce-dd'] = {});
  { const el = document.getElementById('g-pce-vseg');
    if (el) {
      const btns = Array.from(el.querySelectorAll('button'));
      J.state['g-pceV'] = J.setting('g-pce', 'show', (btns.find((x) => x.getAttribute('aria-pressed') === 'true') || btns[0]).dataset.v);
      btns.forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.v === J.state['g-pceV'])));
      el.addEventListener('click', (e) => { const x = e.target.closest('button'); if (!x) return; J.state['g-pceV'] = x.dataset.v; btns.forEach((y) => y.setAttribute('aria-pressed', String(y === x))); dash.draw('g-pce-chart'); });
    }
    const dd = document.getElementById('g-pce-dd');
    if (dd) {
      dd.addEventListener('change', (e) => { const x = e.target.closest('input[data-k]'); if (!x) return; pceOff()[`${J.state['g-pceV'] || 'G'}:${x.dataset.k}`] = !x.checked; dash.draw('g-pce-chart'); });
      document.addEventListener('click', (e) => { if (dd.hasAttribute('open') && !dd.contains(e.target)) dd.removeAttribute('open'); });
    } }
  J.seg('g-pce', 'g-pce');
  J.drawing('g-pce-chart', () => {
    const view = J.state['g-pceV'] || 'G', An = J.state['g-pce'] === 'A', q = PQ(), a = PA();
    if (!J.ready('g-pce', q, a)) return;
    J.state.annual['g-pce'] = An;
    const off = pceOff();
    document.querySelectorAll('#g-pce-dd label[data-v]').forEach((l) => { l.hidden = l.dataset.v !== view; const x = l.querySelector('input[data-k]'); if (x && !l.hidden) x.checked = !off[`${view}:${x.dataset.k}`]; });
    const sum = (src, sns, f, d) => { let t = 0; for (const sn of sns) { const v = src[sn] && src[sn][f].get(d); if (v == null) return null; t += v; } return t; };
    // quarters of the latest year so far, and the same quarters a year earlier, from the quarterly levels
    const dates = Array.from((q['1'] || { r: new Map() }).r.keys()).sort(), last = dates[dates.length - 1] || '0000-00', Y = +last.slice(0, 4), n = (+last.slice(5, 7) + 2) / 3;
    const ytdSum = (sns, f, yr) => { let t = 0; for (let i = 1; i <= n; i += 1) { const v = sum(q, sns, f, `${yr}-${String(3 * i - 2).padStart(2, '0')}-01`); if (v == null) return null; t += v; } return t; };
    const growthRows = (sns) => {
      const src = An ? a : q, ds = Array.from((src[sns[0]] || { r: new Map() }).r.keys()).sort();
      const prev = (d) => (An ? `${+d.slice(0, 4) - 1}-01-01` : `${+d.slice(0, 4) - 1}${d.slice(4)}`);
      const rows = ds.map((d) => { const x = sum(src, sns, 'r', d), y = sum(src, sns, 'r', prev(d)); return x != null && y ? { date: d, v: pct(x, y) } : null; }).filter(Boolean);
      if (An) { const yr = ytdQ(rows, () => pct(ytdSum(sns, 'r', Y), ytdSum(sns, 'r', Y - 1))); if (yr) rows.push(yr); }
      return rows;
    };
    const shareRows = (sns) => {
      const src = An ? a : q, ds = Array.from((src['1'] || { n: new Map() }).n.keys()).sort();
      const rows = ds.map((d) => { const x = sum(src, sns, 'n', d), t = sum(src, ['1'], 'n', d); return x != null && t ? { date: d, v: (x / t) * 100 } : null; }).filter(Boolean);
      if (An) { const yr = ytdQ(rows, () => { const x = ytdSum(sns, 'n', Y), t = ytdSum(['1'], 'n', Y); return x != null && t ? (x / t) * 100 : null; }); if (yr) rows.push(yr); }
      return rows;
    };
    const list = view === 'S' ? PCE.filter(([k]) => k !== 'fsvc').map(([k, sns, name, color]) => [k, k === 'food' ? PCE_FOOD_S : sns, name, color]) : PCE;
    const series = list.filter(([k]) => !off[`${view}:${k}`]).map(([k, sns, name, color]) => ({ key: k, name, color, suf: '%', rows: view === 'S' ? shareRows(sns) : growthRows(sns) }));
    J.chart('g-pce', { off: `g-pce-${view}${An ? 'A' : 'Q'}`, unit: view === 'S' ? '% of private consumption' : '% y/y', zero: view !== 'S', q: !An, a: An, plain: true,
      aria: `Singapore private consumption, ${view === 'S' ? 'shares' : 'real growth'}, ${An ? 'annual' : 'quarterly'}`, series });
  });

  // Chart 7 (on the page), GDP by key industries: manufacturing, construction, wholesale trade, finance & insurance,
  // transportation & storage and the rest of GDP. As chart 5, with shares as lines. Rest: shares 100 less the five
  // (calculated); contributions GDP y/y less the five published contributions (calculated); no growth (chained levels).
  const KPARTS = [['mfg', 'Manufacturing', 'Mfg', RED], ['construction', 'Construction', 'Construction', YELLOW], ['wholesale', 'Wholesale trade', 'Wholesale', GREEN],
    ['finance', 'Finance & insurance', 'Finance', GREY], ['transport', 'Transportation & storage', 'Transport', NAVY]];
  { const el = document.getElementById('g-keyind-vseg');
    if (el) {
      const btns = Array.from(el.querySelectorAll('button'));
      J.state['g-keyindV'] = J.setting('g-keyind', 'show', (btns.find((x) => x.getAttribute('aria-pressed') === 'true') || btns[0]).dataset.v);
      btns.forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.v === J.state['g-keyindV'])));
      el.addEventListener('click', (e) => { const x = e.target.closest('button'); if (!x) return; J.state['g-keyindV'] = x.dataset.v; btns.forEach((y) => y.setAttribute('aria-pressed', String(y === x))); dash.draw('g-keyind-chart'); });
    } }
  J.seg('g-keyind', 'g-keyind');
  J.drawing('g-keyind-chart', () => {
    const view = J.state['g-keyindV'] || 'G', An = J.state['g-keyind'] === 'A', b = B(), ai = AI();
    if (!J.ready('g-keyind', b, ai)) return;
    J.state.annual['g-keyind'] = An;
    const qv = (comp, f) => ((b[comp] || {})[f] || []);
    const av = (key, f) => ((ai[key] || {})[f] || []);
    const shareRows = (num, den) => { const m = new Map(den.map((r) => [r.date, r.v])); return num.filter((r) => m.get(r.date)).map((r) => ({ date: r.date, v: (r.v / m.get(r.date)) * 100 })); };
    const lastQ = () => (G().real_level_orig || []).slice(-1)[0] || { date: '0000-00' };
    const s2 = (c, f, prev) => { const g = qv(c, f), l = lastQ(), Y = +l.date.slice(0, 4), n = (+l.date.slice(5, 7) + 2) / 3; const v = g.filter((r) => +r.date.slice(0, 4) === (prev ? Y - 1 : Y) && +r.date.slice(5, 7) <= 3 * n); return v.length === n ? d3.sum(v, (r) => r.v) : null; };
    const annRows = (key, comp) => {
      if (view === 'C') return av(key, 'contrib');
      if (view === 'S') {
        const rows = shareRows(av(key, 'nominal_level'), av('GDP', 'nominal_level'));
        const y = ytdQ(rows, () => { const a = s2(comp, 'nominal_level_orig'), t = s2('GDP', 'nominal_level_orig'); return a != null && t ? (a / t) * 100 : null; });
        if (y) rows.push(y);
        return rows;
      }
      const rows = annChange(av(key, 'real_level'));
      const y = ytdQ(rows, () => pct(s2(comp, 'real_level_orig'), s2(comp, 'real_level_orig', true)));
      if (y) rows.push(y);
      return rows;
    };
    const qRows = (comp) => (view === 'C' ? qv(comp, 'contrib_yoy') : view === 'S' ? shareRows(qv(comp, 'nominal_level_orig'), qv('GDP', 'nominal_level_orig')) : qv(comp, 'real_yoy'));
    const rows = (key, comp) => (An ? annRows(key, comp) : qRows(comp));
    const gdpLine = An ? (view === 'C' ? av('GDP', 'contrib') : annRows('GDP', 'GDP')) : qv('GDP', 'real_yoy');
    const parts = KPARTS.map(([k, c, name, color]) => ({ k, name, color, rows: rows(k, c) }));
    // the rest: the total (100 for shares, GDP y/y for contributions) less the five, where all five are published
    const restOf = (total) => {
      const maps = parts.map((p) => new Map(p.rows.map((r) => [r.date, r.v])));
      return total.filter((r) => maps.every((m) => m.has(r.date))).map((r) => ({ ...r, v: r.v - d3.sum(maps, (m) => m.get(r.date)) }));
    };
    const aria = `Singapore GDP by key industries, ${view === 'S' ? 'shares of nominal GDP' : view === 'C' ? 'contributions to real growth' : 'real growth'}, ${An ? 'annual' : 'quarterly'}`;
    if (view === 'S') {
      const tot = parts[0].rows.map((r) => ({ ...r, v: 100 }));
      J.chart('g-keyind', { off: `g-keyind-S${An ? 'A' : 'Q'}`, unit: '% of GDP', q: !An, a: An, aria,
        series: parts.map((p) => ({ key: p.k, name: p.name, color: p.color, suf: '%', rows: p.rows }))
          .concat([{ key: 'rest', name: 'Rest', color: LGREY, suf: '%', rows: restOf(tot) }]) });
    } else if (view === 'C') {
      const rest = restOf(gdpLine), d0 = (rest[0] || { date: '9999' }).date;
      const stack = [{ k: 'rest', name: 'Rest', color: LGREY, rows: rest }].concat(parts.slice().reverse());
      J.chart('g-keyind', { off: `g-keyind-C${An ? 'A' : 'Q'}`, unit: 'ppt', zero: true, q: !An, a: An, aria,
        series: [{ key: 'gdp', name: 'GDP y/y', color: BLUE, top: true, suf: '%', rows: gdpLine.filter((r) => r.date >= d0) }]
          .concat(stack.map((p, i) => ({ key: p.k, name: p.name, color: p.color, bar: true, z: stack.length - 1 - i, suf: ' ppt', rows: p.rows.filter((r) => r.date >= d0) }))) });
    } else {
      J.chart('g-keyind', { off: `g-keyind-G${An ? 'A' : 'Q'}`, unit: '% y/y', zero: true, q: !An, a: An, aria,
        series: [{ key: 'gdp', name: 'GDP', color: BLUE, suf: '%', rows: gdpLine }]
          .concat(parts.map((p) => ({ key: p.k, name: p.name, color: p.color, suf: '%', rows: p.rows }))) });
    }
  });
  // Chart 8, real GDP scenarios (calculated), on the Malaysia page's model: from the last year of SingStat's annual real
  // GDP (M015721), five years at the CAGR of the last five years, that CAGR +/- 1ppt, and a typed alternative; with the
  // pre-Covid trend to the same year. Indexed, 1996 = 100 (settings.js 'g-scen': base, horizon, band). The series are
  // chosen in the card's drop-down; their names, the unit and the custom box are the page's words, read here.
  const scenBase = () => {
    const a = A(); if (!a || a === 'bad') return null;
    const m = a.gdp_real || []; if (!m.length) return null;
    const z = m[m.length - 1], Y = +z.date.slice(0, 4), b = m.find((r) => +r.date.slice(0, 4) === Y - 5);
    return b ? { m, z, Y, a: Math.pow(z.v / b.v, 1 / 5) - 1 } : null;
  };
  const scenOn = () => { const on = {}; document.querySelectorAll('#g-scen-dd input[data-k]').forEach((c) => { on[c.dataset.k] = c.checked; }); return on; };
  const scenName = (k, d) => { const c = document.querySelector(`#g-scen-dd input[data-k="${k}"]`), t = c && c.parentElement ? c.parentElement.textContent.trim() : ''; return t || d; };
  const scenX = () => { const el = document.getElementById('g-scen-x'), v = el ? parseFloat(el.value) : NaN; return Number.isFinite(v) ? v : null; };
  document.querySelectorAll('#g-scen-x').forEach((el) => el.addEventListener('input', () => { document.querySelectorAll('#g-scen-dd input[data-k="cus"]').forEach((c) => { c.checked = true; }); dash.draw('g-scen-chart'); }));
  document.querySelectorAll('#g-scen-dd input[data-k]').forEach((el) => el.addEventListener('change', () => dash.draw('g-scen-chart')));
  { const dd = document.getElementById('g-scen-dd'); if (dd) document.addEventListener('click', (e) => { if (dd.hasAttribute('open') && !dd.contains(e.target)) dd.removeAttribute('open'); }); }
  J.drawing('g-scen-chart', () => {
    const a = A(); if (!J.ready('g-scen', a)) return;
    J.state.annual['g-scen'] = true;
    const s = scenBase(); if (!s) return;
    const H = J.setting('g-scen', 'horizon', 5), band = J.setting('g-scen', 'band', 1) / 100, on = scenOn(), cx = scenX();
    const by = String(J.setting('g-scen', 'base', 1996)), b0 = s.m.find((r) => r.date.startsWith(by));
    const k = b0 ? 100 / b0.v : 1 / 1000;
    const main = s.m.map((r) => ({ date: r.date, v: r.v * k }));
    const last = main[main.length - 1];
    const path = (g) => [{ date: last.date, v: last.v }].concat(d3.range(1, H + 1).map((i) => ({ date: `${s.Y + i}-01-01`, v: last.v * Math.pow(1 + g, i), f: true, t: `${s.Y + i}F` })));
    const ppt = (v) => `${v < 0 ? '-' : '+'}${d3.format('.1f')(Math.abs(v))}ppt`;
    const all = [
      { key: 'v', color: RED, rows: main, dots: true },
      { key: 'trend', color: RED, dash: '6 3', rows: trendOf(main, s.Y + H) },
      { key: 'a', color: NAVY, rows: path(s.a) },           // colours as on the Malaysia chart (her request, 14 Dec 2026)
      { key: 'up', color: GREEN, rows: path(s.a + band) },
      { key: 'dn', color: YELLOW, rows: path(s.a - band) },
      { key: 'cus', color: BLUE, rows: cx == null ? null : path(s.a + cx / 100), suffix: cx == null ? '' : ` ${ppt(cx)}` },
    ];
    const series = all.filter((x) => on[x.key] && x.rows).map((x) => ({ key: x.key, name: scenName(x.key, x.key) + (x.suffix || ''), color: x.color, dash: x.dash, dec: 1, nodots: !x.dots, rows: x.rows }));
    const u = document.getElementById('g-scen-unit'); if (u) u.style.visibility = 'hidden';
    J.chart('g-scen', { unit: u ? u.textContent.trim() : '', a: true, fmark: true, plain: true, aria: 'Singapore real GDP and scenarios for the next five years', series });
  });
  J.drawing('g-scen-cagr', (el) => { const s = scenBase(); el.textContent = s ? `${d3.format('.1f')(s.a * 100)}%` : '—'; });


  // Chart 6, GDP by expenditure. Growth: real y/y, calculated from the chained real levels (quarterly NSA, annual), with a
  // YTD point from the quarters. Shares: % of nominal GDP (calculated; YTD from the quarters). Contribution: SingStat's
  // published contributions to growth in total demand (M014831 quarterly, M014941 annual), not GDP; no YTD.
  const EQ = () => J.memo('sg_gdp_exp', (d) => {
    const o = {};
    d.forEach((r) => ['real_level_orig', 'nominal_level_orig'].forEach((k) => { const v = J.num(r[k]); if (v == null) return; const c = (o[r.series_no] = o[r.series_no] || {}); (c[k] = c[k] || []).push({ date: String(r.date).slice(0, 10), v }); }));
    Object.values(o).forEach((c) => Object.values(c).forEach((a) => a.sort((x, y) => (x.date < y.date ? -1 : 1))));
    return o;
  });
  const EA = () => J.memo('sg_gdp_exp_annual', (d) => {
    const o = {};
    d.forEach((r) => ['real_level', 'nominal_level'].forEach((k) => { const v = J.num(r[k]); if (v == null) return; const c = (o[r.series_no] = o[r.series_no] || {}); (c[k] = c[k] || []).push({ date: String(r.date).slice(0, 10), v }); }));
    Object.values(o).forEach((c) => Object.values(c).forEach((a) => a.sort((x, y) => (x.date < y.date ? -1 : 1))));
    return o;
  });
  const TD = () => J.memo('sg_gdp_td_contrib', (d) => {
    const o = { Q: {}, A: {} };
    d.forEach((r) => { const v = J.num(r.contrib); if (v == null || !o[r.freq]) return; (o[r.freq][r.series_no] = o[r.freq][r.series_no] || []).push({ date: String(r.date).slice(0, 10), v }); });
    ['Q', 'A'].forEach((f) => Object.values(o[f]).forEach((a) => a.sort((x, y) => (x.date < y.date ? -1 : 1))));
    return o;
  });
  const EXP_G = [['1.1.1', 'Private', 'Private consumption', RED], ['1.1.2', 'Govt', 'Government consumption', YELLOW], ['1.2.1', 'GFCF', 'Gross fixed capital formation', GREEN],
    ['1.5.1', 'Exports', 'Exports of goods and services', GREY], ['1.5.2', 'Imports', 'Imports of goods and services', NAVY]];
  // shares: lines for private and government consumption and investment (GFCF) only (her request, 14 Dec 2026)
  const EXP_S = [['1.1.1', 'Private', 'Private consumption', RED], ['1.1.2', 'Govt', 'Government consumption', YELLOW], ['1.2.1', 'Investment', 'Gross fixed capital formation', GREEN]];
  const EXP_C = [['1.1.1.1.2', 'Private', 'Private consumption', RED], ['1.1.1.1.1', 'Govt', 'Public consumption', YELLOW], ['1.1.1.2', 'GFCF', 'Gross fixed capital formation', GREEN],
    ['1.1.2', 'Stocks', 'Changes in inventories', LGREY], ['1.2', 'Exports', 'External demand (exports of goods and services)', GREY]];
  { const el = document.getElementById('g-expc-vseg');
    if (el) {
      const btns = Array.from(el.querySelectorAll('button'));
      J.state['g-expcV'] = J.setting('g-expc', 'show', (btns.find((x) => x.getAttribute('aria-pressed') === 'true') || btns[0]).dataset.v);
      btns.forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.v === J.state['g-expcV'])));
      el.addEventListener('click', (e) => { const x = e.target.closest('button'); if (!x) return; J.state['g-expcV'] = x.dataset.v; btns.forEach((y) => y.setAttribute('aria-pressed', String(y === x))); dash.draw('g-expc-chart'); });
    } }
  J.seg('g-expc', 'g-expc');
  J.drawing('g-expc-chart', () => {
    const view = J.state['g-expcV'] || 'G', An = J.state['g-expc'] === 'A', q = EQ(), a = EA(), td = TD();
    if (!J.ready('g-expc', q, a, td)) return;
    J.state.annual['g-expc'] = An;
    const qv = (sn, f) => ((q[sn] || {})[f] || []), av = (sn, f) => ((a[sn] || {})[f] || []);
    const yoyQ = (rows) => { const m = new Map(rows.map((r) => [r.date, r.v])); return rows.map((r) => { const b = m.get(`${+r.date.slice(0, 4) - 1}${r.date.slice(4)}`); return b > 0 && r.v > 0 ? { date: r.date, v: (r.v / b - 1) * 100 } : null; }).filter(Boolean); };
    const shareOf = (num, den) => { const m = new Map(den.map((r) => [r.date, r.v])); return num.filter((r) => m.get(r.date)).map((r) => ({ date: r.date, v: (r.v / m.get(r.date)) * 100 })); };
    // YTD from the quarterly expenditure levels (same quarters of the latest year and the year before)
    const gq = qv('1', 'real_level_orig'), lastQ = gq.length ? gq[gq.length - 1].date : null;
    const ytd = (ann, fn) => {
      if (!lastQ) return null;
      const Y = +lastQ.slice(0, 4), n = (+lastQ.slice(5, 7) + 2) / 3;
      if (n === 4 || ann.some((r) => +r.date.slice(0, 4) === Y)) return null;
      const sum = (sn, f, prev) => { const v = qv(sn, f).filter((r) => +r.date.slice(0, 4) === (prev ? Y - 1 : Y) && +r.date.slice(5, 7) <= 3 * n); return v.length === n ? d3.sum(v, (r) => r.v) : null; };
      const v = fn(sum);
      return v == null || !isFinite(v) ? null : { date: `${Y}-01-01`, v, h: true, t: `Jan–${MONQ[n - 1]} ${Y}` };
    };
    const growth = (sn) => {
      if (!An) return yoyQ(qv(sn, 'real_level_orig'));
      const rows = annChange(av(sn, 'real_level')), y = ytd(rows, (s2) => pct(s2(sn, 'real_level_orig'), s2(sn, 'real_level_orig', true)));
      if (y) rows.push(y);
      return rows;
    };
    const share = (sn) => {
      if (!An) return shareOf(qv(sn, 'nominal_level_orig'), qv('1', 'nominal_level_orig'));
      const rows = shareOf(av(sn, 'nominal_level'), av('1', 'nominal_level')), y = ytd(rows, (s2) => { const x = s2(sn, 'nominal_level_orig'), g = s2('1', 'nominal_level_orig'); return x != null && g ? (x / g) * 100 : null; });
      if (y) rows.push(y);
      return rows;
    };
    const aria = `Singapore GDP by expenditure, ${view === 'S' ? 'shares of nominal GDP' : view === 'C' ? 'contributions to growth in total demand' : 'real growth'}, ${An ? 'annual' : 'quarterly'}`;
    const tag = `${view}${An ? 'A' : 'Q'}`;
    if (view === 'S') {
      J.chart('g-expc', { off: `g-expc-${tag}`, unit: '% of GDP', zero: true, q: !An, a: An, aria,
        series: EXP_S.map(([sn, name, tip, color]) => ({ key: sn, name, tip, color, suf: '%', rows: share(sn) })) });
    } else if (view === 'C') {
      const T = td[An ? 'A' : 'Q'];
      J.chart('g-expc', { off: `g-expc-${tag}`, unit: 'ppt', zero: true, q: !An, a: An, aria,
        series: [{ key: 'td', name: 'Total', tip: 'Total demand', color: BLUE, top: true, suf: '%', rows: T['1'] || [] }]
          .concat(EXP_C.slice().reverse().map(([sn, name, tip, color], i) => ({ key: sn, name, tip, color, bar: true, z: EXP_C.length - 1 - i, suf: ' ppt', rows: T[sn] || [] }))) });
    } else {
      J.chart('g-expc', { off: `g-expc-${tag}`, unit: '% y/y', zero: true, q: !An, a: An, aria,
        series: [{ key: 'gdp', name: 'GDP', color: BLUE, suf: '%', rows: growth('1') }]
          .concat(EXP_G.map(([sn, name, tip, color]) => ({ key: sn, name, tip, color, suf: '%', rows: growth(sn) }))) });
    }
  });
})();
