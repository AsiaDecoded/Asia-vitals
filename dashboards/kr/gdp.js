// South Korea GDP tab: Bank of Korea national accounts via ECOS, chained 2020 won (kr_gdp_ecos in AsiaDecoded/asia-vitals).
//   kr_gdp: quarterly by component (codes: gdp; p = economic activity; e = expenditure; x = contribution-only rows,
//           domestic demand and net exports): real and nominal levels (KRW bn), real y/y (BoK's published rate where
//           ECOS has it, else from the levels), real q/q SA (published, main parts only), nominal y/y, contributions to
//           real y/y (published) and to SA q/q (published).
//   kr_gdp_annual: the same, annual (no q/q).
//   kr_gdp_main: quarterly headline rates (published SA q/q and y/y of GDP, nominal GDP, GNI, deflator; GVA, GDI and
//           GNI levels and y/y from them).
//   kr_gdp_main_annual: annual GDP and GNI in won and US$, per capita in won and US$, growth and deflator as published.
// Calculated here: year-to-date growth and the YTD point on annual charts, 10-year CAGRs, shares of nominal GDP,
// typical ranges, the pre-Covid trend, real GDP per capita (population derived from the published nominal GDP and
// nominal GDP per capita). Everything else is as the Bank of Korea publishes it. Chart settings (opening window, opening
// view) are in settings.js; titles, labels and table rows in index.html.

const kn = (v) => (v === '' || v == null ? null : Number(v));
const kd = (d) => String(d).slice(0, 10);
const kBack = (d) => `${+d.slice(0, 4) - 1}${d.slice(4)}`;
const kQ = (d) => Math.floor((+d.slice(5, 7) - 1) / 3) + 1;
// {code|date: row} for a component file
const kIdx = (rows) => { const m = new Map(); rows.forEach((r) => m.set(`${r.code}|${kd(r.date)}`, r)); return m; };
const kv = (m, code, date, f) => { const r = m.get(`${code}|${date}`); return r ? kn(r[f]) : null; };
const kDates = (rows) => Array.from(new Set(rows.filter((r) => r.code === 'gdp' && r.real_level !== '').map((r) => kd(r.date)))).sort();
// rows with no meaningful y/y: shown as % of nominal GDP
const K_PCT = ['e1020120', 'e10501'];

dash.calc('gdp_latest', {
  title: 'Headline GDP figures',
  description: 'For the tiles: real y/y in the latest quarter and the one before for GDP, manufacturing (p1103), services (p1117), private consumption (e1010110) and gross fixed capital formation (e1020110), BoK published where ECOS has it, else from the levels; real q/q SA (published); year to date (calculated: the quarters of the year so far summed at chained 2020 prices, against the same quarters a year earlier); the last full year (annual accounts). Nominal GDP (KRW tn) and nominal GDP per capita (KRW million and US$, BoK 200Y101): latest year, 10 years earlier and the compound annual growth rate over those 10 years (calculated: (latest / base)^(1/10) - 1).',
  inputs: ['kr_gdp', 'kr_gdp_annual', 'kr_gdp_main_annual'],
  fn: (kr_gdp, kr_gdp_annual, kr_gdp_main_annual) => {
    const Q = kIdx(kr_gdp), A = kIdx(kr_gdp_annual), qd = kDates(kr_gdp), ad = kDates(kr_gdp_annual);
    const a = qd[qd.length - 1], b = qd[qd.length - 2], Y = a.slice(0, 4), ya = ad[ad.length - 1];
    const ytdDates = qd.filter((d) => d.startsWith(Y));
    const ytd = (c) => {
      let now = 0, was = 0;
      for (const d of ytdDates) { const x = kv(Q, c, d, 'real_level'), y = kv(Q, c, kBack(d), 'real_level'); if (x == null || y == null) return null; now += x; was += y; }
      return was ? (now / was - 1) * 100 : null;
    };
    const row = { date: a, ytd_q: ytdDates.length, gdp_year: ya.slice(0, 4) };
    [['gdp', 'gdp'], ['mfg', 'p1103'], ['svc', 'p1117'], ['hh', 'e1010110'], ['gfcf', 'e1020110']].forEach(([k, c]) => {
      row[`${k}_yoy`] = kv(Q, c, a, 'real_yoy'); row[`${k}_yoy_prev`] = kv(Q, c, b, 'real_yoy');
      row[`${k}_qoq`] = kv(Q, c, a, 'real_qoq_sa'); row[`${k}_qoq_prev`] = kv(Q, c, b, 'real_qoq_sa');
      row[`${k}_ctc`] = ytd(c); row[`${k}_annual`] = kv(A, c, ya, 'real_yoy');
    });
    const M = kr_gdp_main_annual.map((r) => ({ y: String(r.year), n: kn(r.gdp_nominal), pc: kn(r.gdp_pc_krw), usd: kn(r.gdp_pc_usd) })).filter((r) => r.n != null).sort((p, q) => +p.y - +q.y);
    const m1 = M[M.length - 1], m0 = m1 ? M.find((r) => +r.y === +m1.y - 10) : null;
    const cagr = (x, y) => (x && y ? (Math.pow(x / y, 0.1) - 1) * 100 : null);
    if (m1) {
      row.ngdp_year = m1.y; row.ngdp = m1.n / 1000; row.pc_year = m1.y; row.pc = m1.pc == null ? null : m1.pc / 1e6; row.pc_usd = m1.usd;
    }
    if (m0) {
      row.ngdp_base_year = m0.y; row.ngdp_base = m0.n / 1000; row.ngdp_cagr = cagr(m1.n, m0.n);
      row.pc_base_year = m0.y; row.pc_base = m0.pc == null ? null : m0.pc / 1e6; row.pc_cagr = cagr(m1.pc, m0.pc);
      row.pc_usd_base = m0.usd; row.pc_usd_cagr = cagr(m1.usd, m0.usd);
    }
    return [row];
  },
});

// The table's rows (key = code), in the State of the economy table's layout, quarterly: real y/y (measure yoy); for
// changes in inventories and the statistical discrepancy, their nominal value as % of nominal GDP instead (measure pct).
dash.calc('gdp_table', {
  title: 'GDP by industry and expenditure, quarterly, y/y',
  description: 'One row per code and quarter: real y/y (BoK published where ECOS has it, else from the levels); for changes in inventories and valuables (e1020120) and the statistical discrepancy (e10501), the nominal value as % of nominal GDP (calculated, measure pct). Imports have no better direction.',
  inputs: ['kr_gdp'],
  fn: (kr_gdp) => {
    const Q = kIdx(kr_gdp), out = [];
    kr_gdp.forEach((r) => {
      const d = kd(r.date);
      if (K_PCT.includes(r.code)) {
        const g = kv(Q, 'gdp', d, 'nominal_level'), v = kn(r.nominal_level);
        if (g && v != null) out.push({ indicator: r.code, measure: 'pct', better: 'none', dec: 1, freq: 'Q', date: d, value: (v / g) * 100 });
      } else if (kn(r.real_yoy) != null) {
        out.push({ indicator: r.code, measure: 'yoy', better: r.code.startsWith('e104') ? 'none' : 'up', dec: 1, freq: 'Q', date: d, value: kn(r.real_yoy) });
      }
    });
    return out;
  },
});

// The same table on the SA q/q view: the Bank of Korea's published seasonally adjusted q/q, for the parts it publishes.
dash.calc('gdp_table_sa', {
  title: 'GDP by industry and expenditure, quarterly, q/q SA',
  description: 'One row per code and quarter: real q/q, seasonally adjusted, as published by the Bank of Korea (ECOS 200Y102: GDP, agriculture, manufacturing, construction, services, private and government consumption, construction and equipment investment, goods exports and imports). Other rows are empty.',
  inputs: ['kr_gdp'],
  fn: (kr_gdp) => kr_gdp.filter((r) => kn(r.real_qoq_sa) != null).map((r) => ({ indicator: r.code, measure: 'qoq', better: r.code.startsWith('e104') ? 'none' : 'up', dec: 1, freq: 'Q', date: kd(r.date), value: kn(r.real_qoq_sa) })),
});

dash.calc('gdp_table_4q', {
  title: 'Shares and contributions, latest four quarters',
  description: 'Per code: share of nominal GDP, the mean of the latest four quarters of (nominal value / nominal GDP x 100), calculated; contribution to real GDP y/y, the mean of the latest four quarters of the Bank of Korea published contributions (ECOS 200Y124 and 200Y126), imports with the sign reversed (BoK publishes them as a positive amount that is deducted).',
  inputs: ['kr_gdp'],
  fn: (kr_gdp) => {
    const Q = kIdx(kr_gdp), q4 = kDates(kr_gdp).slice(-4);
    const codes = Array.from(new Set(kr_gdp.map((r) => r.code)));
    const mean = (v) => (v.some((x) => x == null) ? null : v.reduce((s, x) => s + x, 0) / v.length);
    return codes.map((c) => {
      const sign = c.startsWith('e104') ? -1 : 1;
      const sh = q4.map((d) => { const v = kv(Q, c, d, 'nominal_level'), g = kv(Q, 'gdp', d, 'nominal_level'); return v == null || !g ? null : sign * (v / g) * 100; });
      const ct = q4.map((d) => { const v = kv(Q, c, d, 'contrib_yoy'); return v == null ? null : sign * v; });   // BoK publishes imports' contribution as a positive deduction
      return { code: c, share_4q: c === 'gdp' ? 100 : mean(sh), contrib_4q: c === 'gdp' ? null : mean(ct) };
    });
  },
});

(() => {
  const J = window.JG;
  const { NAVY, BLUE, RED } = J.COL;
  const YELLOW = '#FFC000', GREEN = '#92D050', GREY = '#495057', LGREY = '#ADB5BD', LRED = '#F1A9A0', PURPLE = '#7030A0', DBLUE = '#1F4E79', LBLUE = '#9DC3E6';

  ['g-growth', 'g-gva', 'g-level', 'g-pc', 'g-ind', 'g-comp'].forEach((c) => J.seg(c, c));
  // second toggle on the industry and expenditure charts: <div class="jg-seg" id="<card>-vseg"> (data-v G, S, C)
  ['g-ind', 'g-comp'].forEach((c) => {
    const el = document.getElementById(`${c}-vseg`); if (!el) return;
    const btns = Array.from(el.querySelectorAll('button')), key = `${c}V`;
    J.state[key] = J.setting(c, 'show', (btns.find((b) => b.getAttribute('aria-pressed') === 'true') || btns[0]).dataset.v);
    btns.forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.v === J.state[key])));
    el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; J.state[key] = b.dataset.v; btns.forEach((x) => x.setAttribute('aria-pressed', String(x === b))); dash.draw(`${c}-chart`); });
  });
  // the components table's toggle (y/y | q/q SA) redraws the table and its column heading
  (() => {
    const el = document.getElementById('g-components-seg'); if (!el) return;
    const btns = Array.from(el.querySelectorAll('button'));
    J.state['g-components'] = J.setting('g-components', 'view', (btns.find((b) => b.getAttribute('aria-pressed') === 'true') || btns[0]).dataset.f);
    btns.forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.f === J.state['g-components'])));
    el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; J.state['g-components'] = b.dataset.f; btns.forEach((x) => x.setAttribute('aria-pressed', String(x === b))); dash.draw('g-comp-table'); dash.draw('g-table-m'); });
  })();

  // data, rebuilt only when a dataset changes
  const Q = () => J.memo('kr_gdp', (d) => ({ m: kIdx(d), dates: kDates(d) }));
  const A = () => J.memo('kr_gdp_annual', (d) => ({ m: kIdx(d), dates: kDates(d) }));
  const MQ = () => J.memo('kr_gdp_main', (d) => d.map((r) => { const o = { date: kd(r.date) }; Object.keys(r).forEach((k) => { if (k !== 'date') o[k] = kn(r[k]); }); return o; }).sort((a, b) => (a.date < b.date ? -1 : 1)));
  const MA = () => J.memo('kr_gdp_main_annual', (d) => d.map((r) => { const o = { date: `${r.year}-01-01` }; Object.keys(r).forEach((k) => { if (k !== 'year') o[k] = kn(r[k]); }); return o; }).sort((a, b) => (a.date < b.date ? -1 : 1)));
  const col = (rows, k, f = (v) => v) => rows.filter((r) => r[k] != null).map((r) => ({ date: r.date, v: f(r[k]) }));
  const qField = (q, code, f) => q.dates.map((d) => { const v = kv(q.m, code, d, f); return v == null ? null : { date: d, v }; }).filter(Boolean);
  const pctCh = (a, b) => (a != null && b ? (a / b - 1) * 100 : null);

  // the year in progress (the latest quarter's year, if the annual accounts do not have it yet), from the quarters:
  // fn(sum) where sum(codes, field, back) adds the year's quarters (back: the same quarters a year earlier)
  const ytdPoint = (q, a, fn) => {
    const last = q.dates[q.dates.length - 1], Y = last.slice(0, 4);
    if (a && a.dates.some((d) => d.startsWith(Y))) return null;
    const ds = q.dates.filter((d) => d.startsWith(Y));
    const sum = (codes, f, back) => { let s = 0; for (const d of ds) for (const c of codes) { const v = kv(q.m, c, back ? kBack(d) : d, f); if (v == null) return null; s += v; } return s; };
    const v = fn(sum);
    return v == null ? null : { date: `${Y}-01-01`, v, h: true, t: `Q1–Q${ds.length} ${Y}` };
  };

  // Tiles: one drawing per figure (one decimal; won figures without decimals; years as text)
  const latest = () => { const D = dash.data('gdp_latest'); return D.status === 'ok' && D.data.length ? D.data[0] : null; };
  J.drawing('g-tile', (s) => { const a = latest(); s.classList.remove('dash-skeleton'); const v = a ? a[s.dataset.field] : null; s.textContent = v == null ? '—' : J.f1(v); });
  J.drawing('g-tile-n', (s) => { const a = latest(); s.classList.remove('dash-skeleton'); const v = a ? a[s.dataset.field] : null; s.textContent = v == null ? '—' : d3.format(',.0f')(v); });
  J.drawing('g-tile-y', (s) => { const a = latest(); s.textContent = a && a[s.dataset.field] ? a[s.dataset.field] : '—'; });
  J.drawing('g-tile-ytd', (s) => { const a = latest(); s.textContent = a ? `YTD (Q1–Q${a.ytd_q})` : 'YTD'; });
  J.drawing('g-tile-q', (s) => { const a = latest(); s.classList.remove('dash-skeleton'); s.textContent = a ? `Q${kQ(a.date)} ${a.date.slice(0, 4)}` : '—'; });

  // Chart: GDP growth. Quarterly: real, nominal and deflator, % y/y (published; nominal before 2011 from the levels).
  // q/q SA: real and nominal GDP, seasonally adjusted (published; nominal from 2010). Annual: real, nominal and deflator
  // (published, 200Y101); the year in progress (YTD) from the quarters summed.
  J.drawing('g-growth-chart', () => {
    const v = J.state['g-growth'];
    if (v === 'A') {
      const ma = MA(), q = Q(); if (!J.ready('g-growth', ma, q)) return;
      J.state.annual['g-growth'] = true;
      J.startOver['g-growth'] = J.setting('g-growth', 'startAnnual', '1954-01-01');
      const real = col(ma, 'real_growth'), nom = col(ma, 'nominal_growth'), defl = col(ma, 'deflator_change');
      const Y = q.dates[q.dates.length - 1].slice(0, 4);
      if (!real.some((r) => r.date.startsWith(Y))) {
        const yr = ytdPoint(q, null, (s) => pctCh(s(['gdp'], 'real_level'), s(['gdp'], 'real_level', true)));
        const yn = ytdPoint(q, null, (s) => pctCh(s(['gdp'], 'nominal_level'), s(['gdp'], 'nominal_level', true)));
        const yd = ytdPoint(q, null, (s) => { const a = s(['gdp'], 'nominal_level') / s(['gdp'], 'real_level'), b = s(['gdp'], 'nominal_level', true) / s(['gdp'], 'real_level', true); return isFinite(a / b) ? (a / b - 1) * 100 : null; });
        if (yr) real.push(yr); if (yn) nom.push(yn); if (yd) defl.push(yd);
      }
      J.chart('g-growth', { unit: '% y/y', zero: true, a: true, aria: 'GDP growth, annual', series: [
        { key: 'real', name: 'Real GDP', color: BLUE, suf: '%', rows: real },
        { key: 'nom', name: 'Nominal GDP', color: RED, suf: '%', rows: nom },
        { key: 'defl', name: 'GDP deflator', color: YELLOW, suf: '%', rows: defl }] });
      return;
    }
    const mq = MQ(); if (!J.ready('g-growth', mq)) return;
    J.state.annual['g-growth'] = false;
    J.startOver['g-growth'] = J.setting('g-growth', 'start', '2016-01-01');
    if (v === 'S') {
      J.chart('g-growth', { unit: '% q/q, seasonally adjusted', zero: true, q: true, aria: 'GDP growth, seasonally adjusted, quarterly', series: [
        { key: 'sreal', name: 'Real GDP', color: BLUE, suf: '%', rows: col(mq, 'gdp_real_qoq_sa') },
        { key: 'snom', name: 'Nominal GDP', color: RED, suf: '%', rows: col(mq, 'nominal_qoq') }] });
      return;
    }
    J.chart('g-growth', { unit: '% y/y', zero: true, q: true, aria: 'GDP growth, quarterly', series: [
      { key: 'real', name: 'Real GDP', color: BLUE, suf: '%', rows: col(mq, 'gdp_real_yoy') },
      { key: 'nom', name: 'Nominal GDP', color: RED, suf: '%', rows: col(mq, 'nominal_yoy') },
      { key: 'defl', name: 'GDP deflator', color: YELLOW, suf: '%', rows: col(mq, 'deflator_yoy') }] });
  });

  // Chart: real GDP, GVA, GDI and GNI growth, % y/y. Quarterly: GDP published, the others from the levels; annual: GDP
  // published (200Y101), the others from the levels; the year in progress (YTD) from the quarters summed.
  J.drawing('g-gva-chart', () => {
    const An = J.state['g-gva'] === 'A';
    const ser = (rows, k) => rows.filter((r) => r[k] != null);
    if (An) {
      const ma = MA(), mq = MQ(); if (!J.ready('g-gva', ma, mq)) return;
      J.state.annual['g-gva'] = true;
      J.startOver['g-gva'] = J.setting('g-gva', 'startAnnual', '1954-01-01');
      const lv = new Map(ma.map((r) => [r.date, r]));
      const yoy = (k) => ma.map((r) => { const p = lv.get(kBack(r.date)); const v = p ? pctCh(r[k], p[k]) : null; return v == null ? null : { date: r.date, v }; }).filter(Boolean);
      const Y = mq[mq.length - 1].date.slice(0, 4), ds = mq.filter((r) => r.date.startsWith(Y));
      const ytd = (k, rows) => {
        if (rows.some((r) => r.date.startsWith(Y))) return rows;
        const back = new Map(mq.map((r) => [r.date, r]));
        let a = 0, b = 0; for (const r of ds) { const p = back.get(kBack(r.date)); if (!p || r[k] == null || p[k] == null) return rows; a += r[k]; b += p[k]; }
        return rows.concat([{ date: `${Y}-01-01`, v: (a / b - 1) * 100, h: true, t: `Q1–Q${ds.length} ${Y}` }]);
      };
      J.chart('g-gva', { unit: '% y/y', zero: true, a: true, aria: 'Real GDP, GVA, GDI and GNI growth, annual', series: [
        { key: 'gdp', name: 'Real GDP', color: BLUE, suf: '%', rows: ytd('gdp_real', col(ma, 'real_growth')) },
        { key: 'gva', name: 'Real GVA', color: NAVY, suf: '%', rows: ytd('gva_real', yoy('gva_real')) },
        { key: 'gdi', name: 'Real GDI', color: YELLOW, suf: '%', rows: ytd('gdi_real', yoy('gdi_real')) },
        { key: 'gni', name: 'Real GNI', color: RED, suf: '%', rows: ytd('gni_real', yoy('gni_real')) }] });
      return;
    }
    const mq = MQ(); if (!J.ready('g-gva', mq)) return;
    J.state.annual['g-gva'] = false;
    J.startOver['g-gva'] = J.setting('g-gva', 'start', '2016-01-01');
    J.chart('g-gva', { unit: '% y/y', zero: true, q: true, aria: 'Real GDP, GVA, GDI and GNI growth, quarterly', series: [
      { key: 'gdp', name: 'Real GDP', color: BLUE, suf: '%', rows: col(ser(mq, 'gdp_real_yoy'), 'gdp_real_yoy') },
      { key: 'gva', name: 'Real GVA', color: NAVY, suf: '%', rows: col(mq, 'gva_real_yoy') },
      { key: 'gdi', name: 'Real GDI', color: YELLOW, suf: '%', rows: col(mq, 'gdi_real_yoy') },
      { key: 'gni', name: 'Real GNI', color: RED, suf: '%', rows: col(mq, 'gni_real_yoy') }] });
  });

  // Pre-Covid trend (calculated) on the real views of the level and per-capita charts: the 2019 value carried forward
  // at the average annual growth of 2014-2019 ((2019 / 2014)^(1/5) - 1), dashed, to the last year shown.
  function trendOf(main) {
    const at = (y) => main.find((r) => r.date.startsWith(String(y)) && !r.h);
    const b0 = at(2014), b1 = at(2019); if (!b0 || !b1) return null;
    const g = Math.pow(b1.v / b0.v, 1 / 5), last = +main.filter((r) => !r.h).slice(-1)[0].date.slice(0, 4);
    const rows = []; for (let y = 2019; y <= last; y++) rows.push({ date: `${y}-01-01`, v: b1.v * Math.pow(g, y - 2019) });
    return rows;
  }
  // Its label: the text of the hidden page element lblId (edit it with the pencil), drawn into the chart (so the PNG
  // carries it) above the dashed line, turned to its direction.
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
    const f = 0.6, a = tp.getPointAtLength(Ln * (f - 0.05)), c = tp.getPointAtLength(Ln * (f + 0.05)), m = tp.getPointAtLength(Ln * f);
    t.setAttribute('transform', `translate(${m.x},${m.y}) rotate(${Math.atan2(c.y - a.y, c.x - a.x) * 180 / Math.PI}) translate(0,-8)`);
  }

  // Chart: GDP level, annual, KRW tn (real: chained 2020 won, 1953-; nominal, 1953-), with the YTD point left out (a
  // part year is not comparable with full-year levels).
  J.drawing('g-level-chart', () => {
    const ma = MA(); if (!J.ready('g-level', ma)) return;
    J.state.annual['g-level'] = true;
    const real = J.state['g-level'] === 'real';
    const main = col(ma, real ? 'gdp_real' : 'gdp_nominal', (v) => v / 1000);
    const series = [{ key: 'v', name: real ? 'Real GDP' : 'Nominal GDP', color: RED, dec: 0, nolegend: true, rows: main }];
    const tr = real ? trendOf(main) : null;
    if (tr) series.push({ key: 'trend', name: 'Pre-Covid trend', color: RED, dash: '5 4', dec: 0, nolegend: true, nodots: true, rows: tr });
    J.chart('g-level', { unit: real ? 'KRW tn, chained 2020 prices' : 'KRW tn', a: true, aria: 'GDP level, KRW tn a year', series });
    trendLabel('g-level', 'g-level-trendlbl', !!tr);
  });
  J.drawing('g-level-t', (el) => { el.textContent = J.state['g-level'] === 'real' ? 'real' : 'nominal'; });

  // Chart: GDP per capita, annual. Nominal: KRW million (published); US$: US$ thousand (published); real: KRW million
  // at chained 2020 prices (calculated: real GDP / population, population = nominal GDP / nominal GDP per capita).
  J.drawing('g-pc-chart', () => {
    const ma = MA(); if (!J.ready('g-pc', ma)) return;
    J.state.annual['g-pc'] = true;
    const v = J.state['g-pc'];
    let main, unit, name;
    if (v === 'usd') { main = col(ma, 'gdp_pc_usd', (x) => x / 1000); unit = "US$ '000"; name = 'GDP per capita, US$'; }
    else if (v === 'real') {
      main = ma.filter((r) => r.gdp_real != null && r.gdp_nominal && r.gdp_pc_krw).map((r) => ({ date: r.date, v: (r.gdp_real / (r.gdp_nominal / r.gdp_pc_krw)) / 1e6 }));
      unit = 'KRW mn, chained 2020 prices'; name = 'Real GDP per capita';
    } else { main = col(ma, 'gdp_pc_krw', (x) => x / 1e6); unit = 'KRW mn'; name = 'GDP per capita'; }
    const series = [{ key: 'pc', name, color: RED, dec: 1, nolegend: true, rows: main }];
    const tr = v === 'real' ? trendOf(main) : null;
    if (tr) series.push({ key: 'trend', name: 'Pre-Covid trend', color: RED, dash: '5 4', dec: 1, nolegend: true, nodots: true, rows: tr });
    J.chart('g-pc', { unit, a: true, aria: 'GDP per capita, annual', series });
    trendLabel('g-pc', 'g-pc-trendlbl', !!tr);
  });
  J.drawing('g-pc-t', (el) => { const v = J.state['g-pc']; el.textContent = v === 'real' ? 'real' : v === 'usd' ? 'US dollar' : 'nominal'; });

  // Charts by industry and by expenditure: Growth (real % y/y), Shares (% of nominal GDP, calculated) and Contribution
  // (the Bank of Korea's published contributions to real y/y), quarterly or annual (the year in progress, YTD, from the
  // quarters summed; contributions for it calculated the same way BoK does, change in the real level / real GDP a year
  // earlier, since BoK publishes them for full years only).
  function partsChart(id, groups, growthOnly, contribOnly) {
    const view = J.state[`${id}V`] || 'G', An = J.state[id] === 'A', q = Q(), a = A();
    if (!J.ready(id, q, a)) return;
    J.state.annual[id] = An;
    J.startOver[id] = An ? J.setting(id, 'startAnnual', '2000-01-01') : J.setting(id, 'start', '2016-01-01');
    const src = An ? a : q;
    const point = (g, d, m) => {
      const sign = g.sign || 1;
      if (view === 'S') { let n = 0; for (const c of g.codes) { const v = kv(m, c, d, 'nominal_level'); if (v == null) return null; n += v; } const t = kv(m, 'gdp', d, 'nominal_level'); return t ? sign * (n / t) * 100 : null; }
      if (view === 'C') { let s = 0; for (const c of g.codes) { const v = kv(m, c, d, 'contrib_yoy'); if (v == null) return null; s += v; } return s; }
      return kv(m, g.codes[0], d, 'real_yoy');
    };
    const rows = (g) => {
      const out = src.dates.map((d) => { const v = point(g, d, src.m); return v == null ? null : { date: d, v }; }).filter(Boolean);
      if (An) {
        const y = ytdPoint(q, a, (s) => {
          if (view === 'S') { const n = s(g.codes, 'nominal_level'), t = s(['gdp'], 'nominal_level'); return n != null && t ? (g.sign || 1) * (n / t) * 100 : null; }
          // levels behind the group: [code, sign] (net exports: exports less imports)
          const lv = g.lv || g.codes.map((c) => [c, 1]);
          const sum = (back) => { let t = 0; for (const [c, sg] of lv) { const v = s([c], 'real_level', back); if (v == null) return null; t += sg * v; } return t; };
          const now = sum(false), was = sum(true), g0 = s(['gdp'], 'real_level', true);
          if (now == null || was == null) return null;
          return view === 'C' ? (g0 ? (g.csign || 1) * ((now - was) / g0) * 100 : null) : (now / was - 1) * 100;
        });
        if (y) out.push(y);
      }
      return out;
    };
    const aria = `${id === 'g-ind' ? 'GDP by industry' : 'GDP by expenditure'}, ${view === 'S' ? 'shares of nominal GDP' : view === 'C' ? 'contributions to real growth' : 'real growth'}, ${An ? 'annual' : 'quarterly'}`;
    const gdp = { key: 'gdp', name: 'GDP y/y', color: RED, top: true, suf: '%', rows: rows({ codes: ['gdp'] }) };
    if (view === 'S') {
      J.chart(id, { unit: '% of GDP', zero: true, cap: groups.every((g) => !g.sign) ? 100 : null, q: !An, a: An, aria,
        series: groups.slice().reverse().map((g) => ({ key: g.k, name: g.name, tip: g.tip, color: g.color, bar: true, z: groups.indexOf(g), suf: '%', rows: rows(g) })) });
    } else if (view === 'C') {
      const gc = contribOnly || groups;
      J.chart(id, { unit: 'ppt', zero: true, q: !An, a: An, aria,
        series: [gdp].concat(gc.slice().reverse().map((g) => ({ key: g.k, name: g.name, tip: g.tip, color: g.color, bar: true, z: gc.indexOf(g), suf: ' ppt', rows: rows(g) }))) });
    } else {
      const gs = growthOnly || groups;
      J.chart(id, { unit: '% y/y', zero: true, q: !An, a: An, aria,
        series: [{ ...gdp, name: 'GDP' }].concat(gs.map((g) => ({ key: g.k, name: g.name, tip: g.tip, color: g.color, suf: '%', rows: rows(g) }))) });
    }
  }
  // industry: the five goods sectors, services and net taxes on products (they add up to GDP in nominal terms)
  const IND = [
    { k: 'agr', name: 'Agri', tip: 'Agriculture, forestry and fishing', codes: ['p1101'], color: GREEN },
    { k: 'min', name: 'Mining', codes: ['p1102'], color: GREY },
    { k: 'mfg', name: 'Mfg', tip: 'Manufacturing', codes: ['p1103'], color: NAVY },
    { k: 'utl', name: 'Utilities', tip: 'Electricity, gas and water supply', codes: ['p1104'], color: DBLUE },
    { k: 'con', name: 'Constr.', tip: 'Construction', codes: ['p1105'], color: YELLOW },
    { k: 'svc', name: 'Services', codes: ['p1117'], color: BLUE },
    { k: 'tax', name: 'Net taxes', tip: 'Net taxes on products', codes: ['p1300'], color: LGREY },
  ];
  const IND_G = [{ ...IND[0], name: 'Agriculture' }, { ...IND[2], name: 'Manufacturing' }, { ...IND[4], name: 'Construction' }, IND[5]];
  J.drawing('g-ind-chart', () => partsChart('g-ind', IND, IND_G));
  // expenditure: private consumption (households and NPISH), government consumption, GFCF, changes in inventories,
  // exports, imports (subtracted; below zero in shares), statistical discrepancy
  const EXP = [
    { k: 'hh', name: 'Private cons.', tip: 'Private consumption', codes: ['e1010110'], color: YELLOW },
    { k: 'gov', name: 'Govt cons.', tip: 'Government consumption', codes: ['e1010120'], color: GREEN },
    { k: 'gfcf', name: 'Investment', tip: 'Gross fixed capital formation', codes: ['e1020110'], color: NAVY },
    { k: 'inv', name: 'Inventories', tip: 'Changes in inventories and valuables', codes: ['e1020120'], color: LRED },
    { k: 'x', name: 'Exports', codes: ['e10301'], color: BLUE },
    { k: 'm', name: 'Imports', codes: ['e10401'], color: PURPLE, sign: -1, csign: -1 },
    { k: 'disc', name: 'Discrepancy', tip: 'Statistical discrepancy', codes: ['e10501'], color: LGREY },
  ];
  const EXP_G = [EXP[0], EXP[1], EXP[2], EXP[4], { ...EXP[5], sign: 1 }];
  // contributions: BoK's published net exports in place of exports and imports; the YTD point from the levels
  const EXP_C = [EXP[0], EXP[1], EXP[2], EXP[3], { k: 'nx', name: 'Net exports', codes: ['x1060150'], lv: [['e10301', 1], ['e10401', -1]], color: BLUE }, EXP[6]];
  J.drawing('g-comp-chart', () => partsChart('g-comp', EXP, EXP_G, EXP_C));

  // Table: rows and labels in index.html (<tr data-k="code">); J.sparkTable fills the sparkline, latest value and typical
  // range (y/y or SA q/q, by the card's toggle); this fills the share and contribution cells (data-c="share", "contrib").
  J.drawing('g-comp-table', () => {
    J.sparkTable('g-components', J.state['g-components'] === 'S' ? 'gdp_table_sa' : 'gdp_table');
    const T = dash.data('gdp_table_4q');
    const by = T.status === 'ok' ? new Map(T.data.map((r) => [r.code, r])) : new Map();
    document.querySelectorAll('#g-components-table tbody tr[data-k]').forEach((tr) => {
      const r = by.get(tr.dataset.k);
      tr.querySelectorAll('[data-c="share"], [data-c="contrib"]').forEach((td) => {
        const v = r ? r[td.dataset.c === 'share' ? 'share_4q' : 'contrib_4q'] : null;
        td.textContent = v == null ? '' : J.f1(v).replace(/^-0\.0$/, '0.0');
      });
    });
  });
  J.drawing('g-table-q', (el) => { const D = dash.data('gdp_latest'); el.textContent = D.status === 'ok' && D.data.length ? `Q${kQ(D.data[0].date)} ${D.data[0].date.slice(0, 4)}` : ''; });
  J.drawing('g-table-m', (el) => { el.textContent = J.state['g-components'] === 'S' ? '% q/q SA' : '% y/y'; });
  // collapsible group headings (Industry, Expenditure): the button is in the HTML; only aria-expanded and hidden change
  document.querySelectorAll('#g-components-table tr.g-grp').forEach((g) => {
    const b = g.querySelector('.g-grp-btn'); if (!b) return;
    b.addEventListener('click', () => {
      const open = b.getAttribute('aria-expanded') !== 'true';
      b.setAttribute('aria-expanded', String(open));
      for (let r = g.nextElementSibling; r && !r.classList.contains('g-grp') && !r.classList.contains('gdp'); r = r.nextElementSibling) r.hidden = !open;
    });
  });
})();
