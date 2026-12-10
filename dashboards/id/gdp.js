// GDP tab: BPS quarterly GDP, 2010 series, as published (id_gdp_bps in AsiaDecoded/asia-vitals).
//   id_gdp: expenditure side, levels, growth, deflator growth, shares and contributions (sources of growth).
//   id_gdp_industry: production side, same measures by industry.
// BPS publishes no seasonally adjusted GDP: q/q rates are on the original series.

const gnum = (v) => (v === '' || v == null ? null : Number(v));
const GF = ['real_level', 'nominal_level', 'real_qoq', 'real_yoy', 'real_ctc', 'deflator_qoq', 'deflator_yoy',
  'share_nominal', 'contrib_qoq', 'contrib_yoy', 'contrib_ctc'];
const gread = (r) => {
  const o = { date: r.date, code: Number(r.code), component: r.component, level: Number(r.level), order: Number(r.order) };
  GF.forEach((f) => { o[f] = gnum(r[f]); });
  return o;
};

dash.calc('gdp_series', {
  title: 'GDP series',
  description: 'The GDP rows of the expenditure table (code 800), with cells read as numbers.',
  inputs: ['id_gdp'],
  fn: (id_gdp) => id_gdp.filter((r) => r.code === '800').map((r) => {
    const o = { date: r.date };
    ['real_level', 'nominal_level', 'real_qoq', 'real_yoy', 'real_ctc', 'deflator_qoq', 'deflator_yoy'].forEach((f) => { o[f] = r[f] === '' ? null : Number(r[f]); });
    return o;
  }).sort((a, b) => (a.date < b.date ? -1 : 1)),
});

dash.calc('gdp_latest', {
  title: 'Latest quarter and the one before',
  description: 'Published GDP and component growth rates in the latest quarter and the quarter before, for the headline figures.',
  inputs: ['id_gdp'],
  fn: (id_gdp) => {
    const dates = Array.from(new Set(id_gdp.filter((r) => r.code === '800' && r.real_yoy !== '').map((r) => r.date))).sort();
    const a = dates[dates.length - 1], b = dates[dates.length - 2];
    const get = (date, code, f) => { const r = id_gdp.find((x) => x.date === date && x.code === code); return r && r[f] !== '' ? Number(r[f]) : null; };
    const row = { date: a };
    [['gdp_yoy', '800', 'real_yoy'], ['gdp_qoq', '800', 'real_qoq'], ['gdp_ctc', '800', 'real_ctc'], ['defl_yoy', '800', 'deflator_yoy'],
      ['hh_yoy', '100', 'real_yoy'], ['gfcf_yoy', '400', 'real_yoy']].forEach(([k, c, f]) => {
      row[k] = get(a, c, f); row[k + '_prev'] = get(b, c, f);
    });
    return [row];
  },
});

dash.calc('components_latest', {
  title: 'Expenditure components, latest quarter',
  description: 'Every expenditure row in the latest quarter: real level in Rp trillion (Rp billion ÷ 1,000, one decimal) and the published rates, shares and contributions.',
  inputs: ['id_gdp'],
  fn: (id_gdp) => {
    const last = id_gdp.reduce((m, r) => (r.date > m ? r.date : m), '');
    const n = (v) => (v === '' ? null : Number(v));
    return id_gdp.filter((r) => r.date === last).sort((x, y) => Number(x.order) - Number(y.order)).map((r) => ({
      component: r.component, code: Number(r.code), level: Number(r.level), date: r.date,
      real_level_trn: r.real_level === '' ? null : Math.round(Number(r.real_level) / 100) / 10,
      real_qoq: n(r.real_qoq), real_yoy: n(r.real_yoy), deflator_yoy: n(r.deflator_yoy),
      share_nominal: n(r.share_nominal), contrib_yoy: n(r.contrib_yoy),
    }));
  },
});

dash.calc('industry_latest', {
  title: 'Industries, latest quarter',
  description: 'GDP by industry in the latest quarter: the 17 categories, taxes less subsidies on products and GDP, with published real growth, share of nominal GDP and contribution to GDP y/y.',
  inputs: ['id_gdp_industry'],
  fn: (id_gdp_industry) => {
    const last = id_gdp_industry.reduce((m, r) => (r.date > m ? r.date : m), '');
    const n = (v) => (v === '' ? null : Number(v));
    return id_gdp_industry.filter((r) => r.date === last && Number(r.level) <= 1).sort((x, y) => Number(x.order) - Number(y.order))
      .map((r) => ({ component: r.component, code: Number(r.code), date: r.date, real_yoy: n(r.real_yoy), real_qoq: n(r.real_qoq),
        share_nominal: n(r.share_nominal), contrib_yoy: n(r.contrib_yoy) }));
  },
});

(() => {
  const J = window.JG;
  J.state.gGrowth = 'yoy'; J.state.gLevel = 'real'; J.state.gContrib = 'yoy';
  const seg = (id, key, attr) => {
    const el = document.getElementById(id); if (!el) return;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      J.state[key] = b.dataset[attr];
      el.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      J.redrawGdp();
    });
  };
  seg('g-growth-seg', 'gGrowth', 'g');
  seg('g-level-seg', 'gLevel', 'b');
  seg('g-contrib-seg', 'gContrib', 'c');

  // Contribution stack: BPS's sources of growth by expenditure. Imports are published as their own
  // contribution (positive when imports grow); GDP subtracts them, so they are drawn below zero when positive.
  // BPS publishes no contribution for inventories or the statistical discrepancy, so the bars do not add up to GDP.
  const PARTS = [
    { code: 100, name: 'Household consumption', color: '#FFC000' },
    { code: 200, name: 'NPISH consumption', color: '#ADB5BD' },
    { code: 300, name: 'Government consumption', color: '#92D050' },
    { code: 400, name: 'Fixed investment', color: '#1A2564' },
    { code: 600, name: 'Exports', color: '#0C84FF' },
    { code: 700, name: 'Imports (subtracted)', color: '#7030A0', sign: -1 },
  ];
  const pct = (v) => (v == null ? '—' : J.f1(v) + '%');
  const qlab = (d) => `Q${Math.floor((Number(d.slice(5, 7)) - 1) / 3) + 1} ${d.slice(0, 4)}`;
  const bad = (D) => D.status === 'error' || D.status === 'connect' || D.status === 'declined';

  // Tile figures and the takeaway's words: each figure is a drawing of its own.
  J.drawing('g-tile', (s) => {
    const L = dash.data('gdp_latest');
    if (L.status === 'ok' && L.data.length) { s.classList.remove('dash-skeleton'); s.textContent = J.f1(L.data[0][s.dataset.field]); }
    else if (L.status !== 'loading') { s.classList.remove('dash-skeleton'); s.textContent = '—'; }
    else s.textContent = '—';
  });
  // Takeaway: the sentence is in the HTML; these draw its quarter, verb and figures.
  const gLatest = () => { const L = dash.data('gdp_latest'); return L.status === 'ok' && L.data.length ? L.data[0] : null; };
  const gComp = (code) => { const C = dash.data('components_latest'); return C.status === 'ok' ? C.data.find((r) => r.code === code) : null; };
  J.drawing('g-tk', (g) => {
    const p = g.closest('p'); if (!p) return;
    const L = dash.data('gdp_latest'), C = dash.data('components_latest');
    const done = L.status !== 'loading' && C.status !== 'loading';
    p.classList.toggle('dash-skeleton', !done);
    const off = bad(L) || bad(C) || (done && !gLatest());
    p.querySelectorAll('.g-tk-s1').forEach((n) => { n.hidden = off; });
    const hh = gComp(100), inv = gComp(400);
    p.querySelectorAll('.g-tk-s2').forEach((n) => { n.hidden = off || !(hh && hh.contrib_yoy != null); });
    p.querySelectorAll('.g-tk-inv').forEach((n) => { n.hidden = !(inv && inv.contrib_yoy != null); });
  });
  J.drawing('g-tk-q', (el) => { const a = gLatest(); el.textContent = a ? qlab(a.date) : '—'; });
  J.drawing('g-tk-verb', (el) => { const a = gLatest(); el.textContent = a && a.gdp_yoy < 0 ? 'shrank' : 'grew'; });
  J.drawing('g-tk-v', (el) => {
    const a = gLatest(); if (!a) { el.textContent = '—'; return; }
    const v = a[el.dataset.field]; el.textContent = v == null ? '—' : J.f1(el.dataset.field === 'gdp_yoy' ? Math.abs(v) : v);
  });
  J.drawing('g-tk-c', (el) => { const r = gComp(Number(el.dataset.code)); el.textContent = r && r.contrib_yoy != null ? J.f1(r.contrib_yoy) : '—'; });

  function growthChart() {
    const D = dash.data('gdp_series');
    if (!gReady('g-growth', D)) return;
    const yoy = J.state.gGrowth === 'yoy';
    J.chart('g-growth', { unit: yoy ? '% y/y' : '% q/q', zero: true, q: true, aria: 'Real GDP growth', series: [
      { key: 'g', name: yoy ? 'GDP y/y' : 'GDP q/q, not seasonally adjusted', color: BLUE, bar: true, suf: '%', rows: pts(D.data, 'real_' + J.state.gGrowth) }]
      .concat(yoy ? [{ key: 'ctc', name: 'GDP year to date (c-to-c)', color: RED, top: true, suf: '%', rows: pts(D.data, 'real_ctc') }] : []) });
  }

  // Charts on the house frame (J.chart, defined in external.js): tick-box legend, unit label above the y-axis, axis
  // lines and tick marks, hover "Name: value" for the bar or line under the pointer. Quarterly data.
  const BLUE = '#0C84FF', RED = '#BD1B21';
  const pts = (rows, f, g) => rows.filter((r) => r[f] != null).map((r) => ({ date: r.date, v: g ? g(r[f]) : r[f] }));
  const gReady = (id, D) => {
    const box = document.getElementById(`${id}-chart`);
    if (bad(D)) { J.fail(box); return false; }
    if (D.status !== 'ok') { box.replaceChildren(); return false; }
    return true;
  };

  function levelChart() {
    const D = dash.data('gdp_series');
    if (!gReady('g-level', D)) return;
    const real = J.state.gLevel === 'real';
    J.chart('g-level', { unit: real ? 'Rp trn, 2010 prices' : 'Rp trn', q: true, aria: 'GDP level, Rp trillion a quarter', series: [
      { key: 'v', name: real ? 'Real GDP' : 'Nominal GDP', color: real ? BLUE : RED, dec: 0, rows: pts(D.data, (real ? 'real' : 'nominal') + '_level', (v) => v / 1000) }] });
  }

  function deflatorChart() {
    const D = dash.data('gdp_series');
    if (!gReady('g-deflator', D)) return;
    J.chart('g-deflator', { unit: '% y/y', zero: true, q: true, aria: 'GDP deflator, % y/y', series: [
      { key: 'd', name: 'GDP deflator', color: BLUE, suf: '%', rows: pts(D.data, 'deflator_yoy') }] });
  }

  function contribChart() {
    const D = dash.data('id_gdp');
    if (!gReady('g-contrib', D)) return;
    const k = 'contrib_' + J.state.gContrib, gk = 'real_' + J.state.gContrib, lab = J.state.gContrib === 'qoq' ? 'q/q' : 'y/y';
    const by = new Map(PARTS.map((p) => [p.code, []])), gdp = [];
    D.data.forEach((r) => {
      const c = Number(r.code);
      if (c === 800) { const v = gnum(r[gk]); if (v != null) gdp.push({ date: r.date, v }); }
      const p = PARTS.find((q) => q.code === c), v = p ? gnum(r[k]) : null;
      if (v != null) by.get(c).push({ date: r.date, v: v * (p.sign || 1) });
    });
    const byDate = (a, b) => (a.date < b.date ? -1 : 1);
    const have = new Set(by.get(100).map((r) => r.date));      // quarters with BPS's sources of growth
    J.chart('g-contrib', { unit: 'ppt', zero: true, q: true, aria: `Contributions to real GDP growth, ${lab}`, series: [
      { key: 'gdp', name: `GDP ${lab}`, color: RED, top: true, suf: '%', rows: gdp.filter((r) => have.has(r.date)).sort(byDate) }]
      .concat(PARTS.slice().reverse().map((p) => ({ key: `p${p.code}`, name: p.name, color: p.color, bar: true, z: PARTS.indexOf(p), suf: ' ppt', rows: by.get(p.code).sort(byDate) }))) });
  }

  function table(id, src, cols, cls) {
    const tb = document.querySelector(`#${id} tbody`);
    const C = dash.data(src);
    if (bad(C)) { tb.replaceChildren(); const td = tb.insertRow().insertCell(); td.colSpan = cols.length; J.fail(td); return; }
    if (C.status !== 'ok') return;
    tb.replaceChildren();
    C.data.forEach((r) => {
      const tr = tb.insertRow();
      tr.dataset.key = String(r.code);
      const c = cls(r); if (c) tr.className = c;
      cols.forEach((c2) => {
        const td = tr.insertCell();
        if (c2 === 'component') { td.textContent = r.component; return; }
        const v = r[c2];
        td.textContent = v == null ? '' : (c2 === 'real_level_trn' ? d3.format(',.1f')(v) : J.f1(v));
        if (v != null && v < 0 && c2 !== 'real_level_trn') td.classList.add('neg');
      });
    });
  }

  // Table titles' quarter and the tables' rows
  J.drawing('g-table-q', (el) => { const C = dash.data('components_latest'); el.textContent = C.status === 'ok' && C.data.length ? qlab(C.data[0].date) : 'latest quarter'; });
  J.drawing('g-ind-q', (el) => { const I = dash.data('industry_latest'); el.textContent = I.status === 'ok' && I.data.length ? qlab(I.data[0].date) : 'latest quarter'; });
  J.drawing('g-comp-table', () => table('g-comp-table', 'components_latest', ['component', 'real_level_trn', 'real_qoq', 'real_yoy', 'deflator_yoy', 'share_nominal', 'contrib_yoy'],
    (r) => (r.code === 800 ? 'gdp' : r.level >= 2 ? 'sub' + (r.level === 3 ? ' sub2' : '') : '')));
  J.drawing('g-ind-table', () => table('g-ind-table', 'industry_latest', ['component', 'real_qoq', 'real_yoy', 'share_nominal', 'contrib_yoy'],
    (r) => (r.code === 99003 ? 'gdp' : '')));

  // GDP components, real growth y/y as published by BPS (laju pertumbuhan, 2010 prices). Asia Decoded house chart
  // style: 2px lines, unit label above the y-axis, legend with tick boxes (unticked series hidden, axis rescaled),
  // dashed crosshair, tooltip "Name: value" for the series nearest the pointer.
  const COMP = [
    { code: 800, name: 'GDP', color: '#1A2564' },
    { code: 100, name: 'Household consumption', color: '#FFC000' },
    { code: 300, name: 'Government consumption', color: '#92D050' },
    { code: 400, name: 'Fixed investment', color: '#0C84FF' },
    { code: 600, name: 'Exports', color: '#BD1B21' },
    { code: 700, name: 'Imports', color: '#7030A0' },
  ];
  J.state.gCompOff = J.state.gCompOff || {};
  function compChart() {
    const box = document.getElementById('g-comp-chart');
    const D = dash.data('id_gdp');
    if (bad(D)) { J.fail(box); return; }
    if (D.status !== 'ok') { box.replaceChildren(); return; }
    const by = new Map();
    D.data.forEach((r) => {
      const c = Number(r.code);
      if (!COMP.some((s) => s.code === c) || r.real_yoy === '' || r.real_yoy == null) return;
      if (!by.has(r.date)) by.set(r.date, { date: r.date });
      by.get(r.date)['c' + c] = Number(r.real_yoy);
    });
    const rows = J.slice([...by.values()].sort((a, b) => (a.date < b.date ? -1 : 1)), 'g-comp');
    const lg = document.getElementById('g-comp-legend');
    if (lg) {
      lg.replaceChildren();
      COMP.forEach((s) => {
        const on = !J.state.gCompOff[s.code];
        const b = document.createElement('button'); b.type = 'button'; b.className = 'ad-chk'; b.setAttribute('aria-pressed', String(on));
        b.innerHTML = `<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><rect x="0.5" y="0.5" width="11" height="11" fill="none" stroke="#495057"/>${on ? '<path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="#495057" stroke-width="1.4"/>' : ''}</svg><span class="ad-dot" style="background:${s.color}"></span>`;
        b.append(document.createTextNode(s.name));
        b.addEventListener('click', () => { J.state.gCompOff[s.code] = on; dash.draw('g-comp-chart'); });
        lg.appendChild(b);
      });
    }
    const ser = COMP.filter((s) => !J.state.gCompOff[s.code]);
    box.replaceChildren();
    if (!rows.length || !ser.length) return;
    const W = box.clientWidth, H = J.H(box, 280), m = { t: 28, r: 18, b: 26, l: 40 };
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('class', 'ad-chart');
    const vals = rows.flatMap((r) => ser.map((s) => r['c' + s.code]).filter((v) => v != null));
    const y = d3.scaleLinear([Math.min(0, d3.min(vals)), Math.max(0, d3.max(vals))], [H - m.b, m.t]).nice();
    const x = d3.scaleUtc([J.date(rows[0].date), J.date(rows[rows.length - 1].date)], [m.l, W - m.r]);
    svg.append('g').selectAll('line').data(y.ticks(6)).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y).attr('y2', y)
      .attr('stroke', (v) => (v === 0 ? '#495057' : 'var(--ad-grid)')).attr('stroke-width', 1);
    const ya = svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickSize(0).tickPadding(8).tickFormat(d3.format('.0f')));
    ya.attr('font-size', null).attr('font-family', null);
    ya.select('.domain').attr('stroke', '#495057');
    ya.selectAll('text').attr('fill', '#495057');
    svg.append('text').attr('x', 0).attr('y', m.t - 10).attr('fill', '#495057').attr('class', 'ad-unit').text('% y/y');
    // x axis: year labels every 1, 2, 5 or 10 years (at least 40px each), from the first year shown; ticks 5px labelled, 2.5px others
    const y0 = Number(rows[0].date.slice(0, 4)) + (rows[0].date.slice(5, 7) === '01' ? 0 : 1), y1 = Number(rows[rows.length - 1].date.slice(0, 4));
    const years = d3.range(y0, y1 + 1), pxYear = (W - m.l - m.r) / Math.max(1, (x.domain()[1] - x.domain()[0]) / 3.156e10);
    const step = [1, 2, 5, 10].find((k) => k * pxYear >= 40) || 10;
    const xa = svg.append('g').attr('transform', `translate(0,${H - m.b})`);
    xa.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('stroke', '#495057');
    years.forEach((yr) => {
      const px = x(Date.UTC(yr, 0, 1)), major = (yr - y0) % step === 0;
      xa.append('line').attr('x1', px).attr('x2', px).attr('y2', major ? 5 : 2.5).attr('stroke', '#495057');
      if (major) xa.append('text').attr('x', px).attr('y', 17).attr('text-anchor', 'middle').attr('fill', '#495057').text(yr);
    });
    ser.slice().reverse().forEach((s) => {   // GDP drawn last, on top
      svg.append('path').attr('d', d3.line().defined((r) => r['c' + s.code] != null).x((r) => x(J.date(r.date))).y((r) => y(r['c' + s.code]))(rows))
        .attr('fill', 'none').attr('stroke', s.color).attr('stroke-width', 2).attr('stroke-linejoin', 'round');
    });
    const card = document.getElementById('g-comp'), tip = J.tip(card);
    const rule = svg.append('line').attr('y1', m.t).attr('y2', H - m.b).attr('stroke', '#495057').attr('stroke-dasharray', '3 3').attr('display', 'none');
    const bis = d3.bisector((r) => J.date(r.date)).center;
    svg.append('rect').attr('x', m.l).attr('width', W - m.l - m.r).attr('height', H).attr('fill', 'transparent')
      .on('mousemove', (ev) => {
        const [mx, my] = d3.pointer(ev);
        const r = rows[bis(rows, x.invert(mx))];
        const px = x(J.date(r.date)); rule.attr('display', null).attr('x1', px).attr('x2', px);
        const s = ser.filter((q) => r['c' + q.code] != null).sort((a, b) => Math.abs(y(r['c' + a.code]) - my) - Math.abs(y(r['c' + b.code]) - my))[0];
        if (!s) return;
        const cr = card.getBoundingClientRect();
        J.showTip(card, tip, null, [[s.color, s.name, J.f1(r['c' + s.code])]], ev.clientX - cr.left, ev.clientY - cr.top);
      })
      .on('mouseleave', () => { rule.attr('display', 'none'); tip.style.display = 'none'; });
  }

  J.drawing('g-growth-chart', growthChart);
  J.drawing('g-comp-chart', compChart);
  J.drawing('g-level-chart', levelChart);
  J.drawing('g-deflator-chart', deflatorChart);
  J.drawing('g-contrib-chart', contribChart);
  J.redrawGdp = () => J.redrawPage('gdp');
})();
