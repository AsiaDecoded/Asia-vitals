// Singapore inflation and financial tabs: SingStat CPI (2024 base) and producer prices (SMPPI and DSPI, 2023 base), MAS core,
// BIS exchange rate. Rebuilt on the shared template (11 Dec 2026) with the same charts, tables and calcs as before.

dash.calc('cpi_series', {
  title: 'CPI series',
  description: 'Every CPI row with its cells read as numbers.',
  inputs: ['sg_cpi'],
  fn: (sg_cpi) => {
    const n = (v) => (v === '' || v == null ? null : Number(v));
    return sg_cpi.map((r) => ({
      date: r.date, area: r.area, series: r.series, label: r.label, group: r.group,
      order: Number(r.order), index: n(r.index), mom: n(r.mom), yoy: n(r.yoy),
    }));
  },
});

dash.calc('cpi_latest', {
  title: 'Latest month and the one before',
  description: 'Year-on-year rates for the latest month and the month before: all items, MAS core and its services and retail and other goods measures, calculated goods and services CPI, food, and calculated energy CPI.',
  inputs: ['cpi_series'],
  fn: (cpi_series) => {
    const pair = (area, series) => {
      const s = cpi_series.filter((r) => r.area === area && r.series === series && r.yoy != null)
        .sort((a, b) => (a.date < b.date ? -1 : 1));
      return [s[s.length - 1], s[s.length - 2]];
    };
    const row = {};
    ['all', 'core', 'less_accom', 'services', 'retail_goods', 'gs_goods', 'gs_services', 'food', 'fuel'].forEach((k) => {
      const [a, b] = pair('national', k);
      row[k + '_yoy'] = a ? a.yoy : null;
      row[k + '_yoy_prev'] = b ? b.yoy : null;
      if (k === 'all') row.date = a ? a.date : null;
    });
    return [row];
  },
});


dash.calc('cpi_movers', {
  title: 'Item contributions, 3- and 6-month averages',
  description: 'For each individual CPI item: its 2024 weight and y/y in the latest month, and the average of its contribution to the all-items y/y (calculated from the 2024 weights) over the latest 3 and 6 months.',
  inputs: ['sg_cpi_items'],
  fn: (sg_cpi_items) => {
    const n = (v) => (v === '' || v == null ? null : Number(v));
    const months = Array.from(new Set(sg_cpi_items.map((r) => r.date))).sort();
    const latest = months[months.length - 1];
    const last = (k) => months.slice(-k);
    const by = new Map();
    sg_cpi_items.forEach((r) => {
      if (!by.has(r.code)) by.set(r.code, { code: r.code, months: {} });
      by.get(r.code).months[r.date] = { name: r.name, weight: n(r.weight), yoy: n(r.yoy), c: n(r.contrib_yoy) };
    });
    const avg = (it, k) => {
      const ms = last(k);
      if (ms.length < k || ms.some((m) => !it.months[m] || it.months[m].c == null)) return null;
      return ms.reduce((a, m) => a + it.months[m].c, 0) / k;
    };
    const out = [];
    by.forEach((it) => {
      const cur = it.months[latest];
      if (!cur || !cur.weight) return;
      out.push({ name: cur.name, date: latest, weight: cur.weight, yoy: cur.yoy, avg3: avg(it, 3), avg6: avg(it, 6) });
    });
    return out;
  },
});

dash.calc('ppi_series', {
  title: 'PPI series',
  description: 'Every producer, domestic supply, import and export price row with its cells read as numbers.',
  inputs: ['sg_ppi'],
  fn: (sg_ppi) => sg_ppi.map((r) => ({
    date: r.date, series: r.series, label: r.label, order: Number(r.order),
    index: r.index === '' ? null : Number(r.index), yoy: r.yoy === '' ? null : Number(r.yoy),
  })),
});

dash.calc('ppi_latest', {
  title: 'Latest producer prices',
  description: 'Producer prices (Singapore manufactured products) y/y for the latest month and the month before, with import and export prices y/y.',
  inputs: ['ppi_series'],
  fn: (ppi_series) => {
    const s = (k) => ppi_series.filter((r) => r.series === k && r.yoy != null).sort((a, b) => (a.date < b.date ? -1 : 1));
    const p = s('ppi'), im = s('import'), ex = s('export');
    const a = p[p.length - 1], b = p[p.length - 2];
    return [{ date: a ? a.date : null, ppi_yoy: a ? a.yoy : null, ppi_yoy_prev: b ? b.yoy : null,
      import_yoy: im.length ? im[im.length - 1].yoy : null, export_yoy: ex.length ? ex[ex.length - 1].yoy : null }];
  },
});

dash.calc('cpi_heat', {
  title: 'CPI inflation by division, y/y',
  description: 'SingStat published y/y, with 2024 basket weights per 10,000, for all items, food and its two parts, the 10 other divisions, all items less imputed rentals, all items less accommodation and MAS core, the calculated fuel CPI, and calculated goods and services CPI, from Jan 2026.',
  inputs: ['cpi_series', 'sg_cpi_series_weights'],
  fn: (cpi_series, sg_cpi_series_weights) => {
    const W = new Map(sg_cpi_series_weights.map((r) => [r.series, Number(r.weight)]));
    const ROWS = ['all', 'accommodation', 'imputed_rentals', 'actual_rentals', 'private_transport', 'motor_cars', 'less_imputed', 'less_accom', 'core',
      'food_ex_fbss', 'fuel', 'electricity', 'gas', 'petrol', 'other_fuels', 'ex_food_energy',
      'food', 'fbss', 'clothing', 'housing', 'household', 'health', 'transport', 'info_comm', 'recreation', 'education', 'misc', 'gs_goods', 'gs_services', 'services'];
    return cpi_series.filter((r) => ROWS.includes(r.series) && r.date >= '2026-01-01' && r.yoy != null)
      .map((r) => ({ date: r.date, series: r.series, name: r.label, yoy: r.yoy, order: ROWS.indexOf(r.series), weight: W.has(r.series) ? W.get(r.series) : null }));
  },
});

dash.calc('cpi_ctab', {
  title: 'Contributions to CPI y/y',
  description: 'Contributions (ppt) to CPI y/y of accommodation, private transport, MAS core, food excl. FBSS, energy and CPI less food and energy, with selected items; of food (with FBSS) and the other divisions; and of goods, services and MAS services; with 2024 basket weights per 10,000, from Jan 2026.',
  inputs: ['sg_cpi_contrib'],
  fn: (sg_cpi_contrib) => {
    const W = { all: 10000, core: 6438, exfe: 8973, food: 2042, food_x: 651, fbss_x: 1391, energy: 376, electricity: 179, gas: 19, petrol_e: 174, other_fuels: 4,
      accommodation: 2656, imputed_rentals: 2138, actual_rentals: 294, private_transport: 906, motor_cars: 459, petrol: 174,
      d_food: 2042, d_fbss: 1391, d_clothing: 165, d_housing: 2938, d_household: 547, d_health: 1008, d_transport: 1307, d_info_comm: 381,
      d_recreation: 595, d_education: 579, d_misc: 438, d_goods: 2532, d_services: 7468, d_mas_services: 3173 };
    const ROWS = ['all', 'accommodation', 'imputed_rentals', 'private_transport', 'motor_cars', 'core',
      'food_x', 'energy', 'electricity', 'petrol_e', 'exfe',
      'd_food', 'd_fbss', 'd_clothing', 'd_housing', 'd_household', 'd_health', 'd_transport', 'd_info_comm', 'd_recreation', 'd_education', 'd_misc',
      'd_goods', 'd_services', 'd_mas_services'];
    return sg_cpi_contrib.filter((r) => r.series.startsWith('tb_') && r.date >= '2026-01-01' && r.contrib_yoy != null && r.contrib_yoy !== '')
      .map((r) => { const k = r.series.slice(3); return { date: r.date, series: k, name: r.label, contrib: Number(r.contrib_yoy), order: ROWS.indexOf(k), weight: W[k] }; })
      .filter((r) => r.order >= 0);
  },
});

(() => {
  const J = window.JG;
  const { NAVY, BLUE, RED } = J.COL;
  const YELLOW = '#FFC000', GREEN = '#92D050', GREY = '#495057', LGREY = '#ADB5BD', DBLUE = '#1F4E79', MGREY = '#A6A6A6';
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const mLabel = (d) => (d ? MON[+d.slice(5, 7) - 1] + ' ' + d.slice(0, 4) : '');
  const one = (id) => { const D = dash.data(id); return D.status === 'ok' && D.data.length ? D.data[0] : null; };
  const failed = (st) => st === 'error' || st === 'connect' || st === 'declined';

  // national CPI rows by series: {series: {yoy: [{date, v}], index: [...], mom: [...]}}
  const CS = () => J.memo('sg_cpi', (d) => {
    const by = {};
    d.forEach((r) => {
      if (r.area !== 'national') return;
      const s = by[r.series] || (by[r.series] = { yoy: [], index: [], mom: [] });
      ['yoy', 'index', 'mom'].forEach((f) => { const v = J.num(r[f]); if (v != null) s[f].push({ date: r.date, v }); });
    });
    Object.values(by).forEach((s) => Object.values(s).forEach((a) => a.sort((x, y) => (x.date < y.date ? -1 : 1))));
    return by;
  });
  const PS = () => J.memo('sg_ppi', (d) => {
    const by = {};
    d.forEach((r) => { const v = J.num(r.yoy); if (v == null) return; (by[r.series] = by[r.series] || []).push({ date: r.date, v }); });
    Object.values(by).forEach((a) => a.sort((x, y) => (x.date < y.date ? -1 : 1)));
    return by;
  });
  const yoy = (c, k) => (c[k] ? c[k].yoy : []);

  // tiles, month line and takeaway: each figure is a drawing; the words are in index.html
  J.drawing('c-tile', (s) => { const a = one(s.dataset.source); s.classList.remove('dash-skeleton'); const v = a ? a[s.dataset.field] : null; s.textContent = v == null ? '—' : J.f1(v); });
  J.drawing('c-tk-m', (s) => { const a = one(s.dataset.source); s.textContent = a && a.date ? mLabel(a.date) : '—'; });
  J.drawing('c-month', (s) => {
    const L = one('cpi_latest'), P = one('ppi_latest');
    s.classList.remove('dash-skeleton');
    s.textContent = [L && L.date ? `${mLabel(L.date)} CPI` : '', P && P.date ? `${mLabel(P.date)} SMPPI` : ''].filter(Boolean).join(', ') || '—';
  });
  // MAS's forecasts for the year (mas_forecast, read from the latest MAS-MTI release): shown only when that release is for
  // one of the latest three CPI months, for the calendar year in which it was published
  const fc = () => {
    const L = one('cpi_latest'), F = dash.data('mas_forecast');
    if (!L || !L.date || F.status !== 'ok' || !F.data.length) return null;
    const fm = F.data[0].cpi_month;
    const gap = (+L.date.slice(0, 4) - +fm.slice(0, 4)) * 12 + (+L.date.slice(5, 7) - +fm.slice(5, 7));
    const year = String(+fm.slice(5, 7) === 12 ? +fm.slice(0, 4) + 1 : +fm.slice(0, 4));
    const get = (m) => (F.data.find((r) => r.year === year && r.measure === m) || {}).forecast;
    const headline = get('headline'), core = get('core');
    return gap >= 0 && gap <= 2 && headline && core ? { headline, core, year, url: F.data[0].release_url, month: mLabel(fm) } : null;
  };
  J.drawing('c-fc', (el) => { const f = fc(); el.textContent = f ? f[el.dataset.k] : '—'; });
  J.drawing('c-fc-link', (el) => {
    const f = fc(); el.replaceChildren();
    if (!f) { el.textContent = '—'; return; }
    if (/^https?:\/\//.test(f.url || '')) {
      const a = document.createElement('a'); a.href = f.url; a.target = '_blank'; a.rel = 'noopener'; a.style.color = 'inherit';
      a.textContent = `MAS–MTI, ${f.month} CPI release`; el.appendChild(a);
    } else el.textContent = `MAS–MTI, ${f.month} CPI release`;
  });
  dash.onData(() => {      // sentences the data rules out are hidden (not rewritten)
    const f = document.getElementById('cpi-tk-fc'), p = document.getElementById('cpi-tk-ppi'), P = one('ppi_latest');
    const hf = !fc(), hp = !(P && P.ppi_yoy != null);     // set only on change: a repeat set is a mutation
    if (f && f.hidden !== hf) f.hidden = hf;
    if (p && p.hidden !== hp) p.hidden = hp;
  });

  // Chart 1: SMPPI, DSPI and CPI, % y/y
  J.drawing('ppi-cpi-chart', () => {
    const c = CS(), p = PS(); if (!J.ready('ppi-cpi', c, p)) return;
    J.chart('ppi-cpi', { unit: '% y/y', zero: true, aria: 'SMPPI, DSPI and CPI, % y/y', series: [
      { key: 'ppi', name: 'SMPPI', color: BLUE, suf: '%', rows: p.ppi || [] },
      { key: 'dspi', name: 'DSPI', color: YELLOW, suf: '%', rows: p.dspi || [] },
      { key: 'cpi', name: 'CPI', color: RED, suf: '%', rows: yoy(c, 'all') }] });
  });
  // Chart 2: CPI and its measures, % y/y
  J.drawing('cpi-measures-chart', () => {
    const c = CS(); if (!J.ready('cpi-measures', c)) return;
    J.chart('cpi-measures', { unit: '% y/y', zero: true, aria: 'CPI, MAS core and other measures, % y/y', series: [
      { key: 'all', name: 'CPI', color: RED, suf: '%', rows: yoy(c, 'all') },
      { key: 'core', name: 'MAS core', color: GREEN, suf: '%', rows: yoy(c, 'core') },
      { key: 'exfe', name: 'CPI less food and energy', color: YELLOW, suf: '%', rows: yoy(c, 'ex_food_energy') },
      { key: 'limp', name: 'CPI less imputed rentals', color: BLUE, suf: '%', rows: yoy(c, 'less_imputed') }] });
  });
  // Chart 3: 3m/3m annualised from SingStat's seasonally adjusted indices (calculated), bars; CPI y/y as published, line
  const m3 = (lv) => {
    const out = [];
    for (let i = 5; i < lv.length; i++) {
      const a3 = (lv[i].v + lv[i - 1].v + lv[i - 2].v) / 3, b3 = (lv[i - 3].v + lv[i - 4].v + lv[i - 5].v) / 3;
      out.push({ date: lv[i].date, v: (Math.pow(a3 / b3, 4) - 1) * 100 });
    }
    return out;
  };
  const MNAME = { all_sa: 'CPI', less_imputed_sa: 'CPI less imputed rentals', private_transport_sa: 'Private transport' };
  J.seg('cpi-momentum', 'cpi-momentum');
  J.drawing('cpi-momentum-chart', () => {
    const c = CS(); if (!J.ready('cpi-momentum', c)) return;
    const k = J.state['cpi-momentum'];
    const idx = (s) => (c[s] ? c[s].index : []);
    const series = k === 'food'
      ? [{ key: 'fx', name: 'Food excl. FBSS, 3m/3m ann.', color: BLUE, suf: '%', rows: m3(idx('food_ex_fbss_sa')) },
        { key: 'fb', name: 'FBSS, 3m/3m ann.', color: RED, suf: '%', rows: m3(idx('fbss_sa')) }]
      : (k === 'all_sa' ? [{ key: 'yoy', name: 'CPI, y/y', color: RED, suf: '%', rows: yoy(c, 'all').filter((r) => r.date >= ((m3(idx(k))[0] || {}).date || '9999')) }] : [])
        .concat([{ key: 'm3', name: `${MNAME[k]}, 3m/3m ann., SA`, color: YELLOW, bar: true, suf: '%', rows: m3(idx(k)) }]);
    J.chart('cpi-momentum', { unit: '%', zero: true, aria: 'Consumer inflation momentum', series });
  });
  // Chart 4: goods and services CPI (calculated) and MAS services, % y/y
  J.drawing('gs-yoy-chart', () => {
    const c = CS(); if (!J.ready('gs-yoy', c)) return;
    J.chart('gs-yoy', { unit: '% y/y', zero: true, aria: 'Goods and services CPI, % y/y', series: [
      { key: 'g', name: 'Goods', color: RED, suf: '%', rows: yoy(c, 'gs_goods') },
      { key: 's', name: 'Services', color: BLUE, suf: '%', rows: yoy(c, 'gs_services') },
      { key: 'ms', name: 'MAS services', color: YELLOW, suf: '%', rows: yoy(c, 'services') }] });
  });
  // Chart 5: diffusion index
  J.drawing('cpi-diffusion-chart', () => {
    const d = J.memo('sg_cpi_diffusion', (rows) => {
      const s = { diffusion: [], share_rising: [], share_falling: [] };
      rows.slice().sort((a, b) => (a.date < b.date ? -1 : 1)).forEach((r) => Object.keys(s).forEach((k) => { const v = J.num(r[k]); if (v != null) s[k].push({ date: r.date, v }); }));
      return s;
    });
    if (!J.ready('cpi-diffusion', d)) return;
    J.chart('cpi-diffusion', { unit: '% of items', zero: true, aria: 'CPI diffusion index', series: [
      { key: 'd', name: 'Diffusion index', tip: 'Diffusion index (rising minus falling)', color: RED, rows: d.diffusion },
      { key: 'r', name: 'Rising', color: GREEN, rows: d.share_rising },
      { key: 'f', name: 'Falling', color: BLUE, rows: d.share_falling }] });
  });
  // Charts 6 and 7: contributions to CPI y/y and to MAS core y/y (calculated; see Methodology), stacked, with the y/y line
  const CT = () => J.memo('sg_cpi_contrib', (d) => {
    const by = {};
    d.forEach((r) => { const v = J.num(r.contrib_yoy); if (v == null) return; (by[r.series] = by[r.series] || []).push({ date: r.date, v }); });
    Object.values(by).forEach((a) => a.sort((x, y) => (x.date < y.date ? -1 : 1)));
    return by;
  });
  const contrib = (id, pre, line, parts) => J.drawing(`${id}-chart`, () => {
    const c = CT(); if (!J.ready(id, c)) return;
    const total = c[`${pre}all`] || [];
    J.chart(id, { unit: 'ppt', zero: true, aria: `Contributions to ${line}`, series: [{ key: 'all', name: line, color: RED, suf: '%', top: true, rows: total }]
      .concat(parts.slice().reverse().map(([k, n, col], i) => ({ key: k, name: n, color: col, bar: true, z: parts.length - i, dec: 2, suf: 'ppt', rows: c[`${pre}${k}`] || [] }))) });
  });
  // stacked from zero up, in the order listed
  contrib('cpi-contrib', '', 'CPI, y/y', [['core', 'MAS core', BLUE], ['accommodation', 'Accommodation', YELLOW], ['private_transport', 'Private transport', GREEN]]);
  contrib('core-contrib', 'core_', 'MAS core, y/y', [['services', 'Services', YELLOW], ['retail_goods', 'Retail and other goods', DBLUE], ['fbss', 'FBSS', GREEN],
    ['food_ex_fbss', 'Food ex-FBSS', MGREY], ['elec_gas', 'Electricity and gas', BLUE]]);
  // Chart 8: food and energy, % y/y
  J.seg('cpi-drivers', 'cpi-drivers');
  J.drawing('cpi-drivers-chart', () => {
    const c = CS(); if (!J.ready('cpi-drivers', c)) return;
    const s = J.state['cpi-drivers'] === 'energy'
      ? [{ key: 'el', name: 'Electricity', color: RED, suf: '%', rows: yoy(c, 'electricity') }, { key: 'pe', name: 'Petrol', color: BLUE, suf: '%', rows: yoy(c, 'petrol') }]
      : [{ key: 'fx', name: 'Food excl. FBSS', color: BLUE, suf: '%', rows: yoy(c, 'food_ex_fbss') }, { key: 'fb', name: 'FBSS', color: RED, suf: '%', rows: yoy(c, 'fbss') }];
    J.chart('cpi-drivers', { unit: '% y/y', zero: true, aria: 'Food and energy CPI, % y/y', series: s });
  });
  // Chart 9: services CPI, one series per tab, % y/y
  const SVC = { svc_health: 'Health', svc_land: 'Land transport', svc_air: 'Airfares', svc_other: 'Other services' };
  J.seg('cpi-svc', 'cpi-svc');
  J.drawing('cpi-svc-chart', () => {
    const c = CS(); if (!J.ready('cpi-svc', c)) return;
    const k = J.state['cpi-svc'];
    const s = k === 'rent'
      ? [{ key: 'ar', name: 'Actual rentals', color: BLUE, suf: '%', rows: yoy(c, 'svc_rent') }, { key: 'ir', name: 'Imputed rentals', color: RED, suf: '%', rows: yoy(c, 'svc_imputed') }]
      : [{ key: k, name: SVC[k] || k, color: BLUE, suf: '%', rows: yoy(c, k) }];
    J.chart('cpi-svc', { unit: '% y/y', zero: true, aria: 'Services CPI, % y/y', series: s });
  });

  // Chart 10: CPI by household income group, half-yearly (each point six months apart, so drawn here rather than on the
  // monthly frame, in the same style): SingStat's published y/y, January-June shown at June, July-December at December
  const HH = [['l20', 'Lowest 20%', BLUE], ['m60', 'Middle 60%', YELLOW], ['h20', 'Highest 20%', RED]];
  J.state.hhOff = J.state.hhOff || {};
  J.seg('cpi-hh', 'cpi-hh');
  J.drawing('cpi-hh-chart', (box) => {
    const all = J.memo('sg_cpi_hh', (d) => d.map((r) => ({ date: r.date, series: r.series, group: r.group, v: J.num(r.yoy) })).filter((r) => r.v != null));
    if (!J.ready('cpi-hh', all)) return;
    const k = J.state['cpi-hh'];
    const periods = Array.from(new Set(all.filter((r) => r.series === k).map((r) => r.date))).sort().map((date) => ({ date }));
    const win = J.slice(periods, 'cpi-hh');
    const off = J.state.hhOff;
    J.legend('cpi-hh', HH.map(([key, name, color]) => ({ key, name, color })), off, 'cpi-hh-chart');
    box.replaceChildren();
    if (!win.length) return;
    const d0 = win[0].date, d1 = win[win.length - 1].date;
    const ser = HH.filter(([key]) => !off[key]).map(([key, name, color]) => ({ key, name, color,
      rows: all.filter((r) => r.series === k && r.group === key && r.date >= d0 && r.date <= d1).sort((a, b) => (a.date < b.date ? -1 : 1)) }));
    const W = box.clientWidth, H = J.H(box, 340), m = { t: 28, r: 18, b: 26, l: 40 };
    if (W < 120) return;
    const INK = '#495057', t = (s) => new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, 1));
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('class', 'ad-chart').attr('role', 'img').attr('aria-label', 'CPI by household income group, % y/y');
    const vs = ser.flatMap((s) => s.rows.map((r) => r.v)).concat([0]);
    const y = d3.scaleLinear([d3.min(vs), d3.max(vs)], [H - m.b, m.t]).nice(6), ticks = y.ticks(6);
    svg.append('g').selectAll('line').data(ticks).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y).attr('y2', y).attr('stroke', 'var(--ad-grid)');
    if (y.domain()[0] < 0) svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(0)).attr('y2', y(0)).attr('stroke', INK);
    const ya = svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).tickValues(ticks).tickSize(0).tickPadding(8).tickFormat(d3.format('.0f')));
    ya.attr('font-size', null).attr('font-family', null); ya.select('.domain').attr('stroke', INK);
    svg.append('text').attr('x', 0).attr('y', m.t - 14).text('% y/y');
    const x = d3.scaleUtc([t(d0), t(d1)], [m.l, W - m.r]);
    const xa = svg.append('g').attr('transform', `translate(0,${H - m.b})`);
    xa.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('stroke', INK);
    const y0 = +d0.slice(0, 4) + 1, y1 = +d1.slice(0, 4);
    const pxYear = (W - m.l - m.r) / Math.max(1, (t(d1) - t(d0)) / (365.25 * 864e5)), every = [1, 2, 5, 10].find((q) => q * pxYear >= 40) || 10;
    xa.append('line').attr('x1', m.l).attr('x2', m.l).attr('y2', 5).attr('stroke', INK);
    xa.append('text').attr('x', m.l).attr('y', 17).attr('text-anchor', 'middle').text(`${d0.slice(5, 7) === '06' ? '1H' : '2H'} ${d0.slice(2, 4)}`);
    d3.range(y0, y1 + 1).forEach((yy) => {
      const p = x(new Date(Date.UTC(yy, 0, 1))), major = (yy - y0) % every === 0 && p - m.l >= 40;
      xa.append('line').attr('x1', p).attr('x2', p).attr('y2', major ? 5 : 2.5).attr('stroke', INK);
      if (major) xa.append('text').attr('x', p).attr('y', 17).attr('text-anchor', 'middle').text(yy);
    });
    ser.slice().reverse().forEach((s) => {
      svg.append('path').attr('d', d3.line().x((r) => x(t(r.date))).y((r) => y(r.v))(s.rows)).attr('fill', 'none').attr('stroke', s.color).attr('stroke-width', 2).attr('stroke-linejoin', 'round');
      svg.append('g').selectAll('circle').data(s.rows).join('circle').attr('cx', (r) => x(t(r.date))).attr('cy', (r) => y(r.v)).attr('r', 2.5).attr('fill', s.color);
    });
    svg.selectAll('text').style('fill', INK).style('font-size', 'var(--cds-font-size-caption)').style('font-family', 'Arial, var(--font-anthropic-sans), sans-serif');
    const card = document.getElementById('cpi-hh'), tip = J.tip(card);
    const rule = svg.append('line').attr('y1', m.t).attr('y2', H - m.b).attr('stroke', INK).attr('stroke-dasharray', '3 3').attr('display', 'none');
    const dates = win.map((w) => w.date);
    svg.append('rect').attr('x', m.l).attr('width', W - m.l - m.r).attr('height', H).attr('fill', 'transparent')
      .on('mousemove', (ev) => {
        const [mx, my] = d3.pointer(ev);
        const kd = dates.reduce((a, b) => (Math.abs(x(t(b)) - mx) < Math.abs(x(t(a)) - mx) ? b : a));
        const hit = ser.map((s) => ({ s, r: s.rows.find((r) => r.date === kd) })).filter((h) => h.r).sort((a, b) => Math.abs(y(a.r.v) - my) - Math.abs(y(b.r.v) - my))[0];
        if (!hit) { tip.style.display = 'none'; return; }
        rule.attr('display', null).attr('x1', x(t(kd))).attr('x2', x(t(kd)));
        const cr = card.getBoundingClientRect();
        J.showTip(card, tip, `${kd.slice(5, 7) === '06' ? '1H' : '2H'} ${kd.slice(0, 4)}`, [[hit.s.color, `${hit.s.name}: `, J.f1(hit.r.v) + '%']], ev.clientX - cr.left, ev.clientY - cr.top);
      })
      .on('mouseleave', () => { rule.attr('display', 'none'); tip.style.display = 'none'; });
  });

  // Table 3: biggest contributors. Rows (five up, five down) are in index.html; this fills the item names and figures.
  J.seg('cpi-movers', 'cpi-movers');
  const moversSeg = document.getElementById('cpi-movers-seg');
  if (moversSeg) moversSeg.addEventListener('click', () => { dash.draw('cpi-movers-table'); dash.draw('c-mov-n'); });
  J.drawing('c-mov-n', (el) => { el.textContent = J.state['cpi-movers'] === '6' ? '6' : '3'; });
  J.drawing('c-mov-m', (el) => { const D = dash.data('cpi_movers'); el.textContent = D.status === 'ok' && D.data.length ? mLabel(D.data[0].date) : '—'; });
  J.drawing('cpi-movers-table', () => {
    const tbl = document.getElementById('cpi-movers-table'); if (!tbl) return;
    const D = dash.data('cpi_movers'), k = J.state['cpi-movers'] === '6' ? 'avg6' : 'avg3';
    const rows = D.status === 'ok' ? D.data.filter((r) => r[k] != null) : [];
    const up = rows.slice().sort((a, b) => b[k] - a[k] || b.yoy - a.yoy), down = rows.slice().sort((a, b) => a[k] - b[k] || a.yoy - b.yoy);
    tbl.querySelectorAll('tbody tr[data-k]').forEach((tr) => {
      const m = tr.dataset.k.match(/^(up|down)(\d+)$/); const r = m ? (m[1] === 'up' ? up : down)[+m[2]] : null;
      tr.querySelectorAll('td[data-c]').forEach((td) => {
        const c = td.dataset.c, v = r ? (c === 'avg' ? r[k] : r[c]) : null;
        td.textContent = v == null ? '' : c === 'name' ? v : c === 'weight' ? String(Math.round(v)) : c === 'avg' ? d3.format('.2f')(v) : J.f1(v);
        td.classList.toggle('neg', typeof v === 'number' && v < 0 && c !== 'weight');
      });
    });
  });

  // Tables 1 and 2: heat tables by month (the table is the drawing: rows follow the data), each row coloured on its own
  // range (green low, yellow middle, red high); a row with parts opens and closes them
  const STOPS = [[0, [99, 190, 123]], [0.5, [255, 235, 132]], [1, [248, 105, 107]]];
  const color = (t) => { const i = t > 0.5 ? 1 : 0; const [t0, c0] = STOPS[i], [t1, c1] = STOPS[i + 1], f = (t - t0) / (t1 - t0); return `rgb(${c0.map((c, q) => Math.round(c + (c1[q] - c) * f)).join(',')})`; };
  const heatRO = {};
  function heatScroll(id, sk) {
    const tbl = document.getElementById(id), wrap = tbl && tbl.closest('.jg-tablewrap');
    if (!wrap) return;
    const bw = wrap.nextElementSibling;      // the scroll bar is in the HTML, under the table's box; its listeners are added once
    if (!bw || !bw.classList.contains('heat-barwrap')) return;
    const track = bw.querySelector('.heat-track'), thumb = bw.querySelector('.heat-thumb');
    const place = () => { const m = wrap.scrollWidth - wrap.clientWidth, r = track.clientWidth - thumb.offsetWidth; thumb.style.transform = `translateX(${m > 0 ? (wrap.scrollLeft / m) * r : 0}px)`; };
    if (!bw._bound) {
      bw._bound = true;
      const max = () => wrap.scrollWidth - wrap.clientWidth, room = () => track.clientWidth - thumb.offsetWidth;
      let drag = null;
      const touched = () => { J.state[sk] = true; };
      ['wheel', 'touchstart', 'keydown'].forEach((ev) => wrap.addEventListener(ev, touched, { passive: true }));
      thumb.addEventListener('pointerdown', (e) => { touched(); drag = { x: e.clientX, s: wrap.scrollLeft }; thumb.setPointerCapture(e.pointerId); e.preventDefault(); });
      thumb.addEventListener('pointermove', (e) => { if (!drag || room() <= 0) return; wrap.scrollLeft = drag.s + (e.clientX - drag.x) * max() / room(); });
      thumb.addEventListener('pointerup', () => { drag = null; });
      thumb.addEventListener('pointercancel', () => { drag = null; });
      track.addEventListener('pointerdown', (e) => {
        if (e.target !== track) return;
        touched(); const r = track.getBoundingClientRect();
        wrap.scrollLeft = ((e.clientX - r.left - thumb.offsetWidth / 2) / Math.max(1, room())) * max();
      });
      wrap.addEventListener('scroll', place);
    }
    const fit = () => {
      const row = tbl.tHead && tbl.tHead.rows[0];
      if (!row || row.cells.length < 3) return;
      const w1 = row.cells[0].getBoundingClientRect().width, w2 = row.cells[1].getBoundingClientRect().width;
      tbl.style.setProperty('--heat-c1', `${w1}px`);
      const fixed = w1 + w2, view = wrap.clientWidth - fixed, full = wrap.scrollWidth - fixed;
      track.style.marginLeft = `${fixed}px`;
      track.hidden = wrap.scrollWidth - wrap.clientWidth <= 1;
      thumb.style.width = `${Math.max(24, (view / Math.max(1, full)) * track.clientWidth)}px`;
      if (!J.state[sk]) {      // start at the latest months, with the first visible month column whole
        tbl.style.marginRight = '0px';
        wrap.scrollLeft = wrap.scrollWidth;
        const first = Array.from(row.cells).slice(2).find((cell) => cell.offsetLeft - fixed >= wrap.scrollLeft - 1);
        if (first && first.offsetLeft - fixed > wrap.scrollLeft + 0.5) { tbl.style.marginRight = `${first.offsetLeft - fixed - wrap.scrollLeft}px`; wrap.scrollLeft = first.offsetLeft - fixed; }
      }
      place();
    };
    fit();
    if (!heatRO[id] && window.ResizeObserver) { heatRO[id] = new ResizeObserver(() => fit()); heatRO[id].observe(wrap); }
  }
  function heatTable(o) {
    const tbl = document.getElementById(o.id);
    const D = dash.data(o.calc);
    if (failed(D.status)) { tbl.replaceChildren(); return; }
    if (D.status !== 'ok') { tbl.replaceChildren(); return; }
    const dates = Array.from(new Set(D.data.map((r) => r.date))).sort();
    const first = new Map(); D.data.forEach((r) => { if (!first.has(r.series)) first.set(r.series, r); });
    const keys = Array.from(first.keys()).sort((p, q) => first.get(p).order - first.get(q).order);
    const val = new Map(D.data.map((r) => [`${r.series}|${r.date}`, r]));
    const PARENT = {}; Object.entries(o.children).forEach(([p, cs]) => cs.forEach((c) => { PARENT[c] = p; }));
    const OPEN = (J.state[o.open] = J.state[o.open] || {});
    tbl.replaceChildren();
    const head = tbl.createTHead().insertRow();
    ['', 'Weight'].concat(dates.map((d) => `${MON[+d.slice(5, 7) - 1]} ${d.slice(2, 4)}`)).forEach((t) => { const th = document.createElement('th'); th.textContent = t; head.appendChild(th); });
    const tb = tbl.createTBody();
    keys.forEach((k) => {
      if (o.spacers.includes(k)) { const sp = tb.insertRow(); sp.className = 'spacer'; sp.insertCell().colSpan = dates.length + 2; }
      const tr = tb.insertRow(), r0 = first.get(k), label = (o.names && o.names[k]) || r0.name;
      const nc = tr.insertCell();
      if (o.children[k]) {
        const open = !!OPEN[k];
        const b = document.createElement('button'); b.type = 'button'; b.className = 'heat-tog'; b.setAttribute('aria-expanded', String(open));
        const ar = document.createElement('span'); ar.className = 'heat-arrow'; ar.textContent = open ? '▾' : '▸';
        b.append(document.createTextNode(label + ' '), ar);
        b.addEventListener('click', () => { OPEN[k] = !OPEN[k]; dash.draw(o.id); });
        nc.appendChild(b);
      } else nc.textContent = label;
      if (PARENT[k] && !OPEN[PARENT[k]]) tr.hidden = true;
      if (o.lead.includes(k)) tr.className = 'lead';
      if (o.sub(k, PARENT)) tr.className = 'sub';
      const wc = tr.insertCell(); wc.className = 'wt'; wc.textContent = r0.weight == null ? '' : d3.format('.1f')(r0.weight / 100);
      const vs = dates.map((d) => (val.get(`${k}|${d}`) || {})[o.field]).filter((v) => v != null), lo = Math.min(...vs), hi = Math.max(...vs);
      dates.forEach((d) => {
        const td = tr.insertCell(), r = val.get(`${k}|${d}`);
        if (!r || r[o.field] == null) return;
        const s = o.fmt(r[o.field]); td.textContent = /^-0\.0+$/.test(s) ? s.slice(1) : s;
        td.className = 'heat';
        if (!o.colour(k, PARENT)) return;
        td.style.background = color(hi > lo ? (r[o.field] - lo) / (hi - lo) : 0.5);
        td.style.color = '#1a1a1a';
      });
    });
    heatScroll(o.id, o.scrolled);
  }
  J.drawing('cpi-heat-table', () => heatTable({ id: 'cpi-heat-table', calc: 'cpi_heat', field: 'yoy', fmt: (v) => J.f1(v), scrolled: 'heatScrolled', open: 'heatOpen',
    names: { all: 'CPI', less_imputed: 'CPI less imputed rentals for housing', less_accom: 'CPI less accommodation', core: 'MAS core', fuel: 'Energy', ex_food_energy: 'CPI less food and energy',
      other_fuels: 'Other fuel and lubricants', food_ex_fbss: 'Food excl. FBSS', fbss: 'FBSS', gs_goods: 'Goods', gs_services: 'Services', services: 'MAS services' },
    children: { fuel: ['electricity', 'gas', 'petrol', 'other_fuels'], accommodation: ['imputed_rentals', 'actual_rentals'], private_transport: ['motor_cars'] },
    spacers: ['food', 'gs_goods'],
    lead: ['all', 'less_imputed', 'less_accom', 'accommodation', 'private_transport', 'core', 'ex_food_energy', 'food_ex_fbss', 'fuel'],
    sub: (k) => ['fbss', 'electricity', 'gas', 'petrol', 'other_fuels', 'imputed_rentals', 'actual_rentals', 'motor_cars'].includes(k),
    colour: () => true }));
  // contributions: only the divisions block is coloured
  const block = (k) => (['d_goods', 'd_services', 'd_mas_services'].includes(k) ? 'gs' : k.startsWith('d_') ? 'div' : 'top');
  J.drawing('cpi-ctab-table', () => heatTable({ id: 'cpi-ctab-table', calc: 'cpi_ctab', field: 'contrib', fmt: (v) => d3.format('.2f')(v), scrolled: 'ctabScrolled', open: 'ctabOpen',
    children: { energy: ['electricity', 'petrol_e'], accommodation: ['imputed_rentals'], private_transport: ['motor_cars'] },
    spacers: ['d_food', 'd_goods'],
    lead: ['all', 'core', 'accommodation', 'private_transport', 'food_x', 'energy', 'exfe'],
    sub: (k, P) => !!P[k] || k === 'd_fbss',
    colour: (k, P) => !['all', 'core', 'exfe'].includes(k) && block(P[k] || k) === 'div' }));
})();

// Financial tab: Singapore dollar per US$ (BIS bilateral exchange rates WS_XRU, from national sources), daily, as
// published. Daily points, so drawn here rather than on the monthly house frame, in the same style.
(() => {
  const J = window.JG;
  const INK = '#495057', RED = '#BD1B21';
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dt = (s) => new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10) || 1));
  const dLabel = (s) => `${+s.slice(8, 10)} ${MON[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}`;
  J.drawing('fx-daily-chart', (box) => {
    const all = J.memo('sg_fx_daily', (d) => d.map((r) => ({ date: String(r.date).slice(0, 10), v: Number(r.rate) })).filter((r) => r.v > 0 && r.date).sort((a, b) => (a.date < b.date ? -1 : 1)));
    if (!J.ready('fx-daily', all)) return;
    const rows = J.slice(all, 'fx-daily');
    box.replaceChildren();
    if (!rows.length) return;
    rows.forEach((r) => { r.t = dt(r.date); });
    const W = box.clientWidth, H = J.H(box, 340), m = { t: 28, r: 18, b: 26, l: 40 };
    if (W < 120) return;
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('class', 'ad-chart').attr('role', 'img').attr('aria-label', 'Singapore dollar per US dollar, daily');
    const y = d3.scaleLinear([d3.min(rows, (r) => r.v), d3.max(rows, (r) => r.v)], [H - m.b, m.t]).nice(6), ticks = y.ticks(6);
    const fmt = d3.format((ticks[1] - ticks[0]) < 0.095 ? '.2f' : (ticks[1] - ticks[0]) < 1 ? '.1f' : ',.0f');
    svg.append('g').selectAll('line').data(ticks).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y).attr('y2', y).attr('stroke', 'var(--ad-grid)');
    const ya = svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).tickValues(ticks).tickSize(0).tickPadding(8).tickFormat(fmt));
    ya.attr('font-size', null).attr('font-family', null); ya.select('.domain').attr('stroke', INK);
    svg.append('text').attr('x', 0).attr('y', m.t - 14).text('S$ per US$');
    const x = d3.scaleUtc([rows[0].t, rows[rows.length - 1].t], [m.l, W - m.r]);
    const y0 = rows[0].t.getUTCFullYear() + (rows[0].date.slice(5) === '01-01' ? 0 : 1), y1 = rows[rows.length - 1].t.getUTCFullYear();
    const pxYear = (W - m.l - m.r) / Math.max(1, (rows[rows.length - 1].t - rows[0].t) / (365.25 * 864e5));
    const every = [1, 2, 5, 10].find((k) => k * pxYear >= 40) || 10;
    const xa = svg.append('g').attr('transform', `translate(0,${H - m.b})`);
    xa.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('stroke', INK);
    if (rows[0].date.slice(5) !== '01-01') {
      xa.append('line').attr('x1', m.l).attr('x2', m.l).attr('y2', 5).attr('stroke', INK);
      xa.append('text').attr('x', m.l).attr('y', 17).attr('text-anchor', 'middle').text(`${MON[+rows[0].date.slice(5, 7) - 1]} ${rows[0].date.slice(2, 4)}`);
    }
    d3.range(y0, y1 + 1).forEach((yy) => {
      const p = x(new Date(Date.UTC(yy, 0, 1))), major = (yy - y0) % every === 0 && !(rows[0].date.slice(5) !== '01-01' && p - m.l < 40);
      xa.append('line').attr('x1', p).attr('x2', p).attr('y2', major ? 5 : 2.5).attr('stroke', INK);
      if (major) xa.append('text').attr('x', p).attr('y', 17).attr('text-anchor', 'middle').text(yy);
    });
    svg.append('path').attr('d', d3.line().x((r) => x(r.t)).y((r) => y(r.v))(rows)).attr('fill', 'none').attr('stroke', RED).attr('stroke-width', 1.5).attr('stroke-linejoin', 'round');
    svg.selectAll('text').style('fill', INK).style('font-size', 'var(--cds-font-size-caption)').style('font-family', 'Arial, var(--font-anthropic-sans), sans-serif');
    const card = document.getElementById('fx-daily'), tip = J.tip(card);
    const rule = svg.append('line').attr('y1', m.t).attr('y2', H - m.b).attr('stroke', INK).attr('stroke-dasharray', '3 3').attr('display', 'none');
    const dot = svg.append('circle').attr('r', 2.5).attr('fill', RED).attr('display', 'none');
    const bis = d3.bisector((r) => r.t).center;
    svg.append('rect').attr('x', m.l).attr('width', W - m.l - m.r).attr('height', H).attr('fill', 'transparent')
      .on('mousemove', (ev) => {
        const r = rows[bis(rows, x.invert(d3.pointer(ev)[0]))]; if (!r) return;
        rule.attr('display', null).attr('x1', x(r.t)).attr('x2', x(r.t)); dot.attr('display', null).attr('cx', x(r.t)).attr('cy', y(r.v));
        const cr = card.getBoundingClientRect();
        J.showTip(card, tip, dLabel(r.date), [[RED, 'S$ per US$: ', d3.format('.4f')(r.v)]], ev.clientX - cr.left, ev.clientY - cr.top);
      })
      .on('mouseleave', () => { rule.attr('display', 'none'); dot.attr('display', 'none'); tip.style.display = 'none'; });
  });
})();

// Inflation & monetary policy tab, Chart 12: S$NEER and the MAS policy band (ESTIMATES, her request and approval
// 15 Dec 2026). The daily S$NEER (dataset sg_neer, neer_d) is estimated from a 14-currency basket benchmarked to MAS's
// published weekly index; the band is built here from settings.js 'c-neer' (MAS's decisions with assumed slopes, a
// +/- width, and re-centrings at the estimated S$NEER of the day). Daily points, so drawn here like the FX chart.
(() => {
  const J = window.JG;
  const INK = '#495057', RED = '#BD1B21', GREY = '#ADB5BD';
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dt = (s) => new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10) || 1));
  const dLabel = (s) => `${+s.slice(8, 10)} ${MON[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}`;
  const NEER = () => J.memo('sg_neer', (d) => {
    const o = { d: [], w: [], wts: [], r2: null };
    d.forEach((r) => {
      const v = Number(r.value), s = r.series, date = String(r.date).slice(0, 10);
      if (!isFinite(v)) return;
      if (s === 'neer_d') o.d.push({ date, v });
      else if (s === 'neer_w') o.w.push({ date, v });
      else if (s.startsWith('w_')) o.wts.push([s.slice(2), v]);
      else if (s === 'fit_r2') o.r2 = v;
    });
    o.d.sort((a, b) => (a.date < b.date ? -1 : 1)); o.wts.sort((a, b) => b[1] - a[1]);
    return o;
  });
  // band on every day: the mid-point grows at the slope in force (compounded over calendar days), re-set on re-centring
  function band(days) {
    const dec = (J.setting('c-neer', 'decisions', []) || []).slice().sort((a, b) => (a.date < b.date ? -1 : 1));
    const wid = +J.setting('c-neer', 'width', 2) / 100;
    let mid = null, slope = 0, prev = null, i = 0;
    return days.map((r) => {
      const t = dt(r.date);
      if (mid != null) mid *= (1 + slope / 100) ** ((t - prev) / (365 * 864e5));
      while (i < dec.length && dec[i].date <= r.date) { if (dec[i].slope != null) slope = +dec[i].slope; if (dec[i].recentre) mid = r.v; i += 1; }
      prev = t;
      return { ...r, t, mid, hi: mid == null ? null : mid * (1 + wid), lo: mid == null ? null : mid * (1 - wid), slope };
    });
  }
  // the same weights on the Methodology tab, drawn there so they show without opening the chart's tab
  J.drawing('neer-w-m', (el) => {
    const N = NEER();
    if (!J.ready('c-neer', N)) return;
    const t = N.wts.length ? `${N.wts.map(([k, v]) => `${k} ${d3.format('.1f')(v)}`).join(', ')} (%; fit R\u00b2 ${N.r2})` : '';
    if (el.textContent !== t) el.textContent = t;
  });
  J.drawing('c-neer-chart', (box) => {
    const N = NEER();
    if (!J.ready('c-neer', N)) return;
    const rows = J.slice(band(N.d), 'c-neer');
    // the latest estimated weights and fit, into the chart note
    document.querySelectorAll('[data-c="neer-w"]').forEach((c) => {
      const t = N.wts.length ? `${N.wts.map(([k, v]) => `${k} ${d3.format('.1f')(v)}`).join(', ')} (%; fit R\u00b2 ${N.r2})` : '';
      if (c.textContent !== t) c.textContent = t;
    });
    box.replaceChildren();
    if (!rows.length) return;
    const W = box.clientWidth, H = J.H(box, 340), m = { t: 28, r: 18, b: 26, l: 40 };
    if (W < 120) return;
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('class', 'ad-chart').attr('role', 'img').attr('aria-label', 'Singapore dollar NEER and estimated MAS policy band, daily');
    const vals = rows.flatMap((r) => [r.v, r.hi, r.lo]).filter((v) => v != null);
    const y = d3.scaleLinear([d3.min(vals), d3.max(vals)], [H - m.b, m.t]).nice(6), ticks = y.ticks(6);
    svg.append('g').selectAll('line').data(ticks).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y).attr('y2', y).attr('stroke', 'var(--ad-grid)');
    const ya = svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).tickValues(ticks).tickSize(0).tickPadding(8).tickFormat(d3.format(',.0f')));
    ya.attr('font-size', null).attr('font-family', null); ya.select('.domain').attr('stroke', INK);
    svg.append('text').attr('x', 0).attr('y', m.t - 14).text('Index, 8 Jan 1999 = 100');
    const x = d3.scaleUtc([rows[0].t, rows[rows.length - 1].t], [m.l, W - m.r]);
    const y0 = rows[0].t.getUTCFullYear() + (rows[0].date.slice(5) <= '01-05' ? 0 : 1), y1 = rows[rows.length - 1].t.getUTCFullYear();
    const pxYear = (W - m.l - m.r) / Math.max(1, (rows[rows.length - 1].t - rows[0].t) / (365.25 * 864e5));
    const every = [1, 2, 5, 10].find((k) => k * pxYear >= 40) || 10;
    const xa = svg.append('g').attr('transform', `translate(0,${H - m.b})`);
    xa.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('stroke', INK);
    if (rows[0].date.slice(5) > '01-05') {
      xa.append('line').attr('x1', m.l).attr('x2', m.l).attr('y2', 5).attr('stroke', INK);
      xa.append('text').attr('x', m.l).attr('y', 17).attr('text-anchor', 'middle').text(`${MON[+rows[0].date.slice(5, 7) - 1]} ${rows[0].date.slice(2, 4)}`);
    }
    d3.range(y0, y1 + 1).forEach((yy) => {
      const p = x(new Date(Date.UTC(yy, 0, 1))), major = (yy - y0) % every === 0 && !(rows[0].date.slice(5) > '01-05' && p - m.l < 40);
      if (p < m.l - 0.5) return;
      xa.append('line').attr('x1', p).attr('x2', p).attr('y2', major ? 5 : 2.5).attr('stroke', INK);
      if (major) xa.append('text').attr('x', p).attr('y', 17).attr('text-anchor', 'middle').text(yy);
    });
    const ln = (k) => d3.line().defined((r) => r[k] != null).x((r) => x(r.t)).y((r) => y(r[k]));
    // a re-centring breaks the band lines (a vertical step, as in the banks' charts)
    [['hi', INK, 1.5], ['lo', INK, 1.5], ['mid', GREY, 1.5]].forEach(([k, c, w]) => svg.append('path').attr('d', ln(k)(rows)).attr('fill', 'none').attr('stroke', c).attr('stroke-width', w));
    svg.append('path').attr('d', ln('v')(rows)).attr('fill', 'none').attr('stroke', RED).attr('stroke-width', 1.5).attr('stroke-linejoin', 'round');
    svg.selectAll('text').style('fill', INK).style('font-size', 'var(--cds-font-size-caption)').style('font-family', 'Arial, var(--font-anthropic-sans), sans-serif');
    const card = document.getElementById('c-neer'), tip = J.tip(card);
    const rule = svg.append('line').attr('y1', m.t).attr('y2', H - m.b).attr('stroke', INK).attr('stroke-dasharray', '3 3').attr('display', 'none');
    const dot = svg.append('circle').attr('r', 2.5).attr('fill', RED).attr('display', 'none');
    const bis = d3.bisector((r) => r.t).center, f2 = d3.format('.2f');
    svg.append('rect').attr('x', m.l).attr('width', W - m.l - m.r).attr('height', H).attr('fill', 'transparent')
      .on('mousemove', (ev) => {
        const r = rows[bis(rows, x.invert(d3.pointer(ev)[0]))]; if (!r) return;
        rule.attr('display', null).attr('x1', x(r.t)).attr('x2', x(r.t)); dot.attr('display', null).attr('cx', x(r.t)).attr('cy', y(r.v));
        const lines = [[RED, 'S$NEER (estimated): ', f2(r.v)]];
        if (r.mid != null) {
          lines.push([GREY, 'Band mid-point: ', f2(r.mid)], [INK, 'Band: ', `${f2(r.lo)} to ${f2(r.hi)}`],
            [null, 'Above mid-point: ', `${d3.format('+.2f')((r.v / r.mid - 1) * 100)}%`], [null, 'Slope assumed: ', `${r.slope}% a year`]);
        }
        const cr = card.getBoundingClientRect();
        J.showTip(card, tip, dLabel(r.date), lines, ev.clientX - cr.left, ev.clientY - cr.top);
      })
      .on('mouseleave', () => { rule.attr('display', 'none'); dot.attr('display', 'none'); tip.style.display = 'none'; });
  });
})();
