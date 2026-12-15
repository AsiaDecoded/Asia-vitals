// Singapore page: State of the economy tab. Shared code (jg.js, frame.js, sparktable.js, export.js, style.css) is synced
// from dashboards/_shared/ and must not be edited here. Other tabs: gdp.js, cpi.js (inflation and financial).
(() => {
  const J = window.JG;
  // sticky title and tabs (her request, 15 Dec 2026): give the bar the page's own background, which the viewer sets on
  // <body> (light or dark), so content scrolling under it is hidden; only the style attribute changes
  const bar = document.querySelector('.sg-sticky');
  const paint = () => {
    if (!bar) return;
    let e = bar.parentElement, bg = '';
    while (e) { const c = getComputedStyle(e).backgroundColor; if (c && c !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(c)) { bg = c; break; } e = e.parentElement; }
    bar.style.background = bg || '';
  };
  paint();
  window.addEventListener('load', paint);
  if (window.matchMedia) window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paint);
  new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class', 'style'] });

  // macro indicators table: rows are in index.html (data-k = indicator in sg_macro)
  J.drawing('m-macro-table', () => J.sparkTable('m-macro', 'sg_macro'));

  // Sectors by employment growth (Labour tab; her requests, 15 Dec 2026). Rows are in index.html, one per sector in rank
  // order; this fills the empty cells, including the rank. Calculated here: average annual employment
  // growth from the base year (the ranking), real GVA growth y/y (settings.js 'm-sector'), employment growth y/y, real wage growth (MOM's nominal total
  // wage change deflated by the annual average CPI). Productivity growth is as published.
  const NAVY = '#1A2564', RED = '#BD1B21', GREY = '#ADB5BD';
  const MEAS = { e: 'employment growth', ek: 'jobs added', w: 'real wage growth', p: 'productivity growth', g: 'real GVA growth' };
  const SVG = 'http://www.w3.org/2000/svg';
  const mk = (tag, attrs) => { const n = document.createElementNS(SVG, tag); Object.entries(attrs).forEach(([a, v]) => n.setAttribute(a, v)); return n; };
  const fmtK = (v) => `${v > 0 ? '+' : ''}${(Math.round(v * 10) / 10).toFixed(1)}k`;
  const fmt = (v) => { const t = (Math.round(v * 10) / 10).toFixed(1); return t === '-0.0' ? '0.0' : t; };
  const LAB = () => J.memo('sg_labour', (d) => {            // {sector|part|measure: Map(year -> value)}
    const o = {};
    d.forEach((r) => { const v = J.num(r.value); if (v == null) return; const k = `${r.sector}|${r.part || ''}|${r.measure}`; (o[k] = o[k] || new Map()).set(r.measure.endsWith('_q') ? String(r.date).slice(0, 7) : +String(r.date).slice(0, 4), v); });
    return o;
  });
  const CPIY = () => J.memo('sg_cpi', (d) => {             // annual average CPI, all items, y/y, full years only
    const s = new Map(), n = new Map();
    d.forEach((r) => { if (r.series !== 'all' || r.area !== 'national') return; const v = J.num(r.index); if (v == null) return; const y = +String(r.date).slice(0, 4); s.set(y, (s.get(y) || 0) + v); n.set(y, (n.get(y) || 0) + 1); });
    const out = new Map();
    s.forEach((v, y) => { if (n.get(y) === 12 && n.get(y - 1) === 12) out.set(y, (v / s.get(y - 1) - 1) * 100); });
    return out;
  });
  // sparkline with a hover readout in the card's tooltip (as the macro table): "<year>" over "<sector>, <measure>: x%"
  function spark(host, pts, y0, y1, label) {
    host.textContent = '';
    if (!pts.length) { host.textContent = '—'; return; }
    const W = 90, H = 24, P = 3, xs = (y) => P + ((y - y0) / Math.max(1, y1 - y0)) * (W - 2 * P);
    const vals = pts.map((p) => p.v), lo = Math.min(0, ...vals), hi = Math.max(0, ...vals), ys = (v) => H - P - ((v - lo) / ((hi - lo) || 1)) * (H - 2 * P);
    const svg = mk('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': label });
    svg.style.cursor = 'crosshair';
    svg.appendChild(mk('line', { x1: P, x2: W - P, y1: ys(0), y2: ys(0), stroke: GREY, 'stroke-width': 1 }));
    svg.appendChild(mk('path', { d: pts.map((p, i) => `${i ? 'L' : 'M'}${xs(p.y).toFixed(1)},${ys(p.v).toFixed(1)}`).join(''), fill: 'none', stroke: NAVY, 'stroke-width': 1.4 }));
    const l = pts[pts.length - 1];
    svg.appendChild(mk('circle', { cx: xs(l.y), cy: ys(l.v), r: 2.4, fill: RED }));
    const hov = mk('circle', { r: 2.6, fill: '#495057', visibility: 'hidden' });
    svg.appendChild(hov);
    const card = document.getElementById('m-sector'), tip = J.tip(card);
    svg.addEventListener('mousemove', (e) => {
      const r = svg.getBoundingClientRect(), mx = (e.clientX - r.left) * (W / r.width);
      const p = pts.reduce((a, b) => (Math.abs(xs(b.y) - mx) < Math.abs(xs(a.y) - mx) ? b : a));
      hov.setAttribute('cx', xs(p.y)); hov.setAttribute('cy', ys(p.v)); hov.setAttribute('visibility', 'visible');
      const b = card.getBoundingClientRect();
      J.showTip(card, tip, String(p.y), [[null, `${label}: `, p.k ? fmtK(p.v) : `${fmt(p.v)}%`]], e.clientX - b.left, e.clientY - b.top);
    });
    svg.addEventListener('mouseleave', () => { tip.style.display = 'none'; hov.setAttribute('visibility', 'hidden'); });
    host.append(svg);
  }

  J.drawing('m-sector-table', () => {
    const L = LAB(), C = CPIY(), tbl = document.getElementById('m-sector-table');
    if (!tbl || !L || L === 'bad' || !C || C === 'bad') return;
    const base = +J.setting('m-sector', 'base', 2023), y0 = +J.setting('m-sector', 'start', 2015);
    const get = (s, p, m) => L[`${s}|${p}|${m}`] || new Map();
    const sectors = Array.from(new Set(Object.keys(L).map((k) => k.split('|')[0])));
    const last = Math.max(...sectors.map((s) => Math.max(...get(s, '', 'gva_real').keys())));
    // ranking: average annual growth of year-end employment from the base year (her choice, 15 Dec 2026)
    const elast = Math.max(...sectors.map((s) => Math.max(...get(s, '', 'emp').keys())));
    const gva = {};
    sectors.forEach((s) => { const g = get(s, '', 'emp'), a = g.get(base), b = g.get(elast); if (a > 0 && b > 0 && elast > base) gva[s] = (Math.pow(b / a, 1 / (elast - base)) - 1) * 100; });
    const ranked = Object.keys(gva).filter((k) => k !== 'tot').sort((a, b) => gva[b] - gva[a]);   // the overall row is not ranked
    const y1 = Math.max(last, ...sectors.map((s) => Math.max(...get(s, '', 'emp').keys())));
    tbl.querySelectorAll('[data-c="eper"]').forEach((x) => { x.textContent = `${base}–${String(elast).slice(2)}`; });
    const mm = (s, part) => get(s, part || '', 'median_income'), ml = Math.max(...Object.keys(L).filter((k) => k.endsWith('|median_income')).map((k) => Math.max(...L[k].keys())));
    const mavg = (s, part) => { const m = mm(s, part), v = [ml - 2, ml - 1, ml].map((y) => m.get(y)); return v.every((x) => x != null) ? v.reduce((a, b) => a + b, 0) / 3 : null; };
    tbl.querySelectorAll('[data-c="miper"]').forEach((x) => { x.textContent = `${ml - 2}–${String(ml).slice(2)}`; });
    const series = {
      e: (s) => { if (s.startsWith('csp_')) { const m = get(s, '', 'emp_chg'); return Array.from(m.keys()).sort().filter((y) => y >= y0).map((y) => ({ y, v: m.get(y) / 1000, k: true })); }
        const m = get(s, '', 'emp'); return Array.from(m.keys()).sort().filter((y) => y >= y0 && m.get(y - 1) > 0).map((y) => ({ y, v: (m.get(y) / m.get(y - 1) - 1) * 100 })); },
      g: (s) => { const m = get(s, '', 'gva_real'); return Array.from(m.keys()).sort().filter((y) => y >= y0 && m.get(y - 1) > 0).map((y) => ({ y, v: (m.get(y) / m.get(y - 1) - 1) * 100 })); },
      p: (s) => { const m = get(s, '', 'prod_yoy'); return Array.from(m.keys()).sort().filter((y) => y >= y0).map((y) => ({ y, v: m.get(y) })); },
      w: (s, part) => { const m = get(s, part || '', 'wage_nominal'); return Array.from(m.keys()).sort().filter((y) => y >= y0 && C.has(y)).map((y) => ({ y, v: ((1 + m.get(y) / 100) / (1 + C.get(y) / 100) - 1) * 100 })); },
    };
    // latest value per cell, shown beside its sparkline; the year goes once in the column header (a value from an
    // earlier year than the header keeps its year in brackets)
    const latestYr = {};
    const shown = [];
    // all 11 sectors (Labour tab, her request 15 Dec 2026); rows sit in rank order in index.html and the rank cell
    // shows each sector's current rank
    tbl.querySelectorAll('tr[data-k]').forEach((tr) => shown.push(tr));
    const ser = (k, s) => { const [m, part] = k.split(':'); return series[m](s, part); };
    shown.forEach((tr) => tr.querySelectorAll('[data-c]').forEach((c) => {
      const k = c.dataset.c; if (!/^[egpw](:|$)/.test(k)) return;
      const pts = ser(k, tr.dataset.k), l = pts[pts.length - 1], col = k[0];
      if (l) latestYr[col] = Math.max(latestYr[col] || 0, l.y);
    }));
    ['e', 'w', 'p', 'g'].forEach((col) => tbl.querySelectorAll(`[data-c="yr:${col}"]`).forEach((x) => { x.textContent = latestYr[col] ? String(latestYr[col]) : ''; }));
    shown.forEach((tr) => {
      const s = tr.dataset.k;
      tr.querySelectorAll('[data-c]').forEach((c) => {
        const k = c.dataset.c;
        if (k === 'eavg' && s.startsWith('csp_')) { const m = get(s, '', 'emp_chg'); let t = 0, ok = true; for (let y = base + 1; y <= elast; y += 1) { if (!m.has(y)) ok = false; else t += m.get(y); } c.textContent = ok ? fmtK(t / 1000) : '—'; }
        else if (k === 'rank') { const r = ranked.indexOf(s); c.textContent = r < 0 ? '' : String(r + 1); }
        else if (k === 'eavg') c.textContent = gva[s] == null ? '—' : fmt(gva[s]);
        else if (k === 'mi' || k.startsWith('mi:')) { const q = k === 'mi' ? [s, ''] : k.split(':').length === 3 ? k.split(':').slice(1) : [s, k.slice(3)]; const v = mavg(q[0], q[1]); c.textContent = v == null ? '—' : d3.format(',.0f')(v); }
        else if (/^[egpw](:|$)/.test(k)) {
          const nm = (tr.querySelector('.a-ind') || {}).textContent || s, part = k.includes(':') ? ((c.closest('.sec-pt') || c).querySelector('.sec-pl') || {}).textContent : '';
          spark(c, ser(k, s), y0, y1, `${nm.trim()}${part ? ` (${part.trim()})` : ''}, ${k[0] === 'e' && s.startsWith('csp_') ? MEAS.ek : MEAS[k[0]]}`);
        }
        else if (k.startsWith('v:')) {
          const pts = ser(k.slice(2), s), l = pts[pts.length - 1], col = k[2];
          const t = !l ? '—' : l.k ? fmtK(l.v) : fmt(l.v);
          c.textContent = !l ? '—' : l.y === latestYr[col] ? t : `${t} (${l.y})`;
        }
      });
    });
  });
  // Employment change by sector (Labour tab; her request and choices, 15 Dec 2026): MOM's annual change in employment
  // (M183901, persons, as published, shown in '000) stacked for construction, community services, admin & support and
  // manufacturing, with rest = total less those four (calculated) and the total as a line. The latest year is year to
  // date when MOM's annual figure is not out: the sum of its quarterly changes so far (M183891, calculated).
  const MONQ = ['Mar', 'Jun', 'Sep', 'Dec'];
  const EPARTS = [['con', '#0C84FF', 'Construction'], ['csp', RED, 'Community, social & personal services'], ['adm', '#FFC000', 'Administrative & support'], ['mfg', '#92D050', 'Manufacturing']];
  J.drawing('l-emp-chart', () => {
    const L = LAB();
    if (!J.ready('l-emp', L)) return;
    J.state.annual['l-emp'] = true;
    const get = (k, m) => L[`${k}||${m}`] || new Map();
    const ann = (k) => {
      const a = get(k, 'emp_chg'), q = get(k, 'emp_chg_q');
      const out = Array.from(a.keys()).sort().map((y) => ({ date: `${y}-01-01`, v: a.get(y) / 1000 }));
      const lq = Array.from(get('tot', 'emp_chg_q').keys()).sort().pop();
      if (lq) {
        const Y = +lq.slice(0, 4), n = (+lq.slice(5, 7) + 2) / 3;
        if (n < 4 && !a.has(Y)) {
          const v = [1, 2, 3, 4].slice(0, n).map((i) => q.get(`${Y}-${String(3 * i - 2).padStart(2, '0')}`));
          if (v.every((x) => x != null)) out.push({ date: `${Y}-01-01`, v: d3.sum(v) / 1000, h: true, t: `Jan–${MONQ[n - 1]} ${Y}` });
        }
      }
      return out;
    };
    const tot = ann('tot'), parts = EPARTS.map(([k, color, name]) => ({ k, color, name, rows: ann(k) }));
    const maps = parts.map((p) => new Map(p.rows.map((r) => [r.date, r.v])));
    const rest = tot.filter((r) => maps.every((m) => m.has(r.date))).map((r) => ({ ...r, v: r.v - d3.sum(maps, (m) => m.get(r.date)) }));
    const d0 = (rest[0] || { date: '9999' }).date;
    const stack = parts.concat([{ k: 'rest', name: 'Rest', color: GREY, rows: rest }]);   // legend order; z puts rest at the bottom
    J.chart('l-emp', { off: 'l-emp-A', unit: "'000", zero: true, a: true, aria: 'Singapore employment change by sector, annual',
      series: [{ key: 'tot', name: 'Total', color: NAVY, top: true, suf: 'k', rows: tot.filter((r) => r.date >= d0) }]
        .concat(stack.map((p, i) => ({ key: p.k, name: p.name, color: p.color, bar: true, z: i, suf: 'k', rows: p.rows.filter((r) => r.date >= d0) }))) });
  });
})();
