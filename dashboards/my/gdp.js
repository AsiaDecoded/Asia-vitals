// Malaysia GDP tab: DOSM national accounts, 2015 prices (my_gdp_dosm in AsiaDecoded/asia-vitals).
//   my_gdp: quarterly, expenditure (e codes) and production (p codes) side: real and nominal levels, y/y and q/q as
//           published, seasonally adjusted real level and q/q.
//   my_gdp_annual: the same, annual, 2015-.
//   my_gdp_gni_annual: annual GDP, GNI and per capita (RM), nominal from 1947, real from 1970, level and y/y.
// Calculated here (Pri's approval, 11 Dec 2026): deflator growth, year-to-date growth and the YTD point on annual charts,
// 10-year CAGRs, shares of nominal GDP, contributions to growth, typical ranges, the pre-Covid trend. Everything else
// is as DOSM publishes it. Chart settings (opening window, opening view) are in settings.js; titles, labels and table
// rows in index.html.

const gn = (v) => (v === '' || v == null ? null : Number(v));
const gBack = (d) => `${+d.slice(0, 4) - 1}${d.slice(4)}`;
const gQ = (d) => Math.floor((+d.slice(5, 7) - 1) / 3) + 1;
// {code|date: row} for a DOSM GDP file, numbers read
const gIndex = (rows) => {
  const m = new Map();
  rows.forEach((r) => m.set(`${r.code}|${r.date}`, r));
  return m;
};
const gv = (m, code, date, f) => { const r = m.get(`${code}|${date}`); return r ? gn(r[f]) : null; };
// a code in a group, '-e6' for one that is subtracted: [code, sign]
const gcs = (c) => (c[0] === '-' ? [c.slice(1), -1] : [c, 1]);

dash.calc('gdp_latest', {
  title: 'Headline GDP figures',
  description: 'For the tiles: DOSM real y/y in the latest quarter and the one before for GDP, manufacturing (p3), services (p5), private consumption (e1) and investment (GFCF, e3); year to date (calculated: the quarters of the year so far summed at 2015 prices, against the same quarters a year earlier); the last full year as published (annual accounts). Nominal GDP (annual accounts, RM bn) and nominal GDP per capita (DOSM annual GDP and GNI file, RM thousand): latest year, 10 years earlier and the compound annual growth rate over those 10 years (calculated: (latest / base)^(1/10) - 1).',
  inputs: ['my_gdp', 'my_gdp_annual', 'my_gdp_gni_annual'],
  fn: (my_gdp, my_gdp_annual, my_gdp_gni_annual) => {
    const Q = gIndex(my_gdp), A = gIndex(my_gdp_annual);
    const qd = Array.from(new Set(my_gdp.filter((r) => r.code === 'e0' && r.real_yoy !== '').map((r) => r.date))).sort();
    const a = qd[qd.length - 1], b = qd[qd.length - 2], Y = a.slice(0, 4);
    const ytdDates = qd.filter((d) => d.startsWith(Y));
    const ytd = (c) => {
      let now = 0, was = 0;
      for (const d of ytdDates) { const x = gv(Q, c, d, 'real_level'), y = gv(Q, c, gBack(d), 'real_level'); if (x == null || y == null) return null; now += x; was += y; }
      return was ? (now / was - 1) * 100 : null;
    };
    const ay = Array.from(new Set(my_gdp_annual.filter((r) => r.code === 'e0' && r.real_yoy !== '').map((r) => r.date))).sort();
    const ya = ay[ay.length - 1];
    const row = { date: a, ytd_q: ytdDates.length, gdp_year: ya.slice(0, 4) };
    [['gdp', 'e0'], ['mfg', 'p3'], ['svc', 'p5'], ['hh', 'e1'], ['gfcf', 'e3']].forEach(([k, c]) => {
      row[`${k}_yoy`] = gv(Q, c, a, 'real_yoy'); row[`${k}_yoy_prev`] = gv(Q, c, b, 'real_yoy');
      row[`${k}_ctc`] = ytd(c); row[`${k}_annual`] = gv(A, c, ya, 'real_yoy');
    });
    // nominal GDP, RM bn: latest year of the annual accounts, 10 years earlier, CAGR
    const n1 = gv(A, 'e0', ya, 'nominal_level'), yb = `${+ya.slice(0, 4) - 10}${ya.slice(4)}`, n0 = gv(A, 'e0', yb, 'nominal_level');
    row.ngdp_year = ya.slice(0, 4); row.ngdp = n1 == null ? null : n1 / 1000;
    row.ngdp_base_year = n0 == null ? null : yb.slice(0, 4); row.ngdp_base = n0 == null ? null : n0 / 1000;
    row.ngdp_cagr = n1 && n0 ? (Math.pow(n1 / n0, 0.1) - 1) * 100 : null;
    // nominal GDP per capita, RM thousand (long annual file)
    const pc = my_gdp_gni_annual.filter((r) => gn(r.gdp_capita_nominal_level) != null).sort((x, y) => +x.year - +y.year);
    const p1 = pc[pc.length - 1], p0 = p1 ? pc.find((r) => +r.year === +p1.year - 10) : null;
    row.pc_year = p1 ? String(p1.year) : null; row.pc = p1 ? gn(p1.gdp_capita_nominal_level) / 1000 : null;
    row.pc_base_year = p0 ? String(p0.year) : null; row.pc_base = p0 ? gn(p0.gdp_capita_nominal_level) / 1000 : null;
    row.pc_cagr = p1 && p0 ? (Math.pow(gn(p1.gdp_capita_nominal_level) / gn(p0.gdp_capita_nominal_level), 0.1) - 1) * 100 : null;
    return [row];
  },
});

// Domestic demand (calculated, Pri 16 Dec 2026): private consumption + government consumption + gross fixed capital
// formation (e1 + e2 + e3, as DOSM's releases define it, without inventories), added as code 'dd' to the quarterly or
// annual rows; real y/y from its 2015-price level a year earlier (levels at 2015 prices add up exactly).
const DD = ['e1', 'e2', 'e3'];
const addDD = (rows) => {
  const by = new Map();
  rows.forEach((r) => {
    if (!DD.includes(r.code)) return;
    const o = by.get(r.date) || { date: r.date, code: 'dd', component: 'Domestic demand', real: 0, nom: 0, nr: 0, nn: 0 };
    if (r.real_level !== '' && r.real_level != null) { o.real += +r.real_level; o.nr += 1; }
    if (r.nominal_level !== '' && r.nominal_level != null) { o.nom += +r.nominal_level; o.nn += 1; }
    by.set(r.date, o);
  });
  const lv = new Map(Array.from(by.values()).filter((o) => o.nr === 3).map((o) => [o.date, o.real]));
  const dd = Array.from(by.values()).map((o) => {
    const prev = lv.get(`${+o.date.slice(0, 4) - 1}${o.date.slice(4)}`), cur = o.nr === 3 ? o.real : null;
    return { date: o.date, code: 'dd', component: o.component, real_level: cur == null ? '' : String(cur),
      nominal_level: o.nn === 3 ? String(o.nom) : '', real_yoy: cur != null && prev ? String((cur / prev - 1) * 100) : '' };
  });
  return rows.concat(dd);
};

// The table's rows (key = DOSM code), in the State of the economy table's layout: real y/y as published, quarterly, for
// the sparkline, latest value and typical range; change in inventories (e4) as % of nominal GDP instead (no meaningful y/y).
dash.calc('gdp_table', {
  title: 'GDP by industry and expenditure, quarterly',
  description: 'One row per DOSM code and quarter: real y/y as published (measure yoy); for change in inventories and valuables (e4), its nominal value as % of nominal GDP (calculated, measure pct). Imports have no better direction.',
  inputs: ['my_gdp'],
  fn: (raw) => {
    const my_gdp = addDD(raw);
    const Q = gIndex(my_gdp);
    const out = [];
    my_gdp.forEach((r) => {
      if (r.code === 'e4') {
        const g = gv(Q, 'e0', r.date, 'nominal_level'), v = gn(r.nominal_level);
        if (g && v != null) out.push({ indicator: 'e4', measure: 'pct', better: 'none', dec: 1, freq: 'Q', date: r.date, value: (v / g) * 100 });
      } else if (gn(r.real_yoy) != null) {
        out.push({ indicator: r.code, measure: 'yoy', better: r.code.startsWith('e6') ? 'none' : 'up', dec: 1, freq: 'Q', date: r.date, value: gn(r.real_yoy) });
      }
    });
    return out;
  },
});

dash.calc('gdp_cagr5', {
  title: 'Five-year compound growth, real',
  description: 'Per DOSM code (calculated): compound annual growth of the real level (2015 prices) over the five years to the latest year in the annual accounts, (latest / five years earlier)^(1/5) - 1, in %. Not for change in inventories and valuables (e4), which can be negative.',
  inputs: ['my_gdp_annual'],
  fn: (raw) => {
    const my_gdp_annual = addDD(raw);
    const A = gIndex(my_gdp_annual);
    const ys = Array.from(new Set(my_gdp_annual.filter((r) => r.code === 'e0' && r.real_level !== '').map((r) => r.date))).sort();
    const y1 = ys[ys.length - 1], y0 = ys.find((d) => +d.slice(0, 4) === +y1.slice(0, 4) - 5);
    if (!y0) return [];
    return Array.from(new Set(my_gdp_annual.map((r) => r.code))).filter((c) => c !== 'e4').map((c) => {
      const a = gv(A, c, y1, 'real_level'), b = gv(A, c, y0, 'real_level');
      return { code: c, cagr: a > 0 && b > 0 ? (Math.pow(a / b, 0.2) - 1) * 100 : null, from: y0.slice(0, 4), to: y1.slice(0, 4) };
    });
  },
});

dash.calc('gdp_table_4q', {
  title: 'Shares and contributions, latest four quarters',
  description: 'Per DOSM code (calculated): share of nominal GDP, the mean of the latest four quarters of (nominal value / nominal GDP x 100); contribution to real GDP y/y, the mean of the latest four quarters of ((real value - real value a year earlier) / real GDP a year earlier x 100), imports with the sign reversed (they are subtracted from GDP).',
  inputs: ['my_gdp'],
  fn: (raw) => {
    const my_gdp = addDD(raw);
    const Q = gIndex(my_gdp);
    const q4 = Array.from(new Set(my_gdp.filter((r) => r.code === 'e0' && r.real_level !== '').map((r) => r.date))).sort().slice(-4);
    const codes = Array.from(new Set(my_gdp.map((r) => r.code)));
    return codes.map((c) => {
      const sign = c.startsWith('e6') ? -1 : 1;
      const sh = q4.map((d) => { const v = gv(Q, c, d, 'nominal_level'), g = gv(Q, 'e0', d, 'nominal_level'); return v == null || !g ? null : (v / g) * 100; });
      const ct = q4.map((d) => { const x = gv(Q, c, d, 'real_level'), y = gv(Q, c, gBack(d), 'real_level'), g = gv(Q, 'e0', gBack(d), 'real_level'); return x == null || y == null || !g ? null : sign * ((x - y) / g) * 100; });
      const mean = (v) => (v.some((x) => x == null) ? null : v.reduce((s, x) => s + x, 0) / v.length);
      return { code: c, share_4q: mean(sh), contrib_4q: c === 'e0' ? null : mean(ct) };
    });
  },
});

(() => {
  const J = window.JG;
  const { NAVY, BLUE, RED } = J.COL;
  const YELLOW = '#FFC000', GREEN = '#92D050', GREY = '#495057', LGREY = '#ADB5BD', LRED = '#F1A9A0', PURPLE = '#7030A0';
  const bad = (D) => D.status === 'error' || D.status === 'connect' || D.status === 'declined';
  const byDate = (a, b) => (a.date < b.date ? -1 : 1);

  ['g-growth', 'g-level', 'g-pc', 'g-ind', 'g-comp', 'g-gni'].forEach((c) => J.seg(c, c));
  // second toggle on these two cards: <div class="jg-seg" id="<card>-vseg"> (view: data-v G, S, C)
  ['g-ind', 'g-comp'].forEach((c) => {
    const el = document.getElementById(`${c}-vseg`); if (!el) return;
    const btns = Array.from(el.querySelectorAll('button'));
    const key = `${c}V`;
    J.state[key] = J.setting(c, 'show', (btns.find((b) => b.getAttribute('aria-pressed') === 'true') || btns[0]).dataset.v);
    btns.forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.v === J.state[key])));
    el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; J.state[key] = b.dataset.v; btns.forEach((x) => x.setAttribute('aria-pressed', String(x === b))); dash.draw(`${c}-chart`); });
  });

  // data, rebuilt only when a dataset changes
  const Q = () => J.memo('my_gdp', (d) => ({ m: gIndex(d), dates: Array.from(new Set(d.filter((r) => r.code === 'e0').map((r) => r.date))).sort() }));
  const A = () => J.memo('my_gdp_annual', (d) => ({ m: gIndex(d), dates: Array.from(new Set(d.filter((r) => r.code === 'e0').map((r) => r.date))).sort() }));
  const L = () => J.memo('my_gdp_gni_annual', (d) => d.map((r) => { const o = { date: `${r.year}-01-01` }; Object.keys(r).forEach((k) => { if (k !== 'year') o[k] = gn(r[k]); }); return o; }).sort(byDate));

  // a quarterly series: field f of codes summed (one code: as published where f is a published rate)
  const qSeries = (q, f, codes) => q.dates.map((d) => {
    let s = 0; for (const c of codes) { const v = gv(q.m, c, d, f); if (v == null) return null; s += v; } return { date: d, v: s };
  }).filter(Boolean);
  // year to date of the year in progress (the latest quarter's year, if the annual accounts do not have it yet), from
  // the quarters: fn(sum over the year's quarters of field f, same for the quarters a year earlier) -> value
  const ytdPoint = (q, a, fn) => {
    const last = q.dates[q.dates.length - 1], Y = last.slice(0, 4);
    if (a && a.dates.some((d) => d.startsWith(Y))) return null;
    const ds = q.dates.filter((d) => d.startsWith(Y));
    const sum = (codes, f, back) => { let s = 0; for (const d of ds) for (const c of codes) { const [k, g] = gcs(c), v = gv(q.m, k, back ? gBack(d) : d, f); if (v == null) return null; s += g * v; } return s; };
    const v = fn(sum);
    return v == null ? null : { date: `${Y}-01-01`, v, h: true, t: `Q1–Q${ds.length} ${Y}` };
  };
  const pctCh = (a, b) => (a != null && b ? (a / b - 1) * 100 : null);

  // Tiles: each figure is a drawing of its own (one decimal; RM figures without decimals; years as text)
  const latest = () => { const D = dash.data('gdp_latest'); return D.status === 'ok' && D.data.length ? D.data[0] : null; };
  J.drawing('g-tile', (s) => { const a = latest(); s.classList.remove('dash-skeleton'); const v = a ? a[s.dataset.field] : null; s.textContent = v == null ? '—' : J.f1(v); });
  J.drawing('g-tile-n', (s) => { const a = latest(); s.classList.remove('dash-skeleton'); const v = a ? a[s.dataset.field] : null; s.textContent = v == null ? '—' : d3.format(',.0f')(v); });
  J.drawing('g-tile-y', (s) => { const a = latest(); s.textContent = a && a[s.dataset.field] ? a[s.dataset.field] : '—'; });
  J.drawing('g-tile-ytd', (s) => { const a = latest(); s.textContent = a ? `YTD (Q1–Q${a.ytd_q})` : 'YTD'; });

  // Chart 1, GDP growth: real (DOSM), nominal (DOSM) and deflator (calculated: nominal / real level, against a year
  // earlier). Quarterly: % y/y. q/q: seasonally adjusted real GDP, % q/q (DOSM; no SA nominal is published). Annual:
  // DOSM's long annual series (nominal from 1948, real from 1971), deflator from its levels; the year in progress (YTD)
  // from the quarters summed.
  J.drawing('g-growth-chart', () => {
    const v = J.state['g-growth'], q = Q();
    J.startOver['g-growth'] = v === 'A' ? J.setting('g-growth', 'startAnnual', '1971-01-01') : J.setting('g-growth', 'start', '2016-01-01');
    if (v === 'A') {
      const l = L(); if (!J.ready('g-growth', q, l)) return;
      J.state.annual['g-growth'] = true;
      const real = l.filter((r) => r.gdp_real_yoy != null).map((r) => ({ date: r.date, v: r.gdp_real_yoy }));
      const nom = l.filter((r) => r.gdp_nominal_yoy != null).map((r) => ({ date: r.date, v: r.gdp_nominal_yoy }));
      const lv = new Map(l.map((r) => [r.date, r]));
      const defl = l.filter((r) => { const p = lv.get(gBack(r.date)); return p && r.gdp_real_level && p.gdp_real_level && r.gdp_nominal_level && p.gdp_nominal_level; })
        .map((r) => { const p = lv.get(gBack(r.date)); return { date: r.date, v: ((r.gdp_nominal_level / r.gdp_real_level) / (p.gdp_nominal_level / p.gdp_real_level) - 1) * 100 }; });
      const last = q.dates[q.dates.length - 1], Y = last.slice(0, 4);
      if (!real.some((r) => r.date.startsWith(Y))) {
        const yr = ytdPoint(q, null, (s) => pctCh(s(['e0'], 'real_level'), s(['e0'], 'real_level', true)));
        const yn = ytdPoint(q, null, (s) => pctCh(s(['e0'], 'nominal_level'), s(['e0'], 'nominal_level', true)));
        const yd = ytdPoint(q, null, (s) => { const a = s(['e0'], 'nominal_level') / s(['e0'], 'real_level'), b = s(['e0'], 'nominal_level', true) / s(['e0'], 'real_level', true); return isFinite(a / b) ? (a / b - 1) * 100 : null; });
        if (yr) real.push(yr); if (yn) nom.push(yn); if (yd) defl.push(yd);
      }
      J.chart('g-growth', { unit: '% y/y', zero: true, a: true, aria: 'GDP growth, annual', series: [
        { key: 'real', name: 'Real GDP', color: BLUE, suf: '%', rows: real },
        { key: 'nom', name: 'Nominal GDP', color: RED, suf: '%', rows: nom },
        { key: 'defl', name: 'GDP deflator', color: YELLOW, suf: '%', rows: defl }] });
      return;
    }
    if (!J.ready('g-growth', q)) return;
    J.state.annual['g-growth'] = false;
    if (v === 'S') {
      J.chart('g-growth', { unit: '% q/q, seasonally adjusted', zero: true, q: true, aria: 'Real GDP growth, seasonally adjusted, quarterly', series: [
        { key: 'sa', name: 'Real GDP, SA', color: BLUE, bar: true, suf: '%', rows: qSeries(q, 'sa_qoq', ['e0']) }] });
      return;
    }
    const defl = q.dates.map((d) => {
      const n = gv(q.m, 'e0', d, 'nominal_level'), r = gv(q.m, 'e0', d, 'real_level'), n0 = gv(q.m, 'e0', gBack(d), 'nominal_level'), r0 = gv(q.m, 'e0', gBack(d), 'real_level');
      return n && r && n0 && r0 ? { date: d, v: ((n / r) / (n0 / r0) - 1) * 100 } : null;
    }).filter(Boolean);
    J.chart('g-growth', { unit: '% y/y', zero: true, q: true, aria: 'GDP growth, quarterly', series: [
      { key: 'real', name: 'Real GDP', color: BLUE, suf: '%', rows: qSeries(q, 'real_yoy', ['e0']) },
      { key: 'nom', name: 'Nominal GDP', color: RED, suf: '%', rows: qSeries(q, 'nominal_yoy', ['e0']) },
      { key: 'defl', name: 'GDP deflator', color: YELLOW, suf: '%', rows: defl }] });
  });

  // Chart 2, real GDP and GNI growth, annual, as published (DOSM long annual series, from 1971).
  J.drawing('g-gni-chart', () => {
    const l = L(); if (!J.ready('g-gni', l)) return;
    J.state.annual['g-gni'] = true;
    const v = J.state['g-gni'] === 'pc';
    const f = (k) => l.filter((r) => r[k] != null).map((r) => ({ date: r.date, v: r[k] }));
    J.chart('g-gni', { unit: '% y/y', zero: true, a: true, aria: `Real GDP and GNI${v ? ' per capita' : ''} growth, annual`, series: [
      { key: 'gdp', name: v ? 'Real GDP per capita' : 'Real GDP', color: BLUE, suf: '%', rows: f(v ? 'gdp_capita_real_yoy' : 'gdp_real_yoy') },
      { key: 'gni', name: v ? 'Real GNI per capita' : 'Real GNI', color: RED, suf: '%', rows: f(v ? 'gni_capita_real_yoy' : 'gni_real_yoy') }] });
  });

  // Pre-Covid trend (calculated) on the real views of the level and per-capita charts: the 2019 value carried forward
  // at the average annual growth of 2014-2019 ((2019 / 2014)^(1/5) - 1), dashed, to the last year shown.
  function trendOf(main, to) {
    const at = (y) => main.find((r) => r.date.startsWith(String(y)) && !r.h);
    const b0 = at(2014), b1 = at(2019); if (!b0 || !b1) return null;
    const g = Math.pow(b1.v / b0.v, 1 / 5), last = to || +main.filter((r) => !r.h).slice(-1)[0].date.slice(0, 4);
    const rows = []; for (let y = 2019; y <= last; y++) rows.push({ date: `${y}-01-01`, v: b1.v * Math.pow(g, y - 2019) });
    return rows;
  }
  // Its label: the text of the page element lblId (hidden; edit it with the pencil), drawn into the chart so the PNG
  // carries it, above the dashed line, turned to its direction, centred between two gridlines.
  function trendLabel(id, lblId, on) {
    const lbl = document.getElementById(lblId); if (!lbl) return;
    lbl.style.visibility = 'hidden';
    const svg = document.querySelector(`#${id}-chart svg`);
    const tp = on && svg && [...svg.querySelectorAll('path')].find((p) => p.getAttribute('stroke-dasharray') === '5 4');
    if (!tp) return;
    const Ln = tp.getTotalLength();
    const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    t.setAttribute('text-anchor', 'middle'); t.setAttribute('class', 'g-lbl-svg'); t.style.fill = RED;
    t.style.stroke = '#fff'; t.style.strokeWidth = '4px'; t.style.paintOrder = 'stroke'; t.style.strokeLinejoin = 'round';
    t.textContent = lbl.textContent; svg.appendChild(t);
    const at = (f) => {
      const a = tp.getPointAtLength(Ln * Math.max(0, f - 0.05)), c = tp.getPointAtLength(Ln * Math.min(1, f + 0.05)), m = tp.getPointAtLength(Ln * f);
      t.setAttribute('transform', `translate(${m.x},${m.y}) rotate(${Math.atan2(c.y - a.y, c.x - a.x) * 180 / Math.PI}) translate(0,-8)`);
      return t.getBoundingClientRect();
    };
    const grid = [...svg.querySelectorAll('line')].filter((l) => l.getAttribute('y1') === l.getAttribute('y2') && +l.getAttribute('x2') - +l.getAttribute('x1') > 100)
      .map((l) => l.getBoundingClientRect().top).sort((x, y) => x - y);
    const mids = grid.slice(1).map((y, i) => (y + grid[i]) / 2);
    let best = 0.6, bestD = Infinity;
    if (mids.length) for (let f = 0.4; f <= 0.8001; f += 0.02) { const b = at(f), cy = (b.top + b.bottom) / 2, d = Math.min(...mids.map((y) => Math.abs(y - cy))); if (d < bestD) { bestD = d; best = f; } }
    at(best);
  }

  // Chart 3, GDP level, annual (DOSM long annual series: nominal from 1947, real at 2015 prices from 1970), RM bn.
  J.drawing('g-level-chart', () => {
    const l = L(); if (!J.ready('g-level', l)) return;
    J.state.annual['g-level'] = true;
    const real = J.state['g-level'] === 'real', k = real ? 'gdp_real_level' : 'gdp_nominal_level';
    const main = l.filter((r) => r[k] != null).map((r) => ({ date: r.date, v: r[k] / 1000 }));
    const series = [{ key: 'v', name: real ? 'Real GDP' : 'Nominal GDP', color: RED, dec: 0, nolegend: true, rows: main }];
    const tr = real ? trendOf(main) : null;
    if (tr) series.push({ key: 'trend', name: 'Pre-Covid trend', color: RED, dash: '5 4', dec: 0, nolegend: true, nodots: true, rows: tr });
    J.chart('g-level', { unit: real ? 'RM bn, 2015 prices' : 'RM bn', a: true, aria: 'GDP level, RM bn a year', series });
    trendLabel('g-level', 'g-level-trendlbl', !!tr);
  });
  // Real GDP scenarios (calculated): from the last year in DOSM's annual series, five years at the CAGR of the last five
  // years, and, when a number is typed in the box under the title, at that CAGR plus that many ppt (minus for a negative
  // number). The pre-Covid trend runs to the same year. The horizon moves on when DOSM adds a year.
  const scenBase = () => {
    const l = L(); if (!l || l === 'bad') return null;
    const m = l.filter((r) => r.gdp_real_level != null);
    const z = m[m.length - 1], Y = +z.date.slice(0, 4), b = m.find((r) => +r.date.slice(0, 4) === Y - 5);
    return b ? { m, z, Y, a: Math.pow(z.gdp_real_level / b.gdp_real_level, 1 / 5) - 1 } : null;
  };
  // The series are chosen in the card's drop-down (<input type="checkbox" data-k> in index.html); their names, the
  // unit and the custom box are the page's words, read here, so the pencil edits them. The +/- step for the two fixed
  // alternatives is settings.js 'g-scen' band (ppt).
  const scenOn = () => { const on = {}; document.querySelectorAll('#g-scen-dd input[data-k]').forEach((c) => { on[c.dataset.k] = c.checked; }); return on; };
  const scenName = (k, d) => { const c = document.querySelector(`#g-scen-dd input[data-k="${k}"]`), t = c && c.parentElement ? c.parentElement.textContent.trim() : ''; return t || d; };
  const scenX = () => { const el = document.getElementById('g-scen-x'), v = el ? parseFloat(el.value) : NaN; return Number.isFinite(v) ? v : null; };
  // typing a custom value ticks the custom scenario
  document.querySelectorAll('#g-scen-x').forEach((el) => el.addEventListener('input', () => { document.querySelectorAll('#g-scen-dd input[data-k="cus"]').forEach((c) => { c.checked = true; }); dash.draw('g-scen-chart'); }));
  document.querySelectorAll('#g-scen-dd input[data-k]').forEach((el) => el.addEventListener('change', () => dash.draw('g-scen-chart')));
  J.drawing('g-scen-cagr', (el) => { const s = scenBase(); el.textContent = s ? `${d3.format('.1f')(s.a * 100)}%` : '—'; });
  J.drawing('g-scen-chart', () => {
    const l = L(); if (!J.ready('g-scen', l)) return;
    J.state.annual['g-scen'] = true;
    const s = scenBase(); if (!s) return;
    const H = J.setting('g-scen', 'horizon', 5), band = J.setting('g-scen', 'band', 1) / 100, on = scenOn(), cx = scenX();
    // indexed: real GDP in the base year (settings.js 'g-scen' base) = 100
    const by = String(J.setting('g-scen', 'base', 1996)), b0 = s.m.find((r) => r.date.startsWith(by));
    const k = b0 ? 100 / b0.gdp_real_level : 1 / 1000;
    const main = s.m.map((r) => ({ date: r.date, v: r.gdp_real_level * k }));
    const last = main[main.length - 1];
    const path = (g) => [{ date: last.date, v: last.v }].concat(d3.range(1, H + 1).map((i) => ({ date: `${s.Y + i}-01-01`, v: last.v * Math.pow(1 + g, i), f: true, t: `${s.Y + i}F` })));
    const ppt = (v) => `${v < 0 ? '-' : '+'}${d3.format('.1f')(Math.abs(v))}ppt`;   // as the legend's own '+1ppt'
    const all = [
      { key: 'v', color: RED, rows: main, dots: true },
      { key: 'trend', color: RED, dash: '6 3', rows: trendOf(main, s.Y + H) },
      { key: 'a', color: NAVY, rows: path(s.a) },
      { key: 'up', color: GREEN, rows: path(s.a + band) },
      { key: 'dn', color: YELLOW, rows: path(s.a - band) },
      { key: 'cus', color: BLUE, rows: cx == null ? null : path(s.a + cx / 100), suffix: cx == null ? '' : ` ${ppt(cx)}` },
    ];
    const series = all.filter((x) => on[x.key] && x.rows).map((x) => ({ key: x.key, name: scenName(x.key, x.key) + (x.suffix || ''), color: x.color, dash: x.dash, dec: 1, nodots: !x.dots, rows: x.rows }));
    const u = document.getElementById('g-scen-unit'); if (u) u.style.visibility = 'hidden';
    J.chart('g-scen', { unit: u ? u.textContent.trim() : '', a: true, fmark: true, plain: true, aria: 'Real GDP and scenarios for the next five years', series });
  });

  J.drawing('g-level-t', (el) => { el.textContent = J.state['g-level'] === 'real' ? 'real' : 'nominal'; });

  // Chart 4, GDP per capita, annual, RM thousand (DOSM long annual series: nominal from 1947, real from 1970).
  J.drawing('g-pc-chart', () => {
    const l = L(); if (!J.ready('g-pc', l)) return;
    J.state.annual['g-pc'] = true;
    const real = J.state['g-pc'] === 'real', k = real ? 'gdp_capita_real_level' : 'gdp_capita_nominal_level';
    const main = l.filter((r) => r[k] != null).map((r) => ({ date: r.date, v: r[k] / 1000 }));
    const series = [{ key: 'pc', name: real ? 'Real GDP per capita' : 'GDP per capita', color: RED, dec: 1, nolegend: true, rows: main }];
    const tr = real ? trendOf(main) : null;
    if (tr) series.push({ key: 'trend', name: 'Pre-Covid trend', color: RED, dash: '5 4', dec: 1, nolegend: true, nodots: true, rows: tr });
    J.chart('g-pc', { unit: real ? "RM '000, 2015 prices" : "RM '000", a: true, aria: 'GDP per capita, annual', series });
    trendLabel('g-pc', 'g-pc-trendlbl', !!tr);
  });
  J.drawing('g-pc-t', (el) => { el.textContent = J.state['g-pc'] === 'real' ? 'real' : 'nominal'; });

  // Charts 5 and 6, by industry and by expenditure: Growth (% y/y as published; groups of codes calculated from summed
  // levels), Shares (% of nominal GDP, calculated) and Contribution (change in the real level over a year / real GDP a
  // year earlier, calculated; imports subtracted), quarterly or annual (annual accounts from 2015; the year in progress
  // from the quarters summed, YTD).
  function partsChart(id, groups, growthOnly, contribOnly, totals) {
    const view = J.state[`${id}V`] || 'G', An = J.state[id] === 'A', q = Q(), a = A();
    if (!J.ready(id, q, a)) return;
    J.state.annual[id] = An;
    const src = An ? a : q;
    const back = gBack;
    const point = (codes, sign, d, m) => {
      const sum = (f, dd) => { let s = 0; for (const c of codes) { const [k, g] = gcs(c), v = gv(m, k, dd, f); if (v == null) return null; s += g * v; } return s; };
      if (view === 'S') { const n = sum('nominal_level', d), g = gv(m, 'e0', d, 'nominal_level'); return n != null && g ? sign * (n / g) * 100 : null; }
      const now = sum('real_level', d), was = sum('real_level', back(d)), g0 = gv(m, 'e0', back(d), 'real_level');
      if (now == null || was == null) return null;
      if (view === 'C') return g0 ? sign * ((now - was) / g0) * 100 : null;
      if (codes.length === 1) { const p = gv(m, codes[0], d, 'real_yoy'); if (p != null) return p; }
      return (now / was - 1) * 100;
    };
    const rows = (codes, sign = 1) => {
      const out = src.dates.map((d) => { const v = point(codes, sign, d, src.m); return v == null ? null : { date: d, v }; }).filter(Boolean);
      if (An) {
        const y = ytdPoint(q, a, (s) => {
          if (view === 'S') { const n = s(codes, 'nominal_level'), g = s(['e0'], 'nominal_level'); return n != null && g ? sign * (n / g) * 100 : null; }
          const now = s(codes, 'real_level'), was = s(codes, 'real_level', true), g0 = s(['e0'], 'real_level', true);
          if (now == null || was == null) return null;
          return view === 'C' ? (g0 ? sign * ((now - was) / g0) * 100 : null) : (now / was - 1) * 100;
        });
        if (y) out.push(y);
      }
      return out;
    };
    const aria = `${id === 'g-ind' ? 'GDP by industry' : 'GDP by expenditure'}, ${view === 'S' ? 'shares of nominal GDP' : view === 'C' ? 'contributions to real growth' : 'real growth'}, ${An ? 'annual' : 'quarterly'}`;
    // GDP red, dashed on the expenditure chart (colours matched to Singapore's, Pri 17 Dec 2026)
    const gdp = { key: 'gdp', name: 'GDP y/y', color: RED, dash: id === 'g-comp' ? '5 3' : undefined, top: true, suf: '%', rows: rows(['e0']) };
    // a total of some of the bars, drawn as a dashed line over them (shares and contributions)
    const tot = (suf) => (totals || []).map((t) => ({ key: t.k, name: t.name, color: t.color, dash: t.dash, top: true, nodots: true, suf, rows: rows(t.codes) }));
    if (view === 'S') {
      J.chart(id, { unit: '% of GDP', zero: true, cap: groups.every((g) => !g.sign) ? 100 : null, q: !An, a: An, aria,
        series: tot('%').concat(groups.slice().reverse().map((g) => ({ key: g.k, name: g.name, tip: g.tip, color: g.color, bar: true, z: groups.indexOf(g), suf: '%', rows: rows(g.codes, g.sign || 1) }))) });
    } else if (view === 'C') {
      const gc = contribOnly || groups;
      J.chart(id, { unit: 'ppt', zero: true, q: !An, a: An, aria,
        series: [gdp].concat(tot(' ppt'), gc.slice().reverse().map((g) => ({ key: g.k, name: g.name, tip: g.tip, color: g.color, bar: true, z: gc.indexOf(g), suf: ' ppt', rows: rows(g.codes, g.sign || 1) }))) });
    } else {
      const gs = growthOnly || groups;
      J.chart(id, { unit: '% y/y', zero: true, q: !An, a: An, aria,
        series: [{ ...gdp, name: 'GDP' }].concat(gs.map((g) => ({ key: g.k, name: g.name, tip: g.tip, color: g.color, suf: '%', rows: rows(g.codes) }))) });
    }
  }
  // industry: the four goods sectors, the five services groups and import duties (they add up to GDP); growth shows
  // the five sectors
  const IND = [
    { k: 'agr', name: 'Agri', tip: 'Agriculture', codes: ['p1'], color: GREEN },
    { k: 'min', name: 'Mining', codes: ['p2'], color: GREY },
    { k: 'mfg', name: 'Mfg', tip: 'Manufacturing', codes: ['p3'], color: NAVY },
    { k: 'con', name: 'Constr.', tip: 'Construction', codes: ['p4'], color: YELLOW },
    { k: 's1', name: 'Utilities', tip: 'Utilities, transport and ICT', codes: ['p5.1'], color: '#1F4E79' },
    { k: 's2', name: 'Trade', tip: 'Trade, food and accommodation', codes: ['p5.2'], color: BLUE },
    { k: 's3', name: 'Finance', tip: 'Finance, real estate and business services', codes: ['p5.3'], color: PURPLE },
    { k: 's4', name: 'Other svcs', tip: 'Other services', codes: ['p5.4'], color: LRED },
    { k: 's5', name: 'Govt', tip: 'Government services', codes: ['p5.5'], color: LGREY },
    { k: 'dut', name: 'Duties', tip: 'Import duties', codes: ['p6'], color: '#A6A6A6' },
  ];
  const IND_G = [{ ...IND[0], name: 'Agriculture' }, IND[1], { ...IND[2], name: 'Manufacturing' }, { ...IND[3], name: 'Construction' }, { k: 'svc', name: 'Services', codes: ['p5'], color: BLUE }];
  // shares and contributions: services in total is a bar too, beside its five groups; the legend's tick boxes switch
  // between the two (Pri 12 Dec 2026). It opens unticked, so the bars add up; trade takes a light blue so services can
  // keep the blue it has on the growth view.
  const IND_SC = IND.slice(0, 4).concat([{ k: 'svcA', name: 'Services', codes: ['p5'], color: BLUE }],
    IND.slice(4).map((g) => (g.k === 's2' ? { ...g, color: '#9DC3E6' } : g)));
  J.state.extOff['g-ind'] = J.state.extOff['g-ind'] || { svcA: true };
  J.drawing('g-ind-chart', () => partsChart('g-ind', IND_SC, IND_G));
  // expenditure: private consumption (incl. NPISH), government consumption, GFCF, change in inventories, exports,
  // imports (subtracted; drawn below zero in shares and contributions)
  // colours as on Singapore's GDP by expenditure chart (Pri 17 Dec 2026)
  const EXP = [
    { k: 'hh', name: 'Pvt consumption', tip: 'Private consumption', codes: ['e1'], color: BLUE },
    { k: 'gov', name: 'Govt cons.', tip: 'Government consumption', codes: ['e2'], color: GREY },
    { k: 'gfcf', name: 'Investment', tip: 'Fixed investment', codes: ['e3'], color: YELLOW },
    { k: 'inv', name: 'Inventories', tip: 'Change in inventories', codes: ['e4'], color: LGREY },
    { k: 'x', name: 'Exports', codes: ['e5'], color: GREEN },
    { k: 'm', name: 'Imports', codes: ['e6'], color: NAVY, sign: -1 },
  ];
  const EXP_G = [EXP[0], EXP[1], EXP[2], EXP[4], { ...EXP[5], sign: 1 }];
  // contributions: exports and imports as separate bars, imports below zero (Pri 16 Dec 2026, replacing net exports)
  J.drawing('g-comp-chart', () => partsChart('g-comp', EXP, EXP_G));

  // Table: rows and labels in index.html (<tr data-k="DOSM code">); J.sparkTable fills the sparkline, latest value and
  // typical range; this fills the share and contribution cells (data-c="share", "contrib").
  J.drawing('g-comp-table', () => {
    J.sparkTable('g-components', 'gdp_table');
    const T = dash.data('gdp_table_4q');
    const by = T.status === 'ok' ? new Map(T.data.map((r) => [r.code, r])) : new Map();
    document.querySelectorAll('#g-components-table tbody tr[data-k]').forEach((tr) => {
      const r = by.get(tr.dataset.k);
      tr.querySelectorAll('[data-c="share"], [data-c="contrib"]').forEach((td) => {
        const v = r ? r[td.dataset.c === 'share' ? 'share_4q' : 'contrib_4q'] : null;
        td.textContent = v == null ? '' : J.f1(v).replace(/^-0\.0$/, '0.0');
      });
    });
    // five-year CAGR column (data-c="cagr") and its years in the heading (data-draw g-cagr-yrs is its own drawing)
    const C = dash.data('gdp_cagr5');
    const cg = C.status === 'ok' ? new Map(C.data.map((r) => [r.code, r.cagr])) : new Map();
    document.querySelectorAll('#g-components-table tbody tr[data-k] [data-c="cagr"]').forEach((td) => {
      const v = cg.get(td.closest('tr').dataset.k);
      td.textContent = v == null ? '' : J.f1(v).replace(/^-0\.0$/, '0.0');
    });
  });
  J.drawing('g-cagr-yrs', (el) => { const C = dash.data('gdp_cagr5'); el.textContent = C.status === 'ok' && C.data.length ? `${C.data[0].from}\u2013${C.data[0].to.slice(2)}` : '\u2014'; });
  J.drawing('g-table-q', (el) => { const D = dash.data('gdp_latest'); el.textContent = D.status === 'ok' && D.data.length ? `Q${gQ(D.data[0].date)} ${D.data[0].date.slice(0, 4)}` : ''; });
  // collapsible group headings (Industry, Expenditure): the button is in the HTML; only aria-expanded and hidden change
  document.querySelectorAll('#g-components-table tr.g-grp').forEach((g) => {
    const b = g.querySelector('.g-grp-btn'); if (!b) return;
    b.addEventListener('click', () => {
      const open = b.getAttribute('aria-expanded') !== 'true';
      b.setAttribute('aria-expanded', String(open));
      for (let r = g.nextElementSibling; r && !r.classList.contains('g-grp') && !r.classList.contains('gdp'); r = r.nextElementSibling) r.hidden = !open;
    });
  });
  J.redrawGdp = () => J.redrawPage('gdp');
})();
