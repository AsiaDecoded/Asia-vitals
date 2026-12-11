// SHARED FILE: dashboards/_shared/frame.js. Do not edit a country's copy; edit this file and run
// `python3 -I pipeline/tools/page_sync.py` (see dashboards/_shared/README.md). Taken from dashboards/id/external.js at 355308fd.
// The house chart frame (asia-decoded-chart-style): J.chart(id, o), J.legend, J.memo(dataset, build), J.ready(id, ...),
// J.years, J.annualRows. Loaded after jg.js and before the tab scripts.
//
(() => {
  const J = window.JG;
  const bad = (D) => D.status === 'error' || D.status === 'connect' || D.status === 'declined';
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const INK = '#495057', NAVY = '#1A2564', BLUE = '#0C84FF', RED = '#BD1B21';
  const dt = (d) => new Date(d + 'T00:00:00Z');
  const mi = (d) => +d.slice(0, 4) * 12 + (+d.slice(5, 7) - 1);
  const num = (x) => (x !== '' && x != null && isFinite(+x) ? +x : null);
  const ink = (svg) => svg.selectAll('text').style('fill', INK).style('font-size', 'var(--cds-font-size-caption)').style('font-family', 'Arial, var(--font-anthropic-sans), sans-serif');

  // each dataset is rebuilt into series once, and again only when its data changes
  const cache = {};
  function memo(name, build) {
    const D = dash.data(name);
    if (bad(D)) return 'bad';
    if (D.status !== 'ok' || !D.data.length) return null;
    const c = cache[name];
    if (c && c.data === D.data) return c.v;
    const v = build(D.data);
    cache[name] = { data: D.data, v };
    return v;
  }
  J.state.extOff = J.state.extOff || {};
  // tick-box legend; groups ([[label, [keys]]]) puts the items in labelled rows; plain: a colour key with no tick boxes
  function legend(id, series, off, draw, groups, plain) {
    const lg = document.getElementById(`${id}-legend`);
    if (!lg) return;
    lg.replaceChildren();
    const rowOf = {};
    (groups || []).forEach(([label, keys]) => {
      const row = document.createElement('div'); row.className = 'ad-lgrow';
      const l = document.createElement('span'); l.className = 'ad-lglab'; l.textContent = `${label}:`; row.appendChild(l);
      lg.appendChild(row);
      keys.forEach((k) => { rowOf[k] = row; });
    });
    series.forEach((s) => {
      if (plain) {      // a colour key only (the series are chosen elsewhere, in a dropdown): dot and name, no tick box
        const k = document.createElement('span'); k.className = 'ad-lgi';
        const d = document.createElement('span'); d.className = 'dot'; d.style.background = s.color; d.style.width = '10px'; d.style.height = '10px';
        k.append(d, document.createTextNode(s.name));
        (rowOf[s.key] || lg).appendChild(k);
        return;
      }
      const on = !off[s.key];
      const b = document.createElement('button'); b.type = 'button'; b.className = 'ad-chk'; b.setAttribute('aria-pressed', String(on));
      b.innerHTML = `<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><rect x="0.5" y="0.5" width="11" height="11" fill="none" stroke="#495057"/>${on ? '<path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="#495057" stroke-width="1.4"/>' : ''}</svg><span class="ad-dot" style="background:${s.color}"></span>`;
      b.append(document.createTextNode(s.name));
      b.addEventListener('click', () => { off[s.key] = on; dash.draw(draw); });
      (rowOf[s.key] || lg).appendChild(b);
    });
  }

  // One chart. o.series: [{key, name, color, rows: [{date, v}], bar, z, right, dec, suf}] (bar: a part of the stacked
  // bars, stacked in order of z; right: on the right axis; w, op: line width and opacity; nolegend with ok: a second line
  // of the series whose key is ok, shown and hidden with it; a row with h is a part-year point (labelled YTD on annual axes) and t is its hover
  // title). o: {unit, unitR, q (quarterly), a (annual), zero (axis includes zero), cap (top of the axis, for shares), aria}.
  function chart(id, o) {
    const box = document.getElementById(`${id}-chart`);
    if (!box) return;
    const off = J.state.extOff[o.off || id] || (J.state.extOff[o.off || id] = {});
    legend(id, o.series.filter((s) => !s.nolegend), off, `${id}-chart`, o.groups, o.plain);
    const periods = Array.from(new Set(o.series.flatMap((s) => s.rows.map((r) => r.date)))).sort().map((date) => ({ date }));
    const win = J.slice(periods, id);
    box.replaceChildren();
    if (!win.length) return;
    const d0 = win[0].date, d1 = win[win.length - 1].date;
    const ser = o.series.filter((s) => !off[s.ok || s.key]).map((s) => ({ ...s, rows: s.rows.filter((r) => r.date >= d0 && r.date <= d1) })).filter((s) => s.rows.length);
    if (!ser.length) return;
    const bars = ser.filter((s) => s.bar), left = ser.filter((s) => !s.right), right = ser.filter((s) => s.right);
    const barR = bars.length > 0 && bars.every((s) => s.right);      // bars measured on the right axis
    const W = box.clientWidth, H = J.H(box, 340);
    if (W < 120) return;      // not laid out yet (its tab is hidden): drawn when the tab opens
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('class', 'ad-chart').attr('role', 'img').attr('aria-label', o.aria);

    // stacked bars: positive parts above zero, negative parts below, in the order given (the first sits on zero)
    const stack = new Map();
    bars.slice().sort((p, q) => (p.z || 0) - (q.z || 0)).forEach((s) => s.rows.forEach((r) => {
      const t = stack.get(r.date) || { up: 0, dn: 0, parts: [] };
      const a = r.v >= 0 ? t.up : t.dn, b = a + r.v;
      if (r.v >= 0) t.up = b; else t.dn = b;
      t.parts.push({ s, v: r.v, a, b, h: r.h, t: r.t, n: r.n });
      stack.set(r.date, t);
    }));
    const sv = Array.from(stack.values()).flatMap((t) => [t.up, t.dn]);
    const lv = left.filter((s) => !s.bar).flatMap((s) => s.rows.map((r) => r.v)).concat(barR ? [] : sv).concat((o.refs || []).map((r) => r.v));
    const rv = right.filter((s) => !s.bar).flatMap((s) => s.rows.map((r) => r.v)).concat(barR ? sv : []);
    let yl, yr, tl, tr;
    if (right.length) {
      // two axes sharing gridlines and the zero line: the same number of steps on each, above zero and below it
      const ext = (v) => { const lo = Math.min(0, d3.min(v) || 0), hi = Math.max(0, d3.max(v) || 0); return lo === hi ? [0, 1] : [lo, hi]; };
      const [loL, hiL] = ext(lv), [loR, hiR] = ext(rv);
      let sL, sR, up, dn;
      for (let c = 6; c >= 3; c -= 1) {      // with values below zero, coarser steps until there are at most eight
        sL = d3.tickStep(loL, hiL, c); sR = d3.tickStep(loR, hiR, c);
        up = Math.max(left.length ? Math.ceil(hiL / sL) : 0, Math.ceil(hiR / sR));
        dn = Math.max(left.length ? Math.ceil(-loL / sL) : 0, Math.ceil(-loR / sR));
        if (!dn || up + dn <= 8) break;
      }
      if (!up && !dn) up = 1;
      tl = d3.range(-dn, up + 1).map((i) => i * sL); tr = d3.range(-dn, up + 1).map((i) => i * sR);
      yl = d3.scaleLinear([-dn * sL, up * sL], [0, 1]); yr = d3.scaleLinear([-dn * sR, up * sR], [0, 1]);
    } else {
      const lo = d3.min(lv), hi = d3.max(lv);
      if (o.cap != null) {      // shares: the axis stops at the cap (100)
        yl = d3.scaleLinear([0, o.cap], [0, 1]);
        tl = d3.range(0, o.cap + 1, 20);
      } else {
        yl = d3.scaleLinear([o.zero ? Math.min(0, lo) : lo, o.zero ? Math.max(0, hi) : hi], [0, 1]).nice(6);
        tl = yl.ticks(6);
      }
    }
    const fmtT = (t) => d3.format((t[1] - t[0]) < 0.095 ? '.2f' : (t[1] - t[0]) < 1 ? '.1f' : ',.0f');
    const fl = fmtT(tl), fr = tr ? fmtT(tr) : null;
    const m = { t: 28, r: right.length ? Math.max(18, J.textWidth(svg, tr.map(fr)) + 12) : 18, b: 26, l: 40 };
    yl.range([H - m.b, m.t]); if (yr) yr.range([H - m.b, m.t]);
    const yOf = (s) => (s.right ? yr : yl);
    const grid = left.length ? tl.map(yl) : tr.map(yr);
    svg.append('g').selectAll('line').data(grid).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', (v) => v).attr('y2', (v) => v).attr('stroke', 'var(--ad-grid)');
    if (left.length) {
      const ya = svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(yl).tickValues(tl).tickSize(0).tickPadding(8).tickFormat(fl));
      ya.attr('font-size', null).attr('font-family', null); ya.select('.domain').attr('stroke', INK);
      svg.append('text').attr('x', 0).attr('y', m.t - 14).text(o.unit);
    }
    if (right.length) {
      const yb = svg.append('g').attr('transform', `translate(${W - m.r},0)`).call(d3.axisRight(yr).tickValues(tr).tickSize(0).tickPadding(8).tickFormat(fr));
      yb.attr('font-size', null).attr('font-family', null); yb.select('.domain').attr('stroke', INK);
      svg.append('text').attr('x', W).attr('y', m.t - 14).attr('text-anchor', 'end').text(o.unitR);
    }

    // x: lines run from the y-axis to the right edge; bars fill the width with no gap before the first
    const step = o.a ? 12 : o.q ? 3 : 1, i0 = mi(d0), n = (mi(d1) - i0) / step;
    const bw = (W - m.l - m.r) / (bars.length ? n + 1 : Math.max(1, n));
    const px = (d) => m.l + ((mi(d) - i0) / step) * bw + (bars.length ? bw / 2 : 0);
    const yearPx = (yy) => m.l + ((yy * 12 - i0) / step) * bw;
    const y0 = +d0.slice(0, 4) + (d0.slice(5, 7) === '01' ? 0 : 1), y1 = +d1.slice(0, 4);
    const pxYear = (12 / step) * bw;
    let every = [1, 2, 5, 10].find((k) => k * pxYear >= 40) || 10;
    const xa = svg.append('g').attr('transform', `translate(0,${H - m.b})`);
    xa.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('stroke', INK);
    // annual views: a year shown as the year to date (rows with h) is labelled "YTD", always. The label step is then
    // the smallest one, of at least the usual gap, that lands on both the first year and YTD, so the labels are evenly
    // spaced; where no step does (the span is a prime number of years), a regular label that would collide with YTD
    // is dropped (never the first label)
    const part = new Set(o.a ? ser.flatMap((s) => s.rows.filter((r) => r.h).map((r) => +r.date.slice(0, 4))) : []);
    // forecast years (rows with f) are labelled "2027F" where the chart asks for it (o.fmark)
    const fy = new Set(o.a && o.fmark ? ser.flatMap((s) => s.rows.filter((r) => r.f).map((r) => +r.date.slice(0, 4))) : []);
    if (part.has(y1) && (y1 - y0) % every !== 0) {
      const even = d3.range(Math.max(1, Math.ceil(40 / pxYear)), 13).find((k) => (y1 - y0) % k === 0 && k < y1 - y0);
      if (even) every = even;
    }
    const ticks = d3.range(y0, y1 + 1).map((yy) => ({ yy, ytd: part.has(yy),
      // annual bars: the tick and label sit under the middle of the year's bar
      p: yearPx(yy) + (o.a && bars.length ? bw / 2 : 0), major: part.has(yy) || (yy - y0) % every === 0 })).filter((k) => k.p <= W - m.r + 0.5);
    ticks.filter((k) => k.ytd).forEach((k) => ticks.forEach((q) => { if (!q.ytd && q.major && q.yy !== y0 && Math.abs(q.p - k.p) < 40) q.major = false; }));
    // a window that does not start in January: the first position carries its own date ("Oct 22", "Q4 22"), and a year
    // label that would collide with it is dropped
    if (!o.a && d0.slice(5, 7) !== '01') {
      ticks.forEach((k) => { if (k.p - m.l < 40) k.major = false; });
      xa.append('line').attr('x1', m.l).attr('x2', m.l).attr('y2', 5).attr('stroke', INK);
      xa.append('text').attr('x', m.l).attr('y', 17).attr('text-anchor', 'middle').text(`${o.q ? `Q${Math.floor((+d0.slice(5, 7) - 1) / 3) + 1}` : MON[+d0.slice(5, 7) - 1]} ${d0.slice(2, 4)}`);
    }
    ticks.forEach((k) => {
      xa.append('line').attr('x1', k.p).attr('x2', k.p).attr('y2', k.major ? 5 : 2.5).attr('stroke', INK);
      if (k.major) xa.append('text').attr('x', k.p).attr('y', 17).attr('text-anchor', 'middle').text(k.ytd ? 'YTD' : fy.has(k.yy) ? `${k.yy}F` : k.yy);
    });

    const gap = bw >= 4 ? 1 : 0, yb = barR ? yr : yl;
    // shaded periods (o.bands: from and to dates, label) behind the series; a labelled dashed line at a value (o.refs)
    (o.bands || []).filter((b) => b.to >= d0 && b.from <= d1).forEach((b) => {
      const x0 = Math.max(m.l, px(b.from < d0 ? d0 : b.from) - bw / 2), x1 = Math.min(W - m.r, px(b.to > d1 ? d1 : b.to) + bw / 2);
      svg.append('rect').attr('x', x0).attr('width', Math.max(0, x1 - x0)).attr('y', m.t).attr('height', H - m.b - m.t).attr('fill', '#FFC000').attr('opacity', 0.18);
      svg.append('text').attr('x', (x0 + x1) / 2).attr('y', m.t + 12).attr('text-anchor', 'middle').text(b.label);
    });
    stack.forEach((t, date) => t.parts.forEach((p) => {
      svg.append('rect').attr('x', px(date) - bw / 2).attr('width', Math.max(0.5, bw - gap)).attr('y', yb(Math.max(p.a, p.b))).attr('height', Math.abs(yb(p.a) - yb(p.b))).attr('fill', p.s.color);
    }));
    (o.refs || []).forEach((r) => {
      svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', yl(r.v)).attr('y2', yl(r.v)).attr('stroke', INK).attr('stroke-dasharray', '5 4');
      svg.append('text').attr('x', m.l + 6).attr('y', yl(r.v) + 13).text(r.label);
    });
    if (yl.domain()[0] < 0 && yl.domain()[1] > 0) svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', yl(0)).attr('y2', yl(0)).attr('stroke', INK);
    // the first series in the legend is drawn last (on top); a total goes above them all
    ser.filter((s) => !s.bar).slice().reverse().sort((p, q) => (p.top ? 1 : 0) - (q.top ? 1 : 0)).forEach((s) => {
      const y = yOf(s), runs = [[]];
      // a year-to-date point of a series marked apart is not joined to the line
      s.rows.forEach((r, i) => { if (i && (mi(r.date) - mi(s.rows[i - 1].date) > step || (s.apart && (r.h || s.rows[i - 1].h)))) runs.push([]); runs[runs.length - 1].push(r); });
      const line = d3.line().x((r) => px(r.date)).y((r) => y(r.v));
      const path = (p, dash) => svg.append('path').attr('d', line(p)).attr('fill', 'none').attr('stroke', s.color).attr('stroke-width', s.w || 2).attr('stroke-opacity', s.op || null).attr('stroke-linejoin', 'round').attr('stroke-dasharray', dash || null);
      runs.forEach((p) => {
        // forecast or budget points (rows with f): the line runs on to them dashed, and they get hollow markers
        const nf = p.filter((r) => !r.f), ff = p.filter((r) => r.f);
        if (nf.length > 1) path(nf, s.dash);
        else if (nf.length === 1 && !nf[0].h) svg.append('circle').attr('cx', px(nf[0].date)).attr('cy', y(nf[0].v)).attr('r', 2.5).attr('fill', s.color);
        if (ff.length && nf.length + ff.length > 1) path(nf.slice(-1).concat(ff), '5 4');
      });
      svg.append('g').selectAll('circle').data(s.rows.filter((r) => r.f)).join('circle').attr('cx', (r) => px(r.date)).attr('cy', (r) => y(r.v)).attr('r', 3)
        .attr('fill', 'var(--color-panel, #fff)').attr('stroke', s.color).attr('stroke-width', 1.5);
      if ((o.q || o.a) && bw >= 14 && !s.nodots) svg.append('g').selectAll('circle').data(s.rows.filter((r) => !r.h && !r.f)).join('circle').attr('cx', (r) => px(r.date)).attr('cy', (r) => y(r.v)).attr('r', 2.5).attr('fill', s.color);
      // a part-year point (year to date): a solid marker like the other years (hollow markers are for forecasts only)
      svg.append('g').selectAll('circle').data(s.rows.filter((r) => r.h)).join('circle').attr('cx', (r) => px(r.date)).attr('cy', (r) => y(r.v)).attr('r', 2.5).attr('fill', s.color);
    });
    ink(svg);

    const card = document.getElementById(id), tip = J.tip(card);
    const rule = svg.append('line').attr('y1', m.t).attr('y2', H - m.b).attr('stroke', INK).attr('stroke-dasharray', '3 3').attr('display', 'none');
    const dates = win.map((w) => w.date);
    svg.append('rect').attr('x', m.l).attr('width', W - m.l - m.r).attr('height', H).attr('fill', 'transparent')
      .on('mousemove', (ev) => {
        const [mx, my] = d3.pointer(ev);
        const k = dates.reduce((a, b) => (Math.abs(px(b) - mx) < Math.abs(px(a) - mx) ? b : a));
        // the bar part under the pointer, else the line nearest to it
        const t = stack.get(k), part = t && t.parts.find((p) => my >= yb(Math.max(p.a, p.b)) && my <= yb(Math.min(p.a, p.b)));
        let hit = part ? { s: part.s, v: part.v, t: part.t, n: part.n } : null;
        if (!hit) {
          hit = ser.filter((s) => !s.bar).map((s) => ({ s, r: s.rows.find((r) => r.date === k) })).filter((h) => h.r)
            .map((h) => ({ s: h.s, v: h.r.v, t: h.r.t, n: h.r.n, d: Math.abs(yOf(h.s)(h.r.v) - my) })).sort((a, b) => a.d - b.d)[0];
        }
        if (!hit) { tip.style.display = 'none'; rule.attr('display', 'none'); return; }
        rule.attr('display', null).attr('x1', px(k)).attr('x2', px(k));
        const cr = card.getBoundingClientRect();
        const ttl = hit.t || (o.a ? k.slice(0, 4) : o.q ? `Q${Math.floor((+k.slice(5, 7) - 1) / 3) + 1} ${k.slice(0, 4)}` : `${MON[+k.slice(5, 7) - 1]} ${k.slice(0, 4)}`);
        J.showTip(card, tip, ttl, [[hit.s.color, `${hit.n || hit.s.tip || hit.s.name.replace(' (RHS)', '')}: `, d3.format(`,.${hit.s.dec == null ? 1 : hit.s.dec}f`)(hit.v) + (hit.s.suf || '')]], ev.clientX - cr.left, ev.clientY - cr.top);
      })
      .on('mouseleave', () => { rule.attr('display', 'none'); tip.style.display = 'none'; });
  }

  J.chart = chart;      // the house chart frame, used by the other tabs' scripts too (this file is loaded first)
  // a chart's data: 'bad' fails the chart, null (still loading) leaves it empty
  const ready = (id, ...ms) => {
    const box = document.getElementById(`${id}-chart`);
    if (!box) return false;
    if (ms.includes('bad')) { J.fail(box); return false; }
    if (ms.some((x) => !x)) { box.replaceChildren(); return false; }
    return true;
  };

  J.state.annual = J.state.annual || {};      // cards showing an annual view: their slider label names years
  // full calendar years of a monthly series, summed (calculated): [{date: 'YYYY-01-01', v}]
  const years = (ms) => { const by = new Map(); ms.forEach((r) => { const y = r.date.slice(0, 4), a = by.get(y) || { n: 0, v: 0 }; a.n += 1; a.v += r.v; by.set(y, a); }); return Array.from(by).filter(([, a]) => a.n === 12).map(([y, a]) => ({ date: `${y}-01-01`, v: a.v })); };
  // y/y of annual levels ann ([{date, v}]); a year not yet in them is the year to date from the monthly series ms
  // against the same months a year earlier (a row with h, labelled YTD, with its period as hover title, t)
  function annualRows(ann, ms) {
    const at = new Map(ann.map((r) => [+r.date.slice(0, 4), r.v]));
    const rows = ann.filter((r) => at.get(+r.date.slice(0, 4) - 1) > 0).map((r) => ({ date: r.date, v: (r.v / at.get(+r.date.slice(0, 4) - 1) - 1) * 100 }));
    if (ms.length && rows.length) {
      const last = ms[ms.length - 1].date, Y = +last.slice(0, 4), M = +last.slice(5, 7);
      const sum = (y) => { const v = ms.filter((r) => +r.date.slice(0, 4) === y && +r.date.slice(5, 7) <= M); return v.length === M ? d3.sum(v, (r) => r.v) : null; };
      const a = sum(Y), b = sum(Y - 1);
      if (!at.has(Y) && a != null && b > 0) rows.push({ date: `${Y}-01-01`, v: (a / b - 1) * 100, h: true, t: `Jan–${MON[M - 1]} ${Y}` });
    }
    return rows;
  }
  // Chart settings from the page's settings.js (window.JG_SETTINGS = {cardId: {start, view, ...}}): one place to change a
  // chart's opening window or view by hand. J.setting(id, key, fallback) reads one; a start is applied to the window.
  const SET = window.JG_SETTINGS || {};
  J.setting = (id, k, d) => (SET[id] && SET[id][k] != null ? SET[id][k] : d);
  Object.entries(SET).forEach(([id, s]) => { if (s.start && !J.startAt[id]) J.startAt[id] = s.start; });
  // A toggle (div.jg-seg id="<card>-seg" with <button data-f="...">): keeps the pressed button in J.state[key] (opening
  // value from settings.js 'view', else the button marked pressed in the HTML) and redraws the card's chart.
  J.seg = (card, key, attr = 'f') => {
    const el = document.getElementById(`${card}-seg`); if (!el) return;
    const btns = Array.from(el.querySelectorAll('button'));
    if (J.state[key] == null) J.state[key] = J.setting(card, 'view', (btns.find((b) => b.getAttribute('aria-pressed') === 'true') || btns[0] || { dataset: {} }).dataset[attr]);
    btns.forEach((x) => x.setAttribute('aria-pressed', String(x.dataset[attr] === J.state[key])));
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      J.state[key] = b.dataset[attr];
      btns.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      dash.draw(`${card}-chart`);
    });
  };
  J.memo = memo; J.legend = legend; J.ready = ready; J.years = years; J.annualRows = annualRows;
  J.MON = MON; J.COL = { INK, NAVY, BLUE, RED };
})();
