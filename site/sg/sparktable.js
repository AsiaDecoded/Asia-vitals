// SHARED FILE: dashboards/_shared/sparktable.js. Do not edit a country's copy; edit this file and run page_sync.
// Taken from dashboards/id/momentum.js at 355308fd. J.sparkTable(cardId, dataset): the State of the economy table layout.
// A country's page registers its tables itself, e.g. J.drawing('m-macro-table', () => J.sparkTable('m-macro', 'my_macro')).
// Indonesia-only cases still inside (to generalise when a second country uses them): id_cons_monthly handling, QUARTERLY = ['invest'].
// State of the economy tab: two sparkline tables, each row at the frequency its series is published.
//   m-macro: headline macro series (dataset id_macro: quarterly GDP, monthly prices and reserves, month-end markets,
//            quarterly balance of payments, annual fiscal).
//   m-spark: the bottom-up indicators (dataset id_cons_monthly: monthly; quarterly for investment realisation; survey
//            months for unemployment and wages). Growth rates are the y/y in the dataset; confidence, unemployment and
//            layoffs are levels. Months Kemnaker still marks very provisional (layoffs) are not shown.
// One row per indicator: its prints over the last 36 months, a band for its typical range, the latest print, the
// change on the print before, and the typical range in numbers.
// Typical range (calculated): the 15th to 85th percentile of the prints in the 10 years ending one print before the
// latest (the lowest and highest 15% are left out, so one-off extremes do not set it); the latest can sit outside
// it. No years are left out. Shown where there are at least 8 such prints. The dashed line is the middle of the
// band (halfway between its two edges).
// Rows, labels, measures and footnotes are in the HTML (editable by hand): each row is <tr data-k="indicator"> with a
// label cell and five empty cells (data-c: spark, val, q, chg, rng), which this fills. Rows can be renamed, moved or
// deleted. The provisional mark is whatever symbol the card's "Provisional" footnote starts with.
(() => {
  const J = window.JG;
  const NM = 36, W = 240, H = 30, PAD = 6, YEARS = 10, MIN_BAND = 8, CUT = [0.15, 0.85];
  const GREEN = '#92D050', RED = '#BD1B21', NAVY = '#1A2564', GREY = '#ADB5BD', INK = '#495057', ORANGE = '#EE7008', BLUE = '#0C84FF';
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const QUARTERLY = ['invest'];            // stored at the quarter's middle month, named by quarter
  const SVG = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs) => { const n = document.createElementNS(SVG, tag); Object.entries(attrs).forEach(([a, v]) => n.setAttribute(a, v)); return n; };
  const bad = (D) => D.status === 'error' || D.status === 'connect' || D.status === 'declined';
  const num = (x) => (x !== '' && x != null && !isNaN(+x) ? +x : null);
  const fmt = (v, dec) => { const t = d3.format(`,.${dec}f`)(+v).replace('−', '-'); return /^-0(\.0+)?$/.test(t) ? t.slice(1) : t; };
  const mIdx = (d) => +d.slice(0, 4) * 12 + (+d.slice(5, 7) - 1);          // months since year 0
  const mName = (i) => `${MON[i % 12]} ${Math.floor(i / 12)}`;

  // per indicator: {measure (yoy, pct, level), better (up, down, none), dec, pts: [{m, x, prov, freq, asof}]}, cached per dataset
  const cache = {};
  function model(source) {
    const D = dash.data(source);
    if (bad(D)) return 'bad';
    if (D.status !== 'ok' || !D.data.length) return null;
    if (cache[source] && cache[source].data === D.data) return cache[source].M;
    const M = {}, cons = source === 'id_cons_monthly';
    D.data.forEach((r) => {
      const k = r.indicator, st = String(r.status || r.x_status || ''), date = String(r.date).slice(0, 10);
      let s = M[k];
      if (!s) {
        const measure = cons ? (r.measure === 'level' ? (k === 'unemployment' ? 'pct' : 'level') : 'yoy') : r.measure;
        s = M[k] = { measure, better: r.better || 'up', dec: cons ? (k === 'layoffs' ? 0 : k === 'unemployment' ? 2 : 1) : +r.dec || 0, pts: [] };
      }
      if (cons && st === 'very provisional') return;
      const x = num(cons ? (r.measure === 'level' ? r.value : r.yoy) : r.value);
      if (x == null) return;
      const asof = /^as of /.test(st) ? st.slice(6) : '';
      s.pts.push({ m: mIdx(date), x, prov: /provisional/.test(st), freq: cons ? (QUARTERLY.includes(k) ? 'Q' : 'M') : r.freq || 'M', asof });
    });
    Object.values(M).forEach((s) => s.pts.sort((a, b) => a.m - b.m));
    cache[source] = { data: D.data, M };
    return M;
  }
  const when = (p) => {
    if (p.asof) return `${+p.asof.slice(8, 10)} ${MON[+p.asof.slice(5, 7) - 1]} ${p.asof.slice(0, 4)}`;
    const y = Math.floor(p.m / 12);
    return p.freq === 'A' ? `${y}` : p.freq === 'Q' ? `Q${Math.floor((p.m % 12) / 3) + 1} ${y}` : mName(p.m);
  };

  function table(id, source) {
    const tbl = document.getElementById(`${id}-table`);
    if (!tbl) return;
    const rows = Array.from(tbl.querySelectorAll('tbody tr[data-k]'));
    const part = (tr, c) => tr.querySelector(`[data-c="${c}"]`);
    const set = (n, t) => { if (n) n.textContent = t; };
    const period = tbl.querySelector('thead [data-c="period"]'), fn = document.getElementById(`${id}-prov`);
    const blank = () => { set(period, ''); rows.forEach((tr) => ['spark', 'val', 'q', 'chg', 'rng'].forEach((c) => { const n = part(tr, c); if (n) n.replaceChildren(); })); };
    const M = model(source);
    if (M === 'bad') { blank(); return; }
    if (!M) return;
    const own = rows.map((tr) => M[tr.dataset.k]).filter((s) => s && s.pts.length);
    if (!own.length) { blank(); return; }
    // a table whose rows are all quarterly counts 12 quarters and names them in its header
    const allQ = own.every((s) => s.pts[s.pts.length - 1].freq === 'Q');
    const end = d3.max(own, (s) => s.pts[s.pts.length - 1].m), start = end - NM + (allQ ? 3 : 1);
    const card = document.getElementById(id), tip = J.tip(card);
    const short = (i) => `${allQ ? `Q${Math.floor((i % 12) / 3) + 1}` : MON[i % 12]} '${String(Math.floor(i / 12)).slice(2)}`;
    set(period, `${short(start)} - ${short(end)}`);
    const x = d3.scaleLinear().domain([start, end]).range([PAD, W - PAD]);
    // the provisional mark is the symbol the footnote starts with (editable in the HTML); the footnote shows only when used
    const mark = ((fn && fn.textContent.match(/^\s*([*†‡§#]+)/)) || [0, '*'])[1];
    let anyProv = false;
    rows.forEach((tr) => {
      const k = tr.dataset.k, lab = tr.querySelector('.a-ind'), name = ((lab && lab.textContent) || k).trim();
      const sp = part(tr, 'spark'), vc = part(tr, 'val'), qc = part(tr, 'q'), cc = part(tr, 'chg'), rc = part(tr, 'rng');
      [sp, vc, qc, cc, rc].forEach((n) => { if (n) n.replaceChildren(); });
      const s = M[k];
      if (!s || !s.pts.length) { set(vc, '–'); return; }
      const neutral = s.better === 'none', up = s.better !== 'down';
      const show = (v) => fmt(v, s.dec);
      const unit = s.measure === 'level' ? '' : '%', pp = s.measure === 'level' ? '' : ' pp';
      const all = s.pts, last = all[all.length - 1], prev = all.length > 1 ? all[all.length - 2] : null;
      const pts = all.filter((p) => p.m >= start);

      // 10-year range: every print in the 10 years before the latest one (the latest itself left out)
      const base = all.filter((p) => p.m < last.m && p.m >= last.m - YEARS * 12);
      const xs = base.map((p) => p.x).sort(d3.ascending);
      const band = base.length >= MIN_BAND ? [d3.quantileSorted(xs, CUT[0]), d3.quantileSorted(xs, CUT[1])] : null;
      const pos = !band ? 0 : last.x > band[1] ? 1 : last.x < band[0] ? -1 : 0;
      const dotC = RED;   // the latest print (where it sits against the band is read from the band itself)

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
      svg.appendChild(el('path', { d, fill: 'none', stroke: BLUE, 'stroke-width': 1.5, 'stroke-linejoin': 'round' }));
      if (last.m >= start) svg.appendChild(el('circle', { cx: x(last.m), cy: y(last.x), r: 2.5, fill: dotC }));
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
        J.showTip(card, tip, when(p), lines, e.clientX - b.left, e.clientY - b.top);
      });
      svg.addEventListener('mouseleave', () => { tip.style.display = 'none'; hov.setAttribute('visibility', 'hidden'); });

      set(vc, show(last.x) + (last.prov ? mark : ''));
      if (last.prov) anyProv = true;
      set(qc, when(last));
      if (prev && cc) {
        const ch = last.x - prev.x, txt = show(Math.abs(ch));
        const flat = +txt.replace(/,/g, '') === 0;
        const a = document.createElement('span'); a.className = 'm-arr';
        a.textContent = flat ? '' : ch > 0 ? '▲' : '▼';
        if (!flat) a.style.color = neutral ? INK : (up ? ch > 0 : ch < 0) ? GREEN : RED;
        cc.append(a, document.createTextNode(` ${txt}${pp}`));
        cc.title = `vs ${when(prev)}`;
      }
      if (rc) {
        set(rc, band ? `${show(band[0])} to ${show(band[1])}` : '–');
        // a range drawn from less than the full 10 years says where it starts
        if (band && base[0].m > last.m - YEARS * 12 + 12) { const n = document.createElement('span'); n.className = 'm-from'; n.textContent = ` from ${Math.floor(base[0].m / 12)}`; rc.appendChild(n); }
      }
    });
    if (fn) fn.hidden = !anyProv;
  }

  // Collapsible sections in the macro and bottom-up tables (10 Dec 2026): a click (or Enter/Space) on a group heading row hides or
  // shows the rows down to the next heading. Only class, hidden, tabindex and aria-expanded are set; the headings
  // themselves stay in the page's HTML.
  document.querySelectorAll('#m-macro-table tr.a-grp, #m-spark-table tr.a-grp').forEach((g) => {
    const cell = g.cells[0]; if (!cell) return;
    cell.tabIndex = 0; cell.setAttribute('aria-expanded', 'true');
    const toggle = () => {
      const closed = g.classList.toggle('a-closed');
      cell.setAttribute('aria-expanded', String(!closed));
      for (let r = g.nextElementSibling; r && !r.classList.contains('a-grp'); r = r.nextElementSibling) r.hidden = closed;
    };
    cell.addEventListener('click', toggle);
    cell.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
  });
  J.sparkTable = table;        // other pages' tables in the same layout (External: balance of payments)
})();
