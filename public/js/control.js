// Control panel: account, alert designer (with background remover), overlay settings, focus picker, media library.
(function () {
  'use strict';
  const D = window.Defaults, E = window.AlertEngine;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = o => JSON.parse(JSON.stringify(o));
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const getPath = (o, p) => p.split('.').reduce((x, k) => (x == null ? x : x[k]), o);
  const setPath = (o, p, v) => { const ks = p.split('.'); const last = ks.pop(); ks.reduce((x, k) => (x[k] = x[k] || {}), o)[last] = v; };

  let config = null, state = null, media = [];
  let selStyleId = null, selOverlay = 'alerts', lastEdit = 0;

  async function api(path, body) {
    const r = await fetch(path, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || r.statusText);
    return j;
  }
  // Yes/no question in the page itself. (Browser pop-ups don't work everywhere: OBS docks and some app
  // browsers block them silently, which made buttons like "Stop Cheevo Studio" do nothing.)
  function ask(msg, yes, no) {
    return new Promise(res => {
      const w = document.createElement('div'); w.className = 'ask-wrap';
      w.innerHTML = `<div class="ask" role="dialog" aria-modal="true"><p></p><div class="row"><span class="grow"></span><button class="sm" data-n>${no || 'Cancel'}</button><button class="sm primary" data-y>${yes || 'OK'}</button></div></div>`;
      w.querySelector('p').textContent = msg;
      const done = v => { document.removeEventListener('keydown', key, true); w.remove(); res(v); };
      const key = e => { if (e.key === 'Escape') { e.preventDefault(); done(false); } else if (e.key === 'Enter') { e.preventDefault(); done(true); } };
      w.addEventListener('click', e => { if (e.target === w || e.target.closest('[data-n]')) done(false); else if (e.target.closest('[data-y]')) done(true); });
      document.addEventListener('keydown', key, true);
      document.body.appendChild(w); w.querySelector('[data-y]').focus();
    });
  }
  const UI = { ask };
  function toast(msg, ms) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), ms || 2600); }
  async function upload(file) {
    const r = await fetch('/api/upload?name=' + encodeURIComponent(file.name), { method: 'POST', body: file });
    const j = await r.json(); if (!r.ok) throw new Error(j.error || 'Upload failed');
    await loadMedia(); return j.url;
  }
  // The file pickers in the editor are built from this list: refresh them whenever it changes
  // (it can arrive after the editor was first drawn).
  // Every video / sound dropdown on the page: rebuild its options from the current media list, keeping its choice.
  function refreshMediaSelects() {
    for (const s of document.querySelectorAll('select[data-media-kind]')) {
      const audio = s.dataset.mediaKind === 'audio', val = s.value;
      const ok = n => audio ? /\.(mp3|wav|ogg|m4a)$/i.test(n) : !/\.(mp3|wav|ogg|m4a)$/i.test(n);
      const list = media.filter(m => ok(m.name));
      const keep = [...s.options].filter(o => o.value && !o.value.startsWith('/media/')); // built-in sounds and other non-library choices
      s.innerHTML = '<option value="">— none —</option>';
      for (const o of keep) s.appendChild(o);
      for (const m of list) s.appendChild(new Option(m.name, m.url));
      if (val && ![...s.options].some(o => o.value === val)) s.appendChild(new Option(decodeURIComponent(val.split('/').pop()), val));
      s.value = val;
    }
  }
  async function loadMedia() {
    media = await api('/api/media'); renderLibrary(); refreshMediaSelects();
    if (config && !pbox._drag && !document.activeElement.closest('#style-editor')) renderEditor();
  }

  const saveAlerts = debounce(() => api('/api/config', { alerts: config.alerts }).catch(e => toast(e.message)), 350);
  const saveOverlays = debounce(() => api('/api/config', { overlays: config.overlays }).catch(e => toast(e.message)), 250);
  function edited(kind) { lastEdit = Date.now(); if (kind === 'alerts') { saveAlerts(); renderLocks(); } else saveOverlays(); }

  // ============================================================ tabs
  $$('#tabs button').forEach(b => b.onclick = () => {
    $$('#tabs button').forEach(x => x.classList.toggle('active', x === b));
    $$('.tab').forEach(t => t.classList.toggle('active', t.id === 'tab-' + b.dataset.tab));
    if (b.dataset.tab === 'alerts') fitPreview();
    if (b.dataset.tab === 'overlays') renderOverlayTab();
    if (b.dataset.tab === 'themes') renderThemes();
    if (b.dataset.tab === 'setup' && window.ObsUI) window.ObsUI.show();
    if (b.dataset.tab === 'guide' && window.GuideUI) window.GuideUI.show();
    location.hash = b.dataset.tab;
  });

  // ============================================================ status + setup
  function renderStatus() {
    const s = state.status;
    $('#status-dot').className = 'dot ' + (s.error ? 'err' : s.running ? 'on' : '');
    $('#status-text').textContent = s.error || s.message || '';
    $('#status-error').textContent = s.error || '';
    $('#btn-start').hidden = s.running; $('#btn-stop').hidden = !s.running;
  }
  function renderNow() {
    const g = state.game, u = state.user;
    let h = '';
    if (u) h += `<div class="now" style="margin-bottom:12px">${u.pic ? `<img src="${esc(u.pic)}">` : ''}<div><div class="big">${esc(u.name)}</div><div class="hint">Rank ${u.rank ? '#' + u.rank.toLocaleString() : '–'} · ${u.points.toLocaleString()} pts · ${u.truePoints.toLocaleString()} RetroPoints</div><div class="hint">${esc(u.richPresence)}</div></div></div>`;
    if (g) h += `<div class="now"><img src="${esc(g.icon)}"><div style="flex:1"><div class="big">${esc(g.title)}</div><div class="hint">${esc(g.console)} · ${g.totals.earned}/${g.totals.count} achievements · ${g.totals.percent}%${g.mastered ? ' · ★ Mastered' : g.beaten ? ' · ✓ Beaten' : ''}</div><div class="progress"><div style="width:${g.totals.percent}%"></div></div>${(g.setSummaries || []).filter(x => !x.isCore).map(x => `<div class="hint" style="margin:6px 0 0">${esc(x.title)} <span class="chip">${esc(x.type)}</span> ${x.totals.earned}/${x.totals.count}${x.mastered ? ' · ★ Mastered' : ''}</div><div class="progress"><div style="width:${x.totals.percent}%;background:#b48cff"></div></div>`).join('')}</div></div>`;
    $('#now').innerHTML = h || '<p class="hint">Nothing yet. Enter your account details and press Start, then launch a game in RetroArch / your emulator.</p>';
  }
  function fillSetup() {
    $('#cfg-username').value = config.username || '';
    $('#cfg-apikey').value = config.apiKey || '';
    $('#upd-auto').checked = !config.updates || config.updates.auto !== false;
    { const u = config.updates || {}, inp = $('#upd-token'); if (inp && document.activeElement !== inp) inp.value = u.token || '';
      const st = $('#upd-token-state'); if (st) st.textContent = u.hasToken ? 'A token is saved.' : 'No token saved — updates are read from the public repository.';
      const d = $('.upd-token'); if (d && u.hasToken && !d.dataset.seen) { d.open = true; d.dataset.seen = 1; } }
    $('#cfg-hardcore').checked = config.hardcoreOnly; $('#cfg-autostart').checked = config.autoStart; $('#cfg-subsets').checked = config.trackSubsets !== false;
  }
  $('#btn-save-account').onclick = async () => {
    try {
      const body = { username: $('#cfg-username').value.trim(), hardcoreOnly: $('#cfg-hardcore').checked, autoStart: $('#cfg-autostart').checked, trackSubsets: $('#cfg-subsets').checked };
      const k = $('#cfg-apikey').value.trim(); if (k && !k.startsWith('••')) body.apiKey = k;
      config = Object.assign(config, await api('/api/config', body));
      await api('/api/start', {}); toast('Saved — tracking started');
    } catch (e) { toast(e.message); }
  };
  $('#btn-start').onclick = () => api('/api/start', {}).catch(e => toast(e.message));
  $('#btn-stop').onclick = () => api('/api/stop', {});
  // ---------------------------------------------------------- updates
  let upd = null;
  // ------------------------------------------------------------ LaunchBox (Setup tab)
  let lbInfo = null, lbSearchOpen = false, lbLastKey = '';
  const LB_LABEL = Object.fromEntries(D.LB_ART);
  async function loadLb() { try { lbInfo = await (await fetch('/api/launchbox')).json(); renderLb(); } catch (e) { /* server restarting */ } }
  function renderLb() {
    const i = lbInfo; if (!i) return;
    $('#lb-enabled').checked = i.enabled;
    $('#lb-body').hidden = !i.enabled;
    if (document.activeElement !== $('#lb-dir')) $('#lb-dir').value = i.configuredDir || '';
    $('#lb-status').innerHTML = !i.enabled ? '' : i.games
      ? `<span class="lb-ok">✓ Connected</span> — ${i.games.toLocaleString()} games on ${i.platforms.length} platforms in <code>${esc(i.dir)}</code>${i.detected ? ' (found automatically)' : ''}.`
      : `<span class="lb-warn">Not connected.</span> ${esc(i.error || '')}`;
    const cur = i.current, box = $('#lb-current');
    if (!i.enabled || !i.games) { box.innerHTML = ''; return; }
    if (!cur) { box.innerHTML = '<p class="hint">Start tracking a game to see its LaunchBox artwork here.</p>'; return; }
    const m = cur.match;
    box.innerHTML = `<div class="lb-match"><div>Now playing <b>${esc(cur.raTitle)}</b> <span class="hint">(${esc(cur.console)})</span><br>` +
      (m ? `→ LaunchBox: <b>${esc(m.title)}</b> <span class="hint">(${esc(m.platform)}, ${m.manual ? 'picked by you' : 'matched automatically'})</span>`
         : cur.override === 'none' ? '→ <span class="lb-warn">LaunchBox turned off for this game</span> — website images are used.'
         : '→ <span class="lb-warn">No match in your LaunchBox library</span> — website images are used.') +
      `</div><span class="grow"></span><button class="sm" data-lb="search">${m ? 'Wrong game? Change…' : 'Pick the game…'}</button>` +
      (cur.override ? '<button class="sm" data-lb="auto">Match automatically</button>' : '') +
      (cur.override !== 'none' ? '<button class="sm" data-lb="none">Use website images for this game</button>' : '') + '</div>' +
      (m ? `<div class="lb-thumbs">${Object.entries(m.art).map(([t, u]) => `<figure><img src="${esc(u)}" loading="lazy"><figcaption>${esc(LB_LABEL[t] || t)}</figcaption></figure>`).join('')}</div>` : '') +
      `<div id="lb-search" ${lbSearchOpen ? '' : 'hidden'}><input id="lb-q" placeholder="Search your LaunchBox library…" value="${esc(cur.raTitle.split('|')[0].replace(/~[^~]*~/g, '').trim())}"><div class="lb-results" id="lb-results"></div></div>` +
      '<p class="hint">Choose which images to use in the <b>Game info</b> and <b>Game art</b> overlays (Overlays tab) and in each alert’s <b>Game artwork</b> section. Box art, title screens and icons switch to LaunchBox automatically when it has them.</p>';
    box.onclick = async e => {
      const b = e.target.closest('[data-lb]'); if (!b) return;
      const a = b.dataset.lb;
      if (a === 'search') { lbSearchOpen = !lbSearchOpen; $('#lb-search').hidden = !lbSearchOpen; if (lbSearchOpen) { $('#lb-q').focus(); lbSearch(); } return; }
      const lbId = a === 'auto' ? '' : a === 'none' ? 'none' : a;
      lbSearchOpen = false;
      lbInfo = await api('/api/launchbox/override', { gameId: cur.raId, lbId }); renderLb(); toast('Saved');
    };
    if (lbSearchOpen) lbSearch();
    let t; $('#lb-q').oninput = () => { clearTimeout(t); t = setTimeout(lbSearch, 200); };
  }
  async function lbSearch() {
    const q = $('#lb-q'); if (!q) return;
    const list = await (await fetch('/api/launchbox/search?q=' + encodeURIComponent(q.value))).json();
    $('#lb-results').innerHTML = list.length ? list.map(g => `<button class="sm" data-lb="${esc(g.id)}">${g.box ? `<img src="/launchbox/file/${encodeURIComponent(g.id)}/box" loading="lazy">` : ''}<span>${esc(g.title)}<small>${esc(g.platform)}</small></span></button>`).join('') : '<p class="hint">No games found.</p>';
  }
  $('#lb-enabled').onchange = async e => { lbInfo = await api('/api/launchbox/scan', { enabled: e.target.checked }); renderLb(); toast(e.target.checked ? (lbInfo.games ? 'Using LaunchBox images' : 'LaunchBox folder not found — enter its location') : 'Using RetroAchievements website images'); };
  $('#lb-scan').onclick = async () => { $('#lb-scan').disabled = true; try { lbInfo = await api('/api/launchbox/scan', { enabled: true, dir: $('#lb-dir').value }); renderLb(); toast(lbInfo.games ? `Found ${lbInfo.games} games` : 'LaunchBox not found'); } finally { $('#lb-scan').disabled = false; } };
  loadLb();
  fetch('/api/update').then(r => r.json()).then(u => { if (u.notice) { upd = Object.assign(upd || u, { notice: u.notice }); renderUpdateNotice(); } }).catch(() => {});

  // After an update (automatic or manual) a banner says what changed, once.
  function renderUpdateNotice() {
    const n = upd && upd.notice, b = $('#upd-banner'); if (!b) return;
    if (!n) { b.hidden = true; return; }
    b.innerHTML = `<div style="font-size:22px">✓</div><div class="grow"><b>Cheevo Studio was updated from ${esc(n.from)} to ${esc(n.to)}. What’s new:</b>${(n.changes || []).length ? `<ul>${n.changes.map(([v, c]) => `<li><b>${esc(v)}</b> — ${esc(c)}</li>`).join('')}</ul>` : ''}</div><button class="sm" id="upd-banner-ok">Got it</button>`;
    b.hidden = false;
    $('#upd-banner-ok').onclick = () => { b.hidden = true; upd.notice = null; api('/api/update/dismiss', {}).catch(() => {}); };
  }
  function renderUpdate() {
    renderUpdateNotice();
    if (!upd) return;
    const u = upd; let h = `Installed version <span class="v">${esc(u.current)}</span>`;
    if (u.restarting) h += ` · <span class="new">Updated — restarting…</span>`;
    else if (u.installing) h += ' · Installing update…';
    else if (u.checking) h += ' · Checking…';
    else if (u.available) h += ` · <span class="new">Version ${esc(u.latest)} is available</span>${u.message ? `<div class="hint">What's new: ${esc(u.message)}</div>` : ''}`;
    else if (u.restartNeeded) h += ` · <span class="new">Updated to ${esc(u.current)}</span> — close and run start.bat again to finish.`;
    else if (u.lastCheck && !u.error) h += ' · Up to date';
    if (u.managedByGit) h += '<div class="hint">This folder is a git checkout — update it with <code>git pull</code>.</div>';
    if (u.error) h += `<div class="err">${esc(u.error)}</div>`;
    if (u.lastCheck) h += `<div class="hint">Last checked ${new Date(u.lastCheck).toLocaleString()}</div>`;
    $('#upd-status').innerHTML = h;
    $('#btn-upd-apply').hidden = !u.available || u.installing || u.managedByGit;
    $('#btn-upd-check').disabled = u.checking || u.installing;
  }
  $('#btn-upd-check').onclick = () => api('/api/update/check', {}).catch(e => toast(e.message));
  $('#btn-upd-apply').onclick = () => { api('/api/update/apply', {}).catch(e => toast(e.message)); toast('Installing update…'); };
  $('#upd-auto').onchange = e => { config.updates = Object.assign({}, config.updates, { auto: e.target.checked }); api('/api/config', { updates: { auto: e.target.checked } }).catch(er => toast(er.message)); };
  const saveToken = async t => {
    try { const r = await api('/api/config', { updates: { token: t } }); if (r && r.config) config = r.config; else { config.updates = Object.assign({}, config.updates, { hasToken: !!t, token: t ? '••••••••' + t.slice(-4) : '' }); }
      $('#upd-token').value = t ? '••••••••' + t.slice(-4) : ''; $('#upd-token-state').textContent = t ? 'Token saved — checking…' : 'Token removed.';
      const s = await api('/api/update/check', {}); $('#upd-token-state').textContent = s.error ? s.error : t ? `Token works — the newest version is ${s.latest}.` : 'Token removed.';
    } catch (er) { toast(er.message); }
  };
  window.KeyEye.attach($('#cfg-apikey'), 'apiKey'); window.KeyEye.attach($('#upd-token'), 'updates.token');
  $('#btn-upd-token').onclick = () => { const v = $('#upd-token').value.trim(); if (!v || v.startsWith('••')) return toast('Paste a token first'); saveToken(v); };
  $('#btn-upd-token-clear').onclick = () => saveToken('');
  // Tell the person what just happened when this page comes back after an update.
  try {
    const was = sessionStorage.getItem('cheevo-version');
    addEventListener('beforeunload', () => { if (upd) sessionStorage.setItem('cheevo-version', upd.current); });
    window._cheevoWas = was;
  } catch (e) { /* storage unavailable */ }

  $('#btn-replay').onclick = async () => { const r = await api('/api/replay', {}); toast(r.ok ? 'Replaying on the alerts overlay' : 'No alert yet this session'); };
  $('#btn-clear').onclick = () => api('/api/clear-alerts', {});
  $('#btn-quit').onclick = async () => {
    if (!await UI.ask('Stop Cheevo Studio? Alerts and overlays stop until you run start.bat again.')) return;
    try { await api('/api/quit', {}); } catch (e) { /* it is already going */ }
    showStopped();
  };
  function showStopped() {
    if (document.getElementById('stopped')) return;
    try { sessionStorage.setItem('cs-stopped', '1'); } catch (e) { /* storage unavailable */ } // (so the app window doesn't start it straight away again)
    const st = document.createElement('div'); st.id = 'stopped'; // covers the page (the page itself stays, so nothing running in it breaks)
    st.style.cssText = 'position:fixed;inset:0;z-index:10000;display:grid;place-items:center;text-align:center;padding:20px;background:var(--bg,#0f1118)';
    st.innerHTML = '<div><h2>Cheevo Studio is stopped</h2><p class="hint">Run <b>start.bat</b> to start it again — this page will come back by itself.</p></div>';
    document.body.appendChild(st);
    try { const s = localStorage.getItem('cs-icon-start'); if (s) { const b = document.createElement('button'); b.className = 'primary'; b.textContent = '▶ Start it again'; b.onclick = () => { b.textContent = 'Starting…'; location.href = s + ':start'; }; st.firstChild.appendChild(b); } } catch (e) { /* storage unavailable */ }
    const again = setInterval(() => fetch('/api/state').then(r => { if (r.ok) { clearInterval(again); location.reload(); } }).catch(() => {}), 2000);
  }

  // ============================================================ field builder
  // Each field: {p: path, l: label, t: type, o: options, min, max, step, full, show(obj)}
  function field(obj, f, onChange) {
    const wrap = document.createElement('label');
    if (f.full) wrap.classList.add('full');
    const val = getPath(obj, f.p);
    const id = 'f' + Math.random().toString(36).slice(2);
    const set = v => { setPath(obj, f.p, v); onChange(f.p, v); };
    switch (f.t) {
      case 'checkbox': {
        wrap.className = 'check' + (f.full ? ' full' : '');
        wrap.innerHTML = `<input type="checkbox" ${val ? 'checked' : ''}> ${esc(f.l)}`;
        $('input', wrap).onchange = e => set(e.target.checked);
        return wrap;
      }
      case 'select': case 'font': {
        const opts = f.t === 'font' ? D.FONTS : f.o;
        const opt = o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(val) ? 'selected' : ''}>${esc(l)}</option>`; };
        wrap.innerHTML = `${esc(f.l)}<select>${opts.map(o => o && o.group ? `<optgroup label="${esc(o.group)}">${o.items.map(opt).join('')}</optgroup>` : opt(o)).join('')}</select>`;
        const s = $('select', wrap);
        if (f.t === 'font') { s.style.fontFamily = `'${val}'`; E.loadFont(val); }
        s.onchange = e => { const v = typeof val === 'number' ? +e.target.value : e.target.value; if (f.t === 'font') { E.loadFont(v); s.style.fontFamily = `'${v}'`; } set(v); };
        return wrap;
      }
      case 'range': {
        const rv = val == null || val === '' ? (f.def != null ? f.def : f.min) : val; // nothing saved yet: show the default
        // Times stored in milliseconds get a box you can type into: “8000”, “8000ms”, “8s”, “1.5 sec” or “1m” — all saved as ms.
        if (/\(ms\b/i.test(f.l) || /Ms$/.test(f.p) || f.ms) {
          const secs = v => (Math.round(+v / 10) / 100).toLocaleString() + ' s';
          wrap.innerHTML = `${esc(f.l)}<div class="field-range"><input type="range" min="${f.min}" max="${f.max}" step="${f.step || 1}" value="${rv}"><input type="text" class="ms-in" value="${rv}" title="Type milliseconds (8000) or seconds (8s)" spellcheck="false"></div><div class="ms-hint hint">= ${secs(rv)} · type 8000 or 8s</div>`;
          const r = $('input[type=range]', wrap), t = $('.ms-in', wrap), h = $('.ms-hint', wrap);
          const show = v => { h.textContent = `= ${secs(v)} · type 8000 or 8s`; };
          const parse = str => {
            const m = String(str).trim().toLowerCase().replace(',', '.').match(/^(\d*\.?\d+)\s*(ms|msec|millis(econds?)?|s|sec|secs|seconds?|m|min|mins|minutes?)?$/);
            if (!m) return null; const n = parseFloat(m[1]), u = m[2] || 'ms';
            return Math.round(/^m(in|ins|inutes?)?$/.test(u) ? n * 60000 : /^s/.test(u) ? n * 1000 : n);
          };
          r.oninput = () => { t.value = r.value; t.classList.remove('bad'); show(r.value); set(+r.value); };
          const commit = () => {
            const v = parse(t.value); if (v == null) { t.classList.add('bad'); h.textContent = 'Couldn’t read that — try 8000 or 8s'; return; }
            const c = Math.max(+f.min, Math.min(+f.max, v)); t.classList.remove('bad'); t.value = c; r.value = c; show(c); set(c);
            if (c !== v) toast(`Kept between ${secs(f.min)} and ${secs(f.max)}`);
          };
          t.onchange = commit; t.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); commit(); t.blur(); } };
          return wrap;
        }
        wrap.innerHTML = `${esc(f.l)}<div class="field-range"><input type="range" min="${f.min}" max="${f.max}" step="${f.step || 1}" value="${rv}"><output>${rv}</output></div>`;
        const r = $('input', wrap), o = $('output', wrap);
        r.oninput = () => { o.textContent = r.value; set(+r.value); };
        return wrap;
      }
      case 'number': {
        wrap.innerHTML = `${esc(f.l)}<input type="number" ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''} step="${f.step || 1}" value="${val}">`;
        $('input', wrap).oninput = e => set(+e.target.value || 0);
        return wrap;
      }
      case 'color': {
        const hex = /^#[0-9a-f]{6}/i.test(val) ? val.slice(0, 7) : '#000000';
        wrap.innerHTML = `${esc(f.l)}<div class="field-color"><input type="color" value="${hex}"><input type="text" value="${esc(val)}" placeholder="#hex / rgba()"></div>`;
        const c = $('input[type=color]', wrap), t = $('input[type=text]', wrap);
        c.oninput = () => { t.value = c.value; set(c.value); };
        t.oninput = () => { if (/^#[0-9a-f]{6}$/i.test(t.value)) c.value = t.value; set(t.value); };
        return wrap;
      }
      case 'textarea': {
        wrap.innerHTML = `${esc(f.l)}<textarea spellcheck="false" placeholder="${esc(f.ph || '')}">${esc(val)}</textarea>`;
        $('textarea', wrap).oninput = e => set(e.target.value);
        return wrap;
      }
      case 'multi': {
        wrap.innerHTML = `${esc(f.l)}<div class="multi">${f.o.map(o => `<label class="check"><input type="checkbox" value="${o}" ${(val || []).includes(o) ? 'checked' : ''}> ${o.replace('_', ' ')}</label>`).join('')}</div>`;
        $$('input', wrap).forEach(i => i.onchange = () => set($$('input:checked', wrap).map(x => x.value)));
        return wrap;
      }
      case 'media': {
        const kind = f.o; // 'visual' | 'audio'
        const ok = n => kind === 'audio' ? /\.(mp3|wav|ogg|m4a)$/i.test(n) : !/\.(mp3|wav|ogg|m4a)$/i.test(n);
        wrap.innerHTML = `${esc(f.l)}<div class="field-color"><select><option value="">— none —</option>${media.filter(m => ok(m.name)).map(m => `<option value="${esc(m.url)}" ${m.url === val ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}${val && !media.some(m => m.url === val) ? `<option selected value="${esc(val)}">${esc(val)}</option>` : ''}</select><button type="button" class="sm">Upload…</button><input type="file" hidden accept="${kind === 'audio' ? 'audio/*' : 'video/*,image/*'}"></div>`;
        const s = $('select', wrap), b = $('button', wrap), inp = $('input[type=file]', wrap);
        s.dataset.mediaKind = kind; // refreshMediaSelects() rebuilds the list when files are added or removed
        s.style.flex = '1'; s.onchange = () => set(s.value);
        b.onclick = e => { e.preventDefault(); inp.click(); };
        inp.onchange = async () => { if (!inp.files[0]) return; try { b.textContent = '…'; const url = await upload(inp.files[0]); refreshMediaSelects(); s.value = url; set(url); if (f.after) f.after(); } catch (er) { toast(er.message); } b.textContent = 'Upload…'; };
        return wrap;
      }
      default: {
        wrap.innerHTML = `${esc(f.l)}<input type="text" value="${esc(val)}" placeholder="${esc(f.ph || '')}">`;
        $('input', wrap).oninput = e => set(e.target.value);
        if (f.key) window.KeyEye.attach($('input', wrap), f.key); // 👁 a key or password: hidden, with an eye to check it
        return wrap;
      }
    }
  }
  function section(title, sub, fields, obj, onChange, open) {
    const d = document.createElement('details'); d.className = 'section'; if (open) d.open = true;
    d.innerHTML = `<summary>${esc(title)} <span class="sub">${esc(sub || '')}</span></summary><div class="body"></div>`;
    const body = $('.body', d);
    fields.forEach(f => { if (f instanceof Node) body.appendChild(f); else if (!f.show || f.show(obj)) body.appendChild(field(obj, f, onChange)); });
    return d;
  }

  // ============================================================ alerts: list
  const currentStyle = () => config.alerts.styles.find(s => s.id === selStyleId);
  // Styles are listed in groups by what they're for (unlocks, game beaten, mastery, streaks). Inside a group the
  // first enabled style whose rule matches is the one that plays.
  const KIND_GROUPS = [['achievement', 'Achievement unlocks', 'Each unlock plays the first enabled style here whose rule matches.'], ['mastery', 'Mastery', 'When a game or bonus set is fully completed.'],
    ['beaten', 'Game beaten', 'When the game counts as beaten.'], ['batch', 'Unlock streaks', 'When several unlocks arrive at once.']];
  let collapsedKinds = {}; try { collapsedKinds = JSON.parse(localStorage.getItem('cheevo-style-groups') || '{}'); } catch (e) { /* private mode */ }
  function renderStyleList() {
    const list = $('#style-list');
    const item = s => `<div class="style-item ${s.id === selStyleId ? 'sel' : ''} ${s.enabled ? '' : 'off'}" data-id="${esc(s.id)}">
      <input type="checkbox" ${s.enabled ? 'checked' : ''} title="Enabled"><span class="nm">${esc(s.name)}</span>
      <button class="mini up" title="Higher priority">▲</button><button class="mini down" title="Lower priority">▼</button></div>`;
    const kinds = KIND_GROUPS.concat([...new Set(config.alerts.styles.map(s => s.match.kind))].filter(k => !KIND_GROUPS.some(g => g[0] === k)).map(k => [k, k, '']));
    list.innerHTML = kinds.map(([k, title, hint]) => {
      const styles = config.alerts.styles.filter(s => s.match.kind === k); if (!styles.length) return '';
      const on = styles.filter(s => s.enabled).length, closed = collapsedKinds[k] && !styles.some(s => s.id === selStyleId);
      return `<div class="style-group ${closed ? 'closed' : ''}" data-kind="${esc(k)}"><div class="sg-head" title="${esc(hint)}"><span class="sg-arrow">▸</span><span class="chip ${esc(k)}">${esc(title)}</span><span class="hint" style="margin:0">${on}/${styles.length} on</span></div>
        <div class="sg-body">${styles.map(item).join('')}</div></div>`;
    }).join('');
    $$('.sg-head', list).forEach(h => h.onclick = () => { const g = h.parentElement, k = g.dataset.kind; g.classList.toggle('closed'); collapsedKinds[k] = g.classList.contains('closed'); try { localStorage.setItem('cheevo-style-groups', JSON.stringify(collapsedKinds)); } catch (e) { /* ignore */ } });
    $$('.style-item', list).forEach(el => {
      const id = el.dataset.id, idx = () => config.alerts.styles.findIndex(s => s.id === id);
      el.onclick = e => { if (e.target.tagName === 'INPUT' || e.target.tagName === 'BUTTON') return; selStyleId = id; renderStyleList(); renderEditor(); refreshPreview(true); };
      $('input', el).onchange = e => { config.alerts.styles[idx()].enabled = e.target.checked; edited('alerts'); renderStyleList(); };
      $('.up', el).onclick = () => move(idx(), -1); $('.down', el).onclick = () => move(idx(), 1);
    });
    renderLegendRow();
  }
  // 💎 The built-in ultra-rare alert: offered here when your styles have none (e.g. you deleted it, or restored an old backup).
  function renderLegendRow() {
    const box = $('#legend-row'); if (!box) return;
    const st = config.alerts.styles, has = st.some(s => s.id === 'legendary' || s.id === 'rare-legend-x' || (s.match.kind === 'achievement' && s.match.maxUnlockRate > 0 && s.match.maxUnlockRate <= 1));
    box.className = has ? '' : 'legend-row'; if (has) { box.innerHTML = ''; return; }
    box.innerHTML = `<div class="hint" style="margin:0 0 6px">💎 <b>Ultra-rare alert</b> — a flashy alert just for unlocks almost nobody has.</div><div class="row wrap"><label style="flex:1">For unlocks by at most … % of players<input type="number" id="legend-rate" min="0.01" max="100" step="0.1" value="1"></label><button class="sm primary" id="legend-add">💎 Add ultra-rare alert style</button></div>`;
    $('#legend-add').onclick = () => {
      const rate = Math.max(0.01, Math.min(100, +$('#legend-rate').value || 1)), s = D.legendaryStyle(rate); s.id = uid('legendary');
      let at = st.findIndex(x => x.match.kind === 'achievement' && x.match.maxUnlockRate > 0 && x.match.maxUnlockRate >= rate); if (at < 0) at = st.findIndex(x => x.match.kind === 'achievement');
      st.splice(Math.max(0, at), 0, s); selStyleId = s.id; edited('alerts'); renderStyleList(); renderEditor(); refreshPreview(true);
      toast('Added — it plays for unlocks by ≤ ' + rate + '% of players. Change that under “Only if unlocked by ≤ this % of players”.');
    };
  }
  // Priority only matters among styles of the same kind, so ▲▼ swap with the neighbour in the same group.
  function move(i, d) {
    const a = config.alerts.styles, k = a[i].match.kind;
    const same = a.map((s, n) => s.match.kind === k ? n : -1).filter(n => n >= 0);
    const j = same[same.indexOf(i) + d]; if (j == null) return;
    [a[i], a[j]] = [a[j], a[i]]; edited('alerts'); renderStyleList();
  }
  const uid = base => { let id = (base || 'style').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'style', n = id, i = 2; while (config.alerts.styles.some(s => s.id === n)) n = id + '-' + i++; return n; };
  $('#btn-new-style').onclick = () => { const s = D.makeStyle({ name: 'My alert' }); s.id = uid('my-alert'); config.alerts.styles.unshift(s); selStyleId = s.id; edited('alerts'); renderStyleList(); renderEditor(); refreshPreview(true); };
  $('#btn-dup-style').onclick = () => { const c = currentStyle(); if (!c) return; const s = clone(c); s.id = uid(c.id + '-copy'); s.name = c.name + ' (copy)'; const i = config.alerts.styles.indexOf(c); config.alerts.styles.splice(i, 0, s); selStyleId = s.id; edited('alerts'); renderStyleList(); renderEditor(); };
  $('#btn-del-style').onclick = async () => { const c = currentStyle(); if (!c || !await UI.ask(`Delete “${c.name}”?`)) return; const i = config.alerts.styles.indexOf(c); config.alerts.styles.splice(i, 1); selStyleId = (config.alerts.styles[Math.max(0, i - 1)] || {}).id; edited('alerts'); renderStyleList(); renderEditor(); };
  $('#btn-reset-styles').onclick = async () => { if (!await UI.ask('Replace all styles with the built-in presets?')) return; config = Object.assign(config, await api('/api/reset-styles', {})); selStyleId = config.alerts.styles[0].id; renderAlertsTab(); };
  $('#btn-export').onclick = () => {
    const blob = new Blob([JSON.stringify({ cheevoStudio: 1, alerts: { gapMs: config.alerts.gapMs, batchThreshold: config.alerts.batchThreshold }, styles: config.alerts.styles }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'cheevo-alert-styles.json'; a.click();
  };
  $('#btn-import').onclick = () => $('#import-file').click();
  $('#import-file').onchange = async e => {
    try {
      const j = JSON.parse(await e.target.files[0].text());
      const styles = (j.styles || (Array.isArray(j) ? j : [j])).map(s => { const st = D.makeStyle(s); st.id = uid(st.id); return st; });
      config.alerts.styles = styles.concat(config.alerts.styles); selStyleId = styles[0].id;
      edited('alerts'); renderAlertsTab(); toast(`Imported ${styles.length} style(s). Media files referenced by them must be in your media folder.`);
    } catch (er) { toast('Import failed: ' + er.message); }
    e.target.value = '';
  };
  // Preview size / keep-in-view (remembered in this browser).
  (() => {
    const card = $('.preview-card'), sz = $('#preview-size'), st = $('#preview-sticky');
    let pref = {}; try { pref = JSON.parse(localStorage.getItem('cheevo-preview') || '{}'); } catch (e) { /* private mode */ }
    const apply = () => { card.classList.remove('pv-s', 'pv-l'); if (sz.value !== 'm') card.classList.add('pv-' + sz.value); card.classList.toggle('sticky', st.checked); try { localStorage.setItem('cheevo-preview', JSON.stringify({ size: sz.value, sticky: st.checked })); } catch (e) { /* ignore */ } requestAnimationFrame(() => fitPreview()); };
    sz.value = pref.size || 'm'; st.checked = !!pref.sticky;
    sz.onchange = apply; st.onchange = apply; apply();
  })();
  function applyCanvas() {
    const cv = config.alerts.canvas || (config.alerts.canvas = { width: 1280, height: 720, fit: false, padding: 20 });
    E.setStageSize(cv.width, cv.height);
    pbox.style.aspectRatio = `${cv.width} / ${cv.height}`;
    pbox.closest('.preview-card').style.setProperty('--ar', (cv.width / cv.height).toFixed(4));
    $$('.theme-card .tp').forEach(b => b.style.aspectRatio = `${cv.width} / ${cv.height}`);
    fitPreview();
  }
  function fillCanvasForm() {
    const cv = config.alerts.canvas, key = `${cv.width}x${cv.height}`;
    const preset = [...$('#cv-preset').options].some(o => o.value === key) ? key : 'custom';
    $('#cv-preset').value = preset; $('#cv-custom').hidden = preset !== 'custom';
    $('#cv-w').value = cv.width; $('#cv-h').value = cv.height; $('#cv-fit').checked = !!cv.fit; $('#cv-pad').value = cv.padding ?? 20;
  }
  const canvasChanged = () => { applyCanvas(); edited('alerts'); refreshPreview(); themesBuilt = false; if ($('#tab-themes').classList.contains('active')) renderThemes(); };
  $('#cv-preset').onchange = e => {
    const v = e.target.value; $('#cv-custom').hidden = v !== 'custom';
    if (v !== 'custom') { const [w, h] = v.split('x').map(Number); Object.assign(config.alerts.canvas, { width: w, height: h }); if (w < 1280 && !config.alerts.canvas.fit) { config.alerts.canvas.fit = true; $('#cv-fit').checked = true; toast('Turned on “Fit alert to canvas” for the smaller size'); } }
    fillCanvasForm(); canvasChanged();
  };
  $('#cv-w').oninput = $('#cv-h').oninput = () => { config.alerts.canvas.width = +$('#cv-w').value || 1920; config.alerts.canvas.height = +$('#cv-h').value || 1080; canvasChanged(); };
  $('#cv-fit').onchange = e => { config.alerts.canvas.fit = e.target.checked; canvasChanged(); renderEditor(); };
  $('#cv-pad').oninput = e => { config.alerts.canvas.padding = +e.target.value || 0; canvasChanged(); };
  ['gap', 'batch'].forEach(k => $('#al-' + k).oninput = e => { config.alerts[k === 'gap' ? 'gapMs' : 'batchThreshold'] = +e.target.value || 0; edited('alerts'); });
  $('#al-muted').onchange = e => { config.alerts.muted = e.target.checked; edited('alerts'); };

  // ============================================================ alerts: editor
  const EASINGS = [['cubic-bezier(.2,.9,.3,1.15)', 'Overshoot'], ['cubic-bezier(.2,.8,.2,1)', 'Smooth out'], ['ease-out', 'Ease out'], ['ease-in-out', 'Ease in-out'], ['linear', 'Linear'], ['steps(8)', 'Retro steps (8)'], ['steps(4)', 'Retro steps (4)'], ['cubic-bezier(.68,-0.55,.27,1.55)', 'Back in-out']];
  // Lock buttons above the editor: reflect and toggle the selected style's layer locks.
  function renderLocks() {
    const s = currentStyle(), bc = $('#lock-card'), bm = $('#lock-media'); if (!bc || !bm) return;
    const cl = !!(s && s.position && s.position.locked), ml = !!(s && s.media && s.media.locked), hasMedia = !!(s && s.media && s.media.url);
    bc.textContent = (cl ? '🔒' : '🔓') + ' Card'; bc.classList.toggle('on', cl);
    bm.textContent = (ml ? '🔒' : '🔓') + ' Animation'; bm.classList.toggle('on', ml); bm.disabled = !hasMedia; bm.title = hasMedia ? 'Lock the animation so it stays put — even when you move the card' : 'This style has no animation';
  }
  $('#lock-card').onclick = () => { const s = currentStyle(); if (!s) return; s.position.locked = !s.position.locked; edited('alerts'); renderLocks(); renderEditor(); toast(s.position.locked ? 'Card locked' : 'Card unlocked'); };
  // Locking the animation records exactly where it is now (and, with Fit on, the card's current fit) so nothing jumps.
  $('#lock-media').onclick = async () => {
    const s = currentStyle(); if (!s || !s.media) return;
    if (s.media.locked) { s.media.locked = false; delete s.media.lockAt; edited('alerts'); renderLocks(); renderEditor(); schedulePinned(); toast('Animation unlocked'); return; }
    if (!$('#pin-preview').checked) { $('#pin-preview').checked = true; $('#pin-preview').dispatchEvent(new Event('change')); }
    schedulePinned();
    let m = null, w = null;
    for (let i = 0; i < 30 && !(m && w && m.style.left); i++) { await new Promise(r => setTimeout(r, 150)); m = pstage.querySelector('.ce-media'); w = pstage.querySelector('.ce-wrap'); }
    if (!m || !w) { toast('Couldn’t see the animation in the preview — try again'); return; }
    freezeFit(s);
    const fit = !!(config.alerts.canvas && config.alerts.canvas.fit), p = s.position;
    s.media.lockAt = { fit, ax: parseFloat(m.style.left) || 0, ay: parseFloat(m.style.top) || 0, k: +m.dataset.fit || 1,
      f: fit ? +w.dataset.fit || 1 : 0, cx: parseFloat(w.style.left) || 0, cy: parseFloat(w.style.top) || 0, fitX: +p.fitX || 0, fitY: +p.fitY || 0, fitScale: +p.fitScale || 1 };
    s.media.locked = true; edited('alerts'); renderLocks(); renderEditor(); schedulePinned();
    toast('Animation locked — it stays put when you move or resize the card');
  };
  function renderEditor() {
    renderLocks();
    const host = $('#style-editor'); host.innerHTML = '';
    const s = currentStyle(); if (!s) { host.innerHTML = '<div class="card hint">Select or create a style.</div>'; return; }
    const ch = (p) => { edited('alerts'); if (p === 'name' || p === 'enabled' || p === 'match.kind') renderStyleList(); if (p === 'match.kind' || p === 'media.key.mode' || p === 'sound.url') renderEditor(); refreshPreview(); };
    const ach = o => o.match.kind === 'achievement';
    const open = host.dataset.open ? JSON.parse(host.dataset.open) : [0];

    const tok = document.createElement('div'); tok.className = 'full';
    tok.innerHTML = '<div class="hint">Tokens (click to copy):</div><div class="tokens">' + Object.entries(D.TOKENS).map(([k, v]) => `<code title="${esc(v)}">{${k}}</code>`).join('') + '</div>';
    $$('code', tok).forEach(c => c.onclick = () => { navigator.clipboard && navigator.clipboard.writeText(c.textContent); toast('Copied ' + c.textContent); });

    const lbNote = document.createElement('p'); lbNote.className = 'hint full';
    const lbCur = state && state.game && state.game.launchbox;
    lbNote.innerHTML = lbCur ? `Linked to <b>${esc(lbCur.title)}</b> in LaunchBox (${Object.keys(lbCur.art).length} kinds of artwork). Change the link on the Setup tab.`
      : 'Uses the current game’s artwork from your LaunchBox library. Set up LaunchBox on the Setup tab; alerts without a match simply leave the artwork out.';
    const testSnd = document.createElement('div'); testSnd.style.alignSelf = 'end'; testSnd.style.marginBottom = '8px';
    testSnd.innerHTML = '<button class="sm">▶ Test sound</button>';
    let testing = null;
    testSnd.firstChild.onclick = () => { if (testing) { testing.stop(); testing = null; } if (s.sound.url) testing = E.playClip(s.sound.url, Object.assign({}, s.sound, { delayMs: 0 })); else if (s.sound.synth) RetroFX.playSynth(s.sound.synth, s.sound.volume); else toast('No sound chosen'); };
    // Length of the chosen file, shown next to the trim settings.
    const sndInfo = document.createElement('p'); sndInfo.className = 'hint full'; sndInfo.style.margin = '0';
    if (s.sound.url) { const a = new Audio(); a.preload = 'metadata'; a.onloadedmetadata = () => { if (isFinite(a.duration)) sndInfo.textContent = `This file is ${a.duration.toFixed(2)} s long. Leave “Play for” at 0 to play all of it.`; }; a.src = s.sound.url; }
    // Sound browser: every built-in sound as a chip — click to hear it and pick it.
    const sndBrowse = document.createElement('details'); sndBrowse.className = 'snd-browse full';
    const total = D.SOUND_GROUPS.reduce((n, g) => n + g.items.length, 0);
    sndBrowse.innerHTML = `<summary>Browse all ${total} built-in sounds (click one to hear it and use it)</summary>` + D.SOUND_GROUPS.map(g =>
      `<div class="snd-group"><div class="hint">${esc(g.group)}</div><div class="snd-chips">${g.items.map(([v, l]) => `<button class="sm ${v === s.sound.synth ? 'on' : ''}" data-snd="${esc(v)}">♪ ${esc(l)}</button>`).join('')}</div></div>`).join('') +
      `<div class="snd-chips" style="margin-top:8px"><button class="sm ${s.sound.synth === 'random' ? 'on' : ''}" data-snd="random">🎲 Random every alert</button><button class="sm" data-snd="">Silence</button></div>`;
    sndBrowse.ontoggle = () => $$('[data-snd]', sndBrowse).forEach(x => x.classList.toggle('on', x.dataset.snd === s.sound.synth && !!x.dataset.snd));
    sndBrowse.onclick = e => {
      const b = e.target.closest('[data-snd]'); if (!b) return;
      const v = b.dataset.snd; s.sound.synth = v;
      if (v && !s.sound.url) RetroFX.playSynth(v, s.sound.volume);
      if (v && s.sound.url) toast('A sound file is chosen, so it plays instead. Clear the file to use this sound.');
      $$('[data-snd]', sndBrowse).forEach(x => x.classList.toggle('on', x === b));
      const sel = [...host.querySelectorAll('select')].find(x => x.querySelector('option[value="random"]')); if (sel) sel.value = v;
      ch();
    };
    const sections = [
      ['Rule', 'when this style is used', [
        { p: 'name', l: 'Style name' }, { p: 'enabled', l: 'Enabled', t: 'checkbox' },
        { p: 'match.kind', l: 'Alert type', t: 'select', o: [['achievement', 'Achievement unlock'], ['mastery', 'Game mastered'], ['beaten', 'Game beaten'], ['batch', 'Batch of unlocks']] },
        { p: 'match.minPoints', l: 'Min points (0 = any)', t: 'number', min: 0, show: ach },
        { p: 'match.maxPoints', l: 'Max points (0 = any)', t: 'number', min: 0, show: ach },
        { p: 'match.maxUnlockRate', l: 'Only if unlocked by ≤ this % of players (0 = off)', t: 'number', min: 0, max: 100, step: 0.1, show: ach },
        { p: 'match.set', l: 'Achievement set', t: 'select', o: [['any', 'Any set'], ['core', 'Core set only'], ['subset', 'Any bonus set (bonus, specialty, exclusive)'], ['bonus', 'Bonus sets'], ['specialty', 'Specialty sets'], ['exclusive', 'Exclusive sets']], show: o => ach(o) || o.match.kind === 'mastery' },
        { p: 'match.types', l: 'Only these types (none ticked = any)', t: 'multi', o: ['progression', 'win_condition', 'missable', 'none'], full: true, show: ach }
      ]],
      ['Layout & position', '', [
        { p: 'layout', l: 'Layout', t: 'select', o: [['card', 'Card'], ['banner', 'Banner'], ['stacked', 'Stacked / spotlight'], ['toast', 'Toast'], ['pixel', 'Retro pixel'], ['pill', 'Console pill']] },
        { p: 'position.anchor', l: 'Anchor', t: 'select', o: D.ANCHORS },
        { p: 'position.locked', l: '🔒 Lock the card (can’t be dragged in the preview)', t: 'checkbox', full: true },
        { p: 'position.x', l: 'Offset X (px)', t: 'range', min: -960, max: 960 }, { p: 'position.y', l: 'Offset Y (px)', t: 'range', min: -540, max: 540 },
        { p: 'position.width', l: 'Width (px)', t: 'range', min: 240, max: 1800, step: 10 }, { p: 'position.scale', l: 'Scale', t: 'range', min: 0.3, max: 3, step: 0.05 },
        { p: 'position.fitX', l: 'Fit mode: move X', t: 'range', min: -1000, max: 1000, show: () => !!(config.alerts.canvas && config.alerts.canvas.fit) },
        { p: 'position.fitY', l: 'Fit mode: move Y', t: 'range', min: -600, max: 600, show: () => !!(config.alerts.canvas && config.alerts.canvas.fit) },
        { p: 'position.fitScale', l: 'Fit mode: size', t: 'range', min: 0.2, max: 2, step: 0.01, show: () => !!(config.alerts.canvas && config.alerts.canvas.fit) }
      ]],
      ['Text', 'templates with tokens; leave empty to hide a line', [
        { p: 'text.heading', l: 'Heading' }, { p: 'text.title', l: 'Title' }, { p: 'text.body', l: 'Body' }, { p: 'text.footer', l: 'Footer' }, { p: 'text.pill', l: 'Points pill' }, tok
      ]],
      ['Colours', '', [
        { p: 'colors.bg', l: 'Background', t: 'color' }, { p: 'colors.gradient', l: 'Gradient', t: 'checkbox' },
        { p: 'colors.bg2', l: 'Gradient end', t: 'color', show: o => o.colors.gradient }, { p: 'colors.angle', l: 'Gradient angle', t: 'range', min: 0, max: 360, show: o => o.colors.gradient },
        { p: 'colors.heading', l: 'Heading', t: 'color' }, { p: 'colors.title', l: 'Title', t: 'color' }, { p: 'colors.text', l: 'Body text', t: 'color' },
        { p: 'colors.pillBg', l: 'Pill background', t: 'color' }, { p: 'colors.pill', l: 'Pill text', t: 'color' },
        { p: 'colors.border', l: 'Border', t: 'color' }, { p: 'colors.borderWidth', l: 'Border width', t: 'range', min: 0, max: 12 },
        { p: 'colors.radius', l: 'Corner radius', t: 'range', min: 0, max: 80 },
        { p: 'colors.glow', l: 'Glow colour', t: 'color' }, { p: 'colors.glowSize', l: 'Glow size', t: 'range', min: 0, max: 120 },
        { p: 'colors.shadow', l: 'Drop shadow', t: 'color' }, { p: 'colors.opacity', l: 'Opacity', t: 'range', min: 0.1, max: 1, step: 0.05 }
      ]],
      ['Fonts', '', [
        { p: 'fonts.heading', l: 'Heading font', t: 'font' }, { p: 'fonts.title', l: 'Title font', t: 'font' }, { p: 'fonts.body', l: 'Body font', t: 'font' },
        { p: 'fonts.headingSize', l: 'Heading size', t: 'range', min: 8, max: 60 }, { p: 'fonts.titleSize', l: 'Title size', t: 'range', min: 10, max: 90 }, { p: 'fonts.bodySize', l: 'Body size', t: 'range', min: 8, max: 60 },
        { p: 'fonts.weight', l: 'Weight', t: 'select', o: [400, 600, 700, 800] }, { p: 'fonts.letterSpacing', l: 'Heading letter spacing', t: 'range', min: 0, max: 12, step: 0.5 },
        { p: 'fonts.uppercaseHeading', l: 'Uppercase heading', t: 'checkbox' }, { p: 'fonts.textShadow', l: 'Text shadow', t: 'checkbox' },
        { p: 'fonts.outline', l: 'Outline colour', t: 'color' }, { p: 'fonts.outlineSize', l: 'Outline size', t: 'range', min: 0, max: 8, step: 0.5 }
      ]],
      ['Badge', '', [
        { p: 'badge.show', l: 'Show badge / game icon', t: 'checkbox' }, { p: 'badge.ring', l: 'Ring', t: 'checkbox' },
        { p: 'badge.size', l: 'Size', t: 'range', min: 32, max: 260 }, { p: 'badge.shape', l: 'Shape', t: 'select', o: ['square', 'rounded', 'circle'] },
        { p: 'badge.filter', l: 'Badge filter', t: 'select', o: D.BADGE_FILTERS }
      ]],
      ['Game artwork', 'from your LaunchBox library', [
        { p: 'gameArt.image', l: 'Game image', t: 'select', o: [['none', 'None']].concat(D.LB_ART) },
        { p: 'gameArt.placement', l: 'Where', t: 'select', o: [['right', 'Right side of the card'], ['left', 'Left side of the card'], ['badge', 'In place of the badge']], show: o => o.gameArt.image !== 'none' },
        { p: 'gameArt.size', l: 'Image size', t: 'range', min: 40, max: 400, show: o => o.gameArt.image !== 'none' && o.gameArt.placement !== 'badge' },
        { p: 'gameArt.background', l: 'Card background image', t: 'select', o: [['none', 'None']].concat(D.LB_ART) },
        { p: 'gameArt.bgOpacity', l: 'Background strength', t: 'range', min: 0.05, max: 1, step: 0.05, show: o => o.gameArt.background !== 'none' },
        lbNote
      ]],
      ['Retro decor', 'pattern and frame inside the card', [
        { p: 'decor.pattern', l: 'Pattern', t: 'select', o: D.PATTERNS }, { p: 'decor.color', l: 'Pattern colour', t: 'color' },
        { p: 'decor.opacity', l: 'Pattern strength', t: 'range', min: 0, max: 1, step: 0.01 }, { p: 'decor.animate', l: 'Animate pattern', t: 'checkbox' },
        { p: 'decor.frame', l: 'Frame', t: 'select', o: D.FRAMES }
      ]],
      ['Animation', '', [
        { p: 'animation.delayMs', l: 'Card entrance delay (ms)', t: 'range', min: 0, max: 15000, step: 50 },
        { p: 'animation.in', l: 'Enter', t: 'select', o: D.ANIMS_IN }, { p: 'animation.inMs', l: 'Enter duration (ms)', t: 'range', min: 0, max: 3000, step: 50 },
        { p: 'animation.easing', l: 'Enter easing', t: 'select', o: EASINGS },
        { p: 'animation.hold', l: 'Stay on screen (ms — up to 60000 = 1 minute)', t: 'range', min: 500, max: 60000, step: 250 },
        { p: 'animation.out', l: 'Exit', t: 'select', o: D.ANIMS_OUT }, { p: 'animation.outMs', l: 'Exit duration (ms)', t: 'range', min: 0, max: 3000, step: 50 }
      ]],
      ['Effects', '', [
        { p: 'effects.confetti', l: 'Particle burst', t: 'checkbox' }, { p: 'effects.shine', l: 'Shine sweep', t: 'checkbox' },
        { p: 'effects.typewriter', l: 'Typewriter text', t: 'checkbox' },
        { p: 'effects.particleShape', l: 'Particle style', t: 'select', o: D.PARTICLES, show: o => o.effects.confetti },
        { p: 'effects.pulse', l: 'Pulsing glow', t: 'checkbox' }, { p: 'effects.shake', l: 'Shake', t: 'checkbox' }, { p: 'effects.flash', l: 'Screen flash', t: 'checkbox' },
        { p: 'effects.particlesBehind', l: 'Particles fall behind the card (off = in front)', t: 'checkbox', show: o => o.effects.confetti },
        { p: 'effects.confettiCount', l: 'Particle amount', t: 'range', min: 20, max: 600, step: 10, show: o => o.effects.confetti },
        { p: 'effects.confettiColors', l: 'Particle colours (comma separated)', full: true, show: o => o.effects.confetti }
      ]],
      ['Sound', '', [
        { p: 'sound.synth', l: 'Built-in sound (used when no file is chosen)', t: 'select', o: D.SYNTH_OPTIONS }, testSnd, sndBrowse,
        { p: 'sound.url', l: 'Sound file (overrides the built-in sound)', t: 'media', o: 'audio', full: true },
        { p: 'sound.volume', l: 'Volume', t: 'range', min: 0, max: 1, step: 0.05 }, { p: 'sound.delayMs', l: 'Delay (ms)', t: 'range', min: 0, max: 5000, step: 50 },
        { p: 'sound.lengthMs', l: 'Play for (ms, 0 = whole file)', t: 'number', min: 0, step: 100, show: o => !!o.sound.url },
        { p: 'sound.startMs', l: 'Start from (ms into the file)', t: 'number', min: 0, step: 100, show: o => !!o.sound.url },
        { p: 'sound.fadeInMs', l: 'Fade in (ms)', t: 'range', min: 0, max: 5000, step: 50, show: o => !!o.sound.url },
        { p: 'sound.fadeOutMs', l: 'Fade out (ms)', t: 'range', min: 0, max: 5000, step: 50, show: o => !!o.sound.url },
        { p: 'sound.loop', l: 'Repeat to fill “Play for”', t: 'checkbox', show: o => !!o.sound.url }, sndInfo
      ]]
    ];
    sections.forEach(([t, sub, fields], i) => host.appendChild(section(t, sub, fields, s, ch, open.includes(i))));
    host.appendChild(renderKeyerSection(s, ch, open.includes(sections.length)));
    host.appendChild(section('Custom CSS', 'advanced', [{ p: 'customCss', l: 'CSS — targets .ce-alert, .ce-title, .ce-heading, .ce-body, .ce-footer, .ce-pill, .ce-badge img', t: 'textarea', full: true, ph: '.ce-title { font-style: italic; }\n.ce-badge img { animation: spin 4s linear infinite; }' }], s, ch, open.includes(sections.length + 1)));
    // Remember which sections are open across re-renders.
    const tops = () => [...host.children].filter(x => x.tagName === 'DETAILS'); // only the sections themselves (not details inside them)
    tops().forEach(d => d.addEventListener('toggle', () => { host.dataset.open = JSON.stringify(tops().map((x, j) => x.open ? j : -1).filter(j => j >= 0)); }));
  }

  // ============================================================ background remover UI
  let keyPreview = null; // {url, mode, media, raw}
  function stopKeyPreview() { if (keyPreview) { keyPreview.media && keyPreview.media.stop(); keyPreview.raw && keyPreview.raw.pause && keyPreview.raw.pause(); keyPreview = null; } }
  function renderKeyerSection(s, ch, open) {
    stopKeyPreview();
    const m = s.media, k = m.key;
    const det = document.createElement('details'); det.className = 'section'; if (open) det.open = true;
    det.innerHTML = `<summary>Custom animation &amp; background remover <span class="sub">upload a video / GIF and cut out its background</span></summary><div class="body"></div>`;
    const body = $('.body', det);
    const onCh = (p, v) => {
      if (p === 'media.url') { k.checked = false; if (v) { $('#pin-preview').checked = true; } }
      ch('media.' + p.replace(/^media\./, ''), v);
      if (p === 'media.url' || p === 'media.key.mode' || p === 'media.pixelated') { if (p === 'media.pixelated') renderEditor(); return; }
      updateKeyPreview();
    };
    const add = f => body.appendChild(field(s, f, onCh));

    add({ p: 'media.url', l: 'Animation file (webm, mp4, mov, gif, png, webp)', t: 'media', o: 'visual', full: true });
    add({ p: 'media.muteVideo', l: '🔇 Mute the animation’s own sound (the alert’s Sound below still plays)', t: 'checkbox', full: true });
    if (m.url) body.appendChild(field(s, { p: 'hideCard', l: 'Hide the card — show only the animation', t: 'checkbox', full: true }, (p) => { edited('alerts'); refreshPreview(); }));
    if (!m.url) {
      const h = document.createElement('div'); h.className = 'full hint';
      h.innerHTML = 'Upload an animation to play with the alert. Green-screen, blue-screen, black-background and white-background clips can have their background removed live — no editing software needed. WebM with transparency also works as-is.';
      body.appendChild(h); return det;
    }

    // Keep the background: no removal for this file (and no automatic removal when it's first picked).
    body.appendChild(field(s, { p: 'media.keepBg', l: '🖼 Keep the background (don’t remove it)', t: 'checkbox', full: true }, (p, v) => {
      if (v) { k.mode = 'none'; k.checked = true; toast('Background kept — the file plays as it is'); }
      ch('media.key.mode', k.mode); // redraws this section (kept open) and the preview
    }));
    body.appendChild(field(config.alerts, { p: 'autoRemoveBg', l: 'When I pick a new file, remove a solid background automatically', t: 'checkbox', full: true }, () => edited('alerts')));
    if (m.keepBg) k.mode = 'none';
    // First time a file is used: if it has a flat background (green screen, magenta, black…) remove it automatically.
    if (!k.checked && (m.keepBg || config.alerts.autoRemoveBg === false)) k.checked = true;
    if (!k.checked) {
      k.checked = true;
      const url = m.url;
      E.analyzeBackground(url).then(r => {
        if (currentStyle() !== s || s.media.url !== url) return;
        if (r && r.solid && k.mode === 'none') {
          // A little stronger than the manual default: video compression smears the key colour into the outline.
          Object.assign(k, { mode: r.mode, color: r.color, auto: false, similarity: Math.max(k.similarity || 0, 0.4), smoothness: Math.max(k.smoothness || 0, 0.1) });
          if (r.width && r.width <= 400) s.media.pixelated = true; // small clips are usually pixel-art sprites
          if (r.mode === 'black' || r.mode === 'white') Object.assign(k, { threshold: k.threshold || 0.12, softness: k.softness || 0.1 });
          toast(`Removed the ${r.color} background automatically — fine-tune it below`);
          ch('media.key.mode', r.mode);
        } else { edited('alerts'); if (!r || !r.solid) toast('No solid background found — click the background in “Original” to remove it'); }
      });
    }
    // Side-by-side: original (click to pick the colour to remove) and the keyed result over a checkerboard.
    const panes = document.createElement('div'); panes.className = 'keyer full';
    panes.innerHTML = `<div class="pane"><span class="lbl">Original — click the background to remove it</span></div><div class="pane checker"><span class="lbl">Result</span></div>`;
    body.appendChild(panes);

    const tools = document.createElement('div'); tools.className = 'full row wrap';
    tools.innerHTML = `<button class="sm" data-a="auto">✨ Auto-detect background</button>
      <button class="sm" data-a="green">Green screen</button><button class="sm" data-a="blue">Blue screen</button>
      <button class="sm" data-a="black">Black bg</button><button class="sm" data-a="white">White bg</button>
      <span class="grow"></span><button class="sm" data-a="bake" title="Needs ffmpeg installed">Bake to transparent WebM</button>`;
    body.appendChild(tools);

    if (m.keepBg) { const h = document.createElement('p'); h.className = 'hint full'; h.textContent = 'The background is kept, so the remover settings are hidden. Untick “Keep the background” to remove it.'; body.appendChild(h); }
    if (!m.keepBg) add({ p: 'media.key.mode', l: 'Background remover', t: 'select', o: [['none', 'Off'], ['chroma', 'Colour key (green/blue/any colour)'], ['black', 'Remove black (luma key)'], ['white', 'Remove white'], ['screen', 'Screen blend (glows/fire on black)']] });
    if (k.mode === 'chroma' && !m.keepBg) {
      add({ p: 'media.key.auto', l: 'Detect key colour automatically', t: 'checkbox' });
      add({ p: 'media.key.color', l: 'Key colour', t: 'color' });
      add({ p: 'media.key.similarity', l: 'Similarity (how much to remove)', t: 'range', min: 0.01, max: 1, step: 0.01 });
      add({ p: 'media.key.smoothness', l: 'Edge smoothness', t: 'range', min: 0, max: 0.5, step: 0.01 });
      add({ p: 'media.key.spill', l: 'Spill reduction (green fringe)', t: 'range', min: 0, max: 1, step: 0.05 });
    }
    if (k.mode === 'black' || k.mode === 'white') {
      add({ p: 'media.key.threshold', l: 'Threshold', t: 'range', min: 0, max: 0.9, step: 0.01 });
      add({ p: 'media.key.softness', l: 'Softness', t: 'range', min: 0, max: 0.6, step: 0.01 });
    }
    if (['chroma', 'black', 'white'].includes(k.mode)) add({ p: 'media.key.feather', l: 'Feather edges (px)', t: 'range', min: 0, max: 6, step: 0.5 });

    const place = document.createElement('div'); place.className = 'full hint';
    place.innerHTML = '<b>Placement & timing</b> — easiest way: tick <b>Pin on screen</b> above, then <b>drag</b> the animation (or the card) in the preview and <b>scroll</b> over the animation to resize it.';
    body.appendChild(place);
    { const h = document.createElement('p'); h.className = 'hint full'; h.innerHTML = 'To keep the animation exactly where it is while you move or resize the card, press <b>🔓 Animation</b> above the preview to lock it.'; body.appendChild(h); }
    add({ p: 'media.follow', l: 'Position relative to', t: 'select', o: [['card', 'The alert card (moves with it)'], ['screen', 'The centre of the screen']] });
    add({ p: 'media.pixelated', l: 'Crisp pixels (for pixel-art sprites)', t: 'checkbox' });
    add({ p: 'media.x', l: 'X', t: 'range', min: -960, max: 960 }); add({ p: 'media.y', l: 'Y', t: 'range', min: -540, max: 540 });
    add({ p: 'media.scale', l: 'Scale', t: 'range', min: 0.1, max: 4, step: 0.05 });
    add({ p: 'media.layer', l: 'Layer', t: 'select', o: [['behind', 'Behind the alert card'], ['front', 'In front of the card']] });
    add({ p: 'animation.delayMs', l: 'Card appears at (ms into animation) — same as the card entrance delay', t: 'range', min: 0, max: 15000, step: 50 });
    add({ p: 'media.contentOutMs', l: 'Card leaves at (ms, 0 = use hold time)', t: 'range', min: 0, max: 20000, step: 50 });
    add({ p: 'media.loop', l: 'Loop while card is shown', t: 'checkbox' });

    const rawPane = $('.pane', panes), outPane = $$('.pane', panes)[1];
    const raw = /\.(webm|mp4|mov)(\?|$)/i.test(m.url) ? Object.assign(document.createElement('video'), { muted: true, loop: true, autoplay: true, playsInline: true }) : new Image();
    raw.crossOrigin = 'anonymous'; raw.src = m.url; raw.className = 'pick'; rawPane.appendChild(raw);
    if (raw.play) raw.play().catch(() => {});
    const mediaPrev = E.createMedia(Object.assign({}, m, { x: 0, y: 0, scale: 1, loop: true }), { muteVideo: true });
    mediaPrev.el.style.cssText = 'position:static;transform:none;width:100%;height:100%;display:flex;align-items:center;justify-content:center';
    outPane.appendChild(mediaPrev.el);
    mediaPrev.ready.then(() => { const inner = mediaPrev.el.firstElementChild; if (inner) inner.style.cssText = 'max-width:100%;max-height:100%;display:block'; mediaPrev.play(); mediaPrev.el.style.transform = 'none'; });
    keyPreview = { url: m.url, mode: k.mode, media: mediaPrev, raw };

    raw.addEventListener('click', e => {
      const r = raw.getBoundingClientRect(), w = raw.videoWidth || raw.naturalWidth, h = raw.videoHeight || raw.naturalHeight;
      const cx = Math.floor((e.clientX - r.left) / r.width * w), cy = Math.floor((e.clientY - r.top) / r.height * h);
      const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(raw, 0, 0, w, h);
      const d = x.getImageData(Math.max(0, cx - 2), Math.max(0, cy - 2), 5, 5).data; let rr = 0, gg = 0, bb = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) { rr += d[i]; gg += d[i + 1]; bb += d[i + 2]; n++; }
      const hex = '#' + [rr, gg, bb].map(v => Math.round(v / n).toString(16).padStart(2, '0')).join('');
      setKey(E.suggestMode(hex), hex, false);
      toast('Removing ' + hex);
    });
    function setKey(mode, color, auto) {
      if (m.keepBg && mode !== 'none') { m.keepBg = false; toast('Removing the background again'); }
      k.mode = mode; if (color) k.color = color; k.auto = !!auto;
      if (mode === 'black' || mode === 'white') { k.threshold = k.threshold || 0.12; k.softness = k.softness || 0.1; }
      ch('media.key.mode', mode);
    }
    tools.onclick = async e => {
      const a = e.target.dataset.a; if (!a) return;
      if (a === 'auto') { const c = E.detectKeyColor(raw); if (!c) return toast('Could not read the frame yet — try again in a second'); setKey(E.suggestMode(c), c, false); toast('Detected ' + c); }
      if (a === 'green') setKey('chroma', '#00ff00', true);
      if (a === 'blue') setKey('chroma', '#0047bb', true);
      if (a === 'black') setKey('black');
      if (a === 'white') setKey('white');
      if (a === 'bake') {
        if (!['chroma', 'black', 'white'].includes(k.mode)) return toast('Pick a background remover mode first');
        e.target.textContent = 'Baking… (can take a minute)'; e.target.disabled = true;
        try {
          const key = Object.assign({}, k, { color: k.auto && mediaPrev.keyer && mediaPrev.keyer.autoColor ? mediaPrev.keyer.autoColor : k.color });
          const r = await api('/api/bake', { url: m.url, key });
          m.url = r.url; k.mode = 'none'; await loadMedia(); ch('media.key.mode', 'none'); toast('Saved transparent WebM: ' + r.url);
        } catch (er) { toast(er.message); e.target.textContent = 'Bake to transparent WebM'; e.target.disabled = false; }
      }
    };
    return det;
  }
  function updateKeyPreview() {
    const s = currentStyle(); if (!s || !keyPreview) return;
    if (keyPreview.url !== s.media.url) return renderEditor();
    if (keyPreview.media.keyer) { keyPreview.media.keyer.setKey(s.media.key); if (!s.media.key.auto) keyPreview.media.keyer.autoColor = null; }
  }

  // ============================================================ alerts: live preview
  const pstage = $('#preview-stage'), pbox = $('#preview-box');
  function fitPreview() { E.fitStage(pstage, pbox); }
  const fitOpts = () => { const cv = (config && config.alerts.canvas) || {}; return { fit: !!cv.fit, padding: cv.padding }; };
  addEventListener('resize', fitPreview);
  // Rescale whenever the preview box changes size (tab shown, canvas shape changed, window resized).
  if (window.ResizeObserver) new ResizeObserver(() => fitPreview()).observe(pbox);
  function samplePayload(style) {
    const kind = style.match.kind;
    const g = state && state.game;
    const ctx = {
      game: g ? { title: g.title, console: g.console, icon: g.icon, art: g.launchbox ? g.launchbox.art : {}, preferLb: !!g.launchbox } : { title: 'Super Metroid', console: 'SNES', icon: 'https://media.retroachievements.org/Images/042861.png', art: {} },
      totals: g ? g.totals : { earned: 52, count: 52, percent: 100, points: 487 },
      user: state && state.user ? state.user : { name: config.username || 'Player', rank: 1864, points: 24682 }
    };
    const wantSub = !['any', 'core', undefined].includes(style.match.set);
    const sub = g && (g.setSummaries || []).find(x => !x.isCore && (!['bonus', 'specialty', 'exclusive'].includes(style.match.set) || x.type === style.match.set));
    const set = wantSub ? (sub || { id: 9001, title: 'Bonus', type: ['bonus', 'specialty', 'exclusive'].includes(style.match.set) ? style.match.set : 'bonus', isCore: false, totals: { earned: 8, count: 8, percent: 100, points: 120 } })
      : { id: 0, title: 'Core', type: 'core', isCore: true, totals: ctx.totals };
    let a = (wantSub && g && sub && g.achievements.find(x => x.setId === sub.id)) || (state && state.recent && state.recent[0]) || (g && g.achievements[0]) || { title: 'Professional Escape', description: 'Escape planet Zebes with at least 2 minutes remaining', points: 10, unlockRate: 12.5, badge: 'https://media.retroachievements.org/Badge/02322.png', type: 'missable' };
    a = Object.assign({ set: 'Core', setType: 'core' }, a);
    if (wantSub) a = Object.assign({}, a, { set: set.title, setType: set.type });
    const smp = $('#preview-sample').value;
    if (smp === 'rare') a.unlockRate = 1.2; else if (smp) a.points = +smp;
    if (kind === 'batch') { const list = [a, a, a, a, a]; return { kind, achievements: list, count: 5, totalPoints: list.reduce((x, y) => x + y.points, 0), ctx }; }
    if (kind === 'achievement') return { kind, achievement: a, ctx };
    if (kind === 'mastery') return { kind, set, ctx };
    return { kind, ctx };
  }
  let previewRun = 0;
  function refreshPreview(force) {
    if (!$('#pin-preview').checked && !force) return;
    if (!$('#pin-preview').checked) { E.cancel(pstage); pstage.innerHTML = ''; return; }
    schedulePinned();
  }
  const schedulePinned = debounce(() => {
    const s = currentStyle(); if (!s) return;
    E.cancel(pstage); pstage.innerHTML = '';
    const st = clone(s); st.animation.in = 'none'; st.effects.confetti = false; st.effects.flash = false; st.sound.url = '';
    if (st.media) st.media.loop = true;
    const run = ++previewRun;
    E.play(pstage, st, samplePayload(s), Object.assign({ holdForever: true, muted: true }, fitOpts())).catch(() => {}).then(() => { if (run === previewRun) { /* finished */ } });
  }, 120);
  // Drag the card or the animation in the pinned preview to move them; scroll over the animation to resize it.
  const hitEl = (el, e) => { if (!el) return false; const r = el.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; };
  function dragTarget(e) {
    const s = currentStyle(); if (!s || !$('#pin-preview').checked) return null;
    const media = pstage.querySelector('.ce-media'), wrap = pstage.querySelector('.ce-wrap');
    // Locked layers can't be grabbed — whatever is underneath them can.
    const onMedia = media && !(s.media && s.media.locked) && hitEl(media, e), onCard = wrap && !(s.position && s.position.locked) && hitEl(wrap.firstElementChild || wrap, e);
    const area = el => { const r = el.getBoundingClientRect(); return r.width * r.height; };
    // Where they overlap, grab whichever is smaller, so neither can hide the other.
    if (onMedia && onCard) return area(media) <= area(wrap.firstElementChild || wrap) ? { kind: 'media', el: media, s } : { kind: 'card', el: wrap, s, media };
    if (onMedia) return { kind: 'media', el: media, s };
    if (onCard) return { kind: 'card', el: wrap, s, media };
    return null;
  }
  const mediaTransform = (m, x, y, f) => { f = f || 1; return `translate(calc(-50% + ${x * f}px), calc(-50% + ${y * f}px)) scale(${(+m.scale || 1) * f})`; };
  // Fit mode used to size the card and animation together, so moving the animation resized the card.
  // The first time a layer is touched, switch the style to card-only fit, keeping the card exactly where and how big it is now.
  function freezeFit(s) {
    const cv = config.alerts.canvas || {};
    if (!cv.fit || !s || !s.position || s.position.fitCard) return;
    const wrap = pstage.querySelector('.ce-wrap'), el = wrap && wrap.firstElementChild, f = wrap && +wrap.dataset.fit;
    if (!el || !f || !el.offsetWidth) return;
    const pad = +cv.padding || 0, base = Math.min((E.STAGE_W - 2 * pad) / el.offsetWidth, (E.STAGE_H - 2 * pad) / el.offsetHeight);
    const p = s.position;
    p.fitScale = Math.round(f / base * 1000) / 1000;
    p.fitX = Math.round((parseFloat(wrap.style.left) || 0) - E.STAGE_W / 2); p.fitY = Math.round((parseFloat(wrap.style.top) || 0) - E.STAGE_H / 2);
    p.fitCard = true;
    const l = s.media && s.media.lockAt; if (l && l.fit) Object.assign(l, { f, cx: parseFloat(wrap.style.left) || 0, cy: parseFloat(wrap.style.top) || 0, fitX: p.fitX, fitY: p.fitY, fitScale: p.fitScale });
    edited('alerts');
  }
  const settleDrag = debounce(() => { edited('alerts'); renderEditor(); schedulePinned(); }, 250);
  // Resize handle: drag the card's bottom-right corner to make it bigger or smaller.
  const rsHandle = document.createElement('div'); rsHandle.className = 'rs-handle'; rsHandle.title = 'Drag to resize the card'; pbox.appendChild(rsHandle);
  function placeHandle() {
    const s = currentStyle(), card = pstage.querySelector('.ce-wrap > *');
    const show = s && $('#pin-preview').checked && card && !(s.position && s.position.locked) && !pbox._drag;
    if (!show) { if (!rsHandle._active) rsHandle.style.display = 'none'; return; }
    const r = card.getBoundingClientRect(), b = pbox.getBoundingClientRect();
    rsHandle.style.display = 'block'; posHandle(r, b);
  }
  // Keep the handle on the card's corner but inside the preview box, so it never gets clipped.
  function posHandle(r, b) { rsHandle.style.left = Math.max(2, Math.min(b.width - 20, r.right - b.left - 9)) + 'px'; rsHandle.style.top = Math.max(2, Math.min(b.height - 20, r.bottom - b.top - 9)) + 'px'; }
  setInterval(() => { if (!rsHandle._active) placeHandle(); }, 200);
  rsHandle.addEventListener('pointerdown', e => {
    const s = currentStyle(), wrap = pstage.querySelector('.ce-wrap'), card = wrap && wrap.firstElementChild; if (!s || !card) return;
    freezeFit(s);
    e.preventDefault(); e.stopPropagation(); rsHandle.setPointerCapture(e.pointerId); rsHandle._active = true;
    const fitMode = !!(config.alerts.canvas && config.alerts.canvas.fit), key = fitMode ? 'fitScale' : 'scale';
    const r = card.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, d0 = Math.max(10, Math.hypot(e.clientX - cx, e.clientY - cy));
    const s0 = +s.position[key] || 1, t0 = wrap.style.transform, f0 = +wrap.dataset.fit || 1;
    rsHandle._move = ev => {
      const ratio = Math.hypot(ev.clientX - cx, ev.clientY - cy) / d0;
      const v = Math.max(0.2, Math.min(4, Math.round(s0 * ratio * 100) / 100));
      s.position[key] = v;
      const live = fitMode ? f0 * (v / s0) : v; // what the card's scale() should be right now
      wrap.style.transform = /scale\([^)]*\)/.test(t0) ? t0.replace(/scale\([^)]*\)/, `scale(${live})`) : t0 + ` scale(${live})`;
      posHandle(card.getBoundingClientRect(), pbox.getBoundingClientRect());
    };
  });
  rsHandle.addEventListener('pointermove', e => { if (rsHandle._move) rsHandle._move(e); });
  const endResize = () => { if (!rsHandle._move) return; rsHandle._move = null; rsHandle._active = false; settleDrag(); };
  rsHandle.addEventListener('pointerup', endResize); rsHandle.addEventListener('pointercancel', endResize);
  // Second handle on the animation's corner: drag it to make the animation bigger or smaller (media.scale).
  const msHandle = document.createElement('div'); msHandle.className = 'rs-handle rs-media'; msHandle.title = 'Drag to resize the animation'; pbox.appendChild(msHandle);
  const posM = (r, b) => { msHandle.style.left = Math.max(2, Math.min(b.width - 20, r.left - b.left - 7)) + 'px'; msHandle.style.top = Math.max(2, Math.min(b.height - 20, r.top - b.top - 7)) + 'px'; };
  setInterval(() => {
    if (msHandle._move) return;
    const s = currentStyle(), m = pstage.querySelector('.ce-media');
    const show = s && s.media && $('#pin-preview').checked && m && m.getBoundingClientRect().width > 4 && !s.media.locked && !pbox._drag;
    if (!show) { msHandle.style.display = 'none'; return; }
    msHandle.style.display = 'block'; posM(m.getBoundingClientRect(), pbox.getBoundingClientRect());
  }, 200);
  msHandle.addEventListener('pointerdown', e => {
    const s = currentStyle(), m = pstage.querySelector('.ce-media'); if (!s || !s.media || !m) return;
    freezeFit(s);
    e.preventDefault(); e.stopPropagation(); msHandle.setPointerCapture(e.pointerId);
    const r = m.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, d0 = Math.max(10, Math.hypot(e.clientX - cx, e.clientY - cy));
    const s0 = +s.media.scale || 1, t0 = m.style.transform, k = +m.dataset.fit || 1;
    msHandle._move = ev => {
      const v = Math.max(0.05, Math.min(5, Math.round(s0 * Math.hypot(ev.clientX - cx, ev.clientY - cy) / d0 * 100) / 100));
      s.media.scale = v;
      m.style.transform = /scale\([^)]*\)/.test(t0) ? t0.replace(/scale\([^)]*\)/, `scale(${v * k})`) : t0 + ` scale(${v * k})`;
      posM(m.getBoundingClientRect(), pbox.getBoundingClientRect());
    };
  });
  msHandle.addEventListener('pointermove', e => { if (msHandle._move) msHandle._move(e); });
  const endM = () => { if (!msHandle._move) return; msHandle._move = null; settleDrag(); };
  msHandle.addEventListener('pointerup', endM); msHandle.addEventListener('pointercancel', endM);
  pbox.addEventListener('pointermove', e => { if (!pbox._drag) pbox.style.cursor = dragTarget(e) ? 'move' : ''; });
  pbox.addEventListener('pointerdown', e => {
    const t = dragTarget(e); if (!t) return;
    freezeFit(t.s);
    e.preventDefault(); pbox.setPointerCapture(e.pointerId);
    const f = t.kind === 'media' ? (+t.el.dataset.fit || 1) : 1;
    const k = E.STAGE_W / pstage.getBoundingClientRect().width / f, sx = e.clientX, sy = e.clientY;
    const fitMode = !!(config.alerts.canvas && config.alerts.canvas.fit);
    const px = fitMode ? 'fitX' : 'x', py = fitMode ? 'fitY' : 'y'; // with Fit on the card's nudge is stored separately
    const o = t.kind === 'media' ? { x: +t.s.media.x || 0, y: +t.s.media.y || 0 } : { x: +t.s.position[px] || 0, y: +t.s.position[py] || 0 };
    const l0 = parseFloat(t.el.style.left) || 0, tp0 = parseFloat(t.el.style.top) || 0;
    const ml0 = t.media ? parseFloat(t.media.style.left) : NaN, mt0 = t.media ? parseFloat(t.media.style.top) : NaN;
    pbox._drag = ev => {
      const dx = Math.round((ev.clientX - sx) * k), dy = Math.round((ev.clientY - sy) * k);
      if (t.kind === 'media') { t.s.media.x = o.x + dx; t.s.media.y = o.y + dy; t.el.style.transform = mediaTransform(t.s.media, t.s.media.x, t.s.media.y, f); }
      else {
        t.s.position[px] = o.x + dx; t.s.position[py] = o.y + dy;
        t.el.style.left = (l0 + dx) + 'px'; t.el.style.top = (tp0 + dy) + 'px';
        if (t.media && t.s.media.follow !== 'screen' && !isNaN(ml0)) {
          if (!t.s.media.locked) { t.media.style.left = (ml0 + dx) + 'px'; t.media.style.top = (mt0 + dy) + 'px'; } // a locked animation stays put
        }
      }
    };
  });
  pbox.addEventListener('pointermove', e => { if (pbox._drag) pbox._drag(e); });
  const endDrag = () => { if (pbox._drag) { pbox._drag = null; settleDrag(); } };
  pbox.addEventListener('pointerup', endDrag); pbox.addEventListener('pointercancel', endDrag);
  pbox.addEventListener('wheel', e => {
    const t = dragTarget(e); if (!t) return;
    freezeFit(t.s);
    e.preventDefault();
    if (t.kind === 'card') {
      const fitMode = !!(config.alerts.canvas && config.alerts.canvas.fit), key = fitMode ? 'fitScale' : 'scale';
      t.s.position[key] = Math.max(0.2, Math.min(4, Math.round(((+t.s.position[key] || 1) * (e.deltaY < 0 ? 1.06 : 1 / 1.06)) * 100) / 100));
      schedulePinned(); settleDrag(); return;
    }
    const m = t.s.media; m.scale = Math.max(0.1, Math.min(8, Math.round(((+m.scale || 1) * (e.deltaY < 0 ? 1.08 : 1 / 1.08)) * 100) / 100));
    t.el.style.transform = mediaTransform(m, +m.x || 0, +m.y || 0, +t.el.dataset.fit || 1);
    settleDrag();
  }, { passive: false });
  $('#pin-preview').onchange = () => { if ($('#pin-preview').checked) schedulePinned(); else { E.cancel(pstage); pstage.innerHTML = ''; } };
  $('#preview-sample').onchange = () => refreshPreview();
  $('#btn-preview').onclick = () => {
    const s = currentStyle(); if (!s) return;
    $('#pin-preview').checked = false; E.cancel(pstage); pstage.innerHTML = '';
    E.play(pstage, clone(s), samplePayload(s), Object.assign({ muted: config.alerts.muted }, fitOpts())).catch(e => console.error(e));
  };
  $('#btn-test-obs').onclick = async () => {
    const s = currentStyle(); if (!s) return;
    const smp = $('#preview-sample').value, override = smp === 'rare' ? { unlockRate: 1.2 } : smp ? { points: +smp } : undefined;
    await api('/api/test-alert', { kind: s.match.kind, styleId: s.id, override, subset: !['any', 'core'].includes(s.match.set) });
    toast('Sent to the alerts overlay');
  };

  function renderAlertsTab() {
    if (!selStyleId || !currentStyle()) selStyleId = (config.alerts.styles[0] || {}).id;
    applyCanvas(); fillCanvasForm();
    $('#al-gap').value = config.alerts.gapMs; $('#al-batch').value = config.alerts.batchThreshold; $('#al-muted').checked = !!config.alerts.muted;
    renderStyleList(); renderEditor(); fitPreview();
  }

  // ============================================================ themes tab
  let themesBuilt = false, themeEra = 'All';
  function renderThemeEras() {
    const bar = $('#theme-eras'), all = Themes.list();
    const eras = ['All'].concat((Themes.ERAS || []).filter(e => all.some(t => t.era === e)));
    bar.innerHTML = eras.map(e => `<button class="sm ${e === themeEra ? 'on' : ''}" data-era="${esc(e)}">${esc(e)} <span class="hint">${e === 'All' ? all.length : all.filter(t => t.era === e).length}</span></button>`).join('');
    bar.onclick = ev => { const b = ev.target.closest('button'); if (!b) return; themeEra = b.dataset.era; renderThemeEras(); filterThemes(); };
  }
  function filterThemes() {
    $$('.theme-card', $('#theme-grid')).forEach(c => { c.hidden = themeEra !== 'All' && c.dataset.era !== themeEra; });
  }
  function renderThemes() {
    const grid = $('#theme-grid');
    const active = config.theme || '';
    if (themesBuilt) { $$('.theme-card', grid).forEach(c => { c.classList.toggle('active', c.dataset.id === active); $('.nm .badge-active', c).hidden = c.dataset.id !== active; }); return; }
    themesBuilt = true; renderThemeEras();
    grid.innerHTML = Themes.list().map(t => `<div class="theme-card ${t.id === active ? 'active' : ''}" data-id="${t.id}" data-era="${esc(t.era || '')}">
      <div class="tp" style="aspect-ratio:${config.alerts.canvas ? config.alerts.canvas.width + ' / ' + config.alerts.canvas.height : '16 / 9'}"><div class="ce-stage"></div></div>
      <div class="info"><div class="nm">${esc(t.name)} <span class="badge-active" ${t.id === active ? '' : 'hidden'}>in use</span><span class="era">${esc(t.era || '')}</span></div>
        <div class="sw">${t.swatch.map(c => `<i style="background:${c}"></i>`).join('')}</div>
        <div class="hint" style="margin:0">${esc(t.tagline)}</div>
        <div class="row wrap"><button class="sm" data-a="play">▶ Unlock</button><button class="sm" data-a="mastery">▶ Mastery</button><span class="grow"></span><button class="sm primary" data-a="use">Use theme</button></div>
      </div></div>`).join('');
    $$('.theme-card', grid).forEach(card => {
      const id = card.dataset.id, stage = $('.ce-stage', card), box = $('.tp', card);
      const styles = Themes.stylesFor(id);
      const pick = kind => styles.find(x => x.enabled && x.match.kind === kind && (kind !== 'achievement' || !(x.match.minPoints > 0 || x.match.maxUnlockRate > 0 || x.match.set !== 'any'))) || styles.find(x => x.match.kind === kind);
      const still = () => {
        E.cancel(stage); stage.innerHTML = ''; E.fitStage(stage, box);
        const st = showcase(pick('achievement')); st.animation.in = 'none'; st.effects.confetti = false; st.effects.flash = false; st.sound = { url: '', synth: '' };
        E.play(stage, st, samplePayload(st), { holdForever: true, muted: true, fit: true, padding: 30 }).catch(() => {});
      };
      let runId = 0;
      const run = async kind => {
        const my = ++runId;
        E.cancel(stage); stage.innerHTML = ''; E.fitStage(stage, box);
        const st = showcase(pick(kind)); st.animation.hold = Math.min(st.animation.hold, 3500);
        await E.play(stage, st, samplePayload(st), { muted: !$('#theme-sound').checked, fit: true, padding: 30 }).catch(() => {});
        if (my === runId) still();
      };
      // Lazy: only draw a preview once its card scrolls into view (38+ live previews at once is heavy).
      let drawn = false;
      const draw = () => { if (drawn) return; drawn = true; requestAnimationFrame(still); };
      if (window.IntersectionObserver) { const io = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) { io.disconnect(); draw(); } }, { rootMargin: '300px' }); io.observe(card); }
      else draw();
      if (window.ResizeObserver) new ResizeObserver(() => { if (drawn) E.fitStage(stage, box); }).observe(box);
      card.onclick = async e => {
        const a = e.target.dataset && e.target.dataset.a; if (!a) return;
        drawn = true;
        if (a === 'play') run('achievement');
        if (a === 'mastery') run('mastery');
        if (a === 'use') applyTheme(id);
      };
    });
    addEventListener('resize', () => $$('.theme-card', grid).forEach(c => E.fitStage($('.ce-stage', c), $('.tp', c))));
    filterThemes();
  }
  // Gallery previews show the look, not the placement: centred and enlarged to fill the thumbnail.
  function showcase(style) {
    return clone(style); // the gallery plays alerts in fit mode, so they fill the thumbnail whatever the canvas
  }
  async function applyTheme(id) {
    const t = Themes.get(id), mode = $('#theme-alert-mode').value, ov = $('#theme-overlays').checked;
    if (mode === 'replace' && !await UI.ask(`Use “${t.name}”? This replaces your current alert styles (Export them first in the Alerts tab if you want to keep them).`)) return;
    const body = { theme: id };
    if (mode !== 'keep') {
      const fresh = Themes.stylesFor(id);
      body.alerts = Object.assign({}, config.alerts, { styles: mode === 'replace' ? fresh : fresh.concat(config.alerts.styles.filter(x => !fresh.some(f => f.id === x.id))) });
    }
    if (ov) {
      const patch = Themes.overlayPatch(id);
      body.overlays = {};
      for (const k of Object.keys(config.overlays)) body.overlays[k] = Object.assign({}, config.overlays[k], patch, k === 'list' || k === 'media' ? { panel: config.overlays[k].panel } : {});
      // A theme restyles everything: it becomes the All overlays look, and overlays drop their own colours/fonts for it.
      const keys = Object.keys(patch).filter(k => INHERIT.includes(k));
      body.overlayAll = Object.assign({}, overlayAll(), Object.fromEntries(keys.map(k => [k, patch[k]])));
      for (const k of Object.keys(body.overlays)) { const o = body.overlays[k]; o._own = (Array.isArray(o._own) ? o._own : []).filter(p => !keys.includes(p) || ((k === 'list' || k === 'media') && p === 'panel')); }
    }
    try {
      config = Object.assign(config, await api('/api/config', body));
      lastEdit = 0; selStyleId = null; renderAlertsTab(); renderThemes();
      toast(`${t.name} applied${ov ? ' to alerts and overlays' : ''}`);
    } catch (e) { toast(e.message); }
  }

  // ============================================================ overlays tab
  const OVERLAYS = [
    ['alerts', 'Alerts', 'Canvas for unlock, mastery, beaten and batch alerts (size set in the Alerts tab).'],
    ['focus', 'Focus', 'One achievement you are going for.'], ['hunt', 'Achievement hunt', 'A checklist of the achievements you picked to hunt (Focus tab) — they tick off live as you unlock them.'],
    ['goal', 'Session goal', 'A progress bar towards tonight’s goal — achievements, points, RetroPoints or completion — with a celebration when you reach it.'],
    ['recent', 'Recent unlocks', 'Your latest unlocks in this game.'],
    ['list', 'Achievement list', 'Every badge in the game, locked ones greyed out.'], ['user', 'User info', 'Rank, points, RetroPoints, ratio.'],
    ['game', 'Game info', 'Title, console, developer, publisher, genre, release.'], ['progress', 'Game progress', 'Achievements and points earned, with a bar.'],
    ['map', '🗺️ Map & guide', 'Maps of the game you’re playing (it follows where you are), pins, the achievement guide and step-by-step checklists.'],
    ['presence', 'Rich presence', 'What the emulator says you are doing.'], ['media', 'Game art', 'Box art, title screen, in-game shot or icon — or your LaunchBox artwork (box, 3D box, clear logo, cart, fanart...).']
  ];
  const COMMON = [
    { p: 'transparent', l: 'Transparent background', t: 'checkbox' }, { p: 'background', l: 'Background (when not transparent)', t: 'color', show: o => !o.transparent },
    { p: 'panel', l: 'Panel behind content', t: 'checkbox' }, { p: 'panelColor', l: 'Panel colour', t: 'color', show: o => o.panel },
    { p: 'radius', l: 'Panel corners', t: 'range', min: 0, max: 60, show: o => o.panel }, { p: 'padding', l: 'Panel padding', t: 'range', min: 0, max: 60, show: o => o.panel },
    { p: 'font', l: 'Font', t: 'font' }, { p: 'fontSize', l: 'Font size', t: 'range', min: 10, max: 80 },
    { p: 'color', l: 'Text colour', t: 'color' }, { p: 'accent', l: 'Accent colour', t: 'color' },
    { p: 'outlineColor', l: 'Text outline colour', t: 'color' }, { p: 'outlineSize', l: 'Text outline size', t: 'range', min: 0, max: 8, step: 0.5 },
    { p: 'decor', l: 'Panel pattern', t: 'select', o: D.PATTERNS, show: o => o.panel }, { p: 'decorColor', l: 'Pattern colour', t: 'color', show: o => o.panel && o.decor !== 'none' },
    { p: 'decorOpacity', l: 'Pattern strength', t: 'range', min: 0, max: 1, step: 0.01, show: o => o.panel && o.decor !== 'none' },
    { p: 'frame', l: 'Panel frame', t: 'select', o: D.FRAMES, show: o => o.panel }, { p: 'borderColor', l: 'Frame colour', t: 'color', show: o => o.panel && o.frame !== 'none' },
    // Text & layout
    { p: 'textAlign', l: 'Text alignment', t: 'select', o: [['left', 'Left'], ['center', 'Centre'], ['right', 'Right'], ['justify', 'Justified (spread to both edges)']] },
    { p: 'headingAlign', l: 'Heading alignment', t: 'select', o: [['same', 'Same as the text'], ['left', 'Left'], ['center', 'Centre'], ['right', 'Right']] },
    { p: 'vAlign', l: 'Vertical position', t: 'select', o: [['top', 'Top'], ['middle', 'Middle'], ['bottom', 'Bottom']] },
    { p: 'picPos', l: 'Picture / badge position', t: 'select', o: [['left', 'Left of the text'], ['right', 'Right of the text'], ['top', 'Above the text']] },
    { p: 'lineHeight', l: 'Line spacing', t: 'range', min: 0.9, max: 2.2, step: 0.05 }, { p: 'letterSpacing', l: 'Letter spacing', t: 'range', min: -0.05, max: 0.4, step: 0.01 },
    { p: 'textTransform', l: 'Letter case', t: 'select', o: [['none', 'As written'], ['uppercase', 'ALL CAPITALS'], ['lowercase', 'all lowercase'], ['capitalize', 'Capitalise Each Word']] },
    { p: 'headingSize', l: 'Heading size', t: 'range', min: 0.5, max: 2.5, step: 0.05 }, { p: 'headingUpper', l: 'Headings & labels in capitals', t: 'checkbox' },
    { p: 'textShadow', l: 'Text shadow', t: 'select', o: [['none', 'None'], ['soft', 'Soft'], ['strong', 'Strong'], ['glow', 'Glow (accent colour)'], ['retro', 'Retro offset (accent colour)']] }
  ];
  const SPECIFIC = {
    focus: [{ p: 'autoFit', l: '📏 Auto-size — the badge and text grow or shrink to fill the panel', t: 'checkbox' }, { p: 'fitFill', l: 'How much of the panel to fill (%)', t: 'range', min: 50, max: 100, show: o => o.autoFit !== false }, { p: 'heading', l: 'Heading (empty = none)' }, { p: 'showSet', l: 'Tag bonus-set achievements', t: 'checkbox' }, { p: 'mode', l: 'Which achievement', t: 'select', o: [['manual', 'Manual (Focus tab)'], ['next', 'Next locked'], ['last', 'Last unlocked']] }, { p: 'showBadge', l: 'Badge', t: 'checkbox' }, { p: 'showPoints', l: 'Points', t: 'checkbox' }, { p: 'showDescription', l: 'Description', t: 'checkbox' }, { p: 'badgeSize', l: 'Badge size', t: 'range', min: 32, max: 256 }],
    hunt: [{ p: 'heading', l: 'Heading (empty = none)' }, { p: 'emptyText', l: 'When nothing is picked' },
      { p: 'progress', l: 'Progress', t: 'select', o: [['count', 'Count (3/5)'], ['percent', 'Percent (60%)'], ['bar', 'Progress bar'], ['both', 'Count and bar'], ['none', 'None']] },
      { p: 'progressPos', l: 'Progress sits', t: 'select', o: [['heading', 'At the top, by the heading'], ['bottom', 'At the bottom']], show: o => o.progress !== 'none' },
      { p: 'barColor', l: 'Bar colour', t: 'color', show: o => o.progress === 'bar' || o.progress === 'both' }, { p: 'barBg', l: 'Bar track', t: 'color', show: o => o.progress === 'bar' || o.progress === 'both' },
      { p: 'check', l: 'Tick box', t: 'select', o: [['box', 'Square box'], ['circle', 'Round'], ['none', 'No box']] },
      { p: 'doneStyle', l: 'Unlocked ones are', t: 'select', o: [['strike', 'Struck through'], ['highlight', 'Highlighted'], ['fade', 'Faded'], ['check', 'Just ticked']] },
      { p: 'doneColor', l: 'Tick / highlight colour', t: 'color' },
      { p: 'doneOrder', l: 'Unlocked ones move', t: 'select', o: [['keep', 'Nowhere (stay in your order)'], ['bottom', 'To the bottom'], ['top', 'To the top'], ['hide', 'Away (hidden after the tick)']] },
      { p: 'showBadge', l: 'Badge', t: 'checkbox' }, { p: 'grayscaleTodo', l: 'Grey out badges still to get', t: 'checkbox', show: o => o.showBadge !== false },
      { p: 'showPoints', l: 'Points', t: 'checkbox' }, { p: 'showDescription', l: 'Description', t: 'checkbox' }, { p: 'showSet', l: 'Tag bonus-set achievements', t: 'checkbox' }, { p: 'numbered', l: 'Number the list', t: 'checkbox' },
      { p: 'badgeSize', l: 'Badge size', t: 'range', min: 20, max: 128 }, { p: 'rowGap', l: 'Space between rows', t: 'range', min: 0, max: 40 },
      { p: 'autoScroll', l: 'Auto-scroll when it overflows', t: 'checkbox' }, { p: 'scrollSec', l: 'Scroll time (s)', t: 'range', min: 5, max: 120, show: o => o.autoScroll }],
    goal: [{ p: 'heading', l: 'Heading above (empty = none)' }, { p: 'showLabel', l: 'Show the goal’s name', t: 'checkbox' }, { p: 'emptyText', l: 'When no goal is set' },
      { p: 'showNumbers', l: 'Numbers (4 / 10 achievements)', t: 'checkbox' }, { p: 'showPercent', l: 'Percent', t: 'checkbox' },
      { p: 'numbersPos', l: 'Numbers sit', t: 'select', o: [['right', 'Top right'], ['inside', 'Inside the bar'], ['below', 'Under the bar']] },
      { p: 'barStyle', l: 'Bar style', t: 'select', o: [['rounded', 'Rounded'], ['square', 'Square'], ['glow', 'Neon glow'], ['segments', 'Segments (10 blocks)'], ['striped', 'Moving stripes'], ['pixel', 'Pixel (8-bit)'], ['outline', 'Outlined']] },
      { p: 'barHeight', l: 'Bar thickness', t: 'range', min: 6, max: 90 }, { p: 'barColor', l: 'Bar colour', t: 'color' }, { p: 'barColor2', l: 'Bar colour 2 (gradient end)', t: 'color' },
      { p: 'barBg', l: 'Bar track', t: 'color' }, { p: 'barShine', l: 'Shine sweeping across the bar', t: 'checkbox' }],
    recent: [{ p: 'heading', l: 'Heading (empty = none)' }, { p: 'showSet', l: 'Tag bonus-set achievements', t: 'checkbox' }, { p: 'max', l: 'Max items', t: 'range', min: 1, max: 30 }, { p: 'showDescription', l: 'Description', t: 'checkbox' }, { p: 'showDate', l: 'Time ago', t: 'checkbox' }, { p: 'autoScroll', l: 'Auto-scroll when it overflows', t: 'checkbox' }, { p: 'scrollSec', l: 'Scroll time (s)', t: 'range', min: 5, max: 120 }, { p: 'badgeSize', l: 'Badge size', t: 'range', min: 24, max: 128 }],
    list: [{ p: 'showTitle', l: 'Show game name', t: 'checkbox' }, { p: 'showCount', l: 'Show unlocked count', t: 'checkbox' }, { p: 'sets', l: 'Sets', t: 'select', o: [['grouped', 'All sets, grouped by set'], ['all', 'All sets, one grid'], ['core', 'Core set only'], ['subsets', 'Bonus sets only']] }, { p: 'sort', l: 'Order', t: 'select', o: [['display', 'Game order'], ['earned-first', 'Unlocked first'], ['unearned-first', 'Locked first'], ['points', 'Most points']] }, { p: 'showLocked', l: 'Show locked', t: 'checkbox' }, { p: 'grayscaleLocked', l: 'Grey out locked', t: 'checkbox' }, { p: 'unlockedBorder', l: 'Border on unlocked badges', t: 'select', o: [['ra', 'Gold for hardcore, silver for softcore'], ['all', 'Every unlocked badge (hardcore colour)'], ['hardcore', 'Hardcore unlocks only'], ['none', 'No border']] },
      { p: 'ubHardcore', l: 'Hardcore border colour', t: 'color' }, { p: 'ubSoftcore', l: 'Softcore border colour', t: 'color' },
      { p: 'ubWidth', l: 'Border thickness', t: 'range', min: 1, max: 8 }, { p: 'ubGlow', l: 'Soft glow around the border', t: 'checkbox' }, { p: 'highlightRecent', l: 'Highlight new unlocks', t: 'checkbox' }, { p: 'autoScroll', l: 'Auto-scroll', t: 'checkbox' }, { p: 'scrollSec', l: 'Scroll time (s)', t: 'range', min: 5, max: 180 }, { p: 'badgeSize', l: 'Badge size', t: 'range', min: 16, max: 128 }, { p: 'gap', l: 'Gap', t: 'range', min: 0, max: 24 }],
    user: [{ p: 'layout', l: 'Layout', t: 'select', o: [['rows', 'Rows'], ['inline', 'Single line']] }, { p: 'showAvatar', l: 'Avatar', t: 'checkbox' }],
    game: [{ p: 'layout', l: 'Layout', t: 'select', o: [['rows', 'Rows'], ['inline', 'Single line']] }, { p: 'showIcon', l: 'Game picture', t: 'checkbox' },
      { p: 'iconSource', l: 'Picture', t: 'select', o: [['ra', 'RetroAchievements icon']].concat(D.LB_ART.map(([v, l]) => [v, 'LaunchBox: ' + l])), show: o => o.showIcon },
      { p: 'background', l: 'Background (LaunchBox)', t: 'select', o: [['none', 'None']].concat(D.LB_ART.map(([v, l]) => [v, l])) },
      { p: 'bgOpacity', l: 'Background strength', t: 'range', min: 0.05, max: 1, step: 0.05, show: o => o.background !== 'none' }],
    progress: [{ p: 'layout', l: 'Layout', t: 'select', o: [['rows', 'Rows'], ['inline', 'Single line']] }, { p: 'showBar', l: 'Progress bar', t: 'checkbox' }, { p: 'barColor', l: 'Bar colour', t: 'color' }, { p: 'barBg', l: 'Bar track', t: 'color' },
      { p: 'showSets', l: 'Show bonus sets', t: 'checkbox' },
      { p: 'setBars', l: 'Bars under bonus sets', t: 'checkbox', show: o => o.showSets }, { p: 'setsHeading', l: 'Heading above bonus sets (empty = none)', show: o => o.showSets },
      { p: 'hideMasteredSets', l: 'Hide mastered sets', t: 'checkbox', show: o => o.showSets }, { p: 'hideEmptySets', l: 'Hide sets with nothing unlocked', t: 'checkbox', show: o => o.showSets },
      { p: 'maxSets', l: 'Show at most (0 = all)', t: 'range', min: 0, max: 20, show: o => o.showSets },
      { p: 'autoScroll', l: 'Auto-scroll when the panel overflows', t: 'checkbox' }, { p: 'scrollSec', l: 'Scroll time (s)', t: 'range', min: 5, max: 120, show: o => o.autoScroll }],
    presence: [{ p: 'prefix', l: 'Prefix text' }, { p: 'marquee', l: 'Scrolling marquee', t: 'checkbox' }, { p: 'align', l: 'Align', t: 'select', o: ['left', 'center', 'right'] }],
    media: [{ p: 'image', l: 'Image', t: 'select', o: [{ group: 'RetroAchievements', items: [['boxart', 'Box art'], ['title', 'Title screen'], ['ingame', 'In-game'], ['icon', 'Icon']] },
        { group: 'LaunchBox (your library)', items: D.LB_ART.map(([v, l]) => ['lb-' + v, l]).concat([['lb-cycle', 'Cycle through several (crossfade)']]) }] },
      { p: 'cycleTypes', l: 'Cycle through (comma separated: ' + D.LB_ART.map(x => x[0]).join(', ') + ')', full: true, show: o => o.image === 'lb-cycle' },
      { p: 'cycleSec', l: 'Seconds per image', t: 'range', min: 2, max: 60, show: o => o.image === 'lb-cycle' },
      { p: 'fallback', l: 'If LaunchBox has no such image', t: 'select', o: [['boxart', 'Use RetroAchievements box art'], ['title', 'Use RA title screen'], ['icon', 'Use RA icon'], ['none', 'Show nothing']], show: o => String(o.image).startsWith('lb-') },
      { p: 'fit', l: 'Fit', t: 'select', o: ['contain', 'cover'] }, { p: 'pixelated', l: 'Crisp pixels', t: 'checkbox' }]
  };
  // ---- "All overlays": shared settings every data overlay follows, unless that overlay has its own value (o._own).
  const DATA_OV = Object.keys(D.overlayDefaults());
  const INHERIT = COMMON.map(f => f.p).filter(p => p !== 'size');
  let allPreview = 'game';
  function overlayAll() {
    if (config.overlayAll && Object.keys(config.overlayAll).length) {
      const d = D.overlayDefaults().focus; for (const p of INHERIT) if (config.overlayAll[p] === undefined && d[p] !== undefined) config.overlayAll[p] = d[p]; // settings added in later versions
      return config.overlayAll;
    }
    // First time: start from the value most overlays already use; overlays that differ keep theirs as their own.
    const g = {};
    for (const p of INHERIT) {
      const n = {}; for (const k of DATA_OV) { const v = JSON.stringify((config.overlays[k] || {})[p]); n[v] = (n[v] || 0) + 1; }
      g[p] = JSON.parse(Object.entries(n).sort((a, b) => b[1] - a[1])[0][0]);
    }
    for (const k of DATA_OV) { const o = config.overlays[k]; if (o) o._own = INHERIT.filter(p => JSON.stringify(o[p]) !== JSON.stringify(g[p])); }
    config.overlayAll = g; api('/api/config', { overlayAll: g, overlays: config.overlays }).catch(() => {});
    return g;
  }
  const own = o => (o._own = Array.isArray(o._own) ? o._own : []);
  function switchGlobal() { const d = { switchAnim: 'cycle', speed: 1, pool: [], onLoad: false }; if (!config.overlayFx) config.overlayFx = d; else for (const k in d) if (config.overlayFx[k] === undefined) config.overlayFx[k] = d[k]; return config.overlayFx; }
  function switchPreviewRow(only) {
    const row = document.createElement('div'); row.className = 'full sw-btns';
    const sel = document.createElement('select'); sel.innerHTML = '<option value="">Next one (as set)</option>' + SwitchFX.ANIMS.map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('');
    const mk = (txt, cls, target) => { const bt = document.createElement('button'); bt.className = 'sm ' + cls; bt.textContent = txt;
      bt.onclick = async e => { e.preventDefault(); await api('/api/config', { overlays: config.overlays, overlayFx: switchGlobal() }).catch(() => {}); api('/api/switch-test', { anim: sel.value, only: target || '' }); if (!target) toast('Playing on every open overlay (OBS too)'); }; return bt; };
    row.append(sel, only ? mk('▶ Preview here', 'primary', only) : mk('▶ Preview', 'primary', allPreview), mk('▶ On all overlays', '', null));
    return row;
  }
  function renderAllOverlays(form, rerender) {
    const G = overlayAll();
    form.innerHTML = `<h2>⚙ All overlays</h2><p class="hint">These settings apply to every overlay. Anything you change on one overlay’s own page overrides it for that overlay only — it’s marked there with <b>↺</b> so you can hand it back to these settings.</p>`;
    const setAll = (p, v) => {
      const L = overlayAll(); if (L !== G) L[p] = JSON.parse(JSON.stringify(v)); // the live settings (the page may have been refreshed from the server meanwhile)
      for (const k of DATA_OV) { const o = config.overlays[k]; if (o && !own(o).includes(p)) o[p] = JSON.parse(JSON.stringify(v)); }
      lastEdit = Date.now(); api('/api/config', { overlayAll: overlayAll(), overlays: config.overlays }).catch(() => {});
      if (['transparent', 'panel', 'decor', 'frame'].includes(p)) rerender();
    };
    const look = document.createElement('details'); look.className = 'section'; look.open = true;
    look.innerHTML = '<summary>Look <span class="sub">colours, fonts, panel, text alignment &amp; layout</span></summary><div class="body"></div>';
    COMMON.filter(f => f.p !== 'size').forEach(f => { if (!f.show || f.show(G)) $('.body', look).appendChild(field(G, f, setAll)); });
    form.appendChild(look);
    // Game switch, for every overlay
    if (window.SwitchFX) {
      const S = switchGlobal(), saveS = () => { lastEdit = Date.now(); const L = switchGlobal(); if (L !== S) Object.assign(L, S); api('/api/config', { overlayFx: L }).catch(er => toast(er.message)); };
      const sw = document.createElement('details'); sw.className = 'section'; sw.open = true;
      sw.innerHTML = '<summary>Game switch animation <span class="sub">how every panel changes over when you switch games</span></summary><div class="body"></div>';
      const b = $('.body', sw);
      b.appendChild(field(S, { p: 'switchAnim', l: 'Animation', t: 'select', o: SwitchFX.MODES, full: true }, () => { saveS(); rerender(); }));
      b.appendChild(field(S, { p: 'speed', l: 'Speed', t: 'range', min: 0.25, max: 3, step: 0.05, full: true }, saveS));
      b.appendChild(field(S, { p: 'onLoad', l: 'Also play when an overlay first appears (OBS scene change)', t: 'checkbox', full: true }, saveS));
      if (S.switchAnim === 'cycle' || S.switchAnim === 'random') {
        const pool = document.createElement('div'); pool.className = 'full sw-pool';
        pool.innerHTML = '<div class="hint">Animations to ' + (S.switchAnim === 'cycle' ? 'cycle through' : 'pick from') + ' (none ticked = all):</div>' +
          SwitchFX.ANIMS.map(([k, l]) => `<label class="check"><input type="checkbox" data-k="${k}" ${S.pool.includes(k) ? 'checked' : ''}> ${esc(l)}</label>`).join('');
        $$('input', pool).forEach(i => i.onchange = () => { S.pool = $$('input', pool).filter(x => x.checked).map(x => x.dataset.k); saveS(); });
        b.appendChild(pool);
      }
      b.appendChild(switchPreviewRow(null));
      form.appendChild(sw);
    }
    // Overlays with their own settings
    const names = Object.fromEntries(OVERLAYS.map(o => [o[0], o[1]])), labels = Object.fromEntries(COMMON.map(f => [f.p, f.l]));
    const ownList = DATA_OV.map(k => [k, config.overlays[k]]).filter(([k, o]) => o && (own(o).length || o.switchOwn));
    const box = document.createElement('details'); box.className = 'section'; box.open = true;
    box.innerHTML = `<summary>Overlays with their own settings <span class="sub">${ownList.length ? ownList.length + ' overlay' + (ownList.length > 1 ? 's' : '') : 'none — all follow this page'}</span></summary><div class="body" style="display:block"></div>`;
    for (const [k, o] of ownList) {
      const r = document.createElement('div'); r.className = 'own-row';
      const what = own(o).map(p => labels[p] || p).concat(o.switchOwn ? ['Game switch animation'] : []);
      r.innerHTML = `<b>${esc(names[k] || k)}</b> <span class="hint">${esc(what.join(', '))}</span> `;
      const go = document.createElement('button'); go.className = 'sm'; go.textContent = 'Open'; go.onclick = e => { e.preventDefault(); selOverlay = k; renderOverlayTab(); };
      const rs = document.createElement('button'); rs.className = 'sm'; rs.textContent = '↺ Use All overlays';
      rs.onclick = e => { e.preventDefault(); const L = overlayAll(); for (const p of own(o)) o[p] = JSON.parse(JSON.stringify(L[p])); o._own = []; o.switchOwn = false; edited('overlays'); rerender(); toast((names[k] || k) + ' now follows All overlays'); };
      r.append(go, rs); $('.body', box).appendChild(r);
    }
    form.appendChild(box);
    // Which overlay the preview shows
    const pv = document.createElement('label'); pv.className = 'full'; pv.innerHTML = '<span>Preview on the right</span>';
    const ps = document.createElement('select'); ps.innerHTML = DATA_OV.map(k => `<option value="${k}" ${k === allPreview ? 'selected' : ''}>${esc(names[k] || k)}</option>`).join('');
    ps.onchange = () => { allPreview = ps.value; rerender(); }; pv.appendChild(ps); form.insertBefore(pv, form.children[2]);
  }
  // 📐 Canvas size of every overlay = the Browser source size in OBS (and the preview). Alerts: config.alerts.canvas; emote
  // map: config.overlayCanvas.map; the rest: overlays[id].size.
  const FIXED_CANVAS = ['map'];
  const CANVAS_PRESETS = [['1920x1080', '1920 × 1080 (Full HD)'], ['2560x1440', '2560 × 1440 (1440p)'], ['3840x2160', '3840 × 2160 (4K)'], ['1280x720', '1280 × 720 (720p)'], ['1080x1920', '1080 × 1920 (vertical)'], ['1920x1200', '1920 × 1200'], ['custom', 'Custom size…']];
  const saveCanvas = debounce(() => api('/api/config', { overlayCanvas: config.overlayCanvas }).catch(e => toast(e.message)), 250);
  const parseWH = (v, d) => { const [w, h] = String(v || d).split('x').map(Number); return [w || 1920, h || 1080]; };
  function canvasOf(id) {
    if (id === 'alerts') { const c = config.alerts.canvas || {}; return [+c.width || 1280, +c.height || 720]; }
    if (FIXED_CANVAS.includes(id)) return parseWH((config.overlayCanvas || {})[id], '1920x1080');
    return parseWH((config.overlays[id] || {}).size, '600x300');
  }
  function setCanvas(id, w, h, quiet) {
    w = Math.max(100, Math.min(7680, Math.round(+w) || 0)); h = Math.max(100, Math.min(7680, Math.round(+h) || 0));
    if (id === 'alerts') { config.alerts.canvas = Object.assign(config.alerts.canvas || {}, { width: w, height: h }); if (typeof canvasChanged === 'function') canvasChanged(); else edited('alerts'); }
    else if (FIXED_CANVAS.includes(id)) { (config.overlayCanvas = config.overlayCanvas || {})[id] = `${w}x${h}`; saveCanvas(); }
    else if (config.overlays[id]) { config.overlays[id].size = `${w}x${h}`; if (!quiet) edited('overlays'); }
  }
  // A size picker: presets, or your own width × height. onSet(w, h).
  function canvasPicker(label, hint, w, h, onSet, button) {
    const d = document.createElement('div'); d.className = 'canvas-bar';
    const key = `${w}x${h}`, sel = CANVAS_PRESETS.some(q => q[0] === key) ? key : 'custom';
    d.innerHTML = `<label>${label} <span class="hint">${hint}</span><select>${CANVAS_PRESETS.map(([v, t]) => `<option value="${v}" ${v === sel ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <div class="row cv-own" ${sel === 'custom' ? '' : 'hidden'}><input type="number" class="cv-w" min="100" max="7680" value="${w}"> × <input type="number" class="cv-h" min="100" max="7680" value="${h}"> px</div>${button ? `<button class="sm primary cv-go">${button}</button>` : ''}`;
    const s = $('select', d), own = $('.cv-own', d), W = $('.cv-w', d), H = $('.cv-h', d), go = $('.cv-go', d);
    const fire = () => onSet(+W.value, +H.value);
    s.onchange = () => { own.hidden = s.value !== 'custom'; if (s.value !== 'custom') { const [a, b] = s.value.split('x').map(Number); W.value = a; H.value = b; if (!go) fire(); } };
    W.oninput = H.oninput = () => { if (!go && +W.value >= 100 && +H.value >= 100) fire(); };
    if (go) go.onclick = () => fire();
    return d;
  }
  function renderOverlayTab() {
    const isAll = selOverlay === '_all';
    $('#overlay-picker').innerHTML = [['_all', '⚙ All overlays']].concat(OVERLAYS).map(([id, name]) => `<button data-id="${id}" class="${id === selOverlay ? 'active' : ''}${id === '_all' ? ' all-btn' : ''}">${name}</button>`).join('');
    $$('#overlay-picker button').forEach(b => b.onclick = () => { selOverlay = b.dataset.id; renderOverlayTab(); });
    const [id, name, desc] = isAll ? OVERLAYS.find(o => o[0] === allPreview) : OVERLAYS.find(o => o[0] === selOverlay);
    const url = `${location.origin}/overlay/${id}`;
    $('#ov-title').textContent = name; $('#ov-url').textContent = url;
    const form = $('#overlay-form'); form.innerHTML = `<h2>${esc(name)}</h2><p class="hint">${esc(desc)}</p>`;
    const iframe = $('#ov-iframe'), box = $('#ov-iframe-box');
    let w = 1920, h = 1080;
    if (id === 'alerts') {
      const cv = config.alerts.canvas; [w, h] = [cv.width, cv.height];
      form.insertAdjacentHTML('beforeend', `<p class="hint">Add as a Browser Source at <b>${cv.width}×${cv.height}</b>${cv.width >= 1920 ? ' covering your whole scene' : ' and place it wherever you want alerts to appear (OBS: right-click → Transform to resize it)'}. Change the size above (or under <b>Overlay canvas</b> in the Alerts tab). Design alerts in the <a href="#alerts" id="go-alerts">Alerts tab</a>. Tick <b>Control audio via OBS</b> if you want alert sounds on their own mixer channel.</p>`);
      $('#go-alerts').onclick = e => { e.preventDefault(); $('#tabs [data-tab=alerts]').click(); };
    } else if (id === 'map') {
      if (window.MapUI) MapUI.form(form, window.CheevoUI, () => { lastEdit = Date.now(); }); // its own settings (config.mapGuide), not an overlays.* entry
    } else {
      const o = config.overlays[id];
      [w, h] = String(o.size || '600x300').split('x').map(Number);
      if (isAll) { renderAllOverlays(form, renderOverlayTab); }
      const G = isAll ? null : overlayAll();
      const ch = p => {
        if (INHERIT.includes(p) && !own(o).includes(p)) { own(o).push(p); renderOverlayTab(); } // now this overlay's own value
        edited('overlays'); if (['transparent', 'panel', 'decor', 'frame', 'showSets', 'autoScroll', 'switchAnim'].includes(p)) renderOverlayTab(); if (p === 'size') sizeFrame();
      };
      const fields = COMMON.concat(SPECIFIC[id] || []);
      const wrap = document.createElement('div'); wrap.className = 'section'; wrap.innerHTML = '<div class="body" style="padding-top:12px"></div>';
      if (!isAll) fields.forEach(f => {
        if (f.show && !f.show(o)) return;
        const fe = field(o, f, ch);
        if (INHERIT.includes(f.p) && own(o).includes(f.p)) { // overrides All overlays: offer to hand it back
          fe.classList.add('own-field');
          const rb = document.createElement('button'); rb.className = 'sm own-reset'; rb.title = 'Use the All overlays setting again'; rb.textContent = '↺';
          rb.onclick = e => { e.preventDefault(); e.stopPropagation(); o[f.p] = JSON.parse(JSON.stringify(overlayAll()[f.p])); o._own = own(o).filter(x => x !== f.p); edited('overlays'); renderOverlayTab(); };
          fe.appendChild(rb);
        }
        $('.body', wrap).appendChild(fe);
      });
      if (!isAll) { const n = own(o).length; const h = document.createElement('p'); h.className = 'hint full'; h.innerHTML = n ? `<b>↺</b> marks the ${n} setting${n > 1 ? 's' : ''} this overlay sets itself; the rest follow <a href="#" class="go-all">⚙ All overlays</a>.` : `Colours, fonts and panel follow <a href="#" class="go-all">⚙ All overlays</a> until you change one here.`; $('.body', wrap).prepend(h); $('.go-all', h).onclick = e => { e.preventDefault(); selOverlay = '_all'; renderOverlayTab(); }; }
      if (!isAll) form.appendChild(wrap);
      if (!isAll) {
      if (id === 'list' && window.ListFX) {
        // Unlock animation: motion + effects + floating text + sound, each picked separately.
        const ua = document.createElement('details'); ua.className = 'section'; ua.open = true;
        ua.innerHTML = '<summary>Unlock animation <span class="sub">what a badge does the moment you unlock it</span></summary><div class="body"></div>';
        const b = $('.body', ua);
        const UF = [
          { p: 'unlockMotion', l: 'Badge motion', t: 'select', o: ListFX.MOTIONS }, { p: 'unlockEffect', l: 'Effect', t: 'select', o: ListFX.EFFECTS },
          { p: 'unlockEffect2', l: 'Second effect (layered)', t: 'select', o: ListFX.EFFECTS }, { p: 'unlockText', l: 'Floating text ({points} {title}, empty = none)' },
          { p: 'unlockTextColor', l: 'Text colour (empty = effect colour)', t: 'color' }, { p: 'unlockColor', l: 'Effect / highlight colour (empty = accent)', t: 'color' },
          { p: 'unlockColors', l: 'Particle colours (comma separated, empty = mix)', full: true, ph: '#ff004d, #ffec27, #29adff' },
          { p: 'unlockSpeed', l: 'Speed', t: 'range', min: 0.25, max: 3, step: 0.05 }, { p: 'unlockSize', l: 'Effect size', t: 'range', min: 0.3, max: 4, step: 0.1 },
          { p: 'particleCount', l: 'Particles', t: 'range', min: 4, max: 150 }, { p: 'unlockDelaySec', l: 'Wait before playing (s — e.g. until your alert ends)', t: 'range', min: 0, max: 20, step: 0.5 },
          { p: 'highlightStyle', l: 'Afterwards, highlight it with', t: 'select', o: ListFX.HIGHLIGHTS }, { p: 'highlightSec', l: 'Highlight for (s)', t: 'range', min: 1, max: 120 },
          { p: 'unlockMove', l: 'Moving up to the unlocked ones (when sorted “unlocked first”)', t: 'select', o: ListFX.MOVES },
          { p: 'unlockMoveWhen', l: 'Order', t: 'select', o: [['after', 'Unlock where it is, then move'], ['before', 'Move first, then unlock there']] },
          { p: 'scrollToNew', l: 'Scroll the list to the new badge', t: 'checkbox' }, { p: 'unlockSound', l: 'Sound', t: 'select', o: D.SYNTH_OPTIONS }, { p: 'unlockVolume', l: 'Sound volume', t: 'range', min: 0, max: 1, step: 0.05 }
        ];
        for (const f of UF) b.appendChild(field(o, f, ch));
        const pv = document.createElement('button'); pv.className = 'primary full'; pv.textContent = '▶ Preview unlock animation'; pv.style.justifySelf = 'start';
        pv.onclick = async e => { e.preventDefault(); clearTimeout(pv._t); await api('/api/config', { overlays: config.overlays }).catch(() => {}); api('/api/list-test', {}).catch(er => toast(er.message)); };
        b.appendChild(pv);
        form.appendChild(ua);
      }
      if (id === 'hunt' || id === 'goal') huntGoalForm(id, o, form, ch);
      if (window.SwitchFX) {
        // This overlay's game switch: follows the All overlays page unless set here.
        const G = switchGlobal(), sw = document.createElement('details'); sw.className = 'section'; sw.open = true;
        const same = SwitchFX.MODES.find(m => m[0] === G.switchAnim);
        sw.innerHTML = '<summary>Game switch animation <span class="sub">' + (o.switchOwn ? 'this overlay’s own' : 'following ⚙ All overlays') + '</span></summary><div class="body"></div>';
        const b = $('.body', sw);
        // Off by default: the overlay follows All overlays. Tick to give it its own animation and speed.
        b.appendChild(field(o, { p: 'switchOwn', l: 'Use its own game switch animation', t: 'checkbox', full: true }, () => {
          if (o.switchOwn && !o.switchAnim) { o.switchAnim = G.switchAnim; o.switchSpeed = G.speed; }
          edited('overlays'); renderOverlayTab();
        }));
        if (o.switchOwn) {
          b.appendChild(field(o, { p: 'switchAnim', l: 'Animation', t: 'select', full: true, o: SwitchFX.MODES }, ch));
          b.appendChild(field(o, { p: 'switchSpeed', l: 'Speed', t: 'range', min: 0.25, max: 3, step: 0.05, full: true }, ch));
        } else {
          const h = document.createElement('p'); h.className = 'hint full';
          h.innerHTML = `Plays <b>${esc(same ? same[1].replace(/^\S+ /, '') : G.switchAnim)}</b> at speed ${G.speed}, like every overlay. Change it on <a href="#" class="go-all2">⚙ All overlays</a>.`;
          $('.go-all2', h).onclick = e => { e.preventDefault(); selOverlay = '_all'; renderOverlayTab(); }; b.appendChild(h);
        }
        b.appendChild(switchPreviewRow(id));
        form.appendChild(sw);
      }
      if (o.labels) {
        const t = document.createElement('div'); t.className = 'section';
        t.innerHTML = `<div class="body" style="display:block;padding-top:12px"><b>Labels</b><table class="labels-table">${Object.entries(o.labels).map(([k, v]) => `<tr><td><input type="checkbox" data-k="${k}" ${v.show ? 'checked' : ''}></td><td class="hint">${k}</td><td><input type="text" data-k="${k}" value="${esc(v.text)}"></td></tr>`).join('')}</table></div>`;
        $$('input[type=checkbox]', t).forEach(i => i.onchange = () => { o.labels[i.dataset.k].show = i.checked; edited('overlays'); });
        $$('input[type=text]', t).forEach(i => i.oninput = () => { o.labels[i.dataset.k].text = i.value; edited('overlays'); });
        form.appendChild(t);
      }
      if (id === 'progress' && o.showSets) form.appendChild(setsTable(o));
      }
    }
    { // 📐 under the description (the hype train / map / video / captions settings draw the whole form themselves)
      const [cw, ch] = canvasOf(id), bar = !isAll ? canvasPicker('📐 Canvas size', '— the Browser source size in OBS', cw, ch, (a, b) => { setCanvas(id, a, b); sizeFrame(); })
        : canvasPicker('📐 Canvas size for every overlay', '— sets the Browser source size of all of them at once (alerts too)', 1920, 1080, (a, b) => {
          if (!confirm(`Set every overlay's canvas to ${a} × ${b}?`)) return;
          for (const [oid] of OVERLAYS) setCanvas(oid, a, b, true); edited('overlays'); renderOverlayTab(); toast(`📐 Every overlay is now ${a} × ${b} — set the same size on their Browser sources in OBS.`);
        }, '📐 Apply to all');
      const at = form.querySelector(':scope > p.hint'); form.insertBefore(bar, at ? at.nextSibling : form.firstChild);
    }
    function sizeFrame() {
      [w, h] = canvasOf(id);
      w = w || 600; h = h || 300;
      $('#ov-size').textContent = `OBS: Sources → + → Browser → URL above, width ${w}, height ${h}. Leave “Custom CSS” empty.`;
      const avail = box.parentElement.clientWidth - 36, sc = Math.min(1, avail / w);
      iframe.style.width = w + 'px'; iframe.style.height = h + 'px'; iframe.style.transform = `scale(${sc})`;
      box.style.width = w * sc + 'px'; box.style.height = h * sc + 'px';
    }
    if (iframe.dataset.src !== url) { iframe.src = url; iframe.dataset.src = url; }
    requestAnimationFrame(sizeFrame);
  }
  // ---- Achievement hunt / session goal: animations, celebration and preview buttons
  function huntGoalForm(id, o, form, ch) {
    const sec = (title, sub) => { const d = document.createElement('details'); d.className = 'section'; d.open = true; d.innerHTML = `<summary>${title} <span class="sub">${sub}</span></summary><div class="body"></div>`; form.appendChild(d); return $('.body', d); };
    const FXL = window.ListFX ? ListFX.EFFECTS : [['none', 'None']], MOT = window.ListFX ? ListFX.MOTIONS : [['none', 'None']];
    const btn = (label, cls, fn) => { const b = document.createElement('button'); b.className = 'sm ' + (cls || ''); b.textContent = label; b.onclick = async e => { e.preventDefault(); await api('/api/config', { overlays: config.overlays }).catch(() => {}); fn(); }; return b; };
    const go = (label, tab) => { const a = document.createElement('a'); a.href = '#'; a.textContent = label; a.onclick = e => { e.preventDefault(); $(`#tabs [data-tab=${tab}]`).click(); }; return a; };
    if (id === 'hunt') {
      const b = sec('✅ Tick-off animation', 'what happens the moment you unlock one');
      [{ p: 'tickMotion', l: 'Badge motion', t: 'select', o: MOT }, { p: 'tickEffect', l: 'Effect', t: 'select', o: FXL }, { p: 'tickText', l: 'Floating text ({points} {title}, empty = none)' },
       { p: 'tickSound', l: 'Sound', t: 'select', o: D.SYNTH_OPTIONS }, { p: 'tickVolume', l: 'Volume', t: 'range', min: 0, max: 1, step: 0.05 }, { p: 'highlightSec', l: 'Highlight the row for (s)', t: 'range', min: 1, max: 60 },
       { p: 'completeText', l: 'When every one is ticked (empty = nothing)', full: true }, { p: 'completeFx', l: 'Hunt complete effect', t: 'select', o: FXL }, { p: 'completeSound', l: 'Hunt complete sound', t: 'select', o: D.SYNTH_OPTIONS }]
        .forEach(f => b.appendChild(field(o, f, ch)));
      const row = document.createElement('div'); row.className = 'full sw-btns';
      row.append(btn('▶ Preview a tick', 'primary', () => api('/api/hunt', { action: 'test' }).catch(er => toast(er.message))));
      const h = document.createElement('p'); h.className = 'hint full'; h.append('Pick the achievements to hunt on the '); h.append(go('Focus tab', 'focus')); h.append('. Each game keeps its own list.');
      b.append(row, h);
    } else {
      const b = sec('🎉 Celebration', 'when the goal is reached');
      [{ p: 'reachedText', l: 'Text once reached (empty = none)', full: true }, { p: 'reachedColor', l: 'Reached colour', t: 'color' }, { p: 'keepGlow', l: 'Keep glowing after it’s reached', t: 'checkbox' },
       { p: 'celebrateFx', l: 'Effect', t: 'select', o: FXL }, { p: 'celebrateFx2', l: 'Second effect', t: 'select', o: FXL },
       { p: 'celebrateSound', l: 'Sound', t: 'select', o: D.SYNTH_OPTIONS }, { p: 'celebrateVolume', l: 'Volume', t: 'range', min: 0, max: 1, step: 0.05 }, { p: 'celebrateSec', l: 'Celebrate for (s)', t: 'range', min: 2, max: 30 }]
        .forEach(f => b.appendChild(field(o, f, ch)));
      const row = document.createElement('div'); row.className = 'full sw-btns';
      row.append(btn('▶ Preview the celebration', 'primary', () => api('/api/goal', { action: 'test' }).catch(er => toast(er.message))));
      const h = document.createElement('p'); h.className = 'hint full'; h.append('Set the goal itself on the '); h.append(go(GOAL_TAB === 'extras' ? 'Extras tab' : 'Focus tab', GOAL_TAB)); h.append('.');
      b.append(row, h);
    }
  }
  // One row per bonus set of the game being tracked: show/hide and rename. Saved by set id, so it is remembered per game.
  function setsTable(o) {
    o.setLabels = o.setLabels || {};
    const t = document.createElement('div'); t.className = 'section';
    const sets = state && state.game ? (state.game.setSummaries || []).filter(x => !x.isCore) : [];
    if (!sets.length) {
      t.innerHTML = `<div class="body" style="display:block;padding-top:12px"><b>Bonus sets</b><p class="hint">${state && state.game ? 'This game has no bonus sets.' : 'Start tracking a game to edit its bonus sets here.'}</p></div>`;
      return t;
    }
    t.innerHTML = `<div class="body" style="display:block;padding-top:12px"><b>Bonus sets — ${esc(state.game.title)}</b>
      <p class="hint" style="margin:4px 0 8px">Untick to hide a set; type to rename it (empty = its real name).</p>
      <table class="labels-table">${sets.map(x => { const l = o.setLabels[x.id] || {}; return `<tr><td><input type="checkbox" data-id="${x.id}" ${l.show === false ? '' : 'checked'}></td>
        <td class="hint" style="white-space:nowrap">${esc(x.type)} · ${x.totals.earned}/${x.totals.count}</td><td><input type="text" data-id="${x.id}" value="${esc(l.text || '')}" placeholder="${esc(x.title)}"></td></tr>`; }).join('')}</table></div>`;
    const entry = id => (o.setLabels[id] = o.setLabels[id] || { show: true, text: '' });
    $$('input[type=checkbox]', t).forEach(i => i.onchange = () => { entry(i.dataset.id).show = i.checked; edited('overlays'); });
    $$('input[type=text]', t).forEach(i => i.oninput = () => { entry(i.dataset.id).text = i.value; edited('overlays'); });
    return t;
  }
  $('#btn-copy-url').onclick = () => { navigator.clipboard.writeText($('#ov-url').textContent); toast('Copied'); };

  // ============================================================ focus tab
  let focusPick = 'focus'; try { focusPick = localStorage.getItem('cheevo-focus-pick') || 'focus'; } catch (e) { /* private mode */ }
  $('#focus-pick').value = focusPick;
  $('#focus-pick').onchange = e => { focusPick = e.target.value; try { localStorage.setItem('cheevo-focus-pick', focusPick); } catch (er) { /* ignore */ } renderFocus(); };
  const ACH_SORT = [['order', 'Game order'], ['name', 'Name A → Z', a => a.title], ['pts-d', 'Most points', a => +a.points || 0, 'desc'], ['pts', 'Fewest points', a => +a.points || 0], ['left', 'Still locked first', a => a.earned ? 1 : 0], ['got', 'Unlocked first', a => a.earned ? 0 : 1],
    ['rare', 'Rarest first', a => a.unlockRate == null || a.unlockRate === '' ? null : +a.unlockRate], ['common', 'Most common first', a => a.unlockRate == null || a.unlockRate === '' ? null : +a.unlockRate, 'desc']];
  function renderFocus() {
    if (!$('#focus-sort')) { const t = document.createElement('div'); t.id = 'focus-sort'; t.className = 'sl-row'; t.append(SortLists.bar('focus', ACH_SORT, renderFocus)); $('#focus-grid').before(t); }
    $('#focus-mode').value = config.overlays.focus.mode;
    renderHunt(); renderGoalStatus();
    const g = state.game, grid = $('#focus-grid');
    grid.classList.toggle('pick-hunt', focusPick === 'hunt');
    if (!g) { grid.innerHTML = '<p class="hint">Start tracking a game first.</p>'; return; }
    const fid = state.focus && state.focus.id, hunted = new Set(((state.hunt || {}).items || []).map(a => a.id));
    const sets = g.setSummaries && g.setSummaries.length ? g.setSummaries : [{ id: 0, isCore: true, title: 'Core', totals: g.totals }];
    const item = a => `<button class="fitem ${a.id === fid ? 'sel' : ''}${hunted.has(a.id) ? ' hunted' : ''}" data-id="${a.id}" title="${focusPick === 'hunt' ? (hunted.has(a.id) ? 'Remove from the hunt' : 'Add to the hunt') : 'Make this the Focus achievement'}"><img src="${esc(a.badge)}" class="${a.earned ? '' : 'locked'}"><div><div class="t">${esc(a.title)} · ${a.points}</div><div class="d">${esc(a.description)}</div></div>${hunted.has(a.id) ? '<span class="hunt-tag" title="In the hunt">🎯</span>' : ''}</button>`;
    grid.innerHTML = sets.map(x => {
      const list = g.achievements.filter(a => x.isCore ? !(a.setType && a.setType !== 'core') : a.setId === x.id).sort((a, b) => a.displayOrder - b.displayOrder);
      return (sets.length > 1 ? `<h3 style="grid-column:1/-1;margin:10px 0 0">${esc(x.title)} · ${x.totals.earned}/${x.totals.count}</h3>` : '') + SortLists.sort('focus', ACH_SORT, list).map(item).join('');
    }).join('');
    $$('.fitem', grid).forEach(b => b.onclick = async () => {
      if (focusPick === 'hunt') { await api('/api/hunt', { action: 'toggle', id: +b.dataset.id }).catch(er => toast(er.message)); return; }
      if (!['manual', 'after'].includes(config.overlays.focus.mode)) { config.overlays.focus.mode = 'manual'; edited('overlays'); } // “after” keeps going from the badge you click
      await api('/api/focus', { id: +b.dataset.id });
    });
  }

  // ---- 🎯 Achievement hunt: the picked achievements (per game), their order, and what the bot says about them
  const GOAL_TAB = document.getElementById('tab-extras') ? 'extras' : 'focus'; // the tracker edition has no Extras tab
  let huntBuilt = false, huntSaveT = null, H = null;
  function renderHunt() {
    const card = $('#hunt-card'); if (!card) return;
    if (!huntBuilt) {
      huntBuilt = true; H = clone(config.hunt || {});
      card.innerHTML = `<h2>🎯 Achievement hunt <span class="hint" id="hunt-game"></span></h2>
        <p class="hint">Pick a few achievements to go for this stream: set <b>Clicking a badge</b> below to 🎯, then click them. They show as a checklist on <code>${esc(location.origin)}/overlay/hunt</code> and tick off live as you unlock them. Each game keeps its own list.</p>
        <div id="hunt-list" class="hunt-list"></div><div class="row wrap" id="hunt-btns"></div>`;
      const b = (label, cls, fn) => { const x = document.createElement('button'); x.className = 'sm ' + (cls || ''); x.textContent = label; x.onclick = async e => { e.preventDefault(); try { await fn(); } catch (er) { toast(er.message); } }; return x; };
      $('#hunt-btns').append(
        b('🎯 Pick achievements', 'primary', () => { focusPick = 'hunt'; $('#focus-pick').value = 'hunt'; try { localStorage.setItem('cheevo-focus-pick', 'hunt'); } catch (e) { /* */ } renderFocus(); $('#focus-grid').scrollIntoView({ behavior: 'smooth', block: 'start' }); }),
        b('▶ Preview a tick', '', () => api('/api/hunt', { action: 'test' })),
        b('🗑 Clear the list', 'danger', async () => { if (!((state.hunt || {}).total)) return; if (await ask('Clear the hunt list for this game?')) await api('/api/hunt', { action: 'clear' }); }),
        b('Copy overlay URL', '', async () => { await navigator.clipboard.writeText(location.origin + '/overlay/hunt'); toast('Copied'); }),
        b('🎨 Style it', '', () => { selOverlay = 'hunt'; $('#tabs [data-tab=overlays]').click(); }));
      if (config.bot) { // chat parts: main app only
        $('#hunt-btns').append(b('💬 Post the hunt to chat', '', async () => { const r = await api('/api/hunt', { action: 'chat' }); toast('Posted: ' + r.text); }));
        const save = () => { lastEdit = Date.now(); clearTimeout(huntSaveT); huntSaveT = setTimeout(() => api('/api/config', { hunt: H }).catch(er => toast(er.message)), 400); };
        const d = document.createElement('details'); d.className = 'section';
        d.innerHTML = '<summary>💬 Chat <span class="sub">recap at the end of the stream, ticks and the !hunt command</span></summary><div class="body"></div>';
        const body = $('.body', d), tk = '{huntDone} {huntTotal} {huntGot} {huntLeft} {huntPercent} {game}';
        [{ p: 'recapOnEnd', l: '📴 Post the hunt recap when the session ends (stream ends / End session)', t: 'checkbox', full: true },
         { p: 'endMessage', l: 'Recap message — ' + tk, t: 'textarea', full: true },
         { p: 'tickChat', l: '🎯 Post when a hunted achievement unlocks', t: 'checkbox', full: true }, { p: 'tickMessage', l: 'Message — {title} {points} ' + tk, full: true },
         { p: 'doneChat', l: '🏆 Post when the whole hunt is done', t: 'checkbox', full: true }, { p: 'doneMessage', l: 'Message — ' + tk, full: true }].forEach(f => body.appendChild(field(H, f, save)));
        const h = document.createElement('p'); h.className = 'hint full'; h.innerHTML = 'Viewers can type <b>!hunt</b> any time (rename or reword it on Chatbot → RetroAchievements). Messages go out only while the chatbot is on.';
        body.appendChild(h); card.appendChild(d);
      }
      if (GOAL_TAB === 'focus') { const gc = document.createElement('div'); gc.className = 'card'; $('#focus-top').appendChild(gc); goalCard(gc); }
    }
    const h = state.hunt || { items: [] }, list = $('#hunt-list');
    $('#hunt-game').textContent = state.game ? `— ${state.game.title} · ${h.done}/${h.total}` : '';
    list.innerHTML = !state.game ? '<p class="hint">Start tracking a game first.</p>' : h.items.length ? h.items.map((a, i) => `<div class="hunt-row${a.earned ? ' done' : ''}" data-id="${a.id}">
        <span class="hunt-ck">${a.earned ? '✔' : ''}</span><img src="${esc(a.badge)}" class="${a.earned ? '' : 'locked'}"><div class="grow"><b>${esc(a.title)}</b> <span class="hint">${a.points} pts${a.unlockRate != null ? ' · ' + a.unlockRate + '%' : ''}</span><div class="hint">${esc(a.description)}</div></div>
        <button class="mini" data-mv="-1" ${i ? '' : 'disabled'} title="Up">▲</button><button class="mini" data-mv="1" ${i < h.items.length - 1 ? '' : 'disabled'} title="Down">▼</button><button class="mini danger" data-rm title="Remove">✕</button></div>`).join('')
      : '<p class="hint">Nothing picked yet — press <b>🎯 Pick achievements</b>, then click badges below.</p>';
    $$('.hunt-row', list).forEach(r => {
      const id = +r.dataset.id;
      $$('[data-mv]', r).forEach(x => x.onclick = () => api('/api/hunt', { action: 'move', id, dir: +x.dataset.mv }).catch(er => toast(er.message)));
      $('[data-rm]', r).onclick = () => api('/api/hunt', { action: 'remove', id }).catch(er => toast(er.message));
    });
  }

  // ---- 🏁 Session goal (Extras tab in the full app, Focus tab in the tracker edition)
  let goalEls = null;
  function goalCard(card) {
    const G = config.goal = config.goal || {};
    let t = null; const save = () => { lastEdit = Date.now(); clearTimeout(t); t = setTimeout(() => api('/api/config', { goal: G }).then(() => renderGoalStatus()).catch(er => toast(er.message)), 400); };
    card.innerHTML = `<h2>🏁 Session goal</h2><p class="hint">Set a goal for this stream — it counts from the start of the session. Show it with <code>${esc(location.origin)}/overlay/goal</code>; it celebrates when you get there.</p>`;
    const sw = field(G, { p: 'enabled', l: 'Goal on', t: 'checkbox' }, () => { save(); draw(); }); card.appendChild(sw);
    const grid = document.createElement('div'); grid.className = 'goal-grid'; card.appendChild(grid);
    const status = document.createElement('div'); status.className = 'goal-status';
    const draw = () => {
      grid.innerHTML = '';
      const fs = [{ p: 'type', l: 'Goal', t: 'select', o: [['achievements', '🏆 Number of achievements'], ['points', '⭐ Points'], ['retropoints', '💠 RetroPoints (true points)'], ['percent', '📈 Completion % of the game'], ['mastery', '👑 Master the game']] },
        { p: 'target', l: G.type === 'percent' ? 'Reach (% complete)' : 'Target', t: 'number', min: 1, max: G.type === 'percent' ? 100 : 1000000, show: () => G.type !== 'mastery' },
        { p: 'label', l: 'Name on the overlay', full: true }];
      if (config.bot) fs.push({ p: 'chat', l: '💬 Post in chat when it’s reached', t: 'checkbox', full: true }, { p: 'message', l: 'Chat message — {label} {current} {target} {unit} {percent} {game}', full: true, show: () => G.chat !== false });
      else fs.push({ p: 'gapHours', l: 'A new session starts after a break of (hours)', t: 'number', min: 1, max: 72 });
      fs.forEach(f => { if (!f.show || f.show()) grid.appendChild(field(G, f, p => { save(); if (p === 'type' || p === 'chat') draw(); })); });
      grid.appendChild(status);
    };
    draw();
    const row = document.createElement('div'); row.className = 'row wrap';
    const b = (label, cls, fn) => { const x = document.createElement('button'); x.className = 'sm ' + (cls || ''); x.textContent = label; x.onclick = async e => { e.preventDefault(); try { await fn(); } catch (er) { toast(er.message); } }; return x; };
    row.append(b('▶ Preview the celebration', 'primary', () => api('/api/goal', { action: 'test' })),
      b('↺ Start a new session (count from 0)', '', async () => { if (await ask('Start a new session? The goal counts from zero again.')) { await api('/api/goal', { action: 'new-session' }); toast('New session started'); } }),
      b('Copy overlay URL', '', async () => { await navigator.clipboard.writeText(location.origin + '/overlay/goal'); toast('Copied'); }),
      b('🎨 Style it', '', () => { selOverlay = 'goal'; $('#tabs [data-tab=overlays]').click(); }));
    card.appendChild(row);
    goalEls = { status }; renderGoalStatus();
  }
  function renderGoalStatus() {
    if (!goalEls) return;
    const g = state && state.goal;
    goalEls.status.className = 'goal-status full';
    goalEls.status.innerHTML = !g || !g.enabled ? '<span class="hint">The goal is off.</span>'
      : `<div class="goal-line"><b>${esc(g.label || 'Goal')}</b><span>${g.unit === '%' ? Math.round(g.current) + '% / ' + g.target + '%' : g.current.toLocaleString() + ' / ' + g.target.toLocaleString() + ' ' + esc(g.unit)}${g.reached ? ' — reached! 🎉' : ''}</span></div><div class="bar goal-bar"><div style="width:${g.pct}%"></div></div>`;
  }
  $('#focus-mode').onchange = e => { config.overlays.focus.mode = e.target.value; edited('overlays'); };

  // ============================================================ library
  const LIB_SORT = [['name', 'Name A → Z', m => m.name], ['name-d', 'Name Z → A', m => m.name, 'desc'], ['new', 'Newest first', m => m.at || 0, 'desc'], ['old', 'Oldest first', m => m.at || 0], ['big', 'Biggest first', m => m.size, 'desc'], ['small', 'Smallest first', m => m.size],
    ['kind', 'Kind (video, image, sound…)', m => /\.anim\.json$/i.test(m.name) ? '1' : /\.(webm|mp4|mov)$/i.test(m.name) ? '2' : /\.(mp3|wav|ogg|m4a)$/i.test(m.name) ? '4' : '3'], ['ext', 'File type', m => m.name.split('.').pop().toLowerCase()]];
  let libFind = '';
  function renderLibrary() {
    const el = $('#library'); if (!el) return;
    if (!$('#lib-tools')) {
      const t = document.createElement('div'); t.id = 'lib-tools'; t.className = 'sl-row'; const f = document.createElement('input'); f.type = 'search'; f.placeholder = '🔎 Find a file…'; f.setAttribute('aria-label', 'Find a file');
      f.oninput = () => { libFind = f.value.trim().toLowerCase(); renderLibrary(); }; t.append(f, SortLists.bar('media', LIB_SORT, renderLibrary)); el.before(t);
    }
    const shown = SortLists.sort('media', LIB_SORT, media).filter(m => !libFind || m.name.toLowerCase().includes(libFind));
    el.innerHTML = shown.length ? shown.map(m => {
      const v = /\.(webm|mp4|mov)$/i.test(m.name), au = /\.(mp3|wav|ogg|m4a)$/i.test(m.name);
      return `<div class="lib-item"><div class="thumb checker">${v ? `<video class="lazy-media" data-lazy="${esc(m.url)}" muted loop playsinline preload="none"></video>` : au ? `<audio class="lazy-media" data-lazy="${esc(m.url)}" preload="none" controls style="width:100%"></audio>` : `<img src="${m.url}" loading="lazy" decoding="async">`}</div><div class="lib-name">${esc(m.name)}</div><div class="row" style="margin-top:6px"><span class="hint grow" style="margin:0">${(m.size / 1024 / 1024).toFixed(2)} MB</span>${/\.(mp4|mov)$/i.test(m.name) ? `<button class="sm" data-conv="${esc(m.url)}" title="Make a WebM copy of this video (works in every browser source)">→ WebM</button>` : ''}<button class="sm danger" data-del="${esc(m.name)}">Delete</button></div></div>`;
    }).join('') : `<p class="hint">${media.length ? 'No file matches.' : 'Nothing uploaded yet.'}</p>`;
    $$('[data-del]', el).forEach(b => b.onclick = () => deleteMedia(b.dataset.del));
    $$('[data-conv]', el).forEach(b => b.onclick = () => convertToWebm(b.dataset.conv, b));
  }
  // Deletes an uploaded file. If alert styles use it, say which ones; they are cleared so nothing points at a missing file.
  async function deleteMedia(name) {
    const url = '/media/' + encodeURIComponent(name);
    const users = config.alerts.styles.filter(s => s.media.url === url || s.sound.url === url).map(s => s.name);
    const msg = users.length ? `Delete “${name}”?\n\nIt's used by: ${users.join(', ')}. Those alerts will play without it.` : `Delete “${name}”? This can't be undone.`;
    if (!await UI.ask(msg)) return;
    try {
      const r = await api('/api/media/delete', { name });
      config = Object.assign(config, r.config || {});
      await loadMedia(); renderAlertsTab();
      toast(`Deleted ${name}`);
    } catch (e) { toast(e.message); }
  }
  $('#btn-lib-upload').onclick = () => $('#lib-file').click();
  $('#lib-file').onchange = async e => { for (const f of e.target.files) { try { await upload(f); } catch (er) { toast(er.message); } } toast('Uploaded'); e.target.value = ''; };

  // ============================================================ live data
  let first = true;
  const es = Live('/events');
  es.addEventListener('media', () => loadMedia().catch(() => {}));
  es.addEventListener('config', e => {
    const c = JSON.parse(e.data);
    if (config && Date.now() - lastEdit < 2000) return; // don't clobber what is being typed
    config = c;
    if (first) { first = false; fillSetup(); renderAlertsTab(); const t = location.hash.slice(1); if (t) { const b = $(`#tabs [data-tab="${t}"]`); if (b) b.click(); } }
    else { renderStyleList(); }
  });
  es.addEventListener('goal', e => { if (state) { state.goal = JSON.parse(e.data); renderGoalStatus(); } });
  es.addEventListener('state', e => {
    state = JSON.parse(e.data); renderStatus(); renderNow(); if (config) renderFocus();
    const k = state.game ? state.game.id + ':' + (state.game.launchbox ? state.game.launchbox.id : '-') : '';
    if (k !== lbLastKey) { lbLastKey = k; loadLb(); }
  });
  let myVersion = null;
  es.addEventListener('version', e => {
    const v = JSON.parse(e.data).v;
    if (!myVersion) { myVersion = v; return; }
    if (v === myVersion) return;
    const tryReload = () => (Date.now() - lastEdit < 3000 || pbox._drag) ? setTimeout(tryReload, 1500) : location.reload();
    toast('Cheevo Studio was updated — reloading…'); setTimeout(tryReload, 1200);
  });
  es.addEventListener('quit', () => { es.close(); showStopped(); });
  es.addEventListener('update', e => {
    const n = upd && upd.notice; upd = JSON.parse(e.data); if (upd.notice === undefined) upd.notice = n; renderUpdate();
    if (window._cheevoWas && window._cheevoWas !== upd.current) { toast(`Cheevo Studio updated to ${upd.current}`); window._cheevoWas = null; }
  });
  es.addEventListener('status', e => { if (state) { state.status = JSON.parse(e.data); renderStatus(); } });
  loadMedia().catch(() => {});
  // ffmpeg status + one-click install (Media tab). Needed for Convert to WebM and baking keyed animations.
  let ffst = null;
  function renderFfmpeg() {
    const b = $('#ffmpeg-box'); if (!b || !ffst) return;
    const s = ffst;
    if (s.installing) b.innerHTML = `<b>Installing ffmpeg…</b> ${esc(s.step || '')} ${s.totalMb ? `${s.mb} / ${s.totalMb} MB` : s.mb ? s.mb + ' MB' : ''}<div class="ff-bar"><div style="width:${Math.round((s.progress || 0) * 100)}%"></div></div>`;
    else if (s.installed) b.innerHTML = `<span class="ff-ok">✓ ffmpeg is installed</span> <span class="hint" style="margin:0">— Convert to WebM and baking keyed animations are ready.</span>`;
    else b.innerHTML = `<div class="row wrap"><span><b>ffmpeg</b> isn’t installed. It’s a free tool Cheevo Studio uses to convert MP4 videos to WebM (OBS can’t play most MP4s) and to bake keyed animations.</span>${s.canInstall ? '<button class="sm primary" id="btn-ff-install">Install ffmpeg</button>' : ''}</div>${s.canInstall ? '<p class="hint" style="margin:4px 0 0">Downloads the official build (about 180 MB) into Cheevo Studio’s own <code>tools</code> folder — no admin rights or other changes to your PC.</p>' : ''}${s.error ? `<div class="err">${esc(s.error)}</div>` : ''}`;
    const btn = $('#btn-ff-install'); if (btn) btn.onclick = installFfmpeg;
  }
  async function installFfmpeg() { try { ffst = await api('/api/ffmpeg/install', {}); renderFfmpeg(); toast('Installing ffmpeg — you can keep using the app'); } catch (e) { toast(e.message); } }
  fetch('/api/ffmpeg').then(r => r.json()).then(s => { ffst = s; renderFfmpeg(); }).catch(() => {});
  es.addEventListener('ffmpeg', e => {
    const was = ffst && ffst.installing; ffst = Object.assign(ffst || {}, JSON.parse(e.data)); 
    if (was && !ffst.installing) fetch('/api/ffmpeg').then(r => r.json()).then(s => { ffst = s; renderFfmpeg(); if (s.installed) toast('ffmpeg installed ✓', 4000); });
    renderFfmpeg();
  });
  // MP4 → WebM copy (OBS's browser source usually can't play H.264 MP4).
  async function convertToWebm(url, btn) {
    if (btn) { btn.disabled = true; btn.textContent = 'Converting…'; }
    toast('Converting to WebM — this can take a minute for long videos');
    try { const r = await api('/api/media/convert', { url }); await loadMedia(); toast('Done — pick ' + decodeURIComponent(r.url.split('/').pop()) + ' instead of the MP4'); return r.url; }
    catch (e) {
      if (btn) { btn.disabled = false; btn.textContent = btn.closest('.lib-item') ? '→ WebM' : 'Convert to WebM'; }
      if (/ffmpeg isn’t installed/.test(e.message) && ffst && ffst.canInstall && await UI.ask('Converting needs ffmpeg (a free video tool, about 180 MB). Install it now? It only takes a minute — then press Convert again.')) { installFfmpeg(); $('#tabs [data-tab=library]').click(); }
      else toast(e.message, 9000);
      return null;
    }
  }
  // For the Setup tab's OBS, Pre-stream check and Export / Import cards (obs-ui.js, prestream-ui.js, backup-ui.js).
  window.CheevoUI = { field, api, toast, ask, esc, clone, upload, D, get config() { return config; }, get state() { return state; } };
})();
