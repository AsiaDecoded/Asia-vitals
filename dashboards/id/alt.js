// Alternate GDP tab: high-frequency consumption indicators, % y/y, latest 13 months. Each cell is coloured by comparing
// its growth rate with the previous month's and with the same month a year earlier (four-way rule). Levels as published
// (BPS, AISI, Gaikindo via CEIC, Bank Indonesia SEKI); y/y and real credit calculated in the pipeline (id_cons_alt).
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
    ['credit_real', 'Consumer credit', 'Real'],
  ];
  // Four-way rule: growth higher (better) or lower (worse) than the previous month and than a year earlier.
  const RULE = [
    ['bb', '#92D050', 'Better than previous month and a year ago'],
    ['bw', '#D9EDC2', 'Better than previous month, worse than a year ago'],
    ['wb', '#FCD9A8', 'Worse than previous month, better than a year ago'],
    ['ww', '#F1A9A0', 'Worse than previous month and a year ago'],
  ];
  const N = 13;
  const f1 = (v) => { const s = (+v).toFixed(1); return s === '-0.0' ? '0.0' : s; };
  const fi = (v) => d3.format(',.0f')(v);
  const mlab = (d) => `${MON[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
  const shift = (d, m) => { const t = new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1 + m, 1)); return t.toISOString().slice(0, 10); };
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

  function consTable() {
    const tbl = document.getElementById('a-cons-table');
    if (!tbl) return;
    const D = dash.data('id_cons_monthly');
    if (bad(D)) { tbl.replaceChildren(); return; }
    if (D.status !== 'ok' || !D.data.length) return;
    legend();
    const by = new Map();
    D.data.forEach((r) => by.set(`${r.indicator}|${String(r.date).slice(0, 10)}`, r));
    const last = D.data.map((r) => String(r.date).slice(0, 10)).sort().pop();
    const dates = d3.range(N).map((i) => shift(last, i - N + 1));
    const yoy = (k, d) => { const r = by.get(`${k}|${d}`); return r && r.yoy !== '' && r.yoy != null && !isNaN(+r.yoy) ? +r.yoy : null; };
    tbl.replaceChildren();
    const hd = tbl.createTHead();
    const h1 = hd.insertRow(), h2 = hd.insertRow(); h2.className = 'a-sub';
    const th = (row, t) => { const c = document.createElement('th'); c.textContent = t; row.appendChild(c); return c; };
    th(h1, ''); th(h2, '% y/y');
    COLS.forEach(([, n, s]) => { th(h1, n); th(h2, s); });
    const tb = tbl.createTBody();
    const card = document.getElementById('a-cons'), tip = J.tip(card);
    dates.forEach((d) => {
      const tr = tb.insertRow();
      tr.insertCell().textContent = mlab(d);
      COLS.forEach(([k, name]) => {
        const td = tr.insertCell(); td.className = 'heat';
        const v = yoy(k, d);
        if (v == null) { td.textContent = '–'; td.classList.add('na'); return; }
        td.textContent = f1(v);
        const pm = yoy(k, shift(d, -1)), py = yoy(k, shift(d, -12));
        if (pm != null && py != null) {
          const code = (v >= pm ? 'b' : 'w') + (v >= py ? 'b' : 'w');
          td.style.background = RULE.find((x) => x[0] === code)[1];
        }
        td.style.color = '#1a1a1a';
        const r = by.get(`${k}|${d}`);
        td.addEventListener('mousemove', (e) => {
          const lines = [[null, `${name}: `, `${f1(v)}%`]];
          if (k === 'cars') {
            if (r.value !== '') lines.push([null, 'Units: ', fi(r.value)]);
            SPLIT.forEach(([f, l]) => { if (r[f] !== '' && r[f] != null && !isNaN(+r[f])) lines.push([null, `${l}: `, fi(r[f])]); });
          }
          const b = card.getBoundingClientRect();
          J.showTip(card, tip, '', lines, e.clientX - b.left, e.clientY - b.top);
        });
        td.addEventListener('mouseleave', () => { tip.style.display = 'none'; });
      });
    });
  }

  J.redrawAlt = () => {
    const pg = document.getElementById('alt');
    if (!pg || pg.hidden) return;
    consTable();
  };
  dash.onData(() => J.redrawAlt());
})();
