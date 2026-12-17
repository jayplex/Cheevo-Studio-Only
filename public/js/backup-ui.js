// 💾 Export settings / 📂 Import settings (Setup tab; the import part is also used by the Extras tab's backups).
// An export never holds passwords, keys or sign-ins, so it's safe to hand to another streamer. An import shows what
// would change first, asks, and leaves this PC's sign-ins exactly as they are.
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const when = t => { const d = new Date(t); return isNaN(d) ? '?' : d.toLocaleString([], { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); };
  const UI = () => window.CheevoUI;
  const post = (p, b) => fetch(p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok || j.error) throw new Error(j.error || r.statusText); return j; });

  // The import preview inside box: open({ backup } | { name }) asks the app what would change and lists it, ticked.
  function importer(box, opts) {
    opts = opts || {};
    let src = null, keepLocal = true;
    async function open(s) {
      src = s; keepLocal = true;
      if (s.backup && (s.backup.app !== 'cheevo-studio' || !s.backup.config)) { UI().toast('That file isn’t a Stream Station settings file.'); return; }
      await show();
    }
    async function show() {
      box.innerHTML = '<p class="hint">Reading the file…</p>';
      let p; try { p = await post('/api/restore', Object.assign({ preview: true, keepLocal }, src)); } catch (e) { box.innerHTML = `<p class="error">${esc(e.message)}</p>`; return; }
      const changed = p.groups.filter(g => g.changes || g.signIns);
      const from = p.edition === 'tracker' ? 'Cheevo Studio Only' : 'Stream Station';
      box.innerHTML = `<div class="bk-prev">
        <p class="hint">Settings file from <b>${esc(when(p.exportedAt))}</b> (${esc(from)} ${esc(p.version || '')}). ${changed.length ? 'Tick what to bring in — everything else stays as it is now:' : '<b>Nothing in it differs from your settings here.</b>'}</p>
        <div class="bk-groups">${p.groups.map(g => { const n = g.changes + (g.signIns || 0); return `<label class="check bk-g ${n ? '' : 'same'}"><input type="checkbox" data-g="${esc(g.id)}" ${n ? 'checked' : ''} ${n ? '' : 'disabled'}>
          <span><b>${esc(g.label)}</b> <span class="hint">${g.botData ? esc(g.examples[0]) : n ? `${g.changes} changed setting${g.changes === 1 ? '' : 's'}${g.signIns ? ` + ${g.signIns} sign-in${g.signIns === 1 ? '' : 's'}` : ''}${g.examples.length ? ' — ' + esc(g.examples.join(', ')) + (g.changes > g.examples.length ? '…' : '') : ''}` : 'no change'}</span></span></label>`; }).join('')}</div>
        ${p.skipped && p.skipped.length ? `<p class="hint">Not used by this app, so left out: ${p.skipped.map(esc).join(', ')}.</p>` : ''}
        <p class="hint bk-safe ${keepLocal ? '' : 'warn'}">🔒 ${keepLocal ? `Passwords, keys and sign-ins on this PC stay exactly as they are${p.kept.length ? ` (and so do the account names that go with them: ${p.kept.map(esc).join(', ')})` : ''}.` : '<b>The sign-ins in this file will replace this PC’s.</b>'}</p>
        ${p.secrets ? `<label class="check"><input type="checkbox" class="bk-usesec" ${keepLocal ? '' : 'checked'}> Also use the sign-ins saved in this file (replaces this PC’s — only for your own backups)</label>` : ''}
        <div class="row"><button class="primary sm bk-go">📂 Import the ticked parts</button><button class="sm bk-cancel">Cancel</button></div></div>`;
      const sec = $('.bk-usesec', box); if (sec) sec.onchange = () => { keepLocal = !sec.checked; show(); };
      $('.bk-cancel', box).onclick = () => { box.innerHTML = ''; src = null; if (opts.onCancel) opts.onCancel(); };
      $('.bk-go', box).onclick = async e => {
        const parts = $$('input[data-g]', box).filter(i => i.checked).map(i => i.dataset.g);
        if (!parts.length) { UI().toast('Tick at least one part'); return; }
        const names = p.groups.filter(g => parts.includes(g.id)).map(g => g.label.replace(/^\S+\s/, '')).join(', ');
        if (!await UI().ask(`Replace these settings with the file’s? ${names}. A safety copy of your current settings is saved first${opts.where ? ' (' + opts.where + ')' : ''}.`, 'Import')) return;
        e.target.disabled = true;
        try { const r = await post('/api/restore', Object.assign({ parts, keepLocal }, src)); UI().toast(`Imported ${r.restored.length} part${r.restored.length === 1 ? '' : 's'}. Reloading…`); setTimeout(() => location.reload(), 1200); }
        catch (er) { UI().toast(er.message); e.target.disabled = false; }
      };
    }
    return { open };
  }
  // Reads a picked file and opens the preview.
  async function readFile(f, imp) {
    let b; try { b = JSON.parse(await f.text()); } catch (e) { UI().toast('That file isn’t a settings file (not JSON).'); return; }
    imp.open({ backup: b });
  }

  function build() {
    const c = $('#backup-card'); if (!c) return;
    const bot = !!(UI().config && UI().config.bot); // the tracker-only edition has no chatbot
    c.innerHTML = `<h2>💾 Export settings / 📂 Import settings</h2>
      <p class="hint">Moving to a new PC, or helping another streamer set up? <b>Export</b> saves all your settings — alert styles, overlays, themes${bot ? ', Twitch alerts, chat, chatbot and chat games' : ''} — to one file. <b>Passwords, keys and sign-ins are never in it</b>, so it’s safe to share. On the other PC, press <b>Import</b>, pick the file, check what changes and confirm. Media files (videos, sounds, images) aren’t inside: copy the <code>media</code> folder next to the app too.</p>
      <div class="row wrap"><button class="primary bk-export">💾 Export settings</button><button class="bk-import">📂 Import settings…</button><input type="file" accept=".json,application/json" hidden></div>
      ${bot ? '<label class="check" style="margin-top:8px"><input type="checkbox" class="bk-bot"> Also include chatbot viewer data (loyalty points, watch hours, quotes, counters) — for moving your own channel, not for sharing</label>' : ''}
      <div class="bk-box"></div>`;
    const imp = importer($('.bk-box', c), { where: bot ? 'Extras tab → Automatic backups' : 'in the backups folder next to the app' }), fileIn = $('input[type=file]', c);
    $('.bk-export', c).onclick = () => { location.href = '/api/backup' + ($('.bk-bot', c) && $('.bk-bot', c).checked ? '' : '?bot=0'); };
    $('.bk-import', c).onclick = () => { fileIn.value = ''; fileIn.click(); };
    fileIn.onchange = () => { if (fileIn.files[0]) readFile(fileIn.files[0], imp); };
  }
  (function wait() { if (!UI() || !UI().config) return setTimeout(wait, 200); build(); })();
  window.BackupUI = { importer, readFile };
})();
