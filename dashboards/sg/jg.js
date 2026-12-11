// SHARED FILE: dashboards/_shared/jg.js. Do not edit a country's copy; edit this file and run page_sync. Taken from dashboards/id/jg.js at 355308fd.
// Indonesia dashboard: shared toolkit (window.JG) and start-up code, moved out of index.html on 11 Dec 2026 to free
// room in the page file (256 KB limit). Loaded first, before the tab scripts, in the same order as before.
const num = (v) => (v === '' || v == null ? null : Number(v));

window.JG = {
  state: {},
  num,
  // The element being drawn: tooltips go inside it, so every write stays inside a drawing.
  cur: null,
  drawing(name, fn) {
    dash.draw(name, (el) => { const prev = JG.cur; JG.cur = el; try { fn(el); } finally { JG.cur = prev; } });
  },
  // Rerun every drawing on one page (a tab's section).
  redrawPage(id) {
    const pg = document.getElementById(id); if (!pg) return;
    new Set(Array.from(pg.querySelectorAll('[data-draw]')).map((e) => e.getAttribute('data-draw'))).forEach((n) => dash.draw(n));
  },
  // A start date set by a chart's code (annual charts start at the first year), kept here rather than on the card.
  startAt: {},
  startOver: {},   // opening window set by a script (a toggle), in place of the card's data-start
  qLabel(d) {
    const m = Number(d.slice(5, 7));
    return ({ 1: 'Jan–Mar', 4: 'Apr–Jun', 7: 'Jul–Sep', 10: 'Oct–Dec' })[m] + ' ' + d.slice(0, 4);
  },
  date(d) { return new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, 1)); },
  f1(v) { return v == null || Number.isNaN(v) ? '' : v.toFixed(1); },
  fail(el) {
    el.replaceChildren();
    const d = document.createElement('div'); d.className = 'jg-fail'; d.textContent = 'Failed to load'; el.appendChild(d);
  },
  // Period per chart: number of points to show (0 = all), set by each chart's own buttons.
  period: {},
  periodOf(id, def) { return id in this.period ? this.period[id] : def; },
  window(rows, id) { const n = this.periodOf(id, 40); return n ? rows.slice(-n) : rows; },
  // Range slider per chart: the selected share of the chart's full date range, [from, to] in 0..1.
  range: {},
  // Charts open from this month until the reader moves the slider.
  defStart: '2016-01-01',
  slice(rows, id) {
    if (!rows.length) return rows;
    const n = rows.length - 1;
    let lo, hi;
    if (this.range[id]) [lo, hi] = this.range[id];
    else {
      const cd = document.getElementById(id), st = this.startOver[id] || (cd && cd.dataset.start) || this.startAt[id] || this.defStart;
      const k = rows.findIndex((r) => r.date >= st);
      lo = n > 0 && k > 0 ? k / n : 0; hi = 1;
      const card = document.getElementById(id), sl = card && card._slider;
      if (sl) { sl.a.value = Math.round(lo * 1000); sl.sel.style.left = `${lo * 100}%`; sl.sel.style.right = '0%'; }
    }
    const i0 = Math.round(lo * n), i1 = Math.max(i0, Math.round(hi * n));
    const out = rows.slice(i0, i1 + 1);
    const card = document.getElementById(id), lbl = card && card.querySelector('.ad-slider-lbl');
    if (lbl && out.length) {
      const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const q = (card.closest('.jg-page') && card.closest('.jg-page').id === 'gdp') || card.dataset.freq === 'Q';
      const yr = card.dataset.freq === 'A' || !!(this.state.annual && this.state.annual[id]);
      const f = (d) => (yr ? d.slice(0, 4) : q ? `Q${Math.floor((Number(d.slice(5, 7)) - 1) / 3) + 1} ${d.slice(0, 4)}` : MON[Number(d.slice(5, 7)) - 1] + ' ' + d.slice(0, 4));
      lbl.textContent = `${f(out[0].date)} to ${f(out[out.length - 1].date)}`;
    }
    return out;
  },
  bindSliders() {
    document.querySelectorAll('.jg-card').forEach((card) => {
      const wrap = card.querySelector(':scope > .ad-slider'); if (!wrap || !card.id) return;
      const page = card.closest('.jg-page'); const p = page ? page.id : 'inflation';
      const sel = wrap.querySelector('.ad-slider-sel'), ins = wrap.querySelectorAll('input[type=range]');
      if (!sel || ins.length < 2) return;
      const [a, b] = ins;
      let raf = 0;
      const upd = (moved) => {
        let lo = Number(a.value), hi = Number(b.value);
        if (hi - lo < 20) { if (moved === a) { lo = hi - 20; a.value = lo; } else { hi = lo + 20; b.value = hi; } }
        sel.style.left = `${lo / 10}%`; sel.style.right = `${100 - hi / 10}%`;
        JG.range[card.id] = [lo / 1000, hi / 1000];
        cancelAnimationFrame(raf); raf = requestAnimationFrame(() => JG.redrawPage(p));
      };
      a.addEventListener('input', () => upd(a)); b.addEventListener('input', () => upd(b));
      card._slider = { a, b, sel };
    });
  },
  // Measure text widths so margins fit the labels actually drawn.
  textWidth(svg, labels) {
    const g = svg.append('g').attr('opacity', 0);
    let w = 0;
    labels.forEach((t) => { const n = g.append('text').attr('font-size', 12).text(t).node(); w = Math.max(w, n.getComputedTextLength()); });
    g.remove();
    return w;
  },
  yearTicks(dates, width) {
    const years = Array.from(new Set(dates.map((d) => d.slice(0, 4))));
    const room = Math.max(1, Math.floor(width / 48));
    const step = [1, 2, 4, 5, 10].find((s) => years.length / s <= room) || 10;
    return dates.filter((d) => d.slice(5, 7) === '01' && Number(d.slice(0, 4)) % step === 0);
  },
  // Chart height: the PNG export's override, 440px when the card is expanded, else the chart's own default.
  H(box, def) {
    if (box && box.dataset.h) return Number(box.dataset.h);
    const card = box && box.closest('.jg-card');
    return card && card.classList.contains('ad-expanded') ? 440 : def;
  },
  tip(card) {
    // inside the element being drawn (or the card's tooltip box, for a table's rows), never the card itself
    let host = JG.cur && card.contains(JG.cur) ? JG.cur : null;
    if (host && /^(TBODY|THEAD|TABLE|TR)$/.test(host.tagName)) host = null;
    if (!host) host = card.querySelector(':scope > .jg-tiphost') || card.querySelector('.jg-chart');
    let t = host.querySelector(':scope > .jg-tip');
    if (!t) { t = document.createElement('div'); t.className = 'jg-tip'; host.appendChild(t); }
    return t;
  },
  showTip(card, tip, title, lines, px, py) {
    tip.replaceChildren();
    if (title) { const h = document.createElement('div'); h.className = 't'; h.textContent = title; tip.appendChild(h); }
    lines.forEach(([color, name, value]) => {
      const r = document.createElement('div'); r.className = 'r';
      const k = document.createElement('span'); k.className = 'k';
      if (color) { const i = document.createElement('i'); i.style.background = color; k.appendChild(i); }
      const s = document.createElement('span'); s.textContent = name; k.appendChild(s);
      const v = document.createElement('span'); v.textContent = value;
      r.append(k, v); tip.appendChild(r);
    });
    tip.style.display = 'block';
    // px, py are relative to the card; the tooltip sits in its own box inside it
    const host = tip.parentElement, hb = host.getBoundingClientRect(), cb = card.getBoundingClientRect();
    const ox = hb.left - cb.left, oy = hb.top - cb.top;
    const cw = card.clientWidth, tw = tip.offsetWidth;
    let left = px + 14; if (left + tw > cw - 8) left = px - tw - 14; if (left < 8) left = 8;
    tip.style.left = (left - ox) + 'px'; tip.style.top = (Math.max(8, py - 10) - oy) + 'px';
  },
  // Asia Decoded palette; the two dark greys lighten on a dark background.
  PAL: [1, 2, 3, 4, 5, 6, 7, 8].map((i) => `var(--ad-c${i})`),
  theme() {
    const root = document.querySelector('#dash-root .jg') || document.querySelector('.jg');
    if (!root) return;
    const bg = getComputedStyle(root).getPropertyValue('--color-bg').trim() || getComputedStyle(document.body).backgroundColor;
    const keepColor = root.style.color; root.style.color = bg;
    const col = getComputedStyle(root).color; root.style.color = keepColor;
    const n = (col.match(/[\d.]+%?/g) || ['255', '255', '255']);
    let dark;
    if (/^(ok)?l(ab|ch)/.test(col)) { let L = parseFloat(n[0]); if (n[0].endsWith('%') || L > 1) L /= 100; dark = L < 0.5; }
    else { const v = n.map(parseFloat); dark = (0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]) < 128; }
    const v = { '--ad-c1': '#0C84FF', '--ad-c2': '#BD1B21', '--ad-c3': '#EE6631', '--ad-c4': dark ? '#ADB5BD' : '#495057',
      '--ad-c5': '#FFC000', '--ad-c6': '#92D050', '--ad-c7': '#954F72', '--ad-c8': dark ? '#8496B0' : '#44546A',
      '--ad-ink': dark ? 'var(--color-fg-muted)' : '#495057', '--ad-grid': dark ? 'var(--cds-chart-grid)' : '#D9D9D9',
      '--ad-axis': dark ? 'var(--cds-chart-axis)' : '#A6A6A6' };
    Object.entries(v).forEach(([k, x]) => root.style.setProperty(k, x));
  },
  axisStyle(g) {
    g.attr('font-size', null).attr('font-family', null);
    g.selectAll('text').attr('fill', 'var(--ad-ink)').attr('font-size', 12);
    g.selectAll('line').attr('stroke', 'var(--ad-axis)');
    g.select('.domain').remove();
  },
};

(() => {
  const J = window.JG;
  J.theme();
  J.bindSliders();
  dash.onData(() => J.theme());
  // Elements another drawing writes into (legends, slider labels): nothing of their own to draw.
  dash.draw('sink', () => {});
  // Release labels ("Q3 2026"), wherever a page names its data's latest period.
  J.drawing('rel', (s) => {
    const R = dash.data(s.dataset.source);
    if (R.status === 'ok' && R.data.length) { s.classList.remove('dash-skeleton'); s.textContent = R.data[0].label; }
    else if (R.status !== 'loading') { s.classList.remove('dash-skeleton'); s.textContent = ''; }
    else s.textContent = '—';
  });
  // Tabs: one page shown at a time; a page's drawings run when it is shown.
  const tabs = document.querySelectorAll('.jg-tabs [data-tab]');
  const show = (id) => {
    if (!document.getElementById(id)) return;
    tabs.forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === id)));
    document.querySelectorAll('.jg-page').forEach((p) => { p.hidden = p.id !== id; });
    dash.setLink(id);
  };
  J.show = show;
  tabs.forEach((b) => b.addEventListener('click', () => show(b.dataset.tab)));
  const linked = location.hash.slice(1);
  if (['gdp', 'alt', 'momentum', 'inflation', 'fiscal', 'external', 'trade', 'financial', 'socio', 'methodology'].includes(linked)) show(linked);
})();
