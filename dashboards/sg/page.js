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
    const n = sets.length, H = n > 3 ? 50 : n > 2 ? 39 : n > 1 ? 30 : 22, lh = H / n, inset = n > 1 ? 3 : 5, ds = n > 1 ? 8 : 9;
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
    // annual (her request 16 Dec 2026): each year's sum of MOM's published quarterly changes (calculated), '000. Dot: the
    // latest year to date; bar: the typical range of the same quarters (Jan to the latest quarter) in the 10 years before,
    // so a part-year is compared with the same part of earlier years (full years once the year is complete)
    const lastQ = (m) => Array.from((L[`tot||${m}`] || new Map()).keys()).sort().pop() || '';
    const ann = (m) => { const lq = lastQ(m), Y = +lq.slice(0, 4), n = (+lq.slice(5, 7) + 2) / 3;
      return (k) => { const q = L[`${k}||${m}`] || new Map(), out = [];
        for (let y = Y - 11; y <= Y; y += 1) { const vs = [1, 4, 7, 10].slice(0, n).map((mo) => q.get(`${y}-${String(mo).padStart(2, '0')}`)); if (vs.every((x) => x != null)) out.push({ d: `${y}-01`, v: d3.sum(vs) / 1000 }); }
        return out; }; };
    const lqE = lastQ(hasE ? 'emp_chg_q' : 'ret_q'), YY = +lqE.slice(0, 4), NQ = (+lqE.slice(5, 7) + 2) / 3;
    const alab = (d) => (+d.slice(0, 4) === YY && NQ < 4 ? `Jan–${MONQ[NQ - 1]} ${YY}` : d.slice(0, 4));
    const sets = [];
    if (hasE) sets.push({ series: ann('emp_chg_q'), what: 'employment change', color: BLUE });
    if (hasR) sets.push({ series: ann('ret_q'), what: 'retrenchments', color: RED });
    if (sets.length) rangeChart('l-emp', 'l-emp-table', sets, alab, fk);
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
  [['l-emp-view', 'l-empS', ['e', 'r', 's', 'a'], 'e', 'l-emp-table'], ['l-wage-view', 'l-wageS', ['n'], 'n', 'l-wage-table'], ['l-hsrc-view', 'l-hsrcS', ['tot'], 'tot', 'l-hsrc-chart'], ['l-iwg-view', 'l-iwgS', ['tot', 'mfg', 'con', 'fi'], 'tot', 'l-iwg-chart'], ['l-wgi-view', 'l-wgiS', ['tot', 'mfg', 'con', 'fi'], 'tot', 'l-wgi-chart']].forEach(([id, key, def, first, draw]) => {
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
    // real median income growth (her requests 16 Dec 2026): MOM's median gross monthly income excl. employer CPF of full-time
    // employed residents by industry (mrsd_50), y/y of the levels deflated by annual average CPI all items, as MOM derives
    // real income (calculated), from 2007; MOM has one median for wholesale & retail and one for accommodation & food
    // services (on the line between their rows), and the parts of community, social & personal services only
    const MK = { pad: 'csp|pubedu', hss: 'csp|health', aer: 'csp|arts', oth: 'csp|other' };
    const rmed = (k) => { const m = L[MK[k] ? `${MK[k]}|median_income_x` : `${k}||median_income_x`] || new Map();
      return Array.from(m.entries()).sort((a, b) => a[0] - b[0]).filter(([y]) => y >= 2007 && m.has(y - 1)).map(([y, v]) => { const c = C && C.get(y); return c == null ? null : { d: `${y}-01`, v: ((v / m.get(y - 1)) / (1 + c / 100) - 1) * 100 }; }).filter(Boolean); };
    // productivity: SingStat has wholesale & retail and accommodation & food services as one sector each, shown on the
    // line between their two rows; the parts of other services are SingStat's csp_ rows
    const SETS = { n: { series: ys('wage_x'), what: 'nominal wage growth', color: BLUE }, r: { series: real, what: 'real wage growth', color: RED },
      p: { series: ys('prod_yoy', { pad: 'csp_pad', hss: 'csp_hss', aer: 'csp_aer', oth: 'csp_oth' }), what: 'productivity growth', color: YELLOW, shared: { rt: 'wr', acc: 'af' } },
      i: { series: rmed, what: 'real median income growth', color: GREEN, shared: { rt: 'wr', acc: 'af' } } };
    const sets = ['n', 'r', 'p', 'i'].filter((x) => sel.includes(x)).map((x) => SETS[x]);
    if (sets.length) rangeChart('l-wage', 'l-wage-table', sets, (d) => d.slice(0, 4), fp);
    // median monthly income excl. employer CPF (her request 16 Dec 2026, like the wage change), latest year (MOM mrsd_50, as published); blank where MOM has no median
    const MIK = { pad: 'csp|pubedu', hss: 'csp|health', aer: 'csp|arts', oth: 'csp|other' };   // parts of other services: MOM's medians (pubedu = public administration and education combined)
    const tbl = document.getElementById('l-wage-table'), med = (k) => L[MIK[k] ? `${MIK[k]}|median_income_x` : `${k}||median_income_x`] || new Map();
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



  // section menus on the tab labels (her request 16 Dec 2026): open the tab, then scroll to the section below the sticky
  // header; the menu closes when focus leaves it
  document.querySelectorAll('.sg-ddm [data-goto]').forEach((m) => m.addEventListener('click', () => {
    if (J.show) J.show(m.dataset.goto);
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    // charts above the section draw after the tab opens and change its position, so the scroll is re-aligned until the
    // layout settles (about 2 seconds)
    const el = document.getElementById(m.dataset.sec); if (!el) return;
    const align = () => { const bar = document.querySelector('.sg-sticky'), off = bar ? bar.getBoundingClientRect().height + 8 : 8;
      const d = el.getBoundingClientRect().top - off; if (Math.abs(d) > 2) window.scrollTo(0, window.scrollY + d); };
    [0, 150, 400, 800, 1300, 2000].forEach((t) => setTimeout(align, t));
  }));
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

  // Chart 1: unemployment rate, SA, as published. Quarterly: end of quarter (M182342). Monthly (toggle, her request
  // 16 Dec 2026): MOM mrsd_82, from April 2020.
  J.seg('l-ur', 'l-urF');
  J.drawing('l-ur-chart', () => {
    const h = HH(); if (!J.ready('l-ur', h)) return;
    const M = (J.state['l-urF'] || 'Q') === 'M';
    J.chart('l-ur', { off: 'l-ur-Q', unit: '%', q: !M, aria: `Singapore unemployment rate, ${M ? 'monthly' : 'quarterly'}, seasonally adjusted`, series: [
      { key: 'tot', name: 'Overall', color: BLUE, suf: '%', rows: (M ? h.urm_tot : h.ur_tot) || [] },
      { key: 'res', name: 'Residents', color: RED, suf: '%', rows: (M ? h.urm_res : h.ur_res) || [] },
      { key: 'cit', name: 'Citizens', color: YELLOW, suf: '%', rows: (M ? h.urm_cit : h.ur_cit) || [] }] });
  });

  // Chart 9 (her request 16 Dec 2026): resident long-term unemployment rate, annual average (mrsd_31), and resident
  // time-related under-employment rate, June (Labour Force in Singapore, table E12), annual, as published
  J.drawing('l-slack-chart', () => {
    const h = HH(); if (!J.ready('l-slack', h)) return;
    J.state.annual['l-slack'] = true;
    const yr = (rows) => (rows || []).map((r) => ({ date: `${r.date.slice(0, 4)}-01-01`, v: r.v }));
    J.chart('l-slack', { unit: '%', a: true, aria: 'Singapore long-term unemployment and time-related under-employment, annual', series: [
      { key: 'ltu', name: 'Long-term unemployed', color: BLUE, suf: '%', rows: yr(h.ltu) },
      { key: 'ue', name: 'Under-employed', color: RED, suf: '%', rows: yr(h.ue) }] });
  });

  // Chart 2 (her change 15 Dec 2026: employment as y/y too): growth of MOM's year-end employment (sum of its four
  // sector rows, M182841, calculated); the latest year's point, when the year is not complete, is growth to the end of
  // the latest quarter on a year earlier, with the quarter-end levels built from the year-end level and MOM's quarterly
  // changes (M183891, calculated). Lines: MOM's total wage change incl. employer CPF, nominal (1998-) and real (2009-),
  // as published (her requests 15 Dec 2026; the earnings line was removed at her request).
  // real income growth of full-time employed residents, % y/y (calculated, her request 16 Dec 2026): growth of MOM's
  // published June income level (mrsd_43, incl. employer CPF) deflated by annual CPI all items y/y. MOM publishes real
  // change in that table only as multi-year averages. From 2007, when the series runs without a gap (her choice 16 Dec 2026).
  const realInc = (h, C, k) => { const m = new Map((h[k] || []).map((r) => [+r.date.slice(0, 4), r.v]));
    const out = Array.from(m.keys()).sort().filter((y) => y >= 2007 && m.has(y - 1) && C.has(y)).map((y) => ({ date: `${y}-01-01`, v: ((m.get(y) / m.get(y - 1)) / (1 + C.get(y) / 100) - 1) * 100 }));
    // a year MOM's table has no level for yet: MOM's published real change from its Labour Force advance release
    (h[`${k.replace('_lv', '_real_adv')}`] || []).forEach((r) => { if (!m.has(+r.date.slice(0, 4))) out.push({ date: r.date, v: r.v, t: `${r.date.slice(0, 4)}, advance release` }); });
    return out; };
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
    // average monthly earnings, % y/y, as published (SingStat M182581, from CPF records); compensation per worker, % y/y
    // (calculated, her request 16 Dec 2026): SingStat compensation of employees, all industries (M016011), over average
    // employment (mean of MOM's year-end levels at the start and end of the year)
    const coe = L['tot||coe'] || new Map(), pw = new Map();
    coe.forEach((v, y) => { if (lv.has(y) && lv.has(y - 1)) pw.set(y, v / ((lv.get(y) + lv.get(y - 1)) / 2)); });
    const cpw = Array.from(pw.keys()).sort().filter((y) => pw.has(y - 1)).map((y) => ({ date: `${y}-01-01`, v: (pw.get(y) / pw.get(y - 1) - 1) * 100 }));
    J.chart('l-ejw', { off: 'l-ejw-A', unit: '% y/y', zero: true, a: true, aria: 'Singapore employment, average earnings and compensation per worker growth, annual', series: [
      { key: 'emp', name: 'Employment', color: YELLOW, bar: true, suf: '%', rows: emp },
      { key: 'earn', name: 'Average earnings', color: BLUE, top: true, suf: '%', rows: h.earn_yoy || [] },
      { key: 'cpw', name: 'Compensation per worker', color: RED, top: true, suf: '%', rows: cpw }] });
  });



  // Chart 5: median monthly household market income per household (M810871). Level: nominal as published (no real
  // level: SingStat publishes none; her choice 15 Dec 2026). Growth: real as published; nominal, y/y of the published
  // levels (calculated)
  J.seg('l-inc', 'l-incV', 'v');
  // private consumption, quarterly, not seasonally adjusted: current prices (n) and chained 2015 dollars (r), S$ million
  // (SingStat M014871, M014811 via sg_gdp_exp), keyed by the quarter's first month
  const PCD = () => memo('sg_gdp_exp', 'pcd', (d) => { const n = new Map(), r = new Map();
    d.forEach((x) => { if (x.component !== 'Private consumption') return; const k = String(x.date).slice(0, 10), a = J.num(x.nominal_level_orig), b = J.num(x.real_level_orig); if (a != null) n.set(k, a); if (b != null) r.set(k, b); });
    return { n, r }; });
  // GDP tab, Chart 7 (her request 16 Dec 2026): private consumption and personal disposable income, annual growth, real |
  // nominal, all calculated from DOS data: consumption = the year's four quarters summed (M014871 current prices, M014811
  // chained 2015 dollars, NSA); disposable income = its SA quarters summed (M016082), real deflated by the private
  // consumption deflator of the same quarters; the latest year to date against the same quarters a year earlier
  J.seg('g-pdi', 'g-pdiF', 'v');
  J.drawing('g-pdi-chart', () => {
    const h = HH(), PC = PCD(); if (!J.ready('g-pdi', h, PC)) return;
    J.state.annual['g-pdi'] = true;
    const R = (J.state['g-pdiF'] || 'R') === 'R', P = new Map((h.pdi || []).map((r) => [r.date, r.v]));
    const s = (dd, m) => d3.sum(dd, (d) => (m.has(d) ? m.get(d) : NaN));
    const byY = d3.group(Array.from(PC.n.keys()).sort(), (d) => +d.slice(0, 4)), ys = Array.from(byY.keys()).sort(), last = ys[ys.length - 1];
    const ce = [], di = [];
    ys.forEach((y) => {
      const ds = byY.get(y), pd = ds.map((d) => `${y - 1}${d.slice(4)}`);
      if (ds.length < 4 && y !== last) return;
      const defl = (s(ds, PC.n) / s(ds, PC.r)) / (s(pd, PC.n) / s(pd, PC.r));
      const c = R ? s(ds, PC.r) / s(pd, PC.r) : s(ds, PC.n) / s(pd, PC.n), p = (s(ds, P) / s(pd, P)) / (R ? defl : 1);
      const row = (g) => (ds.length === 4 ? { date: `${y}-01-01`, v: (g - 1) * 100 } : { date: `${y}-01-01`, v: (g - 1) * 100, h: true, t: `Jan–${MONQ[ds.length - 1]} ${y}` });
      if (isFinite(c)) ce.push(row(c)); if (isFinite(p)) di.push(row(p));
    });
    J.chart('g-pdi', { off: 'g-pdi-A', unit: R ? '% y/y, real' : '% y/y, nominal', zero: true, a: true, aria: `Singapore private consumption and disposable income growth, ${R ? 'real' : 'nominal'}, annual`, series: [
      { key: 'pce', name: 'Private consumption', color: BLUE, suf: '%', rows: ce },
      { key: 'pdi', name: 'Disposable income', color: RED, suf: '%', rows: di }] });
  });

  // GDP tab, Chart 8 (her request 16 Dec 2026): shares of the income components of GDP at current prices, %, annual, as
  // published (DOS M016071), stacked to 100
  J.drawing('g-gdpi-chart', () => {
    const h = HH(); if (!J.ready('g-gdpi', h)) return;
    J.state.annual['g-gdpi'] = true;
    J.chart('g-gdpi', { off: 'g-gdpi-A', unit: '% of GDP', a: true, aria: 'Singapore GDP by income: shares of compensation of employees and gross operating surplus, annual', series: [
      { key: 'coe', name: 'Compensation of employees', color: BLUE, suf: '%', rows: h.gdpi_coe || [] },
      { key: 'gos', name: 'Gross operating surplus', color: RED, suf: '%', rows: h.gdpi_gos || [] }] });
  });

  J.drawing('l-inc-chart', () => {
    const h = HH(), PC = PCD(); if (!J.ready('l-inc', h, PC)) return;
    J.state.annual['l-inc'] = true;
    const nom = h.inc_med || [];
    const lg = document.getElementById('l-inc-lg'), isG = (J.state['l-incV'] || 'G') === 'G';
    if (lg && lg.hidden !== !isG) lg.hidden = !isG;                                  // one series in the Level view: no legend (her request)
    // real personal disposable income growth (her request 16 Dec 2026): national accounts personal disposable income
    // (M016082, SA, the four quarters summed), y/y, deflated by the private consumption deflator (her choice 16 Dec 2026:
    // SingStat's quarterly current-price and chained 2015-dollar private consumption, M014871 and M014811, the same
    // quarters summed, implicit deflator), calculated; the latest year: its quarters so far against the same quarters
    // a year earlier
    const rpdi = (nominal) => {
      const q = h.pdi || [], pm = new Map(q.map((r) => [r.date, r.v])), byY = d3.group(q, (r) => +r.date.slice(0, 4));
      const out = [], ys = Array.from(byY.keys()).sort(), last = ys[ys.length - 1];
      ys.forEach((y) => {
        const ds = byY.get(y).map((r) => r.date), pd = ds.map((d) => `${y - 1}${d.slice(4)}`);
        if (ds.length < 4 && y !== last) return;
        const s = (dd, m) => d3.sum(dd, (d) => (m.has(d) ? m.get(d) : NaN));
        const g = (s(ds, pm) / s(pd, pm)) / (nominal ? 1 : (s(ds, PC.n) / s(ds, PC.r)) / (s(pd, PC.n) / s(pd, PC.r)));
        if (isFinite(g)) out.push(ds.length === 4 ? { date: `${y}-01-01`, v: (g - 1) * 100 } : { date: `${y}-01-01`, v: (g - 1) * 100, h: true, t: `Jan–${MONQ[ds.length - 1]} ${y}` });
      });
      return out;
    };
    if (isG) {
      const ng = nom.slice(1).map((r, i) => (+r.date.slice(0, 4) - +nom[i].date.slice(0, 4) === 1 ? { date: r.date, v: (r.v / nom[i].v - 1) * 100 } : null)).filter(Boolean);
      J.chart('l-inc', { off: 'l-inc-G', unit: '% y/y', zero: true, a: true, aria: 'Singapore median household income growth, annual', series: [
        { key: 'nom', name: 'Median nominal', color: BLUE, suf: '%', rows: ng },
        { key: 'real', name: 'Median real', color: RED, suf: '%', rows: h.inc_med_real || [] },
        { key: 'npdi', name: 'Nominal disposable income', color: YELLOW, suf: '%', rows: rpdi(true) },
        { key: 'rpdi', name: 'Real disposable income', color: GREEN, suf: '%', rows: rpdi(false) }] });
      return;
    }
    J.chart('l-inc', { off: 'l-inc-L', unit: "S$ '000 a month", a: true, aria: 'Singapore median household income, annual', series: [
      { key: 'nom', name: 'Median nominal', color: BLUE, rows: nom.map((r) => ({ ...r, v: r.v / 1000 })) }] });
  });

  // Chart 6: average annual government transfers per household member, all resident households, S$ a year, as
  // published (SingStat 17920; her choice 15 Dec 2026: the total, from 2003)
  // Household income per member by source (her request 16 Dec 2026, her design: legend 5th decile | Total; measures in
  // the Series menu; SingStat C030026, from 2015): total market income per member, S$ a month, as published; employment
  // and investment income as % of it (calculated), on the right-hand scale when shown with total income. 5th decile:
  // as published (SingStat gives no median by source).
  J.drawing('l-hsrc-chart', () => {
    const h = HH(); if (!J.ready('l-hsrc', h)) return;
    J.state.annual['l-hsrc'] = true;
    const sel = J.state['l-hsrcS'] || ['tot'], one = sel.length === 1, rhs = sel.includes('tot') && sel.length > 1;
    const M = { tot: ['Total income', null], emp: ['Employment share', '5 3'], inv: ['Investment share', '2 3'] };
    const G = [['d5', '5th decile', BLUE], ['tot', 'Total', RED]];
    const rows = (m, g) => { const T = new Map((h[`hi_tot_${g}`] || []).map((r) => [r.date, r.v]));
      return m === 'tot' ? (h[`hi_tot_${g}`] || []) : (h[`hi_${m}_${g}`] || []).filter((r) => T.get(r.date)).map((r) => ({ date: r.date, v: r.v / T.get(r.date) * 100 })); };
    const series = [];
    ['tot', 'emp', 'inv'].filter((m) => sel.includes(m)).forEach((m) => {
      const right = rhs && m !== 'tot';
      // one legend (5th decile | Total) for all measures: the first measure's lines carry it, ticking hides that group's
      // lines in every measure; the measure is in the hover and the line style (solid, dashed, dotted)
      G.forEach(([g, gn, col]) => series.push({ key: g, name: gn, nolegend: series.some((s) => s.key === g), tip: `${M[m][0]}, ${gn}`, color: col, dash: M[m][1], right, dec: m === 'tot' ? 0 : 1, suf: m === 'tot' ? '' : '%', rows: rows(m, g) }));
    });
    const unitM = sel.includes('tot') ? 'S$ a month' : '% of total market income';
    J.chart('l-hsrc', { off: 'l-hsrc', unit: unitM, unitR: rhs ? '% of total (dashed, dotted)' : undefined, a: true,
      aria: 'Singapore household market income per member by source, 5th decile and all resident households, annual', series });
  });

  // Chart 7 (her request 16 Dec 2026): MOM's gross monthly income from employment incl. employer CPF, June, S$, as
  // published: median (P50) and 20th percentile (P20) of full-time employed residents (mrsd_43). Annual change: nominal, y/y of the published levels (calculated); none across MOM's n.a. years.
  J.seg('l-pinc', 'l-pincF');
  J.drawing('l-pinc-chart', () => {
    const h = HH(); if (!J.ready('l-pinc', h)) return;
    J.state.annual['l-pinc'] = true;
    const L = (J.state['l-pincF'] || 'L') === 'L';
    const yoy = (rows) => { const m = new Map(rows.map((r) => [+r.date.slice(0, 4), r.v]));
      return rows.filter((r) => m.has(+r.date.slice(0, 4) - 1)).map((r) => ({ date: r.date, v: (r.v / m.get(+r.date.slice(0, 4) - 1) - 1) * 100 })); };
    const s = (k) => (L ? (h[k] || []) : yoy(h[k] || []));
    J.chart('l-pinc', { off: 'l-pinc', unit: L ? 'S$ a month' : '% y/y, nominal', zero: !L, a: true,
      aria: `Singapore gross monthly income from employment, median and 20th percentile, ${L ? 'level' : 'annual change'}`, series: [
        { key: 'p50', name: 'P50, full-time', color: BLUE, dec: L ? 0 : 1, suf: L ? '' : '%', rows: s('inc_p50_lv') },
        { key: 'p20', name: 'P20, full-time', color: RED, dec: L ? 0 : 1, suf: L ? '' : '%', rows: s('inc_p20_lv') }] });
  });

  // Chart 8 (her requests 16 Dec 2026): MOM's median gross monthly income from employment incl. employer CPF of full-time
  // employed residents by industry, June (mrsd_50). Nominal: y/y of the published levels (calculated), dashed; real: deflated
  // as MOM does by annual average CPI all items, (1 + nominal) / (1 + CPI inflation) - 1 (calculated), solid. From 2007;
  // none across MOM's n.a. years. Industries chosen in the dropdown, each in its own colour; the legend shows or hides a measure.
  // opens on real only (her request 16 Dec 2026): nominal is unticked until the reader ticks it
  J.state.extOff['l-iwg'] = J.state.extOff['l-iwg'] || { n: true };
  J.drawing('l-iwg-chart', () => {
    const Lb = LAB(), C = CPIY(); if (!J.ready('l-iwg', Lb && Lb !== 'bad' ? Lb : null, C)) return;
    J.state.annual['l-iwg'] = true;
    const sel = J.state['l-iwgS'] || ['tot', 'mfg', 'con', 'fi'];
    const name = (k) => { const i = document.querySelector(`#l-iwg-view input[value="${k}"]`); return i ? i.parentElement.textContent.trim() : k; };
    const COL = [BLUE, RED, YELLOW, GREEN, '#495057', NAVY, '#ADB5BD', '#7030A0', '#F1A9A0'];
    const opts = Array.from(document.querySelectorAll('#l-iwg-view input')).map((i) => i.value).filter((k) => sel.includes(k));
    const key = (k) => (k.includes('|') ? `${k}|median_income` : `${k}||median_income`);
    const nom = (k) => { const m = Lb[key(k)] || new Map();
      return Array.from(m.entries()).sort((a, b) => a[0] - b[0]).filter(([y]) => y >= 2007 && m.has(y - 1)).map(([y, v]) => ({ date: `${y}-01-01`, v: (v / m.get(y - 1) - 1) * 100 })); };
    const real = (k) => nom(k).map((r) => { const c = C.get(+r.date.slice(0, 4)); return c == null ? null : { date: r.date, v: ((1 + r.v / 100) / (1 + c / 100) - 1) * 100 }; }).filter(Boolean);
    const series = [];
    [['r', 'Real', null, real], ['n', 'Nominal', '5 3', nom]].forEach(([m, mn, dsh, f]) => opts.forEach((k, i) => series.push({
      key: m, name: mn, nolegend: series.some((s) => s.key === m), tip: `${name(k)}, ${mn.toLowerCase()}`, color: COL[i % COL.length], dash: dsh, dec: 1, suf: '%', rows: f(k) })));
    // colour key in the dropdown: each ticked industry's swatch takes its line colour
    document.querySelectorAll('#l-iwg-view input').forEach((i) => { const sw = i.nextElementSibling; if (!sw) return; const n = opts.indexOf(i.value), c = n < 0 ? 'transparent' : COL[n % COL.length]; if (sw.style.background !== c) sw.style.background = c; });
    J.chart('l-iwg', { off: 'l-iwg', unit: '% y/y', zero: true, a: true, aria: 'Singapore median income growth by industry, nominal and real, annual', series });
  });
  // Chart 9 (her request 16 Dec 2026, brought back): MOM's total wage change excluding employer CPF by industry, %, as
  // published (mrsd_16), dashed; real: deflated by annual average CPI all items, (1 + nominal) / (1 + CPI inflation) - 1
  // (calculated), solid. Industries chosen in the dropdown, each in its own colour; the legend shows or hides a measure.
  J.drawing('l-wgi-chart', () => {
    const Lb = LAB(), C = CPIY(); if (!J.ready('l-wgi', Lb && Lb !== 'bad' ? Lb : null, C)) return;
    J.state.annual['l-wgi'] = true;
    const sel = J.state['l-wgiS'] || ['tot', 'mfg', 'con', 'fi'];
    const name = (k) => { const i = document.querySelector(`#l-wgi-view input[value="${k}"]`); return i ? i.parentElement.textContent.trim() : k; };
    const COL = [BLUE, RED, YELLOW, GREEN, '#495057', NAVY, '#ADB5BD', '#7030A0', '#F1A9A0'];
    const opts = Array.from(document.querySelectorAll('#l-wgi-view input')).map((i) => i.value).filter((k) => sel.includes(k));
    const nom = (k) => Array.from((Lb[`${k}||wage_x`] || new Map()).entries()).sort((a, b) => a[0] - b[0]).map(([y, v]) => ({ date: `${y}-01-01`, v }));
    const real = (k) => nom(k).map((r) => { const c = C.get(+r.date.slice(0, 4)); return c == null ? null : { date: r.date, v: ((1 + r.v / 100) / (1 + c / 100) - 1) * 100 }; }).filter(Boolean);
    const series = [];
    [['r', 'Real', null, real], ['n', 'Nominal', '5 3', nom]].forEach(([m, mn, dsh, f]) => opts.forEach((k, i) => series.push({
      key: m, name: mn, nolegend: series.some((s) => s.key === m), tip: `${name(k)}, ${mn.toLowerCase()}`, color: COL[i % COL.length], dash: dsh, dec: 1, suf: '%', rows: f(k) })));
    // colour key in the dropdown: each ticked industry's swatch takes its line colour
    document.querySelectorAll('#l-wgi-view input').forEach((i) => { const sw = i.nextElementSibling; if (!sw) return; const n = opts.indexOf(i.value), c = n < 0 ? 'transparent' : COL[n % COL.length]; if (sw.style.background !== c) sw.style.background = c; });
    J.chart('l-wgi', { off: 'l-wgi', unit: '% y/y', zero: true, a: true, aria: 'Singapore total wage change by industry, real and nominal, annual', series });
  });

  // Total | By type (her request 16 Dec 2026; by type: SingStat C030001, as published, from 2015)
  J.seg('l-tr', 'l-trF');
  J.drawing('l-tr-chart', () => {
    const h = HH(); if (!J.ready('l-tr', h)) return;
    J.state.annual['l-tr'] = true;
    const B = (J.state['l-trF'] || 'T') === 'B';
    const lg = document.getElementById('l-tr-lg'); if (lg && lg.hidden !== !B) lg.hidden = !B;
    if (B) {
      // hover shows each type's share of the year's total, % (calculated from the published values; her request 16 Dec 2026)
      const T = new Map((h.tr_tot || []).map((r) => [r.date, r.v]));
      const sh = (rows, name) => (rows || []).map((r) => ({ ...r, n: T.get(r.date) ? `${name} (${Math.round(r.v / T.get(r.date) * 100)}% of total)` : name }));
      J.chart('l-tr', { off: 'l-tr-B', unit: 'S$ a year', a: true, aria: 'Government transfers per household member by type, annual', series: [
        { key: 'reg', name: 'Regular', color: BLUE, bar: true, rows: sh(h.trt_reg, 'Regular') },
        { key: 'adhoc', name: 'Ad-hoc', color: RED, bar: true, rows: sh(h.trt_adhoc, 'Ad-hoc') },
        { key: 'kind', name: 'In-kind', color: YELLOW, bar: true, rows: sh(h.trt_kind, 'In-kind') },
        { key: 'tot', name: 'Total', color: GREEN, top: true, rows: (h.tr_tot || []).filter((r) => r.date >= '2015') }] });
      return;
    }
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
    const L = LAB(), h = HH(), C0 = CPIY(); if (!J.ready('l-pw', L && L !== 'bad' ? L : null, h, C0)) return;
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
    // real median income (her request 16 Dec 2026): MOM's median gross monthly income from employment incl. employer CPF of
    // full-time employed residents (mrsd_43), deflated as MOM does, by annual average CPI all items: (1 + nominal) /
    // (1 + CPI inflation) - 1 (calculated; reproduces MOM's published multi-year real changes); the latest year from
    // MOM's advance release, as published
    const C = CPIY(), lv = new Map((h.inc_p50_lv || []).map((r) => [+r.date.slice(0, 4), r.v]));
    const rmi = (h.inc_p50_lv || []).map((r) => { const y = +r.date.slice(0, 4), c = C && C.get(y); return lv.has(y - 1) && c != null ? { date: r.date, v: ((lv.get(y) / lv.get(y - 1)) / (1 + c / 100) - 1) * 100 } : null; }).filter(Boolean);
    (h.inc_p50_real_adv || []).forEach((r) => { if (!rmi.some((x) => x.date === r.date)) rmi.push({ date: r.date, v: r.v }); });
    J.chart('l-pw', { off: 'l-pw-A', unit: '% y/y', zero: true, a: true, aria: 'Singapore productivity, real wage and real median income growth, annual', series: [
      { key: 'prod', name: 'Productivity', color: BLUE, suf: '%', rows: prod },
      { key: 'rwage', name: 'Real wage', color: RED, suf: '%', rows: ann('tot||wage_real') },
      { key: 'rmi', name: 'Real median income', color: YELLOW, suf: '%', rows: rmi.filter((r) => r.date >= '2007') }] });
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
  // Chart 9: resident employment rate by age, June, as published (MOM mrsd_30; her request 16 Dec 2026)
  J.drawing('l-erate-chart', () => {
    const h = HH(); if (!J.ready('l-erate', h)) return;
    J.state.annual['l-erate'] = true;
    J.chart('l-erate', { off: 'l-erate-A', unit: '%', a: true, aria: 'Singapore resident employment rate by age, annual', series: [
      { key: 'tot', name: 'Overall', color: BLUE, suf: '%', rows: h.er_tot || [] },
      { key: 'y', name: '15–24', color: RED, suf: '%', rows: h.er_1524 || [] },
      { key: 'p', name: '25–64', color: YELLOW, suf: '%', rows: h.er_2564 || [] },
      { key: 'o', name: '65 & over', color: GREEN, suf: '%', rows: h.er_65 || [] }] });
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
  // Chart 4 (her request 16 Dec 2026): retrenchments by residential status, annual (MOM mrsd_71, as published).
  // Number: residents and non-residents stacked, '000; Retrenchments (the total) fills the latest year, which MOM has not
  // split (sum of the published quarters, M183911, calculated), or every year when the split is unticked. Incidence:
  // retrenched employees per 1,000 employees.
  J.seg('l-ret', 'l-retF');
  J.drawing('l-ret-chart', () => {
    const h = HH(), m = MAC(); if (!J.ready('l-ret', h, m)) return;
    J.state.annual['l-ret'] = true;
    const s = (k, d = 1) => (h[k] || []).map((r) => ({ date: r.date, v: r.v / d }));
    if ((J.state['l-retF'] || 'I') === 'I') {
      J.chart('l-ret', { off: 'l-ret-I', unit: 'per 1,000 employees', a: true, aria: 'Singapore incidence of retrenchment by residential status, annual', series: [
        { key: 'tot', name: 'Overall', color: RED, rows: s('ret_tot_i') },
        { key: 'res', name: 'Residents', color: BLUE, rows: s('ret_res_i') },
        { key: 'nres', name: 'Non-residents', color: YELLOW, rows: s('ret_nres_i') }] });
      return;
    }
    const off = J.state.extOff['l-ret-N'] || {}, plain = off.res && off.nres;
    const split = new Set((h.ret_res_n || []).map((r) => r.date));
    const ann = s('ret_tot_n', 1000);
    // year to date from the published quarters (thousands), for a year with no annual figure yet
    const q = m.map((r) => ({ date: r.date, v: r.v / 1000 })), last = q.length ? q[q.length - 1].date : null;
    if (last && !ann.some((r) => r.date.slice(0, 4) === last.slice(0, 4))) {
      const Y = last.slice(0, 4), qs = q.filter((r) => r.date.slice(0, 4) === Y), n = (+last.slice(5, 7) + 2) / 3;
      if (qs.length === n) ann.push({ date: `${Y}-01-01`, v: d3.sum(qs, (r) => r.v), h: true, t: `Jan–${MONQ[n - 1]} ${Y}` });
    }
    J.chart('l-ret', { off: 'l-ret-N', unit: "'000", zero: true, a: true, aria: 'Singapore retrenchments by residential status, annual', series: [
      { key: 'res', name: 'Residents', color: BLUE, bar: true, suf: 'k', rows: s('ret_res_n', 1000) },
      { key: 'nres', name: 'Non-residents', color: GREEN, bar: true, suf: 'k', rows: s('ret_nres_n', 1000) },
      { key: 'tot', name: 'Retrenchments', color: RED, bar: true, suf: 'k', rows: ann.filter((r) => plain || !split.has(r.date)) }] });
  });

  J.seg('l-er', 'l-erF');
  J.drawing('l-er-chart', () => {
    const L = LAB(), m = MAC(), hh0 = HH(); if (!J.ready('l-er', L && L !== 'bad' ? L : null, m, hh0)) return;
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
    // annual employment change split by residential status (MOM mrsd_39, as published, her request 16 Dec 2026); the
    // year to date, which MOM does not split, is the total alone
    const hh = HH(), yrs = (k) => (hh && hh !== 'bad' ? hh[k] || [] : []).map((r) => ({ date: r.date, v: r.v }));
    const split = new Set(yrs('emp_res_a').map((r) => r.date));
    // Employment change (the total): every year when residents and non-residents are both unticked (the plain view,
    // her request 16 Dec 2026), otherwise only the years MOM has not split
    const offA = J.state.extOff['l-er-A'] || {}, plain = offA.res && offA.nres;
    const tot = ytd(ann('tot||emp_chg'), qrows('tot||emp_chg_q')).filter((r) => plain || !split.has(r.date));
    J.chart('l-er', { off: 'l-er-A', unit: "'000", unitR: "'000", zero: true, a: true, aria: 'Singapore employment change by residential status and retrenchments, annual', series: [
      { key: 'res', name: 'Residents', color: BLUE, bar: true, suf: 'k', rows: yrs('emp_res_a') },
      { key: 'nres', name: 'Non-residents', color: GREEN, bar: true, suf: 'k', rows: yrs('emp_nres_a') },
      { key: 'ytd', name: 'Employment change', color: YELLOW, bar: true, suf: 'k', rows: tot },
      { key: 'ret', name: 'Retrenchments (RHS)', color: RED, right: true, top: true, suf: 'k', rows: ytd(qsum(m.map((r) => ({ date: r.date, v: r.v / 1000 }))), m.map((r) => ({ date: r.date, v: r.v / 1000 }))) }] });
  });
})();
