// Singapore page only (14 Dec 2026, her request "make legends editable by pencil"): the chart legends are in index.html.
// Each card with a tick-box legend has <div class="jg-legend sg-lg" id="<card>-lg"> holding one item per series it can
// show: <button class="ad-chk" data-k="series key" data-n="the name the chart script gives it"> with the name in
// <span class="sg-nm">. The pencil edits that name; the chart, its tooltip and the PNG then use the edited name.
// This wraps J.chart and J.legend (shared frame.js): series found in the card's legend are drawn by it (shown, ticked,
// coloured and ordered here, only class/style/hidden/aria-pressed change), the rest by the shared legend in
// <card>-legend (hidden while empty). Clicking an item ticks the series on or off as before.
(() => {
  const J = window.JG; if (!J || !J.chart) return;
  const state = new WeakMap(), bound = new WeakSet();
  function apply(id, series, off, draw, plain) {
    const lg = document.getElementById(`${id}-lg`);
    if (!lg) return null;
    const items = Array.from(lg.querySelectorAll(':scope > [data-k]'));
    const used = new Map(), rest = [];
    series.forEach((s, i) => {
      if (s.nolegend) return;
      const it = items.find((b) => !used.has(b) && b.dataset.k === String(s.key) && b.dataset.n === s.name);
      if (!it) { rest.push(s); return; }
      used.set(it, { i, s });
      const nm = it.querySelector('.sg-nm'), t = nm ? nm.textContent.trim() : '';
      if (t) s.name = t;
      s.nolegend = true;
    });
    items.forEach((b) => {
      const u = used.get(b), on = !!u, pressed = on && !(off && off[b.dataset.k]);
      if (b.hidden !== !on) b.hidden = !on;
      b.style.order = on ? String(u.i) : '';
      if (!plain) b.setAttribute('aria-pressed', String(pressed));
      const tk = b.querySelector('.sg-tick'); if (tk) tk.style.display = pressed ? '' : 'none';
      const dot = b.querySelector('.ad-dot, .dot'); if (on && dot) dot.style.background = u.s.color;
    });
    state.set(lg, { off, draw });
    if (!plain && !bound.has(lg)) {
      bound.add(lg);
      lg.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-k]'); const st = state.get(lg);
        if (!b || !st || !st.off) return;
        st.off[b.dataset.k] = !st.off[b.dataset.k];
        dash.draw(st.draw);
      });
    }
    const sink = document.getElementById(`${id}-legend`); if (sink && sink.hidden !== (rest.length === 0)) sink.hidden = rest.length === 0;
    return rest;
  }
  const chart = J.chart;
  J.chart = (id, o) => {
    if (o.plain) apply(id, o.series, null, `${id}-chart`, true);      // a colour key, no tick boxes
    else apply(id, o.series, J.state.extOff[o.off || id] || (J.state.extOff[o.off || id] = {}), `${id}-chart`, false);
    return chart(id, o);
  };
  const legend = J.legend;
  J.legend = (id, series, off, draw, groups, plain) => {
    const copy = series.map((s) => ({ ...s }));
    const rest = apply(id, copy, off, draw, !!plain);
    return legend(id, rest == null ? series : rest, off, draw, groups, plain);
  };
})();
