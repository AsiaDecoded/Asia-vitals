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

  const NAVY = '#1A2564', RED = '#BD1B21', GREY = '#ADB5BD';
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
  // Employment change by sector (Labour tab; her request and choices, 15 Dec 2026): MOM's annual change in employment
  // (M183901, persons, as published, shown in '000) stacked for construction, community services, admin & support and
  // manufacturing, with rest = total less those four (calculated) and the total as a line. The latest year is year to
  // date when MOM's annual figure is not out: the sum of its quarterly changes so far (M183891, calculated).
  const MONQ = ['Mar', 'Jun', 'Sep', 'Dec'];
  const EPARTS = [['con', '#0C84FF', 'Construction'], ['csp', RED, 'Community, social & personal services'], ['adm', '#FFC000', 'Administrative & support'], ['mfg', '#92D050', 'Manufacturing']];
  // Range charts (her requests 15 Dec 2026, on Econvitals' model): one row per sector in index.html; bar = typical
  // range (15th-85th percentile of the values in the 10 years before the latest period, calculated, as in the sparkline
  // tables), dot = latest period; a row with no data is left blank
  const qlab = (d) => `Q${(+d.slice(5, 7) + 2) / 3} ${d.slice(0, 4)}`;
  // sets: one or more series per row ({ series(k) -> [{d, v}], what, color }), each drawn in its own lane of the row
  function rangeChart(cardId, tableId, sets, plab, fmt) {
    const tbl = document.getElementById(tableId), card = document.getElementById(cardId);
    if (!tbl || !card) return;
    const tip = J.tip(card);
    const one = (q) => {
      const lastD = q.length ? q[q.length - 1].d : '', from = lastD ? `${+lastD.slice(0, 4) - 10}${lastD.slice(4)}` : '';
      const w = q.filter((p) => p.d >= from), last = w[w.length - 1], prior = w.slice(0, -1).map((p) => p.v).sort(d3.ascending);
      return { last, band: prior.length >= 4 ? [d3.quantile(prior, 0.15), d3.quantile(prior, 0.85)] : null };
    };
    const rows = Array.from(tbl.querySelectorAll('tbody tr[data-k]')).map((tr) => ({
      tr, lanes: sets.map((st) => { const sk = st.shared && st.shared[tr.dataset.k]; return { st, shift: !!sk, ...one(st.series(sk || tr.dataset.k)) }; }),
      name: ((tr.querySelector('.a-ind') || {}).innerText || tr.dataset.k).trim() }));
    const all = rows.flatMap((r) => r.lanes.flatMap((l) => (l.band || []).concat(l.last ? [l.last.v] : []))).concat([0]);
    // positions in % of the bar column, which takes whatever width the card leaves (so every column stays visible)
    const x = d3.scaleLinear().domain(d3.extent(all)).nice(6).range([2, 98]);
    const div = (css) => { const d = document.createElement('div'); d.style.cssText = css; return d; };
    const showAt = (e, title, lines) => { const b = card.getBoundingClientRect(); J.showTip(card, tip, title, lines, e.clientX - b.left, e.clientY - b.top); };
    const n = sets.length, H = n > 2 ? 39 : n > 1 ? 30 : 22, lh = H / n, inset = n > 1 ? 3 : 5, ds = n > 1 ? 8 : 9;
    rows.forEach((r) => {
      const c = r.tr.querySelector('[data-c="rng"]'); if (!c) return;
      c.textContent = '';
      const box = div(`position: relative; height: ${H}px;`);
      box.setAttribute('role', 'img'); box.setAttribute('aria-label', `${r.name}, typical range and latest`);
      box.append(div(`position: absolute; left: ${x(0)}%; top: 0; bottom: 0; width: 1px; background: #495057;`));
      r.lanes.forEach((l, i) => {
        const lane = div(`position: absolute; left: 0; right: 0; top: ${i * lh}px; height: ${lh}px;${l.shift ? ` transform: translateY(${(r.tr.getBoundingClientRect().height || 29) / 2}px); z-index: 1;` : ''}`);
        if (l.band) lane.append(div(`position: absolute; left: ${x(l.band[0])}%; width: max(1px, ${x(l.band[1]) - x(l.band[0])}%); top: ${inset}px; bottom: ${inset}px; background: ${GREY}; opacity: 0.55;`));
        if (l.last) lane.append(div(`position: absolute; left: ${x(l.last.v)}%; top: 50%; width: ${ds}px; height: ${ds}px; margin: ${-ds / 2}px 0 0 ${-ds / 2}px; border-radius: 50%; background: ${l.st.color || BLUE}; box-shadow: 0 0 0 1.2px #fff;`));
        if (l.last || l.band) {
          lane.addEventListener('mousemove', (e) => showAt(e, `${r.name}, ${l.st.what}`, [[null, 'Typical range: ', l.band ? `${fmt(l.band[0])} to ${fmt(l.band[1])}` : '—'], [null, `${l.last ? plab(l.last.d) : 'Latest'}: `, l.last ? fmt(l.last.v) : '—']]));
          lane.addEventListener('mouseleave', () => { tip.style.display = 'none'; });
        }
        box.append(lane);
      });
      c.append(box);
    });
    tbl.querySelectorAll('[data-c="axis"]').forEach((c) => {
      c.textContent = '';
      const ax = div('position: relative; height: 22px; border-top: 1px solid #495057; font-size: 0.6875rem; color: #495057;');
      x.ticks(5).forEach((t) => {
        ax.append(div(`position: absolute; left: ${x(t)}%; top: 0; width: 1px; height: 4px; background: #495057;`));
        const lb = div(`position: absolute; left: ${x(t)}%; top: 5px; transform: translateX(-50%); white-space: nowrap;`); lb.textContent = String(t); ax.append(lb);
      });
      c.append(ax);
    });
  }
  const fk = (v) => `${v > 0 ? '+' : ''}${(Math.round(v * 10) / 10).toFixed(1)}k`;
  const fp = (v) => `${(Math.round(v * 10) / 10).toFixed(1)}%`;
  // Chart 3: MOM's quarterly employment change by sector, '000 (M183891, as published)
  J.drawing('l-emp-table', () => {
    const L = LAB(); if (!L || L === 'bad') return;
    // series view (her request 15 Dec 2026): employment change, retrenchments (M183911, as published) or both
    // series menu (her requests 15 Dec 2026; one or more): e employment change, r retrenchments, s share of employment,
    // a average change 2023-25; the title, key and header follow e/r (b = both)
    const sel = J.state['l-empS'] || ['e', 'r', 's', 'a'], card = document.getElementById('l-emp'), tb = document.getElementById('l-emp-table');
    const hasE = sel.includes('e'), hasR = sel.includes('r'), v = hasE && hasR ? 'b' : hasR ? 'r' : hasE ? 'e' : 'n';
    card.querySelectorAll('[data-v]').forEach((el) => { const h = !el.dataset.v.includes(v); if (el.hidden !== h) el.hidden = h; });
    if (tb) [['no-g', !hasE && !hasR], ['no-s', !sel.includes('s')], ['no-a', !sel.includes('a')]].forEach(([c, on]) => { if (tb.classList.contains(c) !== on) tb.classList.toggle(c, on); });
    const qs = (m) => (k) => Array.from((L[`${k}||${m}`] || new Map()).entries()).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([d, x]) => ({ d, v: x / 1000 }));
    const sets = [];
    if (hasE) sets.push({ series: qs('emp_chg_q'), what: 'employment change', color: BLUE });
    if (hasR) sets.push({ series: qs('ret_q'), what: 'retrenchments', color: RED });
    if (sets.length) rangeChart('l-emp', 'l-emp-table', sets, qlab, fk);
    // share of employment at the latest year-end, % (calculated from MOM's levels, M182841); wholesale & retail is one
    // sector in MOM's levels, shown on the line between its two rows
    const lv = (k) => L[`${k}||emp`] || new Map(), sy = Math.max(...Array.from(lv('tot').keys())), tot = lv('tot').get(sy);
    if (tb) {
      tb.querySelectorAll('[data-c="shy"]').forEach((c) => { const t = isFinite(sy) ? String(sy) : ''; if (c.textContent !== t) c.textContent = t; });
      tb.querySelectorAll('tbody tr[data-k]').forEach((tr) => {
        const c = tr.querySelector('[data-c="sh"]'); if (!c) return;
        const k = tr.dataset.k === 'rt' ? 'wr' : tr.dataset.k, x = lv(k).get(sy);
        c.textContent = '';
        if (x == null || !tot || tr.dataset.k === 'wt') return;
        const sp = document.createElement('span'); sp.textContent = d3.format('.1f')(x / tot * 100);
        if (k !== tr.dataset.k) sp.style.cssText = `display: inline-block; transform: translateY(${(tr.getBoundingClientRect().height || 29) / 2}px);`;
        c.append(sp);
      });
    }
    // average yearly change over 2023-25: the sum of the twelve published quarterly changes / 3, '000 (calculated; her
    // request 15 Dec 2026)
    document.querySelectorAll('#l-emp-table tbody tr[data-k]').forEach((tr) => {
      const c = tr.querySelector('[data-c="avg"]'); if (!c) return;
      const q = Array.from((L[`${tr.dataset.k}||emp_chg_q`] || new Map()).entries()).filter(([d]) => d >= '2023' && d < '2026');
      const t = q.length === 12 ? fk(d3.sum(q, ([, v]) => v) / 3000) : '';
      if (c.textContent !== t) c.textContent = t;
    });
  });
  // series menus (checkboxes; at least one stays ticked)
  [['l-emp-view', 'l-empS', ['e', 'r', 's', 'a'], 'e', 'l-emp-table'], ['l-wage-view', 'l-wageS', ['n'], 'n', 'l-wage-table']].forEach(([id, key, def, first, draw]) => {
    const el = document.getElementById(id); if (!el) return;
    const sel = J.state[key] || def;
    el.querySelectorAll('input').forEach((i) => { i.checked = sel.includes(i.value); });
    el.addEventListener('change', () => {
      const v = Array.from(el.querySelectorAll('input')).filter((i) => i.checked).map((i) => i.value);
      if (!v.length) { el.querySelector(`input[value="${first}"]`).checked = true; v.push(first); }
      J.state[key] = v; dash.draw(draw);
    });
  });
  // Chart 4: MOM's total wage change excluding employer CPF, % (Survey on Annual Wage Changes, MOM table mrsd_16, as
  // published), annual, and the latest median monthly income
  J.drawing('l-wage-table', () => {
    const L = LAB(); if (!L || L === 'bad') return;
    // series menu (her requests 15 Dec 2026; one or more): nominal wage (MOM, ex employer CPF, as published), real wage
    // (the nominal change deflated by annual average CPI all items, calculated as MOM derives its real total), productivity
    // (SingStat M015771, as published) growth, and the latest median monthly income
    const sel = J.state['l-wageS'] || ['n'], C = CPIY(), card = document.getElementById('l-wage'), tb = document.getElementById('l-wage-table');
    card.querySelectorAll('[data-v]').forEach((el) => { const h = !sel.some((x) => el.dataset.v.includes(x)); if (el.hidden !== h) el.hidden = h; });
    if (tb) {
      const g = !sel.some((x) => x !== 'm'), m = sel.includes('m');
      if (tb.classList.contains('no-g') !== g) tb.classList.toggle('no-g', g);
      if (tb.classList.contains('v-m') !== m) tb.classList.toggle('v-m', m);
    }
    const ys = (ms, map) => (k) => Array.from((L[`${(map && map[k]) || k}||${ms}`] || new Map()).entries()).sort((a, b) => a[0] - b[0]).map(([y, x]) => ({ d: `${y}-01`, v: x }));
    const real = (k) => ys('wage_x')(k).map((r) => { const c = C && C.get(+r.d.slice(0, 4)); return c == null ? null : { d: r.d, v: ((1 + r.v / 100) / (1 + c / 100) - 1) * 100 }; }).filter(Boolean);
    // productivity: SingStat has wholesale & retail and accommodation & food services as one sector each, shown on the
    // line between their two rows; the parts of other services are SingStat's csp_ rows
    const SETS = { n: { series: ys('wage_x'), what: 'nominal wage growth', color: BLUE }, r: { series: real, what: 'real wage growth', color: RED },
      p: { series: ys('prod_yoy', { pad: 'csp_pad', hss: 'csp_hss', aer: 'csp_aer', oth: 'csp_oth' }), what: 'productivity growth', color: YELLOW, shared: { rt: 'wr', acc: 'af' } } };
    const sets = ['n', 'r', 'p'].filter((x) => sel.includes(x)).map((x) => SETS[x]);
    if (sets.length) rangeChart('l-wage', 'l-wage-table', sets, (d) => d.slice(0, 4), fp);
    // median monthly income incl. employer CPF, latest year (MOM mrsd_50, as published); blank where MOM has no median
    const MIK = { pad: 'csp|pubedu', hss: 'csp|health', aer: 'csp|arts', oth: 'csp|other' };   // parts of other services: MOM's medians (pubedu = public administration and education combined)
    const tbl = document.getElementById('l-wage-table'), med = (k) => L[MIK[k] ? `${MIK[k]}|median_income` : `${k}||median_income`] || new Map();
    const my = Math.max(...Array.from(med('tot').keys()));
    if (tbl) {
      tbl.querySelectorAll('[data-c="miy"]').forEach((c) => { c.textContent = isFinite(my) ? String(my) : ''; });
      tbl.querySelectorAll('tbody tr[data-k]').forEach((tr) => { const c = tr.querySelector('[data-c="mi"]'); if (!c) return; const v = med(tr.dataset.k).get(my); c.textContent = v == null ? '' : d3.format(',.0f')(v); });
      // MOM gives one median for wholesale & retail and one for accommodation & food services: shown on the line between
      // their two rows (her request 15 Dec 2026), in the first row's cell, moved down by half a row
      [['rt', 'wr'], ['acc', 'af']].forEach(([k, src]) => {
        const tr = tbl.querySelector(`tbody tr[data-k="${k}"]`), c = tr && tr.querySelector('[data-c="mi"]'), v = med(src).get(my);
        if (!c || v == null) return;
        c.textContent = '';
        const sp = document.createElement('span'); sp.textContent = d3.format(',.0f')(v);
        sp.style.cssText = `display: inline-block; transform: translateY(${(tr.getBoundingClientRect().height || 29) / 2}px);`;
        c.append(sp);
      });
    }
  });



  // Services rows collapse under their header row (her request 15 Dec 2026)
  ['l-emp-table', 'l-wage-table'].forEach((id) => {
    const tbl = document.getElementById(id); if (!tbl) return;
    tbl.addEventListener('click', (e) => {
      const b = e.target.closest('.er-tog'); if (!b) return;
      const open = b.getAttribute('aria-expanded') !== 'true';
      b.setAttribute('aria-expanded', String(open));
      tbl.querySelectorAll('tbody tr.er-c').forEach((tr) => { if (tr.hidden !== !open) tr.hidden = !open; });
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

  // Chart 3 (her request 16 Dec 2026): unemployment, monthly, SA, overall and residents (MOM mrsd_82, from Apr 2020);
  // resident long-term unemployment rate, annual average (mrsd_31), at mid-year; resident time-related under-employment
  // rate, June (Labour Force in Singapore, table E12). All as published. Mixed frequencies, so drawn here: each series
  // is joined across its own gaps (a year apart for the annual ones), which the shared frame does not do.
  J.drawing('l-slack-chart', (box) => {
    const h = HH(); if (!J.ready('l-slack', h)) return;
    const INK = '#495057', MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const S = [
      { key: 'tot', name: 'Overall', color: BLUE, rows: h.urm_tot || [], per: 'm' },
      { key: 'res', name: 'Residents', color: RED, rows: h.urm_res || [], per: 'm' },
      { key: 'ltu', name: 'Long-term', color: YELLOW, rows: h.ltu || [], per: 'a' },
      { key: 'ue', name: 'Under-employed', color: GREEN, rows: h.ue || [], per: 'j' }];
    const off = J.state.extOff['l-slack'] || (J.state.extOff['l-slack'] = {});
    J.legend('l-slack', S, off, 'l-slack-chart');
    // names as edited on the page (pencil), for the tooltip
    S.forEach((s) => { const nm = document.querySelector(`#l-slack-lg [data-k="${s.key}"] .sg-nm`); if (nm && nm.textContent.trim()) s.name = nm.textContent.trim(); });
    const all = S.flatMap((s) => s.rows.map((r) => r.date)).sort();
    if (!all.length) return;
    const mi = (d) => +d.slice(0, 4) * 12 + (+d.slice(5, 7) - 1), md = (i) => `${Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}-01`;
    const months = d3.range(mi(all[0]), mi(all[all.length - 1]) + 1).map((i) => ({ date: md(i) }));
    const win = J.slice(months, 'l-slack');
    box.replaceChildren();
    if (!win.length) return;
    const d0 = win[0].date, d1 = win[win.length - 1].date;
    const ser = S.filter((s) => !off[s.key]).map((s) => ({ ...s, rows: s.rows.filter((r) => r.date >= d0 && r.date <= d1) })).filter((s) => s.rows.length);
    const W = box.clientWidth, H = J.H(box, 340), m = { t: 28, r: 18, b: 26, l: 40 };
    if (W < 120 || !ser.length) return;
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('class', 'ad-chart').attr('role', 'img').attr('aria-label', 'Singapore unemployment, long-term unemployment and under-employment rates');
    const vals = ser.flatMap((s) => s.rows.map((r) => r.v));
    const y = d3.scaleLinear([Math.min(0, d3.min(vals)), d3.max(vals)], [H - m.b, m.t]).nice(6), ticks = y.ticks(6);
    svg.append('g').selectAll('line').data(ticks).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y).attr('y2', y).attr('stroke', 'var(--ad-grid)');
    const ya = svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).tickValues(ticks).tickSize(0).tickPadding(8).tickFormat(d3.format(ticks[1] - ticks[0] < 1 ? '.1f' : ',.0f')));
    ya.attr('font-size', null).attr('font-family', null); ya.select('.domain').attr('stroke', INK);
    svg.append('text').attr('x', 0).attr('y', m.t - 14).text('%');
    const i0 = mi(d0), n = Math.max(1, mi(d1) - i0), bw = (W - m.l - m.r) / n, px = (d) => m.l + (mi(d) - i0) * bw;
    const xa = svg.append('g').attr('transform', `translate(0,${H - m.b})`);
    xa.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('stroke', INK);
    const yy0 = +d0.slice(0, 4) + (d0.slice(5, 7) === '01' ? 0 : 1), yy1 = +d1.slice(0, 4);
    const every = [1, 2, 5, 10].find((k) => k * 12 * bw >= 40) || 10;
    if (d0.slice(5, 7) !== '01') {
      xa.append('line').attr('x1', m.l).attr('x2', m.l).attr('y2', 5).attr('stroke', INK);
      xa.append('text').attr('x', m.l).attr('y', 17).attr('text-anchor', 'middle').text(`${MON[+d0.slice(5, 7) - 1]} ${d0.slice(2, 4)}`);
    }
    d3.range(yy0, yy1 + 1).forEach((yy) => {
      const p = px(`${yy}-01-01`), major = (yy - yy0) % every === 0 && !(d0.slice(5, 7) !== '01' && p - m.l < 40);
      if (p > W - m.r + 0.5) return;
      xa.append('line').attr('x1', p).attr('x2', p).attr('y2', major ? 5 : 2.5).attr('stroke', INK);
      if (major) xa.append('text').attr('x', p).attr('y', 17).attr('text-anchor', 'middle').text(yy);
    });
    const line = d3.line().x((r) => px(r.date)).y((r) => y(r.v));
    ser.slice().reverse().forEach((s) => {
      // a year with no figure (long-term unemployment, 2000) breaks the line
      const runs = [[]];
      s.rows.forEach((r, i) => { if (i && mi(r.date) - mi(s.rows[i - 1].date) > (s.per === 'm' ? 1 : 12)) runs.push([]); runs[runs.length - 1].push(r); });
      runs.forEach((p) => { if (p.length > 1) svg.append('path').attr('d', line(p)).attr('fill', 'none').attr('stroke', s.color).attr('stroke-width', 2).attr('stroke-linejoin', 'round'); });
      if (s.per !== 'm' && 12 * bw >= 14) svg.append('g').selectAll('circle').data(s.rows).join('circle').attr('cx', (r) => px(r.date)).attr('cy', (r) => y(r.v)).attr('r', 2.5).attr('fill', s.color);
      else if (s.per !== 'm') runs.filter((p) => p.length === 1).forEach((p) => svg.append('circle').attr('cx', px(p[0].date)).attr('cy', y(p[0].v)).attr('r', 2.5).attr('fill', s.color));
    });
    svg.selectAll('text').style('fill', INK).style('font-size', 'var(--cds-font-size-caption)').style('font-family', 'Arial, var(--font-anthropic-sans), sans-serif');
    const card = document.getElementById('l-slack'), tip = J.tip(card);
    const rule = svg.append('line').attr('y1', m.t).attr('y2', H - m.b).attr('stroke', INK).attr('stroke-dasharray', '5 3').attr('display', 'none');
    const per = (s, d) => (s.per === 'a' ? d.slice(0, 4) : `${MON[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`);
    svg.append('rect').attr('x', m.l).attr('width', W - m.l - m.r).attr('height', H).attr('fill', 'transparent')
      .on('mousemove', (ev) => {
        const [mx, my] = d3.pointer(ev);
        // the point nearest the pointer, of any series
        let best = null;
        ser.forEach((s) => s.rows.forEach((r) => { const dd = Math.hypot((px(r.date) - mx) / 2, y(r.v) - my); if (!best || dd < best.dd) best = { s, r, dd }; }));
        if (!best) return;
        rule.attr('display', null).attr('x1', px(best.r.date)).attr('x2', px(best.r.date));
        const cr = card.getBoundingClientRect();
        J.showTip(card, tip, '', [[best.s.color, `${best.s.name}, ${per(best.s, best.r.date)}: `, `${d3.format('.1f')(best.r.v)}%`]], ev.clientX - cr.left, ev.clientY - cr.top);
      })
      .on('mouseleave', () => { rule.attr('display', 'none'); tip.style.display = 'none'; });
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
  // Chart 7: productivity and real wage growth, annual (her requests 15 Dec 2026): productivity (M015771) and real wage
  // (MOM) as published; productivity year to date from the quarterly levels (calculated).
  J.drawing('l-pw-chart', () => {
    const L = LAB(), h = HH(); if (!J.ready('l-pw', L && L !== 'bad' ? L : null, h)) return;
    J.state.annual['l-pw'] = true;   // annual only (her request 15 Dec 2026)
    const ann = (k) => Array.from((L[k] || new Map()).entries()).sort((a, b) => a[0] - b[0]).map(([y, v]) => ({ date: `${y}-01-01`, v }));
    const yoy = (rows, lag) => { const m = new Map(rows.map((r) => [r.date, r.v])); return rows.map((r) => { const p = `${+r.date.slice(0, 4) - 1}${r.date.slice(4)}`; return m.get(p) ? { date: r.date, v: (r.v / m.get(p) - 1) * 100 } : null; }).filter(Boolean); };
    // year to date: the quarters of the latest year so far against the same quarters a year earlier
    const ytd = (q, annRows) => {
      if (!q.length) return null;
      const last = q[q.length - 1].date, Y = +last.slice(0, 4), n = (+last.slice(5, 7) + 2) / 3;
      if (n === 4 || annRows.some((r) => +r.date.slice(0, 4) === Y)) return null;
      const m = new Map(q.map((r) => [r.date, r.v])), qs = (yr) => [1, 2, 3, 4].slice(0, n).map((i) => m.get(`${yr}-${String(3 * i - 2).padStart(2, '0')}-01`));
      const a = qs(Y), b = qs(Y - 1); if (a.concat(b).some((v) => v == null)) return null;
      return { date: `${Y}-01-01`, v: (d3.sum(a) / d3.sum(b) - 1) * 100, h: true, t: `Jan–${MONQ[n - 1]} ${Y}` };
    };
    const prod = ann('tot||prod_yoy'), py = ytd(h.prod_q_lv || [], prod); if (py) prod.push(py);
    J.chart('l-pw', { off: 'l-pw-A', unit: '% y/y', zero: true, a: true, aria: 'Singapore productivity and real wage growth, annual', series: [
      { key: 'prod', name: 'Productivity', color: BLUE, suf: '%', rows: prod },
      { key: 'rwage', name: 'Real wage', color: RED, suf: '%', rows: ann('tot||wage_real') }] });
  });
  // Chart 2: job vacancy to unemployed person ratio, SA, end of quarter, as published (MOM mrsd_36)
  J.drawing('l-vu-chart', () => {
    const h = HH(); if (!J.ready('l-vu', h)) return;
    { const lg = document.getElementById('l-vu-lg'); if (lg && !lg.hidden) lg.hidden = true; }
    J.chart('l-vu', { off: 'l-vu-Q', unit: 'vacancies per unemployed person', q: true, aria: 'Singapore job vacancy to unemployed person ratio, quarterly, seasonally adjusted', series: [
      { key: 'vu', name: 'Ratio', color: BLUE, rows: h.vu || [] }] });
  });
  // Average weekly total paid hours worked per employee, all industries, quarterly, as published (MOM via data.gov.sg;
  // her request 15 Dec 2026)
  J.drawing('l-hrs-chart', () => {
    const h = HH(); if (!J.ready('l-hrs', h)) return;
    { const lg = document.getElementById('l-hrs-lg'); if (lg && !lg.hidden) lg.hidden = true; }
    J.chart('l-hrs', { off: 'l-hrs-Q', unit: 'hours a week', q: true, aria: 'Singapore average weekly paid hours worked per employee, quarterly', series: [
      { key: 'hrs', name: 'Paid hours', color: BLUE, rows: h.hours || [] }] });
  });
  // Chart 7: resident labour force participation rate by age, end June, as published (M182201)
  J.drawing('l-lfpr-chart', () => {
    const h = HH(); if (!J.ready('l-lfpr', h)) return;
    J.state.annual['l-lfpr'] = true;
    J.chart('l-lfpr', { off: 'l-lfpr-A', unit: '%', a: true, aria: 'Singapore resident labour force participation rate by age, annual', series: [
      { key: 'tot', name: 'Overall', color: BLUE, suf: '%', rows: h.lfpr_tot || [] },
      { key: 'y', name: '15–24', color: RED, suf: '%', rows: h.lfpr_1524 || [] },
      { key: 'p', name: '25–64', color: YELLOW, suf: '%', rows: h.lfpr_2564 || [] },
      { key: 'o', name: '65 & over', color: GREEN, suf: '%', rows: h.lfpr_65 || [] }] });
  });

  // Chart 3: MOM's quarterly change in total employment ('000, M183891) and retrenchments ('000, M183911 via sg_macro),
  // both as published (her request 15 Dec 2026)
  const MAC = () => memo('sg_macro', 'ret', (d) => d.filter((r) => r.indicator === 'layoffs').map((r) => ({ date: String(r.date).slice(0, 10), v: J.num(r.value) })).filter((r) => r.v != null).sort((a, b) => (a.date < b.date ? -1 : 1)));
  // Quarterly/annual toggle (her request 15 Dec 2026). Annual: MOM's employment change (M183901) as published, and
  // retrenchments as the sum of the year's published quarters (calculated); the current year to date is the sum of its
  // published quarters (calculated).
  J.seg('l-er', 'l-erF');
  J.drawing('l-er-chart', () => {
    const L = LAB(), m = MAC(); if (!J.ready('l-er', L && L !== 'bad' ? L : null, m)) return;
    const qrows = (k) => Array.from((L[k] || new Map()).entries()).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([d, v]) => ({ date: `${d}-01`, v: v / 1000 }));
    const An = (J.state['l-erF'] || 'Q') === 'A';
    J.state.annual['l-er'] = An;
    if (!An) {
      J.chart('l-er', { off: 'l-er-Q', unit: "'000", unitR: "'000", zero: true, q: true, aria: 'Singapore employment change and retrenchments, quarterly', series: [
        { key: 'emp', name: 'Employment change', color: YELLOW, bar: true, suf: 'k', rows: qrows('tot||emp_chg_q') },
        { key: 'ret', name: 'Retrenchments (RHS)', color: RED, right: true, top: true, suf: 'k', rows: m.map((r) => ({ date: r.date, v: r.v / 1000 })) }] });
      return;
    }
    const ann = (k) => Array.from((L[k] || new Map()).entries()).sort((a, b) => a[0] - b[0]).map(([y, v]) => ({ date: `${y}-01-01`, v: v / 1000 }));
    // retrenchments in a year: the sum of its four published quarters (calculated; MOM's annual table has no total)
    const qsum = (q) => Array.from(d3.group(q, (r) => r.date.slice(0, 4))).filter(([, a]) => a.length === 4).map(([y, a]) => ({ date: `${y}-01-01`, v: d3.sum(a, (r) => r.v) })).sort((a, b) => (a.date < b.date ? -1 : 1));
    // year to date: the latest year's quarters summed, when the year has no annual figure yet
    const ytd = (rows, q) => {
      if (!q.length) return rows;
      const last = q[q.length - 1].date, Y = +last.slice(0, 4), n = (+last.slice(5, 7) + 2) / 3;
      if (rows.some((r) => +r.date.slice(0, 4) === Y)) return rows;
      const qs = q.filter((r) => +r.date.slice(0, 4) === Y);
      return qs.length === n ? rows.concat([{ date: `${Y}-01-01`, v: d3.sum(qs, (r) => r.v), h: true, t: `Jan–${MONQ[n - 1]} ${Y}` }]) : rows;
    };
    J.chart('l-er', { off: 'l-er-A', unit: "'000", unitR: "'000", zero: true, a: true, aria: 'Singapore employment change and retrenchments, annual', series: [
      { key: 'emp', name: 'Employment change', color: YELLOW, bar: true, suf: 'k', rows: ytd(ann('tot||emp_chg'), qrows('tot||emp_chg_q')) },
      { key: 'ret', name: 'Retrenchments (RHS)', color: RED, right: true, top: true, suf: 'k', rows: ytd(qsum(m.map((r) => ({ date: r.date, v: r.v / 1000 }))), m.map((r) => ({ date: r.date, v: r.v / 1000 }))) }] });
  });
})();
