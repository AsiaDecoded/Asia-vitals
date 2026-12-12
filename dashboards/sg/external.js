// Singapore External tab (12 Dec 2026): merchandise trade (Enterprise Singapore via SingStat) and the balance of payments,
// reserves and investment position (SingStat, MAS). Data: sg_ext_monthly, sg_ext_bop, sg_ext_partners, sg_ext_table
// (source sg_ext_singstat in AsiaDecoded/asia-vitals, which reads trade_sg's file for the trade tables trade_sg already has).
// Calculated, approved 12 Dec 2026: US$ at BIS rates, % of GDP, NODX contributions, import cover. 3-month moving
// averages and annual sums are calculated here.
(() => {
  const J = window.JG;
  const { NAVY, BLUE, RED } = J.COL;
  const YELLOW = '#FFC000', GREEN = '#92D050', GREY = '#495057', LGREY = '#ADB5BD', PURPLE = '#7030A0', LRED = '#F1A9A0', DBLUE = '#1F4E79', MGREY = '#A6A6A6';
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const byDate = (a, b) => (a.date < b.date ? -1 : 1);
  const mi = (d) => +d.slice(0, 4) * 12 + (+d.slice(5, 7) - 1);
  const push = (o, k, date, v) => { if (v != null) (o[k] = o[k] || []).push({ date, v }); };
  const sortAll = (o) => Object.values(o).forEach((a) => a.sort(byDate));

  // one memo per dataset (J.memo caches by dataset name)
  const MO = () => J.memo('sg_ext_monthly', (d) => {
    const usd = {}, sgd = {}, val = {};
    d.forEach((r) => { const date = String(r.date).slice(0, 10); push(usd, r.series, date, J.num(r.usd_mn)); push(sgd, r.series, date, J.num(r.sgd_mn)); push(val, r.series, date, J.num(r.value)); });
    [usd, sgd, val].forEach(sortAll);
    return { usd, sgd, val };
  });
  const BO = () => J.memo('sg_ext_bop', (d) => {
    const usd = {}, pct = {};
    d.forEach((r) => { const date = String(r.date).slice(0, 10); push(usd, r.series, date, J.num(r.usd_mn)); push(pct, r.series, date, J.num(r.pct_gdp)); });
    [usd, pct].forEach(sortAll);
    return { usd, pct };
  });
  const PA = () => J.memo('sg_ext_partners', (d) => {
    const o = {};
    d.forEach((r) => { const v = J.num(r.usd_mn); if (v != null) ((o[r.flow] = o[r.flow] || {})[r.partner] = o[r.flow][r.partner] || []).push({ date: String(r.date).slice(0, 10), v }); });
    Object.values(o).forEach(sortAll);
    return o;
  });
  const ok = (m) => (m && m !== 'bad' ? m : null);

  // US$ million -> bn; 3-month moving average over consecutive months; annual sums with the latest year to date
  const bn = (rows) => (rows || []).map((r) => ({ date: r.date, v: r.v / 1000 }));
  const ma3 = (rows) => (rows || []).map((r, i, a) => (i >= 2 && mi(a[i - 2].date) === mi(r.date) - 2 ? { date: r.date, v: (r.v + a[i - 1].v + a[i - 2].v) / 3 } : null)).filter(Boolean);
  const annual = (rows) => {
    rows = rows || []; if (!rows.length) return [];
    const last = rows[rows.length - 1].date, Y = +last.slice(0, 4), M = +last.slice(5, 7), by = new Map();
    rows.forEach((r) => { const y = +r.date.slice(0, 4); const a = by.get(y) || [0, 0]; a[0] += r.v; a[1] += 1; by.set(y, a); });
    return Array.from(by.entries()).filter(([y, [, n]]) => n === 12 || (y === Y && n === M)).map(([y, [s]]) => (y === Y && M < 12
      ? { date: `${y}-01-01`, v: s, h: true, t: `Jan–${MON[M - 1]} ${y}` } : { date: `${y}-01-01`, v: s })).sort(byDate);
  };
  const diff = (a, b) => { const m = new Map((b || []).map((r) => [r.date, r.v])); return (a || []).filter((r) => m.has(r.date)).map((r) => ({ date: r.date, v: r.v - m.get(r.date) })); };

  // Chart 1: merchandise exports and imports: value (US$ bn, 3mma), volume (S$ bn at 2023 prices, 3mma), annual (US$ bn)
  J.seg('x-trade', 'x-trade');
  J.drawing('x-trade-chart', () => {
    const m = MO(); if (!J.ready('x-trade', m)) return;
    const v = J.state['x-trade'];
    if (v === 'volume') {
      J.chart('x-trade', { unit: 'S$ bn, 2023 prices, 3mma', aria: 'Singapore merchandise trade volume, 3-month moving average', series: [
        { key: 'x', name: 'Exports', color: NAVY, rows: ma3(bn(ok(m).sgd.exports_real)) },
        { key: 'm', name: 'Imports', color: RED, rows: ma3(bn(ok(m).sgd.imports_real)) }] });
      return;
    }
    if (v === 'annual') {
      J.chart('x-trade', { a: true, unit: 'US$ bn', aria: 'Singapore merchandise exports and imports, annual', series: [
        { key: 'x', name: 'Exports', color: NAVY, bar: true, z: 0, rows: annual(bn(ok(m).usd.exports)) },
        { key: 'm', name: 'Imports', color: RED, rows: annual(bn(ok(m).usd.imports)) }] });
      return;
    }
    J.chart('x-trade', { unit: 'US$ bn, 3mma', aria: 'Singapore merchandise exports and imports, US$, 3-month moving average', series: [
      { key: 'x', name: 'Exports', color: NAVY, rows: ma3(bn(ok(m).usd.exports)) },
      { key: 'm', name: 'Imports', color: RED, rows: ma3(bn(ok(m).usd.imports)) }] });
  });

  // Chart 2: merchandise trade balance, US$ bn (exports minus imports, calculated)
  J.seg('x-tb', 'x-tb');
  J.drawing('x-tb-chart', () => {
    const m = MO(); if (!J.ready('x-tb', m)) return;
    const tb = diff(bn(ok(m).usd.exports), bn(ok(m).usd.imports));
    const a = J.state['x-tb'] === 'annual';
    J.chart('x-tb', { a, zero: true, unit: 'US$ bn', aria: 'Singapore merchandise trade balance', series: [
      { key: 'tb', name: 'Trade balance', color: NAVY, bar: true, nolegend: true, dec: a ? 1 : 2, rows: a ? annual(tb) : tb }] });
  });

  // Chart 3: NODX y/y (line) and the contributions of electronics and non-electronics (bars), ppt
  J.drawing('x-nodx-chart', () => {
    const m = MO(); if (!J.ready('x-nodx', m)) return;
    const V = ok(m).val;
    J.chart('x-nodx', { zero: true, unit: '% y/y, ppt', aria: 'Singapore non-oil domestic exports, y/y, and contributions', series: [
      { key: 'e', name: 'Electronics', color: BLUE, bar: true, z: 1, suf: ' ppt', rows: V.nodx_elec_ctb || [] },
      { key: 'n', name: 'Non-electronics', color: YELLOW, bar: true, z: 0, suf: ' ppt', rows: V.nodx_nonelec_ctb || [] },
      { key: 'y', name: 'NODX', color: RED, top: true, suf: '%', rows: V.nodx_yoy || [] }] });
  });

  // Chart 4: total exports by type, US$ bn (3mma, stacked) or share of total exports (%, 3mma)
  const TYPES = [['nodx', 'NODX', NAVY], ['oil_dx', 'Oil domestic', GREY], ['norx', 'Non-oil re-exports', YELLOW], ['oil_rx', 'Oil re-exports', LGREY]];
  J.seg('x-type', 'x-type');
  J.drawing('x-type-chart', () => {
    const m = MO(); if (!J.ready('x-type', m)) return;
    const U = ok(m).usd, share = J.state['x-type'] === 'share';
    const tot = new Map(ma3(U.exports).map((r) => [r.date, r.v]));
    J.chart('x-type', { cap: share ? 100 : null, unit: share ? '% of total exports, 3mma' : 'US$ bn, 3mma', aria: 'Singapore exports by type',
      series: TYPES.map(([k, name, color], i) => {
        const r = ma3(U[k]);
        return { key: k, name, color, bar: true, z: i, suf: share ? '%' : '', dec: share ? 1 : 2,
          rows: share ? r.filter((x) => tot.get(x.date)).map((x) => ({ date: x.date, v: (x.v / tot.get(x.date)) * 100 })) : bn(r).map((x) => x) };
      }) });
  });

  // Chart 5: electronics exports: electronics NODX and electronics re-exports, US$ bn, 3mma or annual
  J.seg('x-elec', 'x-elec');
  J.drawing('x-elec-chart', () => {
    const m = MO(); if (!J.ready('x-elec', m)) return;
    const U = ok(m).usd, a = J.state['x-elec'] === 'annual';
    const f = (k) => (a ? annual(bn(U[k])) : ma3(bn(U[k])));
    J.chart('x-elec', { a, unit: a ? 'US$ bn' : 'US$ bn, 3mma', aria: 'Singapore electronics exports', series: [
      { key: 'rx', name: 'Re-exports', color: YELLOW, bar: a, z: 0, rows: f('rx_elec') },
      { key: 'dx', name: 'Domestic exports', color: BLUE, bar: a, z: 1, rows: f('nodx_elec') }] });
  });

  // partners: legend order; RoW = total minus the partners shown (calculated) sits on the zero line
  const PARTNERS = [['CN', 'CHN', RED], ['HK', 'HKG', LRED], ['US', 'US', NAVY], ['MY', 'MYS', LGREY], ['TW', 'TWN', BLUE],
    ['ID', 'IDN', GREEN], ['KR', 'KOR', PURPLE], ['EU', 'EU', DBLUE]];
  const rowOf = (F, flows) => {      // {partner: rows} summed over the flows, with RoW
    const sum = (p) => { const acc = new Map(); flows.forEach((fl) => ((F[fl] || {})[p] || []).forEach((r) => acc.set(r.date, (acc.get(r.date) || 0) + r.v))); return acc; };
    const out = {}, tot = sum('WLD');
    out.WLD = Array.from(tot, ([date, v]) => ({ date, v })).sort(byDate);
    const rest = new Map(tot);
    PARTNERS.forEach(([p]) => { const s = sum(p); out[p] = Array.from(s, ([date, v]) => ({ date, v })).sort(byDate); s.forEach((v, d) => rest.set(d, rest.get(d) - v)); });
    out.RoW = Array.from(rest, ([date, v]) => ({ date, v })).filter((r) => PARTNERS.every(([p]) => out[p].some((x) => x.date === r.date))).sort(byDate);
    return out;
  };

  // Chart 6: partner shares of exports, imports or trade: inner ring 2003, outer ring the latest year (to date)
  const PIE_BASE = 2003;
  const LIGHT = [GREEN, LGREY, YELLOW, LRED];
  J.seg('x-pie', 'x-pie');
  J.drawing('x-pie-chart', () => {
    const P = PA(); if (!J.ready('x-pie', P)) return;
    const f = J.state['x-pie'], flows = f === 'trade' ? ['exports', 'imports'] : [f];
    const R0 = rowOf(ok(P), flows);
    const parts = PARTNERS.map(([key, name, color]) => ({ key, name, color })).concat([{ key: 'RoW', name: 'RoW', color: YELLOW }]);
    J.legend('x-pie', parts, {}, 'x-pie-chart', null, true);
    const box = document.getElementById('x-pie-chart'); box.replaceChildren();
    const tot = R0.WLD; if (tot.length < 12) return;
    const last = tot[tot.length - 1].date, year = +last.slice(0, 4), M = +last.slice(5, 7);
    const ring = (y, label, period) => {
      const s = (k) => d3.sum((R0[k] || []).filter((r) => +r.date.slice(0, 4) === y), (r) => r.v), all = s('WLD');
      return { label, period, parts: parts.map((p) => ({ ...p, v: all ? (s(p.key) / all) * 100 : 0 })) };
    };
    const rings = [ring(PIE_BASE, `${PIE_BASE}`, `${PIE_BASE}`), ring(year, M < 12 ? `${year} YTD` : `${year}`, M < 12 ? `Jan to ${MON[M - 1]} ${year}` : `${year}`)];
    const W = box.clientWidth, H = J.H(box, 340), m = { t: 28, b: 8 };
    if (W < 120) return;
    const what = f === 'trade' ? 'trade' : f;
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('class', 'ad-chart').attr('role', 'img')
      .attr('aria-label', `Partner shares of Singapore's merchandise ${what}: ${rings[0].label} inside, ${rings[1].label} outside`);
    svg.append('text').attr('x', 0).attr('y', m.t - 14).text(`% of ${what}`);
    const R = Math.min(W / 2 - 10, (H - m.t - m.b) / 2), g = svg.append('g').attr('transform', `translate(${W / 2},${m.t + (H - m.t - m.b) / 2})`);
    const card = document.getElementById('x-pie'), tip = J.tip(card), pie = d3.pie().sort(null).value((d) => d.v), labels = [];
    [[rings[0], 0.42 * R, 0.68 * R], [rings[1], 0.72 * R, R]].forEach(([rg, r0, r1]) => {
      const arc = d3.arc().innerRadius(r0).outerRadius(r1);
      g.append('g').selectAll('path').data(pie(rg.parts)).join('path').attr('d', arc).attr('fill', (d) => d.data.color).attr('stroke', 'var(--color-panel)').attr('stroke-width', 1)
        .on('mousemove', (ev, d) => { const cr = card.getBoundingClientRect(); J.showTip(card, tip, rg.period, [[d.data.color, `${d.data.name}: `, `${d3.format('.1f')(d.data.v)}%`]], ev.clientX - cr.left, ev.clientY - cr.top); })
        .on('mouseleave', () => { tip.style.display = 'none'; });
      pie(rg.parts).filter((d) => d.data.v >= 3).forEach((d) => { const [x, y] = arc.centroid(d); labels.push({ x, y, t: d3.format('.0f')(d.data.v), dark: LIGHT.includes(d.data.color) }); });
    });
    const tx = g.append('g').attr('text-anchor', 'middle').attr('pointer-events', 'none');
    labels.forEach((l) => tx.append('text').attr('x', l.x).attr('y', l.y).attr('dy', '0.35em').attr('data-c', l.dark ? GREY : '#FFFFFF').text(l.t));
    tx.append('text').attr('y', -4).text(`Inner: ${rings[0].label}`);
    tx.append('text').attr('y', 12).text(`Outer: ${rings[1].label}`);
    svg.selectAll('text').style('fill', GREY).style('font-size', 'var(--cds-font-size-caption)').style('font-family', 'Arial, var(--font-anthropic-sans), sans-serif');
    tx.selectAll('text[data-c]').each(function () { d3.select(this).style('fill', this.getAttribute('data-c')); });
  });

  // Chart 7: trade by market: exports or imports y/y (3mma of the US$ values), or the balance by market (US$ bn, 3mma)
  J.seg('x-mkt', 'x-mkt');
  J.drawing('x-mkt-chart', () => {
    const P = PA(); if (!J.ready('x-mkt', P)) return;
    const f = J.state['x-mkt'], F = ok(P);
    if (f === 'balance') {
      const X = rowOf(F, ['exports']), Mm = rowOf(F, ['imports']);
      const parts = [['RoW', 'RoW', YELLOW]].concat(PARTNERS).map(([k, name, color], i) => ({ key: k, name, color, bar: true, z: i, dec: 2, rows: ma3(bn(diff(X[k], Mm[k]))) }));
      J.chart('x-mkt', { off: 'x-mkt-bal', zero: true, unit: 'US$ bn, 3mma', aria: 'Singapore merchandise trade balance by market', series: parts.concat([
        { key: 'WLD', name: 'Total', color: GREY, top: true, dec: 2, rows: ma3(bn(diff(X.WLD, Mm.WLD))) }]) });
      return;
    }
    const R0 = rowOf(F, [f]);
    const yoy = (rows) => { const s = ma3(rows), at = new Map(s.map((r) => [r.date, r.v])); return s.map((r) => { const y = `${+r.date.slice(0, 4) - 1}${r.date.slice(4)}`; return at.get(y) ? { date: r.date, v: (r.v / at.get(y) - 1) * 100 } : null; }).filter(Boolean); };
    J.chart('x-mkt', { off: 'x-mkt-yoy', zero: true, unit: '% y/y, 3mma', aria: `Singapore merchandise ${f} by market, y/y`, series: PARTNERS.map(([k, name, color]) => ({ key: k, name, color, suf: '%', rows: yoy(R0[k]) }))
      .concat([{ key: 'WLD', name: 'Total', color: GREY, top: true, w: 3, suf: '%', rows: yoy(R0.WLD) }]) });
  });

  // Chart 8: current account and its parts, % of GDP, quarterly
  J.drawing('x-ca-chart', () => {
    const b = BO(); if (!J.ready('x-ca', b)) return;
    const P = ok(b).pct;
    J.chart('x-ca', { q: true, zero: true, unit: '% of GDP', aria: 'Singapore current account and its parts, % of GDP', series: [
      { key: 'g', name: 'Goods', color: DBLUE, bar: true, z: 0, suf: '%', rows: P.goods || [] },
      { key: 's', name: 'Services', color: YELLOW, bar: true, z: 1, suf: '%', rows: P.services || [] },
      { key: 'p', name: 'Primary', color: GREEN, bar: true, z: 2, suf: '%', rows: P.primary || [] },
      { key: 'x', name: 'Secondary', color: MGREY, bar: true, z: 3, suf: '%', rows: P.secondary || [] },
      { key: 'ca', name: 'Total', color: RED, top: true, suf: '%', rows: P.ca || [] }] });
  });

  // Chart 9: services exports or imports by the six largest types, US$ bn per quarter
  const SVC = [['transport', 'Transport', NAVY], ['business', 'OBS', BLUE], ['financial', 'Finance', YELLOW], ['telecom', 'ICT', GREEN],
    ['ip', 'IP', PURPLE], ['travel', 'Travel', LRED]];
  J.seg('x-svc', 'x-svc');
  J.drawing('x-svc-chart', () => {
    const b = BO(); if (!J.ready('x-svc', b)) return;
    const U = ok(b).usd, f = J.state['x-svc'] === 'm' ? 'm' : 'x';
    J.chart('x-svc', { off: `x-svc-${f}`, q: true, unit: 'US$ bn per quarter', aria: `Singapore services ${f === 'x' ? 'exports' : 'imports'} by type`,
      series: SVC.map(([k, name, color], i) => ({ key: k, name, color, bar: true, z: i, dec: 1, rows: bn(U[`svc_${f}_${k}`]) })) });
  });

  // Chart 10: financial account by type and reserve assets, % of GDP (positive: net acquisition of assets abroad)
  J.drawing('x-fin-chart', () => {
    const b = BO(); if (!J.ready('x-fin', b)) return;
    const P = ok(b).pct;
    J.chart('x-fin', { q: true, zero: true, unit: '% of GDP', aria: 'Singapore financial account and reserve assets, % of GDP', series: [
      { key: 'd', name: 'FDI', color: NAVY, bar: true, z: 0, suf: '%', rows: P.fin_direct || [] },
      { key: 'p', name: 'Portfolio', color: BLUE, bar: true, z: 1, suf: '%', rows: P.fin_portfolio || [] },
      { key: 'v', name: 'Deriv.', color: LGREY, bar: true, z: 2, suf: '%', rows: P.fin_deriv || [] },
      { key: 'o', name: 'Other', color: YELLOW, bar: true, z: 3, suf: '%', rows: P.fin_other || [] },
      { key: 'r', name: 'Reserves', color: GREEN, bar: true, z: 4, suf: '%', rows: P.reserve_assets || [] },
      { key: 'f', name: 'Total', color: RED, top: true, suf: '%', rows: P.fin || [] }] });
  });

  // Chart 11: official foreign reserves, US$ bn (end of month, published) and import cover, months (calculated, RHS)
  J.drawing('x-res-chart', () => {
    const m = MO(); if (!J.ready('x-res', m)) return;
    J.chart('x-res', { unit: 'US$ bn', unitR: 'Months', aria: 'Singapore official foreign reserves and import cover', series: [
      { key: 'res', name: 'FX reserves', color: NAVY, rows: bn(ok(m).usd.reserves) },
      { key: 'cov', name: 'Import cover (RHS)', color: RED, right: true, suf: ' months', rows: ok(m).val.import_cover || [] }] });
  });

  // Chart 12: international investment position: assets, liabilities, net; % of GDP or US$ bn, end of quarter
  J.seg('x-iip', 'x-iip');
  J.drawing('x-iip-chart', () => {
    const b = BO(); if (!J.ready('x-iip', b)) return;
    const usd = J.state['x-iip'] === 'usd', S = usd ? ok(b).usd : ok(b).pct;
    const f = (k) => (usd ? bn(S[k]) : S[k] || []);
    J.chart('x-iip', { q: true, zero: true, unit: usd ? 'US$ bn' : '% of GDP', aria: 'Singapore international investment position', series: [
      { key: 'net', name: 'Net', color: BLUE, bar: true, dec: 0, suf: usd ? '' : '%', rows: f('iip_net') },
      { key: 'a', name: 'Assets', color: NAVY, dec: 0, suf: usd ? '' : '%', rows: f('iip_assets') },
      { key: 'l', name: 'Liabilities', color: RED, dec: 0, suf: usd ? '' : '%', rows: f('iip_liab') }] });
  });

  // Table: the balance of payments sparkline table
  J.drawing('x-bop-table', () => J.sparkTable && J.sparkTable('x-bop', 'sg_ext_table'));
})();
