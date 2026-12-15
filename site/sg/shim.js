// Stand-in for the claude.ai dashboard runtime: loads the CSV/JSON files next to the page
// and runs the page's calculations, so the same page code works on any static host.
(() => {
  const SRC = {
    sg_cpi: 'data/sg_cpi.csv', sg_cpi_contrib: 'data/sg_cpi_contrib.csv', sg_cpi_diffusion: 'data/sg_cpi_diffusion.csv',
    sg_cpi_items: 'data/sg_cpi_items.csv', sg_ppi: 'data/sg_ppi.csv', sg_cpi_series_weights: 'data/sg_cpi_series_weights.csv',
    cpi_release: 'data/cpi_release.json', mas_forecast: 'data/mas_forecast.csv', sg_cpi_hh: 'data/sg_cpi_hh.csv', sg_neer: 'data/sg_neer.csv', ppi_release: 'data/ppi_release.json',
    sg_gdp: 'data/sg_gdp.csv', sg_gdp_exp: 'data/sg_gdp_exp.csv', sg_gdp_annual: 'data/sg_gdp_annual.csv', sg_gdp_ind_annual: 'data/sg_gdp_ind_annual.csv', sg_gdp_exp_annual: 'data/sg_gdp_exp_annual.csv', sg_gdp_td_contrib: 'data/sg_gdp_td_contrib.csv', sg_gdp_exp_detail: 'data/sg_gdp_exp_detail.csv', sg_gdp_wts: 'data/sg_gdp_wts.csv', sg_gdp_iip: 'data/sg_gdp_iip.csv', sg_gdp_pce_annual: 'data/sg_gdp_pce_annual.csv', sg_labour: 'data/sg_labour.csv', sg_hh: 'data/sg_hh.csv', gdp_release: 'data/gdp_release.json', sg_fx_daily: 'data/sg_fx_daily.csv', sg_macro: 'data/sg_macro.csv',
    sg_ext_monthly: 'data/sg_ext_monthly.csv', sg_ext_bop: 'data/sg_ext_bop.csv', sg_ext_partners: 'data/sg_ext_partners.csv', sg_ext_table: 'data/sg_ext_table.csv', sg_ext_release: 'data/ext_release.json',
  };
  const store = {}, calcs = {}, subs = [];
  let queued = false;
  const notify = () => {
    if (queued) return; queued = true;
    requestAnimationFrame(() => { queued = false; subs.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } }); runDraws(); });
  };
  // drawings (dash.draw): each name's function runs on every shown element marked data-draw="name", after the data
  // callbacks, whenever data or the width changes, and when the page calls dash.draw(name)
  const draws = {};
  const shown = (el) => !el.closest('[hidden]');
  function runDraw(name) {
    const d = draws[name]; if (!d) return;
    document.querySelectorAll(`[data-draw="${name}"]`).forEach((el) => {
      if (!shown(el)) return;
      try {
        if (typeof d === 'function') d(el);
        else { if (!el._made) el._made = { v: d.mount ? d.mount(el) : undefined }; if (d.update) d.update(el, el._made.v); }
      } catch (e) { console.error(name, e); }
    });
  }
  const runDraws = () => Object.keys(draws).forEach(runDraw);
  // a page shown after being hidden draws then
  new MutationObserver(() => notify()).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
  const reset = () => Object.values(calcs).forEach((c) => { c.cache = null; });
  function load(id) {
    if (store[id]) return;
    store[id] = { status: 'loading', data: [] };
    fetch(SRC[id], { cache: 'no-cache' })
      .then((r) => { if (!r.ok) throw new Error(r.status); return SRC[id].endsWith('.json') ? r.json() : r.text().then((t) => d3.csvParse(t)); })
      .then((d) => { store[id] = { status: 'ok', data: Array.isArray(d) ? d : (d.rows || d.data || []) }; })
      .catch((e) => { console.error(id, e); store[id] = { status: 'error', data: [] }; })
      .finally(() => { reset(); notify(); });
  }
  function run(id) {
    const c = calcs[id];
    if (c.cache) return c.cache;
    const ins = c.inputs.map((i) => data(i));
    if (ins.some((x) => x.status === 'error' || x.status === 'missing')) return (c.cache = { status: 'error', data: [] });
    if (ins.some((x) => x.status !== 'ok')) return { status: 'loading', data: [] };
    try { c.cache = { status: 'ok', data: c.fn(...ins.map((x) => x.data)) }; } catch (e) { console.error(id, e); c.cache = { status: 'error', data: [] }; }
    return c.cache;
  }
  function data(id) {
    if (calcs[id]) return run(id);
    if (!SRC[id]) return { status: 'missing', data: [] };
    load(id);
    return store[id];
  }
  let lastW = window.innerWidth;
  window.addEventListener('resize', () => { if (window.innerWidth !== lastW) { lastW = window.innerWidth; notify(); } });
  window.dash = {
    data,
    calc(id, def) { calcs[id] = { inputs: def.inputs, fn: def.fn, cache: null }; },
    onData(fn) { subs.push(fn); try { fn(); } catch (e) { console.error(e); } },
    draw(name, fn) { if (fn) { draws[name] = fn; notify(); } else runDraw(name); },
    setLink(name) { try { history.replaceState(null, '', '#' + name); } catch (e) { /* ignore */ } },
    params: () => ({}), setParams() {}, resetParams() {}, refresh() {},
    colors: ['#0C84FF', '#BD1B21', '#EE6631', '#495057', '#FFC000', '#92D050', '#954F72', '#44546A'],
  };
})();
