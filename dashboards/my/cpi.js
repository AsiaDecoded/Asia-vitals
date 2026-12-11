// Malaysia inflation tab: DOSM CPI and PPI, all figures as published (my_cpi_dosm, my_ppi_dosm in AsiaDecoded/asia-vitals).
// Rebuilt on the shared template (11 Dec 2026) with the same charts, calcs and table as before.

const MY_MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

dash.calc('cpi_series', {
  title: 'CPI series',
  description: 'Every DOSM CPI row (all items, core, divisions) with its cells read as numbers.',
  inputs: ['my_cpi'],
  fn: (my_cpi) => {
    const n = (v) => (v === '' || v == null ? null : Number(v));
    return my_cpi.map((r) => ({ date: r.date, series: r.series, label: r.label, order: Number(r.order), index: n(r.index), yoy: n(r.yoy), mom: n(r.mom) }));
  },
});

dash.calc('ppi_series', {
  title: 'PPI series',
  description: 'Every DOSM PPI row (total and sections) with its cells read as numbers.',
  inputs: ['my_ppi'],
  fn: (my_ppi) => {
    const n = (v) => (v === '' || v == null ? null : Number(v));
    return my_ppi.map((r) => ({ date: r.date, series: r.series, label: r.label, index: n(r.index), yoy: n(r.yoy), mom: n(r.mom), index_sa: n(r.index_sa), mom_sa: n(r.mom_sa) }));
  },
});

dash.calc('cpi_latest', {
  title: 'Latest month and the one before',
  description: 'DOSM published y/y for all-items CPI, core CPI and food and beverages in the latest month and the month before.',
  inputs: ['cpi_series'],
  fn: (cpi_series) => {
    const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const last = cpi_series.filter((r) => r.series === 'overall' && r.yoy != null).reduce((m, r) => (r.date > m ? r.date : m), '');
    const y = Number(last.slice(0, 4)), mo = Number(last.slice(5, 7));
    const prev = mo === 1 ? `${y - 1}-12-01` : `${y}-${String(mo - 1).padStart(2, '0')}-01`;
    const get = (d, s) => { const r = cpi_series.find((x) => x.date === d && x.series === s); return r ? r.yoy : null; };
    const row = { date: last, prev_date: prev, month: `${MONTHS[mo - 1]} ${y}`, month_s: `${MY_MON[mo - 1]} ${y}`, prev_s: `${MY_MON[(mo + 10) % 12]} ${mo === 1 ? y - 1 : y}` };
    [['cpi', 'overall'], ['core', 'core_overall'], ['food', '01']].forEach(([k, s]) => { row[`${k}_yoy`] = get(last, s); row[`${k}_yoy_prev`] = get(prev, s); });
    return [row];
  },
});

dash.calc('ppi_latest', {
  title: 'Latest PPI',
  description: 'DOSM published PPI y/y and seasonally adjusted m/m in the latest month and the month before.',
  inputs: ['ppi_series'],
  fn: (ppi_series) => {
    const t = ppi_series.filter((r) => r.series === 'total' && r.yoy != null).sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-2);
    const [p, c] = t.length === 2 ? t : [null, t[0]];
    return [{ ppi_month: c ? `${MY_MON[+c.date.slice(5, 7) - 1]} ${c.date.slice(0, 4)}` : '', ppi_yoy: c ? c.yoy : null, ppi_yoy_prev: p ? p.yoy : null,
      ppi_mom_sa: c ? c.mom_sa : null, ppi_mom_sa_prev: p ? p.mom_sa : null }];
  },
});

dash.calc('cpi_long_a', {
  title: 'All-items CPI y/y, annual',
  description: 'DOSM published annual all-items CPI inflation (change in the annual average), from 1961.',
  inputs: ['my_cpi_annual'],
  fn: (my_cpi_annual) => my_cpi_annual.filter((r) => r.series === 'overall' && r.yoy !== '' && r.yoy != null).map((r) => ({ year: r.year, yoy: Number(r.yoy) })),
});

(() => {
  const J = window.JG;
  const { NAVY, BLUE, RED } = J.COL;
  const YELLOW = '#FFC000', GREEN = '#92D050', GREY = '#495057', LGREY = '#ADB5BD', PURPLE = '#7030A0', LRED = '#F1A9A0';

  // CPI rows by series: [{date, v}] of a field
  const CS = () => J.memo('my_cpi', (d) => {
    const by = {};
    d.forEach((r) => { const v = J.num(r.yoy); if (v == null) return; (by[r.series] = by[r.series] || []).push({ date: r.date, v }); });
    Object.values(by).forEach((a) => a.sort((x, y) => (x.date < y.date ? -1 : 1)));
    return by;
  });
  const PS = () => J.memo('my_ppi', (d) => {
    const by = {};
    d.forEach((r) => ['yoy', 'mom_sa'].forEach((f) => { const v = J.num(r[f]); if (v == null) return; const k = `${r.series}|${f}`; (by[k] = by[k] || []).push({ date: r.date, v }); }));
    Object.values(by).forEach((a) => a.sort((x, y) => (x.date < y.date ? -1 : 1)));
    return by;
  });
  const from = (rows, d) => (rows || []).filter((r) => r.date >= d);

  // tiles and the takeaway sentence: each figure is a drawing; the words are in index.html
  const one = (id) => { const D = dash.data(id); return D.status === 'ok' && D.data.length ? D.data[0] : null; };
  J.drawing('c-tile', (s) => { const a = one(s.dataset.source); s.classList.remove('dash-skeleton'); const v = a ? a[s.dataset.field] : null; s.textContent = v == null ? '—' : J.f1(v); });
  J.drawing('c-text', (s) => { const a = one(s.dataset.source); s.classList.remove('dash-skeleton'); const v = a ? a[s.dataset.field] : null; s.textContent = v || '—'; });

  // Chart 1, PPI and CPI, % y/y as published, from the first month with a published PPI y/y (2011)
  J.drawing('ppi-cpi-chart', () => {
    const c = CS(), p = PS(); if (!J.ready('ppi-cpi', c, p)) return;
    const pp = p['total|yoy'] || [], d0 = pp.length ? pp[0].date : '9999';
    J.chart('ppi-cpi', { unit: '% y/y', zero: true, aria: 'PPI and CPI, % y/y', series: [
      { key: 'ppi', name: 'PPI', color: BLUE, suf: '%', rows: pp },
      { key: 'cpi', name: 'CPI', color: RED, suf: '%', rows: from(c.overall, d0) }] });
  });
  // Chart 2, CPI, food and beverages and core, % y/y as published, from the first core y/y (2019)
  J.drawing('cpi-measures-chart', () => {
    const c = CS(); if (!J.ready('cpi-measures', c)) return;
    const d0 = (c.core_overall || [{ date: '9999' }])[0].date;
    J.chart('cpi-measures', { unit: '% y/y', zero: true, aria: 'CPI, food and core, % y/y', series: [
      { key: 'cpi', name: 'CPI', color: RED, suf: '%', rows: from(c.overall, d0) },
      { key: 'food', name: 'Food and beverages', color: YELLOW, suf: '%', rows: from(c['01'], d0) },
      { key: 'core', name: 'Core', color: NAVY, suf: '%', rows: c.core_overall || [] }] });
  });
  // Chart 3, PPI: y/y (line) and m/m of DOSM's seasonally adjusted index (bars, right axis), both as published
  J.drawing('ppi-ym-chart', () => {
    const p = PS(); if (!J.ready('ppi-ym', p)) return;
    const mm = p['total|mom_sa'] || [], d0 = mm.length ? mm[0].date : '9999';
    J.chart('ppi-ym', { unit: '% y/y', unitR: '% m/m', zero: true, aria: 'PPI, y/y and seasonally adjusted m/m', series: [
      { key: 'yoy', name: 'y/y', color: BLUE, suf: '%', rows: from(p['total|yoy'], d0) },
      { key: 'mom', name: 'm/m, SA (RHS)', color: YELLOW, bar: true, right: true, suf: '%', rows: mm }] });
  });
  // Chart 4, PPI and its five sections, % y/y as published
  J.drawing('ppi-sectors-chart', () => {
    const p = PS(); if (!J.ready('ppi-sectors', p)) return;
    const S = [['total', 'PPI', RED, 2], ['A', 'Agriculture', GREEN, 1.5], ['B', 'Mining', GREY, 1.5], ['C', 'Manufacturing', NAVY, 1.5],
      ['D', 'Electricity and gas', YELLOW, 1.5], ['E', 'Water', PURPLE, 1.5]];
    J.chart('ppi-sectors', { unit: '% y/y', zero: true, aria: 'PPI by sector, % y/y', series: S.map(([k, n, col, w]) => ({ key: k, name: n, color: col, w, suf: '%', rows: p[`${k}|yoy`] || [] })) });
  });
  // Chart 5, all-items CPI, % y/y, monthly from 1981; chart 6, annual from 1961 (change in the annual average)
  J.drawing('cpi-long-m-chart', () => {
    const c = CS(); if (!J.ready('cpi-long-m', c)) return;
    J.chart('cpi-long-m', { unit: '% y/y', zero: true, aria: 'CPI, % y/y, monthly', series: [{ key: 'cpi', name: 'CPI', color: RED, w: 1.5, nolegend: true, suf: '%', rows: c.overall || [] }] });
  });
  J.drawing('cpi-long-a-chart', () => {
    const rows = J.memo('cpi_long_a', (d) => d.map((r) => ({ date: `${r.year}-01-01`, v: Number(r.yoy) })).sort((a, b) => (a.date < b.date ? -1 : 1)));
    if (!J.ready('cpi-long-a', rows)) return;
    J.state.annual['cpi-long-a'] = true;
    J.chart('cpi-long-a', { unit: '% y/y', zero: true, a: true, aria: 'CPI, % y/y, annual', series: [{ key: 'cpi', name: 'CPI', color: RED, nolegend: true, suf: '%', rows }] });
  });

  // Heat table: rows and labels in index.html (<tr data-k="series">); this fills the month headings and the cells with
  // DOSM's published y/y for the latest 12 months, each row coloured on its own range (green lowest, red highest).
  const STOPS = [[0, [99, 190, 123]], [0.5, [255, 235, 132]], [1, [248, 105, 107]]];
  const heat = (t) => { const i = t > 0.5 ? 1 : 0; const [t0, c0] = STOPS[i], [t1, c1] = STOPS[i + 1], f = (t - t0) / (t1 - t0); return `rgb(${c0.map((c, k) => Math.round(c + (c1[k] - c) * f)).join(',')})`; };
  J.drawing('div-heat-table', () => {
    const tbl = document.getElementById('div-heat-table'); if (!tbl) return;
    const heads = Array.from(tbl.querySelectorAll('thead th[data-c="m"]')), rows = Array.from(tbl.querySelectorAll('tbody tr[data-k]'));
    const c = CS();
    const clear = () => { heads.forEach((h) => { h.textContent = ''; }); rows.forEach((tr) => tr.querySelectorAll('td[data-c="m"]').forEach((td) => { td.textContent = ''; td.style.background = ''; })); };
    if (c === 'bad' || !c) { clear(); return; }
    const dates = (c.overall || []).map((r) => r.date).slice(-heads.length);
    heads.forEach((h, i) => { const d = dates[i]; h.textContent = d ? `${MY_MON[+d.slice(5, 7) - 1]} ${d.slice(2, 4)}` : ''; });
    rows.forEach((tr) => {
      const s = new Map((c[tr.dataset.k] || []).map((r) => [r.date, r.v]));
      const vs = dates.map((d) => s.get(d)).filter((v) => v != null), lo = Math.min(...vs), hi = Math.max(...vs);
      tr.querySelectorAll('td[data-c="m"]').forEach((td, i) => {
        const v = s.get(dates[i]);
        td.textContent = v == null ? '' : J.f1(v).replace(/^-0\.0$/, '0.0');
        td.style.background = v == null ? '' : heat(hi > lo ? (v - lo) / (hi - lo) : 0.5);
        td.style.color = '#1a1a1a';
      });
    });
  });
})();

// Financial tab: ringgit per US$ (BIS bilateral exchange rates WS_XRU, from national sources), daily, full history, as
// published. Daily points, so drawn here rather than on the monthly house frame, in the same style.
(() => {
  const J = window.JG;
  const INK = '#495057', RED = '#BD1B21';
  const dt = (s) => new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10) || 1));
  const dLabel = (s) => `${+s.slice(8, 10)} ${MY_MON[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}`;
  J.drawing('fx-daily-chart', (box) => {
    const all = J.memo('my_fx_daily', (d) => d.map((r) => ({ date: String(r.date), v: Number(r.rate) })).filter((r) => r.v > 0 && r.date).sort((a, b) => (a.date < b.date ? -1 : 1)));
    if (!J.ready('fx-daily', all)) return;
    const rows = J.slice(all, 'fx-daily');
    box.replaceChildren();
    if (!rows.length) return;
    rows.forEach((r) => { r.t = dt(r.date); });
    const W = box.clientWidth, H = J.H(box, 340), m = { t: 28, r: 18, b: 26, l: 40 };
    if (W < 120) return;
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('class', 'ad-chart').attr('role', 'img').attr('aria-label', 'Ringgit per US dollar, daily');
    const y = d3.scaleLinear([d3.min(rows, (r) => r.v), d3.max(rows, (r) => r.v)], [H - m.b, m.t]).nice(6), ticks = y.ticks(6);
    const fmt = d3.format((ticks[1] - ticks[0]) < 0.095 ? '.2f' : (ticks[1] - ticks[0]) < 1 ? '.1f' : ',.0f');
    svg.append('g').selectAll('line').data(ticks).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y).attr('y2', y).attr('stroke', 'var(--ad-grid)');
    const ya = svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).tickValues(ticks).tickSize(0).tickPadding(8).tickFormat(fmt));
    ya.attr('font-size', null).attr('font-family', null); ya.select('.domain').attr('stroke', INK);
    svg.append('text').attr('x', 0).attr('y', m.t - 14).text('Ringgit per US$');
    const x = d3.scaleUtc([rows[0].t, rows[rows.length - 1].t], [m.l, W - m.r]);
    const y0 = rows[0].t.getUTCFullYear() + (rows[0].date.slice(5) === '01-01' ? 0 : 1), y1 = rows[rows.length - 1].t.getUTCFullYear();
    const pxYear = (W - m.l - m.r) / Math.max(1, (rows[rows.length - 1].t - rows[0].t) / (365.25 * 864e5));
    const every = [1, 2, 5, 10].find((k) => k * pxYear >= 40) || 10;
    const xa = svg.append('g').attr('transform', `translate(0,${H - m.b})`);
    xa.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('stroke', INK);
    if (rows[0].date.slice(5) !== '01-01') {
      xa.append('line').attr('x1', m.l).attr('x2', m.l).attr('y2', 5).attr('stroke', INK);
      xa.append('text').attr('x', m.l).attr('y', 17).attr('text-anchor', 'middle').text(`${MY_MON[+rows[0].date.slice(5, 7) - 1]} ${rows[0].date.slice(2, 4)}`);
    }
    d3.range(y0, y1 + 1).forEach((yy) => {
      const p = x(new Date(Date.UTC(yy, 0, 1))), major = (yy - y0) % every === 0 && !(rows[0].date.slice(5) !== '01-01' && p - m.l < 40);
      xa.append('line').attr('x1', p).attr('x2', p).attr('y2', major ? 5 : 2.5).attr('stroke', INK);
      if (major) xa.append('text').attr('x', p).attr('y', 17).attr('text-anchor', 'middle').text(yy);
    });
    svg.append('path').attr('d', d3.line().x((r) => x(r.t)).y((r) => y(r.v))(rows)).attr('fill', 'none').attr('stroke', RED).attr('stroke-width', 1.5).attr('stroke-linejoin', 'round');
    svg.selectAll('text').style('fill', INK).style('font-size', 'var(--cds-font-size-caption)').style('font-family', 'Arial, var(--font-anthropic-sans), sans-serif');
    const card = document.getElementById('fx-daily'), tip = J.tip(card);
    const rule = svg.append('line').attr('y1', m.t).attr('y2', H - m.b).attr('stroke', INK).attr('stroke-dasharray', '3 3').attr('display', 'none');
    const dot = svg.append('circle').attr('r', 2.5).attr('fill', RED).attr('display', 'none');
    const bis = d3.bisector((r) => r.t).center;
    svg.append('rect').attr('x', m.l).attr('width', W - m.l - m.r).attr('height', H).attr('fill', 'transparent')
      .on('mousemove', (ev) => {
        const r = rows[bis(rows, x.invert(d3.pointer(ev)[0]))]; if (!r) return;
        rule.attr('display', null).attr('x1', x(r.t)).attr('x2', x(r.t)); dot.attr('display', null).attr('cx', x(r.t)).attr('cy', y(r.v));
        const cr = card.getBoundingClientRect();
        J.showTip(card, tip, dLabel(r.date), [[RED, 'Ringgit per US$: ', d3.format('.4f')(r.v)]], ev.clientX - cr.left, ev.clientY - cr.top);
      })
      .on('mouseleave', () => { rule.attr('display', 'none'); dot.attr('display', 'none'); tip.style.display = 'none'; });
  });
})();
