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

  // Chart 1: consumer confidence index (IKK, left axis; 100 divides optimism from pessimism) with real retail sales
  // and real consumer credit growth (% y/y, right axis). Monthly; IKK and retail y/y as published, credit calculated.
  J.state.confOff = J.state.confOff || {};
  const CONF = [
    { key: 'confidence', name: 'Consumer confidence index (left)', color: '#1A2564', axis: 'l', field: 'value' },
    { key: 'retail', name: 'Retail sales, real, y/y (right)', color: '#EE7008', axis: 'r', field: 'yoy' },
    { key: 'credit_real', name: 'Consumer credit, real, y/y (right)', color: '#0C84FF', axis: 'r', field: 'yoy' },
  ];
  function confChart() {
    const box = document.getElementById('a-conf-chart');
    if (!box) return;
    const D = dash.data('id_cons_monthly');
    if (bad(D)) { box.replaceChildren(); return; }
    if (D.status !== 'ok') return;
    const dt = (d) => new Date(d + 'T00:00:00Z');
    const series0 = CONF.map((c) => ({ ...c, rows: D.data.filter((r) => r.indicator === c.key && r[c.field] !== '' && r[c.field] != null)
      .map((r) => ({ date: String(r.date).slice(0, 10), v: +r[c.field] })).filter((r) => isFinite(r.v))
      .sort((p, q) => (p.date < q.date ? -1 : 1)) }));
    // one month list for the slider, then each series cut to the chosen range
    const months = Array.from(new Set(series0.flatMap((c) => c.rows.map((r) => r.date)))).sort().map((date) => ({ date }));
    const win = J.slice(months, 'a-conf');
    if (!win.length) { box.replaceChildren(); return; }
    const d0 = win[0].date, d1 = win[win.length - 1].date;
    const lg = document.getElementById('a-conf-legend');
    if (lg) {
      lg.replaceChildren();
      CONF.forEach((c) => {
        const on = !J.state.confOff[c.key];
        const b = document.createElement('button'); b.type = 'button'; b.className = 'ad-chk'; b.setAttribute('aria-pressed', String(on));
        b.innerHTML = `<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><rect x="0.5" y="0.5" width="11" height="11" fill="none" stroke="#495057"/>${on ? '<path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="#495057" stroke-width="1.4"/>' : ''}</svg><span class="ad-dot" style="background:${c.color}"></span>`;
        b.append(document.createTextNode(c.name));
        b.addEventListener('click', () => { J.state.confOff[c.key] = on; confChart(); });
        lg.appendChild(b);
      });
    }
    const ser = series0.filter((c) => !J.state.confOff[c.key]).map((c) => ({ ...c, rows: c.rows.filter((r) => r.date >= d0 && r.date <= d1) })).filter((c) => c.rows.length);
    box.replaceChildren();
    if (!ser.length) return;
    const W = box.clientWidth, H = J.H(box, 340), m = { t: 28, r: 40, b: 26, l: 40 };
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('class', 'ad-chart');
    const t0 = dt(d0), t1 = dt(d1);
    const x = d3.scaleUtc([t0, t1], [m.l, W - m.r]);
    const L = ser.filter((c) => c.axis === 'l').flatMap((c) => c.rows.map((r) => r.v));
    const R = ser.filter((c) => c.axis === 'r').flatMap((c) => c.rows.map((r) => r.v));
    const yl = d3.scaleLinear(L.length ? [Math.min(100, d3.min(L)), Math.max(100, d3.max(L))] : [80, 130], [H - m.b, m.t]).nice(6);
    let yr = d3.scaleLinear(R.length ? [Math.min(0, d3.min(R)), Math.max(0, d3.max(R))] : [-5, 10], [H - m.b, m.t]).nice(6);
    // align the right axis to the left grid: same number of intervals, a round step, zero on a gridline
    if (L.length && R.length) {
      const lt = yl.ticks(6), n = lt.length - 1, [r0, r1] = [Math.min(0, d3.min(R)), Math.max(0, d3.max(R))];
      const steps = [1, 2, 2.5, 5, 10, 20, 25, 50];
      for (const st of steps) {
        const lo = Math.floor(r0 / st) * st;
        if (lo + n * st >= r1) { yr = d3.scaleLinear([lo, lo + n * st], [yl(lt[0]), yl(lt[n])]); break; }
      }
    }
    const grid = L.length ? yl : yr;
    svg.append('g').selectAll('line').data(grid.ticks(6)).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', grid).attr('y2', grid).attr('stroke', 'var(--ad-grid)');
    if (L.length) svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', yl(100)).attr('y2', yl(100)).attr('stroke', '#1A2564').attr('stroke-opacity', 0.6).attr('stroke-dasharray', '4 3');
    if (R.length) svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', yr(0)).attr('y2', yr(0)).attr('stroke', '#495057');
    if (L.length) {
      const ya = svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(yl).ticks(6).tickSize(0).tickPadding(8).tickFormat(d3.format('.0f')));
      ya.attr('font-size', null).attr('font-family', null); ya.select('.domain').attr('stroke', '#495057');
      svg.append('text').attr('x', 0).attr('y', m.t - 10).text('Index');
    }
    if (R.length) {
      const yb = svg.append('g').attr('transform', `translate(${W - m.r},0)`).call(d3.axisRight(yr).tickValues(L.length ? d3.range(yl.ticks(6).length).map((i) => yr.domain()[0] + i * (yr.domain()[1] - yr.domain()[0]) / (yl.ticks(6).length - 1)) : yr.ticks(6)).tickSize(0).tickPadding(8).tickFormat(d3.format('.0f')));
      yb.attr('font-size', null).attr('font-family', null); yb.select('.domain').attr('stroke', '#495057');
      svg.append('text').attr('x', W).attr('y', m.t - 10).attr('text-anchor', 'end').text('% y/y');
    }
    const y0 = t0.getUTCFullYear() + (t0.getUTCMonth() === 0 ? 0 : 1), y1 = t1.getUTCFullYear();
    const pxYear = (W - m.l - m.r) / Math.max(1, (t1 - t0) / 3.156e10), step = [1, 2, 5, 10].find((k) => k * pxYear >= 40) || 10;
    const xa = svg.append('g').attr('transform', `translate(0,${H - m.b})`);
    xa.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('stroke', '#495057');
    d3.range(y0, y1 + 1).forEach((yy) => {
      const px = x(Date.UTC(yy, 0, 1)), major = (yy - y0) % step === 0;
      xa.append('line').attr('x1', px).attr('x2', px).attr('y2', major ? 5 : 2.5).attr('stroke', '#495057');
      if (major) xa.append('text').attr('x', px).attr('y', 17).attr('text-anchor', 'middle').text(yy);
    });
    const yOf = (c) => (c.axis === 'l' ? yl : yr);
    ser.slice().reverse().forEach((c) => {
      // lines break over months a source does not give
      const runs = []; let cur = [];
      c.rows.forEach((r, i) => { if (i && (dt(r.date) - dt(c.rows[i - 1].date)) / 864e5 > 32) { runs.push(cur); cur = []; } cur.push(r); });
      runs.push(cur);
      const line = d3.line().x((r) => x(dt(r.date))).y((r) => yOf(c)(r.v));
      runs.forEach((p) => {
        if (p.length > 1) svg.append('path').attr('d', line(p)).attr('fill', 'none').attr('stroke', c.color).attr('stroke-width', 2);
        else svg.append('circle').attr('cx', x(dt(p[0].date))).attr('cy', yOf(c)(p[0].v)).attr('r', 2.5).attr('fill', c.color);
      });
    });
    const card = document.getElementById('a-conf'), tip = J.tip(card);
    const rule = svg.append('line').attr('y1', m.t).attr('y2', H - m.b).attr('stroke', '#495057').attr('stroke-dasharray', '3 3').attr('display', 'none');
    svg.append('rect').attr('x', m.l).attr('width', W - m.l - m.r).attr('height', H).attr('fill', 'transparent')
      .on('mousemove', (ev) => {
        const [mx, my] = d3.pointer(ev), t = x.invert(mx);
        const k = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + (t.getUTCDate() > 15 ? 1 : 0), 1)).toISOString().slice(0, 10);
        rule.attr('display', null).attr('x1', x(dt(k))).attr('x2', x(dt(k)));
        const hit = ser.map((c) => ({ c, r: c.rows.find((r) => r.date === k) })).filter((h) => h.r)
          .sort((a, b) => Math.abs(yOf(a.c)(a.r.v) - my) - Math.abs(yOf(b.c)(b.r.v) - my))[0];
        if (!hit) { tip.style.display = 'none'; return; }
        const cr = card.getBoundingClientRect();
        J.showTip(card, tip, null, [[hit.c.color, `${hit.c.name.replace(/ \((left|right)\)$/, '')}: `, f1(hit.r.v) + (hit.c.axis === 'r' ? '%' : '')]], ev.clientX - cr.left, ev.clientY - cr.top);
      })
      .on('mouseleave', () => { rule.attr('display', 'none'); tip.style.display = 'none'; });
  }

  // Chart 2: open unemployment rate, BPS Sakernas, as published: February and August each year, also May and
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
      bt.addEventListener('click', () => { J.state.unOff.un = on; unempChart(); });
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
    svg.append('text').attr('x', 0).attr('y', m.t - 10).text('% of labour force');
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
    const card = document.getElementById('a-unemp'), tip = J.tip(card);
    const rule = svg.append('line').attr('y1', m.t).attr('y2', H - m.b).attr('stroke', '#495057').attr('stroke-dasharray', '3 3').attr('display', 'none');
    svg.append('rect').attr('x', m.l).attr('width', W - m.l - m.r).attr('height', H).attr('fill', 'transparent')
      .on('mousemove', (ev) => {
        const [mx] = d3.pointer(ev), t = x.invert(mx);
        const r = rows.reduce((a, c) => (Math.abs(dt(c.date) - t) < Math.abs(dt(a.date) - t) ? c : a));
        rule.attr('display', null).attr('x1', x(dt(r.date))).attr('x2', x(dt(r.date)));
        const cr = card.getBoundingClientRect();
        J.showTip(card, tip, null, [[C.color, `${C.name}: `, `${f2(r.v)}%`]], ev.clientX - cr.left, ev.clientY - cr.top);
      })
      .on('mouseleave', () => { rule.attr('display', 'none'); tip.style.display = 'none'; });
  }

  // Chart 2: motor vehicle wholesales (Gaikindo), annual totals of the monthly figures (bars, left axis) and their
  // annual change (line, right axis), both calculated. The current year is year to date and its change is against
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
    const W = box.clientWidth, H = J.H(box, 340), m = { t: 28, r: 40, b: 26, l: 40 };
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('class', 'ad-chart');
    const lab = (r) => (r.ytd ? `${r.y} YTD` : String(r.y));
    const x = d3.scaleBand(rows.map(lab), [m.l, W - m.r]).paddingInner(0.25).paddingOuter(0);
    const y = d3.scaleLinear([0, d3.max(rows, (r) => r.v)], [H - m.b, m.t]).nice(6);
    const lt = y.ticks(6), n = lt.length - 1;
    const G = rows.filter((r) => r.g != null).map((r) => r.g);
    let yr = d3.scaleLinear([Math.min(0, d3.min(G) || 0), Math.max(0, d3.max(G) || 1)], [H - m.b, m.t]).nice(6);
    const [g0, g1] = yr.domain();
    for (const st of [5, 10, 20, 25, 50, 100]) {  // right axis on the left grid: same number of intervals, round step
      const lo = Math.floor(Math.min(0, g0) / st) * st;
      if (lo + n * st >= g1) { yr = d3.scaleLinear([lo, lo + n * st], [y(lt[0]), y(lt[n])]); break; }
    }
    svg.append('g').selectAll('line').data(lt).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y).attr('y2', y).attr('stroke', 'var(--ad-grid)');
    // annual change on the left axis, units on the right (at your request)
    const rt = d3.range(n + 1).map((i) => yr.domain()[0] + i * (yr.domain()[1] - yr.domain()[0]) / n);
    const ya = svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(yr).tickValues(rt).tickSize(0).tickPadding(8).tickFormat(d3.format('.0f')));
    ya.attr('font-size', null).attr('font-family', null); ya.select('.domain').attr('stroke', '#495057');
    const yb = svg.append('g').attr('transform', `translate(${W - m.r},0)`).call(d3.axisRight(y).tickValues(lt).tickSize(0).tickPadding(8).tickFormat(d3.format('.1f')));
    yb.attr('font-size', null).attr('font-family', null); yb.select('.domain').attr('stroke', '#495057');
    // no legend: the unit labels carry the series colours
    svg.append('text').attr('x', 0).attr('y', m.t - 10).attr('fill', '#EE7008').text('% y/y');
    svg.append('text').attr('x', W).attr('y', m.t - 10).attr('text-anchor', 'end').attr('fill', '#0C84FF').text('Million units');
    const step = [1, 2, 5, 10].find((k) => k * x.step() >= 40) || 10;
    const xa = svg.append('g').attr('transform', `translate(0,${H - m.b})`);
    xa.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('stroke', '#495057');
    // labels every step years from the first; the YTD bar is always labelled, and a regular label too close to it is dropped
    const nn = rows.length, ytdAt = rows[nn - 1].ytd ? nn - 1 : -1;
    rows.forEach((r, i) => {
      const px = x(lab(r)) + x.bandwidth() / 2;
      const show = i === ytdAt || (i % step === 0 && (ytdAt < 0 || (ytdAt - i) * x.step() >= 90));
      xa.append('line').attr('x1', px).attr('x2', px).attr('y2', show ? 5 : 2.5).attr('stroke', '#495057');
      if (show) xa.append('text').attr('x', px).attr('y', 17).attr('text-anchor', i === ytdAt ? 'end' : 'middle').attr('dx', i === ytdAt ? x.bandwidth() / 2 : 0).text(lab(r));
    });
    const card = document.getElementById('a-car'), tip = J.tip(card);
    const tipFor = (ev, r, which) => {
      const lines = which === 'g'
        ? [['#EE7008', 'Annual change: ', `${f1(r.g)}%`]]
        : [['#0C84FF', 'Motor vehicle sales: ', `${d3.format(',.0f')(r.v * 1000)} thousand`]];
      if (r.ytd) {
        lines.push([null, 'Months: ', `Jan–${MON[lm - 1]}`]);
        if (r.pv != null) lines.push([null, `Jan–${MON[lm - 1]} ${r.y - 1}: `, `${d3.format(',.0f')(r.pv * 1000)} thousand`]);
      }
      const cr = card.getBoundingClientRect();
      J.showTip(card, tip, null, lines, ev.clientX - cr.left, ev.clientY - cr.top);
    };
    svg.append('g').selectAll('rect').data(rows).join('rect')
      .attr('x', (r) => x(lab(r))).attr('width', x.bandwidth()).attr('y', (r) => y(r.v)).attr('height', (r) => y(0) - y(r.v)).attr('fill', '#0C84FF')
      .on('mousemove', (ev, r) => tipFor(ev, r, 'v')).on('mouseleave', () => { tip.style.display = 'none'; });
    svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', yr(0)).attr('y2', yr(0)).attr('stroke', '#495057');
    const gr = rows.filter((r) => r.g != null);
    const cx = (r) => x(lab(r)) + x.bandwidth() / 2;
    svg.append('path').attr('d', d3.line().x(cx).y((r) => yr(r.g))(gr)).attr('fill', 'none').attr('stroke', '#EE7008').attr('stroke-width', 2);
    if (x.step() >= 14) {
      svg.append('g').selectAll('circle').data(gr).join('circle').attr('cx', cx).attr('cy', (r) => yr(r.g)).attr('r', 2.5).attr('fill', '#EE7008')
        .on('mousemove', (ev, r) => tipFor(ev, r, 'g')).on('mouseleave', () => { tip.style.display = 'none'; });
    }
  }

  J.redrawAlt = () => {
    const pg = document.getElementById('alt');
    if (!pg || pg.hidden) return;
    consTable();
    confChart();
    carChart();
    unempChart();
  };
  dash.onData(() => J.redrawAlt());
})();
