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
    let src = null, keepLocal = true, media = null, useMedia = true;
    // m: { mediaToken, media: { count, bytes, added, replaced, same } } when the file was a .zip with media in it
    async function open(s, m) {
      // A file saved with its sign-ins is a full backup for moving PCs: use them, so everything connects by itself.
      src = s; keepLocal = !(s.backup && s.backup.secrets); media = m && m.mediaToken ? m : null; useMedia = true;
      if (s.backup && (s.backup.app !== 'cheevo-studio' || !s.backup.config)) { UI().toast('That file isn’t a Stream Station settings file.'); return; }
      await show();
    }
    async function show() {
      box.innerHTML = '<p class="hint">Reading the file…</p>';
      let p; try { p = await post('/api/restore', Object.assign({ preview: true, keepLocal }, src)); } catch (e) { box.innerHTML = `<p class="error">${esc(e.message)}</p>`; return; }
      const changed = p.groups.filter(g => g.changes || g.signIns);
      const M = media && media.media, mb = n => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
      const mediaRow = M && M.count ? `<label class="check bk-g ${M.added + M.replaced ? '' : 'same'}"><input type="checkbox" class="bk-media" ${M.added + M.replaced && useMedia ? 'checked' : ''} ${M.added + M.replaced ? '' : 'disabled'}>
          <span><b>🎞 Media files</b> <span class="hint">${M.count} file${M.count === 1 ? '' : 's'} (${mb(M.bytes)}) — ${[M.added && `${M.added} new`, M.replaced && `${M.replaced} different from yours (yours are kept in the backups folder)`, M.same && `${M.same} already here`].filter(Boolean).join(', ')}</span></span></label>` : '';
      const from = p.edition === 'tracker' ? 'Cheevo Studio Only' : 'Stream Station';
      box.innerHTML = `<div class="bk-prev">
        <p class="hint">Settings file from <b>${esc(when(p.exportedAt))}</b> (${esc(from)} ${esc(p.version || '')}). ${changed.length || (M && M.added + M.replaced) ? 'Tick what to bring in — everything else stays as it is now:' : '<b>Nothing in it differs from your settings here.</b>'}</p>
        <div class="bk-groups">${mediaRow}${p.groups.map(g => { const n = g.changes + (g.signIns || 0); return `<label class="check bk-g ${n ? '' : 'same'}"><input type="checkbox" data-g="${esc(g.id)}" ${n ? 'checked' : ''} ${n ? '' : 'disabled'}>
          <span><b>${esc(g.label)}</b> <span class="hint">${g.botData ? esc(g.examples[0]) : n ? `${g.changes} changed setting${g.changes === 1 ? '' : 's'}${g.signIns ? ` + ${g.signIns} sign-in${g.signIns === 1 ? '' : 's'}` : ''}${g.examples.length ? ' — ' + esc(g.examples.join(', ')) + (g.changes > g.examples.length ? '…' : '') : ''}` : 'no change'}</span></span></label>`; }).join('')}</div>
        ${!media && p.missingMedia && p.missingMedia.length ? `<p class="tw-warn bk-nomedia"><span>⚠ <b>Videos, pictures and sounds aren’t in this file.</b> Its settings use ${p.missingMedia.length} media file${p.missingMedia.length === 1 ? '' : 's'} that ${p.missingMedia.length === 1 ? 'isn’t' : 'aren’t'} on this PC (e.g. ${p.missingMedia.slice(0, 3).map(esc).join(', ')}), so those stay blank until you add them. To bring them along, export again on the old PC with <b>Include my media files</b> ticked.</span></p>` : ''}
        ${p.notes && p.notes.length ? p.notes.map(n => `<p class="tw-warn bk-note"><span>⚠ ${esc(n)}</span></p>`).join('') : ''}
        ${p.skipped && p.skipped.length ? `<p class="hint">Not used by this app, so left out: ${p.skipped.map(esc).join(', ')}.</p>` : ''}
        <p class="hint bk-safe ${keepLocal ? '' : 'warn'}">🔒 ${keepLocal ? `Passwords, keys and sign-ins on this PC stay exactly as they are${p.kept.length ? ` (and so do the account names that go with them: ${p.kept.map(esc).join(', ')})` : ''}.` : '<b>The sign-ins in this file will replace this PC’s.</b>'}</p>
        ${p.secrets ? `<label class="check"><input type="checkbox" class="bk-usesec" ${keepLocal ? '' : 'checked'}> Also use the sign-ins saved in this file (replaces this PC’s — only for your own backups)</label>` : ''}
        <div class="row"><button class="primary sm bk-go">📂 Import the ticked parts</button><button class="sm bk-all" title="Tick every part (and the media) and import">📦 Import everything</button><button class="sm bk-cancel">Cancel</button></div></div>`;
      const sec = $('.bk-usesec', box); if (sec) sec.onchange = () => { keepLocal = !sec.checked; show(); };
      const mc = $('.bk-media', box); if (mc) mc.onchange = () => { useMedia = mc.checked; };
      $('.bk-cancel', box).onclick = () => { box.innerHTML = ''; src = null; if (opts.onCancel) opts.onCancel(); };
      $('.bk-all', box).onclick = () => { $$('input[data-g]:not(:disabled)', box).forEach(i => { i.checked = true; }); if (mc && !mc.disabled) mc.checked = true; $('.bk-go', box).click(); };
      $('.bk-go', box).onclick = async e => {
        const parts = $$('input[data-g]', box).filter(i => i.checked).map(i => i.dataset.g);
        const withMedia = mc ? mc.checked : !!media; // no media row: just the small extras (e.g. the map list)
        if (!parts.length && !(mc && mc.checked)) { UI().toast('Tick at least one part'); return; }
        const names = p.groups.filter(g => parts.includes(g.id)).map(g => g.label.replace(/^\S+\s/, '')).join(', ');
        const q = parts.length ? `Replace these settings with the file’s? ${names}${withMedia ? ', plus its media files' : ''}. A safety copy of your current settings is saved first${opts.where ? ' (' + opts.where + ')' : ''}.`
          : 'Copy the media files from this backup into your media folder? Any of yours that would be replaced are kept in the backups folder first.';
        if (!await UI().ask(q, 'Import')) return;
        e.target.disabled = true;
        try {
          const r = await post('/api/restore', Object.assign({ parts, keepLocal }, src, withMedia ? { mediaToken: media.mediaToken } : {}));
          const mm = r.media && r.media.added + r.media.replaced ? ` and ${r.media.added + r.media.replaced} media file${r.media.added + r.media.replaced === 1 ? '' : 's'}` : '';
          if (r.restart === 'auto') { UI().toast(`Imported ${r.restored.length} part${r.restored.length === 1 ? '' : 's'}${mm}. Restarting Stream Station to connect your accounts…`); waitThenReload(); }
          else if (r.restart === 'manual') { box.innerHTML = `<p class="tw-warn">✓ Imported${mm}. <b>Close and start Stream Station again</b> (start.bat) so your accounts connect.</p>`; }
          else { UI().toast(`Imported ${r.restored.length} part${r.restored.length === 1 ? '' : 's'}${mm}. Reloading…`); setTimeout(() => location.reload(), 1200); }
        }
        catch (er) { UI().toast(er.message); e.target.disabled = false; }
      };
    }
    // 📦 Import everything: every part that differs, the media and (for your own full backups) the sign-ins — one question.
    async function all(s, m) {
      src = s; media = m && m.mediaToken ? m : null; keepLocal = !(s.backup && s.backup.secrets);
      if (s.backup && (s.backup.app !== 'cheevo-studio' || !s.backup.config)) { UI().toast('That file isn’t a Stream Station settings file.'); return; }
      let p; try { p = await post('/api/restore', Object.assign({ preview: true, keepLocal }, src)); } catch (e) { UI().toast(e.message); return; }
      const parts = p.groups.filter(g => g.changes || g.signIns).map(g => g.id), M = media && media.media;
      const mediaN = M ? M.added + M.replaced : 0;
      const bits = [parts.length ? `${parts.length} part${parts.length === 1 ? '' : 's'} of your settings` : '', mediaN ? `${mediaN} media file${mediaN === 1 ? '' : 's'}` : '', !keepLocal ? 'the sign-ins saved in it' : ''].filter(Boolean);
      if (!media) {
        const go = await UI().ask(`This file has your settings only — no media files in it. To bring media too, make the file with “Include my media files” ticked (a .zip) or with “📦 Back up everything”. ${parts.length ? 'Import its settings now?' : 'Its settings are already the same as yours.'}`, parts.length ? 'Import settings' : 'OK');
        if (!go || !parts.length) return;
      } else if (!bits.length) { UI().toast(`Everything in this backup is already here${M && M.same ? ` (${M.same} media file${M.same === 1 ? '' : 's'} the same)` : ''}.`); return; }
      else if (!await UI().ask(`Import everything from this backup? That's ${bits.join(', ')}${M && M.same ? ` (${M.same} media file${M.same === 1 ? ' is' : 's are'} already here)` : ''}. A safety copy of your current settings is saved first, and any media file of yours that gets replaced is kept in the backups folder.`, 'Import everything')) return;
      box.innerHTML = `<p class="hint">Importing${mediaN ? ` (copying ${mediaN} media file${mediaN === 1 ? '' : 's'})` : ''}…</p>`;
      try {
        const r = await post('/api/restore', Object.assign({ parts, keepLocal }, src, media ? { mediaToken: media.mediaToken } : {}));
        const got = r.media ? r.media.added + r.media.replaced : 0, mm = got ? ` and ${got} media file${got === 1 ? '' : 's'}` : '';
        if (r.restart === 'auto') { UI().toast(`Imported everything (${r.restored.length} part${r.restored.length === 1 ? '' : 's'}${mm}). Restarting Stream Station to connect your accounts…`); waitThenReload(); }
        else if (r.restart === 'manual') box.innerHTML = `<p class="tw-warn">✓ Imported everything${mm}. <b>Close and start Stream Station again</b> (start.bat) so your accounts connect.</p>`;
        else { UI().toast(`Imported everything (${r.restored.length} part${r.restored.length === 1 ? '' : 's'}${mm}). Reloading…`); setTimeout(() => location.reload(), 1200); }
      } catch (e) { box.innerHTML = `<p class="error">${esc(e.message)}</p>`; }
    }
    return { open, all };
  }
  // The app restarts after an import with sign-ins: wait until it answers again, then reload the page.
  function waitThenReload() {
    const t0 = Date.now();
    const poll = () => setTimeout(() => fetch('/api/update', { cache: 'no-store' }).then(r => { if (r.ok && Date.now() - t0 > 4000) location.reload(); else poll(); }).catch(poll), 1000);
    poll();
  }
  // Reads a picked file and opens the preview.
  // A .zip (settings + media) goes to the app first, which keeps the media aside until you confirm.
  async function readFile(f, imp, everything) {
    const head = new Uint8Array(await f.slice(0, 2).arrayBuffer());
    if (/\.zip$/i.test(f.name) || (head[0] === 0x50 && head[1] === 0x4b)) {
      UI().toast(`Reading ${f.name}…`);
      try {
        const r = await fetch('/api/restore/upload', { method: 'POST', headers: { 'Content-Type': 'application/zip' }, body: f });
        const j = await r.json().catch(() => ({})); if (!r.ok || j.error) throw new Error(j.error || r.statusText);
        (everything ? imp.all : imp.open)({ backup: j.backup }, j);
      } catch (e) { UI().toast(e.message); }
      return;
    }
    let b; try { b = JSON.parse(await f.text()); } catch (e) { UI().toast('That file isn’t a settings file (not JSON or a backup .zip).'); return; }
    (everything ? imp.all : imp.open)({ backup: b });
  }
  // “Include my media files” with the folder's size, for both export buttons.
  function mediaCheck(cls) {
    const l = document.createElement('label'); l.className = 'check'; l.style.marginTop = '8px';
    l.innerHTML = `<input type="checkbox" class="${cls}" checked> Include my media files (videos, sounds, images, animations) — saves a <b>.zip</b> <span class="hint bk-msize"></span>`;
    fetch('/api/backup/media-size').then(r => r.json()).then(j => { const h = l.querySelector('.bk-msize'); if (h) h.textContent = j.count ? `(${j.count} file${j.count === 1 ? '' : 's'}, ${j.bytes >= 1048576 ? (j.bytes / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(j.bytes / 1024)) + ' KB'})` : '(your media folder is empty)'; }).catch(() => {});
    return l;
  }

  function build() {
    const c = $('#backup-card'); if (!c) return;
    const bot = !!(UI().config && UI().config.bot); // the tracker-only edition has no chatbot
    c.innerHTML = `<h2>💾 Export settings / 📂 Import settings</h2>
      <p class="hint">Moving to a new PC, or helping another streamer set up? <b>Export</b> saves all your settings — alert styles, overlays, themes${bot ? ', Twitch alerts, chat, chatbot and chat games' : ''} — to one file. <b>Passwords, keys and sign-ins are never in it</b>, so it’s safe to share. On the other PC, press <b>Import</b>, pick the file, check what changes and confirm. Tick <b>Include my media files</b> to save a .zip that also holds your videos, sounds and images — importing that .zip puts them back.</p>
      <div class="row wrap"><button class="primary bk-export">💾 Export settings</button>${bot ? '<button class="bk-full" title="Sign-ins, chatbot viewer data and media included — import it on the new PC and everything connects by itself">📦 Back up everything (move to a new PC)</button>' : ''}<button class="bk-import" title="Pick a file, see what would change and tick the parts you want">📂 Import settings…</button><button class="bk-importall" title="Settings, media files and (in your own full backups) sign-ins — all of it, in one go">📦 Import everything…</button><input type="file" accept=".json,.zip,application/json,application/zip" hidden></div><div class="bk-mrow"></div>
      ${bot ? '<label class="check" style="margin-top:8px"><input type="checkbox" class="bk-bot"> Also include chatbot viewer data (loyalty points, watch hours, quotes, counters) — for moving your own channel, not for sharing</label>' : ''}
      <div class="bk-box"></div>`;
    const imp = importer($('.bk-box', c), { where: bot ? 'Extras tab → Automatic backups' : 'in the backups folder next to the app' }), fileIn = $('input[type=file]', c);
    $('.bk-mrow', c).appendChild(mediaCheck('bk-withmedia'));
    $('.bk-export', c).onclick = () => { const q = [$('.bk-bot', c) && $('.bk-bot', c).checked ? '' : 'bot=0', $('.bk-withmedia', c).checked ? 'media=1' : ''].filter(Boolean).join('&'); location.href = '/api/backup' + (q ? '?' + q : ''); };
    const full = $('.bk-full', c); if (full) full.onclick = async () => { if (await UI().ask('This file includes your sign-ins (Twitch, YouTube, Kick, RetroAchievements key, OBS, AI keys…), your chatbot viewer data and your media. Import it on the new PC and everything is connected the way it is now. Keep it private — never share it.', 'Download')) location.href = '/api/backup?full=1'; };
    let everything = false;
    $('.bk-import', c).onclick = () => { everything = false; fileIn.value = ''; fileIn.click(); };
    $('.bk-importall', c).onclick = () => { everything = true; fileIn.value = ''; fileIn.click(); };
    fileIn.onchange = () => { if (fileIn.files[0]) readFile(fileIn.files[0], imp, everything); };
  }
  (function wait() { if (!UI() || !UI().config) return setTimeout(wait, 200); build(); })();
  window.BackupUI = { importer, readFile, mediaCheck };
})();
