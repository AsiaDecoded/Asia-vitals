// Socioeconomic tab. Chart 1: BPS poverty line (garis kemiskinan), rupiah per person per month, as published
// (pipeline source id_poverty_bps): urban and rural from 1976, national (urban + rural) where BPS's poverty press
// releases state it. Shown in Rp thousand on a log scale. Nothing is calculated. BPS revised the standard in
// December 1998 and recalculated 1996, so 1996 has two readings and each line restarts there.
(() => {
  const J = window.JG;
  const bad = (D) => D.status === 'error' || D.status === 'connect' || D.status === 'declined';
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const ink = (svg) => svg.selectAll('text').each(function () {
    const t = d3.select(this);
    t.attr('fill', null).style('fill', '#495057');
    t.style('font-size', 'var(--cds-font-size-caption)').style('font-family', 'Arial, var(--font-anthropic-sans), sans-serif');
  });
  const SERIES = [
    { key: 'national', name: 'National', color: '#1A2564' },
    { key: 'urban', name: 'Urban', color: '#EE7008' },
    { key: 'rural', name: 'Rural', color: '#0C84FF' },
  ];
  const UNIT = 'Rp ’000 per person per month, log scale';
  const fmt = d3.format(',.1f');
  J.state.povOff = J.state.povOff || {};

  function povChart() {
    const id = 's-pov';
    const box = document.getElementById(`${id}-chart`);
    if (!box) return;
    const D = dash.data('id_poverty_line');
    if (bad(D)) { box.replaceChildren(); return; }
    if (D.status !== 'ok') return;
    const off = J.state.povOff;
    const dt = (d) => new Date(d + 'T00:00:00Z');
    // one run of readings per standard, so the lines break at 1996
    const all = D.data.map((r) => ({ date: String(r.date).slice(0, 10), std: r.standard, national: J.num(r.national), urban: J.num(r.urban), rural: J.num(r.rural) }))
      .filter((r) => r.date).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.std === 'old' ? -1 : 1));
    const dates = Array.from(new Set(all.map((r) => r.date))).map((date) => ({ date }));
    const win = J.slice(dates, id);
    const lg = document.getElementById(`${id}-legend`);
    if (lg) {
      lg.replaceChildren();
      SERIES.forEach((c) => {
        const on = !off[c.key];
        const b = document.createElement('button'); b.type = 'button'; b.className = 'ad-chk'; b.setAttribute('aria-pressed', String(on));
        b.innerHTML = `<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><rect x="0.5" y="0.5" width="11" height="11" fill="none" stroke="#495057"/>${on ? '<path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="#495057" stroke-width="1.4"/>' : ''}</svg><span class="ad-dot" style="background:${c.color}"></span>`;
        b.append(document.createTextNode(c.name));
        b.addEventListener('click', () => { off[c.key] = on; dash.draw(`${id}-chart`); });
        lg.appendChild(b);
      });
    }
    box.replaceChildren();
    if (!win.length) return;
    const d0 = win[0].date, d1 = win[win.length - 1].date;
    const rows = all.filter((r) => r.date >= d0 && r.date <= d1);
    const ser = SERIES.filter((c) => !off[c.key]).map((c) => ({ ...c,
      runs: ['old', 'new'].map((s) => rows.filter((r) => r.std === s && r[c.key] != null && r[c.key] > 0).map((r) => ({ date: r.date, v: r[c.key] / 1000 }))).filter((p) => p.length) }))
      .filter((c) => c.runs.length);
    if (!ser.length) return;
    const W = box.clientWidth, H = J.H(box, 340), m = { t: 28, r: 18, b: 26, l: 40 };
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('class', 'ad-chart');
    // readings fall in February, March, September or December: open the axis on 1 January so it starts with a year label
    const t0 = new Date(Date.UTC(dt(d0).getUTCFullYear(), 0, 1)), t1 = dt(d1) > t0 ? dt(d1) : new Date(+t0 + 3.156e10);
    const x = d3.scaleUtc([t0, t1], [m.l, W - m.r]);
    const vals = ser.flatMap((c) => c.runs.flatMap((p) => p.map((r) => r.v)));
    const lo = d3.min(vals), hi = d3.max(vals);
    const steps = d3.range(-1, 6).flatMap((e) => [1, 2, 5].map((k) => +(k * 10 ** e).toPrecision(1)));
    let i0 = 0; while (i0 < steps.length - 1 && steps[i0 + 1] <= lo) i0 += 1;
    let i1 = steps.length - 1; while (i1 > 0 && steps[i1 - 1] >= hi) i1 -= 1;
    if (i1 <= i0) i1 = Math.min(steps.length - 1, i0 + 1);
    const ticks = steps.slice(i0, i1 + 1);
    const y = d3.scaleLog([ticks[0], ticks[ticks.length - 1]], [H - m.b, m.t]);
    svg.append('g').selectAll('line').data(ticks).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y).attr('y2', y).attr('stroke', 'var(--ad-grid)');
    const ya = svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).tickValues(ticks).tickSize(0).tickPadding(8).tickFormat((v) => (v >= 1 ? d3.format(',')(v) : String(v))));
    ya.attr('font-size', null).attr('font-family', null); ya.select('.domain').attr('stroke', '#495057');
    svg.append('text').attr('x', 0).attr('y', m.t - 14).text(UNIT);
    const y0 = t0.getUTCFullYear(), y1 = t1.getUTCFullYear();
    const pxYear = (W - m.l - m.r) / Math.max(1, (t1 - t0) / 3.156e10), step = [1, 2, 5, 10].find((k) => k * pxYear >= 40) || 10;
    const xa = svg.append('g').attr('transform', `translate(0,${H - m.b})`);
    xa.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('stroke', '#495057');
    d3.range(y0, y1 + 1).forEach((yy) => {
      const px = x(Date.UTC(yy, 0, 1)), major = (yy - y0) % step === 0;
      xa.append('line').attr('x1', px).attr('x2', px).attr('y2', major ? 5 : 2.5).attr('stroke', '#495057');
      if (major) xa.append('text').attr('x', px).attr('y', 17).attr('text-anchor', 'middle').text(yy);
    });
    const line = d3.line().x((r) => x(dt(r.date))).y((r) => y(r.v));
    ser.slice().reverse().forEach((c) => {
      c.runs.forEach((p) => {
        if (p.length > 1) svg.append('path').attr('d', line(p)).attr('fill', 'none').attr('stroke', c.color).attr('stroke-width', 2).attr('stroke-linejoin', 'round');
        if (p.length === 1) svg.append('circle').attr('cx', x(dt(p[0].date))).attr('cy', y(p[0].v)).attr('r', 2.5).attr('fill', c.color);
      });
    });
    ink(svg);
    const card = document.getElementById(id), tip = J.tip(card);
    const rule = svg.append('line').attr('y1', m.t).attr('y2', H - m.b).attr('stroke', '#495057').attr('stroke-dasharray', '3 3').attr('display', 'none');
    const pts = ser.flatMap((c) => c.runs.flatMap((p) => p.map((r) => ({ c, r, px: x(dt(r.date)), py: y(r.v) }))));
    svg.append('rect').attr('x', m.l).attr('width', W - m.l - m.r).attr('height', H).attr('fill', 'transparent')
      .on('mousemove', (ev) => {
        const [mx, my] = d3.pointer(ev);
        if (!pts.length) return;
        // the reading nearest the pointer in time, then the series nearest in height
        const near = pts.reduce((a, b) => (Math.abs(b.px - mx) < Math.abs(a.px - mx) ? b : a));
        const hit = pts.filter((p) => p.r.date === near.r.date).sort((a, b) => Math.abs(a.py - my) - Math.abs(b.py - my))[0];
        rule.attr('display', null).attr('x1', hit.px).attr('x2', hit.px);
        const cr = card.getBoundingClientRect(), k = hit.r.date;
        J.showTip(card, tip, `${MON[+k.slice(5, 7) - 1]} ${k.slice(0, 4)}`, [[hit.c.color, `${hit.c.name}: `, fmt(hit.r.v)]], ev.clientX - cr.left, ev.clientY - cr.top);
      })
      .on('mouseleave', () => { rule.attr('display', 'none'); tip.style.display = 'none'; });
  }

  J.drawing('s-pov-chart', povChart);
  J.redrawSocio = () => J.redrawPage('socio');
})();
