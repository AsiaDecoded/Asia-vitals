// Labour & Income tab (16 Dec 2026). Data: dataset id_labour (pipeline source id_labour_bps, BPS labour force survey,
// Sakernas) and, for real wage growth, dataset id_cons_monthly (series wages_real). Charts on the house frame (J.chart).
// Survey readings are February and August (quarterly from 2025); annual tables refer to August and are plotted at the
// start of their year. Calculated series are marked in the data's calc column and named in the chart notes.
(() => {
  const J = window.JG;
  const NAVY = '#1A2564', BLUE = '#0C84FF', GREY = '#495057', RED = '#BD1B21', YELLOW = '#FFC000', GREEN = '#92D050', PURPLE = '#7030A0', LGREY = '#ADB5BD';
  const bad = (D) => D.status === 'error' || D.status === 'connect' || D.status === 'declined';
  J.state.lUr = J.state.lUr || 'T'; J.state.lLf = J.state.lLf || 'S';

  // rows of one series: [{date, v}]; annual readings (freq A) are dated 1 January of their year
  function data(id) {
    const D = dash.data('id_labour');
    const box = document.getElementById(`${id}-chart`);
    if (!box) return null;
    if (bad(D)) { J.fail(box); return null; }
    if (D.status !== 'ok') { box.replaceChildren(); return null; }
    const by = new Map();
    D.data.forEach((r) => {
      const v = J.num(r.value); if (v == null) return;
      const d = String(r.date).slice(0, 10), date = r.freq === 'A' ? `${d.slice(0, 4)}-01-01` : d;
      (by.get(r.series) || by.set(r.series, []).get(r.series)).push({ date, v });
    });
    by.forEach((a) => a.sort((x, y) => (x.date < y.date ? -1 : 1)));
    return (s) => by.get(s) || [];
  }
  const seg = (id, key, attr) => {
    const el = document.getElementById(id); if (!el) return;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      J.state[key] = b.dataset[attr];
      el.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      J.redrawPage('labour');
    });
  };
  seg('l-ur-seg', 'lUr', 'v');
  seg('l-lf-seg', 'lLf', 'v');

  // Chart 1: unemployment rate. Total: every survey (Feb, Aug; quarterly from 2025; annual 1986-2004). By group:
  // urban, rural and the two youngest age groups, annual (August), as published.
  function urChart() {
    const s = data('l-ur'); if (!s) return;
    if (J.state.lUr === 'T') {
      J.chart('l-ur', { unit: '%', aria: 'Unemployment rate, every survey', series: [
        { gap: 12, key: 'ur', name: 'Unemployment rate', color: BLUE, suf: '%', rows: s('ur') }] });
    } else {
      J.chart('l-ur', { unit: '%', a: true, aria: 'Unemployment rate by area and age, annual', series: [
        { key: 'ur_total_a', name: 'Total', color: NAVY, suf: '%', rows: s('ur_total_a') },
        { key: 'ur_urban', name: 'Urban', color: BLUE, suf: '%', rows: s('ur_urban') },
        { key: 'ur_rural', name: 'Rural', color: GREEN, suf: '%', rows: s('ur_rural') },
        { key: 'ur_15-19', name: 'Age 15–19', color: RED, suf: '%', rows: s('ur_15-19') },
        { key: 'ur_20-24', name: 'Age 20–24', color: YELLOW, suf: '%', rows: s('ur_20-24') }] });
    }
  }
  // Chart 2: participation. By sex: annual (August). By age: every survey (Feb, Aug).
  function lfChart() {
    const s = data('l-lf'); if (!s) return;
    if (J.state.lLf === 'S') {
      const tot = s('lfpr').filter((r) => r.date.slice(5, 7) === '08' && r.date >= '2018').map((r) => ({ date: `${r.date.slice(0, 4)}-01-01`, v: r.v }));
      J.chart('l-lf', { unit: '% of working-age population', a: true, aria: 'Labour force participation by sex, annual', series: [
        { key: 'lfpr', name: 'Total', color: NAVY, suf: '%', rows: tot },
        { key: 'lfpr_men', name: 'Men', color: BLUE, suf: '%', rows: s('lfpr_men') },
        { key: 'lfpr_women', name: 'Women', color: RED, suf: '%', rows: s('lfpr_women') }] });
    } else {
      J.chart('l-lf', { unit: '% of working-age population', aria: 'Labour force participation by age, every survey', series: [
        { gap: 12, key: 'lfpr', name: 'Total', color: NAVY, suf: '%', rows: s('lfpr') },
        { gap: 12, key: 'lfpr_15-19', name: '15–19', color: RED, suf: '%', rows: s('lfpr_15-19') },
        { gap: 12, key: 'lfpr_20-24', name: '20–24', color: YELLOW, suf: '%', rows: s('lfpr_20-24') },
        { gap: 12, key: 'lfpr_25-29', name: '25–29', color: BLUE, suf: '%', rows: s('lfpr_25-29') },
        { gap: 12, key: 'lfpr_60+', name: '60 & over', color: GREEN, suf: '%', rows: s('lfpr_60+') }] });
    }
  }
  // Chart 3: employment change over a year by group (calculated from the 17 sectors), stacked; total as a line
  function empChart() {
    const s = data('l-emp'); if (!s) return;
    J.chart('l-emp', { unit: '’000, change over a year', zero: true, aria: 'Employment change over a year by sector group', series: [
      { key: 'agri', name: 'Agriculture', color: GREEN, bar: true, dec: 0, rows: s('emp_chg_agri') },
      { key: 'ind', name: 'Industry', color: BLUE, bar: true, dec: 0, rows: s('emp_chg_ind') },
      { key: 'svc', name: 'Services', color: YELLOW, bar: true, dec: 0, rows: s('emp_chg_svc') },
      { gap: 12, key: 'tot', name: 'Total', color: NAVY, dec: 0, rows: s('emp_chg') }] });
  }
  // Chart 4: formal employment share, annual (August), as published
  function formalChart() {
    const s = data('l-formal'); if (!s) return;
    J.chart('l-formal', { unit: '% of employment', a: true, aria: 'Formal employment share by area, annual', series: [
      { key: 'formal_total', name: 'Total', color: NAVY, suf: '%', rows: s('formal_total') },
      { key: 'formal_urban', name: 'Urban', color: BLUE, suf: '%', rows: s('formal_urban') },
      { key: 'formal_rural', name: 'Rural', color: GREEN, suf: '%', rows: s('formal_rural') }] });
  }
  // Chart 5: under-employment rate, annual (August), as published
  function underChart() {
    const s = data('l-under'); if (!s) return;
    J.chart('l-under', { unit: '% of employment', a: true, aria: 'Under-employment rate by area, annual', series: [
      { key: 'under_total', name: 'Total', color: NAVY, suf: '%', rows: s('under_total') },
      { key: 'under_urban', name: 'Urban', color: BLUE, suf: '%', rows: s('under_urban') },
      { key: 'under_rural', name: 'Rural', color: GREEN, suf: '%', rows: s('under_rural') }] });
  }
  // Chart 6: hours worked in the past week, shares of the employed (calculated), every survey
  function hoursChart() {
    const s = data('l-hours'); if (!s) return;
    J.chart('l-hours', { unit: '% of employed', aria: 'Shares of the employed by hours worked', series: [
      { gap: 12, key: 'lt35', name: 'Under 35 hours', color: BLUE, suf: '%', rows: s('hours_lt35') },
      { gap: 12, key: 'ge45', name: '45 hours or more', color: RED, suf: '%', rows: s('hours_ge45') }] });
  }
  // Chart 7: employment rate by age (calculated), annual (August)
  function erateChart() {
    const s = data('l-erate'); if (!s) return;
    J.chart('l-erate', { unit: '% of population of the age', a: true, aria: 'Employment rate by age, annual', series: [
      { key: 'erate_total', name: 'Total', color: NAVY, suf: '%', rows: s('erate_total') },
      { key: 'erate_15-19', name: '15–19', color: RED, suf: '%', rows: s('erate_15-19') },
      { key: 'erate_20-24', name: '20–24', color: YELLOW, suf: '%', rows: s('erate_20-24') },
      { key: 'erate_25-29', name: '25–29', color: BLUE, suf: '%', rows: s('erate_25-29') },
      { key: 'erate_60+', name: '60 & over', color: GREEN, suf: '%', rows: s('erate_60+') }] });
  }
  // Chart 8: productivity (growth of real GDP per worker, BPS, annual) and real wage growth (August on August,
  // calculated in id_cons_alt from the average net wage and CPI)
  function prodChart() {
    const s = data('l-prod'); if (!s) return;
    const W = dash.data('id_cons_monthly');
    if (bad(W)) { J.fail(document.getElementById('l-prod-chart')); return; }
    if (W.status !== 'ok') return;
    const wage = W.data.filter((r) => r.indicator === 'wages_real' && String(r.date).slice(5, 7) === '08' && J.num(r.yoy) != null)
      .map((r) => ({ date: `${String(r.date).slice(0, 4)}-01-01`, v: J.num(r.yoy) })).sort((a, b) => (a.date < b.date ? -1 : 1));
    J.chart('l-prod', { unit: '% y/y', zero: true, a: true, aria: 'Productivity and real wage growth, annual', series: [
      { key: 'prod', name: 'Productivity', color: NAVY, suf: '%', rows: s('prod') },
      { key: 'wage', name: 'Real wage', color: RED, suf: '%', rows: wage }] });
  }

  J.drawing('l-ur-chart', urChart);
  J.drawing('l-lf-chart', lfChart);
  J.drawing('l-emp-chart', empChart);
  J.drawing('l-formal-chart', formalChart);
  J.drawing('l-under-chart', underChart);
  J.drawing('l-hours-chart', hoursChart);
  J.drawing('l-erate-chart', erateChart);
  J.drawing('l-prod-chart', prodChart);
})();
