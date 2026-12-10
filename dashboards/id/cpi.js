// Inflation tab: Indonesia CPI and WPI, all as published by BPS-Statistics Indonesia.
//   id_cpi: CPI via Bank Indonesia SEKI table VIII.1 (all items from 1966, group indices and m/m from 2020).
//   id_cpi_bps: BPS WebAPI: press-release tables (groups and components with y/y and contributions, 2020 on) and
//     static table 908 (m/m of CPI, core, administered and volatile food from 2009).
//   id_ppi: WPI (IHPB, 2023 = 100) from the WPI press releases, 2025 on.

const inum = (v) => (v === '' || v == null ? null : Number(v));

dash.calc('cpi_series', {
  title: 'CPI series (SEKI)',
  description: 'CPI rows from Bank Indonesia SEKI (all items from 1966, the 11 expenditure groups from 2020) with cells read as numbers.',
  inputs: ['id_cpi'],
  fn: (id_cpi) => id_cpi.map((r) => ({
    date: r.date, series: r.series, label: r.label, order: Number(r.order),
    index: inum(r.index), mom: inum(r.mom), ytd: inum(r.ytd), yoy: inum(r.yoy),
  })),
});

dash.calc('bps_series', {
  title: 'CPI series (BPS)',
  description: 'CPI rows from the BPS WebAPI (groups and components: y/y, m/m, contributions) with cells read as numbers.',
  inputs: ['id_cpi_bps'],
  fn: (id_cpi_bps) => id_cpi_bps.map((r) => ({
    date: r.date, series: r.series, label: r.label, kind: r.kind, order: Number(r.order),
    index: inum(r.index), mom: inum(r.mom), ytd: inum(r.ytd), yoy: inum(r.yoy),
    contrib_mom: inum(r.contrib_mom), contrib_yoy: inum(r.contrib_yoy),
  })),
});

dash.calc('ppi_series', {
  title: 'WPI series',
  description: 'Wholesale price index rows (general and five sections) with cells read as numbers.',
  inputs: ['id_ppi'],
  fn: (id_ppi) => id_ppi.map((r) => ({
    date: r.date, series: r.series, label: r.label, order: Number(r.order),
    index: inum(r.index), mom: inum(r.mom), yoy: inum(r.yoy), contrib_yoy: inum(r.contrib_yoy),
  })),
});

dash.calc('cpi_latest', {
  title: 'Latest month and the one before',
  description: 'Published y/y for CPI, core, administered prices and volatile food, and CPI m/m: latest month and the month before.',
  inputs: ['bps_series'],
  fn: (bps_series) => {
    const row = {};
    [['all', 'yoy'], ['core', 'yoy'], ['administered', 'yoy'], ['volatile', 'yoy'], ['all', 'mom']].forEach(([k, m]) => {
      const s = bps_series.filter((r) => r.series === k && r[m] != null && r.index != null).sort((a, b) => (a.date < b.date ? -1 : 1));
      const a = s[s.length - 1], b = s[s.length - 2];
      row[`${k}_${m}`] = a ? a[m] : null;
      row[`${k}_${m}_prev`] = b ? b[m] : null;
      if (k === 'all' && m === 'yoy') row.date = a ? a.date : null;
    });
    return [row];
  },
});

dash.calc('ppi_latest', {
  title: 'Latest WPI month',
  description: 'Published WPI y/y for the latest month and the month before.',
  inputs: ['ppi_series'],
  fn: (ppi_series) => {
    const s = ppi_series.filter((r) => r.series === 'wpi' && r.yoy != null).sort((a, b) => (a.date < b.date ? -1 : 1));
    const a = s[s.length - 1], b = s[s.length - 2];
    return [{ date: a ? a.date : null, wpi_yoy: a ? a.yoy : null, wpi_yoy_prev: b ? b.yoy : null }];
  },
});

dash.calc('cpi_heat', {
  title: 'CPI by component and group, y/y',
  description: 'Published y/y for CPI, its components and the 11 expenditure groups, January 2025 on.',
  inputs: ['bps_series'],
  fn: (bps_series) => bps_series.filter((r) => r.date >= '2025-01-01' && r.yoy != null && r.index != null)
    .map((r) => ({ date: r.date, series: r.series, name: r.series === 'all' ? 'CPI' : r.label, order: r.order, kind: r.kind, yoy: r.yoy })),
});

dash.calc('cpi_ctab', {
  title: 'Contributions to CPI y/y',
  description: 'Published contributions (andil, percentage points) of the components and the 11 expenditure groups to CPI y/y, January 2025 on; the CPI row is CPI y/y.',
  inputs: ['bps_series'],
  fn: (bps_series) => bps_series.filter((r) => r.date >= '2025-01-01' && r.contrib_yoy != null)
    .map((r) => ({ date: r.date, series: r.series, name: r.series === 'all' ? 'CPI' : r.label, order: r.order, kind: r.kind, contrib: r.contrib_yoy })),
});

(() => {
  const J = window.JG;
  const S = { grp: 'food', comp: 'core' };
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const mLabel = (d) => (d ? MONTHS[+d.slice(5, 7) - 1] + ' ' + d.slice(0, 4) : '');
  const visible = () => !document.getElementById('inflation').hidden;
  const pct = (v) => (v == null ? '—' : J.f1(v) + '%');
  const pct2 = (v) => (v == null ? '—' : d3.format('.2f')(v) + '%');
  const failed = (st) => st === 'error' || st === 'connect' || st === 'declined';
  const C = J.PAL;
  const NAMES = { all: 'CPI', core: 'Core', administered: 'Administered prices', volatile: 'Volatile food', energy: 'Energy', food_component: 'Food (bahan makanan)' };

  const seg = (id, key) => {
    const el = document.getElementById(id);
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      S[key] = b.dataset.s;
      el.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      J.redrawCpi();
    });
  };
  seg('cpi-grp-seg', 'grp');
  seg('cpi-comp-seg', 'comp');

  function legend(id, series) {
    const el = document.getElementById(id);
    el.replaceChildren();
    series.forEach((s) => {
      const span = document.createElement('span'); const ln = document.createElement('span');
      ln.className = s.bar ? 'sw' : 'ln'; ln.style.background = s.color;
      span.append(ln, document.createTextNode(s.name)); el.appendChild(span);
    });
  }

  // Wide rows by date from several datasets: pick = [[name, dataset rows, series, measure]].
  function wide(pick, id, keep) {
    const by = new Map();
    pick.forEach(([name, rows, series, meas]) => rows.forEach((r) => {
      if (r.series !== series || r[meas] == null) return;
      if (!by.has(r.date)) by.set(r.date, { date: r.date });
      by.get(r.date)[name] = r[meas];
    }));
    const out = Array.from(by.values()).filter(keep || (() => true)).sort((a, b) => (a.date < b.date ? -1 : 1));
    return J.slice(out, id);
  }

  // Load the datasets a chart needs; null (and the box cleared or marked failed) until all are ready.
  function ready(box, ids) {
    const ds = ids.map((i) => dash.data(i));
    if (ds.some((d) => failed(d.status))) { J.fail(box); return null; }
    if (ds.some((d) => d.status !== 'ok')) { box.replaceChildren(); return null; }
    return ds.map((d) => d.data);
  }

  function xAxisBand(svg, rows, x, ml, W, H) {
    const years = Array.from(new Set(rows.map((r) => r.date.slice(0, 4))));
    let xt, xf;
    if (years.length <= 3) {
      const every = rows.length > 18 ? 3 : rows.length > 9 ? 2 : 1;
      xt = rows.map((r) => r.date).filter((d) => (+d.slice(5, 7) - 1) % every === 0);
      xf = (d) => `${MONTHS[+d.slice(5, 7) - 1]} ${d.slice(2, 4)}`;
    } else {
      const step = [1, 2, 5, 10].find((n) => years.length / n <= Math.max(1, (W - ml) / 56)) || 10;
      xt = rows.map((r) => r.date).filter((d) => d.slice(5, 7) === '01' && +d.slice(0, 4) % step === 0);
      xf = (d) => d.slice(0, 4);
    }
    J.axisStyle(svg.append('g').attr('transform', `translate(0,${H - 20})`).call(d3.axisBottom(x).tickValues(xt).tickSize(0).tickFormat(xf)));
  }

  // Line chart.
  function lineChart(cardId, ids, series, rowsOf, H = 280) {
    const box = document.getElementById(cardId + '-chart');
    H = J.H(box, H);
    const ds = ready(box, ids); if (!ds) return;
    const rows = rowsOf(...ds);
    if (!rows.length) { box.replaceChildren(); return; }
    const keys = series.map((s) => s.key);
    const W = box.clientWidth;
    box.replaceChildren();
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`);
    const vals = rows.flatMap((r) => keys.map((k) => r[k])).filter((v) => v != null);
    const y = d3.scaleLinear([Math.min(0, d3.min(vals)), Math.max(0, d3.max(vals))], [H - 24, 10]).nice(8);
    const ticks = y.ticks(5);
    const fmt = d3.format(ticks.some((v) => !Number.isInteger(v)) ? '.1f' : '.0f');
    const ml = J.textWidth(svg, ticks.map(fmt)) + 10;
    const x = d3.scaleUtc([J.date(rows[0].date), J.date(rows[rows.length - 1].date)], [ml, W - 8]);
    svg.append('g').selectAll('line').data(ticks).join('line').attr('x1', ml).attr('x2', W - 8).attr('y1', y).attr('y2', y)
      .attr('stroke', (v) => (v === 0 ? 'var(--ad-axis)' : 'var(--ad-grid)'));
    J.axisStyle(svg.append('g').attr('transform', `translate(${ml - 4},0)`).call(d3.axisLeft(y).tickValues(ticks).tickSize(0).tickFormat(fmt)));
    const xax = d3.axisBottom(x).tickSize(0);
    if (rows.length <= 36) xax.ticks(d3.utcMonth.every(rows.length > 18 ? 3 : rows.length > 9 ? 2 : 1)).tickFormat(d3.utcFormat('%b %y'));
    else xax.ticks(Math.max(2, Math.round((W - ml) / 70))).tickFormat(d3.utcFormat('%Y'));
    J.axisStyle(svg.append('g').attr('transform', `translate(0,${H - 20})`).call(xax));
    series.forEach((s) => {
      svg.append('path').attr('d', d3.line().defined((r) => r[s.key] != null).x((r) => x(J.date(r.date))).y((r) => y(r[s.key]))(rows))
        .attr('fill', 'none').attr('stroke', s.color).attr('stroke-width', 2.5).attr('stroke-linecap', 'round').attr('stroke-linejoin', 'round');
    });
    legend(cardId + '-legend', series);
    const card = document.getElementById(cardId), tip = J.tip(card);
    const rule = svg.append('line').attr('y1', 8).attr('y2', H - 22).attr('stroke', 'var(--cds-chart-reference)').attr('display', 'none');
    const dots = series.map((s) => svg.append('circle').attr('r', 3.5).attr('fill', s.color).attr('display', 'none'));
    const bis = d3.bisector((r) => J.date(r.date)).center;
    svg.append('rect').attr('x', ml).attr('width', W - ml).attr('height', H).attr('fill', 'transparent')
      .on('mousemove', (ev) => {
        const r = rows[bis(rows, x.invert(d3.pointer(ev)[0]))];
        const px = x(J.date(r.date));
        rule.attr('display', null).attr('x1', px).attr('x2', px);
        dots.forEach((d, i) => (r[series[i].key] == null ? d.attr('display', 'none') : d.attr('display', null).attr('cx', px).attr('cy', y(r[series[i].key]))));
        const cr = card.getBoundingClientRect();
        J.showTip(card, tip, mLabel(r.date), series.map((s) => [s.color, s.name, pct(r[s.key])]), ev.clientX - cr.left, ev.clientY - cr.top);
      })
      .on('mouseleave', () => { rule.attr('display', 'none'); dots.forEach((d) => d.attr('display', 'none')); tip.style.display = 'none'; });
  }

  // Line (left axis) and bars (right axis, or the same axis) with the zero lines aligned.
  function barLine(cardId, ids, line, bar, rowsOf, H = 280) {
    const box = document.getElementById(cardId + '-chart');
    H = J.H(box, H);
    const ds = ready(box, ids); if (!ds) return;
    const rows = rowsOf(...ds);
    if (!rows.length) { box.replaceChildren(); return; }
    const W = box.clientWidth;
    box.replaceChildren();
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`);
    const yv = rows.map((r) => r[line.key]).filter((v) => v != null), mv = rows.map((r) => r[bar.key]).filter((v) => v != null);
    const ext = (v) => [Math.min(0, d3.min(v) ?? 0), Math.max(0, d3.max(v) ?? 0)];
    const [ylo, yhi] = ext(yv), [mlo, mhi] = ext(mv);
    const k = line.sameAxis || !yv.length ? 1 : Math.max(Math.abs(ylo), yhi, 0.1) / Math.max(Math.abs(mlo), mhi, 0.05);
    const y = d3.scaleLinear([Math.min(ylo, mlo * k), Math.max(yhi, mhi * k)], [H - 24, 10]).nice();
    const yR = d3.scaleLinear(y.domain().map((v) => v / k), y.range());
    const ticks = y.ticks(5), rticks = yR.ticks(5);
    const fmtOf = (t) => d3.format(t.some((v) => !Number.isInteger(v)) ? '.1f' : '.0f');
    const fmt = fmtOf(ticks), rfmt = fmtOf(rticks);
    const ml = J.textWidth(svg, ticks.map(fmt)) + 10;
    const mr = line.sameAxis ? 8 : J.textWidth(svg, rticks.map(rfmt)) + 10;
    const x = d3.scaleBand(rows.map((r) => r.date), [ml, W - mr]).padding(0.2);
    const cx = (d) => x(d) + x.bandwidth() / 2;
    svg.append('g').selectAll('line').data(ticks).join('line').attr('x1', ml).attr('x2', W - mr).attr('y1', y).attr('y2', y)
      .attr('stroke', (v) => (v === 0 ? 'var(--ad-axis)' : 'var(--ad-grid)'));
    J.axisStyle(svg.append('g').attr('transform', `translate(${ml - 4},0)`).call(d3.axisLeft(y).tickValues(ticks).tickSize(0).tickFormat(fmt)));
    if (!line.sameAxis) J.axisStyle(svg.append('g').attr('transform', `translate(${W - mr + 4},0)`).call(d3.axisRight(yR).tickValues(rticks).tickSize(0).tickFormat(rfmt)));
    xAxisBand(svg, rows, x, ml, W, H);
    svg.append('g').selectAll('rect').data(rows.filter((r) => r[bar.key] != null)).join('rect')
      .attr('x', (r) => x(r.date)).attr('width', x.bandwidth())
      .attr('y', (r) => yR(Math.max(0, r[bar.key]))).attr('height', (r) => Math.max(0.5, Math.abs(yR(r[bar.key]) - yR(0))))
      .attr('fill', bar.color);
    svg.append('path').attr('d', d3.line().defined((r) => r[line.key] != null).x((r) => cx(r.date)).y((r) => y(r[line.key]))(rows))
      .attr('fill', 'none').attr('stroke', line.color).attr('stroke-width', 2.5).attr('stroke-linecap', 'round').attr('stroke-linejoin', 'round');
    legend(cardId + '-legend', [line, { ...bar, bar: true }]);
    const card = document.getElementById(cardId), tip = J.tip(card);
    const rule = svg.append('line').attr('y1', 8).attr('y2', H - 22).attr('stroke', 'var(--cds-chart-reference)').attr('display', 'none');
    const dot = svg.append('circle').attr('r', 3.5).attr('fill', line.color).attr('display', 'none');
    svg.append('rect').attr('x', ml).attr('width', W - ml - mr).attr('height', H).attr('fill', 'transparent')
      .on('mousemove', (ev) => {
        const i = Math.max(0, Math.min(rows.length - 1, Math.floor((d3.pointer(ev)[0] - ml) / x.step())));
        const r = rows[i], px = cx(r.date);
        rule.attr('display', null).attr('x1', px).attr('x2', px);
        if (r[line.key] == null) dot.attr('display', 'none'); else dot.attr('display', null).attr('cx', px).attr('cy', y(r[line.key]));
        const cr = card.getBoundingClientRect();
        J.showTip(card, tip, mLabel(r.date), [[line.color, line.name, (line.two ? pct2 : pct)(r[line.key])], [bar.color, bar.name, pct2(r[bar.key])]], ev.clientX - cr.left, ev.clientY - cr.top);
      })
      .on('mouseleave', () => { rule.attr('display', 'none'); dot.attr('display', 'none'); tip.style.display = 'none'; });
  }

  // Contributions to CPI y/y (stacked bars) with CPI y/y (line), all as published.
  function contribChart() {
    const id = 'cpi-contrib', box = document.getElementById(id + '-chart');
    const ds = ready(box, ['bps_series']); if (!ds) return;
    // stacked from zero: core, then administered prices, then volatile food
    const PARTS = [
      { key: 'core', name: 'Core', color: '#FFC000', bar: true },
      { key: 'administered', name: 'Administered prices', color: '#1F4E79', bar: true },
      { key: 'volatile', name: 'Volatile food', color: '#92D050', bar: true },
    ];
    const lineColor = '#BD1B21';
    const rows = wide([['all', ds[0], 'all', 'yoy']].concat(PARTS.map((p) => [p.key, ds[0], p.key, 'contrib_yoy'])), id,
      (r) => r.all != null && PARTS.every((p) => r[p.key] != null));
    if (!rows.length) { box.replaceChildren(); return; }
    const keys = PARTS.map((p) => p.key);
    const W = box.clientWidth, H = J.H(box, 280);
    box.replaceChildren();
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`);
    const stack = d3.stack().keys(keys).value((d, k) => d[k] || 0).offset(d3.stackOffsetDiverging)(rows);
    const lo = Math.min(0, d3.min(stack, (s) => d3.min(s, (d) => d[0])), d3.min(rows, (r) => r.all));
    const hi = Math.max(0, d3.max(stack, (s) => d3.max(s, (d) => d[1])), d3.max(rows, (r) => r.all));
    const y = d3.scaleLinear([lo, hi], [H - 24, 10]).nice();
    const ticks = y.ticks(5);
    const fmt = d3.format(ticks.some((v) => !Number.isInteger(v)) ? '.1f' : '.0f');
    const ml = J.textWidth(svg, ticks.map(fmt)) + 10;
    const x = d3.scaleBand(rows.map((r) => r.date), [ml, W - 8]).padding(0.15);
    const cx = (d) => x(d) + x.bandwidth() / 2;
    svg.append('g').selectAll('line').data(ticks).join('line').attr('x1', ml).attr('x2', W - 8).attr('y1', y).attr('y2', y)
      .attr('stroke', (v) => (v === 0 ? 'var(--ad-axis)' : 'var(--ad-grid)'));
    J.axisStyle(svg.append('g').attr('transform', `translate(${ml - 4},0)`).call(d3.axisLeft(y).tickValues(ticks).tickSize(0).tickFormat(fmt)));
    xAxisBand(svg, rows, x, ml, W, H);
    svg.append('g').selectAll('g').data(stack).join('g').attr('fill', (s, i) => PARTS[i].color)
      .selectAll('rect').data((s) => s).join('rect')
      .attr('x', (d) => x(d.data.date)).attr('width', x.bandwidth())
      .attr('y', (d) => y(Math.max(d[0], d[1]))).attr('height', (d) => Math.abs(y(d[0]) - y(d[1])));
    svg.append('path').attr('d', d3.line().x((r) => cx(r.date)).y((r) => y(r.all))(rows))
      .attr('fill', 'none').attr('stroke', lineColor).attr('stroke-width', 2.5).attr('stroke-linecap', 'round').attr('stroke-linejoin', 'round');
    legend(id + '-legend', [{ name: 'CPI, y/y', color: lineColor }].concat(PARTS.slice().reverse()));
    const card = document.getElementById(id), tip = J.tip(card);
    const hl = svg.append('rect').attr('fill', 'var(--color-fg)').attr('opacity', 0.06).attr('display', 'none');
    const sg = (v) => (v == null ? '—' : (v > 0 ? '+' : '') + d3.format('.2f')(v) + 'ppt');
    svg.append('rect').attr('x', ml).attr('width', W - ml - 8).attr('height', H).attr('fill', 'transparent')
      .on('mousemove', (ev) => {
        const i = Math.max(0, Math.min(rows.length - 1, Math.floor((d3.pointer(ev)[0] - ml) / x.step())));
        const r = rows[i];
        hl.attr('display', null).attr('x', x(r.date) - x.step() * x.paddingInner() / 2).attr('width', x.step()).attr('y', 0).attr('height', H - 22);
        const cr = card.getBoundingClientRect();
        J.showTip(card, tip, mLabel(r.date), [[lineColor, 'CPI, y/y', pct2(r.all)]].concat(PARTS.slice().reverse().map((p) => [p.color, p.name, sg(r[p.key])])),
          ev.clientX - cr.left, ev.clientY - cr.top);
      })
      .on('mouseleave', () => { hl.attr('display', 'none'); tip.style.display = 'none'; });
  }

  // Tile figures and the takeaway's words: each figure is a drawing of its own.
  J.drawing('cpi-tile', (s) => {
    const D = dash.data(s.dataset.source), f = s.dataset.field, two = /_mom/.test(f);
    if (D.status === 'ok' && D.data.length) { s.classList.remove('dash-skeleton'); const v = D.data[0][f]; s.textContent = v == null ? '—' : (two ? d3.format('.2f')(v) : J.f1(v)); }
    else if (D.status !== 'loading') { s.classList.remove('dash-skeleton'); s.textContent = '—'; }
    else s.textContent = '—';
  });
  J.drawing('cpi-month', (hm) => {
    const L = dash.data('cpi_latest'), P = dash.data('ppi_latest');
    if (L.status === 'loading' || P.status === 'loading') { hm.textContent = '—'; return; }
    hm.classList.remove('dash-skeleton');
    const parts = [];
    if (L.status === 'ok' && L.data.length) parts.push(`${mLabel(L.data[0].date)} CPI`);
    if (P.status === 'ok' && P.data.length) parts.push(`${mLabel(P.data[0].date)} WPI`);
    hm.textContent = parts.join(', ');
  });
  // Takeaway: the sentences are in the HTML; these draw the month and figures, and show the WPI sentence when there is one.
  const latest = (id) => { const D = dash.data(id); return D.status === 'ok' && D.data.length ? D.data[0] : null; };
  J.drawing('cpi-tk', (g) => {
    const p = g.closest('p'); const L = dash.data('cpi_latest');
    if (p) p.classList.toggle('dash-skeleton', L.status === 'loading');
    const a = latest('cpi_latest'), w = latest('ppi_latest');
    if (p) p.querySelectorAll('.cpi-tk-s1').forEach((n) => { n.hidden = !a; });
    if (p) p.querySelectorAll('.cpi-tk-wpi').forEach((n) => { n.hidden = !(w && w.wpi_yoy != null); });
  });
  J.drawing('cpi-tk-m', (el) => { const r = latest(el.dataset.source); el.textContent = r ? mLabel(r.date) : '—'; });
  J.drawing('cpi-tk-v', (el) => { const r = latest(el.dataset.source); const v = r ? r[el.dataset.field] : null; el.textContent = v == null ? '—' : J.f1(v); });

  // Heat tables: one value per month, each row coloured on its own range (green low, amber middle, red high).
  function heatTable(tblId, calcId, field, fmt, sk) {
    const tbl = document.getElementById(tblId);
    const D = dash.data(calcId);
    if (failed(D.status)) { tbl.replaceChildren(); return; }
    if (D.status !== 'ok') return;
    const dates = Array.from(new Set(D.data.map((r) => r.date))).sort();
    const keys = Array.from(new Set(D.data.map((r) => r.series)))
      .sort((p, q) => D.data.find((r) => r.series === p).order - D.data.find((r) => r.series === q).order);
    const val = new Map(D.data.map((r) => [`${r.series}|${r.date}`, r]));
    const STOPS = [[0, [99, 190, 123]], [0.5, [255, 235, 132]], [1, [248, 105, 107]]];
    const color = (t) => {
      const i = t > 0.5 ? 1 : 0; const [t0, c0] = STOPS[i], [t1, c1] = STOPS[i + 1], f = (t - t0) / (t1 - t0);
      return `rgb(${c0.map((c, k) => Math.round(c + (c1[k] - c) * f)).join(',')})`;
    };
    tbl.replaceChildren();
    const head = tbl.createTHead().insertRow();
    ['', ''].concat(dates.map((d) => `${MONTHS[+d.slice(5, 7) - 1]} ${d.slice(2, 4)}`)).forEach((t) => {
      const th = document.createElement('th'); th.textContent = t; head.appendChild(th);
    });
    const tb = tbl.createTBody();
    let prevKind = null;
    keys.forEach((k) => {
      const r0 = D.data.find((r) => r.series === k);
      if (prevKind && r0.kind !== prevKind && r0.kind === 'group') { const sp = tb.insertRow(); sp.className = 'spacer'; sp.insertCell().colSpan = dates.length + 2; }
      prevKind = r0.kind;
      const tr = tb.insertRow();
      if (k === 'all' || k === 'core') tr.className = 'lead';
      if (k === 'energy' || k === 'food_component') tr.className = 'sub';
      const nc = tr.insertCell(); nc.textContent = NAMES[k] || r0.name;
      tr.insertCell().className = 'wt';
      const vs = dates.map((d) => (val.get(`${k}|${d}`) || {})[field]).filter((v) => v != null);
      const lo = Math.min(...vs), hi = Math.max(...vs);
      dates.forEach((d) => {
        const td = tr.insertCell(); const r = val.get(`${k}|${d}`);
        if (!r || r[field] == null) return;
        const s = fmt(r[field]);
        td.textContent = /^-0\.0+$/.test(s) ? s.slice(1) : s;
        td.className = 'heat';
        td.style.background = color(hi > lo ? (r[field] - lo) / (hi - lo) : 0.5);
        td.style.color = '#1a1a1a';
      });
    });
    heatScroll(tblId, sk);
  }

  const heatRO = {};
  function heatScroll(id, sk) {
    const tbl = document.getElementById(id);
    const wrap = tbl && tbl.closest('.jg-tablewrap');
    if (!wrap) return;
    // the scroll bar is in the HTML, under the table's box; its listeners are added once
    const bw = wrap.nextElementSibling;
    if (!bw || !bw.classList.contains('heat-barwrap')) return;
    if (!bw._bound) {
      bw._bound = true;
      const track = bw.querySelector('.heat-track'), thumb = bw.querySelector('.heat-thumb');
      const max = () => wrap.scrollWidth - wrap.clientWidth;
      const room = () => track.clientWidth - thumb.offsetWidth;
      let drag = null;
      const touched = () => { J.state[sk] = true; };
      ['wheel', 'touchstart', 'keydown'].forEach((ev) => wrap.addEventListener(ev, touched, { passive: true }));
      thumb.addEventListener('pointerdown', (e) => { touched(); drag = { x: e.clientX, s: wrap.scrollLeft }; thumb.setPointerCapture(e.pointerId); e.preventDefault(); });
      thumb.addEventListener('pointermove', (e) => { if (!drag || room() <= 0) return; wrap.scrollLeft = drag.s + (e.clientX - drag.x) * max() / room(); });
      thumb.addEventListener('pointerup', () => { drag = null; });
      thumb.addEventListener('pointercancel', () => { drag = null; });
      track.addEventListener('pointerdown', (e) => {
        if (e.target !== track) return;
        touched();
        const r = track.getBoundingClientRect();
        wrap.scrollLeft = ((e.clientX - r.left - thumb.offsetWidth / 2) / Math.max(1, room())) * max();
      });
      wrap.addEventListener('scroll', () => place());
    }
    const track = bw.querySelector('.heat-track'), thumb = bw.querySelector('.heat-thumb');
    function place() {
      const m = wrap.scrollWidth - wrap.clientWidth, r = track.clientWidth - thumb.offsetWidth;
      thumb.style.transform = `translateX(${m > 0 ? (wrap.scrollLeft / m) * r : 0}px)`;
    }
    const fit = () => {
      const row = tbl.tHead && tbl.tHead.rows[0];
      if (!row || row.cells.length < 3) return;
      const w1 = row.cells[0].getBoundingClientRect().width, w2 = row.cells[1].getBoundingClientRect().width;
      tbl.style.setProperty('--heat-c1', `${w1}px`);
      const fixed = w1 + w2, view = wrap.clientWidth - fixed, full = wrap.scrollWidth - fixed;
      track.style.marginLeft = `${fixed}px`;
      track.hidden = wrap.scrollWidth - wrap.clientWidth <= 1;
      thumb.style.width = `${Math.max(24, (view / Math.max(1, full)) * track.clientWidth)}px`;
      if (!J.state[sk]) {
        tbl.style.marginRight = '0px';
        wrap.scrollLeft = wrap.scrollWidth;
        const cells = Array.from(row.cells).slice(2);
        const first = cells.find((cell) => cell.offsetLeft - fixed >= wrap.scrollLeft - 1);
        if (first && first.offsetLeft - fixed > wrap.scrollLeft + 0.5) {
          tbl.style.marginRight = `${first.offsetLeft - fixed - wrap.scrollLeft}px`;
          wrap.scrollLeft = first.offsetLeft - fixed;
        }
      }
      place();
    };
    fit();
    if (!heatRO[id] && window.ResizeObserver) { heatRO[id] = new ResizeObserver(() => fit()); heatRO[id].observe(wrap); }
  }

  const GROUP_NAME = { food: 'Food, beverages and tobacco', housing: 'Housing, water, electricity and fuels', transport: 'Transport',
    restaurants: 'Food and beverage services', personal: 'Personal care and other services', education: 'Education', health: 'Health' };

  // Chart 10: policy rate (BIS, from Bank Indonesia, daily from Jul 2005; step line, broken at the 19 Aug 2016 switch
  // from the BI Rate to the 7-day reverse repo rate) and CPI y/y (SEKI, monthly). Asia Decoded house chart style.
  const POL = [{ key: 'rate', name: 'Policy rate', color: '#1A2564' }, { key: 'cpi', name: 'CPI inflation', color: '#BD1B21' }];
  J.state.polOff = J.state.polOff || {};
  function polChart() {
    const box = document.getElementById('cpi-pol-chart');
    const ds = ready(box, ['id_policy_rate', 'cpi_series']); if (!ds) return;
    const [R, C0] = ds;
    const rate = R.map((r) => ({ date: r.date, v: Number(r.rate), m: r.measure })).filter((r) => isFinite(r.v));
    const cpi = C0.filter((r) => r.series === 'all' && r.yoy !== '' && r.yoy != null).map((r) => ({ date: r.date, v: Number(r.yoy) }))
      .filter((r) => isFinite(r.v) && r.date >= '2005-01-01');
    const rs = J.slice(rate, 'cpi-pol'), cs = J.slice(cpi, 'cpi-pol');
    const lg = document.getElementById('cpi-pol-legend');
    if (lg) {
      lg.replaceChildren();
      POL.forEach((s) => {
        const on = !J.state.polOff[s.key];
        const b = document.createElement('button'); b.type = 'button'; b.className = 'ad-chk'; b.setAttribute('aria-pressed', String(on));
        b.innerHTML = `<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><rect x="0.5" y="0.5" width="11" height="11" fill="none" stroke="#495057"/>${on ? '<path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="#495057" stroke-width="1.4"/>' : ''}</svg><span class="ad-dot" style="background:${s.color}"></span>`;
        b.append(document.createTextNode(s.name));
        b.addEventListener('click', () => { J.state.polOff[s.key] = on; dash.draw('cpi-pol-chart'); });
        lg.appendChild(b);
      });
    }
    const ser = [];
    if (!J.state.polOff.rate && rs.length) ser.push({ ...POL[0], rows: rs });
    if (!J.state.polOff.cpi && cs.length) ser.push({ ...POL[1], rows: cs });
    box.replaceChildren();
    if (!ser.length) return;
    const W = box.clientWidth, H = J.H(box, 280), m = { t: 28, r: 18, b: 26, l: 40 };
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('class', 'ad-chart');
    const all = ser.flatMap((s) => s.rows);
    const t0 = d3.min(all, (r) => J.date(r.date)), t1 = d3.max(all, (r) => new Date(r.date + 'T00:00:00Z'));
    const vals = all.map((r) => r.v);
    const y = d3.scaleLinear([Math.min(0, d3.min(vals)), Math.max(0, d3.max(vals))], [H - m.b, m.t]).nice();
    const x = d3.scaleUtc([t0, t1], [m.l, W - m.r]);
    svg.append('g').selectAll('line').data(y.ticks(6)).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y).attr('y2', y)
      .attr('stroke', (v) => (v === 0 ? '#495057' : 'var(--ad-grid)'));
    const ya = svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickSize(0).tickPadding(8).tickFormat(d3.format('.0f')));
    ya.attr('font-size', null).attr('font-family', null); ya.select('.domain').attr('stroke', '#495057');
    svg.append('text').attr('x', 0).attr('y', m.t - 10).text('%');
    const y0 = t0.getUTCFullYear() + (t0.getUTCMonth() === 0 && t0.getUTCDate() === 1 ? 0 : 1), y1 = t1.getUTCFullYear();
    const pxYear = (W - m.l - m.r) / Math.max(1, (t1 - t0) / 3.156e10), step = [1, 2, 5, 10].find((k) => k * pxYear >= 40) || 10;
    const xa = svg.append('g').attr('transform', `translate(0,${H - m.b})`);
    xa.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('stroke', '#495057');
    d3.range(y0, y1 + 1).forEach((yr) => {
      const px = x(Date.UTC(yr, 0, 1)), major = (yr - y0) % step === 0;
      xa.append('line').attr('x1', px).attr('x2', px).attr('y2', major ? 5 : 2.5).attr('stroke', '#495057');
      if (major) xa.append('text').attr('x', px).attr('y', 17).attr('text-anchor', 'middle').text(yr);
    });
    const dt = (d) => new Date(d + 'T00:00:00Z');
    ser.slice().reverse().forEach((s) => {
      const isRate = s.key === 'rate';
      const line = d3.line().x((r) => x(isRate ? dt(r.date) : J.date(r.date))).y((r) => y(r.v)).curve(isRate ? d3.curveStepAfter : d3.curveLinear);
      // the policy rate breaks where the instrument changed (19 Aug 2016)
      const parts = isRate ? [s.rows.filter((r) => r.date <= '2016-08-18'), s.rows.filter((r) => r.date >= '2016-08-19')] : [s.rows];
      parts.filter((p) => p.length > 1).forEach((p) => svg.append('path').attr('d', line(p)).attr('fill', 'none').attr('stroke', s.color).attr('stroke-width', 2));
    });
    const card = document.getElementById('cpi-pol'), tip = J.tip(card);
    const rule = svg.append('line').attr('y1', m.t).attr('y2', H - m.b).attr('stroke', '#495057').attr('stroke-dasharray', '3 3').attr('display', 'none');
    const at = (s, t) => {
      if (s.key === 'rate') { const i = d3.bisector((r) => dt(r.date)).right(s.rows, t) - 1; return i >= 0 ? s.rows[i] : null; }
      const k = t.toISOString().slice(0, 7); return s.rows.find((r) => r.date.slice(0, 7) === k) || null;
    };
    svg.append('rect').attr('x', m.l).attr('width', W - m.l - m.r).attr('height', H).attr('fill', 'transparent')
      .on('mousemove', (ev) => {
        const [mx, my] = d3.pointer(ev), t = x.invert(mx);
        rule.attr('display', null).attr('x1', mx).attr('x2', mx);
        const hit = ser.map((s) => ({ s, r: at(s, t) })).filter((h) => h.r).sort((a, b) => Math.abs(y(a.r.v) - my) - Math.abs(y(b.r.v) - my))[0];
        if (!hit) { tip.style.display = 'none'; return; }
        const cr = card.getBoundingClientRect();
        J.showTip(card, tip, null, [[hit.s.color, hit.s.name, d3.format('.2f')(hit.r.v)]], ev.clientX - cr.left, ev.clientY - cr.top);
      })
      .on('mouseleave', () => { rule.attr('display', 'none'); tip.style.display = 'none'; });
  }

  // Monetary policy charts 11-13 (10 Dec 2026): real and nominal policy rate; BI rate, Fed rate and their differential;
  // rupiah reserve requirement. One function; each chart builds rows on one date grid ({date, <series key>: value}).
  // Asia Decoded house chart style. Series flagged brk break at cfg.brk (the 19 Aug 2016 switch of policy instrument;
  // August 2016 as a whole on the monthly chart, whose month-end is already the new rate).
  J.state.monOff = J.state.monOff || {};
  const dayLabel = (d) => `${+d.slice(8, 10)} ${MONTHS[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
  const iso = (t) => t.toISOString().slice(0, 10);
  function monChart(cfg) {
    const box = document.getElementById(cfg.id + '-chart');
    const ds = ready(box, cfg.sources); if (!ds) return;
    const rows = J.slice(cfg.build(...ds), cfg.id);
    const off = (J.state.monOff[cfg.id] = J.state.monOff[cfg.id] || {});
    const lg = document.getElementById(cfg.id + '-legend');
    if (lg) {
      lg.replaceChildren();
      cfg.series.forEach((s) => {
        const on = !off[s.key];
        const b = document.createElement('button'); b.type = 'button'; b.className = 'ad-chk'; b.setAttribute('aria-pressed', String(on));
        b.innerHTML = `<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><rect x="0.5" y="0.5" width="11" height="11" fill="none" stroke="#495057"/>${on ? '<path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="#495057" stroke-width="1.4"/>' : ''}</svg><span class="ad-dot" style="background:${s.color}"></span>`;
        b.append(document.createTextNode(s.name));
        b.addEventListener('click', () => { off[s.key] = on; dash.draw(cfg.id + '-chart'); });
        lg.appendChild(b);
      });
    }
    const ser = cfg.series.filter((s) => !off[s.key] && rows.some((r) => r[s.key] != null));
    box.replaceChildren();
    if (!ser.length || rows.length < 2) return;
    const W = box.clientWidth, H = J.H(box, 280), m = { t: 28, r: 18, b: 26, l: 40 };
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('class', 'ad-chart');
    const dt = (d) => new Date(d + 'T00:00:00Z');
    const t0 = dt(rows[0].date), t1 = dt(rows[rows.length - 1].date);
    const vals = ser.flatMap((s) => rows.map((r) => r[s.key]).filter((v) => v != null));
    const y = d3.scaleLinear([Math.min(0, d3.min(vals)), Math.max(0, d3.max(vals))], [H - m.b, m.t]).nice();
    const x = d3.scaleUtc([t0, t1], [m.l, W - m.r]);
    svg.append('g').selectAll('line').data(y.ticks(6)).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y).attr('y2', y)
      .attr('stroke', (v) => (v === 0 ? '#495057' : 'var(--ad-grid)'));
    const ya = svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickSize(0).tickPadding(8).tickFormat(d3.format('.0f')));
    ya.attr('font-size', null).attr('font-family', null); ya.select('.domain').attr('stroke', '#495057');
    svg.append('text').attr('x', 0).attr('y', m.t - 10).text(cfg.unit);
    const y0 = t0.getUTCFullYear() + (t0.getUTCMonth() === 0 && t0.getUTCDate() === 1 ? 0 : 1), y1 = t1.getUTCFullYear();
    const pxYear = (W - m.l - m.r) / Math.max(1, (t1 - t0) / 3.156e10), step = [1, 2, 5, 10].find((k) => k * pxYear >= 40) || 10;
    const xa = svg.append('g').attr('transform', `translate(0,${H - m.b})`);
    xa.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('stroke', '#495057');
    d3.range(y0, y1 + 1).forEach((yr) => {
      const px = x(Date.UTC(yr, 0, 1)), major = (yr - y0) % step === 0;
      xa.append('line').attr('x1', px).attr('x2', px).attr('y2', major ? 5 : 2.5).attr('stroke', '#495057');
      if (major) xa.append('text').attr('x', px).attr('y', 17).attr('text-anchor', 'middle').text(yr);
    });
    ser.slice().reverse().forEach((s) => {
      const line = d3.line().defined((r) => r[s.key] != null).x((r) => x(dt(r.date))).y((r) => y(r[s.key])).curve(s.step ? d3.curveStepAfter : d3.curveLinear);
      const parts = s.brk && cfg.brk ? [rows.filter((r) => r.date < cfg.brk), rows.filter((r) => r.date >= cfg.brk)] : [rows];
      parts.filter((p) => p.length > 1).forEach((p) => svg.append('path').attr('d', line(p)).attr('fill', 'none').attr('stroke', s.color).attr('stroke-width', 2));
    });
    const card = document.getElementById(cfg.id), tip = J.tip(card);
    const rule = svg.append('line').attr('y1', m.t).attr('y2', H - m.b).attr('stroke', '#495057').attr('stroke-dasharray', '3 3').attr('display', 'none');
    const bis = d3.bisector((r) => dt(r.date)).right;
    svg.append('rect').attr('x', m.l).attr('width', W - m.l - m.r).attr('height', H).attr('fill', 'transparent')
      .on('mousemove', (ev) => {
        const [mx, my] = d3.pointer(ev), r = rows[Math.max(0, bis(rows, x.invert(mx)) - 1)];
        rule.attr('display', null).attr('x1', mx).attr('x2', mx);
        const hit = ser.filter((s) => r[s.key] != null).sort((a, b) => Math.abs(y(r[a.key]) - my) - Math.abs(y(r[b.key]) - my))[0];
        if (!hit) { tip.style.display = 'none'; return; }
        const cr = card.getBoundingClientRect();
        J.showTip(card, tip, cfg.daily ? dayLabel(r.date) : mLabel(r.date), [[hit.color, `${hit.tip || hit.name}: `, d3.format(`.${cfg.dec}f`)(r[hit.key])]], ev.clientX - cr.left, ev.clientY - cr.top);
      })
      .on('mouseleave', () => { rule.attr('display', 'none'); tip.style.display = 'none'; });
  }
  // Chart 11 rows, monthly: nominal = the policy rate on the last day of the month (latest day for the month in progress);
  // real = nominal less CPI inflation (% y/y) of the same month (calculated).
  function realRows(R, C0) {
    const last = new Map();
    R.forEach((r) => { const v = Number(r.rate); if (isFinite(v)) last.set(r.date.slice(0, 7), v); });
    const cpi = new Map(C0.filter((r) => r.series === 'all' && r.yoy !== '' && r.yoy != null && isFinite(Number(r.yoy))).map((r) => [r.date.slice(0, 7), Number(r.yoy)]));
    return Array.from(last.keys()).sort().map((k) => ({ date: k + '-01', nom: last.get(k), real: cpi.has(k) ? last.get(k) - cpi.get(k) : null }));
  }
  // Chart 12 rows, daily from the first day of the Indonesian series: each rate as last published on or before the day;
  // differential = BI rate less Fed rate (calculated).
  function fedRows(R, F) {
    const bi = new Map(), fed = new Map();
    R.forEach((r) => { const v = Number(r.rate); if (isFinite(v)) bi.set(r.date, v); });
    F.forEach((r) => { const v = Number(r.rate); if (r.rate !== '' && r.rate != null && isFinite(v)) fed.set(r.date, v); });
    const start = Array.from(bi.keys()).sort()[0];
    if (!start) return [];
    let b = null, f = null;
    Array.from(fed.keys()).sort().forEach((d) => { if (d < start) f = fed.get(d); });
    return Array.from(new Set([...bi.keys(), ...fed.keys()])).filter((d) => d >= start).sort().map((d) => {
      if (bi.has(d)) b = bi.get(d);
      if (fed.has(d)) f = fed.get(d);
      return { date: d, bi: b, fed: f, diff: b != null && f != null ? b - f : null };
    });
  }
  // Chart 13 rows, daily from the first effective date to today: the requirement in force each day.
  function rrrRows(Q) {
    const today = iso(new Date());
    const st = Q.map((r) => ({ date: String(r.date).slice(0, 10), v: Number(r.rrr) })).filter((r) => isFinite(r.v) && r.date <= today).sort((a, b) => (a.date < b.date ? -1 : 1));
    if (!st.length) return [];
    const out = []; let i = 0;
    for (let t = new Date(st[0].date + 'T00:00:00Z'); iso(t) <= today; t = new Date(t.getTime() + 864e5)) {
      const d = iso(t);
      while (i + 1 < st.length && st[i + 1].date <= d) i += 1;
      out.push({ date: d, rrr: st[i].v });
    }
    return out;
  }

  const D = (name, fn) => J.drawing(name, () => { if (visible()) fn(); });
  D('ppi-cpi-chart', () => lineChart('ppi-cpi', ['cpi_series', 'ppi_series'], [{ key: 'wpi', name: 'WPI', color: C[0] }, { key: 'cpi', name: 'CPI', color: C[1] }],
      (cpi, ppi) => wide([['cpi', cpi, 'all', 'yoy'], ['wpi', ppi, 'wpi', 'yoy']], 'ppi-cpi')));
  D('cpi-measures-chart', () => lineChart('cpi-measures', ['bps_series'], [
      { key: 'all', name: 'CPI', color: C[1] }, { key: 'core', name: 'Core', color: C[4] },
      { key: 'administered', name: 'Administered prices', color: C[0] }, { key: 'volatile', name: 'Volatile food', color: C[5] },
    ], (b) => wide(['all', 'core', 'administered', 'volatile'].map((k) => [k, b.filter((r) => r.index != null), k, 'yoy']), 'cpi-measures')));
  D('cpi-long-chart', () => lineChart('cpi-long', ['cpi_series'], [{ key: 'cpi', name: 'CPI', color: C[1] }],
    (c) => wide([['cpi', c, 'all', 'yoy']], 'cpi-long')));
  D('cpi-pol-chart', polChart);
  D('cpi-real-chart', () => monChart({ id: 'cpi-real', sources: ['id_policy_rate', 'cpi_series'], build: realRows, unit: '%', dec: 2, brk: '2016-08-01',
    series: [{ key: 'nom', name: 'Nominal', tip: 'Nominal policy rate', color: '#1A2564', brk: true }, { key: 'real', name: 'Real', tip: 'Real policy rate', color: '#BD1B21', brk: true }] }));
  D('cpi-fed-chart', () => monChart({ id: 'cpi-fed', sources: ['id_policy_rate', 'id_fed_rate'], build: fedRows, unit: '%, differential in ppt', dec: 2, daily: true, brk: '2016-08-19',
    series: [{ key: 'bi', name: 'BI rate', color: '#1A2564', step: true, brk: true }, { key: 'fed', name: 'Fed rate', color: '#0C84FF', step: true },
      { key: 'diff', name: 'Differential', color: '#BD1B21', step: true, brk: true }] }));
  D('cpi-rrr-chart', () => monChart({ id: 'cpi-rrr', sources: ['id_rrr'], build: rrrRows, unit: '% of rupiah deposits', dec: 1, daily: true,
    series: [{ key: 'rrr', name: 'Reserve requirement', color: '#1A2564', step: true }] }));
  D('cpi-ym-chart', () => barLine('cpi-ym', ['cpi_series'], { key: 'yoy', name: 'CPI, y/y (left)', color: C[1] }, { key: 'mom', name: 'CPI, m/m (right)', color: C[0] },
      (c) => wide([['yoy', c, 'all', 'yoy'], ['mom', c, 'all', 'mom']], 'cpi-ym')));
  D('cpi-comp-chart', () => barLine('cpi-comp', ['bps_series'], { key: 'yoy', name: `${NAMES[S.comp]}, y/y (left)`, color: C[1] }, { key: 'mom', name: `${NAMES[S.comp]}, m/m (right)`, color: C[0] },
      (b) => wide([['yoy', b.filter((r) => r.index != null), S.comp, 'yoy'], ['mom', b, S.comp, 'mom']], 'cpi-comp')));
  D('cpi-contrib-chart', contribChart);
  D('cpi-fe-chart', () => lineChart('cpi-fe', ['bps_series'], [{ key: 'food', name: 'Food (bahan makanan)', color: C[5] }, { key: 'energy', name: 'Energy', color: C[0] }],
      (b) => wide([['food', b, 'food_component', 'yoy'], ['energy', b, 'energy', 'yoy']], 'cpi-fe')));
  D('cpi-grp-chart', () => barLine('cpi-grp', ['bps_series'], { key: 'yoy', name: `${GROUP_NAME[S.grp]}, y/y (left)`, color: C[1] }, { key: 'mom', name: 'm/m (right)', color: C[0] },
      (b) => wide([['yoy', b, S.grp, 'yoy'], ['mom', b, S.grp, 'mom']], 'cpi-grp', (r) => r.yoy != null)));
  D('ppi-sec-chart', () => lineChart('ppi-sec', ['ppi_series'], [
      { key: 'wpi', name: 'WPI', color: C[1] }, { key: 'agriculture', name: 'Agriculture, forestry, fishery', color: C[5] },
      { key: 'ores_utilities', name: 'Ores, minerals, utilities', color: C[3] }, { key: 'food_textiles', name: 'Food, textiles, leather', color: C[4] },
      { key: 'other_goods', name: 'Other transportable goods', color: C[0] }, { key: 'metal_machinery', name: 'Metals, machinery', color: C[6] },
    ], (p) => wide(['wpi', 'agriculture', 'ores_utilities', 'food_textiles', 'other_goods', 'metal_machinery'].map((k) => [k, p, k, 'yoy']), 'ppi-sec')));
  J.drawing('cpi-heat-table', () => heatTable('cpi-heat-table', 'cpi_heat', 'yoy', (v) => J.f1(v), 'heatScrolled'));
  J.drawing('cpi-ctab-table', () => heatTable('cpi-ctab-table', 'cpi_ctab', 'contrib', (v) => d3.format('.2f')(v), 'ctabScrolled'));
  J.redrawCpi = () => J.redrawPage('inflation');
})();
