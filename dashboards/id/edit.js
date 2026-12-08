// Edit text in place: editors get an "Edit text" button in the page header. In edit mode, headings, card titles,
// notes, footnotes and table notes become editable; each change is saved to the dashboard's store (edits/<key>) and
// shown to everyone who opens the page. Text that holds data marks (numbers drawn from datasets) is left alone, so
// an edit can never freeze a figure. Stored text is cleaned to plain text with bold, italics and line breaks.
(() => {
  const root = document.getElementById('dash-root') || document;
  const SEL = ['h1', '.jg-card > h2', '.jg-cardhead h2', '.ad-notes h2', '.ad-notes li', '.jg-note', '.jg-foot', '.jg-notes li', '.ad-foot > span:first-child'];
  const KEEP = new Set(['B', 'STRONG', 'I', 'EM', 'BR']);
  let db = null, editing = false;
  const stored = new Map();

  // a stable key for an element: nearest id, then the selector and its position within that id's element
  function keyOf(el) {
    const host = el.closest('[id]');
    const hid = host ? host.id : 'root';
    const sel = SEL.find((s) => el.matches(s)) || el.tagName.toLowerCase();
    const peers = Array.from((host || root).querySelectorAll(sel)).filter((n) => (n.closest('[id]') || null) === host);
    return `${hid}~${sel.replace(/[^a-z0-9]+/gi, '_')}~${Math.max(0, peers.indexOf(el))}`.slice(0, 190);
  }
  function editable() {
    return Array.from(root.querySelectorAll(SEL.join(','))).filter((el) => !el.querySelector('[data-source],[data-field],svg,button,input,select') && !el.closest('button'));
  }
  // allow only text, bold, italics and line breaks
  function clean(html) {
    const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
    const out = document.createElement('div');
    (function walk(src, dst) {
      src.childNodes.forEach((n) => {
        if (n.nodeType === 3) dst.appendChild(document.createTextNode(n.textContent));
        else if (n.nodeType === 1) {
          if (KEEP.has(n.tagName)) { const e = document.createElement(n.tagName === 'STRONG' ? 'B' : n.tagName === 'EM' ? 'I' : n.tagName); dst.appendChild(e); walk(n, e); } else walk(n, dst);
        }
      });
    })(doc.body.firstChild, out);
    return out.innerHTML.slice(0, 20000);
  }
  function apply() {
    editable().forEach((el) => {
      const k = keyOf(el);
      if (!el.dataset.edOrig) el.dataset.edOrig = el.innerHTML;
      const v = stored.get(k);
      const html = v != null ? clean(v) : el.dataset.edOrig;
      if (el.innerHTML !== html && document.activeElement !== el) el.innerHTML = html;
    });
  }
  async function save(el) {
    if (!db) return;
    const k = keyOf(el), html = clean(el.innerHTML), orig = el.dataset.edOrig;
    try {
      if (html === orig) { if (stored.has(k)) await db.doc(`edits/${k}`).delete(); stored.delete(k); return; }
      if (stored.get(k) === html) return;
      await db.doc(`edits/${k}`).set({ html, at: new Date().toISOString() });
      stored.set(k, html);
      el.classList.remove('ed-err');
    } catch (e) { el.classList.add('ed-err'); el.title = 'Not saved'; }
  }
  function setMode(on) {
    editing = on;
    root.classList.toggle('ed-on', on);
    editable().forEach((el) => {
      if (on) { el.setAttribute('contenteditable', 'true'); el.addEventListener('blur', onBlur); el.addEventListener('keydown', onKey); }
      else { el.removeAttribute('contenteditable'); el.removeEventListener('blur', onBlur); el.removeEventListener('keydown', onKey); }
    });
    const b = document.getElementById('ed-toggle');
    if (b) { b.textContent = on ? 'Done editing' : 'Edit text'; b.setAttribute('aria-pressed', String(on)); }
  }
  function onBlur(e) { save(e.currentTarget); }
  function onKey(e) {
    if (e.key === 'Escape') { e.currentTarget.blur(); }
    if (e.key === 'Enter' && /^H[1-6]$/.test(e.currentTarget.tagName)) { e.preventDefault(); e.currentTarget.blur(); }
  }

  (async () => {
    const user = await window.claude?.use?.('user');
    db = await window.claude?.use?.('db');
    if (!db) return;
    db.collection('edits').onSnapshot((snap) => {
      stored.clear();
      snap.docs.forEach((d) => { const v = d.data(); if (v && typeof v.html === 'string') stored.set(d.id, v.html); });
      apply();
    }, () => {});
    // re-apply after tab switches and redraws that rebuild text
    new MutationObserver(() => { if (!editing) apply(); }).observe(root, { subtree: true, childList: true });
    const can = user ? await user.canEdit() : false;
    if (!can) return;
    const head = root.querySelector('.jg-head');
    if (!head || document.getElementById('ed-toggle')) return;
    const b = document.createElement('button');
    b.id = 'ed-toggle'; b.type = 'button'; b.className = 'ad-pill ed-toggle'; b.textContent = 'Edit text'; b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => setMode(!editing));
    head.appendChild(b);
  })();
})();
