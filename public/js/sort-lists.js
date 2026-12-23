// ↕️ Sorting for every list in the control page. It only changes the order you SEE: the saved order (and anything that
// depends on it) stays as it is. Each list remembers its choice in this browser.
//  • Lists: SortLists.bar(key, options, redraw) makes the “Sort” menu, SortLists.sort(key, options, list) the sorted copy.
//    options: [[id, label, get(item), 'desc'?], …] — one without get() is the list's own order.
//  • Tables: <table data-sortable="key"> gets clickable headings. A cell can say what to sort by with data-v="…".
(function (root) {
  const mem = {}, load = k => { if (k in mem) return mem[k]; try { return root.localStorage.getItem('cheevo.sort.' + k) || ''; } catch (e) { return ''; } };
  const store = (k, v) => { mem[k] = v; try { root.localStorage.setItem('cheevo.sort.' + k, v); } catch (e) { /* storage blocked: kept until the page closes */ } };
  const blank = v => v == null || v === '' || v === '—' || (typeof v === 'number' && isNaN(v));
  const num = v => typeof v === 'number' ? v : typeof v === 'boolean' ? +v : /^-?\d+(\.\d+)?$/.test(String(v).trim()) ? +v : null;
  // Names: capitals and accents don't matter, a leading ! or emoji neither, and 9 comes before 10.
  const word = s => { s = String(s).trim(); return s.replace(/^[^\p{L}\p{N}]+/u, '') || s; };
  function compare(a, b, desc) {
    if (blank(a) || blank(b)) return blank(a) && blank(b) ? 0 : blank(a) ? 1 : -1; // empty ones last, either way
    const x = num(a), y = num(b), d = x !== null && y !== null ? x - y : word(a).localeCompare(word(b), undefined, { sensitivity: 'base', numeric: true });
    return desc ? -d : d;
  }
  const pick = (key, opts) => opts.find(o => o[0] === load(key)) || opts[0];
  // top(item): keeps these above the rest (e.g. one you've just added and are still filling in).
  function sort(key, opts, list, top) {
    const o = pick(key, opts); if (!o || !o[2]) return list.slice();
    return list.map((it, i) => ({ it, i, t: top && top(it) ? 0 : 1, v: o[2](it) })).sort((a, b) => a.t - b.t || (a.t ? compare(a.v, b.v, o[3] === 'desc') : 0) || a.i - b.i).map(x => x.it);
  }
  function bar(key, opts, redraw) {
    const l = document.createElement('label'); l.className = 'sl-bar'; l.append('↕ Sort ');
    const s = document.createElement('select'); s.setAttribute('aria-label', 'Sort this list');
    for (const [id, label] of opts) { const o = document.createElement('option'); o.value = id; o.textContent = label; s.append(o); }
    s.value = pick(key, opts)[0]; s.onchange = () => { store(key, s.value); redraw(); }; s.onclick = e => e.stopPropagation();
    l.append(s); return l;
  }

  // ---- tables
  function cell(td) {
    if (!td) return '';
    if (td.dataset.v !== undefined) return td.dataset.v;
    const c = td.querySelector('input,select'); if (!c) return td.textContent.trim();
    return c.type === 'checkbox' ? (c.checked ? 1 : 0) : c.tagName === 'SELECT' ? (c.selectedOptions[0] ? c.selectedOptions[0].textContent : '') : c.value;
  }
  function table(t) {
    const head = t.querySelector('tr'), key = 't.' + t.dataset.sortable; if (!head || !head.querySelector('th')) return;
    const rows = [...t.querySelectorAll('tr')].filter(r => r !== head), body = rows[0] && rows[0].parentNode, ths = [...head.children];
    const names = ths.map(th => th.textContent.trim());
    let [col, dir] = load(key).split('|'); col = names.indexOf(col);
    const draw = () => {
      ths.forEach((th, i) => { if (!th._a) return; th.classList.toggle('on', i === col); th._a.textContent = i === col ? (dir === 'desc' ? ' ▼' : ' ▲') : ' ↕'; th.setAttribute('aria-sort', i !== col ? 'none' : dir === 'desc' ? 'descending' : 'ascending'); });
      if (!body) return;
      const out = rows.map((r, i) => ({ r, i, v: col < 0 ? 0 : cell(r.children[col]) })); if (col >= 0) out.sort((a, b) => compare(a.v, b.v, dir === 'desc') || a.i - b.i);
      if (out.some((x, i) => x.r !== body.children[body.children.length - out.length + i])) body.append(...out.map(x => x.r));
    };
    ths.forEach((th, i) => {
      if (!names[i] || names[i] === '#') return;
      th.classList.add('bt-sth'); th.tabIndex = 0; if (!th.title) th.title = 'Click to sort, again for the other way, a third time for the usual order';
      th._a = document.createElement('span'); th._a.className = 'bt-sarr'; th.append(th._a);
      th.onclick = () => {
        const vals = rows.map(r => cell(r.children[i])).filter(v => !blank(v)), first = vals.length && vals.every(v => num(v) !== null) ? 'desc' : 'asc'; // numbers: biggest first
        if (i !== col) { col = i; dir = first; } else if (dir === first) dir = first === 'asc' ? 'desc' : 'asc'; else col = -1;
        store(key, col < 0 ? '' : names[col] + '|' + dir); draw();
      };
      th.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); th.onclick(); } };
    });
    draw();
  }
  if (root.document) {
    const scan = () => { for (const t of document.querySelectorAll('table[data-sortable]:not([data-sl])')) { t.dataset.sl = '1'; table(t); } };
    new MutationObserver(scan).observe(document.body, { childList: true, subtree: true }); scan();
  }
  root.SortLists = { bar, sort, compare, current: (k, o) => pick(k, o)[0], set: store };
  if (typeof module === 'object' && module.exports) module.exports = root.SortLists;
})(typeof window === 'object' ? window : globalThis);
