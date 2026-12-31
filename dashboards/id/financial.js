// Financial tab: rupiah per US dollar (BIS, from national sources), daily from 1988 and monthly from 1967; Jakarta
// Composite Index, daily from April 1990 (Yahoo Finance, not official) and end of month from July 1995 (Bank Indonesia SEKI III.3); the Asian financial crisis (July 1997 to
// December 1998) shaded; foreign portfolio flows, quarterly and annual from 2004 (Bank Indonesia SEKI V.7, balance of
// payments); government bonds: Bank Indonesia and non-resident shares of tradable rupiah SBN (calculated) and the
// 10-year yield, daily, one-month moving averages (Ministry of Finance, DJPPR). Levels and flows as published;
// episode indices calculated.
(() => {
  const J = window.JG;
  const bad = (D) => D.status === 'error' || D.status === 'connect' || D.status === 'declined';
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const AFC = ['1997-07-01', '1998-12-31'];
  const fmt = d3.format(',.0f');
  const dt = (s) => new Date(Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)) || 1));

  function frame(box, lo, hi, H, d0, d1) {
    const W = box.clientWidth;
    box.replaceChildren();
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`);
    const y = d3.scaleLinear([lo, hi], [H - 24, 10]).nice();
    const ticks = y.ticks(5);
    const ml = J.textWidth(svg, ticks.map(fmt)) + 10;
    svg.append('g').selectAll('line').data(ticks).join('line').attr('x1', ml).attr('x2', W - 8).attr('y1', y).attr('y2', y)
      .attr('stroke', 'var(--ad-grid)');
    J.axisStyle(svg.append('g').attr('transform', `translate(${ml - 4},0)`).call(d3.axisLeft(y).tickValues(ticks).tickSize(0).tickFormat(fmt)));
    const x = d3.scaleUtc([dt(d0), dt(d1)], [ml, W - 8]);
    const span = (dt(d1) - dt(d0)) / (365.25 * 864e5);
    const step = span > 30 ? 10 : span > 12 ? 5 : span > 5 ? 2 : 1;
    J.axisStyle(svg.append('g').attr('transform', `translate(0,${H - 20})`)
      .call(d3.axisBottom(x).ticks(d3.utcYear.every(step)).tickSize(0).tickFormat(d3.utcFormat('%Y'))));
    return { svg, x, y, W, ml };
  }

  // house-style frame (asia-decoded-chart-style): unit inside the chart above the y-axis; margins 28/18/26/40; axis
  // lines; y labels 8 px from the axis; year labels every 1, 2, 5 or 10 years (smallest with 40 px each) counted from
  // the first year shown, with major (5 px) and minor (2.5 px) ticks; a window that does not start in January labels
  // its first position with its month ("Mar 98") and drops a year label that would collide with it
  function adFrame(box, lo, hi, H, d0, d1, unit) {
    const W = box.clientWidth, INK = '#495057', m = { t: 28, r: 18, b: 26, l: 40 };
    box.replaceChildren();
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`);
    svg.append('text').attr('x', 0).attr('y', m.t - 14).text(unit);
    const y = d3.scaleLinear([lo, hi], [H - m.b, m.t]).nice(6);
    const ticks = y.ticks(6);
    m.l = Math.max(40, J.textWidth(svg, ticks.map(fmt)) + 12);      // room for five-digit labels
    svg.append('g').selectAll('line').data(ticks).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y).attr('y2', y)
      .attr('stroke', 'var(--ad-grid)');
    const ya = svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).tickValues(ticks).tickSize(0).tickPadding(8).tickFormat(fmt));
    ya.attr('font-size', null).attr('font-family', null); ya.select('.domain').attr('stroke', INK);
    const x = d3.scaleUtc([dt(d0), dt(d1)], [m.l, W - m.r]);
    const xa = svg.append('g').attr('transform', `translate(0,${H - m.b})`);
    xa.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('stroke', INK);
    const jan = d0.slice(5, 10) === '01-01' || d0.slice(5, 7) === '01' && Number(d0.slice(8, 10)) <= 7;
    const y0 = Number(d0.slice(0, 4)) + (jan ? 0 : 1), y1 = Number(d1.slice(0, 4));
    const pxYear = x(dt(`${y0 + 1}-01-01`)) - x(dt(`${y0}-01-01`));
    const every = [1, 2, 5, 10].find((k) => k * pxYear >= 40) || 10;
    const yrs = d3.range(y0, y1 + 1).map((yy) => ({ yy, p: jan && yy === y0 ? m.l : x(dt(`${yy}-01-01`)), major: (yy - y0) % every === 0 }))
      .filter((k) => k.p >= m.l - 0.5 && k.p <= W - m.r + 0.5);
    if (!jan) {
      yrs.forEach((k) => { if (k.p - m.l < 40) k.major = false; });
      xa.append('line').attr('x1', m.l).attr('x2', m.l).attr('y2', 5).attr('stroke', INK);
      xa.append('text').attr('x', m.l).attr('y', 17).attr('text-anchor', 'middle').text(`${MON[Number(d0.slice(5, 7)) - 1]} ${d0.slice(2, 4)}`);
    }
    yrs.forEach((k) => {
      xa.append('line').attr('x1', k.p).attr('x2', k.p).attr('y2', k.major ? 5 : 2.5).attr('stroke', INK);
      if (k.major) xa.append('text').attr('x', k.p).attr('y', 17).attr('text-anchor', 'middle').text(k.yy);
    });
    return { svg, x, y, W, ml: m.l, mr: m.r, mt: m.t, mb: m.b, ad: true };
  }

  function afc(f, H) {
    const a = Math.max(f.ml, f.x(dt(AFC[0]))), b = Math.min(f.W - (f.ad ? f.mr : 8), f.x(dt(AFC[1])));
    if (b <= a) return;
    if (f.ad) {      // as J.chart's shaded bands: yellow, label at the top in the chart text style
      f.svg.insert('rect', 'g').attr('x', a).attr('width', b - a).attr('y', f.mt).attr('height', H - f.mb - f.mt).attr('fill', '#FFC000').attr('opacity', 0.18);
      f.svg.append('text').attr('x', (a + b) / 2).attr('y', f.mt + 12).attr('text-anchor', 'middle').text('AFC');
      return;
    }
    f.svg.insert('rect', ':first-child').attr('x', a).attr('width', b - a).attr('y', 10).attr('height', H - 34)
      .attr('fill', '#FFC000').attr('opacity', 0.18);
    f.svg.append('text').attr('x', (a + b) / 2).attr('y', 22).attr('text-anchor', 'middle').attr('font-size', 11)
      .attr('fill', 'var(--color-fg-muted)').text('AFC');
  }

  function hover(f, rows, H, cardId, title, lines) {
    const card = document.getElementById(cardId), tip = J.tip(card);
    const rule = f.ad
      ? f.svg.append('line').attr('y1', f.mt).attr('y2', H - f.mb).attr('stroke', '#495057').attr('stroke-dasharray', '3 3').attr('display', 'none')
      : f.svg.append('line').attr('y1', 10).attr('y2', H - 24).attr('stroke', 'var(--color-fg)').attr('opacity', 0.25).attr('display', 'none');
    const bis = d3.bisector((r) => r.t).center;
    f.svg.append('rect').attr('x', f.ml).attr('width', f.W - f.ml - (f.ad ? f.mr : 0)).attr('height', H).attr('fill', 'transparent')
      .on('mousemove', (ev) => {
        const [mx] = d3.pointer(ev);
        const r = rows[bis(rows, f.x.invert(mx))]; if (!r) return;
        rule.attr('display', null).attr('x1', f.x(r.t)).attr('x2', f.x(r.t));
        const cr = card.getBoundingClientRect();
        J.showTip(card, tip, title(r), lines(r), ev.clientX - cr.left, ev.clientY - cr.top);
      })
      .on('mouseleave', () => { rule.attr('display', 'none'); tip.style.display = 'none'; });
  }

  function slice(rows, id) {
    if (!J.startAt[id]) J.startAt[id] = '1900-01-01';
    return J.slice(rows, id);
  }

  function dailyChart() {
    const box = document.getElementById('x-daily-chart');
    const D = dash.data('id_fx_daily');
    if (bad(D)) { J.fail(box); return; }
    if (D.status !== 'ok' || !D.data.length) { box.replaceChildren(); return; }
    let rows = D.data.map((r) => ({ date: r.date, v: Number(r.usd_idr) })).filter((r) => r.v > 0);
    rows = slice(rows, 'x-daily');
    rows.forEach((r) => { r.t = dt(r.date); });
    const H = J.H(box, 340);
    const f = adFrame(box, 0, d3.max(rows, (r) => r.v), H, rows[0].date, rows[rows.length - 1].date, 'Rupiah per US$');
    afc(f, H);
    f.svg.append('path').attr('d', d3.line().x((r) => f.x(r.t)).y((r) => f.y(r.v))(rows))
      .attr('fill', 'none').attr('stroke', '#BD1B21').attr('stroke-width', 2);
    hover(f, rows, H, 'x-daily', () => '',
      (r) => [['#BD1B21', `Rupiah per US$, ${Number(r.date.slice(8, 10))} ${MON[Number(r.date.slice(5, 7)) - 1]} ${r.date.slice(0, 4)}: `, d3.format(',.1f')(r.v)]]);
  }

  function monthlyChart() {
    const box = document.getElementById('x-monthly-chart');
    const D = dash.data('id_fx_monthly');
    if (bad(D)) { J.fail(box); return; }
    if (D.status !== 'ok' || !D.data.length) { box.replaceChildren(); return; }
    let rows = D.data.map((r) => ({ date: r.date, v: Number(r.avg), e: Number(r.eop) })).filter((r) => r.v > 0);
    rows = slice(rows, 'x-monthly');
    rows.forEach((r) => { r.t = dt(r.date); });
    const H = J.H(box, 300);
    const f = frame(box, 0, d3.max(rows, (r) => Math.max(r.v, r.e || 0)), H, rows[0].date, rows[rows.length - 1].date);
    afc(f, H);
    f.svg.append('path').attr('d', d3.line().x((r) => f.x(r.t)).y((r) => f.y(r.v))(rows))
      .attr('fill', 'none').attr('stroke', '#BD1B21').attr('stroke-width', 2);
    hover(f, rows, H, 'x-monthly', (r) => `${MON[Number(r.date.slice(5, 7)) - 1]} ${r.date.slice(0, 4)}`,
      (r) => [['#BD1B21', 'Monthly average', d3.format(',.1f')(r.v)], [null, 'End of month', r.e ? d3.format(',.1f')(r.e) : '—']]);
  }

  // Episodes: rupiah per US$ indexed to 100 on the first trading day of each episode (calculated), three years on;
  // x = months since the start (calendar days / 30.44), from 12 months before to 36 after. Higher = weaker rupiah.
  const TK = [-12, -6, 0, 6, 12, 18, 24, 30, 36];
  const tlab = (m) => (m === 0 ? 't' : m < 0 ? `t${m}m` : `t+${m}m`);
  const EPIS = [['1997-07-02', 'AFC', '#BD1B21'], ['2025-08-25', 'August 2025 protests', '#0C84FF']];
  // house style (asia-decoded-chart-style): tick-box legend that hides an episode and rescales the axis; unit above the
  // y-axis; margins 28/18/26/40; axis lines; labels every 6 months with major (5 px) and minor (2.5 px, monthly) ticks;
  // dashed crosshair; tooltip "Name, date: value" for the episode nearest the pointer
  J.state.epiOff = J.state.epiOff || {};
  function episodeChart(id = 'x-epi', ds = 'id_fx_daily', field = 'usd_idr', EP = EPIS, vfmt = (v) => `Rp${fmt(v)}`, unit = 'Index, start = 100') {
    const box = document.getElementById(`${id}-chart`);
    const D = dash.data(ds);
    if (bad(D)) { J.fail(box); return; }
    if (D.status !== 'ok' || !D.data.length) { box.replaceChildren(); return; }
    const all = D.data.map((r) => ({ date: r.date, v: Number(r[field]) })).filter((r) => r.v > 0);
    const ser = EP.map(([d0, name, col]) => {
      const i0 = all.findIndex((r) => r.date >= d0); if (i0 < 0) return null;
      const b = all[i0], t0 = dt(b.date), end = new Date(t0), beg = new Date(t0);
      end.setUTCFullYear(end.getUTCFullYear() + 3); beg.setUTCFullYear(beg.getUTCFullYear() - 1);
      const pts = all.filter((r) => dt(r.date) >= beg && dt(r.date) <= end)
        .map((r) => ({ date: r.date, v: r.v, idx: (r.v / b.v) * 100, m: (dt(r.date) - t0) / 864e5 / 30.44 }));
      return { key: d0, d0, base: b, name, col, pts };
    }).filter(Boolean);
    const off = J.state.epiOff[id] || (J.state.epiOff[id] = {});
    const lg = document.getElementById(`${id}-legend`);
    if (lg) {
      lg.replaceChildren();
      ser.forEach((s) => {
        const on = !off[s.key];
        const b = document.createElement('button'); b.type = 'button'; b.className = 'ad-chk'; b.setAttribute('aria-pressed', String(on));
        b.innerHTML = `<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><rect x="0.5" y="0.5" width="11" height="11" fill="none" stroke="#495057"/>${on ? '<path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="#495057" stroke-width="1.4"/>' : ''}</svg><span class="ad-dot" style="background:${s.col}"></span>`;
        b.append(document.createTextNode(s.name));
        b.addEventListener('click', () => { off[s.key] = on; dash.draw(`${id}-chart`); });
        lg.appendChild(b);
      });
    }
    const shown = ser.filter((s) => !off[s.key]);
    const H = J.H(box, 340), W = box.clientWidth, INK = '#495057', m = { t: 28, r: 18, b: 26, l: 40 };
    box.replaceChildren();
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`);
    svg.append('text').attr('x', 0).attr('y', m.t - 14).text(unit);
    if (!shown.length) return;
    const hi = d3.max(shown, (s) => d3.max(s.pts, (p) => p.idx)), lo = d3.min(shown, (s) => d3.min(s.pts, (p) => p.idx));
    const y = d3.scaleLinear([Math.min(100, lo), Math.max(100, hi)], [H - m.b, m.t]).nice(6);
    const ticks = y.ticks(6);
    svg.append('g').selectAll('line').data(ticks).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y).attr('y2', y)
      .attr('stroke', (v) => (v === 100 ? INK : 'var(--ad-grid)'));
    const ya = svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).tickValues(ticks).tickSize(0).tickPadding(8).tickFormat(fmt));
    ya.attr('font-size', null).attr('font-family', null); ya.select('.domain').attr('stroke', INK);
    const x = d3.scaleLinear([-12, 36], [m.l, W - m.r]);
    const xa = svg.append('g').attr('transform', `translate(0,${H - m.b})`);
    xa.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('stroke', INK);
    d3.range(-12, 37).forEach((k) => {
      const major = TK.includes(k), p = x(k);
      xa.append('line').attr('x1', p).attr('x2', p).attr('y2', major ? 5 : 2.5).attr('stroke', INK);
      if (major) xa.append('text').attr('x', p).attr('y', 17).attr('text-anchor', 'middle').text(tlab(k));
    });
    svg.append('line').attr('x1', x(0)).attr('x2', x(0)).attr('y1', m.t).attr('y2', H - m.b).attr('stroke', INK).attr('stroke-dasharray', '3 3');
    shown.forEach((s) => svg.append('path').attr('d', d3.line().x((p) => x(p.m)).y((p) => y(p.idx))(s.pts))
      .attr('fill', 'none').attr('stroke', s.col).attr('stroke-width', 2));
    const card = document.getElementById(id), tip = J.tip(card);
    const rule = svg.append('line').attr('y1', m.t).attr('y2', H - m.b).attr('stroke', INK).attr('stroke-dasharray', '3 3').attr('display', 'none');
    const bis = d3.bisector((p) => p.m).center;
    const dd = (s) => `${Number(s.slice(8, 10))} ${MON[Number(s.slice(5, 7)) - 1]} ${s.slice(0, 4)}`;
    svg.append('rect').attr('x', m.l).attr('width', W - m.r - m.l).attr('y', m.t).attr('height', H - m.b - m.t).attr('fill', 'transparent')
      .on('mousemove', (ev) => {
        const [mx, my] = d3.pointer(ev), mm = x.invert(mx);
        const hits = shown.map((s) => ({ s, p: s.pts[bis(s.pts, mm)] })).filter((h) => h.p && Math.abs(h.p.m - mm) < 0.5);
        if (!hits.length) { rule.attr('display', 'none'); tip.style.display = 'none'; return; }
        const h = hits.reduce((a, c) => (Math.abs(y(c.p.idx) - my) < Math.abs(y(a.p.idx) - my) ? c : a));
        rule.attr('display', null).attr('x1', x(h.p.m)).attr('x2', x(h.p.m));
        const cr = card.getBoundingClientRect();
        J.showTip(card, tip, '', [[h.s.col, `${h.s.name}, ${dd(h.p.date)}: `, `${h.p.idx.toFixed(1)} (${vfmt(h.p.v)})`]], ev.clientX - cr.left, ev.clientY - cr.top);
      })
      .on('mouseleave', () => { rule.attr('display', 'none'); tip.style.display = 'none'; });
  }

  // Jakarta Composite Index, end of month (SEKI III.3, from July 1995). SEKI has no months between Dec 2003 and Jan
  // 2006 other than Dec 2004 and Dec 2005, so the line breaks there.
  const mnum = (d) => Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7)) - 1;
  function jciRows() {
    const D = dash.data('id_jci');
    if (bad(D)) return { err: true };
    if (D.status !== 'ok' || !D.data.length) return { rows: null };
    return { rows: D.data.map((r) => ({ date: r.date, v: Number(r.jci) })).filter((r) => r.v > 0) };
  }

  function jciDailyChart() {
    const box = document.getElementById('x-jcid-chart');
    const D = dash.data('id_jci_daily');
    if (bad(D)) { J.fail(box); return; }
    if (D.status !== 'ok' || !D.data.length) { box.replaceChildren(); return; }
    let rows = D.data.map((r) => ({ date: r.date, v: Number(r.close) })).filter((r) => r.v > 0);
    rows = slice(rows, 'x-jcid');
    rows.forEach((r) => { r.t = dt(r.date); });
    const H = J.H(box, 300);
    const f = frame(box, 0, d3.max(rows, (r) => r.v), H, rows[0].date, rows[rows.length - 1].date);
    afc(f, H);
    f.svg.append('path').attr('d', d3.line().x((r) => f.x(r.t)).y((r) => f.y(r.v))(rows))
      .attr('fill', 'none').attr('stroke', '#BD1B21').attr('stroke-width', 1.4);
    hover(f, rows, H, 'x-jcid', (r) => `${Number(r.date.slice(8, 10))} ${MON[Number(r.date.slice(5, 7)) - 1]} ${r.date.slice(0, 4)}`,
      (r) => [['#BD1B21', 'JCI, close', d3.format(',.2f')(r.v)]]);
  }

  function jciChart() {
    const box = document.getElementById('x-jci-chart');
    const R = jciRows();
    if (R.err) { J.fail(box); return; }
    if (!R.rows) { box.replaceChildren(); return; }
    const rows = slice(R.rows, 'x-jci');
    rows.forEach((r, i) => { r.t = dt(r.date); r.brk = i > 0 && mnum(r.date) - mnum(rows[i - 1].date) > 1; });
    const H = J.H(box, 300);
    const f = frame(box, 0, d3.max(rows, (r) => r.v), H, rows[0].date, rows[rows.length - 1].date);
    afc(f, H);
    // split into runs of consecutive months
    const runs = [];
    rows.forEach((r) => { if (!runs.length || r.brk) runs.push([]); runs[runs.length - 1].push(r); });
    runs.forEach((run) => {
      if (run.length > 1) f.svg.append('path').attr('d', d3.line().x((r) => f.x(r.t)).y((r) => f.y(r.v))(run))
        .attr('fill', 'none').attr('stroke', '#BD1B21').attr('stroke-width', 1.8);
      else f.svg.append('circle').attr('cx', f.x(run[0].t)).attr('cy', f.y(run[0].v)).attr('r', 2.2).attr('fill', '#BD1B21');
    });
    hover(f, rows, H, 'x-jci', (r) => `${MON[Number(r.date.slice(5, 7)) - 1]} ${r.date.slice(0, 4)}`,
      (r) => [['#BD1B21', 'JCI, end of month', d3.format(',.2f')(r.v)]]);
  }

  // JCI in the two episodes, daily close (Yahoo Finance) indexed to 100 on the first trading day of each episode
  // (calculated), as chart 3. Higher = stronger market.
  const JEPIS = [['1997-07-02', 'AFC', '#BD1B21'], ['2025-08-25', 'August 2025 protests', '#0C84FF']];
  const jciEpiChart = () => episodeChart('x-jepi', 'id_jci_daily', 'close', JEPIS, (v) => d3.format(',.0f')(v));


  // Tile figures and the rate's date, each a drawing of its own
  const pc = (v) => (v === '' || v == null ? '—' : (Number(v) > 0 ? '+' : '') + Number(v).toFixed(1));
  const X = {
    'x-latest': (r) => d3.format(',.0f')(Number(r.usd_idr)),
    'x-latest-date': (r) => `${Number(r.date.slice(8, 10))} ${MON[Number(r.date.slice(5, 7)) - 1]} ${r.date.slice(0, 4)}`,
    'x-yoy': (r) => pc(r.yoy_pct),
    'x-ytd': (r) => pc(r.ytd_pct),
  };
  // Government bonds: shares of tradable rupiah SBN held by Bank Indonesia and by non-residents (left axis,
  // calculated from the Ministry of Finance's published holdings) and the 10-year benchmark yield (right axis, as
  // published), each as a one-month moving average of the daily data (calculated: the mean of the days in the 30
  // days to each date). Holdings are monthly before 2014 and are plotted as they are.
  const SBN = [
    { k: 'bi_share', ds: 'id_sbn_holders', name: 'Central bank owned', color: '#FFC000', r: false },
    { k: 'foreign_share', ds: 'id_sbn_holders', name: 'Foreign holdings', color: '#0C84FF', r: false },
    { k: 'y10', ds: 'id_yield_daily', name: '10-yr yield (RHS)', color: '#BD1B21', r: true },
  ];
  const sbnCache = {};
  function sbnSeries(s) {
    const D = dash.data(s.ds);
    if (bad(D)) return 'bad';
    if (D.status !== 'ok' || !D.data.length) return null;
    const c = sbnCache[s.k];
    if (c && c.data === D.data) return c.pts;
    const raw = D.data.map((r) => ({ date: String(r.date).slice(0, 10), v: r[s.k] === '' || r[s.k] == null ? NaN : +r[s.k], daily: s.ds !== 'id_sbn_holders' || r.freq === 'D' }))
      .filter((r) => !isNaN(r.v));
    raw.forEach((r) => { r.t = dt(r.date); });
    let i0 = 0, sum = 0;
    const pts = raw.map((r, i) => {
      sum += r.v;
      while (r.t - raw[i0].t > 30 * 864e5) { sum -= raw[i0].v; i0 += 1; }
      return { date: r.date, t: r.t, v: r.daily ? sum / (i - i0 + 1) : r.v };
    });
    sbnCache[s.k] = { data: D.data, pts };
    return pts;
  }
  J.state.sbnOff = J.state.sbnOff || {};
  // house style (asia-decoded-chart-style): tick-box legend that hides a series and rescales its axis; units above
  // each y-axis; margins 28/18/26/40 plus room for the right axis; horizontal labels, major/minor year ticks;
  // dashed crosshair; tooltip "Name: value" for the series nearest the pointer
  function sbnChart() {
    const box = document.getElementById('x-sbn-chart');
    const all = SBN.map(sbnSeries);
    if (all.includes('bad')) { J.fail(box); return; }
    if (all.some((p) => !p)) { box.replaceChildren(); return; }
    const off = J.state.sbnOff;
    const lg = document.getElementById('x-sbn-legend');
    if (lg) {
      lg.replaceChildren();
      SBN.forEach((s) => {
        const on = !off[s.k];
        const b = document.createElement('button'); b.type = 'button'; b.className = 'ad-chk'; b.setAttribute('aria-pressed', String(on));
        b.innerHTML = `<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><rect x="0.5" y="0.5" width="11" height="11" fill="none" stroke="#495057"/>${on ? '<path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="#495057" stroke-width="1.4"/>' : ''}</svg><span class="ad-dot" style="background:${s.color}"></span>`;
        b.append(document.createTextNode(s.name));
        b.addEventListener('click', () => { off[s.k] = on; dash.draw('x-sbn-chart'); });
        lg.appendChild(b);
      });
    }
    // the slider works on the yield's dates (the longest daily series); the other lines follow its range
    const ref = slice(all[2].map((p) => ({ date: p.date, t: p.t })), 'x-sbn');
    box.replaceChildren();
    if (!ref.length) return;
    const t0 = ref[0].t, t1 = ref[ref.length - 1].t;
    const series = SBN.map((s, i) => ({ ...s, pts: all[i].filter((p) => p.t >= t0 && p.t <= t1) })).filter((s) => !off[s.k] && s.pts.length);
    const left = series.filter((s) => !s.r), right = series.filter((s) => s.r);
    const H = J.H(box, 340), W = box.clientWidth;
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('class', 'ad-chart')
      .attr('role', 'img').attr('aria-label', 'Shares of tradable rupiah government securities held by Bank Indonesia and by non-residents, and the 10-year yield');
    // both axes start at zero and share their gridlines: the same number of steps on each
    const maxL = d3.max(left, (s) => d3.max(s.pts, (p) => p.v)) || 1, maxR = d3.max(right, (s) => d3.max(s.pts, (p) => p.v)) || 1;
    const sL = d3.tickStep(0, maxL, 6), sR = d3.tickStep(0, maxR, 6);
    const n = Math.max(left.length ? Math.ceil(maxL / sL) : 0, right.length ? Math.ceil(maxR / sR) : 0, 1);
    const tl = d3.range(n + 1).map((i) => i * sL), tr = d3.range(n + 1).map((i) => i * sR);
    const fl = d3.format(sL < 1 ? '.1f' : '.0f'), fr = d3.format(sR < 1 ? '.1f' : '.0f');
    const mr = right.length ? Math.max(18, J.textWidth(svg, tr.map(fr)) + 12) : 18;
    const m = { t: 28, r: mr, b: 26, l: 40 };
    const yl = d3.scaleLinear([0, sL * n], [H - m.b, m.t]), yr = d3.scaleLinear([0, sR * n], [H - m.b, m.t]);
    const grid = left.length ? tl.map(yl) : tr.map(yr);
    svg.append('g').selectAll('line').data(grid).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', (v) => v).attr('y2', (v) => v).attr('stroke', 'var(--ad-grid)');
    if (left.length) {
      const ya = svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(yl).tickValues(tl).tickSize(0).tickPadding(8).tickFormat(fl));
      ya.attr('font-size', null).attr('font-family', null); ya.select('.domain').attr('stroke', '#495057');
      svg.append('text').attr('x', 0).attr('y', m.t - 14).text('% share in total, 1mma');
    }
    if (right.length) {
      const yb = svg.append('g').attr('transform', `translate(${W - m.r},0)`).call(d3.axisRight(yr).tickValues(tr).tickSize(0).tickPadding(8).tickFormat(fr));
      yb.attr('font-size', null).attr('font-family', null); yb.select('.domain').attr('stroke', '#495057');
      svg.append('text').attr('x', W).attr('y', m.t - 14).attr('text-anchor', 'end').text('%, 1mma');
    }
    const x = d3.scaleUtc([t0, t1], [m.l, W - m.r]);
    const y0 = t0.getUTCFullYear() + (t0.getUTCMonth() === 0 && t0.getUTCDate() <= 7 ? 0 : 1), y1 = t1.getUTCFullYear();
    const pxYear = (W - m.l - m.r) / Math.max(1, (t1 - t0) / 3.156e10), step = [1, 2, 5, 10].find((k) => k * pxYear >= 40) || 10;
    const xa = svg.append('g').attr('transform', `translate(0,${H - m.b})`);
    xa.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('stroke', '#495057');
    d3.range(y0, y1 + 1).forEach((yy) => {
      const px = x(Date.UTC(yy, 0, 1)), major = (yy - y0) % step === 0;
      if (px < m.l - 0.5 || px > W - m.r + 0.5) return;
      xa.append('line').attr('x1', px).attr('x2', px).attr('y2', major ? 5 : 2.5).attr('stroke', '#495057');
      if (major) xa.append('text').attr('x', px).attr('y', 17).attr('text-anchor', 'middle').text(yy);
    });
    series.slice().reverse().forEach((s) => {
      const y = s.r ? yr : yl;
      svg.append('path').attr('d', d3.line().x((p) => x(p.t)).y((p) => y(p.v))(s.pts)).attr('fill', 'none').attr('stroke', s.color).attr('stroke-width', 2);
    });
    svg.selectAll('text').style('fill', '#495057').style('font-size', 'var(--cds-font-size-caption)').style('font-family', 'Arial, var(--font-anthropic-sans), sans-serif');
    const card = document.getElementById('x-sbn'), tip = J.tip(card);
    const bis = d3.bisector((p) => p.t).right;
    const rule = svg.append('line').attr('y1', m.t).attr('y2', H - m.b).attr('stroke', '#495057').attr('stroke-dasharray', '3 3').attr('display', 'none');
    svg.append('rect').attr('x', m.l).attr('width', W - m.l - m.r).attr('height', H).attr('fill', 'transparent')
      .on('mousemove', (ev) => {
        const [mx, my] = d3.pointer(ev), t = x.invert(mx);
        const hits = series.map((s) => { const i = bis(s.pts, t) - 1; return i < 0 ? null : { s, p: s.pts[i] }; }).filter(Boolean);
        if (!hits.length) { tip.style.display = 'none'; return; }
        const h = hits.sort((a, b) => Math.abs((a.s.r ? yr : yl)(a.p.v) - my) - Math.abs((b.s.r ? yr : yl)(b.p.v) - my))[0];
        rule.attr('display', null).attr('x1', x(h.p.t)).attr('x2', x(h.p.t));
        const cr = card.getBoundingClientRect();
        J.showTip(card, tip, `${Number(h.p.date.slice(8, 10))} ${MON[Number(h.p.date.slice(5, 7)) - 1]} ${h.p.date.slice(0, 4)}`,
          [[h.s.color, `${h.s.name.replace(' (RHS)', '')}: `, `${d3.format(h.s.r ? '.2f' : '.1f')(h.p.v)}%`]], ev.clientX - cr.left, ev.clientY - cr.top);
      })
      .on('mouseleave', () => { rule.attr('display', 'none'); tip.style.display = 'none'; });
  }

  J.drawing('x-tile', (e) => {
    const L = dash.data('fx_latest');
    if (L.status === 'ok' && L.data.length) { e.textContent = X[e.id](L.data[0]); e.classList.remove('dash-skeleton'); }
    else e.textContent = '—';
  });

  // Foreign portfolio flows (balance of payments, SEKI V.7): non-residents' net purchases of Indonesian securities,
  // US$ billion (US$ million / 1,000), stacked by type; line = total portfolio liabilities. As published.
  const FPARTS = [
    { k: 'l_private_eq', name: 'Equity', color: '#BD1B21' },
    { k: 'gov_debt_idr', name: 'Government bonds, rupiah', color: '#0C84FF' },
    { k: 'gov_debt_fx', name: 'Government bonds, foreign currency', color: '#9DC3E6' },
    { k: 'l_cb', name: 'Central bank securities (SBI/SRBI)', color: '#FFC000' },
    { k: 'l_private_debt', name: 'Corporate debt securities', color: '#A6A6A6' },
  ];
  J.state.xFlow = J.state.xFlow || 'Q';
  function flowChart() {
    const box = document.getElementById('x-flow-chart');
    const D = dash.data('id_portfolio');
    if (bad(D)) { J.fail(box); return; }
    if (D.status !== 'ok' || !D.data.length) { box.replaceChildren(); return; }
    const f = J.state.xFlow;
    const num = (v) => (v === '' || v == null ? null : Number(v) / 1000);
    let rows = D.data.filter((r) => r.freq === f).map((r) => {
      const o = { date: r.date, period: r.period, status: r.status, total: num(r.liab) };
      FPARTS.forEach((p) => { o[p.k] = num(r[p.k]) || 0; });
      return o;
    });
    rows = slice(rows, 'x-flow');
    if (!rows.length) { box.replaceChildren(); return; }
    const H = J.H(box, 320), W = box.clientWidth;
    box.replaceChildren();
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`);
    rows.forEach((r) => {
      let up = 0, dn = 0;
      r.segs = FPARTS.map((p) => { const v = r[p.k]; const s = v >= 0 ? [up, up += v] : [dn, dn += v]; return { ...p, v, y0: s[0], y1: s[1] }; });
      r.hi = up; r.lo = dn;
    });
    const y = d3.scaleLinear([Math.min(0, d3.min(rows, (r) => Math.min(r.lo, r.total))), Math.max(0, d3.max(rows, (r) => Math.max(r.hi, r.total)))], [H - 24, 10]).nice();
    const ticks = y.ticks(6), f1 = d3.format(',.0f');
    const ml = J.textWidth(svg, ticks.map(f1)) + 10;
    svg.append('g').selectAll('line').data(ticks).join('line').attr('x1', ml).attr('x2', W - 8).attr('y1', y).attr('y2', y)
      .attr('stroke', (v) => (v === 0 ? 'var(--ad-axis)' : 'var(--ad-grid)'));
    J.axisStyle(svg.append('g').attr('transform', `translate(${ml - 4},0)`).call(d3.axisLeft(y).tickValues(ticks).tickSize(0).tickFormat(f1)));
    const x = d3.scaleBand(rows.map((r) => r.period), [ml, W - 8]).padding(0.2);
    const yrs = rows.map((r) => r.period.slice(0, 4)), nY = new Set(yrs).size;
    const every = nY > 16 ? 4 : nY > 8 ? 2 : 1;
    const tv = rows.filter((r, i) => (f === 'A' || r.period.endsWith('Q1')) && Number(r.period.slice(0, 4)) % every === 0).map((r) => r.period);
    J.axisStyle(svg.append('g').attr('transform', `translate(0,${H - 20})`)
      .call(d3.axisBottom(x).tickValues(tv).tickSize(0).tickFormat((p) => p.slice(0, 4))));
    svg.append('g').selectAll('g').data(rows).join('g').each(function (r) {
      d3.select(this).selectAll('rect').data(r.segs.filter((s) => s.v)).join('rect')
        .attr('x', x(r.period)).attr('width', x.bandwidth())
        .attr('y', (s) => y(Math.max(s.y0, s.y1))).attr('height', (s) => Math.abs(y(s.y0) - y(s.y1)))
        .attr('fill', (s) => s.color).attr('opacity', r.status ? 0.75 : 1);
    });
    svg.append('path').attr('d', d3.line().defined((r) => r.total != null).x((r) => x(r.period) + x.bandwidth() / 2).y((r) => y(r.total))(rows))
      .attr('fill', 'none').attr('stroke', 'var(--color-fg)').attr('stroke-width', 1.4);
    svg.append('g').selectAll('circle').data(rows.filter((r) => r.total != null)).join('circle')
      .attr('cx', (r) => x(r.period) + x.bandwidth() / 2).attr('cy', (r) => y(r.total)).attr('r', f === 'A' ? 3 : 1.8).attr('fill', 'var(--color-fg)');
    const lg = document.getElementById('x-flow-legend');
    if (lg) {
      lg.replaceChildren();
      [{ name: 'Total portfolio liabilities', color: 'var(--color-fg)' }].concat(FPARTS).forEach((p, i) => {
        const sp = document.createElement('span'), mk = document.createElement('span');
        mk.className = i === 0 ? 'ln' : 'sw'; mk.style.background = p.color; sp.append(mk, document.createTextNode(p.name)); lg.appendChild(sp);
      });
    }
    const card = document.getElementById('x-flow'), tip = J.tip(card), f2 = d3.format('+,.2f');
    svg.append('rect').attr('x', ml).attr('width', W - 8 - ml).attr('height', H).attr('fill', 'transparent')
      .on('mousemove', (ev) => {
        const [mx] = d3.pointer(ev);
        const i = Math.max(0, Math.min(rows.length - 1, Math.floor((mx - ml) / x.step())));
        const r = rows[i];
        const t = (f === 'Q' ? `Q${r.period.slice(-1)} ${r.period.slice(0, 4)}` : r.period) + (r.status ? ` (${r.status})` : '');
        const cr = card.getBoundingClientRect();
        J.showTip(card, tip, t, [['var(--color-fg)', 'Total portfolio liabilities', r.total == null ? '—' : f2(r.total)]]
          .concat(FPARTS.slice().map((p) => [p.color, p.name, f2(r[p.k])])), ev.clientX - cr.left, ev.clientY - cr.top);
      })
      .on('mouseleave', () => { tip.style.display = 'none'; });
  }
  (() => {
    const el = document.getElementById('x-flow-seg'); if (!el) return;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      J.state.xFlow = b.dataset.f;
      el.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      dash.draw('x-flow-chart');
    });
  })();

  // Foreign investors' net share purchases on the Indonesia Stock Exchange (Bank Indonesia SSKI Table 14, from
  // Indonesia Stock Exchange and OJK data), US$ billion (the pipeline's US$ million / 1,000): converted in the pipeline at each month's average rupiah rate
  // (BIS). Monthly, or annual (months added up; before 2021 the annual total at the year's average rate; the year in
  // progress is YTD).
  J.state.xEqf = J.state.xEqf || 'M';
  function eqfChart() {
    const box = document.getElementById('x-eqf-chart');
    const D = dash.data('id_equity_flow');
    if (bad(D)) { J.fail(box); return; }
    if (D.status !== 'ok' || !D.data.length) { box.replaceChildren(); return; }
    const A = J.state.xEqf === 'A';
    let rows = D.data.filter((r) => (r.freq || 'M') === (A ? 'A' : 'M') && r.net_usd !== '' && r.net_usd != null && isFinite(Number(r.net_usd)))
      .map((r) => ({ date: String(r.date).slice(0, 10), v: Number(r.net_usd) / 1000, ytd: r.status === 'YTD' ? r.ytd || 'YTD' : '' }));
    (J.state.annual = J.state.annual || {})['x-eqf'] = A;   // the slider label names years in the annual view
    rows = slice(rows, 'x-eqf');
    if (!rows.length) { box.replaceChildren(); return; }
    const H = J.H(box, 320), W = box.clientWidth, C = '#0C84FF', NAME = 'Net foreign purchases';
    box.replaceChildren();
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`);
    const y = d3.scaleLinear([Math.min(0, d3.min(rows, (r) => r.v)), Math.max(0, d3.max(rows, (r) => r.v))], [H - 24, 10]);
    // monthly view: gridlines every 0.5 (while that gives at most 12), the axis ending on one; otherwise d3's own steps
    const d0 = y.domain(), lo = Math.floor(d0[0] / 0.5) * 0.5, hi = Math.ceil(d0[1] / 0.5) * 0.5, half = !A && (hi - lo) / 0.5 <= 12;
    if (half) y.domain([lo, hi]); else y.nice(6);
    const ticks = half ? d3.range(lo, hi + 0.25, 0.5) : y.ticks(6), f0 = d3.format(',.1f');
    const ml = J.textWidth(svg, ticks.map(f0)) + 10;
    svg.append('g').selectAll('line').data(ticks).join('line').attr('x1', ml).attr('x2', W - 8).attr('y1', y).attr('y2', y)
      .attr('stroke', (v) => (v === 0 ? 'var(--ad-axis)' : 'var(--ad-grid)'));
    J.axisStyle(svg.append('g').attr('transform', `translate(${ml - 4},0)`).call(d3.axisLeft(y).tickValues(ticks).tickSize(0).tickFormat(f0)));
    const x = d3.scaleBand(rows.map((r) => r.date), [ml, W - 8]).padding(A ? 0.3 : 0.15);
    // labels every 1, 2, 5 or 10 years, counted from the first bar shown; the year in progress is "YTD"
    const per = A ? 1 : 12, every = [1, 2, 5, 10].find((n) => x.step() * per * n >= 40) || 10;
    const jan = A || rows[0].date.slice(5, 7) === '01', last = rows[rows.length - 1];
    const lab = (d) => (A && last.ytd && d === last.date ? 'YTD' : jan ? d.slice(0, 4) : `${MON[+d.slice(5, 7) - 1]} ’${d.slice(2, 4)}`);
    let tv = rows.filter((r, i) => i % (per * every) === 0).map((r) => r.date);
    if (A && last.ytd && !tv.includes(last.date)) tv = tv.filter((d, i) => i === 0 || x(last.date) - x(d) >= 36).concat(last.date);
    J.axisStyle(svg.append('g').attr('transform', `translate(0,${H - 20})`).call(d3.axisBottom(x).tickValues(tv).tickSize(0).tickFormat(lab)));
    svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', (r) => x(r.date)).attr('width', x.bandwidth())
      .attr('y', (r) => y(Math.max(0, r.v))).attr('height', (r) => Math.abs(y(r.v) - y(0))).attr('fill', C);
    const lg = document.getElementById('x-eqf-legend');
    if (lg) {
      const sp = document.createElement('span'), mk = document.createElement('span');
      mk.className = 'sw'; mk.style.background = C; sp.append(mk, document.createTextNode(NAME)); lg.replaceChildren(sp);
    }
    const card = document.getElementById('x-eqf'), tip = J.tip(card), f1 = d3.format('+,.2f');
    svg.append('rect').attr('x', ml).attr('width', W - 8 - ml).attr('height', H).attr('fill', 'transparent')
      .on('mousemove', (ev) => {
        const [mx] = d3.pointer(ev);
        const r = rows[Math.max(0, Math.min(rows.length - 1, Math.floor((mx - ml) / x.step())))];
        const t = A ? (r.ytd ? `${r.ytd} ${r.date.slice(0, 4)}` : r.date.slice(0, 4)) : `${MON[+r.date.slice(5, 7) - 1]} ${r.date.slice(0, 4)}`;
        const cr = card.getBoundingClientRect();
        J.showTip(card, tip, t, [[C, NAME, f1(r.v)]], ev.clientX - cr.left, ev.clientY - cr.top);
      })
      .on('mouseleave', () => { tip.style.display = 'none'; });
  }
  (() => {
    const el = document.getElementById('x-eqf-seg'); if (!el) return;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      J.state.xEqf = b.dataset.f;
      el.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      dash.draw('x-eqf-chart');
    });
  })();

  J.drawing('x-eqf-chart', eqfChart);
  J.drawing('x-daily-chart', dailyChart);
  J.drawing('x-monthly-chart', monthlyChart);
  J.drawing('x-epi-chart', () => episodeChart('x-epi', 'id_fx_daily', 'usd_idr', EPIS, (v) => `Rp${fmt(v)}`, 'Index, start = 100 (higher = weaker rupiah)'));
  J.drawing('x-jcid-chart', jciDailyChart);
  J.drawing('x-jci-chart', jciChart);
  J.drawing('x-jepi-chart', jciEpiChart);
  J.drawing('x-flow-chart', flowChart);
  J.drawing('x-sbn-chart', sbnChart);
  J.redrawFinancial = () => J.redrawPage('financial');
})();
