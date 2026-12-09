// Alternate GDP tab: high-frequency consumption and labour indicators by quarter, latest 12 quarters. Monthly data
// as published (BPS, AISI, Gaikindo via CEIC, Bank Indonesia, Kemnaker; real credit calculated in the pipeline,
// id_cons_alt), turned into quarters here (calculated): volumes summed over the quarter, indices averaged, credit at
// the quarter's last month, unemployment the quarter's survey. Each cell is coloured by comparing it with the
// previous quarter and with the same quarter a year earlier (four-way rule).
(() => {
  const J = window.JG;
  const bad = (D) => D.status === 'error' || D.status === 'connect' || D.status === 'declined';
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const COLS = [
    ['air', 'Air passengers', 'Domestic'],
    ['rail', 'Rail passengers', ''],
    ['sea', 'Sea passengers', 'Domestic'],
    ['tourists', 'Foreign tourists', 'Arrivals'],
    ['motorcycles', 'Motorcycle sales', 'Domestic'],
    ['cars', 'Motor vehicle sales', 'Wholesales'],
    ['retail', 'Retail sales', 'Real index'],
    ['credit_real', 'Consumer credit', 'Real'],
    ['confidence', 'Consumer confidence', 'Index'],
    ['wages_real', 'Wages', 'Real'],
    ['unemployment', 'Unemployment rate', '%'],
    ['layoffs', 'Layoffs', 'Persons'],
  ];
  // Production and activity table (the page's first sub-section)
  const PCOLS = [
    ['ip', 'Industrial production', 'Large and medium manufacturing'],
    ['imports_raw', 'Raw material imports', 'US$'],
    ['loans_real', 'Bank loans', 'Real, private sector'],
    ['m2', 'Broad money (M2)', ''],
  ];
  // Investment table
  const ICOLS = [
    ['imports_cap', 'Capital goods imports', 'US$'],
    ['cement', 'Cement consumption', ''],
    ['cv', 'Commercial vehicles', 'Wholesales'],
    ['trucks', 'Trucks', '5 tonnes and over'],
    ['invest', 'Investment realisation', 'Rp'],
  ];
  // Four-way rule: each quarter better or worse than the previous quarter and than the same quarter a year earlier.
  // Growth columns compare % y/y (higher is better); level columns compare the level (confidence: higher is better;
  // unemployment and layoffs: lower is better).
  const RULE = [
    ['bb', '#92D050', 'Better than previous quarter and a year ago'],
    ['bw', '#D9EDC2', 'Better than previous quarter, worse than a year ago'],
    ['wb', '#FCD9A8', 'Worse than previous quarter, better than a year ago'],
    ['ww', '#F1A9A0', 'Worse than previous quarter and a year ago'],
  ];
  const f1 = (v) => { const s = (+v).toFixed(1); return s === '-0.0' ? '0.0' : s; };
  const fi = (v) => d3.format(',.0f')(v);
  const f2 = (v) => (+v).toFixed(2);
  // every chart label not given a series colour: house ink and caption size, set inline so no other rule wins
  const ink = (svg) => svg.selectAll('text').each(function () {
    const t = d3.select(this);
    if (!t.attr('data-c')) t.attr('fill', null).style('fill', '#495057');
    t.style('font-size', 'var(--cds-font-size-caption)').style('font-family', 'Arial, var(--font-anthropic-sans), sans-serif');
  });
  const SPLIT = [['x_gasoline', 'Gasoline'], ['x_diesel', 'Diesel'], ['x_hybrid', 'Hybrid'], ['x_phev', 'Plug-in hybrid'], ['x_bev', 'Battery electric'],
    ['x_ice_non_lcgc', 'ICE, excl. LCGC'], ['x_lcgc', 'LCGC'], ['x_ev', 'Electrified (Gaikindo)']];

  // The colour key and the column headings are in the HTML.

  // How each monthly series becomes a quarter: sum (volumes), avg (indices), last (real credit growth, a stock),
  // one (unemployment: the quarter's survey month).
  const AGG = { air: 'sum', rail: 'sum', sea: 'sum', tourists: 'sum', motorcycles: 'sum', cars: 'sum', layoffs: 'sum',
    retail: 'avg', confidence: 'avg', credit_real: 'last', unemployment: 'one', wages_real: 'one',
    ip: 'avg', imports_raw: 'sum', loans_real: 'last', m2: 'last',
    imports_cap: 'sum', cement: 'sum', cv: 'sum', trucks: 'sum', invest: 'one' };
  const NQ = 12;
  const qOf = (d) => `${d.slice(0, 4)}-Q${Math.floor((+d.slice(5, 7) - 1) / 3) + 1}`;
  const qShift = (q, n) => { const t = +q.slice(0, 4) * 4 + (+q.slice(6) - 1) + n; return `${Math.floor(t / 4)}-Q${(t % 4) + 1}`; };
  const qMonths = (q) => { const y = q.slice(0, 4), m0 = (+q.slice(6) - 1) * 3; return [1, 2, 3].map((i) => `${y}-${String(m0 + i).padStart(2, '0')}-01`); };

  // Overview: the three tables in one, transposed (indicators down, quarters across), grouped by sub-section
  const GROUPS = [['Production and activity', PCOLS], ['Consumption', COLS], ['Investment', ICOLS]];
  function ovTable() { quarterTable('a-ov', GROUPS.flatMap((g) => g[1]), GROUPS); }
  // The quarter values both tables use (this page's overview and the Momentum page): null while loading, 'bad' on failure
  function qModel() {
    const D = dash.data('id_cons_monthly');
    if (bad(D)) return 'bad';
    if (D.status !== 'ok' || !D.data.length) return null;
    const by = new Map(), meta = {};
    D.data.forEach((r) => {
      const d = String(r.date).slice(0, 10);
      by.set(`${r.indicator}|${d}`, r);
      const m = meta[r.indicator] || (meta[r.indicator] = { measure: r.measure || 'yoy', better: r.better || 'up', last: '' });
      if (d > m.last) m.last = d;
    });
    const num = (x) => (x !== '' && x != null && !isNaN(+x) ? +x : null);
    // Quarter value from the months present: {v, n (months used), months, prov}. For 'sum' and 'avg' the y/y compares
    // the same months a year earlier, so a quarter still in progress is compared like for like (marked *).
    const field = (k) => (['credit_real', 'wages_real', 'loans_real', 'm2', 'invest'].includes(k) ? 'yoy' : 'value');
    const agg = (k, q, months) => {
      const ms = (months || qMonths(q)).filter((d) => num((by.get(`${k}|${d}`) || {})[field(k)]) != null);
      if (!ms.length) return null;
      const xs = ms.map((d) => num(by.get(`${k}|${d}`)[field(k)]));
      const a = AGG[k];
      const v = a === 'sum' ? d3.sum(xs) : a === 'avg' ? d3.mean(xs) : xs[xs.length - 1];
      const prov = ms.some((d) => (by.get(`${k}|${d}`) || {}).x_status === 'very provisional');
      return { v, n: ms.length, months: ms, prov };
    };
    const cell = (k, q) => {
      const cur = agg(k, q);
      if (!cur) return null;
      const lvl = (meta[k] || {}).measure === 'level';
      const partial = (AGG[k] === 'sum' || AGG[k] === 'avg') && cur.n < 3;
      if (lvl) return { x: cur.v, partial, prov: cur.prov, raw: cur };
      if (AGG[k] === 'last' || AGG[k] === 'one') return { x: cur.v, partial: false, prov: false, raw: cur };
      const ago = agg(k, null, cur.months.map((d) => `${+d.slice(0, 4) - 1}${d.slice(4)}`));
      if (!ago || ago.n !== cur.n || !ago.v) return null;
      return { x: (cur.v / ago.v - 1) * 100, partial, prov: cur.prov, raw: cur };
    };
    const show = (k, v) => (k === 'layoffs' ? fi(v) : k === 'unemployment' ? f2(v) : f1(v));
    const unitOf = (k) => ((meta[k] || {}).measure === 'level' ? (k === 'unemployment' ? '%' : '') : '%');
    const measureOf = (k) => ((meta[k] || {}).measure === 'level' ? (k === 'unemployment' ? '%' : k === 'layoffs' ? 'Persons' : 'Index') : '% y/y');
    return { by, meta, num, field, agg, cell, show, unitOf, measureOf };
  }
  function quarterTable(cid, cols, groups) {
    const tb = document.querySelector(`#${cid}-table tbody`);
    if (!tb) return;
    const M = qModel();
    if (M === 'bad') { tb.replaceChildren(); return; }
    if (!M) return;
    const { by, meta, num, cell, show, unitOf, measureOf } = M;
    const own = cols.map(([k]) => meta[k]).filter(Boolean);
    if (!own.length) return;
    const lastQ = qOf(d3.max(own, (m) => m.last));
    const qs = d3.range(NQ).map((i) => qShift(lastQ, i - NQ + 1));
    tb.replaceChildren();
    const card = document.getElementById(cid), tip = J.tip(card);
    const maxLast = d3.max(own, (m) => m.last);
    const qLabel = (q) => (qMonths(q)[2] > maxLast ? 'QTD' : `Q${q.slice(6)} ${q.slice(0, 4)}`);
    // one table cell for indicator k in quarter q
    const fill = (td, k, name, q) => {
      td.className = 'heat';
      const c = cell(k, q);
      const last = (meta[k] || {}).last || '';
      if (!c) { td.textContent = !last || qMonths(q)[0] > last ? '–' : ''; td.classList.add('na'); return; }
      td.textContent = show(k, c.x) + (c.prov ? '*' : '');
      // compare with the previous quarter that has a reading, and the same quarter a year earlier
      let pq = qShift(q, -1), pc = cell(k, pq);
      for (let i = 0; !pc && i < 3; i += 1) { pq = qShift(pq, -1); pc = cell(k, pq); }
      const yc = cell(k, qShift(q, -4));
      if (pc && yc && !c.prov) {
        const up = (meta[k] || {}).better !== 'down';
        const bt = (a, b) => (up ? a >= b : a <= b);
        const code = (bt(c.x, pc.x) ? 'b' : 'w') + (bt(c.x, yc.x) ? 'b' : 'w');
        td.style.background = RULE.find((x) => x[0] === code)[1];
      }
      td.style.color = '#1a1a1a';
      td.addEventListener('mousemove', (e) => {
        const lines = [[null, `${name}: `, `${show(k, c.x)}${unitOf(k)}`]];
        if (c.partial) lines.push([null, 'Months: ', c.raw.months.map((d) => MON[+d.slice(5, 7) - 1]).join(', ')]);
        if (c.prov) lines.push([null, 'Status: ', 'very provisional']);
        if (AGG[k] === 'sum' && k !== 'layoffs') lines.push([null, (k === 'imports_raw' || k === 'imports_cap') ? 'Total, US$ million: ' : k === 'cement' ? 'Total, thousand tonnes: ' : k === 'cv' || k === 'trucks' ? 'Total, units: ' : 'Total: ', fi(c.raw.v)]);
        if (k === 'retail' || k === 'ip') lines.push([null, 'Index, average: ', f1(c.raw.v)]);
        if (k === 'wages_real') {
          const d = c.raw.months[0], r = by.get(`wages_real|${d}`);
          lines.push([null, 'Survey: ', `${MON[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`]);
          if (r && num(r.value) != null) lines.push([null, 'Nominal, Rp a month: ', fi(r.value)]);
        }
        if (k === 'cars') {
          SPLIT.forEach(([f, l]) => {
            const xs = c.raw.months.map((d) => num((by.get(`cars|${d}`) || {})[f]));
            if (xs.every((x) => x != null)) lines.push([null, `${l}: `, fi(d3.sum(xs))]);
          });
        }
        const b = card.getBoundingClientRect();
        J.showTip(card, tip, `Q${q.slice(6)} ${q.slice(0, 4)}`, lines, e.clientX - b.left, e.clientY - b.top);
      });
      td.addEventListener('mouseleave', () => { tip.style.display = 'none'; });
    };
    if (groups) {
      // transposed: header row of quarters, then a heading row per group and a row per indicator
      const th = document.querySelector(`#${cid}-table thead`);
      if (th) {
        th.replaceChildren();
        const hr = th.insertRow();
        ['', ''].concat(qs.map(qLabel)).forEach((t) => { const h = document.createElement('th'); h.textContent = t; hr.appendChild(h); });
      }
      groups.forEach(([label, gcols]) => {
        const gr = tb.insertRow(); gr.className = 'a-grp';
        const g = gr.insertCell(); g.colSpan = qs.length + 2; g.textContent = label;
        gcols.forEach(([k, name, sub]) => {
          const tr = tb.insertRow();
          const n = tr.insertCell(); n.className = 'a-ind'; const sb = ['%', 'Persons', 'Index'].includes(sub) ? '' : sub;  // the measure column says these
          n.textContent = sb ? `${name} (${/^(US\$|Rp)$/.test(sb) ? sb : sb.charAt(0).toLowerCase() + sb.slice(1)})` : name;
          const u = tr.insertCell(); u.className = 'a-unit'; u.textContent = measureOf(k);
          qs.forEach((q) => fill(tr.insertCell(), k, name, q));
        });
      });
      return;
    }
    qs.forEach((q) => {
      const tr = tb.insertRow();
      tr.insertCell().textContent = qLabel(q);
      cols.forEach(([k, name]) => fill(tr.insertCell(), k, name, q));
    });
  }

  // Line charts of monthly series on one axis: consumer confidence and its two sub-indices; consumer expectations
  // and its three components (indices, dashed line at 100); real retail sales and real consumer credit (% y/y).
  const LINES = {
    'a-conf': { unit: 'Index', ref: 100, fmt: f1, series: [
      { key: 'confidence', name: 'Consumer confidence', color: '#1A2564' },
      { key: 'ike', name: 'Current economic conditions', color: '#BD1B21' },
      { key: 'iek', name: 'Consumer expectations', color: '#0C84FF' }] },
    'a-exp': { unit: 'Index', ref: 100, fmt: f1, series: [
      { key: 'iek', name: 'Consumer expectations', color: '#1A2564' },
      { key: 'iep', name: 'Income', color: '#BD1B21' },
      { key: 'ieklk', name: 'Job availability', color: '#0C84FF' },
      { key: 'ieku', name: 'Business activity', color: '#FFC000' }] },
    'a-cind': { unit: '% y/y', ref: 0, fmt: f1, pct: true, series: [
      { key: 'retail', name: 'Real retail sales', color: '#BD1B21', field: 'yoy' },
      { key: 'credit_real', name: 'Real consumer credit', color: '#0C84FF', field: 'yoy' }] },
    // survey readings (February and August; also May and November from 2025): joined, with a marker on each
    // ma: a moving average of another series of this chart, over that many consecutive months (calculated)
    'a-prodc': { unit: '% y/y', ref: 0, fmt: f1, pct: true, series: [
      { key: 'ip', name: 'IP y/y', tip: 'IP y/y', color: '#0C84FF', field: 'yoy' },
      { key: 'ip_ma6', name: 'IP 6mma', tip: 'IP 6mma', color: '#BD1B21', ma: 6, of: 'ip', dash: '5 3' },
      { key: 'palm', name: 'Palm oil y/y', color: '#FFC000', field: 'yoy', hidden: true },  // hidden: feeds the 6mma only
      { key: 'palm_ma6', name: 'Palm oil 6mma', tip: 'Palm oil 6mma', color: '#92D050', ma: 6, of: 'palm', dash: '5 3' }],
    },
    // 4-quarter moving averages of the y/y rates (calculated); the quarterly y/y series are hidden inputs
    'a-mfgq': { unit: '% y/y, 4-quarter average', ref: 0, fmt: f1, pct: true, series: [
      { key: 'ip_q', name: 'IP y/y', color: '#0C84FF', field: 'yoy', q: true, hidden: true },
      { key: 'mfg_va', name: 'Mfg y/y', color: '#FFC000', field: 'yoy', q: true, hidden: true },
      { key: 'mfg_xfb', name: 'Mfg ex-F&B y/y', color: '#BD1B21', field: 'yoy', q: true, hidden: true },
      { key: 'ip_q4', name: 'IP', tip: 'IP, 4-quarter average', color: '#0C84FF', ma: 4, step: 3, of: 'ip_q', q: true },
      { key: 'mfg_q4', name: 'Mfg', tip: 'Mfg, 4-quarter average', color: '#FFC000', ma: 4, step: 3, of: 'mfg_va', q: true },
      { key: 'xfb_q4', name: 'Mfg ex-F&B', tip: 'Mfg ex-F&B, 4-quarter average', color: '#BD1B21', ma: 4, step: 3, of: 'mfg_xfb', q: true }] },
    'a-invc': { unit: '% y/y', ref: 0, fmt: f1, pct: true, series: [
      { key: 'cement', name: 'Cement consumption', color: '#1A2564', field: 'yoy' },
      { key: 'imports_cap', name: 'Capital goods imports', color: '#0C84FF', field: 'yoy' }] },
    'a-cvc': { unit: '% y/y', ref: 0, fmt: f1, pct: true, series: [
      { key: 'cv', name: 'Commercial vehicles', color: '#1A2564', field: 'yoy' },
      { key: 'trucks', name: 'Trucks', color: '#BD1B21', field: 'yoy' }] },
    'a-realc': { unit: '% y/y', ref: 0, fmt: f1, pct: true, series: [
      { key: 'invest', name: 'Total (Rp)', color: '#1A2564', field: 'yoy', q: true },
      { key: 'invest_ddi', name: 'Domestic (Rp)', color: '#FFC000', field: 'yoy', q: true },
      { key: 'invest_fdi', name: 'Foreign (US$)', color: '#0C84FF', field: 'yoy', q: true }] },
    // q: a quarterly series dated at the quarter's middle month (marker on each quarter; hover names the quarter)
    'a-rawc': { unit: '% y/y', ref: 0, fmt: f1, pct: true, series: [
      { key: 'imports_raw', name: 'Raw material imports', color: '#1A2564', field: 'yoy' },
      { key: 'ppi_mfg', name: 'Producer prices, manufacturing', color: '#BD1B21', field: 'yoy', q: true }] },
    'a-credit': { unit: '% y/y', ref: 0, fmt: f1, pct: true, series: [
      { key: 'loans', name: 'Nominal', color: '#1A2564', field: 'yoy' },
      { key: 'loans_real', name: 'Real', color: '#BD1B21', field: 'yoy' }] },
    'a-luse': { unit: '% y/y', ref: 0, fmt: f1, pct: true, series: [
      { key: 'lu_total', name: 'Total', color: '#FFC000', field: 'yoy' },
      { key: 'lu_inv', name: 'Investment', color: '#92D050', field: 'yoy' },
      { key: 'lu_wc', name: 'Working cap.', tip: 'Working capital', color: '#0C84FF', field: 'yoy' },
      { key: 'lu_cons', name: 'Consumption', color: '#BD1B21', field: 'yoy' }] },
    'a-money': { unit: '% y/y', ref: 0, fmt: f1, pct: true, series: [
      { key: 'm2', name: 'Broad money (M2)', color: '#1A2564', field: 'yoy' }] },
    'a-wage': { unit: '% y/y', ref: 0, fmt: f1, pct: true, join: true, series: [
      { key: 'wages_real', name: 'Real wage growth', color: '#1A2564', field: 'yoy' }] },
  };
  J.state.lineOff = J.state.lineOff || {};
  function lineChart(id) {
    const cfg = LINES[id];
    const box = document.getElementById(`${id}-chart`);
    if (!box) return;
    const D = dash.data('id_cons_monthly');
    if (bad(D)) { box.replaceChildren(); return; }
    if (D.status !== 'ok') return;
    const off = J.state.lineOff[id] || (J.state.lineOff[id] = {});
    const dt = (d) => new Date(d + 'T00:00:00Z');
    const series0 = cfg.series.map((c) => ({ ...c, rows: D.data.filter((r) => r.indicator === c.key && r[c.field || 'value'] !== '' && r[c.field || 'value'] != null)
      // quarterly series are stored at mid-quarter; plot them at the quarter's first month so a line starts on the axis
      .map((r) => { const d = String(r.date).slice(0, 10); return { date: c.q ? `${d.slice(0, 5)}${String(+d.slice(5, 7) - 1).padStart(2, '0')}-01` : d, v: +r[c.field || 'value'] }; })
      .filter((r) => isFinite(r.v))
      .sort((p, q) => (p.date < q.date ? -1 : 1)) }));
    series0.forEach((c) => {
      if (!c.ma) return;
      const src = series0.find((s) => s.key === c.of).rows;
      const mn = (d) => +d.slice(0, 4) * 12 + +d.slice(5, 7);
      c.rows = src.slice(c.ma - 1).map((r, i) => ({ r, w: src.slice(i, i + c.ma) }))
        .filter(({ r, w }) => mn(r.date) - mn(w[0].date) === (c.ma - 1) * (c.step || 1))
        .map(({ r, w }) => ({ date: r.date, v: d3.mean(w, (x) => x.v) }));
    });
    const months = Array.from(new Set(series0.flatMap((c) => c.rows.map((r) => r.date)))).sort().map((date) => ({ date }));
    const win = J.slice(months, id);
    const lg = document.getElementById(`${id}-legend`);
    if (lg) {
      lg.replaceChildren();
      const rowOf = {};
      (cfg.groups || []).forEach(([label, keys]) => {
        const row = document.createElement('div'); row.className = 'ad-lgrow';
        if (label) { const l = document.createElement('span'); l.className = 'ad-lglab'; l.textContent = `${label}:`; row.appendChild(l); }
        lg.appendChild(row);
        keys.forEach((k) => { rowOf[k] = row; });
      });
      cfg.series.filter((c) => !c.hidden).forEach((c) => {
        const on = !off[c.key];
        const b = document.createElement('button'); b.type = 'button'; b.className = 'ad-chk'; b.setAttribute('aria-pressed', String(on));
        b.innerHTML = `<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><rect x="0.5" y="0.5" width="11" height="11" fill="none" stroke="#495057"/>${on ? '<path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="#495057" stroke-width="1.4"/>' : ''}</svg><span class="ad-dot" style="background:${c.color}"></span>`;
        b.append(document.createTextNode(c.name));
        b.addEventListener('click', () => { off[c.key] = on; dash.draw(`${id}-chart`); });
        (rowOf[c.key] || lg).appendChild(b);
      });
    }
    box.replaceChildren();
    if (!win.length) return;
    const d0 = win[0].date, d1 = win[win.length - 1].date;
    const ser = series0.filter((c) => !off[c.key] && !c.hidden).map((c) => ({ ...c, rows: c.rows.filter((r) => r.date >= d0 && r.date <= d1) })).filter((c) => c.rows.length);
    if (!ser.length) return;
    const W = box.clientWidth, H = J.H(box, 340), m = { t: 28, r: 18, b: 26, l: 40 };
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('class', 'ad-chart');
    // sparse readings start in February: open the axis on 1 January so it begins with a year label
    const t0 = (cfg.join || cfg.series.some((c) => c.q)) ? new Date(Date.UTC(dt(d0).getUTCFullYear(), 0, 1)) : dt(d0), t1 = dt(d1);
    const x = d3.scaleUtc([t0, t1], [m.l, W - m.r]);
    const vals = ser.flatMap((c) => c.rows.map((r) => r.v));
    const y = d3.scaleLinear([Math.min(cfg.ref, d3.min(vals)), Math.max(cfg.ref, d3.max(vals))], [H - m.b, m.t]).nice(6);
    svg.append('g').selectAll('line').data(y.ticks(6)).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y).attr('y2', y).attr('stroke', 'var(--ad-grid)');
    const refLine = svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(cfg.ref)).attr('y2', y(cfg.ref)).attr('stroke', '#495057');
    if (cfg.ref) refLine.attr('stroke-dasharray', '4 3');
    const ya = svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickSize(0).tickPadding(8).tickFormat(d3.format('.0f')));
    ya.attr('font-size', null).attr('font-family', null); ya.select('.domain').attr('stroke', '#495057');
    svg.append('text').attr('x', 0).attr('y', m.t - 14).text(cfg.unit);
    const y0 = t0.getUTCFullYear() + (t0.getUTCMonth() === 0 ? 0 : 1), y1 = t1.getUTCFullYear();
    const pxYear = (W - m.l - m.r) / Math.max(1, (t1 - t0) / 3.156e10), step = [1, 2, 5, 10].find((k) => k * pxYear >= 40) || 10;
    const xa = svg.append('g').attr('transform', `translate(0,${H - m.b})`);
    xa.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('stroke', '#495057');
    // the first labelled year is the first January shown; labels every step years from it
    d3.range(y0, y1 + 1).forEach((yy) => {
      const px = x(Date.UTC(yy, 0, 1)), major = (yy - y0) % step === 0;
      xa.append('line').attr('x1', px).attr('x2', px).attr('y2', major ? 5 : 2.5).attr('stroke', '#495057');
      if (major) xa.append('text').attr('x', px).attr('y', 17).attr('text-anchor', 'middle').text(yy);
    });
    ser.slice().reverse().forEach((c) => {
      const runs = []; let cur = [];
      c.rows.forEach((r, i) => { if (i && !cfg.join && (dt(r.date) - dt(c.rows[i - 1].date)) / 864e5 > (c.q ? 100 : 32)) { runs.push(cur); cur = []; } cur.push(r); });
      runs.push(cur);
      const line = d3.line().x((r) => x(dt(r.date))).y((r) => y(r.v));
      runs.forEach((p) => {
        if (p.length > 1) svg.append('path').attr('d', line(p)).attr('fill', 'none').attr('stroke', c.color).attr('stroke-width', 2).attr('stroke-dasharray', c.dash || null);
        else svg.append('circle').attr('cx', x(dt(p[0].date))).attr('cy', y(p[0].v)).attr('r', 2.5).attr('fill', c.color);
      });
      if ((cfg.join || c.q) && (W - m.l - m.r) / c.rows.length >= 14) {
        svg.append('g').selectAll('circle').data(c.rows).join('circle').attr('cx', (r) => x(dt(r.date))).attr('cy', (r) => y(r.v)).attr('r', 2.5).attr('fill', c.color);
      }
    });
    ink(svg);
    const card = document.getElementById(id), tip = J.tip(card);
    const rule = svg.append('line').attr('y1', m.t).attr('y2', H - m.b).attr('stroke', '#495057').attr('stroke-dasharray', '3 3').attr('display', 'none');
    svg.append('rect').attr('x', m.l).attr('width', W - m.l - m.r).attr('height', H).attr('fill', 'transparent')
      .on('mousemove', (ev) => {
        const [mx, my] = d3.pointer(ev), t = x.invert(mx);
        let k = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + (t.getUTCDate() > 15 ? 1 : 0), 1)).toISOString().slice(0, 10);
        if (cfg.join) {  // sparse readings: the nearest one
          const all = ser.flatMap((c) => c.rows);
          if (all.length) k = all.reduce((a, b) => (Math.abs(dt(b.date) - t) < Math.abs(dt(a.date) - t) ? b : a)).date;
        }
        rule.attr('display', null).attr('x1', x(dt(k))).attr('x2', x(dt(k)));
        // a quarterly series answers for any month of its quarter
        const qk = (d) => `${d.slice(0, 4)}-${Math.floor((+d.slice(5, 7) - 1) / 3)}`;
        const hit = ser.map((c) => ({ c, r: c.rows.find((r) => (c.q ? qk(r.date) === qk(k) : r.date === k)) })).filter((h) => h.r)
          .sort((a, b) => Math.abs(y(a.r.v) - my) - Math.abs(y(b.r.v) - my))[0];
        if (!hit) { tip.style.display = 'none'; return; }
        const cr = card.getBoundingClientRect();
        const ttl = hit.c.q ? `Q${Math.floor((+k.slice(5, 7) - 1) / 3) + 1} ${k.slice(0, 4)}` : `${MON[+k.slice(5, 7) - 1]} ${k.slice(0, 4)}`;
        J.showTip(card, tip, ttl, [[hit.c.color, `${hit.c.tip || hit.c.name}: `, cfg.fmt(hit.r.v) + (cfg.pct ? '%' : '')]], ev.clientX - cr.left, ev.clientY - cr.top);
      })
      .on('mouseleave', () => { rule.attr('display', 'none'); tip.style.display = 'none'; });
  }

  // Chart 5: open unemployment rate, BPS Sakernas, as published: February and August each year, also May and
  // November from 2025. Each survey is a point; the line joins them.
  J.state.unOff = J.state.unOff || {};
  function unempChart() {
    const box = document.getElementById('a-unemp-chart');
    if (!box) return;
    const D = dash.data('id_cons_monthly');
    if (bad(D)) { box.replaceChildren(); return; }
    if (D.status !== 'ok') return;
    const dt = (d) => new Date(d + 'T00:00:00Z');
    const all = D.data.filter((r) => r.indicator === 'unemployment' && r.value !== '' && r.value != null)
      .map((r) => ({ date: String(r.date).slice(0, 10), v: +r.value })).filter((r) => isFinite(r.v)).sort((p, q) => (p.date < q.date ? -1 : 1));
    const rows = J.slice(all, 'a-unemp');
    const C = { key: 'un', name: 'Unemployment rate', color: '#BD1B21' };
    const lg = document.getElementById('a-unemp-legend');
    if (lg) {
      lg.replaceChildren();
      const on = !J.state.unOff.un;
      const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'ad-chk'; bt.setAttribute('aria-pressed', String(on));
      bt.innerHTML = `<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><rect x="0.5" y="0.5" width="11" height="11" fill="none" stroke="#495057"/>${on ? '<path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="#495057" stroke-width="1.4"/>' : ''}</svg><span class="ad-dot" style="background:${C.color}"></span>`;
      bt.append(document.createTextNode(C.name));
      bt.addEventListener('click', () => { J.state.unOff.un = on; dash.draw('a-unemp-chart'); });
      lg.appendChild(bt);
    }
    box.replaceChildren();
    if (J.state.unOff.un || rows.length < 2) return;
    const W = box.clientWidth, H = J.H(box, 340), m = { t: 28, r: 18, b: 26, l: 40 };
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('class', 'ad-chart');
    const t0 = dt(rows[0].date), t1 = dt(rows[rows.length - 1].date);
    const x = d3.scaleUtc([t0, t1], [m.l, W - m.r]);
    const y = d3.scaleLinear([Math.min(0, d3.min(rows, (r) => r.v)), d3.max(rows, (r) => r.v)], [H - m.b, m.t]).nice(6);
    svg.append('g').selectAll('line').data(y.ticks(6)).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y).attr('y2', y).attr('stroke', 'var(--ad-grid)');
    const ya = svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickSize(0).tickPadding(8).tickFormat(d3.format('.0f')));
    ya.attr('font-size', null).attr('font-family', null); ya.select('.domain').attr('stroke', '#495057');
    svg.append('text').attr('x', 0).attr('y', m.t - 14).text('% of labour force');
    const y0 = t0.getUTCFullYear() + (t0.getUTCMonth() === 0 ? 0 : 1), y1 = t1.getUTCFullYear();
    const pxYear = (W - m.l - m.r) / Math.max(1, (t1 - t0) / 3.156e10), step = [1, 2, 5, 10].find((k) => k * pxYear >= 40) || 10;
    const xa = svg.append('g').attr('transform', `translate(0,${H - m.b})`);
    xa.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('stroke', '#495057');
    d3.range(y0, y1 + 1).forEach((yy) => {
      const px = x(Date.UTC(yy, 0, 1)), major = (yy - y0) % step === 0;
      xa.append('line').attr('x1', px).attr('x2', px).attr('y2', major ? 5 : 2.5).attr('stroke', '#495057');
      if (major) xa.append('text').attr('x', px).attr('y', 17).attr('text-anchor', 'middle').text(yy);
    });
    svg.append('path').attr('d', d3.line().x((r) => x(dt(r.date))).y((r) => y(r.v))(rows)).attr('fill', 'none').attr('stroke', C.color).attr('stroke-width', 2);
    if ((W - m.l - m.r) / rows.length >= 14) {
      svg.append('g').selectAll('circle').data(rows).join('circle').attr('cx', (r) => x(dt(r.date))).attr('cy', (r) => y(r.v)).attr('r', 2.5).attr('fill', C.color);
    }
    ink(svg);
    const card = document.getElementById('a-unemp'), tip = J.tip(card);
    const rule = svg.append('line').attr('y1', m.t).attr('y2', H - m.b).attr('stroke', '#495057').attr('stroke-dasharray', '3 3').attr('display', 'none');
    svg.append('rect').attr('x', m.l).attr('width', W - m.l - m.r).attr('height', H).attr('fill', 'transparent')
      .on('mousemove', (ev) => {
        const [mx] = d3.pointer(ev), t = x.invert(mx);
        const r = rows.reduce((a, c) => (Math.abs(dt(c.date) - t) < Math.abs(dt(a.date) - t) ? c : a));
        rule.attr('display', null).attr('x1', x(dt(r.date))).attr('x2', x(dt(r.date)));
        const cr = card.getBoundingClientRect();
        J.showTip(card, tip, r.date < '2005-01-01' ? r.date.slice(0, 4) : `${MON[+r.date.slice(5, 7) - 1]} ${r.date.slice(0, 4)}`, [[C.color, `${C.name}: `, `${f2(r.v)}%`]], ev.clientX - cr.left, ev.clientY - cr.top);
      })
      .on('mouseleave', () => { rule.attr('display', 'none'); tip.style.display = 'none'; });
  }

  // Chart 2: motor vehicle wholesales (Gaikindo), annual totals of the monthly figures or their annual change
  // (toggle), both calculated. The current year is year to date and its change is against
  // the same months a year earlier.
  function carChart() {
    const box = document.getElementById('a-car-chart');
    if (!box) return;
    const D = dash.data('id_cons_monthly');
    if (bad(D)) { box.replaceChildren(); return; }
    if (D.status !== 'ok') return;
    const mon = new Map();
    D.data.forEach((r) => { if (r.indicator === 'cars' && r.value !== '' && r.value != null && isFinite(+r.value)) mon.set(String(r.date).slice(0, 7), +r.value); });
    if (!mon.size) { box.replaceChildren(); return; }
    const last = Array.from(mon.keys()).sort().pop(), ly = +last.slice(0, 4), lm = +last.slice(5, 7);
    const sumY = (y, upto) => { const xs = d3.range(1, upto + 1).map((mm) => mon.get(`${y}-${String(mm).padStart(2, '0')}`)); return xs.every((v) => v != null) ? d3.sum(xs) : null; };
    const ys = Array.from(new Set(Array.from(mon.keys()).map((k) => +k.slice(0, 4)))).sort((p, q) => p - q);
    const all = ys.map((y) => {
      const ytd = y === ly && lm < 12, upto = ytd ? lm : 12, v = sumY(y, upto), pv = sumY(y - 1, upto);
      return v == null ? null : { date: `${y}-01-01`, y, ytd, v: v / 1e6, pv: pv == null ? null : pv / 1e6, g: pv ? (v / pv - 1) * 100 : null };
    }).filter(Boolean);
    const rows = J.slice(all, 'a-car');
    box.replaceChildren();
    if (!rows.length) return;
    // one view at a time (toggle): Level, bars in million units; Annual change, bars in % y/y with a zero line
    const chg = J.state.carView === 'g';
    const W = box.clientWidth, H = J.H(box, 340), m = { t: 28, r: 18, b: 26, l: 40 };
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('class', 'ad-chart');
    const lab = (r) => (r.ytd ? 'YTD' : String(r.y));
    const val = (r) => (chg ? r.g : r.v);
    const pts = rows.filter((r) => val(r) != null);
    const x = d3.scaleBand(rows.map(lab), [m.l, W - m.r]).paddingInner(0.25).paddingOuter(0);
    const y = d3.scaleLinear([Math.min(0, d3.min(pts, val)), Math.max(0, d3.max(pts, val))], [H - m.b, m.t]).nice(6);
    svg.append('g').selectAll('line').data(y.ticks(6)).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y).attr('y2', y).attr('stroke', 'var(--ad-grid)');
    const ya = svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickSize(0).tickPadding(8).tickFormat(d3.format(chg ? '.0f' : '.1f')));
    ya.attr('font-size', null).attr('font-family', null); ya.select('.domain').attr('stroke', '#495057');
    svg.append('text').attr('x', 0).attr('y', m.t - 14).text(chg ? '% y/y' : 'Million units');
    const step = [1, 2, 5, 10].find((k) => k * x.step() >= 40) || 10;
    const xa = svg.append('g').attr('transform', `translate(0,${y(0)})`);
    const xb = svg.append('g').attr('transform', `translate(0,${H - m.b})`);
    xa.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('stroke', '#495057');
    // labels every step years from the first bar; the YTD bar is always labelled, and a regular label too close to it is dropped
    const nn = rows.length, ytdAt = rows[nn - 1].ytd ? nn - 1 : -1;
    rows.forEach((r, i) => {
      const px = x(lab(r)) + x.bandwidth() / 2;
      const show = i === ytdAt || (i % step === 0 && (ytdAt < 0 || (ytdAt - i) * x.step() >= 45));
      xb.append('line').attr('x1', px).attr('x2', px).attr('y2', show ? 5 : 2.5).attr('stroke', '#495057');
      if (show) xb.append('text').attr('x', px).attr('y', 17).attr('text-anchor', 'middle').text(lab(r));
    });
    if (chg) xb.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('stroke', '#495057');
    ink(svg);
    const card = document.getElementById('a-car'), tip = J.tip(card);
    svg.append('g').selectAll('rect').data(pts).join('rect')
      .attr('x', (r) => x(lab(r))).attr('width', x.bandwidth())
      .attr('y', (r) => Math.min(y(0), y(val(r)))).attr('height', (r) => Math.abs(y(0) - y(val(r)))).attr('fill', '#0C84FF')
      .on('mousemove', (ev, r) => {
        const lines = chg ? [['#0C84FF', 'Annual change: ', `${f1(r.g)}%`]] : [['#0C84FF', 'Motor vehicle sales: ', `${d3.format(',.0f')(r.v * 1000)} thousand`]];
        if (r.ytd) {
          if (r.pv != null) lines.push([null, `Jan–${MON[lm - 1]} ${r.y - 1}: `, `${d3.format(',.0f')(r.pv * 1000)} thousand`]);
        }
        const cr = card.getBoundingClientRect();
        J.showTip(card, tip, r.ytd ? `Jan–${MON[lm - 1]} ${r.y}` : String(r.y), lines, ev.clientX - cr.left, ev.clientY - cr.top);
      })
      .on('mouseleave', () => { tip.style.display = 'none'; });
  }
  (function () {
    const el = document.getElementById('a-car-seg'); if (!el) return;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      J.state.carView = b.dataset.v;
      el.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      dash.draw('a-car-chart');
    });
  })();

  J.drawing('a-ov-table', ovTable);
  J.drawing('a-invc-chart', () => lineChart('a-invc'));
  J.drawing('a-cvc-chart', () => lineChart('a-cvc'));
  J.drawing('a-realc-chart', () => lineChart('a-realc'));
  J.drawing('a-prodc-chart', () => lineChart('a-prodc'));
  J.drawing('a-rawc-chart', () => lineChart('a-rawc'));
  J.drawing('a-mfgq-chart', () => lineChart('a-mfgq'));
  J.drawing('a-credit-chart', () => lineChart('a-credit'));
  J.drawing('a-money-chart', () => lineChart('a-money'));
  J.drawing('a-luse-chart', () => lineChart('a-luse'));
  J.drawing('a-conf-chart', () => lineChart('a-conf'));
  J.drawing('a-exp-chart', () => lineChart('a-exp'));
  J.drawing('a-cind-chart', () => lineChart('a-cind'));
  J.drawing('a-car-chart', carChart);
  J.drawing('a-unemp-chart', unempChart);
  J.drawing('a-wage-chart', () => lineChart('a-wage'));
  J.redrawAlt = () => J.redrawPage('alt');
  // for the Momentum page (momentum.js)
  J.idq = { GROUPS, AGG, MON, qModel, qOf, qShift, qMonths, f1, fi, f2 };
})();
