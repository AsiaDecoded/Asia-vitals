// State of the economy tab: the bottom-up indicators as a sparkline table, each at the frequency it is published
// (monthly; quarterly for investment realisation; the survey months for unemployment and wages). One row per
// indicator: its prints over the last 36 months, a band for its 10-year range, the latest print, the change on the
// print before, and the 10-year range in numbers. Growth rates are the y/y in the dataset (id_cons_monthly: calculated
// in the pipeline, retail as published); confidence, unemployment and layoffs are levels.
// 10-year range (calculated): the 15th to 85th percentile of the prints in the 10 years ending one print before the
// latest (the lowest and highest 15% are left out, so one-off extremes do not set it); the latest can sit outside
// it. No years are left out. Shown where there are at least 12 such prints. The dashed line is the middle of the
// band (halfway between its two edges).
// Rows, labels and measures are in the HTML (editable by hand): each row is <tr data-k="indicator"> with a label
// cell and five empty cells (data-c: spark, val, q, chg, rng), which this fills. Rows can be renamed, moved or deleted.
(() => {
  const J = window.JG;
  const NM = 36, W = 240, H = 30, PAD = 6, YEARS = 10, MIN_BAND = 12, CUT = [0.15, 0.85];
  const GREEN = '#92D050', RED = '#BD1B21', NAVY = '#1A2564', GREY = '#ADB5BD', INK = '#495057';
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const QUARTERLY = ['invest'];            // stored at the quarter's middle month, named by quarter
  const SVG = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs) => { const n = document.createElementNS(SVG, tag); Object.entries(attrs).forEach(([a, v]) => n.setAttribute(a, v)); return n; };
  const bad = (D) => D.status === 'error' || D.status === 'connect' || D.status === 'declined';
  const num = (x) => (x !== '' && x != null && !isNaN(+x) ? +x : null);
  const f1 = (v) => { const s = d3.format(',.1f')(+v).replace('−', '-'); return s === '-0.0' ? '0.0' : s; };
  const fi = (v) => d3.format(',.0f')(v);
  const mIdx = (d) => +d.slice(0, 4) * 12 + (+d.slice(5, 7) - 1);          // months since year 0
  const mName = (i) => `${MON[i % 12]} ${Math.floor(i / 12)}`;

  // per indicator: {measure, better, pts: [{m (month index), x, prov}]}, cached per dataset
  let cache = null;
  function model() {
    const D = dash.data('id_cons_monthly');
    if (bad(D)) return 'bad';
    if (D.status !== 'ok' || !D.data.length) return null;
    if (cache && cache.data === D.data) return cache.M;
    const M = {};
    D.data.forEach((r) => {
      const s = M[r.indicator] || (M[r.indicator] = { measure: r.measure || 'yoy', better: r.better || 'up', pts: [] });
      // months still marked very provisional (layoffs: reports keep arriving for six months) are not shown
      if (r.x_status === 'very provisional') return;
      const x = num(s.measure === 'level' ? r.value : r.yoy);
      if (x != null) s.pts.push({ m: mIdx(String(r.date).slice(0, 10)), x, prov: r.x_status === 'provisional' });
    });
    Object.values(M).forEach((s) => s.pts.sort((a, b) => a.m - b.m));
    cache = { data: D.data, M };
    return M;
  }

  function table() {
    const tbl = document.getElementById('m-spark-table');
    if (!tbl) return;
    const rows = Array.from(tbl.querySelectorAll('tbody tr[data-k]'));
    const part = (tr, c) => tr.querySelector(`[data-c="${c}"]`);
    const set = (n, t) => { if (n) n.textContent = t; };
    const period = tbl.querySelector('thead [data-c="period"]'), fn = document.getElementById('m-spark-prov');
    const blank = () => { set(period, ''); set(fn, ''); rows.forEach((tr) => ['spark', 'val', 'q', 'chg', 'rng'].forEach((c) => { const n = part(tr, c); if (n) n.replaceChildren(); })); };
    const M = model();
    if (M === 'bad') { blank(); return; }
    if (!M) return;
    const own = rows.map((tr) => M[tr.dataset.k]).filter((s) => s && s.pts.length);
    if (!own.length) { blank(); return; }
    const end = d3.max(own, (s) => s.pts[s.pts.length - 1].m), start = end - NM + 1;
    const card = document.getElementById('m-spark'), tip = J.tip(card);
    set(period, `${mName(start)} to ${mName(end)}`);
    const x = d3.scaleLinear().domain([start, end]).range([PAD, W - PAD]);
    let anyProv = false;
    rows.forEach((tr) => {
      const k = tr.dataset.k, lab = tr.querySelector('.a-ind'), name = ((lab && lab.textContent) || k).trim();
      const sp = part(tr, 'spark'), vc = part(tr, 'val'), qc = part(tr, 'q'), cc = part(tr, 'chg'), rc = part(tr, 'rng');
      [sp, vc, qc, cc, rc].forEach((n) => { if (n) n.replaceChildren(); });
      const s = M[k];
      if (!s || !s.pts.length) { set(vc, '–'); return; }
      const level = s.measure === 'level', up = s.better !== 'down';
      const show = (v) => (k === 'layoffs' ? fi(v) : k === 'unemployment' ? (+v).toFixed(2) : f1(v));
      const unit = level ? (k === 'unemployment' ? '%' : '') : '%';
      const when = (m) => (QUARTERLY.includes(k) ? `Q${Math.floor((m % 12) / 3) + 1} ${Math.floor(m / 12)}` : mName(m));
      const all = s.pts, last = all[all.length - 1], prev = all.length > 1 ? all[all.length - 2] : null;
      const pts = all.filter((p) => p.m >= start);

      // 10-year range: every print in the 10 years before the latest one (the latest itself left out)
      const base = all.filter((p) => p.m < last.m && p.m >= last.m - YEARS * 12);
      const xs = base.map((p) => p.x).sort(d3.ascending);
      const band = base.length >= MIN_BAND ? [d3.quantileSorted(xs, CUT[0]), d3.quantileSorted(xs, CUT[1])] : null;
      const pos = !band ? 0 : last.x > band[1] ? 1 : last.x < band[0] ? -1 : 0;
      const dotC = pos === 0 ? NAVY : (pos > 0) === up ? GREEN : RED;

      // sparkline: every row shares the same 36 months; its own vertical scale, which holds the line and the whole
      // 10-year range, so the dashed line sits at the middle of the band
      let [lo, hi] = d3.extent(pts.map((p) => p.x).concat(band || []));
      if (hi === lo) { lo -= 1; hi += 1; }
      const y = d3.scaleLinear().domain([lo, hi]).range([H - PAD, PAD]);
      const svg = el('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${name}, last ${NM} months` });
      if (band) {
        svg.appendChild(el('rect', { x: PAD, width: W - 2 * PAD, y: y(band[1]), height: Math.max(1, y(band[0]) - y(band[1])), fill: GREY, 'fill-opacity': 0.35 }));
        const mid = y((band[0] + band[1]) / 2);
        svg.appendChild(el('line', { x1: PAD, x2: W - PAD, y1: mid, y2: mid, stroke: INK, 'stroke-width': 0.75, 'stroke-dasharray': '2 2' }));
      }
      const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.m).toFixed(1)},${y(p.x).toFixed(1)}`).join('');
      svg.appendChild(el('path', { d, fill: 'none', stroke: NAVY, 'stroke-width': 1.5, 'stroke-linejoin': 'round' }));
      // series not published every month (quarterly, survey months) get a marker on each print
      if (pts.some((p, i) => i && p.m - pts[i - 1].m > 1)) pts.slice(0, -1).forEach((p) => svg.appendChild(el('circle', { cx: x(p.m), cy: y(p.x), r: 1.75, fill: NAVY })));
      if (last.m >= start) svg.appendChild(el('circle', { cx: x(last.m), cy: y(last.x), r: 3.5, fill: dotC, stroke: dotC, 'stroke-width': 1.5 }));
      const hov = el('circle', { r: 2.5, fill: INK, visibility: 'hidden' });
      svg.appendChild(hov);
      if (sp) sp.appendChild(svg);
      svg.addEventListener('mousemove', (e) => {
        if (!pts.length) return;
        const r = svg.getBoundingClientRect(), mx = (e.clientX - r.left) * (W / r.width);
        const p = pts.reduce((a, b) => (Math.abs(x(b.m) - mx) < Math.abs(x(a.m) - mx) ? b : a));
        hov.setAttribute('cx', x(p.m)); hov.setAttribute('cy', y(p.x)); hov.setAttribute('visibility', 'visible');
        const lines = [[null, `${name}: `, `${show(p.x)}${unit}`]];
        if (p.prov) lines.push([null, 'Status: ', 'provisional']);
        const b = card.getBoundingClientRect();
        J.showTip(card, tip, when(p.m), lines, e.clientX - b.left, e.clientY - b.top);
      });
      svg.addEventListener('mouseleave', () => { tip.style.display = 'none'; hov.setAttribute('visibility', 'hidden'); });

      set(vc, show(last.x) + (last.prov ? '*' : ''));
      if (last.prov) anyProv = true;
      set(qc, when(last.m));
      if (prev && cc) {
        const ch = last.x - prev.x, txt = k === 'layoffs' ? fi(Math.abs(ch)) : f1(Math.abs(ch));
        const flat = +txt.replace(/,/g, '') === 0;
        const a = document.createElement('span'); a.className = 'm-arr';
        a.textContent = flat ? '' : ch > 0 ? '▲' : '▼';
        if (!flat) a.style.color = (up ? ch > 0 : ch < 0) ? GREEN : RED;
        cc.append(a, document.createTextNode(` ${txt}${!level || k === 'unemployment' ? ' pp' : ''}`));
        cc.title = `vs ${when(prev.m)}`;
      }
      if (rc) {
        set(rc, band ? `${show(band[0])} to ${show(band[1])}` : '–');
        // a range drawn from less than the full 10 years says where it starts
        if (band && base[0].m > last.m - YEARS * 12 + 12) { const n = document.createElement('span'); n.className = 'm-from'; n.textContent = ` from ${Math.floor(base[0].m / 12)}`; rc.appendChild(n); }
      }
    });
    set(fn, anyProv ? '* Provisional.' : '');
  }

  J.drawing('m-spark-table', table);
  J.redrawMomentum = () => J.redrawPage('momentum');
})();
