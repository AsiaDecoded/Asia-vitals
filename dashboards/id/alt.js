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
    ['sea', 'Sea passengers', 'Domestic, 5 ports'],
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
  const SPLIT = [['x_gasoline', 'Gasoline'], ['x_diesel', 'Diesel'], ['x_hybrid', 'Hybrid'], ['x_phev', 'Plug-in hybrid'], ['x_bev', 'Battery electric'],
    ['x_ice_non_lcgc', 'ICE, excl. LCGC'], ['x_lcgc', 'LCGC'], ['x_ev', 'Electrified (Gaikindo)']];

  function legend() {
    const el = document.getElementById('a-cons-legend');
    if (!el || el.childElementCount) return;
    RULE.forEach(([, c, t]) => {
      const s = document.createElement('span'); s.className = 'a-key';
      const i = document.createElement('i'); i.style.background = c;
      s.append(i, document.createTextNode(t)); el.appendChild(s);
    });
  }

  // How each monthly series becomes a quarter: sum (volumes), avg (indices), last (real credit growth, a stock),
  // one (unemployment: the quarter's survey month).
  const AGG = { air: 'sum', rail: 'sum', sea: 'sum', tourists: 'sum', motorcycles: 'sum', cars: 'sum', layoffs: 'sum',
    retail: 'avg', confidence: 'avg', credit_real: 'last', unemployment: 'one', wages_real: 'one' };
  const NQ = 12;
  const qOf = (d) => `${d.slice(0, 4)}-Q${Math.floor((+d.slice(5, 7) - 1) / 3) + 1}`;
  const qShift = (q, n) => { const t = +q.slice(0, 4) * 4 + (+q.slice(6) - 1) + n; return `${Math.floor(t / 4)}-Q${(t % 4) + 1}`; };
  const qMonths = (q) => { const y = q.slice(0, 4), m0 = (+q.slice(6) - 1) * 3; return [1, 2, 3].map((i) => `${y}-${String(m0 + i).padStart(2, '0')}-01`); };

  function consTable() {
    const tbl = document.getElementById('a-cons-table');
    if (!tbl) return;
    const D = dash.data('id_cons_monthly');
    if (bad(D)) { tbl.replaceChildren(); return; }
    if (D.status !== 'ok' || !D.data.length) return;
    legend();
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
    const field = (k) => (k === 'credit_real' || k === 'wages_real' ? 'yoy' : 'value');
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
    const lastQ = qOf(d3.max(Object.values(meta), (m) => m.last));
    const qs = d3.range(NQ).map((i) => qShift(lastQ, i - NQ + 1));
    const show = (k, v) => (k === 'layoffs' ? fi(v) : k === 'unemployment' ? f2(v) : f1(v));
    const unitOf = (k) => ((meta[k] || {}).measure === 'level' ? (k === 'unemployment' ? '%' : '') : '%');
    tbl.replaceChildren();
    const hd = tbl.createTHead();
    const h1 = hd.insertRow(), h2 = hd.insertRow(); h2.className = 'a-sub';
    const th = (row, t) => { const c = document.createElement('th'); c.textContent = t; row.appendChild(c); return c; };
    th(h1, ''); th(h2, '');
    COLS.forEach(([k, n, s]) => { th(h1, n); th(h2, (meta[k] || {}).measure === 'level' ? s : `${s ? s + ', ' : ''}% y/y`); });
    const tb = tbl.createTBody();
    const card = document.getElementById('a-cons'), tip = J.tip(card);
    qs.forEach((q) => {
      const tr = tb.insertRow();
      // a quarter whose last month no indicator has reached yet is quarter to date
      const maxLast = d3.max(Object.values(meta), (m) => m.last);
      tr.insertCell().textContent = `Q${q.slice(6)} ${q.slice(0, 4)}${qMonths(q)[2] > maxLast ? ' QTD' : ''}`;
      COLS.forEach(([k, name]) => {
        const td = tr.insertCell(); td.className = 'heat';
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
          if (AGG[k] === 'sum' && k !== 'layoffs') lines.push([null, 'Total: ', fi(c.raw.v)]);
          if (k === 'retail') lines.push([null, 'Index, average: ', f1(c.raw.v)]);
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
          J.showTip(card, tip, '', lines, e.clientX - b.left, e.clientY - b.top);
        });
        td.addEventListener('mouseleave', () => { tip.style.display = 'none'; });
      });
    });
  }

  // Chart 1: consumer confidence index (IKK), monthly, as published; 100 divides optimism from pessimism.
  J.state.confOff = J.state.confOff || {};
  const CONF = [{ key: 'ikk', name: 'Consumer confidence index', color: '#1A2564' }];
  function confChart() {
    const box = document.getElementById('a-conf-chart');
    if (!box) return;
    const D = dash.data('id_cons_monthly');
    if (bad(D)) { box.replaceChildren(); return; }
    if (D.status !== 'ok') return;
    const all = D.data.filter((r) => r.indicator === 'confidence' && r.value !== '' && r.value != null)
      .map((r) => ({ date: String(r.date).slice(0, 10), v: +r.value })).filter((r) => isFinite(r.v)).sort((p, q) => (p.date < q.date ? -1 : 1));
    const rows = J.slice(all, 'a-conf');
    const lg = document.getElementById('a-conf-legend');
    if (lg) {
      lg.replaceChildren();
      CONF.forEach((s) => {
        const on = !J.state.confOff[s.key];
        const b = document.createElement('button'); b.type = 'button'; b.className = 'ad-chk'; b.setAttribute('aria-pressed', String(on));
        b.innerHTML = `<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><rect x="0.5" y="0.5" width="11" height="11" fill="none" stroke="#495057"/>${on ? '<path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="#495057" stroke-width="1.4"/>' : ''}</svg><span class="ad-dot" style="background:${s.color}"></span>`;
        b.append(document.createTextNode(s.name));
        b.addEventListener('click', () => { J.state.confOff[s.key] = on; confChart(); });
        lg.appendChild(b);
      });
    }
    box.replaceChildren();
    if (J.state.confOff.ikk || rows.length < 2) return;
    const W = box.clientWidth, H = J.H(box, 340), m = { t: 28, r: 18, b: 26, l: 40 };
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('class', 'ad-chart');
    const dt = (d) => new Date(d + 'T00:00:00Z');
    const t0 = dt(rows[0].date), t1 = dt(rows[rows.length - 1].date);
    const y = d3.scaleLinear([Math.min(100, d3.min(rows, (r) => r.v)), Math.max(100, d3.max(rows, (r) => r.v))], [H - m.b, m.t]).nice();
    const x = d3.scaleUtc([t0, t1], [m.l, W - m.r]);
    svg.append('g').selectAll('line').data(y.ticks(6)).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y).attr('y2', y).attr('stroke', 'var(--ad-grid)');
    svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(100)).attr('y2', y(100)).attr('stroke', '#495057').attr('stroke-dasharray', '4 3');
    const ya = svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickSize(0).tickPadding(8).tickFormat(d3.format('.0f')));
    ya.attr('font-size', null).attr('font-family', null); ya.select('.domain').attr('stroke', '#495057');
    svg.append('text').attr('x', 0).attr('y', m.t - 10).text('Index');
    const y0 = t0.getUTCFullYear() + (t0.getUTCMonth() === 0 ? 0 : 1), y1 = t1.getUTCFullYear();
    const pxYear = (W - m.l - m.r) / Math.max(1, (t1 - t0) / 3.156e10), step = [1, 2, 5, 10].find((k) => k * pxYear >= 40) || 10;
    const xa = svg.append('g').attr('transform', `translate(0,${H - m.b})`);
    xa.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('stroke', '#495057');
    d3.range(y0, y1 + 1).forEach((yr) => {
      const px = x(Date.UTC(yr, 0, 1)), major = (yr - y0) % step === 0;
      xa.append('line').attr('x1', px).attr('x2', px).attr('y2', major ? 5 : 2.5).attr('stroke', '#495057');
      if (major) xa.append('text').attr('x', px).attr('y', 17).attr('text-anchor', 'middle').text(yr);
    });
    // the line breaks over months BI's reports do not give
    const runs = []; let cur = [];
    rows.forEach((r, i) => {
      if (i && (dt(r.date) - dt(rows[i - 1].date)) / 864e5 > 32) { runs.push(cur); cur = []; }
      cur.push(r);
    });
    runs.push(cur);
    const line = d3.line().x((r) => x(dt(r.date))).y((r) => y(r.v));
    runs.forEach((p) => {
      if (p.length > 1) svg.append('path').attr('d', line(p)).attr('fill', 'none').attr('stroke', CONF[0].color).attr('stroke-width', 2);
      else svg.append('circle').attr('cx', x(dt(p[0].date))).attr('cy', y(p[0].v)).attr('r', 2.5).attr('fill', CONF[0].color);
    });
    const card = document.getElementById('a-conf'), tip = J.tip(card);
    const rule = svg.append('line').attr('y1', m.t).attr('y2', H - m.b).attr('stroke', '#495057').attr('stroke-dasharray', '3 3').attr('display', 'none');
    svg.append('rect').attr('x', m.l).attr('width', W - m.l - m.r).attr('height', H).attr('fill', 'transparent')
      .on('mousemove', (ev) => {
        const [mx] = d3.pointer(ev), t = x.invert(mx);
        const r = rows.reduce((a, b) => (Math.abs(dt(b.date) - t) < Math.abs(dt(a.date) - t) ? b : a));
        rule.attr('display', null).attr('x1', x(dt(r.date))).attr('x2', x(dt(r.date)));
        const cr = card.getBoundingClientRect();
        J.showTip(card, tip, null, [[CONF[0].color, `${CONF[0].name}: `, f1(r.v)]], ev.clientX - cr.left, ev.clientY - cr.top);
      })
      .on('mouseleave', () => { rule.attr('display', 'none'); tip.style.display = 'none'; });
  }

  J.redrawAlt = () => {
    const pg = document.getElementById('alt');
    if (!pg || pg.hidden) return;
    consTable();
    confChart();
  };
  dash.onData(() => J.redrawAlt());
})();
