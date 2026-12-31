// External tab.
//   e-val   goods exports (fob) and imports (cif), nominal and volume, % y/y (dataset id_trade_bps): BPS's monthly
//           US$ values (series exports_total, imports_total) and volumes in thousand tonnes (exports_total_vol,
//           imports_total_vol). Four lines picked with the legend's tick boxes; toggle 3mma / Annual (no monthly view).
//           y/y and its 3-month moving average calculated here. Annual view: nominal = the twelve monthly values
//           of each year summed; volume = BPS's annual tables (exports_vol_annual, imports_vol_annual); then y/y
//           (calculated); the current year is the year to date (labelled YTD).
//   e-tb    goods trade balance, US$ billion (calculated: BPS exports less imports), from 1993: monthly bars with a
//           3-month moving average line, or annual bars (toggle).
//   e-com   exports by commodity group: contributions to total export growth (stacked, pp) and total growth (line);
//           toggles Volume / Value and 3mma / Annual. Dataset id_export_commodity (SEKI V.13, V.14 and BPS totals).
//   e-imp   imports by use (consumption goods, intermediate goods, capital goods): contributions to total import growth
//           (stacked, pp) and total growth (line); views 3mma, Annual, Annual volume. BPS (dataset id_trade_bps).
//   e-dest  exports, imports or the trade balance by partner (toggle), each a 3-month moving average (calculated):
//           y/y lines for exports and imports; for the balance, stacked bars of each partner's balance in US$ billion
//           (RoW at the bottom) and the total as a line. Partners: US, China, ASEAN, EU, Japan, rest of Asia (BI's
//           "Asia and Middle East" less ASEAN, Japan and China) and RoW (the total less all of these). Dataset
//           id_trade_partner.
//   e-pie   partner shares of exports, imports or trade (exports plus imports; toggle), two rings: a base year inside,
//           the latest year to date outside.
//   e-bal   goods, services, goods-and-services and current account balances, % of GDP, quarterly (dataset
//           id_ext_bop: balance of payments, SEKI V.1; the current account ratio is BI's, the others calculated in
//           the pipeline on GDP in US$).
//   e-res   quarterly, from the balance of payments table (SEKI V.1), as published: reserve assets position, US$
//           billion (left axis) and Bank Indonesia's import cover, months of imports and government external debt
//           payments (right axis).
//   e-fdi   foreign direct investment, US$ billion, quarterly: direct investment in Indonesia (balance of payments,
//           SEKI V.6) and BKPM's realised foreign investment. Both as published (US$ million / 1,000).
//   e-bop   balance of payments table in US$ billion: drawn by momentum.js (J.sparkTable), rows in the HTML.
// House style (asia-decoded-chart-style): tick-box legend that hides a series and rescales the axis; units above
// the y-axis; margins 28/18/26/40; horizontal year labels with major and minor ticks; dashed crosshair; tooltip
// "Name: value" for the series nearest the pointer.
(() => {
  const J = window.JG;
  const bad = (D) => D.status === 'error' || D.status === 'connect' || D.status === 'declined';
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const INK = '#495057', NAVY = '#1A2564', BLUE = '#0C84FF', RED = '#BD1B21';
  const dt = (d) => new Date(d + 'T00:00:00Z');
  const mi = (d) => +d.slice(0, 4) * 12 + (+d.slice(5, 7) - 1);
  const num = (x) => (x !== '' && x != null && isFinite(+x) ? +x : null);
  const ink = (svg) => svg.selectAll('text').style('fill', INK).style('font-size', 'var(--cds-font-size-caption)').style('font-family', 'Arial, var(--font-anthropic-sans), sans-serif');

  // each dataset is rebuilt into series once, and again only when its data changes
  const cache = {};
  function memo(name, build) {
    const D = dash.data(name);
    if (bad(D)) return 'bad';
    if (D.status !== 'ok' || !D.data.length) return null;
    const c = cache[name];
    if (c && c.data === D.data) return c.v;
    const v = build(D.data);
    cache[name] = { data: D.data, v };
    return v;
  }
  const byDate = (a, b) => (a.date < b.date ? -1 : 1);
  // {flow: {partner: [{date, v, yoy}]}}
  const partners = () => memo('id_trade_partner', (rows) => {
    const M = {};
    rows.forEach((r) => {
      const v = num(r.value);
      if (v == null) return;
      ((M[r.flow] = M[r.flow] || {})[r.partner] = M[r.flow][r.partner] || []).push({ date: String(r.date).slice(0, 10), v, yoy: num(r.yoy) });
    });
    Object.values(M).forEach((f) => Object.values(f).forEach((s) => s.sort(byDate)));
    return M;
  });
  // {series: [{date, v, yoy}]}; y/y calculated: the month against the same month a year earlier
  const bps = () => memo('id_trade_bps', (rows) => {
    const M = {};
    rows.forEach((r) => { const v = num(r.value); if (v != null) (M[r.series] = M[r.series] || []).push({ date: String(r.date).slice(0, 10), v }); });
    Object.values(M).forEach((s) => {
      s.sort(byDate);
      const at = new Map(s.map((p) => [mi(p.date), p.v]));
      s.forEach((p) => { const a = at.get(mi(p.date) - 12); p.yoy = a > 0 ? (p.v / a - 1) * 100 : null; });
    });
    return M;
  });
  // {indicator: [{date, v}]}
  const bop = () => memo('id_ext_bop', (rows) => {
    const M = {};
    rows.forEach((r) => { const v = num(r.value); if (v != null) (M[r.indicator] = M[r.indicator] || []).push({ date: String(r.date).slice(0, 10), v }); });
    Object.values(M).forEach((s) => s.sort(byDate));
    return M;
  });
  const reserves = () => memo('id_reserves', (rows) => rows.map((r) => ({ date: String(r.date).slice(0, 10), res: num(r.reserves_bn), cover: num(r.cover_months) })).sort(byDate));
  const pick = (rows, f) => rows.filter((r) => r[f] != null).map((r) => ({ date: r.date, v: r[f] }));
  // simple 3-month moving average (calculated): the mean of a month and the two before it, where all three exist
  const ma3 = (rows) => rows.map((r, i) => (i >= 2 && mi(r.date) - mi(rows[i - 2].date) === 2 ? { date: r.date, v: (r.v + rows[i - 1].v + rows[i - 2].v) / 3 } : null)).filter(Boolean);
  J.state.eMa = J.state.eMa || {};      // view of the trade growth chart: m (monthly), 3 (3-month average), A (annual)

  J.state.extOff = J.state.extOff || {};
  // tick-box legend; groups ([[label, [keys]]]) puts the items in labelled rows; plain: a colour key with no tick boxes
  function legend(id, series, off, draw, groups, plain) {
    const lg = document.getElementById(`${id}-legend`);
    if (!lg) return;
    lg.replaceChildren();
    const rowOf = {};
    (groups || []).forEach(([label, keys]) => {
      const row = document.createElement('div'); row.className = 'ad-lgrow';
      const l = document.createElement('span'); l.className = 'ad-lglab'; l.textContent = `${label}:`; row.appendChild(l);
      lg.appendChild(row);
      keys.forEach((k) => { rowOf[k] = row; });
    });
    series.forEach((s) => {
      if (plain) {      // a colour key only (the series are chosen elsewhere, in a dropdown): dot and name, no tick box
        const k = document.createElement('span'); k.className = 'ad-lgi';
        const d = document.createElement('span'); d.className = 'dot'; d.style.background = s.color; d.style.width = '10px'; d.style.height = '10px';
        k.append(d, document.createTextNode(s.name));
        (rowOf[s.key] || lg).appendChild(k);
        return;
      }
      const on = !off[s.key];
      const b = document.createElement('button'); b.type = 'button'; b.className = 'ad-chk'; b.setAttribute('aria-pressed', String(on));
      b.innerHTML = `<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><rect x="0.5" y="0.5" width="11" height="11" fill="none" stroke="#495057"/>${on ? '<path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="#495057" stroke-width="1.4"/>' : ''}</svg><span class="ad-dot" style="background:${s.color}"></span>`;
      b.append(document.createTextNode(s.name));
      b.addEventListener('click', () => { off[s.key] = on; dash.draw(draw); });
      (rowOf[s.key] || lg).appendChild(b);
    });
  }

  // One chart. o.series: [{key, name, color, rows: [{date, v}], bar, z, right, dec, suf}] (bar: a part of the stacked
  // bars, stacked in order of z; right: on the right axis; w, op: line width and opacity; nolegend with ok: a second line
  // of the series whose key is ok, shown and hidden with it; a row with h is a part-year point (labelled YTD on annual axes) and t is its hover
  // title). o: {unit, unitR, q (quarterly), a (annual), zero (axis includes zero), cap (top of the axis, for shares), aria}.
  function chart(id, o) {
    const box = document.getElementById(`${id}-chart`);
    if (!box) return;
    const off = J.state.extOff[o.off || id] || (J.state.extOff[o.off || id] = {});
    legend(id, o.series.filter((s) => !s.nolegend), off, `${id}-chart`, o.groups, o.plain);
    const periods = Array.from(new Set(o.series.flatMap((s) => s.rows.map((r) => r.date)))).sort().map((date) => ({ date }));
    const win = J.slice(periods, id);
    box.replaceChildren();
    if (!win.length) return;
    const d0 = win[0].date, d1 = win[win.length - 1].date;
    const ser = o.series.filter((s) => !off[s.ok || s.key]).map((s) => ({ ...s, rows: s.rows.filter((r) => r.date >= d0 && r.date <= d1) })).filter((s) => s.rows.length);
    if (!ser.length) return;
    const bars = ser.filter((s) => s.bar), left = ser.filter((s) => !s.right), right = ser.filter((s) => s.right);
    const barR = bars.length > 0 && bars.every((s) => s.right);      // bars measured on the right axis
    const W = box.clientWidth, H = J.H(box, 340);
    if (W < 120) return;      // not laid out yet (its tab is hidden): drawn when the tab opens
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('class', 'ad-chart').attr('role', 'img').attr('aria-label', o.aria);

    // stacked bars: positive parts above zero, negative parts below, in the order given (the first sits on zero)
    const stack = new Map();
    bars.slice().sort((p, q) => (p.z || 0) - (q.z || 0)).forEach((s) => s.rows.forEach((r) => {
      const t = stack.get(r.date) || { up: 0, dn: 0, parts: [] };
      const a = r.v >= 0 ? t.up : t.dn, b = a + r.v;
      if (r.v >= 0) t.up = b; else t.dn = b;
      t.parts.push({ s, v: r.v, a, b, h: r.h, t: r.t, n: r.n });
      stack.set(r.date, t);
    }));
    const sv = Array.from(stack.values()).flatMap((t) => [t.up, t.dn]);
    const lv = left.filter((s) => !s.bar).flatMap((s) => s.rows.map((r) => r.v)).concat(barR ? [] : sv).concat((o.refs || []).map((r) => r.v));
    const rv = right.filter((s) => !s.bar).flatMap((s) => s.rows.map((r) => r.v)).concat(barR ? sv : []);
    let yl, yr, tl, tr;
    if (right.length) {
      // two axes sharing gridlines and the zero line: the same number of steps on each, above zero and below it
      const ext = (v) => { const lo = Math.min(0, d3.min(v) || 0), hi = Math.max(0, d3.max(v) || 0); return lo === hi ? [0, 1] : [lo, hi]; };
      const [loL, hiL] = ext(lv), [loR, hiR] = ext(rv);
      let sL, sR, up, dn;
      for (let c = 6; c >= 3; c -= 1) {      // with values below zero, coarser steps until there are at most eight
        sL = d3.tickStep(loL, hiL, c); sR = d3.tickStep(loR, hiR, c);
        up = Math.max(left.length ? Math.ceil(hiL / sL) : 0, Math.ceil(hiR / sR));
        dn = Math.max(left.length ? Math.ceil(-loL / sL) : 0, Math.ceil(-loR / sR));
        if (!dn || up + dn <= 8) break;
      }
      if (!up && !dn) up = 1;
      tl = d3.range(-dn, up + 1).map((i) => i * sL); tr = d3.range(-dn, up + 1).map((i) => i * sR);
      yl = d3.scaleLinear([-dn * sL, up * sL], [0, 1]); yr = d3.scaleLinear([-dn * sR, up * sR], [0, 1]);
    } else {
      const lo = d3.min(lv), hi = d3.max(lv);
      if (o.cap != null) {      // shares: the axis stops at the cap (100)
        yl = d3.scaleLinear([0, o.cap], [0, 1]);
        tl = d3.range(0, o.cap + 1, 20);
      } else {
        yl = d3.scaleLinear([o.zero ? Math.min(0, lo) : lo, o.zero ? Math.max(0, hi) : hi], [0, 1]).nice(6);
        tl = yl.ticks(6);
      }
    }
    const fmtT = (t) => d3.format((t[1] - t[0]) < 0.095 ? '.2f' : (t[1] - t[0]) < 1 ? '.1f' : ',.0f');
    const fl = fmtT(tl), fr = tr ? fmtT(tr) : null;
    const m = { t: 28, r: right.length ? Math.max(18, J.textWidth(svg, tr.map(fr)) + 12) : 18, b: 26, l: 40 };
    yl.range([H - m.b, m.t]); if (yr) yr.range([H - m.b, m.t]);
    const yOf = (s) => (s.right ? yr : yl);
    const grid = left.length ? tl.map(yl) : tr.map(yr);
    svg.append('g').selectAll('line').data(grid).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', (v) => v).attr('y2', (v) => v).attr('stroke', 'var(--ad-grid)');
    if (left.length) {
      const ya = svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(yl).tickValues(tl).tickSize(0).tickPadding(8).tickFormat(fl));
      ya.attr('font-size', null).attr('font-family', null); ya.select('.domain').attr('stroke', INK);
      svg.append('text').attr('x', 0).attr('y', m.t - 14).text(o.unit);
    }
    if (right.length) {
      const yb = svg.append('g').attr('transform', `translate(${W - m.r},0)`).call(d3.axisRight(yr).tickValues(tr).tickSize(0).tickPadding(8).tickFormat(fr));
      yb.attr('font-size', null).attr('font-family', null); yb.select('.domain').attr('stroke', INK);
      svg.append('text').attr('x', W).attr('y', m.t - 14).attr('text-anchor', 'end').text(o.unitR);
    }

    // x: lines run from the y-axis to the right edge; bars fill the width with no gap before the first
    const step = o.a ? 12 : o.q ? 3 : 1, i0 = mi(d0), n = (mi(d1) - i0) / step;
    const bw = (W - m.l - m.r) / (bars.length ? n + 1 : Math.max(1, n));
    const px = (d) => m.l + ((mi(d) - i0) / step) * bw + (bars.length ? bw / 2 : 0);
    const yearPx = (yy) => m.l + ((yy * 12 - i0) / step) * bw;
    const y0 = +d0.slice(0, 4) + (d0.slice(5, 7) === '01' ? 0 : 1), y1 = +d1.slice(0, 4);
    const pxYear = (12 / step) * bw;
    let every = [1, 2, 5, 10].find((k) => k * pxYear >= 40) || 10;
    const xa = svg.append('g').attr('transform', `translate(0,${H - m.b})`);
    xa.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('stroke', INK);
    // annual views: a year shown as the year to date (rows with h) is labelled "YTD", always. The label step is then
    // the smallest one, of at least the usual gap, that lands on both the first year and YTD, so the labels are evenly
    // spaced; where no step does (the span is a prime number of years), a regular label that would collide with YTD
    // is dropped (never the first label)
    const part = new Set(o.a ? ser.flatMap((s) => s.rows.filter((r) => r.h).map((r) => +r.date.slice(0, 4))) : []);
    // forecast years (rows with f) are labelled "2027F" where the chart asks for it (o.fmark)
    const fy = new Set(o.a && o.fmark ? ser.flatMap((s) => s.rows.filter((r) => r.f).map((r) => +r.date.slice(0, 4))) : []);
    if (part.has(y1) && (y1 - y0) % every !== 0) {
      const even = d3.range(Math.max(1, Math.ceil(40 / pxYear)), 13).find((k) => (y1 - y0) % k === 0 && k < y1 - y0);
      if (even) every = even;
    }
    const ticks = d3.range(y0, y1 + 1).map((yy) => ({ yy, ytd: part.has(yy),
      // annual bars: the tick and label sit under the middle of the year's bar
      p: yearPx(yy) + (o.a && bars.length ? bw / 2 : 0), major: part.has(yy) || (yy - y0) % every === 0 })).filter((k) => k.p <= W - m.r + 0.5);
    ticks.filter((k) => k.ytd).forEach((k) => ticks.forEach((q) => { if (!q.ytd && q.major && q.yy !== y0 && Math.abs(q.p - k.p) < 40) q.major = false; }));
    // a window that does not start in January: the first position carries its own date ("Oct 22", "Q4 22"), and a year
    // label that would collide with it is dropped
    if (!o.a && d0.slice(5, 7) !== '01') {
      ticks.forEach((k) => { if (k.p - m.l < 40) k.major = false; });
      xa.append('line').attr('x1', m.l).attr('x2', m.l).attr('y2', 5).attr('stroke', INK);
      xa.append('text').attr('x', m.l).attr('y', 17).attr('text-anchor', 'middle').text(`${o.q ? `Q${Math.floor((+d0.slice(5, 7) - 1) / 3) + 1}` : MON[+d0.slice(5, 7) - 1]} ${d0.slice(2, 4)}`);
    }
    ticks.forEach((k) => {
      xa.append('line').attr('x1', k.p).attr('x2', k.p).attr('y2', k.major ? 5 : 2.5).attr('stroke', INK);
      if (k.major) xa.append('text').attr('x', k.p).attr('y', 17).attr('text-anchor', 'middle').text(k.ytd ? 'YTD' : fy.has(k.yy) ? `${k.yy}F` : k.yy);
    });

    const gap = bw >= 4 ? 1 : 0, yb = barR ? yr : yl;
    // shaded periods (o.bands: from and to dates, label) behind the series; a labelled dashed line at a value (o.refs)
    (o.bands || []).filter((b) => b.to >= d0 && b.from <= d1).forEach((b) => {
      const x0 = Math.max(m.l, px(b.from < d0 ? d0 : b.from) - bw / 2), x1 = Math.min(W - m.r, px(b.to > d1 ? d1 : b.to) + bw / 2);
      svg.append('rect').attr('x', x0).attr('width', Math.max(0, x1 - x0)).attr('y', m.t).attr('height', H - m.b - m.t).attr('fill', '#FFC000').attr('opacity', 0.18);
      svg.append('text').attr('x', (x0 + x1) / 2).attr('y', m.t + 12).attr('text-anchor', 'middle').text(b.label);
    });
    stack.forEach((t, date) => t.parts.forEach((p) => {
      svg.append('rect').attr('x', px(date) - bw / 2).attr('width', Math.max(0.5, bw - gap)).attr('y', yb(Math.max(p.a, p.b))).attr('height', Math.abs(yb(p.a) - yb(p.b))).attr('fill', p.s.color);
    }));
    (o.refs || []).forEach((r) => {
      svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', yl(r.v)).attr('y2', yl(r.v)).attr('stroke', INK).attr('stroke-dasharray', '5 4');
      // a label with a line break (\n) is set on two or more lines below the dashed line
      const t = svg.append('text').attr('x', m.l + 6).attr('y', yl(r.v) + 13);
      String(r.label).split('\n').forEach((part, i) => t.append('tspan').attr('x', m.l + 6).attr('dy', i ? '1.15em' : 0).text(part));
    });
    if (yl.domain()[0] < 0 && yl.domain()[1] > 0) svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', yl(0)).attr('y2', yl(0)).attr('stroke', INK);
    // the first series in the legend is drawn last (on top); a total goes above them all
    ser.filter((s) => !s.bar).slice().reverse().sort((p, q) => (p.top ? 1 : 0) - (q.top ? 1 : 0)).forEach((s) => {
      const y = yOf(s), runs = [[]];
      // a year-to-date point of a series marked apart is not joined to the line
      s.rows.forEach((r, i) => { if (i && (mi(r.date) - mi(s.rows[i - 1].date) > (s.gap || step) || (s.apart && (r.h || s.rows[i - 1].h)))) runs.push([]); runs[runs.length - 1].push(r); });
      const line = d3.line().x((r) => px(r.date)).y((r) => y(r.v));
      const path = (p, dash) => svg.append('path').attr('d', line(p)).attr('fill', 'none').attr('stroke', s.color).attr('stroke-width', s.w || 2).attr('stroke-opacity', s.op || null).attr('stroke-linejoin', 'round').attr('stroke-dasharray', dash || null);
      runs.forEach((p) => {
        // forecast or budget points (rows with f): the line runs on to them dashed, and they get hollow markers
        const nf = p.filter((r) => !r.f), ff = p.filter((r) => r.f);
        if (nf.length > 1) path(nf, s.dash);
        else if (nf.length === 1 && !nf[0].h) svg.append('circle').attr('cx', px(nf[0].date)).attr('cy', y(nf[0].v)).attr('r', 2.5).attr('fill', s.color);
        if (ff.length && nf.length + ff.length > 1) path(nf.slice(-1).concat(ff), '5 4');
      });
      svg.append('g').selectAll('circle').data(s.rows.filter((r) => r.f)).join('circle').attr('cx', (r) => px(r.date)).attr('cy', (r) => y(r.v)).attr('r', 3)
        .attr('fill', 'var(--color-panel, #fff)').attr('stroke', s.color).attr('stroke-width', 1.5);
      if ((o.q || o.a) && bw >= 14 && !s.nodots) svg.append('g').selectAll('circle').data(s.rows.filter((r) => !r.h && !r.f)).join('circle').attr('cx', (r) => px(r.date)).attr('cy', (r) => y(r.v)).attr('r', 2.5).attr('fill', s.color);
      // a part-year point (year to date): a solid marker like the other years (hollow markers are for forecasts only)
      svg.append('g').selectAll('circle').data(s.rows.filter((r) => r.h)).join('circle').attr('cx', (r) => px(r.date)).attr('cy', (r) => y(r.v)).attr('r', 2.5).attr('fill', s.color);
    });
    ink(svg);

    const card = document.getElementById(id), tip = J.tip(card);
    const rule = svg.append('line').attr('y1', m.t).attr('y2', H - m.b).attr('stroke', INK).attr('stroke-dasharray', '3 3').attr('display', 'none');
    const dates = win.map((w) => w.date);
    svg.append('rect').attr('x', m.l).attr('width', W - m.l - m.r).attr('height', H).attr('fill', 'transparent')
      .on('mousemove', (ev) => {
        const [mx, my] = d3.pointer(ev);
        const k = dates.reduce((a, b) => (Math.abs(px(b) - mx) < Math.abs(px(a) - mx) ? b : a));
        // the bar part under the pointer, else the line nearest to it
        const t = stack.get(k), part = t && t.parts.find((p) => my >= yb(Math.max(p.a, p.b)) && my <= yb(Math.min(p.a, p.b)));
        let hit = part ? { s: part.s, v: part.v, t: part.t, n: part.n } : null;
        if (!hit) {
          hit = ser.filter((s) => !s.bar).map((s) => ({ s, r: s.rows.find((r) => r.date === k) })).filter((h) => h.r)
            .map((h) => ({ s: h.s, v: h.r.v, t: h.r.t, n: h.r.n, d: Math.abs(yOf(h.s)(h.r.v) - my) })).sort((a, b) => a.d - b.d)[0];
        }
        if (!hit) { tip.style.display = 'none'; rule.attr('display', 'none'); return; }
        rule.attr('display', null).attr('x1', px(k)).attr('x2', px(k));
        const cr = card.getBoundingClientRect();
        const ttl = hit.t || (o.a ? k.slice(0, 4) : o.q ? `Q${Math.floor((+k.slice(5, 7) - 1) / 3) + 1} ${k.slice(0, 4)}` : `${MON[+k.slice(5, 7) - 1]} ${k.slice(0, 4)}`);
        J.showTip(card, tip, ttl, [[hit.s.color, `${hit.n || hit.s.tip || hit.s.name.replace(' (RHS)', '')}: `, d3.format(`,.${hit.s.dec == null ? 1 : hit.s.dec}f`)(hit.v) + (hit.s.suf || '')]], ev.clientX - cr.left, ev.clientY - cr.top);
      })
      .on('mouseleave', () => { rule.attr('display', 'none'); tip.style.display = 'none'; });
  }

  J.chart = chart;      // the house chart frame, used by the other tabs' scripts too (this file is loaded first)

  // a chart's data: 'bad' fails the chart, null (still loading) leaves it empty
  const ready = (id, ...ms) => {
    const box = document.getElementById(`${id}-chart`);
    if (!box) return false;
    if (ms.includes('bad')) { J.fail(box); return false; }
    if (ms.some((x) => !x)) { box.replaceChildren(); return false; }
    return true;
  };

  J.state.annual = J.state.annual || {};      // cards showing an annual view: their slider label names years
  // full calendar years of a monthly series, summed (calculated): [{date: 'YYYY-01-01', v}]
  const years = (ms) => { const by = new Map(); ms.forEach((r) => { const y = r.date.slice(0, 4), a = by.get(y) || { n: 0, v: 0 }; a.n += 1; a.v += r.v; by.set(y, a); }); return Array.from(by).filter(([, a]) => a.n === 12).map(([y, a]) => ({ date: `${y}-01-01`, v: a.v })); };
  // y/y of annual levels ann ([{date, v}]); a year not yet in them is the year to date from the monthly series ms
  // against the same months a year earlier (a row with h, labelled YTD, with its period as hover title, t)
  function annualRows(ann, ms) {
    const at = new Map(ann.map((r) => [+r.date.slice(0, 4), r.v]));
    const rows = ann.filter((r) => at.get(+r.date.slice(0, 4) - 1) > 0).map((r) => ({ date: r.date, v: (r.v / at.get(+r.date.slice(0, 4) - 1) - 1) * 100 }));
    if (ms.length && rows.length) {
      const last = ms[ms.length - 1].date, Y = +last.slice(0, 4), M = +last.slice(5, 7);
      const sum = (y) => { const v = ms.filter((r) => +r.date.slice(0, 4) === y && +r.date.slice(5, 7) <= M); return v.length === M ? d3.sum(v, (r) => r.v) : null; };
      const a = sum(Y), b = sum(Y - 1);
      if (!at.has(Y) && a != null && b > 0) rows.push({ date: `${Y}-01-01`, v: (a / b - 1) * 100, h: true, t: `Jan–${MON[M - 1]} ${Y}` });
    }
    return rows;
  }
  // Exports and imports, nominal (US$ value) and volume (tonnes), % y/y: four lines chosen with the legend's tick
  // boxes (the two volume lines start unticked), in a monthly, 3-month-average or annual view. Colours: exports
  // nominal red and volume yellow; imports nominal blue and volume green; all solid.
  const TRADE = [
    { key: 'xn', name: 'Exports nominal', tip: 'Exports, nominal', color: RED, mon: 'exports_total' },
    { key: 'xv', name: 'Exports volume', tip: 'Exports, volume', color: '#FFC000', mon: 'exports_total_vol', ann: 'exports_vol_annual' },
    { key: 'mn', name: 'Imports nominal', tip: 'Imports, nominal', color: BLUE, mon: 'imports_total' },
    { key: 'mv', name: 'Imports volume', tip: 'Imports, volume', color: '#92D050', mon: 'imports_total_vol', ann: 'imports_vol_annual' },
  ];
  // views of the trade growth chart: the 3-month moving average of the monthly y/y (default) or annual growth
  J.state.eTrade = J.state.eTrade || { A: false };
  function tradeChart() {
    const B = bps();
    if (!ready('e-val', B)) return;
    if (!J.state.extOff['e-val']) J.state.extOff['e-val'] = { xv: true, mv: true };
    const A = !!J.state.eTrade.A;
    J.state.annual['e-val'] = A;
    let ytd = '';
    const series = TRADE.map((s) => {
      const ms = B[s.mon] || [];
      // annual: BPS's annual volume tables, or the twelve monthly values of each year summed (nominal)
      const rows = A ? annualRows(s.ann ? B[s.ann] || [] : years(ms), ms) : ma3(pick(ms, 'yoy')), open = rows.find((r) => r.h);
      if (open) ytd = open.t;
      return { ...s, suf: '%', rows };
    });
    const unit = A ? '% y/y' : '% y/y, 3mma';
    // the series are chosen in the "Series" dropdown (any combination); the legend is a colour key of the chosen ones
    const off = J.state.extOff['e-val'];
    document.querySelectorAll('#e-val-dd input[data-k]').forEach((x) => { x.checked = !off[x.dataset.k]; });
    chart('e-val', { unit, zero: true, a: A, plain: true, aria: 'Goods exports and imports, nominal and volume, year-on-year growth', series: series.filter((s) => !off[s.key]) });
  }
  { const dd = document.getElementById('e-val-dd');
    if (dd) {
      dd.addEventListener('change', (e) => {
        const x = e.target.closest('input[data-k]'); if (!x) return;
        const off = J.state.extOff['e-val'] || (J.state.extOff['e-val'] = { xv: true, mv: true });
        off[x.dataset.k] = !x.checked;
        dash.draw('e-val-chart');
      });
      // a click outside the dropdown closes it
      document.addEventListener('click', (e) => { if (dd.hasAttribute('open') && !dd.contains(e.target)) dd.removeAttribute('open'); });
    } }

  // Goods trade balance, US$ bn (calculated: BPS monthly exports fob less imports cif, US$ million / 1,000), from 1993.
  // Monthly view: bars for each month and a line for the 3-month moving average. Annual view: the twelve months of
  // each year summed; the current year is the year to date (labelled YTD).
  function tbChart() {
    const B = bps();
    if (!ready('e-tb', B)) return;
    const im = new Map((B.imports_total || []).map((r) => [r.date, r.v]));
    const bal = (B.exports_total || []).filter((r) => im.has(r.date)).map((r) => ({ date: r.date, v: (r.v - im.get(r.date)) / 1000 }));
    const view = J.state.eMa['e-tb'] || 'm';
    J.state.annual['e-tb'] = view === 'A';
    if (view === 'A') {
      const rows = years(bal);
      let ytd = '';
      if (bal.length) {
        const last = bal[bal.length - 1].date, Y = last.slice(0, 4), M = +last.slice(5, 7);
        if (!rows.some((r) => r.date.slice(0, 4) === Y)) { ytd = `Jan–${MON[M - 1]} ${Y}`; rows.push({ date: `${Y}-01-01`, v: d3.sum(bal.filter((r) => r.date.slice(0, 4) === Y), (r) => r.v), h: true, t: ytd }); }
      }
      chart('e-tb', { off: 'e-tb-a', unit: 'US$ bn', zero: true, a: true, aria: 'Goods trade balance, annual', series: [
        { key: 'a', name: 'Annual', color: BLUE, bar: true, dec: 1, rows }] });
      return;
    }
    chart('e-tb', { off: 'e-tb-m', unit: 'US$ bn', zero: true, aria: 'Goods trade balance, monthly and 3-month moving average', series: [
      { key: 'm', name: 'Monthly', color: BLUE, bar: true, dec: 2, rows: bal },
      { key: '3', name: '3mma', tip: '3-month average', color: NAVY, top: true, dec: 2, rows: ma3(bal) }] });
  }

  // Exports by commodity, three views chosen in a dropdown, none mixing sources:
  //   Growth BPS: BPS's own series (total, oil and gas, non-oil and gas), % y/y.
  //   Growth BI: Bank Indonesia's commodity groups (coal, palm oil, other manufactures, others), % y/y.
  //   Share: Bank Indonesia's commodity tables, each group as % of its non-oil-and-gas total (annual).
  //   Share BPS: BPS's oil and gas and non-oil and gas exports as % of its total (annual).
  //   Contribution: Bank Indonesia's tables, each group's contribution to the growth of its non-oil-and-gas total
  //   (percentage points; calculated: the change in the group over the year / the total a year earlier), stacked,
  //   with the total's growth as a line.
  // Volume (thousand tonnes) or value (US$) by toggle; 3-month moving average of the monthly rates, or annual
  // (calendar-year sums; the current year to date against the same months a year earlier, labelled YTD).
  const commodity = () => memo('id_export_commodity', (rows) => {
    const M = { value: {}, volume: {} };
    rows.forEach((r) => { const v = num(r.value); if (v != null && M[r.measure]) (M[r.measure][r.group] = M[r.measure][r.group] || new Map()).set(String(r.date).slice(0, 7), v); });
    return M;
  });
  // show a pill group's state: the button with data-f = pressed is pressed; the one with data-f = disabled cannot be used
  const syncSeg = (id, pressed, disabled) => {
    const el = document.getElementById(id); if (!el) return;
    el.querySelectorAll('button').forEach((x) => {
      x.setAttribute('aria-pressed', String(x.dataset.f === pressed));
      if (x.dataset.f === disabled) x.setAttribute('disabled', ''); else x.removeAttribute('disabled');
    });
  };
  // share and contribution views of the exports chart: Bank Indonesia's figures only (non-oil and gas)
  const SHARE = [
    { key: 'coal', name: 'Coal', color: '#ADB5BD', from: 'bi_coal' },
    { key: 'palm', name: 'Palm oil', color: '#92D050', from: 'bi_palm' },
    { key: 'manuf_other', name: 'Other mfg', tip: 'Other manufactures', color: '#FFC000', from: 'bi_manuf_other' },
    { key: 'other', name: 'Others', color: BLUE },      // the total less the three above
  ];
  // growth view of the exports chart: BPS series
  const GROW = [
    { key: 'total', name: 'Total', color: NAVY, top: true, mon: 'exports_total' },
    { key: 'oil_gas', name: 'Oil & gas', color: RED, mon: 'exports_oilgas' },
    { key: 'nonoil', name: 'Non-oil & gas', color: BLUE, mon: 'exports_nonoilgas' },
  ];
  J.state.eCom = J.state.eCom || { measure: 'volume', A: false };
  function comChart() {
    const C = commodity(), B = bps();
    if (!ready('e-com', C, B)) return;
    const S = J.state.eCom, G = C[S.measure] || {};
    // g growth (BPS), gb growth of each commodity group (Bank Indonesia), sb shares of oil and gas and non-oil and gas
    // (BPS, annual only), s shares (Bank Indonesia, annual only), c contributions (Bank Indonesia)
    const view = S.view || 'g', shares = view === 's' || view === 'sb';
    const A = shares || S.A;
    J.state.annual['e-com'] = A;
    syncSeg('e-com-fseg', A ? 'A' : '3', shares ? '3' : null);
    // the source line of the view shown (each view's line is written in the page; the others are hidden)
    document.querySelectorAll('#e-com .ad-foot [data-v]').forEach((x) => { if (x.dataset.v === view) x.removeAttribute('hidden'); else x.setAttribute('hidden', ''); });
    if (view === 'g') {
      // growth: BPS's own series only (total, oil and gas, non-oil and gas), to the latest BPS month, calculated as in
      // the first chart: 3-month moving average of the monthly y/y, or the twelve months of each year summed
      const sfx = S.measure === 'volume' ? '_vol' : '', w = S.measure === 'volume' ? 'volume' : 'value';
      let open = '';
      const series = GROW.map((s) => {
        const ms = B[`${s.mon}${sfx}`] || [], rows = A ? annualRows(years(ms), ms) : ma3(pick(ms, 'yoy')), h = rows.find((r) => r.h);
        if (h) open = h.t;
        return { ...s, suf: '%', rows };
      });
      // non-oil and gas less coal: BPS's non-oil and gas less Bank Indonesia's coal (with lignite), since BPS has no
      // monthly coal series here; months where both exist, so it ends with Bank Indonesia's table, a month before BPS
      const coal = G.bi_coal || new Map();
      const xc = (B[`exports_nonoilgas${sfx}`] || []).filter((r) => coal.has(r.date.slice(0, 7))).map((r) => ({ date: r.date, v: r.v - coal.get(r.date.slice(0, 7)) }));
      if (xc.length) {
        const at = new Map(xc.map((r) => [mi(r.date), r.v]));
        const yoy = xc.filter((r) => at.get(mi(r.date) - 12) > 0).map((r) => ({ date: r.date, v: (r.v / at.get(mi(r.date) - 12) - 1) * 100 }));
        series.push({ key: 'xcoal', name: 'Non-oil & gas ex-coal', color: '#FFC000', suf: '%', rows: A ? annualRows(years(xc), xc) : ma3(yoy) });
      }
      chart('e-com', { off: 'e-com-g', unit: A ? '% y/y' : '% y/y, 3mma', zero: true, a: A,
        aria: `Growth of export ${w}: total, oil and gas, non-oil and gas`, series });
      return;
    }
    if (view === 'sb') {
      // shares, BPS only: oil and gas and non-oil and gas as % of total exports in the calendar year (the twelve
      // months summed); the current year is the year to date (labelled YTD)
      const sfx = S.measure === 'volume' ? '_vol' : '', w = S.measure === 'volume' ? 'volume' : 'value';
      const T = B[`exports_total${sfx}`] || [], parts = GROW.filter((s) => s.key !== 'total').map((s) => ({ ...s, ms: B[`${s.mon}${sfx}`] || [], rows: [] }));
      if (!T.length) return;
      const byYear = (ms) => new Map(years(ms).map((r) => [+r.date.slice(0, 4), r.v]));
      const last = T[T.length - 1].date, Y = +last.slice(0, 4), M = +last.slice(5, 7);
      const ytdSum = (ms) => { const v = ms.filter((r) => +r.date.slice(0, 4) === Y && +r.date.slice(5, 7) <= M); return v.length === M ? d3.sum(v, (r) => r.v) : null; };
      const full = byYear(T);
      parts.forEach((s) => {
        const y = byYear(s.ms);
        Array.from(full.keys()).sort().forEach((yy) => { if (y.has(yy) && full.get(yy) > 0) s.rows.push({ date: `${yy}-01-01`, v: (y.get(yy) / full.get(yy)) * 100 }); });
        const a = M < 12 ? ytdSum(s.ms) : null, b = M < 12 ? ytdSum(T) : null;
        if (a != null && b > 0) s.rows.push({ date: `${Y}-01-01`, v: (a / b) * 100, h: true, t: `Jan–${MON[M - 1]} ${Y}` });
      });
      chart('e-com', { off: 'e-com-sb', unit: '% of total exports', zero: true, cap: 100, a: true, aria: `Shares of export ${w}: oil and gas, non-oil and gas`,
        series: parts.map((s, i) => ({ key: s.key, name: s.name, color: s.color, bar: true, z: i, suf: '%', rows: s.rows })) });
      return;
    }
    // shares and contributions: Bank Indonesia's figures only. Periods: months, or calendar years with the current
    // year to date (h, labelled YTD); "others" is the non-oil-and-gas total less the three named groups
    const tb = G.bi_total || new Map(), bm = Array.from(tb.keys()).sort(), w = S.measure === 'volume' ? 'volume' : 'value';
    if (!bm.length) return;
    const named = SHARE.filter((s) => s.from);
    const level = (get) => { const T = get('bi_total'), o = { total: T }; let rest = T; for (const s of named) { const v = get(s.from); if (v == null) return null; o[s.key] = v; rest -= v; } if (!(T > 0)) return null; o.other = rest; return o; };
    const P = [];      // [{date, cur, prev, h, t}]
    if (A) {
      const last = bm[bm.length - 1], Y = +last.slice(0, 4), Mo = +last.slice(5, 7);
      const sum = (k, y, n) => { let s = 0; for (let i = 1; i <= n; i += 1) { const v = G[k] ? G[k].get(`${y}-${String(i).padStart(2, '0')}`) : undefined; if (v == null) return null; s += v; } return s; };
      for (let y = +bm[0].slice(0, 4); y <= Y; y += 1) {
        const n = y === Y ? Mo : 12;
        P.push({ date: `${y}-01-01`, cur: level((k) => sum(k, y, n)), prev: level((k) => sum(k, y - 1, n)), h: n < 12, t: n < 12 ? `Jan–${MON[n - 1]} ${y}` : undefined });
      }
    } else {
      bm.forEach((m) => { const p = `${+m.slice(0, 4) - 1}${m.slice(4)}`; P.push({ date: `${m}-01`, cur: level((k) => (G[k] ? G[k].get(m) : undefined)), prev: level((k) => (G[k] ? G[k].get(p) : undefined)) }); });
    }
    const rows = { total: [] }; SHARE.forEach((s) => { rows[s.key] = []; });
    let ytd = '';
    P.forEach((p) => {
      if (!p.cur) return;
      const extra = p.h ? { h: true, t: p.t } : {};
      if (view === 's') { SHARE.forEach((s) => rows[s.key].push({ date: p.date, v: (p.cur[s.key] / p.cur.total) * 100, ...extra })); return; }
      if (!p.prev) return;
      if (p.h) ytd = p.t;
      if (view === 'gb') { SHARE.forEach((s) => { if (p.cur[s.key] > 0 && p.prev[s.key] > 0) rows[s.key].push({ date: p.date, v: (p.cur[s.key] / p.prev[s.key] - 1) * 100, ...extra }); }); return; }
      SHARE.forEach((s) => rows[s.key].push({ date: p.date, v: ((p.cur[s.key] - p.prev[s.key]) / p.prev.total) * 100, ...extra }));
      rows.total.push({ date: p.date, v: (p.cur.total / p.prev.total - 1) * 100, ...extra });
    });
    if (view === 's') {
      chart('e-com', { off: 'e-com-s', unit: '% of non-oil & gas exports', zero: true, cap: 100, a: true,
        aria: `Shares of non-oil and gas export ${w} by commodity group`, series: SHARE.map((s, i) => ({ ...s, bar: true, z: i, suf: '%', rows: rows[s.key] })) });      // stacked in legend order: coal at the bottom, others on top
      return;
    }
    const smooth = (r) => (A ? r : ma3(r));
    if (view === 'gb') {
      chart('e-com', { off: 'e-com-gb', unit: A ? '% y/y' : '% y/y, 3mma', zero: true, a: A,
        aria: `Growth of non-oil and gas export ${w} by commodity group`, series: SHARE.map((s) => ({ ...s, suf: '%', rows: smooth(rows[s.key]) })) });
      return;
    }
    chart('e-com', { off: 'e-com-c', unit: 'ppt', zero: true, a: A,
      aria: `Contributions to non-oil and gas export ${w} growth by commodity group`,
      series: [{ key: 'total', name: 'Total non-oil & gas', color: NAVY, top: true, suf: '%', rows: smooth(rows.total) }]
        .concat(SHARE.map((s, i) => ({ ...s, bar: true, z: i, suf: ' ppt', rows: smooth(rows[s.key]) }))) });
  }
  { const el = document.getElementById('e-com-view');
    if (el) { el.value = J.state.eCom.view || 'g'; el.addEventListener('change', () => { J.state.eCom.view = el.value; dash.draw('e-com-chart'); }); } }
  [['e-com-seg', 'measure'], ['e-com-fseg', 'A']].forEach(([sid, field]) => {
    const el = document.getElementById(sid); if (!el) return;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      J.state.eCom[field] = field === 'A' ? b.dataset.f === 'A' : b.dataset.f;
      el.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      dash.draw('e-com-chart');
    });
  });

  // Imports by use: each group's contribution to total import growth (percentage points; calculated: the change in
  // the group over the year / total imports a year earlier), stacked, with total growth as a line. Total imports are
  // BPS's own total (the series of the first chart), so the bars fall short of the line where BPS revised a month's
  // total after the bulletin last printed its split (five months; see the note). Views: 3mma (3-month moving
  // average of the monthly contributions, US$ values), Annual (US$ values: BPS's annual figures by use; the current
  // year to date against the same months a year earlier, labelled YTD) and Annual volume (thousand tonnes). All BPS
  // (dataset id_trade_bps).
  const USE = [
    { key: 'raw', name: 'Intermediate goods', color: BLUE },   // BPS: bahan baku/penolong; "Intermediate Goods" in its English trade release
    { key: 'capital', name: 'Capital goods', color: RED },
    { key: 'consumer', name: 'Consumption goods', color: '#FFC000' },
  ];
  J.state.eImp = J.state.eImp || { view: '3' };
  function impChart() {
    const B = bps();
    if (!ready('e-imp', B)) return;
    const mode = J.state.eImp.mode || 'g';      // g growth of each group, s shares (annual only), c contributions
    const view = mode === 's' && J.state.eImp.view === '3' ? 'A' : J.state.eImp.view, A = view !== '3';
    J.state.annual['e-imp'] = A;
    syncSeg('e-imp-seg', view, mode === 's' ? '3' : null);
    const rows = { total: [] };
    USE.forEach((u) => { rows[u.key] = []; });
    let ytd = '';
    // one period: the groups now and a year earlier (cur, prev) and total imports now and a year earlier (T, Tp).
    // Shares are of the three groups' sum, so they add to 100.
    const push = (date, cur, prev, T, Tp, extra) => {
      if (!cur) return;
      if (mode === 's') { const s = d3.sum(USE, (u) => cur[u.key]); if (s > 0) USE.forEach((u) => rows[u.key].push({ date, v: (cur[u.key] / s) * 100, ...extra })); return; }
      if (!prev || !(Tp > 0) || T == null) return;
      USE.forEach((u) => {
        if (mode === 'g') { if (prev[u.key] > 0) rows[u.key].push({ date, v: (cur[u.key] / prev[u.key] - 1) * 100, ...extra }); return; }
        rows[u.key].push({ date, v: ((cur[u.key] - prev[u.key]) / Tp) * 100, ...extra });
      });
      rows.total.push({ date, v: (T / Tp - 1) * 100, ...extra });
    };
    // all three groups at a key of the maps in at, or null
    const all = (at, k) => { const o = {}; for (const u of USE) { const v = at[u.key].get(k); if (v == null) return null; o[u.key] = v; } return o; };
    const sum3 = (o) => (o ? d3.sum(USE, (u) => o[u.key]) : null);
    const mon = {};
    USE.forEach((u) => { mon[u.key] = new Map((B[`imports_${u.key}`] || []).map((r) => [mi(r.date), r.v])); });
    const tot = new Map((B.imports_total || []).map((r) => [mi(r.date), r.v]));
    const ms = B.imports_raw || [];
    if (!A) {
      ms.forEach((r) => { const i = mi(r.date); push(r.date, all(mon, i), all(mon, i - 12), tot.get(i), tot.get(i - 12)); });
    } else {
      const V = view === 'V', lev = {};
      USE.forEach((u) => { lev[u.key] = new Map((B[`imports_${u.key}${V ? '_vol_annual' : '_annual'}`] || []).map((r) => [+r.date.slice(0, 4), r.v])); });
      // total imports of a year: BPS's annual volume, or the twelve months of the year summed; else the three groups
      const ta = new Map((V ? B.imports_vol_annual || [] : years(B.imports_total || [])).map((r) => [+r.date.slice(0, 4), r.v]));
      const T = (y, o) => (ta.has(y) ? ta.get(y) : sum3(o));
      Array.from(lev.raw.keys()).sort().forEach((y) => { const cur = all(lev, y), prev = all(lev, y - 1); push(`${y}-01-01`, cur, prev, T(y, cur), T(y - 1, prev)); });
      if (!V && ms.length) {      // the current year to date
        const last = ms[ms.length - 1].date, Y = +last.slice(0, 4), M = +last.slice(5, 7);
        const part = (at, y) => { let s = 0; for (let i = 0; i < M; i += 1) { const v = at.get(y * 12 + i); if (v == null) return null; s += v; } return s; };
        const grp = (y) => { const o = {}; for (const u of USE) { const s = part(mon[u.key], y); if (s == null) return null; o[u.key] = s; } return o; };
        if (!lev.raw.has(Y)) { ytd = `Jan–${MON[M - 1]} ${Y}`; push(`${Y}-01-01`, grp(Y), grp(Y - 1), part(tot, Y), part(tot, Y - 1), { h: true, t: ytd }); }
      }
    }
    const sm = (r) => (A ? r : ma3(r));
    const what = view === 'V' ? 'volume' : 'value';
    const out = '';      // the year-to-date months are in the hover, not in the unit label
    // annual view with the year to date: open at the first year from which an even label step reaches YTD, so the
    // x-axis labels are evenly spaced (a span of a prime number of years, such as 1989 to 2026, has no such step;
    // the chart then opens a year later; earlier years stay on the slider)
    { const cardEl = document.getElementById('e-imp'), boxEl = document.getElementById('e-imp-chart');
      let start = '1900-01-01';
      const ref = mode === 's' ? rows[USE[0].key] : rows.total;
      if (A && ytd && ref.length > 4) {
        const F = +ref[0].date.slice(0, 4), Y = +ref[ref.length - 1].date.slice(0, 4), Wp = Math.max(200, (boxEl ? boxEl.clientWidth : 600) - 58);
        for (let f = F; f < F + 4 && f < Y - 2; f += 1) {
          const span = Y - f, kmin = Math.max(1, Math.ceil(40 / (Wp / (span + 1))));
          if (d3.range(kmin, 13).some((k) => span % k === 0 && k < span)) { if (f > F) start = `${f}-01-01`; break; }
        }
      }
      J.startOver['e-imp'] = start; }
    const total = { key: 'total', name: 'Total', color: NAVY, top: true, suf: '%', rows: sm(rows.total) };
    if (mode === 's') {
      chart('e-imp', { off: 'e-imp', unit: `% of total import ${what}${out}`, zero: true, cap: 100, a: A, aria: `Shares of import ${what} by use of goods`,
        series: USE.map((u, i) => ({ ...u, bar: true, z: i, suf: '%', rows: rows[u.key] })) });
    } else if (mode === 'g') {
      chart('e-imp', { off: 'e-imp', unit: `% y/y, import ${what}${A ? out : ', 3mma'}`, zero: true, a: A, aria: `Growth of import ${what} by use of goods`,
        series: [total].concat(USE.map((u) => ({ ...u, suf: '%', rows: sm(rows[u.key]) }))) });
    } else {
      chart('e-imp', { off: 'e-imp', unit: A ? 'ppt' : 'ppt, 3mma', zero: true, a: A, aria: `Contributions to import ${what} growth by use of goods`,
        series: [total].concat(USE.map((u, i) => ({ ...u, bar: true, z: i, suf: ' ppt', rows: sm(rows[u.key]) }))) });
    }
  }
  { const el = document.getElementById('e-imp-view');
    if (el) { el.value = J.state.eImp.mode || 'g'; el.addEventListener('change', () => { J.state.eImp.mode = el.value; dash.draw('e-imp-chart'); }); } }
  { const el = document.getElementById('e-imp-seg');
    if (el) el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      J.state.eImp.view = b.dataset.f;
      el.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      dash.draw('e-imp-chart');
    }); }

  // partners in legend order; in the stacked bars RoW is drawn first, so it sits on the zero line
  // colours: no orange (house style); neighbours in the rings alternate dark and light (red, light red, navy, light
  // grey, blue, green, yellow). Navy is a partner here, so the total line is dark grey.
  const PARTNERS = [
    { key: 'us', name: 'US', color: RED },
    { key: 'china', name: 'China', color: '#F1A9A0' },
    { key: 'asean', name: 'Intra-ASEAN', color: NAVY },
    { key: 'eu', name: 'EU', color: '#ADB5BD' },
    { key: 'japan', name: 'Japan', color: BLUE },
    { key: 'rest_asia', name: 'Rest of Asia', color: '#92D050' },
    { key: 'row', name: 'RoW', color: '#FFC000' },
  ];
  J.state.eDest = J.state.eDest || 'exports';
  function destChart() {
    const P = partners();
    if (!ready('e-dest', P)) return;
    const f = J.state.eDest, F = P[f] || {};
    // every view is a 3-month moving average (calculated): of the monthly balance in US$ bn, or of the y/y rates
    if (f === 'balance') {
      const bn = (k) => ma3((F[k] || []).map((r) => ({ date: r.date, v: r.v / 1000 })));
      const parts = PARTNERS.map((p) => ({ ...p, bar: true, z: p.key === 'row' ? 0 : 1, dec: 2, rows: bn(p.key) }));
      const total = { key: 'total', name: 'Total', color: INK, top: true, dec: 2, rows: bn('total') };
      chart('e-dest', { off: 'e-dest-bal', unit: 'US$ bn, 3mma', zero: true, aria: 'Goods trade balance by partner, 3-month moving average', series: parts.concat([total]) });
      return;
    }
    const g = (k) => ma3(pick(F[k] || [], 'yoy'));
    chart('e-dest', { off: 'e-dest-yoy', unit: '% y/y, 3mma', zero: true, aria: `Goods ${f} by partner, year-on-year growth, 3-month moving average`,
      series: PARTNERS.map((p) => ({ ...p, suf: '%', rows: g(p.key) })).concat([{ key: 'total', name: 'Total', color: INK, top: true, suf: '%', rows: g('total') }]) });
  }
  (() => {
    const el = document.getElementById('e-dest-seg'); if (!el) return;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      J.state.eDest = b.dataset.f;
      el.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      dash.draw('e-dest-chart');
    });
  })();

  (() => {
    const el = document.getElementById('e-val-seg'); if (!el) return;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      J.state.eTrade.A = b.dataset.f === 'A';
      el.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      dash.draw('e-val-chart');
    });
  })();
  ['e-tb'].forEach((id) => {
    const el = document.getElementById(`${id}-seg`); if (!el) return;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      J.state.eMa[id] = b.dataset.f;
      el.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      dash.draw(`${id}-chart`);
    });
  });

  // Partner shares of exports, imports or trade (exports plus imports; toggle), two rings: inner = a base year,
  // outer = the latest year to date (each partner's US$ total over the period / the total, calculated). Slices in
  // legend order, from 12 o'clock.
  const PIE_BASE = 2005;      // the first full year in the partner data (SEKI V.11 and V.20 start in January 2005)
  J.state.ePie = J.state.ePie || 'exports';
  const LIGHT = ['#92D050', '#ADB5BD', '#FFC000', '#F1A9A0'];      // slice colours that take dark labels
  function pieChart() {
    const P = partners();
    if (!ready('e-pie', P)) return;
    const box = document.getElementById('e-pie-chart'), f = J.state.ePie;
    const lg = document.getElementById('e-pie-legend');
    if (lg) {
      lg.replaceChildren();
      PARTNERS.forEach((p) => { const sp = document.createElement('span'), mk = document.createElement('span'); mk.className = 'sw'; mk.style.background = p.color; sp.append(mk, document.createTextNode(p.name)); lg.appendChild(sp); });
    }
    box.replaceChildren();
    const flows = f === 'trade' ? ['exports', 'imports'] : [f];
    const tot = (P[flows[0]] || {}).total || [];
    if (tot.length < 12) return;
    const last = tot[tot.length - 1].date, year = +last.slice(0, 4);
    // a period's shares: months from..to of one year, summed over the flows shown
    const ring = (y, to, label, period) => {
      const sum = (k) => d3.sum(flows, (fl) => d3.sum(((P[fl] || {})[k] || []).filter((r) => +r.date.slice(0, 4) === y && +r.date.slice(5, 7) <= to), (r) => r.v)), all = sum('total');
      return { label, period, parts: PARTNERS.map((p) => ({ ...p, v: all ? (sum(p.key) / all) * 100 : 0 })) };
    };
    const ytd = +last.slice(5, 7) < 12;
    const rings = [ring(PIE_BASE, 12, `${PIE_BASE}`, `${PIE_BASE}`),
      ring(year, 12, ytd ? `${year} YTD` : `${year}`, ytd ? `Jan to ${MON[+last.slice(5, 7) - 1]} ${year}` : `${year}`)];
    const W = box.clientWidth, H = J.H(box, 340), m = { t: 28, b: 8 };
    if (W < 120) return;
    const what = f === 'trade' ? 'trade (exports plus imports)' : f;
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('class', 'ad-chart').attr('role', 'img')
      .attr('aria-label', `Partner shares of goods ${what}: ${rings[0].label} (inner ring) and ${rings[1].label} (outer ring)`);
    svg.append('text').attr('x', 0).attr('y', m.t - 14).text(`% of ${what}`);
    const R = Math.min(W / 2 - 10, (H - m.t - m.b) / 2), cx = W / 2, cy = m.t + (H - m.t - m.b) / 2;
    const g = svg.append('g').attr('transform', `translate(${cx},${cy})`);
    const card = document.getElementById('e-pie'), tip = J.tip(card);
    const pie = d3.pie().sort(null).value((d) => d.v);
    const labels = [];
    // labels inside the slices: every share of 3% or more, in both rings
    [[rings[0], 0.42 * R, 0.68 * R, 3], [rings[1], 0.72 * R, R, 3]].forEach(([rg, r0, r1, min]) => {
      const arc = d3.arc().innerRadius(r0).outerRadius(r1);
      g.append('g').selectAll('path').data(pie(rg.parts)).join('path').attr('d', arc).attr('fill', (d) => d.data.color).attr('stroke', 'var(--color-panel)').attr('stroke-width', 1)
        .on('mousemove', (ev, d) => { const cr = card.getBoundingClientRect(); J.showTip(card, tip, rg.period, [[d.data.color, `${d.data.name}: `, `${d3.format('.1f')(d.data.v)}%`]], ev.clientX - cr.left, ev.clientY - cr.top); })
        .on('mouseleave', () => { tip.style.display = 'none'; });
      pie(rg.parts).filter((d) => d.data.v >= min).forEach((d) => { const [x, y] = arc.centroid(d); labels.push({ x, y, t: d3.format('.0f')(d.data.v), dark: LIGHT.includes(d.data.color) }); });
    });
    const tx = g.append('g').attr('text-anchor', 'middle').attr('pointer-events', 'none');
    labels.forEach((l) => tx.append('text').attr('x', l.x).attr('y', l.y).attr('dy', '0.35em').attr('data-c', l.dark ? INK : '#FFFFFF').text(l.t));
    tx.append('text').attr('y', -4).text(`Inner: ${rings[0].label}`);
    tx.append('text').attr('y', 12).text(`Outer: ${rings[1].label}`);
    ink(svg);
    tx.selectAll('text[data-c]').each(function () { d3.select(this).style('fill', this.getAttribute('data-c')); });
  }
  (() => {
    const el = document.getElementById('e-pie-seg'); if (!el) return;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      J.state.ePie = b.dataset.f;
      el.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      dash.draw('e-pie-chart');
    });
  })();

  function balChart() {
    const B = bop();
    if (!ready('e-bal', B)) return;
    const s = (key, name, color, k) => ({ key, name, color, suf: '%', rows: B[k] || [] });
    chart('e-bal', { unit: '% of GDP', zero: true, q: true, aria: 'Goods, services and current account balances, % of GDP', series: [
      s('goods', 'Goods', BLUE, 'goods_gdp'), s('services', 'Services', '#FFC000', 'services_gdp'),
      s('gs', 'Goods and services', NAVY, 'gs_gdp'), s('ca', 'Current account', RED, 'ca_gdp')] });
  }

  // FDI, two measures, quarterly, US$ bn: direct investment in Indonesia in the balance of payments (SEKI V.6, in
  // id_ext_bop as fdi_in) and BKPM's realised foreign investment (id_cons_monthly, indicator invest_fdi, US$ million,
  // stored at mid-quarter; plotted at the quarter's first month)
  const bkpm = () => memo('id_cons_monthly', (rows) => rows.filter((r) => r.indicator === 'invest_fdi' && num(r.value) != null).map((r) => {
    const d = String(r.date).slice(0, 10), m = Math.floor((+d.slice(5, 7) - 1) / 3) * 3 + 1;
    return { date: `${d.slice(0, 5)}${String(m).padStart(2, '0')}-01`, v: num(r.value) / 1000 };
  }).sort(byDate));
  function fdiChart() {
    const B = bop(), K = bkpm();
    if (!ready('e-fdi', B, K)) return;
    chart('e-fdi', { unit: 'US$ bn', zero: true, q: true, aria: 'Foreign direct investment: balance of payments and BKPM investment realisation', series: [
      { key: 'bop', name: 'Balance of payments (BI)', color: NAVY, rows: B.fdi_in || [] },
      { key: 'bkpm', name: 'Investment realisation (BKPM)', color: RED, rows: K }] });
  }

  function resChart() {
    // quarterly, both from the balance of payments table (SEKI V.1), as published: reserve assets position at the
    // quarter's end and Bank Indonesia's import cover (months of imports and government external debt payments)
    const B = bop();
    if (!ready('e-res', B)) return;
    chart('e-res', { unit: 'US$ bn', unitR: 'Months', q: true, aria: 'Official reserve assets and Bank Indonesia’s import cover, quarterly', series: [
      { key: 'res', name: 'FX reserves', color: NAVY, rows: B.reserves || [] },
      { key: 'cover', name: 'Import cover (RHS)', color: RED, right: true, suf: ' months', rows: B.cover_bi || [] }] });
  }

  J.drawing('e-val-chart', tradeChart);
  J.drawing('e-tb-chart', tbChart);
  J.drawing('e-com-chart', comChart);
  J.drawing('e-imp-chart', impChart);
  J.drawing('e-dest-chart', destChart);
  J.drawing('e-pie-chart', pieChart);
  J.drawing('e-bal-chart', balChart);
  J.drawing('e-res-chart', resChart);
  J.drawing('e-fdi-chart', fdiChart);
  J.drawing('e-bop-table', () => J.sparkTable && J.sparkTable('e-bop', 'id_ext_bop'));
  J.redrawExternal = () => J.redrawPage('external');
})();
