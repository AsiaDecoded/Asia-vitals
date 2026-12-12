// South Korea page: page-level drawings outside the GDP (gdp.js) and Inflation (cpi.js) tabs. Shared code (jg.js, frame.js,
// sparktable.js, export.js, style.css) is synced from dashboards/_shared/ and must not be edited here.

// Financial tab: won per US dollar, daily (BIS bilateral exchange rates, WS_XRU, from national sources), as published.
(() => {
  const J = window.JG;
  const bad = (D) => D.status === 'error' || D.status === 'connect' || D.status === 'declined';
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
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

  function hover(box, f, rows, H, title, lines) {
    const tip = J.tip(box);
    const rule = f.svg.append('line').attr('y1', 10).attr('y2', H - 24).attr('stroke', 'var(--color-fg)').attr('opacity', 0.25).attr('display', 'none');
    const bis = d3.bisector((r) => r.t).center;
    f.svg.append('rect').attr('x', f.ml).attr('width', f.W - f.ml).attr('height', H).attr('fill', 'transparent')
      .on('mousemove', (ev) => {
        const [mx] = d3.pointer(ev);
        const r = rows[bis(rows, f.x.invert(mx))]; if (!r) return;
        rule.attr('display', null).attr('x1', f.x(r.t)).attr('x2', f.x(r.t));
        const br = box.getBoundingClientRect();
        J.showTip(box, tip, title(r), lines(r), ev.clientX - br.left, ev.clientY - br.top);
      })
      .on('mouseleave', () => { rule.attr('display', 'none'); tip.style.display = 'none'; });
  }

  J.drawing('fx-daily', (box) => {
    const D = dash.data('kr_fx_daily');
    if (bad(D)) { J.fail(box); return; }
    if (D.status !== 'ok' || !D.data.length) { box.replaceChildren(); return; }
    let rows = D.data.map((r) => ({ date: r.date, v: Number(r.rate) })).filter((r) => r.v > 0)
      .sort((a, b) => (a.date < b.date ? -1 : 1));
    if (!J.range['fx-daily']) J.range['fx-daily'] = [0, 1];  // full history until the reader moves the slider
    rows = J.slice(rows, 'fx-daily');
    if (!rows.length) { box.replaceChildren(); return; }
    rows.forEach((r) => { r.t = dt(r.date); });
    const H = 300;
    const f = frame(box, 0, d3.max(rows, (r) => r.v), H, rows[0].date, rows[rows.length - 1].date);
    f.svg.append('path').attr('d', d3.line().x((r) => f.x(r.t)).y((r) => f.y(r.v))(rows))
      .attr('fill', 'none').attr('stroke', '#BD1B21').attr('stroke-width', 1.4);
    hover(box, f, rows, H, (r) => `${Number(r.date.slice(8, 10))} ${MON[Number(r.date.slice(5, 7)) - 1]} ${r.date.slice(0, 4)}`,
      (r) => [['#BD1B21', 'Won per US$', d3.format(',.2f')(r.v)]]);
  });
})();
