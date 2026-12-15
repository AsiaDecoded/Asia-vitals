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

  // reopen the tab in the page's link after an update: the shared tab code (jg.js) only knows its own list of tab ids,
  // which lacks 'labour', so the page fell back to another tab (her report 15 Dec 2026)
  { const h = (location.hash || '').slice(1); if (h && J.show && document.getElementById(h) && document.getElementById(h).classList.contains('jg-page')) J.show(h); }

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
  // memo keyed by dataset and tag (J.memo keys by dataset only, and cpi.js builds its own series from sg_cpi)
  const MC = {};
  const memo = (name, tag, build) => {
    const D = dash.data(name);
    if (D.status === 'error' || D.status === 'connect' || D.status === 'declined') return 'bad';
    if (D.status !== 'ok' || !D.data.length) return null;
    const k = `${name}|${tag}`, c = MC[k];
    if (c && c.data === D.data) return c.v;
    const v = build(D.data); MC[k] = { data: D.data, v }; return v;
  };
  const LAB = () => memo('sg_labour', 'lab', (d) => {            // {sector|part|measure: Map(year -> value)}
    const o = {};
    d.forEach((r) => { const v = J.num(r.value); if (v == null) return; const k = `${r.sector}|${r.part || ''}|${r.measure}`; (o[k] = o[k] || new Map()).set(r.measure.endsWith('_q') ? String(r.date).slice(0, 7) : +String(r.date).slice(0, 4), v); });
    return o;
  });
  const CPIY = () => memo('sg_cpi', 'y', (d) => {             // annual average CPI, all items, y/y, full years only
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
  // Chart 3, employment change by sector as a range chart (her requests 15 Dec 2026, on Econvitals' model): bar and dot
  // use the change on a year earlier (sum of four quarterly changes, M183891, '000, calculated): bar = typical range
  // (15th-85th percentile of the quarters from Q1 2024 to the one before the latest), dot = latest quarter; sparkline =
  // quarterly changes as published, with hover; last column = latest change on a year earlier
  const qlab = (d) => `Q${(+d.slice(5, 7) + 2) / 3} ${d.slice(0, 4)}`;
  J.drawing('l-emp-table', () => {
    const L = LAB(), tbl = document.getElementById('l-emp-table'), card = document.getElementById('l-emp');
    if (!tbl || !L || L === 'bad') return;
    const tip = J.tip(card);
    const allq = (k) => Array.from((L[`${k}||emp_chg_q`] || new Map()).entries()).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([d, v]) => ({ d, v: v / 1000 }));
    // change on a year earlier at each quarter: the sum of that quarter's and the three before (calculated)
    const yoy = (q) => q.map((p, i) => (i >= 3 && [1, 2, 3].every((j) => { const a = q[i - j], b = q[i - j + 1]; return (+b.d.slice(0, 4) * 12 + +b.d.slice(5, 7)) - (+a.d.slice(0, 4) * 12 + +a.d.slice(5, 7)) === 3; }) ? { d: p.d, v: d3.sum(q.slice(i - 3, i + 1), (x) => x.v) } : null)).filter(Boolean);
    const rows = Array.from(tbl.querySelectorAll('tbody tr[data-k]')).map((tr) => {
      // quarterly changes (her choice 15 Dec 2026: latest quarter); typical range over the 10 years before the latest
      // quarter, as in the sparkline tables (her choice 15 Dec 2026), or from the series' start if later
      const q = allq(tr.dataset.k), lastD = q.length ? q[q.length - 1].d : '', from = lastD ? `${+lastD.slice(0, 4) - 10}${lastD.slice(4)}` : '';
      const ya = q.filter((p) => p.d >= from), pts = ya;
      const last = ya[ya.length - 1], prior = ya.slice(0, -1).map((p) => p.v).sort(d3.ascending);
      const band = prior.length >= 4 ? [d3.quantile(prior, 0.15), d3.quantile(prior, 0.85)] : null;
      return { tr, pts, last, band, name: ((tr.querySelector('.a-ind') || {}).textContent || tr.dataset.k).trim() };
    });
    const all = rows.flatMap((r) => (r.band || []).concat(r.last ? [r.last.v] : [])).concat([0]);
    const x = d3.scaleLinear().domain(d3.extent(all)).nice(6), W = 300, H = 22, P = 8;
    x.range([P, W - P]);
    const lq = rows.map((r) => r.last && r.last.d).filter(Boolean).sort().pop();
    tbl.querySelectorAll('[data-c="per"]').forEach((c) => { c.textContent = rows[0] && rows[0].pts.length ? `${qlab(rows[0].pts[0].d)} to ${qlab(lq)}` : ''; });
    tbl.querySelectorAll('[data-c="lq"]').forEach((c) => { c.textContent = lq ? qlab(lq) : ''; });
    const fk = (v) => `${v > 0 ? '+' : ''}${(Math.round(v * 10) / 10).toFixed(1)}k`;
    const showAt = (e, title, lines) => { const b = card.getBoundingClientRect(); J.showTip(card, tip, title, lines, e.clientX - b.left, e.clientY - b.top); };
    const hide = () => { tip.style.display = 'none'; };
    rows.forEach((r) => {
      const c = r.tr.querySelector('[data-c="rng"]'), sp = r.tr.querySelector('[data-c="sp"]'), v = r.tr.querySelector('[data-c="v"]');
      if (c) {
        c.textContent = '';
        const svg = mk('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${r.name}, typical range and latest quarter` });
        svg.appendChild(mk('line', { x1: x(0), x2: x(0), y1: 0, y2: H, stroke: '#495057', 'stroke-width': 1 }));
        if (r.band) svg.appendChild(mk('rect', { x: x(r.band[0]), width: Math.max(1, x(r.band[1]) - x(r.band[0])), y: 5, height: H - 10, fill: GREY, 'fill-opacity': 0.55 }));
        if (r.last) svg.appendChild(mk('circle', { cx: x(r.last.v), cy: H / 2, r: 4.5, fill: BLUE, stroke: '#fff', 'stroke-width': 1.2 }));
        svg.style.cursor = 'default';
        svg.addEventListener('mousemove', (e) => showAt(e, `${r.name}, change`, [[null, 'Typical range: ', r.band ? `${fk(r.band[0])} to ${fk(r.band[1])}` : '—'], [null, `${r.last ? qlab(r.last.d) : 'Latest quarter'}: `, r.last ? fk(r.last.v) : '—']]));
        svg.addEventListener('mouseleave', hide);
        c.append(svg);
      }
      if (sp) {
        sp.textContent = '';
        if (r.pts.length) {
          const SW = 70, SH = 22, SP = 3, n = r.pts.length, xs = (i) => SP + (i / Math.max(1, n - 1)) * (SW - 2 * SP);
          const vals = r.pts.map((p) => p.v), lo = Math.min(0, ...vals), hi = Math.max(0, ...vals), ys = (val) => SH - SP - ((val - lo) / ((hi - lo) || 1)) * (SH - 2 * SP);
          const svg = mk('svg', { width: SW, height: SH, viewBox: `0 0 ${SW} ${SH}`, role: 'img', 'aria-label': `${r.name}, quarterly employment change` });
          svg.style.cursor = 'crosshair';
          svg.appendChild(mk('line', { x1: SP, x2: SW - SP, y1: ys(0), y2: ys(0), stroke: GREY, 'stroke-width': 1 }));
          svg.appendChild(mk('path', { d: r.pts.map((p, i) => `${i ? 'L' : 'M'}${xs(i).toFixed(1)},${ys(p.v).toFixed(1)}`).join(''), fill: 'none', stroke: NAVY, 'stroke-width': 1.4 }));
          svg.appendChild(mk('circle', { cx: xs(n - 1), cy: ys(r.pts[n - 1].v), r: 2.4, fill: RED }));
          const hov = mk('circle', { r: 2.6, fill: '#495057', visibility: 'hidden' }); svg.appendChild(hov);
          svg.addEventListener('mousemove', (e) => {
            const b = svg.getBoundingClientRect(), mx = (e.clientX - b.left) * (SW / b.width);
            let i = Math.round(((mx - SP) / (SW - 2 * SP)) * (n - 1)); i = Math.max(0, Math.min(n - 1, i));
            hov.setAttribute('cx', xs(i)); hov.setAttribute('cy', ys(r.pts[i].v)); hov.setAttribute('visibility', 'visible');
            showAt(e, qlab(r.pts[i].d), [[null, `${r.name}: `, fk(r.pts[i].v)]]);
          });
          svg.addEventListener('mouseleave', () => { hide(); hov.setAttribute('visibility', 'hidden'); });
          sp.append(svg);
        } else sp.textContent = '—';
      }
      if (v) v.textContent = r.last ? (r.last.d === lq ? fk(r.last.v) : `${fk(r.last.v)} (${qlab(r.last.d)})`) : '—';
    });
    tbl.querySelectorAll('[data-c="axis"]').forEach((c) => {
      c.textContent = '';
      const svg = mk('svg', { width: W, height: 18, viewBox: `0 0 ${W} 18` });
      svg.appendChild(mk('line', { x1: P, x2: W - P, y1: 0.5, y2: 0.5, stroke: '#495057', 'stroke-width': 1 }));
      c.append(svg);
      const lab = document.createElement('div'); lab.style.cssText = `position: relative; width: ${W}px; height: 14px; font-size: 0.6875rem; color: #495057;`;
      x.ticks(6).forEach((t) => { const s = document.createElement('span'); s.textContent = String(t); s.style.cssText = `position: absolute; left: ${x(t)}px; transform: translateX(-50%); top: -12px;`; lab.append(s); });
      c.append(lab);
    });
  });


  // ---- Labour tab charts 1, 2, 4-8 (her requests and choices, 15 Dec 2026) ----
  const BLUE = '#0C84FF', YELLOW = '#FFC000', GREEN = '#92D050';
  const HH = () => memo('sg_hh', 'hh', (d) => {                 // {series: [{date, v}]} sorted
    const o = {};
    d.forEach((r) => { const v = J.num(r.value); if (v == null) return; (o[r.series] = o[r.series] || []).push({ date: String(r.date).slice(0, 10), v }); });
    Object.values(o).forEach((a) => a.sort((x, y) => (x.date < y.date ? -1 : 1)));
    return o;
  });
  const CPIQ = () => memo('sg_cpi', 'q', (d) => {             // quarterly average CPI, all items (date = first month of quarter), full quarters
    const s = new Map(), n = new Map();
    d.forEach((r) => { if (r.series !== 'all' || r.area !== 'national') return; const v = J.num(r.index); if (v == null) return;
      const y = String(r.date).slice(0, 4), m = +String(r.date).slice(5, 7), k = `${y}-${String(3 * Math.ceil(m / 3) - 2).padStart(2, '0')}-01`;
      s.set(k, (s.get(k) || 0) + v); n.set(k, (n.get(k) || 0) + 1); });
    const out = new Map(); s.forEach((v, k) => { if (n.get(k) === 3) out.set(k, v / 3); }); return out;
  });
  const yoyQ = (rows) => { const m = new Map(rows.map((r) => [r.date, r.v])); return rows.map((r) => { const p = `${+r.date.slice(0, 4) - 1}${r.date.slice(4)}`; return m.get(p) ? { date: r.date, v: (r.v / m.get(p) - 1) * 100 } : null; }).filter(Boolean); };

  // Chart 1: unemployment rate, SA, end of quarter, as published (M182342)
  J.drawing('l-ur-chart', () => {
    const h = HH(); if (!J.ready('l-ur', h)) return;
    J.chart('l-ur', { off: 'l-ur-Q', unit: '%', q: true, aria: 'Singapore unemployment rate, quarterly, seasonally adjusted', series: [
      { key: 'tot', name: 'Overall', color: BLUE, suf: '%', rows: h.ur_tot || [] },
      { key: 'res', name: 'Residents', color: RED, suf: '%', rows: h.ur_res || [] },
      { key: 'cit', name: 'Citizens', color: YELLOW, suf: '%', rows: h.ur_cit || [] }] });
  });

  // Chart 2 (her change 15 Dec 2026: employment as y/y too): growth of MOM's year-end employment (sum of its four
  // sector rows, M182841, calculated); the latest year's point, when the year is not complete, is growth to the end of
  // the latest quarter on a year earlier, with the quarter-end levels built from the year-end level and MOM's quarterly
  // changes (M183891, calculated). Lines: MOM's total wage change incl. employer CPF, nominal (1998-) and real (2009-),
  // as published (her requests 15 Dec 2026; the earnings line was removed at her request).
  J.drawing('l-ejw-chart', () => {
    const L = LAB(), h = HH(); if (!J.ready('l-ejw', L, h)) return;
    J.state.annual['l-ejw'] = true;
    const lv = new Map(L['tot||emp'] || []), q = L['tot||emp_chg_q'] || new Map(), ch = L['tot||emp_chg'] || new Map();
    // before MOM's year-end levels start (2001), levels are carried back with MOM's published total changes (M183901,
    // from 1991; her request 15 Dec 2026): level(y-1) = level(y) - change(y), calculated
    for (let y = Math.min(...lv.keys()); ch.has(y) && lv.has(y) && !lv.has(y - 1); y -= 1) lv.set(y - 1, lv.get(y) - ch.get(y) / 1000);
    const ys = Array.from(lv.keys()).sort(), emp = [];
    ys.forEach((y) => { if (lv.has(y - 1)) emp.push({ date: `${y}-01-01`, v: (lv.get(y) / lv.get(y - 1) - 1) * 100 }); });
    const lq = Array.from(q.keys()).sort().pop();
    if (lq) {
      const Y = +lq.slice(0, 4), n = (+lq.slice(5, 7) + 2) / 3;
      const qs = (yr) => [1, 2, 3, 4].slice(0, n).map((i) => q.get(`${yr}-${String(3 * i - 2).padStart(2, '0')}`));
      const a = qs(Y), b = qs(Y - 1);
      if (n < 4 && !lv.has(Y) && lv.has(Y - 1) && lv.has(Y - 2) && a.concat(b).every((x) => x != null)) {
        const now = lv.get(Y - 1) * 1000 + d3.sum(a), then = lv.get(Y - 2) * 1000 + d3.sum(b);
        emp.push({ date: `${Y}-01-01`, v: (now / then - 1) * 100, h: true, t: `${MONQ[n - 1]} ${Y}` });
      }
    }
    J.chart('l-ejw', { off: 'l-ejw-A', unit: '% y/y', zero: true, a: true, aria: 'Singapore employment and earnings growth, annual', series: [
      { key: 'emp', name: 'Employment', color: YELLOW, bar: true, suf: '%', rows: emp },
      { key: 'nwage', name: 'Nominal wage', color: BLUE, top: true, suf: '%', rows: Array.from((L['tot||wage_nominal'] || new Map()).entries()).sort((a, b) => a[0] - b[0]).map(([y, v]) => ({ date: `${y}-01-01`, v })) },
      { key: 'rwage', name: 'Real wage', color: RED, top: true, suf: '%', rows: Array.from((L['tot||wage_real'] || new Map()).entries()).sort((a, b) => a[0] - b[0]).map(([y, v]) => ({ date: `${y}-01-01`, v })) }] });
  });

  // Chart 4: contribution to real wage growth by sector (calculated, her choice of wage-bill weights): MOM wage change
  // deflated by annual average CPI, times the unit's share of the previous year's compensation of employees (M016011)
  const WUNITS = [['mfg', ''], ['con', ''], ['wr', 'wholesale'], ['wr', 'retail'], ['ts', ''], ['af', 'accommodation'], ['af', 'fnb'],
    ['ic', ''], ['fi', ''], ['re', ''], ['prof', ''], ['adm', ''], ['csp', '']];
  const WGROUPS = [['fi', 'Finance & insurance', BLUE], ['wr', 'Wholesale & retail trade', RED], ['csp', 'Community, social & personal services', YELLOW], ['mfg', 'Manufacturing', GREEN]];
  J.drawing('l-rwc-chart', () => {
    const L = LAB(), C = CPIY(); if (!J.ready('l-rwc', L, C)) return;
    J.state.annual['l-rwc'] = true;
    const g = (u, m) => L[`${u[0]}|${u[1]}|${m}`] || new Map();
    const years = Array.from(g(['mfg', ''], 'wage_nominal').keys()).sort();
    const byGroup = { fi: [], wr: [], csp: [], mfg: [], rest: [], tot: [] };
    years.forEach((y) => {
      if (!C.has(y)) return;
      const ok = WUNITS.every((u) => g(u, 'wage_nominal').has(y) && g(u, 'coe').has(y - 1));
      if (!ok) return;
      const tot = d3.sum(WUNITS, (u) => g(u, 'coe').get(y - 1)), acc = { fi: 0, wr: 0, csp: 0, mfg: 0, rest: 0 };
      WUNITS.forEach((u) => {
        const real = ((1 + g(u, 'wage_nominal').get(y) / 100) / (1 + C.get(y) / 100) - 1) * 100;
        const c = (g(u, 'coe').get(y - 1) / tot) * real, key = acc[u[0]] != null ? u[0] : 'rest';
        acc[key] += c;
      });
      const date = `${y}-01-01`;
      Object.entries(acc).forEach(([k, v]) => byGroup[k].push({ date, v }));
      byGroup.tot.push({ date, v: d3.sum(Object.values(acc)) });
    });
    const stack = WGROUPS.map(([k, name, color]) => ({ k, name, color })).concat([{ k: 'rest', name: 'Rest', color: GREY }]);
    J.chart('l-rwc', { off: 'l-rwc-A', unit: 'ppt', zero: true, a: true, aria: 'Contribution to Singapore real wage growth by sector, annual', series: [
      { key: 'tot', name: 'Real wage growth', color: NAVY, top: true, suf: '%', rows: byGroup.tot }]
      .concat(stack.map((p, i) => ({ key: p.k, name: p.name, color: p.color, bar: true, z: i, suf: ' ppt', rows: byGroup[p.k] }))) });
  });

  // Chart 5: median monthly household market income per household (M810871). Level: nominal as published (no real
  // level: SingStat publishes none; her choice 15 Dec 2026). Growth: real as published; nominal, y/y of the published
  // levels (calculated)
  J.seg('l-inc', 'l-incV', 'v');
  J.drawing('l-inc-chart', () => {
    const h = HH(); if (!J.ready('l-inc', h)) return;
    J.state.annual['l-inc'] = true;
    const nom = h.inc_med || [];
    const lg = document.getElementById('l-inc-lg'), isG = (J.state['l-incV'] || 'L') === 'G';
    if (lg && lg.hidden !== !isG) lg.hidden = !isG;                                  // one series in the Level view: no legend (her request)
    if (isG) {
      const ng = nom.slice(1).map((r, i) => (+r.date.slice(0, 4) - +nom[i].date.slice(0, 4) === 1 ? { date: r.date, v: (r.v / nom[i].v - 1) * 100 } : null)).filter(Boolean);
      J.chart('l-inc', { off: 'l-inc-G', unit: '% y/y', zero: true, a: true, aria: 'Singapore median household income growth, annual', series: [
        { key: 'nom', name: 'Nominal', color: BLUE, suf: '%', rows: ng },
        { key: 'real', name: 'Real', color: RED, suf: '%', rows: h.inc_med_real || [] }] });
      return;
    }
    J.chart('l-inc', { off: 'l-inc-L', unit: "S$ '000 a month", a: true, aria: 'Singapore median household income, annual', series: [
      { key: 'nom', name: 'Nominal', color: BLUE, rows: nom.map((r) => ({ ...r, v: r.v / 1000 })) }] });
  });

  // Chart 6: average annual government transfers per household member, all resident households, S$ a year, as
  // published (SingStat 17920; her choice 15 Dec 2026: the total, from 2003)
  J.drawing('l-tr-chart', () => {
    const h = HH(); if (!J.ready('l-tr', h)) return;
    J.state.annual['l-tr'] = true;
    const lg = document.getElementById('l-tr-lg'); if (lg && !lg.hidden) lg.hidden = true;
    J.chart('l-tr', { off: 'l-tr-A', unit: 'S$ a year', a: true, aria: 'Government transfers per household member, annual', series: [
      { key: 'tr', name: 'Transfers', color: BLUE, bar: true, rows: h.tr_tot || [] }] });
  });

  // Chart 7: personal saving rate, annual (her change 15 Dec 2026): the year's personal saving over its personal
  // disposable income, both summed over the four seasonally adjusted quarters (M016082), calculated; the latest year
  // is year to date (the quarters so far)
  J.drawing('l-sav-chart', () => {
    const h = HH(); if (!J.ready('l-sav', h)) return;
    J.state.annual['l-sav'] = true;
    { const lg = document.getElementById('l-sav-lg'); if (lg && !lg.hidden) lg.hidden = true; }
    const P = new Map((h.pdi || []).map((r) => [r.date, r.v])), A = new Map();
    (h.saving || []).forEach((r) => { if (!P.has(r.date)) return; const y = +r.date.slice(0, 4), a = A.get(y) || { s: 0, p: 0, n: 0 }; a.s += r.v; a.p += P.get(r.date); a.n += 1; A.set(y, a); });
    const ys = Array.from(A.keys()).sort(), last = ys[ys.length - 1], rows = [];
    ys.forEach((y) => { const a = A.get(y); if (a.n === 4) rows.push({ date: `${y}-01-01`, v: (a.s / a.p) * 100 });
      else if (y === last) rows.push({ date: `${y}-01-01`, v: (a.s / a.p) * 100, h: true, t: `Jan–${MONQ[a.n - 1]} ${y}` }); });
    J.chart('l-sav', { off: 'l-sav-A', unit: '% of disposable income', a: true, aria: 'Singapore personal saving rate, annual', series: [
      { key: 'rate', name: 'Saving rate', color: BLUE, suf: '%', rows }] });
  });

  // Chart 8: personal loans (household balance sheet, M700981) y/y, nominal and real (deflated by quarterly average CPI),
  // both calculated
  J.drawing('l-cred-chart', () => {
    const h = HH(), Q = CPIQ(); if (!J.ready('l-cred', h, Q)) return;
    const nom = yoyQ(h.personal || []), cq = yoyQ(Array.from(Q.entries()).sort().map(([date, v]) => ({ date, v })));
    const cm = new Map(cq.map((r) => [r.date, r.v]));
    const real = nom.filter((r) => cm.has(r.date)).map((r) => ({ date: r.date, v: ((1 + r.v / 100) / (1 + cm.get(r.date) / 100) - 1) * 100 }));
    J.chart('l-cred', { off: 'l-cred-Q', unit: '% y/y', zero: true, q: true, aria: 'Singapore consumer credit growth, quarterly', series: [
      { key: 'nom', name: 'Nominal', color: BLUE, suf: '%', rows: nom },
      { key: 'real', name: 'Real', color: RED, suf: '%', rows: real }] });
  });
  // Chart 9: household debt as % of GDP (her request 15 Dec 2026): household liabilities, mortgages and personal loans
  // at the end of each quarter (M700981) divided by the last four quarters' nominal GDP (M015651, not seasonally
  // adjusted, via sg_gdp), calculated
  const GDPQ = () => memo('sg_gdp', 'nom4', (d) => {
    const q = d.filter((r) => r.component === 'GDP').map((r) => ({ date: String(r.date).slice(0, 10), v: J.num(r.nominal_level_orig) })).filter((r) => r.v != null).sort((a, b) => (a.date < b.date ? -1 : 1));
    const out = new Map();
    q.forEach((r, i) => { if (i >= 3) out.set(r.date, d3.sum(q.slice(i - 3, i + 1), (x) => x.v)); });
    return out;
  });
  J.drawing('l-hdebt-chart', () => {
    const h = HH(), G4 = GDPQ(); if (!J.ready('l-hdebt', h, G4)) return;
    const pct = (rows) => (rows || []).filter((r) => G4.has(r.date)).map((r) => ({ date: r.date, v: (r.v / G4.get(r.date)) * 100 }));
    J.chart('l-hdebt', { off: 'l-hdebt-Q', unit: '% of GDP', q: true, aria: 'Singapore household debt as a share of GDP, quarterly', series: [
      { key: 'tot', name: 'Total', color: BLUE, suf: '%', rows: pct(h.liab) },
      { key: 'mort', name: 'Mortgages', color: RED, suf: '%', rows: pct(h.mortgage) },
      { key: 'pers', name: 'Personal loans', color: YELLOW, suf: '%', rows: pct(h.personal) }] });
  });
})();
