// GDP tab: BPS GDP, 2010 series, as published (id_gdp_bps in AsiaDecoded/asia-vitals).
//   id_gdp: quarterly, expenditure side, levels, growth, deflator growth, shares and contributions (sources of growth).
//   id_gdp_annual: the same, annual (charts 3-5); the year in progress comes from id_gdp's year-to-date (c-to-c) figures.
//   id_gdp_industry: production side, same measures by industry.
// BPS publishes no seasonally adjusted GDP: q/q rates are on the original series.

const gnum = (v) => (v === '' || v == null ? null : Number(v));
const GF = ['real_level', 'nominal_level', 'real_qoq', 'real_yoy', 'real_ctc', 'deflator_qoq', 'deflator_yoy',
  'share_nominal', 'contrib_qoq', 'contrib_yoy', 'contrib_ctc'];
const gread = (r) => {
  const o = { date: r.date, code: Number(r.code), component: r.component, level: Number(r.level), order: Number(r.order) };
  GF.forEach((f) => { o[f] = gnum(r[f]); });
  return o;
};

dash.calc('gdp_series', {
  title: 'GDP series',
  description: 'The GDP rows of the expenditure table (code 800), with cells read as numbers.',
  inputs: ['id_gdp'],
  fn: (id_gdp) => id_gdp.filter((r) => r.code === '800').map((r) => {
    const o = { date: r.date };
    ['real_level', 'nominal_level', 'real_qoq', 'real_yoy', 'real_ctc', 'deflator_qoq', 'deflator_yoy'].forEach((f) => { o[f] = r[f] === '' ? null : Number(r[f]); });
    return o;
  }).sort((a, b) => (a.date < b.date ? -1 : 1)),
});

dash.calc('gdp_latest', {
  title: 'Latest quarter and the one before',
  description: 'Published GDP and component growth rates in the latest quarter and the quarter before, and real GDP growth in the last full year, for the headline figures. Manufacturing: BPS real growth (industry C). Services (calculated): the 2010-price value added of industries G to R,S,T,U summed, against the same period a year earlier. Prior year: the last full year, as published (services calculated). Year to date: BPS c-to-c (services calculated from the quarters summed). GDP per capita: US$, BPS annual GDP release, latest year and the year before.',
  inputs: ['id_gdp', 'id_gdp_annual', 'id_gdp_industry', 'id_gdp_industry_annual', 'id_gdp_pc'],
  fn: (id_gdp, id_gdp_annual, id_gdp_industry, id_gdp_industry_annual, id_gdp_pc) => {
    const dates = Array.from(new Set(id_gdp.filter((r) => r.code === '800' && r.real_yoy !== '').map((r) => r.date))).sort();
    const a = dates[dates.length - 1], b = dates[dates.length - 2];
    const get = (date, code, f) => { const r = id_gdp.find((x) => x.date === date && x.code === code); return r && r[f] !== '' ? Number(r[f]) : null; };
    const row = { date: a };
    [['gdp_yoy', '800', 'real_yoy'], ['gdp_qoq', '800', 'real_qoq'], ['gdp_ctc', '800', 'real_ctc'], ['defl_yoy', '800', 'deflator_yoy'],
      ['hh_yoy', '100', 'real_yoy'], ['gfcf_yoy', '400', 'real_yoy']].forEach(([k, c, f]) => {
      row[k] = get(a, c, f); row[k + '_prev'] = get(b, c, f);
    });
    const yr = id_gdp_annual.filter((r) => r.code === '800' && r.real_yoy !== '').sort((x, y) => (x.date < y.date ? -1 : 1)).pop();
    row.gdp_year = yr ? yr.date.slice(0, 4) : null; row.gdp_annual = yr ? Number(yr.real_yoy) : null;
    const ind = (date, code) => { const r = id_gdp_industry.find((x) => x.date === date && x.code === code); return r && r.real_yoy !== '' ? Number(r.real_yoy) : null; };
    const svc = (date) => {
      const back = `${+date.slice(0, 4) - 1}${date.slice(4)}`;
      let now = 0, was = 0;
      for (let c = 17000; c <= 27000; c += 1000) {
        const a1 = id_gdp_industry.find((x) => x.date === date && +x.code === c), b1 = id_gdp_industry.find((x) => x.date === back && +x.code === c);
        if (!a1 || !b1 || a1.real_level === '' || b1.real_level === '') return null;
        now += Number(a1.real_level); was += Number(b1.real_level);
      }
      return (now / was - 1) * 100;
    };
    row.mfg_yoy = ind(a, '13000'); row.mfg_yoy_prev = ind(b, '13000'); row.svc_yoy = svc(a); row.svc_yoy_prev = svc(b);
    // prior (last full) year and year to date for the other boxes
    const Y = row.gdp_year, yd = `${Y}-01-01`, qs = Array.from(new Set(id_gdp.filter((r) => r.date.startsWith(a.slice(0, 4))).map((r) => r.date)));
    const pick = (D, date, code, f) => { const r = D.find((x) => x.date === date && x.code === code); return r && r[f] !== '' ? Number(r[f]) : null; };
    const back = (d) => `${+d.slice(0, 4) - 1}${d.slice(4)}`;
    const sum = (D, ds, codes, f) => { let s = 0; for (const d of ds) for (const c of codes) { const v = pick(D, d, c, f); if (v == null) return null; s += v; } return s; };
    const gr = (D, ds, codes) => { const n = sum(D, ds, codes, 'real_level'), w = sum(D, ds.map(back), codes, 'real_level'); return n != null && w ? (n / w - 1) * 100 : null; };
    const SV = Array.from({ length: 11 }, (_, i) => String(17000 + 1000 * i));
    row.hh_annual = pick(id_gdp_annual, yd, '100', 'real_yoy'); row.hh_ctc = pick(id_gdp, a, '100', 'real_ctc');
    row.gfcf_annual = pick(id_gdp_annual, yd, '400', 'real_yoy'); row.gfcf_ctc = pick(id_gdp, a, '400', 'real_ctc');
    row.mfg_annual = pick(id_gdp_industry_annual, yd, '13000', 'real_yoy'); row.mfg_ctc = pick(id_gdp_industry, a, '13000', 'real_ctc');
    row.svc_annual = gr(id_gdp_industry_annual, [yd], SV); row.svc_ctc = gr(id_gdp_industry, qs, SV);
    // GDP per capita, US$ (BPS annual GDP release): latest year and the year before
    const pc = id_gdp_pc.filter((r) => r.usd !== '').sort((x, y) => (+x.year - +y.year));
    const p1 = pc[pc.length - 1], p0 = pc[pc.length - 2];
    row.pc_year = p1 ? String(p1.year) : null; row.pc_usd = p1 ? Number(p1.usd) : null; row.pc_usd_prev = p0 ? Number(p0.usd) : null;
    // 10 years earlier, and the compound annual growth rate over those 10 years (calculated): ((latest / base) ^ (1/10) - 1) x 100
    const pb = p1 ? pc.find((r) => +r.year === +p1.year - 10) : null;
    row.pc_base_year = pb ? String(pb.year) : null; row.pc_usd_base = pb ? Number(pb.usd) : null;
    row.pc_cagr = pb && row.pc_usd ? (Math.pow(row.pc_usd / Number(pb.usd), 1 / 10) - 1) * 100 : null;
    // Rp million at current prices (variable 288, Rp thousand / 1,000): latest year, 10 years earlier, CAGR as above
    const pr = id_gdp_pc.filter((r) => r.rp_current !== '').sort((x, y) => (+x.year - +y.year));
    const r1 = pr[pr.length - 1], rb = r1 ? pr.find((r) => +r.year === +r1.year - 10) : null;
    row.pcr_year = r1 ? String(r1.year) : null; row.pcr = r1 ? Number(r1.rp_current) / 1000 : null;
    row.pcr_base_year = rb ? String(rb.year) : null; row.pcr_base = rb ? Number(rb.rp_current) / 1000 : null;
    row.pcr_cagr = rb && r1 ? (Math.pow(Number(r1.rp_current) / Number(rb.rp_current), 1 / 10) - 1) * 100 : null;
    // Nominal GDP, Rp trillion (BPS annual GDP at current prices, code 800, Rp billion / 1,000): latest full year, 10 years earlier, CAGR as above
    const ng = id_gdp_annual.filter((r) => r.code === '800' && r.nominal_level !== '').sort((x, y) => (x.date < y.date ? -1 : 1));
    const n1 = ng[ng.length - 1], nb = n1 ? ng.find((r) => +r.date.slice(0, 4) === +n1.date.slice(0, 4) - 10) : null;
    row.ngdp_year = n1 ? n1.date.slice(0, 4) : null; row.ngdp = n1 ? Number(n1.nominal_level) / 1000 : null;
    row.ngdp_base_year = nb ? nb.date.slice(0, 4) : null; row.ngdp_base = nb ? Number(nb.nominal_level) / 1000 : null;
    row.ngdp_cagr = nb && n1 ? (Math.pow(Number(n1.nominal_level) / Number(nb.nominal_level), 1 / 10) - 1) * 100 : null;
    return [row];
  },
});

dash.calc('components_latest', {
  title: 'GDP by industry and expenditure, latest quarter',
  description: 'The industry rows (17 categories, gross value added, taxes less subsidies; src id_gdp_industry), then every expenditure row (src id_gdp), latest quarter; latest = real y/y, or share of nominal GDP for change in inventories and statistical discrepancy: real level in Rp trillion (Rp billion ÷ 1,000, one decimal), the published rates and contributions, the published share of nominal GDP and its 4-quarter moving average (share_4q, calculated), the 5-year CAGR of the real level summed over the latest 4 quarters against the same quarters five years earlier (cagr5, calculated; none for inventories and the discrepancy), and the 4-quarter moving average of the published contribution to GDP y/y (contrib_4q, calculated; for inventories and the discrepancy, which have no published contribution, the change in the 2010-price level over a year divided by GDP a year earlier).',
  inputs: ['id_gdp', 'id_gdp_industry'],
  fn: (id_gdp, id_gdp_industry) => {
    const last = id_gdp.reduce((m, r) => (r.date > m ? r.date : m), '');
    const n = (v) => (v === '' ? null : Number(v));
    // share of nominal GDP as a 4-quarter moving average (calculated): mean of BPS's published shares in the latest 4 quarters
    const q4 = Array.from(new Set(id_gdp.map((r) => r.date))).sort().slice(-4);
    // contribution to GDP y/y likewise: mean of BPS's published contributions in the latest 4 quarters
    // inventories and the discrepancy (calculated; BPS publishes no contribution): change in the 2010-price level over a
    // year divided by GDP a year earlier, x 100, averaged over the latest 4 quarters
    const lvl = new Map(id_gdp.filter((r) => r.real_level !== '').map((r) => [`${Number(r.code)}|${r.date}`, Number(r.real_level)]));
    const yb = (d) => `${+d.slice(0, 4) - 1}${d.slice(4)}`;
    const cc4 = (code) => { const v = q4.map((d) => { const a = lvl.get(`${code}|${d}`), b = lvl.get(`${code}|${yb(d)}`), g = lvl.get(`800|${yb(d)}`);
      return a == null || b == null || !g ? null : ((a - b) / g) * 100; }); return v.some((x) => x == null) ? null : v.reduce((a, b) => a + b, 0) / 4; };
    // 5-year CAGR (calculated): real level (2010 prices) summed over the latest 4 quarters against the same 4 quarters
    // five years earlier, ((latest / earlier)^(1/5) - 1) x 100; none for inventories and the discrepancy
    const y5 = (d) => `${+d.slice(0, 4) - 5}${d.slice(4)}`;
    const cagr5 = (code, D = id_gdp) => {
      if (['500', '790'].includes(String(code))) return null;
      const L = new Map(D.filter((r) => String(r.code) === String(code) && r.real_level !== '').map((r) => [r.date, Number(r.real_level)]));
      const a = q4.map((d) => L.get(d)), b = q4.map((d) => L.get(y5(d)));
      if (a.concat(b).some((x) => x == null)) return null;
      const sa = a.reduce((x, y) => x + y, 0), sb = b.reduce((x, y) => x + y, 0);
      return sb > 0 && sa > 0 ? (Math.pow(sa / sb, 1 / 5) - 1) * 100 : null;
    };
    const ma4 = (code, f = 'share_nominal', D = id_gdp) => { const v = q4.map((d) => D.find((r) => r.date === d && r.code === code)).map((r) => (r ? n(r[f]) : null));
      return v.some((x) => x == null) ? null : v.reduce((a, b) => a + b, 0) / 4; };
    // GDP by industry first (the 17 categories, gross value added, taxes less subsidies on products; BPS order; its
    // own GDP row left out), then GDP by expenditure
    const ind = id_gdp_industry.filter((r) => r.date === last && Number(r.level) === 1).sort((x, y) => Number(x.order) - Number(y.order)).map((r) => ({
      component: r.component, code: Number(r.code), level: 1, date: r.date, src: 'id_gdp_industry',
      real_yoy: n(r.real_yoy), share_nominal: n(r.share_nominal), share_4q: ma4(r.code, 'share_nominal', id_gdp_industry),
      contrib_yoy: n(r.contrib_yoy), contrib_4q: ma4(r.code, 'contrib_yoy', id_gdp_industry), latest: n(r.real_yoy), cagr5: cagr5(r.code, id_gdp_industry),
    }));
    return ind.concat(id_gdp.filter((r) => r.date === last).sort((x, y) => Number(x.order) - Number(y.order)).map((r) => ({
      component: r.component, code: Number(r.code), level: Number(r.level), date: r.date, src: 'id_gdp',
      real_level_trn: r.real_level === '' ? null : Math.round(Number(r.real_level) / 100) / 10,
      real_qoq: n(r.real_qoq), real_yoy: n(r.real_yoy), deflator_yoy: n(r.deflator_yoy),
      share_nominal: n(r.share_nominal), share_4q: ma4(r.code), contrib_yoy: n(r.contrib_yoy), contrib_4q: ['500', '790'].includes(String(r.code)) ? cc4(Number(r.code)) : ma4(r.code, 'contrib_yoy'),
      // the table's "Latest" column: real y/y, or the share of nominal GDP for inventories and the discrepancy
      latest: ['500', '790'].includes(String(r.code)) ? n(r.share_nominal) : n(r.real_yoy),
      cagr5: cagr5(r.code),
    })));
  },
});


(() => {
  const J = window.JG;
  J.state.gGrowth = 'Q'; J.state.gLevel = 'real'; J.state.gComp = 'A'; J.state.gCompV = 'G'; J.state.gGva = 'Q'; J.state.gPc = 'real'; J.state.gIndV = 'G'; J.state.gIndF = 'A';
  const seg = (id, key, attr) => {
    const el = document.getElementById(id); if (!el) return;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      J.state[key] = b.dataset[attr];
      el.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      J.redrawGdp();
    });
  };
  seg('g-growth-seg', 'gGrowth', 'g');
  seg('g-level-seg', 'gLevel', 'b');
  seg('g-comp-seg', 'gComp', 'f');
  seg('g-comp-vseg', 'gCompV', 'v');
  seg('g-gva-seg', 'gGva', 'f');
  seg('g-pc-seg', 'gPc', 'p');
  seg('g-ind-vseg', 'gIndV', 'v');
  seg('g-ind-fseg', 'gIndF', 'f');

  // Contribution stack: BPS's sources of growth by expenditure. Imports are published as their own
  // contribution (positive when imports grow); GDP subtracts them, so they are drawn below zero when positive.
  // BPS publishes no contribution for inventories or the statistical discrepancy; both are calculated.
  const PARTS = [
    { code: 100, name: 'Household consumption', color: '#FFC000' },
    { code: 200, name: 'NPISH consumption', color: '#ADB5BD' },
    { code: 300, name: 'Government consumption', color: '#92D050' },
    { code: 400, name: 'Fixed investment', color: '#1A2564' },
    { code: 600, name: 'Exports', color: '#0C84FF' },
    { code: 700, name: 'Imports (subtracted)', color: '#7030A0', sign: -1 },
  ];
  const pct = (v) => (v == null ? '—' : J.f1(v) + '%');
  const qlab = (d) => `Q${Math.floor((Number(d.slice(5, 7)) - 1) / 3) + 1} ${d.slice(0, 4)}`;
  const bad = (D) => D.status === 'error' || D.status === 'connect' || D.status === 'declined';

  // Tile figures and the takeaway's words: each figure is a drawing of its own.
  J.drawing('g-tile', (s) => {
    const L = dash.data('gdp_latest');
    if (L.status === 'ok' && L.data.length) { s.classList.remove('dash-skeleton'); s.textContent = J.f1(L.data[0][s.dataset.field]); }
    else if (L.status !== 'loading') { s.classList.remove('dash-skeleton'); s.textContent = '—'; }
    else s.textContent = '—';
  });
  // GDP per capita box: whole US dollars; years as text
  J.drawing('g-tile-n', (s) => { const L = dash.data('gdp_latest'), v = L.status === 'ok' && L.data.length ? L.data[0][s.dataset.field] : null; s.classList.remove('dash-skeleton'); s.textContent = v == null ? '—' : d3.format(',.0f')(v); });
  J.drawing('g-tile-y', (s) => { const L = dash.data('gdp_latest'), v = L.status === 'ok' && L.data.length ? L.data[0][s.dataset.field] : null; s.textContent = v || '—'; });
  // Takeaway: the sentence is in the HTML; these draw its quarter, verb and figures.
  const gLatest = () => { const L = dash.data('gdp_latest'); return L.status === 'ok' && L.data.length ? L.data[0] : null; };
  const gComp = (code) => { const C = dash.data('components_latest'); return C.status === 'ok' ? C.data.find((r) => r.code === code) : null; };
  J.drawing('g-tk', (g) => {
    const p = g.closest('p'); if (!p) return;
    const L = dash.data('gdp_latest'), C = dash.data('components_latest');
    const done = L.status !== 'loading' && C.status !== 'loading';
    p.classList.toggle('dash-skeleton', !done);
    const off = bad(L) || bad(C) || (done && !gLatest());
    p.querySelectorAll('.g-tk-s1').forEach((n) => { n.hidden = off; });
    const hh = gComp(100), inv = gComp(400);
    p.querySelectorAll('.g-tk-s2').forEach((n) => { n.hidden = off || !(hh && hh.contrib_yoy != null); });
    p.querySelectorAll('.g-tk-inv').forEach((n) => { n.hidden = !(inv && inv.contrib_yoy != null); });
  });
  J.drawing('g-tk-q', (el) => { const a = gLatest(); el.textContent = a ? qlab(a.date) : '—'; });
  J.drawing('g-tk-verb', (el) => { const a = gLatest(); el.textContent = a && a.gdp_yoy < 0 ? 'shrank' : 'grew'; });
  J.drawing('g-tk-v', (el) => {
    const a = gLatest(); if (!a) { el.textContent = '—'; return; }
    const v = a[el.dataset.field]; el.textContent = v == null ? '—' : J.f1(el.dataset.field === 'gdp_yoy' ? Math.abs(v) : v);
  });
  J.drawing('g-tk-c', (el) => { const r = gComp(Number(el.dataset.code)); el.textContent = r && r.contrib_yoy != null ? J.f1(r.contrib_yoy) : '—'; });

  // Chart 1, % y/y, quarterly or annual: real GDP (BPS's growth at 2010 prices), nominal GDP (calculated from GDP at
  // current prices) and the GDP deflator (BPS's implicit deflator growth), all lines. Annual: BPS's annual figures (GDP
  // growth 2013-2017 from its sources-of-growth total, which is GDP growth; deflator as published from 2018, calculated
  // from BPS's annual levels for 2011-2017); the year in
  // progress (YTD) is BPS's year-to-date real growth and nominal GDP for the quarters so far against the same quarters a
  // year earlier (calculated); no deflator figure for it (BPS publishes none).
  function growthChart() {
    const A = J.state.gGrowth === 'A';
    J.state.annual['g-growth'] = A;
    const nom = (lv, back) => [...lv.keys()].filter((d) => lv.has(back(d))).map((d) => ({ date: d, v: (lv.get(d) / lv.get(back(d)) - 1) * 100 }));
    const back = (d) => `${+d.slice(0, 4) - 1}${d.slice(4)}`;
    let real, nominal, defl;
    if (!A) {
      const D = dash.data('gdp_series');
      if (!gReady('g-growth', D)) return;
      real = pts(D.data, 'real_yoy'); defl = pts(D.data, 'deflator_yoy');
      nominal = nom(new Map(D.data.filter((r) => r.nominal_level != null).map((r) => [r.date, r.nominal_level])), back).sort(byDate);
    } else {
      const rows = annual('g-growth', true); if (!rows) return;
      real = rows(800, ['real_yoy', 'contrib_yoy', 'real_yoy_calc'], 'real_ctc'); defl = rows(800, ['deflator_yoy', 'deflator_yoy_calc'], null);
      const lv = new Map(rows(800, 'nominal_level', null).map((r) => [r.date, r.v]));
      nominal = nom(lv, back);
      // year in progress: nominal GDP for the quarters published so far against the same quarters a year earlier
      const Q = dash.data('id_gdp').data.filter((r) => +r.code === 800 && gnum(r.nominal_level) != null);
      const last = Q.reduce((m, r) => (r.date > m ? r.date : m), ''), y = last.slice(0, 4), q = Math.floor((+last.slice(5, 7) - 1) / 3) + 1;
      if (y && !lv.has(`${y}-01-01`)) {
        const sum = (yr) => Q.filter((r) => r.date.slice(0, 4) === String(yr) && r.date <= `${yr}${last.slice(4)}`).reduce((t, r) => t + gnum(r.nominal_level), 0);
        const prev = sum(+y - 1);
        if (prev) nominal.push({ date: `${y}-01-01`, v: (sum(y) / prev - 1) * 100, h: true, t: `Q1–Q${q} ${y}` });
      }
      nominal.sort(byDate);
    }
    J.chart('g-growth', { unit: '% y/y', zero: true, q: !A, a: A, aria: `GDP growth, ${A ? 'annual' : 'quarterly'}`, series: [
      { key: 'real', name: 'Real GDP', color: BLUE, suf: '%', rows: real },
      { key: 'nom', name: 'Nominal GDP', color: RED, suf: '%', rows: nominal },
      { key: 'defl', name: 'GDP deflator', color: '#FFC000', suf: '%', rows: defl }] });
  }

  // Charts on the house frame (J.chart, defined in external.js): tick-box legend, unit label above the y-axis, axis
  // lines and tick marks, hover "Name: value" for the bar or line under the pointer.
  const BLUE = '#0C84FF', RED = '#BD1B21';
  const pts = (rows, f, g) => rows.filter((r) => r[f] != null).map((r) => ({ date: r.date, v: g ? g(r[f]) : r[f] }));
  const gReady = (id, D) => {
    const box = document.getElementById(`${id}-chart`);
    if (bad(D)) { J.fail(box); return false; }
    if (D.status !== 'ok') { box.replaceChildren(); return false; }
    return true;
  };
  const byDate = (a, b) => (a.date < b.date ? -1 : 1);
  J.state.annual = J.state.annual || {};
  // Annual charts: BPS's annual figures, plus the year in progress from the latest quarter's year-to-date (c-to-c)
  // figure, labelled YTD (hover: the quarters it covers). Returns { rows(code, annualField, ytdField, sign) } or null.
  function annual(id, needYtd, an = 'id_gdp_annual', qn = 'id_gdp') {
    const A = dash.data(an), Q = dash.data(qn);
    if (!gReady(id, A) || (needYtd && !gReady(id, Q))) return null;
    J.state.annual[id] = true;
    const years = new Set(A.data.map((r) => r.date.slice(0, 4)));
    // growth calculated from BPS's annual levels, for years BPS's growth tables leave blank (real 2013-2017, deflator
    // 2011-2017): real level, and nominal / real level (the implicit deflator), against the year before
    if (!A.data._calc) {
      const by = new Map(A.data.map((r) => [`${+r.code}|${r.date.slice(0, 4)}`, r]));
      A.data.forEach((r) => {
        const p = by.get(`${+r.code}|${+r.date.slice(0, 4) - 1}`), rl = gnum(r.real_level), nl = gnum(r.nominal_level);
        const pr = p && gnum(p.real_level), pn = p && gnum(p.nominal_level);
        r.real_yoy_calc = rl && pr ? (rl / pr - 1) * 100 : null;
        r.deflator_yoy_calc = rl && nl && pr && pn ? ((nl / rl) / (pn / pr) - 1) * 100 : null;
      });
      A.data._calc = true;
    }
    const last = needYtd ? Q.data.reduce((m, r) => (r.date > m ? r.date : m), '') : '';
    const y = last.slice(0, 4), q = Math.floor((+last.slice(5, 7) - 1) / 3) + 1;
    const open = needYtd && y && !years.has(y);
    // fa: the annual field, or a list of fields tried in order
    return (code, fa, fq, sign = 1) => {
      const fs = [].concat(fa), val = (r) => fs.map((f) => gnum(r[f])).find((v) => v != null);
      const out = A.data.filter((r) => +r.code === code && val(r) != null).map((r) => ({ date: r.date, v: val(r) * sign }));
      const r = open && Q.data.find((x) => x.date === last && +x.code === code);
      if (r && fq && gnum(r[fq]) != null) out.push({ date: `${y}-01-01`, v: gnum(r[fq]) * sign, h: true, t: `Q1–Q${q} ${y}` });
      return out.sort(byDate);
    };
  }

  // Chart 5, annual GDP level: years BPS has published in full (the year in progress is left out).
  // Pre-Covid trend (calculated), real views of the level and per-capita charts: the 2019 value carried forward at the
  // average annual growth of 2014-2019 (compound: (2019 / 2014)^(1/5) - 1), dashed, to the last full year shown.
  function trendOf(main) {
    const at = (y) => main.find((r) => r.date.startsWith(String(y)) && !r.h);
    const b0 = at(2014), b1 = at(2019); if (!b0 || !b1) return null;
    const g = Math.pow(b1.v / b0.v, 1 / 5), last = +main.filter((r) => !r.h).slice(-1)[0].date.slice(0, 4);
    const rows = []; for (let y = 2019; y <= last; y++) rows.push({ date: `${y}-01-01`, v: b1.v * Math.pow(g, y - 2019) });
    return rows;
  }
  // Its label: text from the page element lblId (hidden; edit the text with the pencil), drawn into the chart so the PNG
  // export carries it: just above the dashed line, turned to the line's direction, centred between two gridlines.
  function trendLabel(id, lblId, on) {
    const lbl = document.getElementById(lblId); if (!lbl) return;
    lbl.style.visibility = 'hidden';
    const svg = document.querySelector(`#${id}-chart svg`);
    const tp = on && svg && [...svg.querySelectorAll('path')].find((p) => p.getAttribute('stroke-dasharray') === '5 4');
    if (!tp) return;
    const L = tp.getTotalLength();
    const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    t.setAttribute('text-anchor', 'middle'); t.setAttribute('class', 'g-lbl-svg'); t.style.fill = '#BD1B21';
    // a white outline under the letters (plain white, so the PNG export keeps it) where a gridline meets them
    t.style.stroke = '#fff'; t.style.strokeWidth = '4px'; t.style.paintOrder = 'stroke'; t.style.strokeLinejoin = 'round';
    t.textContent = lbl.textContent; svg.appendChild(t);
    const at = (f) => {
      const a = tp.getPointAtLength(L * Math.max(0, f - 0.05)), c = tp.getPointAtLength(L * Math.min(1, f + 0.05)), m = tp.getPointAtLength(L * f);
      t.setAttribute('transform', `translate(${m.x},${m.y}) rotate(${Math.atan2(c.y - a.y, c.x - a.x) * 180 / Math.PI}) translate(0,-8)`);
      return t.getBBox ? t.getBoundingClientRect() : null;
    };
    // where along the line (40-80%) the label's middle sits nearest the middle of a gap between two gridlines
    const grid = [...svg.querySelectorAll('line')].filter((l) => l.getAttribute('y1') === l.getAttribute('y2') && +l.getAttribute('x2') - +l.getAttribute('x1') > 100)
      .map((l) => l.getBoundingClientRect().top).sort((x, y) => x - y);
    const mids = grid.slice(1).map((y, i) => (y + grid[i]) / 2);
    let best = 0.6, bestD = Infinity;
    if (mids.length) for (let f = 0.4; f <= 0.8001; f += 0.02) { const b = at(f), cy = (b.top + b.bottom) / 2, d = Math.min(...mids.map((y) => Math.abs(y - cy))); if (d < bestD) { bestD = d; best = f; } }
    at(best);
  }

  function levelChart() {
    const rows = annual('g-level', false); if (!rows) return;
    const real = J.state.gLevel === 'real';
    const main = rows(800, real ? 'real_level' : 'nominal_level').map((r) => ({ date: r.date, v: r.v / 1e6 }));
    const series = [{ key: 'v', name: real ? 'Real GDP' : 'Nominal GDP', color: RED, dec: 1, nolegend: true, rows: main }];  // the title says which
    const tr = real ? trendOf(main) : null;
    if (tr) series.push({ key: 'trend', name: 'Pre-Covid trend', color: RED, dash: '5 4', dec: 1, nolegend: true, nodots: true, rows: tr });
    J.chart('g-level', { unit: real ? "Rp '000 trn, 2010 prices" : "Rp '000 trn", a: true, aria: 'GDP level, Rp thousand trillion a year', series });
    trendLabel('g-level', 'g-level-trendlbl', !!tr);
  }

  // Charts 3 and 4, quarterly: BPS's quarterly figures, from Q1 2015 on opening (the slider goes back to 2010).
  function quarterly(id, qn = 'id_gdp') {
    const D = dash.data(qn);
    if (!gReady(id, D)) return null;
    J.state.annual[id] = false;
    return (code, f, sign = 1) => D.data.filter((r) => +r.code === code && gnum(r[f]) != null).map((r) => ({ date: r.date, v: gnum(r[f]) * sign })).sort(byDate);
  }
  const freq = (id, key) => { const A = J.state[key] !== 'Q'; J.startOver[id] = A ? '2010-01-01' : '2015-01-01'; return A; };

  // Chart 4, contributions: BPS's sources of growth, ppt, quarterly or annual; imports drawn with the sign reversed.
  // Contribution view: BPS's sources of growth (ppt) for household, NPISH and government consumption and fixed
  // investment; household and NPISH consumption added together (calculated). Net exports (calculated) = BPS's exports contribution less its imports contribution. Statistical
  // discrepancy (calculated; BPS publishes no contribution): its change at 2010 prices over a year divided by GDP a year
  // earlier, the same definition BPS uses. Change in inventories (calculated) likewise, so the bars add up to GDP growth.
  function contribChart() {
    const A = freq('g-comp', 'gComp');
    const r = A ? annual('g-comp', true) : quarterly('g-comp'); if (!r) return;
    const D = dash.data(A ? 'id_gdp_annual' : 'id_gdp'), Q = dash.data('id_gdp');
    const lv = (Dx) => { const m = new Map(); Dx.data.forEach((x) => { const v = gnum(x.real_level); if (v != null) m.set(`${+x.code}|${x.date}`, v); }); return m; };
    const back = (d) => `${+d.slice(0, 4) - 1}${d.slice(4)}`;
    const pub = (code) => (A ? r(code, 'contrib_yoy', 'contrib_ctc') : r(code, 'contrib_yoy'));
    const calc = (code) => {
      const m = lv(D), out = [];
      [...new Set(D.data.map((x) => x.date))].sort().forEach((d) => {
        const a = m.get(`${code}|${d}`), b = m.get(`${code}|${back(d)}`), g = m.get(`800|${back(d)}`);
        if (a != null && b != null && g) out.push({ date: d, v: ((a - b) / g) * 100 });
      });
      if (A) {    // YTD: the quarters of the year in progress summed
        const qm = lv(Q), last = Q.data.reduce((x, y) => (y.date > x ? y.date : x), ''), y = last.slice(0, 4);
        if (!out.some((x) => x.date.startsWith(y))) {
          const ds = [...new Set(Q.data.filter((x) => x.date.startsWith(y)).map((x) => x.date))];
          const s = (c, f) => ds.reduce((t, d) => (t == null || qm.get(`${c}|${f(d)}`) == null ? null : t + qm.get(`${c}|${f(d)}`)), 0);
          const a = s(code, (d) => d), b = s(code, back), g = s(800, back);
          if (a != null && b != null && g) out.push({ date: `${y}-01-01`, v: ((a - b) / g) * 100, h: true, t: `Q1–Q${ds.length} ${y}` });
        }
      }
      return out;
    };
    const ex = pub(600), im = new Map(pub(700).map((x) => [x.date, x.v]));
    const nx = ex.filter((x) => im.has(x.date)).map((x) => ({ ...x, v: x.v - im.get(x.date) }));
    const np = new Map(pub(200).map((x) => [x.date, x.v]));     // household + NPISH consumption (calculated: sum)
    const hh = pub(100).filter((x) => np.has(x.date)).map((x) => ({ ...x, v: x.v + np.get(x.date) }));
    const parts = [{ p: { code: 'hh', name: 'Household and NPISH consumption', color: '#FFC000' }, r: hh },
      ...PARTS.slice(2, 4).map((p) => ({ p, r: pub(p.code) })),
      { p: { code: 'nx', name: 'Net exports', color: '#0C84FF' }, r: nx },
      { p: { code: 500, name: 'Change in inventories', color: '#F1A9A0' }, r: calc(500) },
      { p: { code: 790, name: 'Statistical discrepancy', color: '#495057' }, r: calc(790) }];
    const have = new Set(parts[0].r.map((x) => x.date));      // periods with BPS's sources of growth
    const gdp = A ? r(800, ['real_yoy', 'contrib_yoy'], 'real_ctc') : r(800, 'real_yoy');
    J.chart('g-comp', { unit: 'ppt', zero: true, q: !A, a: A, aria: `Contributions to real GDP growth, ${A ? 'annual' : 'quarterly'}`, series: [
      { key: 'gdp', name: 'GDP y/y', color: RED, top: true, suf: '%', rows: gdp.filter((x) => have.has(x.date)) }]
      .concat(parts.slice().reverse().map(({ p, r: rr }, i) => ({ key: `p${p.code}`, name: p.name, color: p.color, bar: true, z: parts.length - 1 - i, suf: ' ppt', rows: rr.filter((x) => have.has(x.date)) }))) });
  }

  // Chart 3, real growth of GDP and its main expenditure components, % y/y as published (laju pertumbuhan).
  const COMP = [
    { code: 800, name: 'GDP', color: '#1A2564' },
    { code: 100, name: 'Household consumption', color: '#FFC000' },
    { code: 300, name: 'Government consumption', color: '#92D050' },
    { code: 400, name: 'Fixed investment', color: '#0C84FF' },
    { code: 600, name: 'Exports', color: '#BD1B21' },
    { code: 700, name: 'Imports', color: '#7030A0' },
  ];
  function compChart() {
    if (!freq('g-comp', 'gComp')) {
      const qr = quarterly('g-comp'); if (!qr) return;
      J.chart('g-comp', { unit: '% y/y', zero: true, q: true, aria: 'GDP components, real growth, quarterly',
        series: COMP.map((c) => ({ key: `c${c.code}`, name: c.name, color: c.color, top: c.code === 800, suf: '%', rows: qr(c.code, 'real_yoy') })) });
      return;
    }
    const rows = annual('g-comp', true); if (!rows) return;
    J.chart('g-comp', { unit: '% y/y', zero: true, a: true, aria: 'GDP components, real growth, annual',
      series: COMP.map((c) => ({ key: `c${c.code}`, name: c.name, color: c.color, top: c.code === 800, suf: '%', rows: rows(c.code, c.code === 800 ? ['real_yoy', 'contrib_yoy', 'real_yoy_calc'] : ['real_yoy', 'real_yoy_calc'], 'real_ctc') })) });
  }

  // Chart 2, real GDP and real gross value added at basic prices, % y/y as published (BPS, production side), quarterly or
  // annual; annual YTD: BPS's year-to-date (c-to-c) figures.
  // Shares view: BPS's published shares of nominal GDP (distribusi), % of GDP; imports drawn below zero, so the parts
  // net to 100. YTD (calculated): the quarters published so far, each part's value at current prices summed, as % of
  // nominal GDP summed over the same quarters.
  function shareChart() {
    const A = freq('g-comp', 'gComp');
    const parts = [...PARTS.slice(0, 4), { code: 500, name: 'Change in inventories', color: '#F1A9A0' }, PARTS[4], PARTS[5], { code: 790, name: 'Statistical discrepancy', color: '#495057' }];
    let rows;
    if (!A) { const qr = quarterly('g-comp'); if (!qr) return; rows = (p) => qr(p.code, 'share_nominal', p.sign || 1); }
    else {
      const ar = annual('g-comp', true); if (!ar) return;
      const Q = dash.data('id_gdp'), Y = dash.data('id_gdp_annual');
      const last = Q.data.reduce((m, r) => (r.date > m ? r.date : m), ''), y = last.slice(0, 4);
      const ds = Y.data.some((r) => r.date.startsWith(y)) ? [] : [...new Set(Q.data.filter((r) => r.date.startsWith(y)).map((r) => r.date))];
      const tot = (code) => { let s = 0; for (const d of ds) { const r = Q.data.find((x) => x.date === d && +x.code === code), v = r && gnum(r.nominal_level); if (v == null) return null; s += v; } return s; };
      const g = ds.length ? tot(800) : null;
      rows = (p) => { const out = ar(p.code, 'share_nominal', null, p.sign || 1), v = g ? tot(p.code) : null; if (v != null) out.push({ date: `${y}-01-01`, v: (v / g) * 100 * (p.sign || 1), h: true, t: `Q1–Q${ds.length} ${y}` }); return out; };
    }
    J.chart('g-comp', { unit: '% of GDP', zero: true, q: !A, a: A, aria: `GDP by expenditure, shares of nominal GDP, ${A ? 'annual' : 'quarterly'}`,
      series: parts.slice().reverse().map((p) => ({ key: `s${p.code}`, name: p.name, color: p.color, bar: true, z: parts.indexOf(p), suf: '%', rows: rows(p) })) });
  }
  function expChart() { const v = J.state.gCompV; if (v === 'C') contribChart(); else if (v === 'S') shareChart(); else compChart(); }
  function gvaChart() {
    const A = freq('g-gva', 'gGva');
    const S = [{ code: 99003, name: 'Real GDP', color: BLUE }, { code: 99001, name: 'Real GVA', color: RED }];
    let rows;
    if (A) { const r = annual('g-gva', true, 'id_gdp_industry_annual', 'id_gdp_industry'); if (!r) return; rows = (c) => r(c, 'real_yoy', 'real_ctc'); }
    else { const q = quarterly('g-gva', 'id_gdp_industry'); if (!q) return; rows = (c) => q(c, 'real_yoy'); }
    J.chart('g-gva', { unit: '% y/y', zero: true, q: !A, a: A, aria: `Real GDP and real GVA growth, ${A ? 'annual' : 'quarterly'}`,
      series: S.map((x) => ({ key: `v${x.code}`, name: x.name, color: x.color, suf: '%', rows: rows(x.code) })) });
  }

  // Chart 7, GDP per capita, annual, as published by BPS: Rp million (Rp thousand ÷ 1,000) at current or 2010 prices, or US$.
  // Chart 3, real GVA by industry: the macro indicators' five groups plus electricity, gas and water (D, E), which
  // together make up GVA. Services = G to R,S,T,U (eleven industries). BPS's 2010-price values add up exactly to GVA.
  // Growth: BPS's published % y/y for single industries and GVA (YTD: its c-to-c); services and electricity, gas and
  // water calculated from the summed values. Contribution (calculated): the group's change in value added over a year
  // divided by GVA a year earlier, ppt, so the bars add up to GVA growth. Shares (calculated): the group's value added
  // at current prices as % of GVA at current prices (YTD: the quarters so far summed), adding up to 100.
  const IND = [
    { k: 'agr', name: 'Agriculture', codes: [11000], color: '#92D050' },
    { k: 'min', name: 'Mining', codes: [12000], color: '#495057' },
    { k: 'mfg', name: 'Manufacturing', codes: [13000], color: '#1A2564' },
    { k: 'con', name: 'Construction', codes: [16000], color: '#FFC000' },
    { k: 'svc', name: 'Services', codes: [17000, 18000, 19000, 20000, 21000, 22000, 23000, 24000, 25000, 26000, 27000], color: '#0C84FF' },
    { k: 'utl', name: 'Electricity, gas and water', codes: [14000, 15000], color: '#ADB5BD' },
  ];
  function indChart() {
    const A = freq('g-ind', 'gIndF'), C = J.state.gIndV === 'C', S = J.state.gIndV === 'S';
    const Q = dash.data('id_gdp_industry'); if (!gReady('g-ind', Q)) return;
    const Y = A ? dash.data('id_gdp_industry_annual') : null; if (A && !gReady('g-ind', Y)) return;
    J.state.annual['g-ind'] = A;
    const maps = (D) => { const lv = new Map(), nl = new Map(), pr = new Map(); D.data.forEach((r) => { const key = `${+r.code}|${r.date}`; pr.set(key, r); const v = gnum(r.real_level), n = gnum(r.nominal_level); if (v != null) lv.set(key, v); if (n != null) nl.set(key, n); }); return { lv, nl, pr }; };
    const sum = (lv, codes, ds) => { let s = 0; for (const d of ds) for (const c of codes) { const v = lv.get(`${c}|${d}`); if (v == null) return null; s += v; } return s; };
    const back = (d) => `${+d.slice(0, 4) - 1}${d.slice(4)}`;
    const GVA = [99001];
    const qm = maps(Q), qd = [...new Set(Q.data.map((r) => r.date))].sort();
    // one point: ds = the periods summed (one period, or the quarters of the year to date); pubF = BPS's published field
    const point = (m, codes, ds, pubF) => {
      if (S) { const n = sum(m.nl, codes, ds), g = sum(m.nl, GVA, ds); return n != null && g ? (n / g) * 100 : null; }
      const now = sum(m.lv, codes, ds), was = sum(m.lv, codes, ds.map(back)), g0 = sum(m.lv, GVA, ds.map(back));
      if (now == null || was == null) return null;
      if (C) return g0 ? ((now - was) / g0) * 100 : null;
      if (codes.length === 1 && pubF) { const r = m.pr.get(`${codes[0]}|${ds[ds.length - 1]}`), v = r && gnum(r[pubF]); if (v != null) return v; }
      return (now / was - 1) * 100;
    };
    const rows = (codes) => {
      const out = [];
      if (!A) { qd.forEach((d) => { const v = point(qm, codes, [d], 'real_yoy'); if (v != null) out.push({ date: d, v }); }); return out; }
      const ym = maps(Y), yd = [...new Set(Y.data.map((r) => r.date))].sort();
      yd.forEach((d) => { const v = point(ym, codes, [d], 'real_yoy'); if (v != null) out.push({ date: d, v }); });
      const last = qd[qd.length - 1], y = last.slice(0, 4);
      if (!yd.some((d) => d.startsWith(y))) {
        const ds = qd.filter((d) => d.startsWith(y)), v = point(qm, codes, ds, 'real_ctc');
        if (v != null) out.push({ date: `${y}-01-01`, v, h: true, t: `Q1–Q${ds.length} ${y}` });
      }
      return out;
    };
    const gva = { key: 'gva', name: 'Real GVA', color: RED, top: true, suf: '%', rows: rows(GVA) };
    const aria = `${S ? 'Shares of GVA' : `Real GVA ${C ? 'contributions' : 'growth'}`} by industry, ${A ? 'annual' : 'quarterly'}`;
    if (S) { J.chart('g-ind', { unit: '% of GVA', cap: 100, q: !A, a: A, aria, series: IND.slice().reverse().map((g) => ({ key: g.k, name: g.name, color: g.color, bar: true, z: IND.indexOf(g), suf: '%', rows: rows(g.codes) })) }); return; }
    if (C) J.chart('g-ind', { unit: 'ppt', zero: true, q: !A, a: A, aria, series: [gva].concat(IND.slice().reverse().map((g) => ({ key: g.k, name: g.name, color: g.color, bar: true, z: IND.indexOf(g), suf: ' ppt', rows: rows(g.codes) }))) });
    else J.chart('g-ind', { unit: '% y/y', zero: true, q: !A, a: A, aria, series: [gva].concat(IND.map((g) => ({ key: g.k, name: g.name, color: g.color, suf: '%', rows: rows(g.codes) }))) });
  }
  function pcChart() {
    const D = dash.data('id_gdp_pc');
    if (!gReady('g-pc', D)) return;
    J.state.annual['g-pc'] = true;
    const m = J.state.gPc, f = { nominal: 'rp_current', real: 'rp_constant', usd: 'usd' }[m];
    const rows = D.data.filter((r) => gnum(r[f]) != null).map((r) => ({ date: `${r.year}-01-01`, v: m === 'usd' ? gnum(r[f]) : gnum(r[f]) / 1000 }));
    const series = [{ key: 'pc', name: { nominal: 'GDP per capita', real: 'Real GDP per capita', usd: 'GDP per capita, US$' }[m], color: RED,
      dec: m === 'usd' ? 0 : 1, nolegend: true, rows }];  // the title says which
    const tr = m === 'real' ? trendOf(rows) : null;
    if (tr) series.push({ key: 'trend', name: 'Pre-Covid trend', color: RED, dash: '5 4', dec: 1, nolegend: true, nodots: true, rows: tr });
    J.chart('g-pc', { unit: { nominal: 'Rp mn', real: 'Rp mn, 2010 prices', usd: 'US$' }[m], a: true, aria: 'GDP per capita, annual', series });
    trendLabel('g-pc', 'g-pc-trendlbl', !!tr);
  }

  // A row's published real y/y (dataset id_gdp or id_gdp_industry): all quarters, and its typical range, as in the State
  // of the economy tables: the 15th to 85th percentile of the prints in the 10 years (40 quarters) before the latest
  // print, the latest left out; none with fewer than 8 prints.
  // Change in inventories (500) and the statistical discrepancy (790) have no meaningful y/y (they swing around zero and
  // inventories changes sign), so for them the series is BPS's published share of nominal GDP, % (label says so).
  const ALT = new Set([500, 790]);
  const fieldOf = (r) => (r.src !== 'id_gdp_industry' && ALT.has(r.code) ? 'share_nominal' : 'real_yoy');
  function hist(r) {
    const G = dash.data(r.src || 'id_gdp'); if (G.status !== 'ok') return null;
    const f = fieldOf(r);
    const all = G.data.filter((x) => Number(x.code) === r.code && x[f] !== '').map((x) => ({ d: x.date, v: Number(x[f]) }))
      .sort((a, b) => (a.d < b.d ? -1 : 1));
    const base = all.slice(Math.max(0, all.length - 41), -1).map((p) => p.v).sort(d3.ascending);
    return { pts: all.slice(-12), band: base.length >= 8 ? [d3.quantileSorted(base, 0.15), d3.quantileSorted(base, 0.85)] : null };
  }

  // Sparkline in a table row: the latest 12 quarters, own vertical scale holding the line and the typical range (grey
  // band), zero line where it falls inside, latest quarter as a red dot; hover gives the quarter and value.
  function spark(td, id, r) {
    const h = hist(r); if (!h) return;
    const pts = h.pts, band = h.band;
    if (pts.length < 2) return;
    const W = 120, H = 24, P = 3, NS = 'http://www.w3.org/2000/svg';
    const mk = (t, a) => { const e = document.createElementNS(NS, t); Object.entries(a).forEach(([k, v]) => e.setAttribute(k, v)); return e; };
    let [lo, hi] = d3.extent(pts.map((p) => p.v).concat(band || [])); if (hi === lo) { lo -= 1; hi += 1; }
    const x = (i) => P + (i * (W - 2 * P)) / (pts.length - 1), y = d3.scaleLinear().domain([lo, hi]).range([H - P, P]);
    const svg = mk('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${r.component}, real y/y, last ${pts.length} quarters` });
    if (band) svg.appendChild(mk('rect', { x: P, width: W - 2 * P, y: y(band[1]), height: Math.max(1, y(band[0]) - y(band[1])), fill: '#ADB5BD', 'fill-opacity': 0.35 }));
    if (lo < 0 && hi > 0) svg.appendChild(mk('line', { x1: P, x2: W - P, y1: y(0), y2: y(0), stroke: '#ADB5BD', 'stroke-width': 0.75 }));
    svg.appendChild(mk('path', { d: pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(''), fill: 'none', stroke: '#0C84FF', 'stroke-width': 1.5, 'stroke-linejoin': 'round' }));
    svg.appendChild(mk('circle', { cx: x(pts.length - 1), cy: y(pts[pts.length - 1].v), r: 2.5, fill: '#BD1B21' }));
    const hov = mk('circle', { r: 2.5, fill: '#495057', visibility: 'hidden' }); svg.appendChild(hov);
    td.appendChild(svg);
    const card = td.closest('.jg-card');
    svg.addEventListener('mousemove', (e) => {
      const b = svg.getBoundingClientRect(), mx = (e.clientX - b.left) * (W / b.width);
      const i = Math.max(0, Math.min(pts.length - 1, Math.round(((mx - P) * (pts.length - 1)) / (W - 2 * P))));
      hov.setAttribute('cx', x(i)); hov.setAttribute('cy', y(pts[i].v)); hov.setAttribute('visibility', 'visible');
      const cb = card.getBoundingClientRect(), tip = J.tip(card);
      J.showTip(card, tip, null, [[null, `${r.component}, ${qlab(pts[i].d)}: `, J.f1(pts[i].v)]], e.clientX - cb.left, e.clientY - cb.top);
    });
    svg.addEventListener('mouseleave', () => { hov.setAttribute('visibility', 'hidden'); const t = card.querySelector('.jg-tip'); if (t) t.style.display = 'none'; });
  }

  function table(id, src, cols, cls) {
    const tb = document.querySelector(`#${id} tbody`);
    const C = dash.data(src);
    if (bad(C)) { tb.replaceChildren(); const td = tb.insertRow().insertCell(); td.colSpan = cols.length; J.fail(td); return; }
    if (C.status !== 'ok') return;
    tb.replaceChildren();
    // collapsible heading rows: "Industry" over the industry rows (to taxes less subsidies) and "Expenditure" over the
    // expenditure rows after GDP; open by default, the state survives redraws
    const open = (J.gGrpOpen = J.gGrpOpen || { ind: true, exp: true });
    const grpOf = (r) => (r.src === 'id_gdp_industry' ? 'ind' : r.code === 800 ? null : 'exp');
    const rowsOf = { ind: [], exp: [] }, made = {};
    C.data.forEach((r) => {
      const g = grpOf(r);
      if (g && !made[g]) {
        made[g] = true;
        const hr = tb.insertRow(); hr.className = 'g-grp';
        const td = hr.insertCell(); td.colSpan = cols.length;
        const b = document.createElement('button'); b.type = 'button'; b.className = 'g-grp-btn';
        b.setAttribute('aria-expanded', String(open[g]));
        b.innerHTML = `<span class="g-grp-arr" aria-hidden="true"></span>${g === 'ind' ? 'Industry' : 'Expenditure'}`;
        b.addEventListener('click', () => {
          open[g] = !open[g]; b.setAttribute('aria-expanded', String(open[g]));
          rowsOf[g].forEach((x) => { x.style.visibility = open[g] ? '' : 'collapse'; });  // collapse keeps the column widths
        });
        td.appendChild(b);
      }
      const tr = tb.insertRow();
      if (g) { rowsOf[g].push(tr); if (!open[g]) tr.style.visibility = 'collapse'; }
      tr.dataset.key = String(r.code);
      const c = cls(r); if (c) tr.className = c;
      cols.forEach((c2) => {
        const td = tr.insertCell();
        const alt = fieldOf(r) === 'share_nominal';
        if (c2 === 'component') { td.textContent = r.component + (alt ? ' (% of GDP)' : ''); return; }
        if (c2 === 'spark') { td.className = 'm-sp'; if (r[fieldOf(r)] != null) spark(td, id, r); return; }
        if (c2 === 'rng') { const h = r[fieldOf(r)] != null ? hist(r) : null; td.textContent = h && h.band ? `${J.f1(h.band[0])} to ${J.f1(h.band[1])}` : ''; return; }
        const v = r[c2];
        const t = v == null ? '' : (c2 === 'real_level_trn' ? d3.format(',.1f')(v) : J.f1(v));
        td.textContent = t === '-0.0' ? '0.0' : t;
        if (v != null && v < 0 && t !== '-0.0' && c2 !== 'real_level_trn') td.classList.add('neg');
      });
    });
  }

  // Table titles' quarter and the tables' rows
  J.drawing('g-table-q', (el) => { const C = dash.data('components_latest'); el.textContent = C.status === 'ok' && C.data.length ? qlab(C.data[0].date).split(' ')[0] : ''; });
  J.drawing('g-comp-table', () => table('g-comp-table', 'components_latest', ['component', 'spark', 'latest', 'contrib_4q', 'share_4q', 'cagr5', 'rng'],
    (r) => (r.code === 800 ? 'gdp' : r.src === 'id_gdp_industry' ? '' : r.level >= 2 ? 'sub' + (r.level === 3 ? ' sub2' : '') : '')));

  J.drawing('g-growth-chart', growthChart);
  J.drawing('g-comp-chart', expChart);
  J.drawing('g-level-chart', levelChart);
  J.drawing('g-level-t', (el) => { el.textContent = J.state.gLevel === 'real' ? 'real' : 'nominal'; });  // the title follows the toggle
  J.drawing('g-gva-chart', gvaChart);
  J.drawing('g-ind-chart', indChart);
  J.drawing('g-pc-chart', pcChart);
  J.drawing('g-pc-t', (el) => { el.textContent = J.state.gPc === 'real' ? 'real' : 'nominal'; });  // US$ is nominal too
  J.redrawGdp = () => J.redrawPage('gdp');
})();
