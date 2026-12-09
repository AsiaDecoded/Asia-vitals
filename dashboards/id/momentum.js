// Momentum tab: the bottom-up indicators as a sparkline table. One row per indicator: its quarterly reading over the
// last 12 quarters, a band for its typical range, the latest quarter, the change on the previous quarter and the
// typical range in numbers. Quarter values come from alt.js (J.idq.qModel), so they match the overview table on the
// Bottom-up indicators tab: volumes summed, indices averaged, credit and money at the quarter's last month, surveys
// as read. Typical range (calculated): the middle half (25th to 75th percentile) of the indicator's quarterly
// readings over the 10 years to its latest quarter, leaving out 2020 and 2021; shown only where there are at least 8 such quarters.
(() => {
  const J = window.JG;
  const NQ = 12, W = 240, H = 30, PAD = 4, BAND_Q = 40, SKIP = [2020, 2021], MIN_BAND = 8;
  const GREEN = '#92D050', RED = '#BD1B21', NAVY = '#1A2564', GREY = '#ADB5BD', INK = '#495057';
  const SVG = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs) => { const n = document.createElementNS(SVG, tag); Object.entries(attrs).forEach(([a, v]) => n.setAttribute(a, v)); return n; };
  const quantile = (xs, p) => { const s = xs.slice().sort((a, b) => a - b), i = (s.length - 1) * p, lo = Math.floor(i); return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo); };

  function table() {
    const tb = document.querySelector('#m-spark-table tbody');
    if (!tb || !J.idq) return;
    const { GROUPS, AGG, MON, qModel, qOf, qShift, qMonths, f1, fi } = J.idq;
    const M = qModel();
    if (M === 'bad') { tb.replaceChildren(); return; }
    if (!M) return;
    const { meta, cell, show, unitOf, measureOf } = M;
    const cols = GROUPS.flatMap((g) => g[1]).filter(([k]) => meta[k]);
    if (!cols.length) return;
    const maxLast = d3.max(cols, ([k]) => meta[k].last);
    const lastQ = qOf(maxLast);
    const qs = d3.range(NQ).map((i) => qShift(lastQ, i - NQ + 1));
    const qName = (q) => `Q${q.slice(6)} ${q.slice(0, 4)}`;
    const card = document.getElementById('m-spark'), tip = J.tip(card);

    const th = document.querySelector('#m-spark-table thead');
    if (th) {
      th.replaceChildren();
      const hr = th.insertRow();
      [['', ''], ['', 'a-unit'], [`${qName(qs[0])} to ${qName(lastQ)}`, 'm-sp'], ['Latest', 'm-num'], ['', ''], ['Change on previous quarter', 'm-num'], ['Typical range', 'm-num']]
        .forEach(([t, c]) => { const h = document.createElement('th'); h.textContent = t; if (c) h.className = c; hr.appendChild(h); });
    }
    tb.replaceChildren();
    let anyProv = false;
    GROUPS.forEach(([label, gcols]) => {
      const rows = gcols.filter(([k]) => meta[k]);
      if (!rows.length) return;
      const gr = tb.insertRow(); gr.className = 'a-grp';
      const g = gr.insertCell(); g.colSpan = 7; g.textContent = label;
      rows.forEach(([k, name, sub]) => {
        const up = meta[k].better !== 'down';
        const better = (a, b) => (up ? a > b : a < b);
        // every quarter with a reading, back to the start of the band period
        const start = qShift(lastQ, -(BAND_Q - 1)), all = [];
        // a level summed over the quarter (layoffs) is not comparable until the quarter is complete, so it is left out
        const sumLevel = AGG[k] === 'sum' && meta[k].measure === 'level';
        for (let q = start; q <= lastQ; q = qShift(q, 1)) { const c = cell(k, q); if (c && !(sumLevel && c.partial)) all.push({ q, c }); }
        const pts = all.filter((p) => p.q >= qs[0]);
        const tr = tb.insertRow();
        const n = tr.insertCell(); n.className = 'a-ind';
        const sb = ['%', 'Persons', 'Index'].includes(sub) ? '' : sub;
        n.textContent = sb ? `${name} (${/^(US\$|Rp)$/.test(sb) ? sb : sb.charAt(0).toLowerCase() + sb.slice(1)})` : name;
        const u = tr.insertCell(); u.className = 'a-unit'; u.textContent = measureOf(k);
        const sp = tr.insertCell(); sp.className = 'm-sp';
        const vc = tr.insertCell(); vc.className = 'm-num m-val';
        const qc = tr.insertCell(); qc.className = 'm-q';
        const cc = tr.insertCell(); cc.className = 'm-num m-chg';
        const rc = tr.insertCell(); rc.className = 'm-num m-rng';
        if (!pts.length) { vc.textContent = '–'; return; }

        // typical range: the 10 years (40 quarters) to the indicator's latest reading
        const lastOwn = all.length ? all[all.length - 1].q : lastQ;
        const base = all.filter((p) => p.q > qShift(lastOwn, -BAND_Q)).filter((p) => !SKIP.includes(+p.q.slice(0, 4)) && !p.c.prov).map((p) => p.c.x);
        const band = base.length >= MIN_BAND ? [quantile(base, 0.25), quantile(base, 0.75)] : null;
        const last = pts[pts.length - 1];
        const prev = all.length > 1 ? all[all.length - 2] : null;
        const pos = !band || last.c.prov ? 0 : last.c.x > band[1] ? 1 : last.c.x < band[0] ? -1 : 0;
        const dotC = pos === 0 ? NAVY : (pos > 0) === up ? GREEN : RED;

        // sparkline: a common x scale for every row (the same 16 quarters), its own y scale
        const x = d3.scalePoint().domain(qs).range([PAD, W - PAD]);
        const ys = pts.map((p) => p.c.x).concat(band || []);
        let [lo, hi] = d3.extent(ys);
        if (hi === lo) { lo -= 1; hi += 1; }
        const y = d3.scaleLinear().domain([lo, hi]).range([H - PAD, PAD]);
        const svg = el('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${name}, last ${NQ} quarters` });
        if (band) svg.appendChild(el('rect', { x: PAD, width: W - 2 * PAD, y: y(band[1]), height: Math.max(1, y(band[0]) - y(band[1])), fill: GREY, 'fill-opacity': 0.35 }));
        if (measureOf(k) === '% y/y' && lo < 0 && hi > 0) svg.appendChild(el('line', { x1: PAD, x2: W - PAD, y1: y(0), y2: y(0), stroke: INK, 'stroke-width': 0.75, 'stroke-dasharray': '2 2' }));
        // the line joins the quarters with a reading; where some quarters have none (twice-yearly surveys), each reading gets a marker
        const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.q).toFixed(1)},${y(p.c.x).toFixed(1)}`).join('');
        svg.appendChild(el('path', { d, fill: 'none', stroke: NAVY, 'stroke-width': 1.5, 'stroke-linejoin': 'round' }));
        if (pts.some((p, i) => i && qShift(pts[i - 1].q, 1) !== p.q)) pts.slice(0, -1).forEach((p) => svg.appendChild(el('circle', { cx: x(p.q), cy: y(p.c.x), r: 1.75, fill: NAVY })));
        svg.appendChild(el('circle', { cx: x(last.q), cy: y(last.c.x), r: 3.5, fill: last.c.partial ? 'var(--color-panel, #fff)' : dotC, stroke: dotC, 'stroke-width': 1.5 }));
        const hov = el('circle', { r: 2.5, fill: INK, visibility: 'hidden' });
        svg.appendChild(hov);
        sp.appendChild(svg);
        svg.addEventListener('mousemove', (e) => {
          const r = svg.getBoundingClientRect(), mx = (e.clientX - r.left) * (W / r.width);
          const p = pts.reduce((a, b) => (Math.abs(x(b.q) - mx) < Math.abs(x(a.q) - mx) ? b : a));
          hov.setAttribute('cx', x(p.q)); hov.setAttribute('cy', y(p.c.x)); hov.setAttribute('visibility', 'visible');
          const lines = [[null, `${name}: `, `${show(k, p.c.x)}${unitOf(k)}`]];
          if (p.c.partial) lines.push([null, 'Months: ', p.c.raw.months.map((m) => MON[+m.slice(5, 7) - 1]).join(', ')]);
          if (p.c.prov) lines.push([null, 'Status: ', 'very provisional']);
          const b = card.getBoundingClientRect();
          J.showTip(card, tip, qName(p.q), lines, e.clientX - b.left, e.clientY - b.top);
        });
        svg.addEventListener('mouseleave', () => { tip.style.display = 'none'; hov.setAttribute('visibility', 'hidden'); });

        vc.textContent = show(k, last.c.x) + (last.c.prov ? '*' : '');
        if (last.c.prov) anyProv = true;
        const ms = last.c.raw.months;
        qc.textContent = last.c.partial ? `${MON[+ms[0].slice(5, 7) - 1]}${ms.length > 1 ? `–${MON[+ms[ms.length - 1].slice(5, 7) - 1]}` : ''} ${ms[0].slice(0, 4)}` : qName(last.q);
        if (prev) {
          const ch = last.c.x - prev.c.x, txt = k === 'layoffs' ? fi(Math.abs(ch)) : f1(Math.abs(ch));
          const flat = +txt.replace(/,/g, '') === 0;
          const a = document.createElement('span'); a.className = 'm-arr';
          a.textContent = flat ? '' : ch > 0 ? '▲' : '▼';
          if (!flat) a.style.color = better(last.c.x, prev.c.x) ? GREEN : RED;
          cc.append(a, document.createTextNode(` ${txt}${measureOf(k) === '% y/y' || k === 'unemployment' ? ' pp' : ''}`));
          cc.title = `vs ${qName(prev.q)}`;
        }
        rc.textContent = band ? `${show(k, band[0])} to ${show(k, band[1])}` : '–';
      });
    });
    const fn = document.getElementById('m-spark-prov');
    if (fn) fn.textContent = anyProv ? '* Very provisional.' : '';
  }

  J.drawing('m-spark-table', table);
  J.redrawMomentum = () => J.redrawPage('momentum');
})();
