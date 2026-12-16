// Malaysia Labour & income tab: DOSM Labour Force Survey, formal-sector wages, Salaries and Wages Survey and labour
// productivity (my_labour_dosm in AsiaDecoded/asia-vitals).
//   my_labour_m: monthly LFS (and SA), employment by status, unemployed by duration, youth unemployment, formal-sector
//                median wage. my_labour_q: quarterly LFS, underemployment, productivity (level and y/y as published).
//   my_labour_a: annual LFS from 1982, median and mean monthly wages and real wages (2010 prices) from 2010, productivity.
// Calculated here (to be approved by Pri): employment and wage growth (% y/y, from the published levels) and real median
// wage growth (from DOSM's real median wage, 2010 prices). Everything else is as DOSM (and, for household debt, the BIS)
// publishes it. my_hh_income: HIES household income, survey years. my_hhdebt: BIS total credit to households.
// Chart settings (opening window, opening view) are in settings.js; titles and labels in index.html.

(() => {
  const J = window.JG;
  const { NAVY, BLUE, RED } = J.COL;
  const YELLOW = '#FFC000', GREEN = '#92D050', GREY = '#495057', LGREY = '#ADB5BD';
  const n = (v) => (v === '' || v == null ? null : Number(v));
  const back = (d) => `${+d.slice(0, 4) - 1}${d.slice(4)}`;

  ['l-ur', 'l-emp', 'l-ejw', 'l-pw', 'l-slack', 'l-sex', 'l-hhinc', 'l-hdebt'].forEach((c) => J.seg(c, c));

  // data, rebuilt only when a dataset changes: rows sorted by date, numbers read
  const read = (d) => d.map((r) => { const o = { date: r.date }; Object.keys(r).forEach((k) => { if (k !== 'date') o[k] = n(r[k]); }); return o; })
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  const M = () => J.memo('my_labour_m', read);
  const Q = () => J.memo('my_labour_q', read);
  const A = () => J.memo('my_labour_a', read);
  const H = () => J.memo('my_hh_income', read);
  const D = () => J.memo('my_hhdebt', read);
  const s = (rows, f, k = 1) => rows.filter((r) => r[f] != null).map((r) => ({ date: r.date, v: r[f] * k }));
  // % change on a year earlier, from the levels (calculated)
  const yoy = (rows, f) => {
    const by = new Map(rows.map((r) => [r.date, r[f]]));
    return rows.filter((r) => r[f] != null && by.get(back(r.date))).map((r) => ({ date: r.date, v: (r[f] / by.get(back(r.date)) - 1) * 100 }));
  };
  const views = (card, v, annual) => { J.state.annual[card] = annual; J.startOver[card] = J.setting(card, `start${v}`, J.setting(card, 'start', null)); };

  // Row 1, left: unemployment rate. Monthly: seasonally adjusted and not, and youth (15-24, 15-30; not seasonally
  // adjusted, from 2016); quarterly; annual from 1982 (as published).
  J.drawing('l-ur-chart', () => {
    const v = J.state['l-ur'];
    views('l-ur', v, v === 'A');
    if (v === 'A') {
      const a = A(); if (!J.ready('l-ur', a)) return;
      J.chart('l-ur', { unit: '%', a: true, zero: true, aria: 'Unemployment rate, annual', series: [
        { key: 'ur', name: 'Unemployment rate', color: NAVY, suf: '%', rows: s(a, 'u_rate') }] });
      return;
    }
    if (v === 'Q') {
      const q = Q(); if (!J.ready('l-ur', q)) return;
      J.chart('l-ur', { unit: '%', q: true, zero: true, aria: 'Unemployment rate, quarterly', series: [
        { key: 'ur', name: 'Unemployment rate', color: NAVY, suf: '%', rows: s(q, 'u_rate') }] });
      return;
    }
    const m = M(); if (!J.ready('l-ur', m)) return;
    J.chart('l-ur', { unit: '%', zero: true, aria: 'Unemployment rate, monthly', series: [
      { key: 'sa', name: 'All ages, seasonally adjusted', color: NAVY, suf: '%', rows: s(m, 'sa_u_rate') },
      { key: 'nsa', name: 'All ages', color: LGREY, suf: '%', rows: s(m, 'u_rate') },
      { key: 'y24', name: 'Aged 15–24', color: RED, suf: '%', rows: s(m, 'u_rate_15_24') },
      { key: 'y30', name: 'Aged 15–30', color: YELLOW, suf: '%', rows: s(m, 'u_rate_15_30') }] });
  });

  // Row 1, right: employment. Monthly: employed persons by status, stacked (from 2016). Annual: employed and labour force
  // from 1982. Million persons (DOSM's thousands / 1,000).
  J.drawing('l-emp-chart', () => {
    const v = J.state['l-emp'];
    views('l-emp', v, v === 'A');
    if (v === 'A') {
      const a = A(); if (!J.ready('l-emp', a)) return;
      J.chart('l-emp', { unit: 'Million persons', a: true, aria: 'Employed and labour force, annual', series: [
        { key: 'lf', name: 'Labour force', color: BLUE, dec: 2, rows: s(a, 'lf', 1e-3) },
        { key: 'emp', name: 'Employed', color: NAVY, dec: 2, rows: s(a, 'lf_employed', 1e-3) }] });
      return;
    }
    const m = M(); if (!J.ready('l-emp', m)) return;
    J.chart('l-emp', { unit: 'Million persons', zero: true, aria: 'Employed persons by status in employment, monthly', series: [
      { key: 'ee', name: 'Employees', color: NAVY, bar: true, dec: 2, rows: s(m, 'emp_employee', 1e-3) },
      { key: 'oa', name: 'Own-account workers', color: BLUE, bar: true, dec: 2, rows: s(m, 'emp_own_account', 1e-3) },
      { key: 'er', name: 'Employers', color: YELLOW, bar: true, dec: 2, rows: s(m, 'emp_employer', 1e-3) },
      { key: 'uf', name: 'Unpaid family workers', color: LGREY, bar: true, dec: 2, rows: s(m, 'emp_unpaid_family', 1e-3) }] });
  });

  // Row 2, left: employment and wage growth, % y/y (calculated from the levels). Monthly: LFS employed (not seasonally
  // adjusted) and the formal-sector median monthly wage (from 2023). Annual: LFS employed and the Salaries and Wages
  // Survey median monthly wage (from 2011).
  J.drawing('l-ejw-chart', () => {
    const v = J.state['l-ejw'];
    views('l-ejw', v, v === 'A');
    if (v === 'A') {
      const a = A(); if (!J.ready('l-ejw', a)) return;
      J.chart('l-ejw', { unit: '% y/y', a: true, zero: true, aria: 'Employment and median wage growth, annual', series: [
        { key: 'emp', name: 'Employment', color: NAVY, suf: '%', rows: yoy(a, 'lf_employed') },
        { key: 'wage', name: 'Median monthly wage', color: RED, suf: '%', rows: yoy(a, 'wage_median') }] });
      return;
    }
    const m = M(); if (!J.ready('l-ejw', m)) return;
    J.chart('l-ejw', { unit: '% y/y', zero: true, aria: 'Employment and formal-sector median wage growth, monthly', series: [
      { key: 'emp', name: 'Employment', color: NAVY, suf: '%', rows: yoy(m, 'lf_employed') },
      { key: 'wage', name: 'Formal-sector median wage', color: RED, suf: '%', rows: yoy(m, 'fw_wage_median') }] });
  });

  // Row 2, right: productivity and real wages, % y/y. Quarterly: value added per employed person and per hour worked
  // (as published). Annual: the same, and the real median monthly wage (calculated from DOSM's 2010-price series).
  J.drawing('l-pw-chart', () => {
    const v = J.state['l-pw'];
    views('l-pw', v, v === 'A');
    if (v === 'A') {
      const a = A(); if (!J.ready('l-pw', a)) return;
      J.chart('l-pw', { unit: '% y/y', a: true, zero: true, aria: 'Labour productivity and real wage growth, annual', series: [
        { key: 'pe', name: 'Productivity per employed person', color: NAVY, suf: '%', rows: s(a, 'prod_emp_yoy') },
        { key: 'ph', name: 'Productivity per hour', color: BLUE, suf: '%', rows: s(a, 'prod_hour_yoy') },
        { key: 'rw', name: 'Real median wage', color: RED, suf: '%', rows: yoy(a, 'wage_median_real') }] });
      return;
    }
    const q = Q(); if (!J.ready('l-pw', q)) return;
    J.chart('l-pw', { unit: '% y/y', q: true, zero: true, aria: 'Labour productivity growth, quarterly', series: [
      { key: 'pe', name: 'Productivity per employed person', color: NAVY, suf: '%', rows: s(q, 'prod_emp_yoy') },
      { key: 'ph', name: 'Productivity per hour', color: BLUE, suf: '%', rows: s(q, 'prod_hour_yoy') }] });
  });

  // Row 3, left: unemployed by duration, monthly, '000, stacked (from 2016); underemployment rates, quarterly (from 2017).
  J.drawing('l-slack-chart', () => {
    const v = J.state['l-slack'];
    views('l-slack', v, false);
    if (v === 'U') {
      const q = Q(); if (!J.ready('l-slack', q)) return;
      J.chart('l-slack', { unit: '% of employed', unitR: '% of employed with tertiary education', q: true, zero: true, aria: 'Time-related and skills-related underemployment, quarterly', series: [
        { key: 'tru', name: 'Time-related', color: RED, suf: '%', rows: s(q, 'tru_rate') },
        { key: 'sru', name: 'Skills-related', color: NAVY, suf: '%', right: true, rows: s(q, 'sru_rate') }] });
      return;
    }
    const m = M(); if (!J.ready('l-slack', m)) return;
    J.chart('l-slack', { unit: "'000 persons", zero: true, aria: 'Unemployed persons by duration, monthly', series: [
      { key: 'd3', name: 'Under 3 months', color: NAVY, bar: true, rows: s(m, 'unemp_active_3mo') },
      { key: 'd6', name: '3–6 months', color: BLUE, bar: true, rows: s(m, 'unemp_active_6mo') },
      { key: 'd12', name: '6–12 months', color: YELLOW, bar: true, rows: s(m, 'unemp_active_12mo') },
      { key: 'dl', name: 'Over 12 months', color: RED, bar: true, rows: s(m, 'unemp_active_long') },
      { key: 'in', name: 'Not actively looking', color: LGREY, bar: true, rows: s(m, 'unemp_inactive') }] });
  });

  // Row 3, right: youth unemployment rates, monthly, not seasonally adjusted (from 2016), with the overall rate.
  J.drawing('l-youth-chart', () => {
    const m = M(); if (!J.ready('l-youth', m)) return;
    J.state.annual['l-youth'] = false;
    J.chart('l-youth', { unit: '%', zero: true, aria: 'Youth unemployment rates, monthly', series: [
      { key: 'y24', name: 'Aged 15–24', color: RED, suf: '%', rows: s(m, 'u_rate_15_24') },
      { key: 'y30', name: 'Aged 15–30', color: YELLOW, suf: '%', rows: s(m, 'u_rate_15_30') },
      { key: 'all', name: 'All ages', color: NAVY, suf: '%', rows: s(m, 'u_rate').filter((r) => r.date >= '2016-01-01') }] });
  });

  // Row 4, left: participation, employment-to-population ratio and unemployment rate by sex, annual from 1982 (as
  // published; no survey in 1991 or 1994).
  J.drawing('l-sex-chart', () => {
    const a = A(); if (!J.ready('l-sex', a)) return;
    J.state.annual['l-sex'] = true;
    const v = J.state['l-sex'] || 'p_rate';
    const unit = { p_rate: '% of working-age population', ep_ratio: '% of working-age population', u_rate: '% of labour force' }[v];
    const what = { p_rate: 'Labour force participation rate', ep_ratio: 'Employment-to-population ratio', u_rate: 'Unemployment rate' }[v];
    J.chart('l-sex', { off: 'l-sex', unit, a: true, zero: v === 'u_rate', aria: `${what} by sex, annual`, series: [
      { key: 'all', name: 'All', color: NAVY, suf: '%', rows: s(a, v) },
      { key: 'm', name: 'Men', color: BLUE, suf: '%', rows: s(a, `${v}_male`) },
      { key: 'f', name: 'Women', color: RED, suf: '%', rows: s(a, `${v}_female`) }] });
  });

  // Row 4, right: mean and median monthly gross household income, RM, nominal, survey years from 1970 (as published).
  // Bars, since the survey years are irregular.
  J.drawing('l-hhinc-chart', () => {
    const h = H(); if (!J.ready('l-hhinc', h)) return;
    J.state.annual['l-hhinc'] = true;
    const v = J.state['l-hhinc'] || 'income_median';
    J.chart('l-hhinc', { off: 'l-hhinc', unit: 'RM a month', a: true, zero: true, aria: `Household income, ${v === 'income_mean' ? 'mean' : 'median'}, survey years`, series: [
      { key: v, name: v === 'income_mean' ? 'Mean' : 'Median', color: NAVY, bar: true, dec: 0, rows: s(h, v) }] });
  });

  // Row 5: household debt (credit to households and NPISHs from all sectors), BIS, quarterly: % of GDP or RM bn.
  J.drawing('l-hdebt-chart', () => {
    const d = D(); if (!J.ready('l-hdebt', d)) return;
    J.state.annual['l-hdebt'] = false;
    const g = (J.state['l-hdebt'] || 'gdp') === 'gdp';
    J.chart('l-hdebt', { off: 'l-hdebt', unit: g ? '% of GDP' : 'RM bn', q: true, zero: !g, aria: `Household debt, ${g ? '% of GDP' : 'RM bn'}, quarterly`, series: [
      { key: 'd', name: 'Household debt', color: NAVY, suf: g ? '%' : '', dec: g ? 1 : 0, rows: s(d, g ? 'debt_gdp' : 'debt_rm_bn') }] });
  });
})();
