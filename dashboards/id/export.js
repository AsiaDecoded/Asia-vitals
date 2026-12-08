// PNG export of any chart card, in the Asia Decoded house style on a white background.
(() => {
  const J = window.JG;
  const LIGHT = { '--ad-c1': '#0C84FF', '--ad-c2': '#BD1B21', '--ad-c3': '#EE6631', '--ad-c4': '#495057',
    '--ad-c5': '#FFC000', '--ad-c6': '#92D050', '--ad-c7': '#954F72', '--ad-c8': '#44546A',
    '--ad-ink': '#495057', '--ad-grid': '#D9D9D9', '--ad-axis': '#A6A6A6' };
  const INK = '#495057', FONT = 'Arial, Helvetica, sans-serif', SCALE = 2;

  // A colour as written in the page ('var(--ad-c1)', 'var(--color-fg)', '#fff') -> a plain colour for the export.
  const resolve = (val, el) => {
    if (!val) return val;
    const m = String(val).match(/var\((--[\w-]+)/);
    if (!m) return val;
    if (LIGHT[m[1]]) return LIGHT[m[1]];
    if (m[1] === '--color-fg' || m[1] === '--color-fg-muted') return INK;
    if (m[1] === '--color-panel' || m[1] === '--color-bg') return '#FFFFFF';
    const probe = document.createElement('span'); probe.style.color = val; (el || document.body).appendChild(probe);
    const c = getComputedStyle(probe).color; probe.remove(); return c;
  };

  function svgImage(svg) {
    const clone = svg.cloneNode(true);
    const vb = svg.viewBox.baseVal;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', vb.width); clone.setAttribute('height', vb.height);
    clone.querySelectorAll('[display="none"]').forEach((n) => n.remove());
    clone.querySelectorAll('rect[fill="transparent"]').forEach((n) => n.remove());
    clone.querySelectorAll('*').forEach((n) => {
      ['fill', 'stroke'].forEach((a) => { const v = n.getAttribute(a); if (v && v.includes('var(')) n.setAttribute(a, resolve(v, svg)); });
      if (n.style && n.style.length) {
        ['fill', 'stroke', 'color', 'background'].forEach((p) => { const v = n.style.getPropertyValue(p); if (v && v.includes('var(')) n.style.setProperty(p, resolve(v, svg)); });
      }
      if (n.tagName === 'text') { n.setAttribute('font-family', FONT); if (!n.getAttribute('fill') || n.getAttribute('fill').includes('var(')) n.setAttribute('fill', INK); }
    });
    clone.querySelectorAll('g[fill]').forEach((g) => { const v = g.getAttribute('fill'); if (v.includes('var(')) g.setAttribute('fill', resolve(v, svg)); });
    const xml = new XMLSerializer().serializeToString(clone);
    return new Promise((ok, bad) => {
      const img = new Image();
      img.onload = () => ok({ img, w: vb.width, h: vb.height });
      img.onerror = bad;
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
    });
  }

  function wrap(ctx, text, width) {
    const words = text.split(/\s+/), lines = []; let line = '';
    words.forEach((w) => { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > width && line) { lines.push(line); line = w; } else line = t; });
    if (line) lines.push(line);
    return lines;
  }

  async function render(card, scale = SCALE) {
    const svg = card.querySelector('.jg-chart svg');
    if (!svg) return null;
    const { img, w, h } = await svgImage(svg);
    const pad = 18, W = w + pad * 2;
    const title = (card.querySelector('h2') || {}).textContent || '';
    const top = card.querySelector('.ad-top');
    const units = top ? top.querySelector('.ad-units:not(.r)').textContent.trim() : '';
    const unitsR = top ? (top.querySelector('.ad-units.r') || {}).textContent || '' : '';
    const legend = top ? Array.from(top.querySelectorAll('.jg-legend > span, .jg-legend > button.ad-chk[aria-pressed="true"]')).map((s) => {
      if (s.tagName === 'BUTTON') { const d = s.querySelector('.ad-dot'); return { text: s.textContent.trim(), kind: 'dot', dash: false, color: resolve(d ? d.style.background : INK, s) }; }
      const m = s.querySelector('span');
      const dash = m && m.dataset.dash === '1';
      return { text: s.textContent.trim(), kind: m ? m.className : 'ln', dash, color: m ? resolve(dash ? m.dataset.color : (m.style.background || 'var(--color-fg)'), s) : INK };
    }) : [];
    const src = (card.querySelector('.ad-foot > span') || {}).textContent || '';
    const meas = document.createElement('canvas').getContext('2d');
    meas.font = `11px ${FONT}`;
    const srcLines = wrap(meas, src.trim(), W - pad * 2 - 110);
    // legend rows
    meas.font = `13px ${FONT}`;
    const legRows = []; let row = [], rw = 0; const maxLeg = W - pad * 2 - (units ? meas.measureText(units).width + 24 : 0) - (unitsR.trim() ? meas.measureText(unitsR.trim()).width + 24 : 0);
    legend.forEach((l) => { const iw = 26 + meas.measureText(l.text).width + 18; if (rw + iw > maxLeg && row.length) { legRows.push(row); row = []; rw = 0; } row.push({ ...l, iw }); rw += iw; });
    if (row.length) legRows.push(row);
    const titleH = 34, topH = Math.max(1, legRows.length) * 20 + 6, footH = srcLines.length * 14 + 12;
    const H = pad + titleH + topH + h + footH + pad;
    const cv = document.createElement('canvas'); cv.width = Math.round(W * scale); cv.height = Math.round(H * scale);
    const ctx = cv.getContext('2d'); ctx.scale(scale, scale);
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H);
    ctx.textBaseline = 'alphabetic';
    let y = pad + 22;
    ctx.fillStyle = INK; ctx.font = `bold 21px ${FONT}`; ctx.fillText(title, pad, y);
    y += titleH - 22 + 14;
    ctx.font = `13px ${FONT}`; ctx.fillStyle = INK;
    ctx.fillText(units, pad, y);
    if (unitsR) { ctx.textAlign = 'right'; ctx.fillText(unitsR.trim(), W - pad, y); ctx.textAlign = 'left'; }
    const legX = pad + (units ? ctx.measureText(units).width + 24 : 0);
    legRows.forEach((r, i) => {
      let x = legX; const ly = y + i * 20;
      r.forEach((l) => {
        ctx.fillStyle = l.color;
        if (l.kind === 'sw') ctx.fillRect(x, ly - 10, 11, 11);
        else if (l.kind === 'dot') { ctx.beginPath(); ctx.arc(x + 5, ly - 4.5, 4, 0, Math.PI * 2); ctx.fill(); }
        else if (l.dash) { ctx.fillRect(x, ly - 6, 6, 3); ctx.fillRect(x + 9, ly - 6, 6, 3); ctx.fillRect(x + 18, ly - 6, 4, 3); }
        else ctx.fillRect(x, ly - 6, 22, 3);
        ctx.fillStyle = INK; ctx.fillText(l.text, x + (l.kind === 'ln' ? 26 : 16), ly);
        x += l.iw;
      });
    });
    y += topH - 14;
    ctx.drawImage(img, pad, y, w, h);
    y += h + 18;
    ctx.font = `11px ${FONT}`; ctx.fillStyle = INK;
    srcLines.forEach((l, i) => ctx.fillText(l, pad, y + i * 14));
    ctx.font = `bold 11px ${FONT}`; ctx.fillStyle = '#EE6600'; ctx.textAlign = 'right';
    ctx.fillText('Asia Decoded', W - pad, y + (srcLines.length - 1) * 14);
    cv.adChrome = H - h;
    return cv;
  }

  async function renderTable(card) {
    const table = card.querySelector('table');
    if (!table) return null;
    const head = Array.from(table.querySelectorAll('thead th')).map((th) => th.textContent.trim());
    const body = Array.from(table.querySelectorAll('tbody tr')).filter((tr) => !tr.classList.contains('spacer') && !tr.hidden).map((tr) => ({
      bold: (tr.classList.contains('gdp') && table.id !== 'cpi-table') || tr.classList.contains('grp') || tr.classList.contains('lead'),
      muted: tr.classList.contains('agg'), sep: tr.classList.contains('sep'), sub: tr.classList.contains('sub'), gap: tr.classList.contains('gap'),
      cells: Array.from(tr.cells).map((td) => ({ text: td.dataset.label || td.textContent, neg: td.classList.contains('neg'), bg: td.style.background || '' })),
    }));
    if (!body.length) return null;
    const heat = table.id === 'cpi-heat-table' || table.id === 'cpi-ctab-table';
    const pad = 18, cpad = 10, lineH = 24, gapH = 10, indent = 14;
    const centre = table.id === 'cpi-table' || table.id === 'cpi-movers-table' || heat;
    const m = document.createElement('canvas').getContext('2d');
    m.font = `14px ${FONT}`;
    const colW = head.map((h, j) => {
      const cellW = Math.max(...body.map((r) => (r.cells[j] ? m.measureText(r.cells[j].text).width + (j === 0 && r.sub ? indent : 0) : 0)));
      const hw = j === 0 ? m.measureText(h).width : Math.max(56, Math.min(m.measureText(h).width, 96));
      return Math.ceil(Math.max(cellW, hw) + cpad * 2);
    });
    const headLines = head.map((h, j) => (j === 0 ? [h] : wrap(m, h, colW[j] - cpad * 2)));
    const headH = Math.max(...headLines.map((l) => l.length)) * 17 + 10;
    const tableW = colW.reduce((a, b) => a + b, 0);
    const W = Math.max(tableW + pad * 2, 560);
    const title = (card.querySelector('h2') || {}).textContent || '';
    const units = ((card.querySelector('.ad-top .ad-units') || {}).textContent || '').trim();
    const src = ((card.querySelector('.ad-foot > span') || {}).textContent || '').trim();
    m.font = `11px ${FONT}`;
    const srcLines = wrap(m, src, W - pad * 2 - 110);
    const gaps = body.filter((r) => r.gap).length * gapH;
    const H = pad + 34 + (units ? 22 : 8) + (heat ? 6 : 0) + headH + body.length * lineH + gaps + 14 + srcLines.length * 14 + 12 + pad;
    const cv = document.createElement('canvas'); cv.width = W * SCALE; cv.height = H * SCALE;
    const ctx = cv.getContext('2d'); ctx.scale(SCALE, SCALE);
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H);
    let y = pad + 22;
    ctx.fillStyle = INK; ctx.font = `bold 21px ${FONT}`; ctx.fillText(title, pad, y);
    const xs = []; colW.reduce((x, w) => { xs.push(x); return x + w; }, pad);
    if (heat) { ctx.fillStyle = INK; ctx.fillRect(pad, y + 9, tableW, 1.2); }
    if (units) { y += 26; ctx.font = `13px ${FONT}`; ctx.fillText(units, pad, y); y += 10; } else { y += 12; }
    ctx.font = `bold 14px ${FONT}`;
    headLines.forEach((ls, j) => {
      const off = headH - 10 - ls.length * 17;
      ls.forEach((l, k) => {
        ctx.textAlign = j === 0 ? 'left' : (centre ? 'center' : 'right');
        ctx.fillText(l, j === 0 ? xs[j] + 2 : (centre ? xs[j] + colW[j] / 2 : xs[j] + colW[j] - cpad), y + off + 14 + k * 17);
      });
    });
    y += headH;
    if (!heat) { ctx.fillStyle = INK; ctx.fillRect(pad, y - 1, tableW, 1.2); }
    body.forEach((r) => {
      if (r.gap) y += gapH;
      if (r.sep) { ctx.fillStyle = '#A6A6A6'; ctx.fillRect(pad, y, tableW, 1); }
      ctx.font = `${r.bold ? 'bold ' : ''}14px ${FONT}`;
      r.cells.forEach((c, j) => {
        if (c.bg && j > 0) { ctx.fillStyle = c.bg; ctx.fillRect(xs[j] + 1, y + 1, colW[j] - 2, lineH - 2); }
        ctx.fillStyle = c.bg ? '#1a1a1a' : (c.neg ? '#BD1B21' : (r.muted && j === 0 ? '#868E96' : INK));
        ctx.textAlign = j === 0 ? 'left' : (centre ? 'center' : 'right');
        const x0 = xs[j] + 2 + (j === 0 && r.sub ? indent : 0);
        ctx.fillText(c.text, j === 0 ? x0 : (centre ? xs[j] + colW[j] / 2 : xs[j] + colW[j] - cpad), y + 16);
      });
      y += lineH;
      if (!heat) { ctx.fillStyle = '#D9D9D9'; ctx.fillRect(pad, y - 1, tableW, 1); }
    });
    if (heat) { y += 6; ctx.fillStyle = INK; ctx.fillRect(pad, y, tableW, 1.2); }
    ctx.textAlign = 'left';
    y += 18; ctx.font = `11px ${FONT}`; ctx.fillStyle = INK;
    srcLines.forEach((l, i) => ctx.fillText(l, pad, y + i * 14));
    ctx.font = `bold 11px ${FONT}`; ctx.fillStyle = '#EE6600'; ctx.textAlign = 'right';
    ctx.fillText('Asia Decoded', W - pad, y + (srcLines.length - 1) * 14);
    return cv;
  }

  // ---- PNG pop-up (house style): Shape, For, Copy, Download, close ----
  const SHAPES = [['shown', 'As shown', 0], ['wide', 'Wide 16:9', 16 / 9], ['43', '4:3', 4 / 3], ['sq', 'Square', 1], ['tall', 'Tall 4:5', 4 / 5]];
  const FOR = [['substack', 'Substack', 728, 2], ['slides', 'Slides', 960, 2], ['pdf', 'PDF / Word', 640, 3], ['screen', 'As on screen', 0, 2]];
  const pageRedraw = () => {
    const pg = Array.from(document.querySelectorAll('.jg-page')).find((n) => !n.hidden);
    const id = pg ? pg.id : '';
    const f = { gdp: 'redrawGdp', inflation: 'redrawCpi', fiscal: 'redrawFiscal', financial: 'redrawFinancial', trade: 'redrawTrade', alt: 'redrawAlt' }[id];
    try { if (f && J[f]) J[f](); } catch (e) { /* best effort */ }
  };
  // Redraw the chart at the chosen layout width (and chart height for a shape), capture it, then put the page back.
  async function renderAt(card, opt) {
    const box = card.querySelector('.jg-chart'), svg0 = box && box.querySelector('svg');
    if (!box || !svg0) return null;
    const pad = 18, screenW = card.getBoundingClientRect().width;
    const layoutW = opt.width || Math.round(screenW);
    const shownH = svg0.viewBox.baseVal.height;
    const keep = { w: box.style.width, h: box.dataset.h, ov: card.style.overflow };
    try {
      card.style.overflow = 'hidden';
      box.style.width = (layoutW - pad * 2) + 'px';
      box.dataset.h = shownH;
      pageRedraw();
      let cv = await render(card, opt.scale);
      if (opt.aspect && cv) {
        const totalH = layoutW / opt.aspect, chartH = Math.max(160, Math.round(totalH - cv.adChrome));
        box.dataset.h = chartH; pageRedraw();
        cv = await render(card, opt.scale);
      }
      return cv;
    } finally {
      box.style.width = keep.w; if (keep.h == null) delete box.dataset.h; else box.dataset.h = keep.h; card.style.overflow = keep.ov;
      pageRedraw();
    }
  }
  function popup(card, isTable) {
    document.querySelectorAll('.ad-pop-bg').forEach((n) => n.remove());
    const st = { shape: 'shown', for: 'substack' };
    const bg = document.createElement('div'); bg.className = 'ad-pop-bg';
    bg.style.height = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight) + 'px';
    const pop = document.createElement('div'); pop.className = 'ad-pop'; pop.setAttribute('role', 'dialog');
    pop.style.top = Math.max(8, card.getBoundingClientRect().top + window.scrollY - 8) + 'px';
    const title = ((card.querySelector('h2') || {}).textContent || 'chart').trim();
    const head = document.createElement('div'); head.className = 'ad-pop-head';
    const hb = document.createElement('b'); hb.textContent = 'PNG: ' + title;
    const x = document.createElement('button'); x.type = 'button'; x.className = 'ad-x2'; x.textContent = '✕'; x.setAttribute('aria-label', 'Close');
    head.append(hb, x);
    const ctl = document.createElement('div'); ctl.className = 'ad-pop-ctl';
    const group = (label, items, key) => {
      const g = document.createElement('div'); g.className = 'grp';
      const l = document.createElement('span'); l.className = 'lab'; l.textContent = label; g.appendChild(l);
      items.forEach(([id, name]) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'ad-pill'; b.textContent = name;
        b.setAttribute('aria-pressed', String(st[key] === id));
        b.addEventListener('click', () => { st[key] = id; g.querySelectorAll('.ad-pill').forEach((n) => n.setAttribute('aria-pressed', String(n === b))); draw(); });
        g.appendChild(b);
      });
      return g;
    };
    if (!isTable) ctl.append(group('Shape', SHAPES, 'shape'), group('For', FOR, 'for'));
    const act = document.createElement('div'); act.className = 'grp';
    const copy = document.createElement('button'); copy.type = 'button'; copy.className = 'ad-pill'; copy.textContent = 'Copy';
    const dl = document.createElement('button'); dl.type = 'button'; dl.className = 'ad-pill'; dl.textContent = 'Download';
    const size = document.createElement('span'); size.className = 'ad-dim';
    act.append(copy, dl, size); ctl.appendChild(act);
    const img = document.createElement('img'); img.alt = title;
    pop.append(head, ctl, img); bg.appendChild(pop); document.body.appendChild(bg);
    let cv = null, busy = false;
    async function draw() {
      if (busy) return; busy = true; size.textContent = '…';
      try {
        if (isTable) cv = await renderTable(card);
        else {
          const sh = SHAPES.find((s) => s[0] === st.shape), fo = FOR.find((f) => f[0] === st.for);
          cv = await renderAt(card, { width: fo[2], scale: fo[3], aspect: sh[2] });
        }
        if (cv) { img.src = cv.toDataURL('image/png'); size.textContent = `${cv.width} × ${cv.height} px`; }
      } catch (e) { size.textContent = 'PNG failed'; }
      finally { busy = false; }
    }
    const blob = () => new Promise((ok) => cv.toBlob(ok, 'image/png'));
    copy.addEventListener('click', async () => {
      if (!cv) return;
      try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': await blob() })]); copy.textContent = 'Copied'; }
      catch (e) { copy.textContent = 'Copy blocked: use Download'; }
      setTimeout(() => { copy.textContent = 'Copy'; }, 2500);
    });
    dl.addEventListener('click', async () => {
      if (!cv) return;
      const a = document.createElement('a'); a.href = URL.createObjectURL(await blob());
      a.download = title.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_').toLowerCase() + '.png';
      document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    });
    const close = () => { bg.remove(); document.removeEventListener('keydown', esc); };
    const esc = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', esc);
    x.addEventListener('click', close);
    bg.addEventListener('click', (e) => { if (e.target === bg) close(); });
    draw();
  }

  // ---- Expand arrow (house style): ⤢ / ⤡ after the brand mark; the card takes the full row, 440px tall, at the top of its row ----
  const xcards = [];
  function setIcon(card, open) {
    const x = card.querySelector('.ad-x'); if (!x) return;
    x.textContent = open ? '⤡' : '⤢'; x.title = open ? 'Collapse' : 'Expand'; x.setAttribute('aria-label', x.title);
  }
  function toggle(card) {
    const open = !card.classList.contains('ad-expanded');
    xcards.forEach((c) => { if (c !== card && c.classList.contains('ad-expanded')) { c.classList.remove('ad-expanded'); setIcon(c, false); } });
    card.classList.toggle('ad-expanded', open); setIcon(card, open);
    requestAnimationFrame(() => { pageRedraw(); markFull(); try { card.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) { /* older browsers */ } });
  }
  function markFull() {
    xcards.forEach((c) => {
      const item = c.parentElement && c.parentElement.classList.contains('ad-stack') ? c.parentElement : c;
      const grid = item.parentElement, sib = grid && grid.classList.contains('jg-grid') ? Array.from(grid.children) : [];
      const top = item.getBoundingClientRect().top;
      const shared = sib.length > 1 && sib.some((n) => n !== item && Math.abs(n.getBoundingClientRect().top - top) < 2);
      c.classList.toggle('ad-full', !shared && !c.classList.contains('ad-expanded'));
      const x = c.querySelector('.ad-x'); if (x) x.hidden = !shared && !c.classList.contains('ad-expanded');
    });
  }
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || document.querySelector('.ad-pop-bg')) return;
    let any = false;
    xcards.forEach((c) => { if (c.classList.contains('ad-expanded')) { c.classList.remove('ad-expanded'); setIcon(c, false); any = true; } });
    if (any) { pageRedraw(); markFull(); }
  });

  // Title row: wrap a bare h2 so the PNG pill can sit at its right end.
  function titleRow(card) {
    let head = card.querySelector(':scope > .jg-cardhead');
    if (!head) {
      const h2 = card.querySelector(':scope > h2'); if (!h2) return null;
      head = document.createElement('div'); head.className = 'jg-cardhead ad-titlerow'; h2.replaceWith(head); head.appendChild(h2);
    }
    let tr = head.querySelector(':scope > .ad-tr');
    if (!tr) {
      tr = document.createElement('div'); tr.className = 'ad-tr';
      Array.from(head.children).slice(1).forEach((n) => tr.appendChild(n));
      head.classList.add('ad-titlerow'); head.appendChild(tr);
    }
    return tr;
  }

  document.querySelectorAll('.jg-card:not(.ad-duo)').forEach((card) => {
    const isTable = !card.querySelector('.jg-chart') && card.querySelector('table');
    if (!card.querySelector('.jg-chart') && !isTable) return;
    const tr = titleRow(card);
    if (tr) {
      const b = document.createElement('button'); b.className = 'ad-pill ad-png'; b.type = 'button'; b.textContent = 'PNG';
      b.setAttribute('aria-label', isTable ? 'Save this table as a PNG' : 'Save this chart as a PNG');
      b.addEventListener('click', () => popup(card, isTable));
      tr.appendChild(b);
    }
    const foot = card.querySelector('.ad-foot'), brand = foot && foot.querySelector('.ad-brand');
    if (brand) {
      const right = document.createElement('span'); right.className = 'ad-right';
      const x = document.createElement('button'); x.type = 'button'; x.className = 'ad-x';
      x.addEventListener('click', () => toggle(card));
      brand.replaceWith(right); right.append(brand, x);
      card.classList.add('ad-hasx'); xcards.push(card); setIcon(card, false);
    }
  });
  markFull(); window.addEventListener('resize', markFull);
  document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('[role=tab], .jg-tabs button')) requestAnimationFrame(markFull); });
})();
