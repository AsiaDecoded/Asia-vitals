// Fiscal tab: central government budget (APBN) and actual (annual), as % of GDP (id_fiscal_gdp, calculated), and government securities (SBN) outstanding
// (monthly), as published: Ministry of Finance data republished by Bank Indonesia in SEKI tables IV.1-IV.4
// (id_fiscal_seki in AsiaDecoded/asia-vitals). Rp billion in the data; shown in Rp trillion (÷ 1,000).

dash.calc('fiscal_years', {
  title: 'Budget and actual by year',
  description: 'SEKI IV.1-IV.3 rows turned into one row per year and basis (budget, actual) with a column per published item used on the page, Rp billion; plus, for a year with no full-year actual yet, the Ministry of Finance year-to-date outturn for the latest month from its APBN KiTa deck (basis ytd; Rp trillion × 1,000).',
  inputs: ['id_fiscal', 'id_fiscal_monthly'],
  fn: (id_fiscal, id_fiscal_monthly) => {
    const ITEMS = {
      revenue: { rev: 'Pendapatan Negara dan Hibah', tax: 'Penerimaan Perpajakan', pph: 'Pajak Penghasilan (PPh)', ppn: 'Pajak Pertambahan Nilai (PPN)', pbb: 'Pajak Bumi dan Bangunan (PBB)', bphtb: 'Bea Perolehan Hak Atas Tanah dan Bangunan (BPHTB)1', cukai: 'Cukai', othtax: 'Pajak Lainnya', trade: 'Pajak Perdagangan Internasional', pnbp: 'Penerimaan Negara Bukan Pajak', grant: 'Hibah' },
      expenditure: { exp: 'Belanja Negara', central: 'Belanja Pemerintah Pusat', pers: 'Belanja Pegawai', goods: 'Belanja Barang', capex: 'Belanja Modal', interest: 'Pembayaran Bunga Utang', subsidy: 'Subsidi', grantx: 'Belanja Hibah', social: 'Bantuan Sosial', othx: 'Belanja Lainnya', transfer: 'Transfer Ke Daerah dan Dana Desa', suspen: 'Suspen' },
      financing: { balance: 'Surplus / Defisit', financing: 'Pembiayaan Bersih', sbn_net: 'Surat Berharga Negara (Neto)', pmn: 'Penyertaan Modal Negara/Dana Investasi Pemerintah', dppn: 'Dana Pengembangan Pendidikan Nasional' },
    };
    const out = {};
    id_fiscal.forEach((r) => {
      if (r.basis !== 'budget' && r.basis !== 'actual') return;
      const map = ITEMS[r.table]; if (!map) return;
      const key = Object.keys(map).find((k) => map[k] === r.label_id); if (!key) return;
      const o = (out[r.year + r.basis] = out[r.year + r.basis] || { year: Number(r.year), basis: r.basis, through: null });
      if (!(key in o)) o[key] = r.value === '' ? null : Number(r.value);
    });
    const done = new Set(Object.values(out).filter((o) => o.basis === 'actual').map((o) => o.year));
    const latest = {};
    id_fiscal_monthly.forEach((r) => { const y = Number(r.date.slice(0, 4)); if (!latest[y] || r.date > latest[y].date) latest[y] = r; });
    Object.values(latest).forEach((r) => {
      const y = Number(r.date.slice(0, 4)); if (done.has(y)) return;
      const n = (v) => (v === '' || v == null ? null : Number(v) * 1000);
      out[y + 'ytd'] = { year: y, basis: 'ytd', through: r.date.slice(0, 7), rev: n(r.revenue), exp: n(r.expenditure), balance: n(r.balance) };
    });
    return Object.values(out).sort((a, b) => a.year - b.year || (a.basis < b.basis ? -1 : 1));
  },
});

dash.calc('fiscal_latest', {
  title: 'Latest year, actual and budget',
  description: 'Revenue, expenditure, surplus/deficit and tax revenue, actual and budget, for the latest year with an actual, and the actual a year earlier; Rp trillion (Rp billion ÷ 1,000).',
  inputs: ['fiscal_years'],
  fn: (fiscal_years) => {
    const act = fiscal_years.filter((r) => r.basis === 'actual' && r.rev != null);
    const a = act[act.length - 1], p = act[act.length - 2];
    const b = fiscal_years.find((r) => r.basis === 'budget' && r.year === a.year) || {};
    const t = (v) => (v == null ? null : v / 1000);
    return [{ year: a.year, rev: t(a.rev), rev_prev: t(p.rev), rev_budget: t(b.rev), exp: t(a.exp), exp_prev: t(p.exp), exp_budget: t(b.exp),
      balance: t(a.balance), balance_prev: t(p.balance), balance_budget: t(b.balance), tax: t(a.tax), tax_prev: t(p.tax), tax_budget: t(b.tax) }];
  },
});

dash.calc('sbn_wide', {
  title: 'Government securities by month',
  description: 'SEKI IV.4 rows turned into one row per month: government bonds (Obligasi Negara), treasury bills (SPN), Islamic securities (SBSN) and the holders of government bonds, Rp billion as published.',
  inputs: ['id_sbn'],
  fn: (id_sbn) => {
    const KEY = { 1: 'sun', 2: 'bonds', 10: 'h_govbank', 11: 'h_privbank', 12: 'h_joint', 13: 'h_foreignbank', 14: 'h_regional', 15: 'h_bi', 16: 'h_nonbank', 17: 'h_other', 18: 'spn', 27: 'sbsn' };
    const by = {};
    id_sbn.forEach((r) => { const k = KEY[Number(r.item)]; if (!k) return; (by[r.date] = by[r.date] || { date: r.date })[k] = r.value === '' ? null : Number(r.value); });
    return Object.values(by).sort((a, b) => (a.date < b.date ? -1 : 1));
  },
});

dash.calc('sbn_latest', {
  title: 'Latest SBN month and the month before',
  description: 'Government debt securities (SUN) and Islamic securities (SBSN) outstanding, and Bank Indonesia holdings of government bonds, latest month and the month before, Rp trillion (Rp billion ÷ 1,000).',
  inputs: ['sbn_wide'],
  fn: (sbn_wide) => {
    const rows = sbn_wide.filter((r) => r.sun != null);
    const a = rows[rows.length - 1], b = rows[rows.length - 2];
    const t = (v) => (v == null ? null : v / 1000);
    return [{ date: a.date, sun: t(a.sun), sun_prev: t(b.sun), sbsn: t(a.sbsn), sbsn_prev: t(b.sbsn), h_bi: t(a.h_bi), h_bi_prev: t(b.h_bi) }];
  },
});

(() => {
  const J = window.JG;
  J.state.fBasis = 'actual';
  const segEl = document.getElementById('f-mix-seg');
  if (segEl) segEl.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    J.state.fMix = b.dataset.m;
    segEl.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    J.redrawFiscal();
  });
  J.state.fMix = 'revenue';
  const segBal = document.getElementById('f-balance-seg');
  if (segBal) segBal.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    J.state.fBal = b.dataset.m;
    segBal.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    // source: each wording is in the HTML; show the one for this unit
    document.querySelectorAll('#f-balance-src [data-m]').forEach((n) => { n.hidden = n.dataset.m !== b.dataset.m; });
    J.redrawFiscal();
  });
  J.state.fBal = 'pct';
  const segD = document.getElementById('f-debt-seg');
  if (segD) segD.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    J.state.fDebt = b.dataset.m;
    segD.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    J.redrawFiscal();
  });
  J.state.fDebt = 'pct';
  const segB = document.getElementById('f-bb-seg');
  if (segB) segB.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    J.state.fBud = b.dataset.m;
    segB.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    J.redrawFiscal();
  });
  J.state.fBud = 'balance';
  const bad = (D) => D.status === 'error' || D.status === 'connect' || D.status === 'declined';
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const BLUE = '#0C84FF', RED = '#BD1B21', NAVY = '#1A2564', YELLOW = '#FFC000', GREEN = '#92D050', GREY = '#495057', LGREY = '#ADB5BD', LRED = '#F1A9A0', PURPLE = '#7030A0';
  // stacked from zero in this order
  const REV = [['pph', 'Income tax', NAVY], ['ppn', 'Value added tax', BLUE], ['cukai', 'Excise', PURPLE],
    ['pbb', 'Land and building tax', LGREY], ['bphtb', 'Land acquisition duty', LRED], ['othtax', 'Other domestic taxes', GREY],
    ['trade', 'International trade taxes', RED], ['pnbp', 'Non-tax revenue', YELLOW], ['grant', 'Grants', GREEN]];
  const EXP = [['pers', 'Personnel', NAVY], ['goods', 'Goods and services', BLUE], ['capex', 'Capital', GREEN],
    ['interest', 'Interest', RED], ['subsidy', 'Subsidies', LRED], ['social', 'Social assistance', YELLOW],
    ['grantx', 'Grants', LGREY], ['othx', 'Other', GREY], ['transfer', 'Transfers to regions and villages', PURPLE]];
  const SBN = [['bonds', 'Government bonds (Obligasi Negara)', NAVY], ['spn', 'Treasury bills (SPN)', BLUE], ['sbsn', 'Islamic securities (SBSN)', GREEN]];
  const HOLD = [['h_bi', 'Bank Indonesia', RED], ['h_govbank', 'State banks', NAVY], ['h_privbank', 'Private domestic banks', BLUE],
    ['h_foreignbank', 'Foreign banks', LGREY], ['h_joint', 'Joint-venture banks', LRED], ['h_regional', 'Regional development banks', PURPLE],
    ['h_nonbank', 'Non-bank holders (nasabah)', YELLOW], ['h_other', 'Other institutions', GREY]];

  // Tile figures, the outturn year and the securities month: each a drawing of its own.
  J.drawing('f-tile', (s) => {
    const L = dash.data(s.dataset.source);
    if (L.status === 'ok' && L.data.length) { s.classList.remove('dash-skeleton'); const v = L.data[0][s.dataset.field]; s.textContent = v == null ? '—' : d3.format(',.1f')(v); }
    else if (L.status !== 'loading') { s.classList.remove('dash-skeleton'); s.textContent = '—'; }
    else s.textContent = '—';
  });
  J.drawing('f-year', (s) => { const L = dash.data('fiscal_latest'); s.textContent = L.status === 'ok' && L.data.length ? String(L.data[0].year) : '—'; });
  J.drawing('f-sbn-month', (m) => {
    const S = dash.data('sbn_latest');
    m.textContent = S.status === 'ok' && S.data.length ? MON[Number(S.data[0].date.slice(5, 7)) - 1] + ' ' + S.data[0].date.slice(0, 4) : '—';
  });

  // The charts are drawn by the house chart frame (J.chart, in external.js). Annual charts: rows dated 1 January of
  // their year; the whole range shows until the slider is moved, and the slider label names years.
  const n = (v) => (v === '' || v == null ? null : Number(v));
  const mo = (d) => MON[Number(d.slice(5, 7)) - 1];
  const yd = (y) => `${y}-01-01`;
  const byDate = (a, b) => (a.date < b.date ? -1 : 1);
  const title = (id) => document.querySelector(`#${id} h2`).textContent;
  J.state.annual = J.state.annual || {};
  const annual = (id) => { J.state.annual[id] = true; if (!J.startAt[id]) J.startAt[id] = '1900-01-01'; };
  // the datasets a chart needs: null (the box cleared, or marked failed) until all are ready
  function ready(id, ids) {
    const box = document.getElementById(`${id}-chart`), ds = ids.map((i) => dash.data(i));
    if (ds.some(bad)) { J.fail(box); return null; }
    if (ds.some((d) => d.status !== 'ok')) { box.replaceChildren(); return null; }
    return ds.map((d) => d.data);
  }

  // Chart 1, revenue, expenditure and balance. Rp: SEKI actuals and, for a year with no full-year actual yet, the
  // Ministry's announced year-to-date outturn. % of GDP: id_fiscal_gdp (calculated; the year-to-date balance is the
  // Ministry's own ratio where it gives one). The lines run on to the year-to-date markers.
  function balanceChart() {
    const id = 'f-balance', pct = J.state.fBal === 'pct';
    const ds = ready(id, [pct ? 'id_fiscal_gdp' : 'fiscal_years']); if (!ds) return;
    annual(id);
    let rows;
    if (pct) {
      rows = ds[0].filter((r) => r.basis === 'actual' || r.basis === 'ytd').map((r) => ({ year: Number(r.year), ytd: r.basis === 'ytd', through: r.through, mof: r.mof_through,
        rev: n(r.revenue_pct), exp: n(r.expenditure_pct), bal: r.basis === 'ytd' && n(r.mof_balance_pct) != null ? n(r.mof_balance_pct) : n(r.balance_pct) }))
        .filter((r) => r.bal != null);
    } else {
      const act = ds[0].filter((r) => r.basis === 'actual' && r.rev != null && r.exp != null), done = new Set(act.map((r) => r.year));
      rows = act.concat(ds[0].filter((r) => r.basis === 'ytd' && r.rev != null && r.exp != null && !done.has(r.year)))
        .map((r) => ({ year: r.year, ytd: r.basis === 'ytd', through: r.through, rev: r.rev / 1000, exp: r.exp / 1000, bal: r.balance == null ? null : r.balance / 1000 }));
    }
    rows.sort((a, b) => a.year - b.year);
    // the hover on a year-to-date point names the months it covers
    const pt = (k, thru) => rows.filter((r) => r[k] != null).map((r) => ({ date: yd(r.year), v: r[k], h: r.ytd, t: r.ytd && thru(r) ? `Jan–${mo(thru(r))} ${r.year}` : null }));
    const suf = pct ? '%' : '';
    J.chart(id, { unit: pct ? '% of GDP' : 'Rp trn', a: true, zero: true, aria: title(id), series: [
      { key: 'rev', name: 'Revenue and grants', color: BLUE, suf, rows: pt('rev', (r) => r.through) },
      { key: 'exp', name: 'Expenditure', color: YELLOW, suf, rows: pt('exp', (r) => r.through) },
      { key: 'bal', name: 'Fiscal balance', color: RED, bar: true, dec: pct ? 2 : 1, suf, rows: pt('bal', (r) => r.mof || r.through) }] });
  }

  // Fiscal balance = primary balance less interest payments, % of GDP (all calculated, id_fiscal_gdp), annual actuals;
  // interest drawn below zero, the primary balance stacked on the side of its sign; dashed line at the 3% legal limit.
  function primaryChart() {
    const id = 'f-prim';
    const ds = ready(id, ['id_fiscal_gdp']); if (!ds) return;
    annual(id);
    const rows = ds[0].filter((r) => r.basis === 'actual' && n(r.interest_pct) != null && n(r.primary_pct) != null).sort((a, b) => Number(a.year) - Number(b.year));
    const pt = (f) => rows.filter((r) => f(r) != null).map((r) => ({ date: yd(r.year), v: f(r) }));
    J.chart(id, { unit: '% of GDP', a: true, zero: true, aria: title(id), refs: [{ v: -3, label: 'Fiscal deficit limit' }], series: [
      { key: 'bal', name: 'Fiscal balance', color: RED, top: true, dec: 2, suf: '%', rows: pt((r) => n(r.balance_pct)) },
      { key: 'prim', name: 'Primary balance', color: YELLOW, bar: true, z: 1, dec: 2, suf: '%', rows: pt((r) => n(r.primary_pct)) },
      { key: 'int', name: 'Interest payments', color: BLUE, bar: true, z: 0, dec: 2, suf: '%', rows: pt((r) => -n(r.interest_pct)) }] });
  }

  // IMF WEO general government net lending/borrowing, % of GDP, as published; projections dashed with hollow markers.
  function imfChart() {
    const id = 'f-imf';
    const ds = ready(id, ['id_fiscal_imf']); if (!ds) return;
    annual(id);
    const rows = ds[0].filter((r) => r.value !== '').map((r) => ({ date: yd(Number(r.year)), v: Number(r.value), f: r.imf_projection === 'y', t: r.imf_projection === 'y' ? `${r.year}F` : null })).sort(byDate);
    J.chart(id, { unit: '% of GDP', a: true, zero: true, fmark: true, aria: title(id),
      series: [{ key: 'v', name: 'General government net lending/borrowing', color: RED, dec: 2, suf: '%', rows }] });
  }

  function budgetChart() {
    // y/y growth of revenue and grants and of expenditure (calculated from published levels). Actual: SEKI older sheets
    // (id_fiscal_hist: 1990-1999 April-March fiscal years, 2000 April-December, 2001-2007, also in fiscal_years) and the current sheet (2008 on);
    // budget law (id_budget_law): first budget year against the last actual, later ones against the previous budget
    // (hollow markers, dashed). No growth for 2000 (nine months) or 2001 (against those nine months): the lines break there.
    const id = 'f-budget';
    const ds = ready(id, ['fiscal_years']); if (!ds) return;
    annual(id);
    const lv = {};
    const Hs = dash.data('id_fiscal_hist');
    if (Hs.status === 'ok') Hs.data.filter((r) => r.basis === 'actual').forEach((r) => {
      lv[Number(r.year)] = { rev: Number(r.revenue), exp: Number(r.expenditure), basis: 'actual', period: r.period };
    });
    ds[0].filter((r) => r.basis === 'actual' && r.rev != null && r.exp != null).forEach((r) => { lv[r.year] = { rev: r.rev, exp: r.exp, basis: 'actual' }; });
    const B = dash.data('id_budget_law');
    if (B.status === 'ok') B.data.forEach((r) => {
      const y = Number(r.year);
      if (!lv[y]) lv[y] = { rev: Number(r.revenue) * 1000, exp: Number(r.expenditure) * 1000, basis: 'budget' };
    });
    const BREAK = new Set([2000, 2001]);
    const fy = (p) => (p && /^Apr \d{4}-Mar/.test(p) ? `FY${p.slice(4, 8)}/${p.slice(-2)}` : p);
    const rows = Object.keys(lv).map(Number).sort((a, b) => a - b).filter((y) => lv[y - 1] && !BREAK.has(y)).map((y) => {
      const c = lv[y], p = lv[y - 1];
      // hover title: the budget's base, or the fiscal year where it is not the calendar year
      const t = c.basis === 'budget' ? `${y}, budget vs ${y - 1} ${p.basis === 'budget' ? 'budget' : 'actual'}`
        : c.period && c.period !== String(y) ? fy(c.period) : null;
      return { date: yd(y), f: c.basis === 'budget', t, rev: (c.rev / p.rev - 1) * 100, exp: (c.exp / p.exp - 1) * 100 };
    });
    const pt = (k) => rows.map((r) => ({ date: r.date, v: r[k], f: r.f, t: r.t }));
    // Asian financial crisis: fiscal years 1997/98 and 1998/99 shaded
    J.chart(id, { unit: '% y/y', a: true, zero: true, aria: title(id), bands: [{ from: '1997-01-01', to: '1998-01-01', label: 'AFC' }], series: [
      { key: 'rev', name: 'Revenue and grants', color: BLUE, suf: '%', rows: pt('rev') },
      { key: 'exp', name: 'Expenditure', color: RED, suf: '%', rows: pt('exp') }] });
  }

  function debtChart() {
    // general government gross debt (id_debt_gg): IMF World Economic Outlook 2000-2013, SUSPI (Bank Indonesia and
    // Ministry of Finance, table 1) from 2014 at year-ends plus the latest quarter; Rp and US$ as published (US$ from
    // 2014 only), % of GDP as published by the IMF before 2014 and calculated for SUSPI (four-quarter BPS GDP).
    // Central government, % of GDP view: IMF Global Debt Database from 1972, as published, extended with
    // SUSPI central government (calculated ratio) after the GDD's last year.
    const id = 'f-debt', mode = J.state.fDebt || 'pct';
    const ds = ready(id, ['id_debt_gg']); if (!ds || !ds[0].length) return;
    annual(id);
    const col = { pct: 'debt_pct_gdp', usd: 'debt_usd', rp: 'debt' }[mode];
    const gg = new Map(), cg = new Map();      // one point a year (the latest row for the year)
    ds[0].forEach((r) => {
      const y = Number(r.period.slice(0, 4)), q = r.period.includes('Q') ? Number(r.period.slice(-1)) : 4, v = n(r[col]);
      gg.set(y, { date: yd(y), v: v == null ? null : mode === 'rp' ? v / 1000 : v, t: q !== 4 ? `End-${MON[q * 3 - 1]} ${y}` : null,
        n: r.source.startsWith('IMF') ? 'General government (IMF)' : 'General government (SUSPI)' });
    });
    const X = dash.data('id_debt_intl');
    if (mode === 'pct' && X.status === 'ok') X.data.forEach((r) => {
      if (r.series === 'cg_pct' && n(r.value) != null) { const y = Number(r.period.slice(0, 4)); cg.set(y, { date: yd(y), v: n(r.value), n: r.source === 'SUSPI' ? 'Central government (SUSPI)' : 'Central government (IMF GDD)' }); }
    });
    const pct = mode === 'pct';
    // general government plus non-financial SOE debt (SUSPI tables 1 + 2, id_public_sector_debt; see psdChart; calculated),
    // year-ends plus the latest quarter, % of GDP or Rp (no US$ series), from 2010
    const tp = new Map(), P = dash.data('id_public_sector_debt');
    if (mode !== 'usd' && P.status === 'ok') {
      const last = new Map();
      P.data.forEach((r) => { const y = Number(r.quarter.slice(0, 4)), q = Number(r.quarter.slice(-1)); if (!last.has(y) || q > last.get(y).q) last.set(y, { q, r }); });
      last.forEach(({ q, r }, y) => {
        const a = n(pct ? r.gg_pct : r.gg), b = n(pct ? r.nfpc_pct : r.nfpc);
        if (a != null && b != null) tp.set(y, { date: yd(y), v: pct ? a + b : (a + b) / 1000, t: q !== 4 ? `End-${MON[q * 3 - 1]} ${y}` : null });
      });
    }
    J.chart(id, { unit: { pct: '% of GDP', usd: 'US$ bn', rp: 'Rp trn' }[mode], a: true, zero: true, aria: title(id), series: [
      { key: 'gg', name: 'General government', color: NAVY, dec: pct ? 2 : 1, suf: pct ? '%' : '', rows: [...gg.values()].filter((r) => r.v != null).sort(byDate) }]
      .concat(cg.size ? [{ key: 'cg', name: 'Central government', color: BLUE, dec: 2, suf: '%', rows: [...cg.values()].sort(byDate) }] : [])
      .concat(tp.size ? [{ key: 'tp', name: 'Incl. non-financial SOE debt', color: RED, dec: pct ? 1 : 1, suf: pct ? '%' : '', rows: [...tp.values()].sort(byDate) }] : []) });
  }

  // Total public sector debt (31 Dec 2026, after the CEIC chart): SUSPI (Bank Indonesia and Ministry of Finance) tables 1-3,
  // gross debt of general government and of public corporations (SOEs = non-financial table 2 + financial table 3,
  // the latter including state banks' deposits), Rp, at year-ends plus the latest quarter; % of GDP calculated on
  // four-quarter BPS nominal GDP (data/id/debt/id_public_sector_debt.csv, read from the SUSPI workbooks).
  function psdChart() {
    const id = 'f-psd';
    const ds = ready(id, ['id_public_sector_debt']); if (!ds || !ds[0].length) return;
    annual(id);
    const by = new Map();
    ds[0].forEach((r) => { const y = Number(r.quarter.slice(0, 4)), q = Number(r.quarter.slice(-1)); if (!by.has(y) || q > by.get(y).q) by.set(y, { q, r }); });
    const rows = [...by.entries()].sort((a, b) => a[0] - b[0]);
    const pt = (k) => rows.filter(([, o]) => n(o.r[k]) != null).map(([y, o]) => ({ date: yd(y), v: n(o.r[k]), t: o.q !== 4 ? `End-${MON[o.q * 3 - 1]} ${y}` : null }));
    J.chart(id, { unit: '% of GDP', a: true, zero: true, aria: title(id), series: [
      { key: 'gg', name: 'General govt', color: YELLOW, bar: true, z: 0, dec: 1, suf: '%', rows: pt('gg_pct') },
      { key: 'nfpc', name: 'Non-financial SOEs', color: BLUE, bar: true, z: 1, dec: 1, suf: '%', rows: pt('nfpc_pct') },
      { key: 'fpc', name: 'Financial SOEs incl. BI', color: NAVY, bar: true, z: 2, dec: 1, suf: '%', rows: pt('fpc_pct') }] });
  }

  function balBudgetChart() {
    // budget law (id_budget_law) against actual (SEKI), % of GDP (calculated: both divided by actual nominal GDP,
    // id_fiscal_gdp); toggle: fiscal balance, revenue and grants, expenditure. For years with no actual GDP yet the
    // Ministry's own deficit ratio is used for the balance, and revenue and expenditure are divided by the GDP that
    // ratio implies (the budget's own GDP assumption).
    const id = 'f-bb';
    const ds = ready(id, ['id_fiscal_gdp', 'id_budget_law']); if (!ds) return;
    annual(id);
    const m = J.state.fBud || 'balance';
    const col = { balance: ['balance_pct', 'balance'], revenue: ['revenue_pct', 'revenue'], expenditure: ['expenditure_pct', 'expenditure'] }[m];
    const by = {};
    ds[0].filter((r) => r.basis === 'actual').forEach((r) => { by[r.year] = { year: Number(r.year), actual: n(r[col[0]]), gdp: n(r.gdp) }; });
    ds[1].forEach((r) => {
      const y = Number(r.year), v = n(r[col[1]]);
      const o = (by[y] = by[y] || { year: y, actual: null, gdp: null });
      if (v != null && o.gdp) o.budget = v * 1000 / o.gdp * 100;
      else if (v != null && n(r.balance_pct_gdp)) {
        // no actual GDP yet: the GDP the budget assumes, backed out from the Ministry's deficit and its ratio (calculated)
        const g = n(r.balance) / n(r.balance_pct_gdp) * 100;
        o.budget = m === 'balance' ? n(r.balance_pct_gdp) : v / g * 100;
      }
    });
    const rows = Object.values(by).sort((a, b) => a.year - b.year);
    const pt = (k) => rows.filter((r) => r[k] != null).map((r) => ({ date: yd(r.year), v: r[k] }));
    J.chart(id, { unit: '% of GDP', a: true, zero: true, aria: title(id), series: [
      { key: 'budget', name: 'Budgeted (APBN)', color: NAVY, dash: '5 4', dec: 2, suf: '%', rows: pt('budget') },
      { key: 'actual', name: 'Actual', color: RED, dec: 2, suf: '%', rows: pt('actual') }] });
  }

  // Overall financing (31 Dec 2026, after the IMF's chart): fiscal balance plus investment financing, % of GDP, annual actuals (calculated).
  // Investment financing = SEKI IV.3 state capital injections and government investment funds (Penyertaan Modal Negara/Dana
  // Investasi Pemerintah) + National Education Development Fund (Dana Pengembangan Pendidikan Nasional), as published
  // (negative = outflow), divided by the same nominal GDP as the balance (id_fiscal_gdp). Overall financing = the two summed.
  function financingChart() {
    const id = 'f-fin';
    const ds = ready(id, ['fiscal_years', 'id_fiscal_gdp']); if (!ds) return;
    annual(id);
    const gdp = new Map(ds[1].filter((r) => r.basis === 'actual' && n(r.gdp) != null).map((r) => [Number(r.year), r]));
    const rows = ds[0].filter((r) => r.basis === 'actual' && r.pmn != null && r.dppn != null && gdp.has(r.year))
      .map((r) => { const g = gdp.get(r.year), bal = n(g.balance_pct), inv = ((r.pmn + r.dppn) / n(g.gdp)) * 100;
        return { year: r.year, bal, inv, all: bal == null ? null : bal + inv }; })
      .filter((r) => r.bal != null).sort((a, b) => a.year - b.year);
    // Projections (labelled F; assumptions set by Asia Decoded, 31 Dec 2026):
    // 2026F: fiscal balance -2.85% of GDP (Ministry of Finance deficit outlook, Rp 734.3 trn, mid-year report of 7 Jul 2026);
    //   investment financing -0.4% of GDP (assumption: Rp 73.9 trn realised to end-November = 0.29% of the GDP implied by
    //   the deficit outlook, plus December).
    // 2027F: fiscal balance -2.9% of GDP (assumption; budget law UU 26/2026: -2.40%); investment financing at the budget's
    //   Rp 203.9 trn divided by the GDP implied by the budget's deficit ratio (671.16 / 2.40% = Rp 27,965 trn; calculated).
    // The Ministry's investment financing covers more items than the two SEKI lines used for 2008-2025.
    const F = [{ year: 2026, bal: -2.85, inv: -0.4 }, { year: 2027, bal: -2.9, inv: -(203.9 / (671.16 / 0.024)) * 100 }];
    F.forEach((p) => { if (!rows.some((r) => r.year >= p.year)) rows.push({ year: p.year, bal: p.bal, inv: p.inv, all: p.bal + p.inv, f: true }); });
    const pt = (k) => rows.map((r) => ({ date: yd(r.year), v: r[k], f: !!r.f, t: r.f ? `${r.year}F` : null }));
    J.chart(id, { unit: '% of GDP', a: true, zero: true, fmark: true, aria: title(id), refs: [{ v: -3, label: 'Fiscal deficit\nlimit' }], series: [
      { key: 'bal', name: 'Fiscal balance', color: BLUE, bar: true, z: 0, dec: 2, suf: '%', rows: pt('bal') },
      { key: 'inv', name: 'Below-the-line spending', color: YELLOW, bar: true, z: 1, dec: 2, suf: '%', rows: pt('inv') },
      { key: 'all', name: 'Overall balance', color: RED, top: true, dec: 2, suf: '%', rows: pt('all') }] });
  }

  function mixChart() {
    const id = 'f-mix', rev = J.state.fMix === 'revenue', total = rev ? 'rev' : 'exp';
    const ds = ready(id, ['fiscal_years']); if (!ds) return;
    annual(id);
    // shares of total revenue or total expenditure, % (calculated: item / total x 100; 31 Dec 2026, was Rp trn).
    // Expenditure by type from 2008: before 2005 SEKI splits spending into routine and development spending, and
    // 2005-2007 have no grants or other spending lines, so the items do not add up to the total.
    const rows = ds[0].filter((r) => r.basis === 'actual' && r[total] != null && (rev || r.year >= 2008));
    J.chart(id, { unit: rev ? '% of total revenue' : '% of total expenditure', a: true, zero: true, cap: 100, aria: title(id),
      series: (rev ? REV : EXP).map(([k, name, color], i) => ({ key: k, name, color, bar: true, z: i, dec: 1, suf: '%',
        rows: rows.filter((r) => r[k] != null).map((r) => ({ date: yd(r.year), v: (r[k] / r[total]) * 100 })) })).reverse() });
  }

  // Government securities outstanding, monthly, stacked.
  function sbnStack(id, parts) {
    const ds = ready(id, ['sbn_wide']); if (!ds) return;
    const rows = ds[0].filter((r) => r[parts[0][0]] != null);
    J.chart(id, { unit: 'Rp trn', zero: true, aria: title(id), series: parts.map(([k, name, color], i) => ({ key: k, name, color, bar: true, z: i, dec: 1,
      rows: rows.filter((r) => r[k] != null).map((r) => ({ date: r.date, v: r[k] / 1000 })) })).reverse() });
  }

  J.drawing('f-balance-chart', balanceChart);
  J.drawing('f-debt-chart', debtChart);
  J.drawing('f-psd-chart', psdChart);
  J.drawing('f-imf-chart', imfChart);
  J.drawing('f-prim-chart', primaryChart);
  J.drawing('f-fin-chart', financingChart);
  J.drawing('f-budget-chart', budgetChart);
  J.drawing('f-mix-chart', mixChart);
  J.drawing('f-bb-chart', balBudgetChart);
  J.drawing('f-sbn-chart', () => sbnStack('f-sbn', SBN));
  J.drawing('f-hold-chart', () => sbnStack('f-hold', HOLD));
  J.redrawFiscal = () => J.redrawPage('fiscal');
})();
