// Guide tab: shows docs/USER_GUIDE.md (shipped with every update) with a contents list and search.
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const slug = t => t.toLowerCase().replace(/[^\w\s-]/g, '').trim().replace(/\s/g, '-'); // same anchors as GitHub
  let loaded = false;

  function inline(t) {
    return esc(t)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
      .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>')
      .replace(/\[([^\]]+)\]\((#[^)]+)\)/g, '<a href="$2" class="g-jump">$1</a>')
      .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
      .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
  }
  // A small Markdown renderer: headings, paragraphs, lists (nested by indent), tables, quotes, rules.
  function render(md) {
    const lines = md.replace(/\r/g, '').split('\n'), out = [];
    let i = 0;
    const list = () => {
      const html = []; const stack = [];
      while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) {
        const m = /^(\s*)([-*]|\d+\.)\s+(.*)$/.exec(lines[i]); const depth = Math.floor(m[1].length / 2), tag = /\d/.test(m[2]) ? 'ol' : 'ul';
        while (stack.length > depth + 1) html.push(`</li></${stack.pop()}>`);
        if (stack.length < depth + 1) { html.push(`<${tag}>`); stack.push(tag); } else html.push('</li>');
        html.push(`<li>${inline(m[3])}`); i++;
      }
      while (stack.length) html.push(`</li></${stack.pop()}>`);
      return html.join('').replace(/^<\/li>/, '');
    };
    while (i < lines.length) {
      const l = lines[i];
      if (!l.trim()) { i++; continue; }
      let m;
      if ((m = /^(#{1,4})\s+(.*)$/.exec(l))) { const n = m[1].length; out.push(`<h${n} id="${slug(m[2])}">${inline(m[2])}</h${n}>`); i++; continue; }
      if (/^---+\s*$/.test(l)) { out.push('<hr>'); i++; continue; }
      if (/^>/.test(l)) { const q = []; while (i < lines.length && /^>/.test(lines[i])) q.push(lines[i++].replace(/^>\s?/, '')); out.push(`<blockquote>${inline(q.join(' '))}</blockquote>`); continue; }
      if (/^\|/.test(l)) {
        const rows = []; while (i < lines.length && /^\|/.test(lines[i])) rows.push(lines[i++]);
        const cells = r => r.replace(/^\||\|$/g, '').split('|').map(c => c.trim());
        const head = cells(rows[0]), body = rows.slice(2).map(cells);
        out.push(`<table><thead><tr>${head.map(h => `<th>${inline(h)}</th>`).join('')}</tr></thead><tbody>${body.map(r => `<tr>${r.map(c => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
        continue;
      }
      if (/^\s*([-*]|\d+\.)\s+/.test(l)) { out.push(list()); continue; }
      const p = []; while (i < lines.length && lines[i].trim() && !/^(#|>|\||---|\s*([-*]|\d+\.)\s)/.test(lines[i])) p.push(lines[i++]);
      out.push(`<p>${inline(p.join(' '))}</p>`);
    }
    return out.join('\n');
  }

  async function show() {
    const root = $('#guide'); if (!root) return;
    if (loaded) return;
    root.innerHTML = '<p class="hint">Loading the guide…</p>';
    let md;
    try { const r = await fetch('/api/guide'); if (!r.ok) throw new Error(); md = await r.text(); }
    catch (e) { root.innerHTML = '<p class="hint">Couldn’t load the guide. Make sure Cheevo Studio is running.</p>'; return; }
    loaded = true;
    root.innerHTML = `<div class="g-layout"><aside class="g-side"><input id="g-search" type="search" placeholder="🔎 Search the guide…"><div id="g-hits" class="hint"></div><nav id="g-toc"></nav></aside><article class="g-doc" id="g-doc">${render(md)}</article></div>`;
    const doc = $('#g-doc'), toc = $('#g-toc');
    // Contents: the ## sections, minus the guide's own contents list.
    const hs = [...doc.querySelectorAll('h2')].filter(h => h.id !== 'contents');
    toc.innerHTML = hs.map(h => `<a href="#${h.id}" class="g-jump">${esc(h.textContent)}</a>`).join('');
    const tocList = doc.querySelector('#contents'); if (tocList) { const nx = tocList.nextElementSibling; tocList.remove(); if (nx && nx.tagName === 'OL') nx.remove(); }
    root.addEventListener('click', e => {
      const a = e.target.closest('a.g-jump'); if (!a) return;
      e.preventDefault(); const t = doc.querySelector(a.getAttribute('href')); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    // Search: highlight matches and jump to the first one.
    const search = $('#g-search'), hits = $('#g-hits');
    let t = null;
    search.oninput = () => { clearTimeout(t); t = setTimeout(() => {
      doc.querySelectorAll('mark').forEach(m => m.replaceWith(document.createTextNode(m.textContent)));
      doc.normalize();
      const q = search.value.trim(); if (q.length < 2) { hits.textContent = ''; return; }
      const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), marks = [];
      const w = document.createTreeWalker(doc, NodeFilter.SHOW_TEXT), nodes = []; let n; while ((n = w.nextNode())) if (re.test(n.nodeValue)) nodes.push(n);
      for (const node of nodes) {
        const frag = document.createDocumentFragment(); let last = 0; node.nodeValue.replace(re, (m, off) => { frag.append(node.nodeValue.slice(last, off)); const mk = document.createElement('mark'); mk.textContent = m; frag.append(mk); marks.push(mk); last = off + m.length; return m; });
        frag.append(node.nodeValue.slice(last)); node.replaceWith(frag);
      }
      hits.textContent = marks.length ? `${marks.length} match${marks.length > 1 ? 'es' : ''}` : 'No matches';
      if (marks[0]) marks[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 250); };
  }
  window.GuideUI = { show, render };
})();
