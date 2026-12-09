// Socioeconomic tab. Chart 1: India's poverty lines, rupees per person per month, rural or urban, by expert group,
// as published, with two later price updates by others (hand-entered file data/in/poverty/in_poverty_line.csv).
// Log scale. Nothing is calculated. Each update line is drawn from its expert group's 2011-12 value.
(() => {
  const J = window.JG;
  const failed = (s) => s === 'error' || s === 'connect' || s === 'declined';
  const SERIES = [
    { key: 'lak', name: 'Lakdawala', color: '#495057', row: 0 },
    { key: 'ten', name: 'Tendulkar', color: '#1A2564', row: 0 },
    { key: 'ran', name: 'Rangarajan', color: '#BD1B21', row: 0 },
    { key: 'sbi', name: 'Tendulkar (SBI)', color: '#0C84FF', row: 1, from: 'ten' },
    { key: 'rd', name: 'Rangarajan (Rangarajan-Dev)', color: '#F1A9A0', row: 1, from: 'ran' },
  ];
  const UNIT = 'Rs per person per month, log scale';
  const fmt = d3.format(',.0f');
  const id = 's-pov';
  let area = 'rural';
  const off = {};

  function legend() {
    const lg = document.getElementById(`${id}-legend`); if (!lg) return;
    lg.querySelectorAll('.s-lrow').forEach((rowEl, i) => {
      rowEl.querySelectorAll('button').forEach((b) => b.remove());
      SERIES.filter((c) => c.row === i).forEach((c) => {
        const on = !off[c.key];
        const b = document.createElement('button'); b.type = 'button'; b.className = 's-chk'; b.setAttribute('aria-pressed', String(on));
        b.innerHTML = `<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><rect x="0.5" y="0.5" width="11" height="11" fill="none" stroke="#495057"/>${on ? '<path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="#495057" stroke-width="1.4"/>' : ''}</svg><span class="s-dot" style="background:${c.color}"></span>`;
        b.append(document.createTextNode(c.name));
        b.addEventListener('click', () => { off[c.key] = on; J.redrawSocio(); });
        rowEl.appendChild(b);
      });
    });
  }

  J.redrawSocio = () => {
    const page = document.getElementById('socio'); if (!page || page.hidden) return;
    const box = document.getElementById(`${id}-chart`); if (!box) return;
    const D = dash.data('in_poverty_line');
    if (failed(D.status)) { box.classList.remove('dash-skeleton'); J.fail(box); return; }
    if (D.status !== 'ok') { if (!box.firstChild) box.classList.add('dash-skeleton'); return; }
    box.classList.remove('dash-skeleton');
    legend();
    const all = D.data.map((r) => ({ key: r.series, yr: Number(r.start_year), label: String(r.year), v: J.num(r[area]) })).filter((r) => r.yr && r.v > 0);
    const years = Array.from(new Set(all.map((r) => r.yr))).sort((a, b) => a - b).map((y) => ({ date: `${y}-01-01`, y }));
    const win = J.slice(years, id);
    box.replaceChildren();
    if (!win.length) return;
    const y0 = win[0].y, y1 = Math.max(win[win.length - 1].y, y0 + 1);
    const lbl = document.getElementById(id).querySelector('.ad-slider-lbl');
    const lab = (y) => (all.find((r) => r.yr === y) || {}).label || String(y);
    if (lbl) lbl.textContent = `${lab(win[0].y)} to ${lab(win[win.length - 1].y)}`;
    const ser = SERIES.filter((c) => !off[c.key]).map((c) => {
      let pts = all.filter((r) => r.key === c.key);
      // an update line starts at its expert group's 2011-12 value
      if (c.from && pts.length) { const a = all.filter((r) => r.key === c.from).sort((p, q) => q.yr - p.yr)[0]; if (a) pts = [{ ...a, anchor: true }].concat(pts); }
      return { ...c, pts: pts.sort((p, q) => p.yr - q.yr) };
    }).filter((c) => c.pts.some((p) => p.yr >= y0 && p.yr <= y1));
    if (!ser.length) return;
    const card = document.getElementById(id);
    const W = box.clientWidth, H = box.dataset.h ? Number(box.dataset.h) : (card.classList.contains('ad-expanded') ? 440 : 340), m = { t: 28, r: 18, b: 26, l: 40 };
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('class', 's-chart');
    const x = d3.scaleLinear([y0, y1], [m.l, W - m.r]);
    const vals = ser.flatMap((c) => c.pts.filter((p) => p.yr >= y0 && p.yr <= y1).map((p) => p.v));
    const lo = d3.min(vals), hi = d3.max(vals);
    const steps = d3.range(0, 6).flatMap((e) => [1, 2, 5].map((k) => k * 10 ** e));
    let i0 = 0; while (i0 < steps.length - 1 && steps[i0 + 1] <= lo) i0 += 1;
    let i1 = steps.length - 1; while (i1 > 0 && steps[i1 - 1] >= hi) i1 -= 1;
    if (i1 <= i0) i1 = Math.min(steps.length - 1, i0 + 1);
    const ticks = steps.slice(i0, i1 + 1);
    const y = d3.scaleLog([ticks[0], ticks[ticks.length - 1]], [H - m.b, m.t]);
    const clip = `s-clip-${Math.round(W)}-${H}`;
    svg.append('clipPath').attr('id', clip).append('rect').attr('x', m.l).attr('y', m.t - 4).attr('width', W - m.l - m.r).attr('height', H - m.t - m.b + 8);
    svg.append('g').selectAll('line').data(ticks).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y).attr('y2', y).attr('stroke', 'var(--ad-grid)');
    ticks.forEach((t) => svg.append('text').attr('x', m.l - 8).attr('y', y(t)).attr('dy', '0.32em').attr('text-anchor', 'end').text(d3.format(',')(t)));
    svg.append('line').attr('x1', m.l).attr('x2', m.l).attr('y1', m.t).attr('y2', H - m.b).attr('stroke', '#495057');
    svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', H - m.b).attr('y2', H - m.b).attr('stroke', '#495057');
    svg.append('text').attr('x', 0).attr('y', m.t - 10).text(UNIT);
    const px = (W - m.l - m.r) / (y1 - y0), step = [1, 2, 5, 10].find((k) => k * px >= 40) || 10;
    d3.range(y0, y1 + 1).forEach((yy) => {
      const major = (yy - y0) % step === 0, xx = x(yy);
      svg.append('line').attr('x1', xx).attr('x2', xx).attr('y1', H - m.b).attr('y2', H - m.b + (major ? 5 : 2.5)).attr('stroke', '#495057');
      if (major) svg.append('text').attr('x', xx).attr('y', H - m.b + 19).attr('text-anchor', 'middle').text(yy);
    });
    const line = d3.line().x((p) => x(p.yr)).y((p) => y(p.v));
    const hits = [];
    ser.slice().reverse().forEach((c) => {
      if (c.pts.length > 1) svg.append('path').attr('d', line(c.pts)).attr('fill', 'none').attr('stroke', c.color).attr('stroke-width', 2).attr('stroke-linejoin', 'round').attr('clip-path', `url(#${clip})`);
      c.pts.filter((p) => !p.anchor && p.yr >= y0 && p.yr <= y1).forEach((p) => {
        svg.append('circle').attr('cx', x(p.yr)).attr('cy', y(p.v)).attr('r', 2.5).attr('fill', c.color);
        hits.push({ c, p, px: x(p.yr), py: y(p.v) });
      });
    });
    const tip = J.tip(card);
    const rule = svg.append('line').attr('y1', m.t).attr('y2', H - m.b).attr('stroke', '#495057').attr('stroke-dasharray', '3 3').attr('display', 'none');
    svg.append('rect').attr('x', m.l).attr('width', W - m.l - m.r).attr('height', H).attr('fill', 'transparent')
      .on('mousemove', (ev) => {
        if (!hits.length) return;
        const [mx, my] = d3.pointer(ev);
        const near = hits.reduce((a, b) => (Math.abs(b.px - mx) < Math.abs(a.px - mx) ? b : a));
        const hit = hits.filter((h) => h.p.yr === near.p.yr).sort((a, b) => Math.abs(a.py - my) - Math.abs(b.py - my))[0];
        rule.attr('display', null).attr('x1', hit.px).attr('x2', hit.px);
        const cr = card.getBoundingClientRect();
        J.showTip(card, tip, hit.p.label, [[hit.c.color, `${hit.c.name}: `, fmt(hit.p.v)]], ev.clientX - cr.left, ev.clientY - cr.top);
      })
      .on('mouseleave', () => { rule.attr('display', 'none'); tip.style.display = 'none'; });
  };

  const seg = document.getElementById(`${id}-seg`);
  if (seg) seg.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    area = b.dataset.v;
    seg.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    J.redrawSocio();
  });
  // the page's sliders are added before this script runs; this card's slider redraws this chart
  const card0 = document.getElementById(id);
  if (card0) card0.querySelectorAll('.ad-slider input[type=range]').forEach((i) => i.addEventListener('input', () => requestAnimationFrame(J.redrawSocio)));
  const tab = document.querySelector('.jg-tabs [data-tab="socio"]');
  if (tab) tab.addEventListener('click', () => requestAnimationFrame(J.redrawSocio));
  let raf = 0;
  window.addEventListener('resize', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(J.redrawSocio); });
  dash.onData(() => J.redrawSocio());
  if (location.hash.slice(1) === 'socio' && J.show) J.show('socio');
})();
