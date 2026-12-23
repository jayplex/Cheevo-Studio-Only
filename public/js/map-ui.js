// Overlays tab → 🗺️ Map & guide (/overlay/map): find maps for the game you're playing and show them, pan / zoom and
// drop pins on them, let the map follow Rich Presence, add your own maps, show the achievement guide and run a
// step-by-step checklist you type. Server: guide.js. Settings: config.mapGuide.
// 📍 You are here (config.mapGuide.here): settings + "Test now" here; when no map overlay is open, this page does the
// matching itself (public/js/map-locate.js) so the marker still works in the preview below.
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const VIA = { door: '🚪 through the door', hud: '🧭 status-bar map', memory: '🎮 game memory', ai: '🤖 AI picked the room', manual: '📍 you set it' };
  let live = null, S = null, results = [], pinKind = 'here', mode = 'view', current = null, here = null, drawHere = () => {};

  function form(box, U, onEdit) {
    const esc = U.esc, cfg = U.config, D = U.D.config().mapGuide;
    const M = cfg.mapGuide = Object.assign({}, D, cfg.mapGuide || {}); M.sources = Object.assign({}, D.sources, M.sources || {}); M.maps = M.maps || {};
    let t = null;
    const save = () => { onEdit(); clearTimeout(t); t = setTimeout(() => U.api('/api/config', { mapGuide: M }).catch(e => U.toast(e.message)), 300); };
    const api = (p, b) => U.api('/api/map/' + p, b || {});
    const run = async (fn, okMsg) => { try { const r = await fn(); if (okMsg) U.toast(okMsg); await refresh(); return r; } catch (e) { U.toast(e.message); } };
    const F = (fs, obj, re) => { const g = document.createElement('div'); g.className = 'grid2'; for (const f of fs) if (!f.show || f.show(obj || M)) g.appendChild(U.field(obj || M, f, () => { save(); if (re || f.re) form(box, U, onEdit); })); return g; };
    const card = (title, hint) => { const c = document.createElement('div'); c.className = 'mgui-sec'; c.innerHTML = `<h3>${title}</h3>${hint ? `<p class="hint">${hint}</p>` : ''}`; box.appendChild(c); return c; };

    box.innerHTML = `<h2>🗺️ Map & guide</h2>
      <p class="hint">A map of where you are in the game, pins that show the way, the achievement guide and a step-by-step checklist — on their own overlay. Add <code>${esc(location.origin)}/overlay/map</code> to OBS (1920×1080, see-through) and keep it above your game.</p>
      <div class="mgui-status hint">Loading…</div>`;

    // ---------------------------------------------------------------- live control: the current map, pins, zoom
    const ctl = card('🎮 On screen now', 'Click the map below to move the view there — or switch to <b>📍 Drop pins</b> and click to mark the way.');
    ctl.insertAdjacentHTML('beforeend', `<div class="row wrap">
        <button class="sm primary" data-a="show">👁 Show</button><button class="sm" data-a="hide">🙈 Hide</button>
        <button class="sm" data-a="prev">◀ Previous map</button><button class="sm" data-a="next">Next map ▶</button>
        <label class="mgui-zoom">Zoom <input type="range" min="1" max="8" step="0.25" id="mg-zoom"></label><button class="sm" data-a="fit">⤢ Whole map</button><button class="sm" id="mg-hme2" title="Opens the map big — click the room you're in">📍 I'm here</button><button class="sm" id="mg-pop" title="Opens the map overlay in a window of its own — move it to another screen, resize it, or capture it as a window">🗗 Pop out</button></div>
      <div class="row wrap mgui-pinbar"><label class="check"><input type="radio" name="mg-mode" value="view" ${mode === 'view' ? 'checked' : ''}> 🎯 Click moves the view</label>
        <label class="check"><input type="radio" name="mg-mode" value="pin" ${mode === 'pin' ? 'checked' : ''}> 📍 Click drops a pin</label>
        <select id="mg-kind"><option value="here">🔴 You are here</option><option value="goal">⭐ Go here</option><option value="note">🔵 Note</option><option value="danger">🟠 Careful</option></select>
        <input id="mg-plabel" placeholder="Pin label (optional)" maxlength="60"><button class="sm" data-a="clearpins">🧹 Clear pins</button></div>
      <div class="mgui-map"><div class="mgui-empty hint">No map yet — search below.</div></div><div class="mgui-pins hint"></div>`);
    $('#mg-kind', ctl).value = pinKind; $('#mg-kind', ctl).onchange = e => { pinKind = e.target.value; };
    $$('input[name=mg-mode]', ctl).forEach(r => r.onchange = () => { mode = r.value; });
    ctl.addEventListener('click', e => {
      const a = e.target.dataset && e.target.dataset.a; if (!a) return;
      if (a === 'show') run(() => api('show'));
      else if (a === 'hide') run(() => api('hide'));
      else if (a === 'next' || a === 'prev') run(() => api(a));
      else if (a === 'fit') run(() => api('view', { x: 50, y: 50, zoom: 1 }));
      else if (a === 'clearpins') run(() => api('pins', { pins: [] }));
    });
    let zt = null; $('#mg-zoom', ctl).oninput = e => { clearTimeout(zt); zt = setTimeout(() => api('view', { zoom: +e.target.value }).catch(() => {}), 120); };

    // ---------------------------------------------------------------- find
    const fc = card('🔎 Find a map', 'Searches your own maps for this game and VGMaps.com (full maps of retro games). Or paste the address of any web page with maps (a wiki page, a guide) to pick from its pictures.');
    fc.insertAdjacentHTML('beforeend', `<div class="row wrap"><input id="mg-q" placeholder="e.g. maridia, world 2, dungeon 3 — or a web page address" style="flex:1;min-width:220px"><button class="sm primary" id="mg-go">🔎 Search</button><button class="sm" id="mg-all">📚 All maps for this game</button></div><div class="mgui-name hint"></div><div class="mgui-results"></div>`);
    const drawName = () => { const el = $('.mgui-name', fc); if (!el) return; const n = S && S.vgName; el.innerHTML = n ? `VGMaps lists this game as <b>${esc(n)}</b>. <button class="sm" id="mg-name-x">✕ Use the RetroAchievements name</button>` : ''; const x = $('#mg-name-x', el); if (x) x.onclick = () => run(() => api('name', { name: '' })); };
    const search = async q => { const el = $('.mgui-results', fc); el.innerHTML = '<span class="hint">Searching…</span>'; try { const r = await api('find', { q }); results = r.results || []; drawResults(); } catch (e) { el.innerHTML = `<span class="hint">⚠ ${esc(e.message)}</span>`; } };
    $('#mg-go', fc).onclick = () => search($('#mg-q', fc).value); $('#mg-q', fc).onkeydown = e => { if (e.key === 'Enter') search(e.target.value); };
    $('#mg-all', fc).onclick = () => { $('#mg-q', fc).value = ''; search(''); };
    function drawResults() {
      const el = $('.mgui-results', fc);
      el.innerHTML = results.length ? `<div class="hint">${results.length} map${results.length > 1 ? 's' : ''} — click one to put it on screen:</div>` + results.map((m, i) => `<button class="sm mgui-res${S && S.map && S.map.url === m.url ? ' on' : ''}" data-i="${i}" title="${esc(m.url)}">${esc(m.label)} <span class="hint">${esc(m.source)}</span></button>`).join('') : `<span class="hint">No maps found. Map sites often use another region's name for a game (<i>Dragon Warrior</i> for <i>Dragon Quest</i>, <i>Mega Man</i> for <i>Rockman</i>) — type the name it's sold under in your country and press <b>Search</b>; it's remembered for this game.</span>`;
      $$('.mgui-res', el).forEach(b => b.onclick = () => run(() => api('open', { index: +b.dataset.i })));
    }

    // ---------------------------------------------------------------- follow Rich Presence
    const fo = card('🧭 Follow where I am', 'RetroAchievements Rich Presence says where you are (e.g. “Samus is in Maridia”). When it names one of this game’s maps, that map comes up by itself.');
    fo.appendChild(F([{ p: 'follow', l: 'Switch the map to where I am', t: 'checkbox' }, { p: 'autoShow', l: 'Bring the map up by itself when it knows where I am', t: 'checkbox' }, { p: 'followHold', l: 'Not while I’ve picked a map myself', t: 'checkbox' }]));
    fo.insertAdjacentHTML('beforeend', `<div class="row wrap"><input id="mg-pres" placeholder="Try a Rich Presence line, e.g. Samus is in Norfair" style="flex:1"><button class="sm" id="mg-pres-go">▶ Try</button></div>`);
    $('#mg-pres-go', fo).onclick = () => run(async () => { const r = await api('test-follow', { text: $('#mg-pres', fo).value }); U.toast(r.followed ? `→ ${r.followed}` : 'No map matches that'); });

    // ---------------------------------------------------------------- 📍 you are here
    const hc = card('📍 You are here', 'Every few seconds the app takes a small picture of your game from OBS and looks for it on the map on screen, then puts a marker where you are and keeps it in view. <b>Works for 2D games whose maps are stitched together from real game screens</b> — Metroid, Zelda, Castlevania, Mega Man and most VGMaps.com maps. Not for 3D games, hand-drawn maps or the game’s own (in-game) map screens. Needs OBS connected (Setup tab → OBS).');
    const HC = M.here = Object.assign({}, D.here, M.here || {});
    hc.appendChild(F([{ p: 'enabled', l: '📍 Show where I am on the map', t: 'checkbox' }], HC));
    const NAT = [['0x0', 'Auto (tries NES, SNES, Game Boy, GBA, Genesis … sizes)'], ['256x240', 'NES — 256×240'], ['256x224', 'SNES / PC Engine — 256×224'], ['160x144', 'Game Boy / Color, Game Gear — 160×144'], ['240x160', 'Game Boy Advance — 240×160'], ['320x224', 'Genesis / Mega Drive — 320×224'], ['256x192', 'Master System / MSX — 256×192'], ['custom', 'Other — type the width / height below']];
    const natNow = `${+HC.nativeW || 0}x${+HC.nativeH || 0}`, natSel = NAT.some(n => n[0] === natNow) ? natNow : 'custom';
    { const h = document.createElement('h4'); h.className = 'mgui-sub'; h.textContent = '🔎 Finding you'; hc.appendChild(h); }
    hc.insertAdjacentHTML('beforeend', `<div class="grid2"><label>OBS source with the game<select id="mg-hsrc"><option value="">🔎 Pick automatically (first game / video capture)</option>${HC.source ? `<option value="${esc(HC.source)}" selected>${esc(HC.source)}</option>` : ''}</select><span class="hint mgui-hsrc"></span></label>
      <label>The game’s screen size<select id="mg-hnat">${NAT.map(n => `<option value="${n[0]}" ${n[0] === natSel ? 'selected' : ''}>${esc(n[1])}</option>`).join('')}</select></label></div>`);
    const HF = [{ p: 'nativeW', l: 'Screen width in game pixels (0 = auto)', t: 'number', min: 0, max: 2048, re: true }, { p: 'nativeH', l: 'Screen height (0 = same shape as the capture)', t: 'number', min: 0, max: 2048, re: true },
      { p: 'every', l: 'Look every (seconds)', t: 'number', min: 1, max: 60 }, { p: 'minConf', l: 'How sure before moving the marker (0.3 – 0.95)', t: 'number', min: 0.3, max: 0.95, step: 0.05 },
      { p: 'scanMaps', l: '🔁 Not found on this map? Check all of this game’s maps and switch to the one I’m on', t: 'checkbox' },
      { p: 'area', l: 'Where the game is in the capture', t: 'select', re: true, o: [['auto', '🔎 Find it (skips a bezel / border / side art — needs a few seconds of play)'], ['full', 'The whole capture (black bars trimmed)'], ['custom', '✂️ I’ll set the edges']] },
      { p: 'areaL', l: 'Cut from the left (%)', t: 'number', min: 0, max: 45, show: o => o.area === 'custom' }, { p: 'areaR', l: 'Cut from the right (%)', t: 'number', min: 0, max: 45, show: o => o.area === 'custom' },
      { p: 'areaT', l: 'Cut from the top (%)', t: 'number', min: 0, max: 45, show: o => o.area === 'custom' }, { p: 'areaB', l: 'Cut from the bottom (%)', t: 'number', min: 0, max: 45, show: o => o.area === 'custom' },
      { p: 'ignoreTop', l: 'Status bar at the top (% of the screen, not on the map)', t: 'number', min: 0, max: 45 }, { p: 'ignoreBottom', l: 'Status bar at the bottom (%)', t: 'number', min: 0, max: 45 },
      { p: 'marker', l: 'Marker', t: 'select', o: [['pin', '📍 Big pin with a label (bounces)'], ['dot', '🔴 Pulsing dot'], ['ring', '⭕ Ring'], ['avatar', '🙂 My RetroAchievements picture'], ['emoji', '😀 An emoji'], ['box', '⬜ Box around the screen']], re: true },
      { p: 'emoji', l: 'Emoji', show: o => o.marker === 'emoji' }, { p: 'label', l: 'Label on the pin (empty = none)', show: o => (o.marker || 'pin') === 'pin' }, { p: 'spotlight', l: '🔦 Spotlight — dim the map around me', t: 'checkbox' }, { p: 'color', l: 'Marker colour', t: 'color' }, { p: 'size', l: 'Marker size (px)', t: 'number', min: 10, max: 90 },
      { p: 'trail', l: 'Trail of where I’ve been', t: 'checkbox' }, { p: 'trailLen', l: 'Trail length (spots)', t: 'number', min: 2, max: 60 },
      { p: 'follow', l: 'Keep me in view (the map pans along)', t: 'checkbox' }, { p: 'screens', l: 'How much to show around me (game screens wide)', t: 'number', min: 1.5, max: 20, step: 0.5 },
      { p: 'searching', l: 'Show “📍 searching…” while I’m not found', t: 'checkbox' },
      { p: 'hideLost', l: 'Hide the map while it can’t find me (it keeps looking and comes back when it does)', t: 'checkbox' }, { p: 'hideAfter', l: 'Hide after (seconds)', t: 'number', min: 3, max: 120 },
      { p: 'sprite', l: 'Put the pin on my character (not just the middle of the screen)', t: 'checkbox' }, { p: 'battle', l: '⚔️ Battles & menus: keep my spot (learns this game’s battle screens)', t: 'checkbox' }];
    const cut = k => HF.findIndex(f => f.p === k), sub = t => { const h = document.createElement('h4'); h.className = 'mgui-sub'; h.textContent = t; hc.appendChild(h); };
    const TUNE = ['nativeW', 'nativeH', 'minConf', 'area', 'areaL', 'areaR', 'areaT', 'areaB', 'ignoreTop', 'ignoreBottom'];
    hc.appendChild(F(HF.slice(0, cut('marker')).filter(f => !TUNE.includes(f.p)), HC));
    const tune = document.createElement('details'); tune.className = 'mgui-more'; tune.open = localStorage.getItem('cheevo.mapTune') === '1';
    tune.innerHTML = '<summary>⚙️ Fine-tuning — screen size, how sure, where the game is in the capture, status bars</summary>'; tune.ontoggle = () => { try { localStorage.setItem('cheevo.mapTune', tune.open ? '1' : '0'); } catch (e) { /* */ } };
    tune.appendChild(F(HF.filter(f => TUNE.includes(f.p)), HC)); hc.appendChild(tune);
    sub('🎨 The marker & view'); hc.appendChild(F(HF.slice(cut('marker'), cut('sprite')), HC));
    sub('🧠 Smarts'); hc.appendChild(F(HF.slice(cut('sprite')), HC));
    hc.insertAdjacentHTML('beforeend', `<div class="row wrap"><button class="sm" id="mg-hme" title="Opens the map big — click the room you're in">📍 I'm here — click my spot</button><button class="sm primary" id="mg-htest">📸 Test now</button><button class="sm" id="mg-hforget">🗑 Forget my spot on this map</button><button class="sm" id="mg-hlook" title="The pin learns what your character looks like in each game. Forget it if it keeps following the wrong thing.">🎨 Forget my look & battle screens in this game</button><span class="hint">Tip: a status bar (hearts, energy) that isn’t part of the map? Set its size above so it’s left out.</span></div>
      <div class="mgui-htest hint"></div>`);
    $('#mg-hnat', hc).onchange = e => { if (e.target.value === 'custom') return; const [w, h] = e.target.value.split('x').map(Number); HC.nativeW = w; HC.nativeH = h; save(); form(box, U, onEdit); };
    $('#mg-hsrc', hc).onchange = e => { HC.source = e.target.value; save(); };
    fetch('/api/map/sources').then(r => r.json()).then(r => {
      const sel = $('#mg-hsrc', hc); if (!sel) return;
      sel.innerHTML = `<option value="">🔎 Pick automatically${r.auto ? ` (now: ${esc(r.auto)})` : ' (first game / video capture)'}</option>` + [...new Set((r.list || []).map(i => i.name).concat(HC.source ? [HC.source] : []))].map(n => { const i = (r.list || []).find(x => x.name === n); return `<option value="${esc(n)}" ${n === HC.source ? 'selected' : ''}>${esc(n)}${i ? ` — ${esc(i.kind.replace(/_/g, ' '))}` : ' (not in OBS now)'}</option>`; }).join('');
      $('.mgui-hsrc', hc).textContent = r.error ? '⚠ ' + r.error : '';
    }).catch(() => {});
    // 🚪🧭🎮🤖 look-alike rooms (map-follow.js)
    if (M.follow && typeof M.follow === 'object') { M.track = Object.assign({}, M.track || {}, M.follow); M.follow = true; }
    const FC = M.track = Object.assign({}, D.track || {}, M.track || {});
    hc.insertAdjacentHTML('beforeend', '<h4 class="mgui-sub">🚪 Look-alike rooms (Zelda dungeons and the like)</h4><p class="hint">One screen can match several rooms that look the same. These help the app tell which one you walked into.</p>');
    hc.appendChild(F([{ p: 'doors', l: '🚪 Door tracking — watch the screen scroll into the next room', t: 'checkbox' }, { p: 'hud', l: '🧭 Read the dot on the game’s own little map (status bar)', t: 'checkbox' }]
      .concat(U.AI_HERE === false ? [] : [{ p: 'aiPick', l: '🤖 When it still can’t tell, the AI picks the room (a model that can see pictures)', t: 'checkbox', full: true }])
      .concat([{ p: 'fastSec', l: 'In look-alike rooms, look every (seconds)', t: 'number', min: 0.3, max: 3, step: 0.1 },
        { p: 'mem', l: '🎮 Exact room from the game’s memory — RetroArch only (Settings → Network → Network Commands on)', t: 'checkbox', full: true, re: true },
        { p: 'memHost', l: 'RetroArch’s computer (127.0.0.1 = this one)', show: o => o.mem }, { p: 'memPort', l: 'Network command port', t: 'number', min: 1, max: 65535, show: o => o.mem }]), FC));
    if (FC.mem) {
      hc.insertAdjacentHTML('beforeend', `<div class="row wrap"><label>This game’s room address (hex)<input id="mg-maddr" placeholder="e.g. EB" style="width:90px"></label><label>Rooms per row<input id="mg-mw" type="number" min="1" max="256" value="16" style="width:70px"></label><button class="sm" id="mg-msave">💾 Save</button><button class="sm primary" id="mg-mtest">🔌 Test</button><button class="sm" id="mg-mforget">🗑 Line up again</button></div><div class="hint mgui-mstat"></div>`);
      const mst = $('.mgui-mstat', hc), show = r => {
        if (r.mem) { if (!$('#mg-maddr', hc).value) $('#mg-maddr', hc).value = r.mem.addr; $('#mg-mw', hc).value = r.mem.width; }
        const rd = r.read || {}; mst.innerHTML = (r.mem ? `${r.mem.preset ? '✅ Built in for this game: ' + esc(r.mem.preset) + '. ' : r.mem.own ? 'Your address: $' + esc(r.mem.addr) + '. ' : ''}` : `No room address for ${esc(r.game || 'this game')} yet — type it above (from a RAM map of the game). `) +
          (rd.err ? '⚠ ' + esc(rd.err) : rd.v != null ? `🎮 RetroArch says room <b>${rd.v}</b>. ` : '') +
          (r.mem && rd.v != null ? (r.lined ? (r.pos ? '📍 Lined up with this map.' : 'Lined up with this map, but this room isn’t on it.') : '👉 Press <b>📍 I’m here</b> once to line it up with this map.') : '');
      };
      const mapi = (w, b) => api(w, b).then(show).catch(e => { mst.textContent = '⚠ ' + e.message; });
      mapi('follow-state');
      $('#mg-msave', hc).onclick = () => mapi('follow-mem', { addr: $('#mg-maddr', hc).value, width: +$('#mg-mw', hc).value || 16 });
      $('#mg-mtest', hc).onclick = () => { mst.textContent = '🔌 Asking RetroArch…'; mapi('follow-test', { addr: $('#mg-maddr', hc).value }); };
      $('#mg-mforget', hc).onclick = () => mapi('follow-forget');
    }
    $('#mg-hforget', hc).onclick = () => run(() => api('here-forget'), 'Forgot your spot on this map');
    $('#mg-hlook', hc).onclick = () => run(() => api('look-forget'), 'Forgot your look and battle screens in this game');
    // 📍 I'm here: opens the map big in a window of its own, so the spot is one click away (no scrolling back up)
    const pickSpot = () => {
      if (!S || !S.map) return U.toast('Show a map first.');
      const bg = document.createElement('div'); bg.className = 'mgui-pick';
      bg.innerHTML = `<div class="mgui-pick-box"><div class="mgui-pick-head"><b>📍 Click the room / spot you're in right now</b><span class="hint">${esc(S.map.label || '')}</span><button class="sm" data-x>✕ Cancel</button></div><div class="mgui-pick-wrap"><img alt="" src="${esc(S.map.src)}">${here && here.x != null && here.map === S.map.url ? `<i style="left:${here.x}%;top:${here.y}%" title="Where the app thinks you are now"></i>` : ''}</div><div class="hint">The marker then follows you from room to room. Esc cancels.</div></div>`;
      const close = () => { bg.remove(); document.removeEventListener('keydown', esc_); }, esc_ = e => { if (e.key === 'Escape') close(); };
      bg.onclick = e => { if (e.target === bg || e.target.closest('[data-x]')) close(); };
      $('img', bg).onclick = e => { const r = e.target.getBoundingClientRect(), x = Math.round((e.clientX - r.left) / r.width * 1000) / 10, y = Math.round((e.clientY - r.top) / r.height * 1000) / 10; close(); run(() => api('here-set', { x, y }), '📍 Got it — following you from there'); };
      document.addEventListener('keydown', esc_); document.body.appendChild(bg);
    };
    $('#mg-hme', hc).onclick = pickSpot; $('#mg-hme2', ctl).onclick = pickSpot;
    $('#mg-pop', ctl).onclick = () => { const w = window.open(location.origin + '/overlay/map?popout=1', 'mgPopout', 'popup,width=960,height=600'); if (!w) U.toast('Your browser blocked the pop-out — allow pop-ups for this page'); else w.focus(); }; // 🗗 the map overlay in its own window
    $('#mg-htest', hc).onclick = async () => {
      const out = $('.mgui-htest', hc); out.textContent = '📸 Taking a picture of the game…';
      try {
        const f = await api('here-test');
        out.innerHTML = `<div class="row wrap mgui-hrow"><div class="mgui-hpic"><img class="mgui-hframe" src="data:image/png;base64,${f.img}" alt=""><i class="mgui-harea"></i></div><div class="mgui-hres">From <b>${esc(f.source)}</b>. ${S && S.map ? 'Looking for it on the map…' : 'Show a map first to look for it.'}</div></div>`;
        if (!S || !S.map) return;
        const t0 = performance.now(), r = await matchFrame(f);
        const ar = r.area, box = $('.mgui-harea', out);
        if (ar && box) Object.assign(box.style, { left: ar.x + '%', top: ar.y + '%', width: ar.w + '%', height: ar.h + '%', display: 'block' });
        const areaTxt = ar ? ` <span class="hint">Game picture: the green box (${esc(ar.how)}).</span>` : '';
        $('.mgui-hres', out).innerHTML = `From <b>${esc(f.source)}</b>.${areaTxt} ` + (r.ok ? `✅ Found you at <b>${r.x}% · ${r.y}%</b> of the map — <b>${Math.round(r.conf * 100)}%</b> sure (screen = ${r.size.tw}×${r.size.th} map pixels, ${Math.round(performance.now() - t0)} ms).`
          : `❌ Not found${r.conf ? ` — best guess only ${Math.round(r.conf * 100)}% sure (needs ${Math.round((+HC.minConf || 0.6) * 100)}%)` : ''}. ${esc(r.why || 'Is this map the area you’re in? Is it a 2D map stitched from game screens? Try setting the screen size or the status bar.')}`);
        await api('here', Object.assign({ map: f.map }, r));
      } catch (e) { out.textContent = '⚠ ' + e.message; }
    };
    if (window.MapTargetUI) MapTargetUI.card({ card, F, M, U, esc, run, S: () => S, refresh: () => refresh() }); // 🎯 target pin · ⚠️ missable alarm (map-target-ui.js)

    // ---------------------------------------------------------------- your own maps
    const own = card('🖼️ Your own maps', 'Maps you add for a game always come first — a picture file or a picture address. They’re saved per game.');
    const ownList = document.createElement('div'); own.appendChild(ownList);
    own.insertAdjacentHTML('beforeend', `<div class="row wrap"><input id="mg-ol" placeholder="Name (e.g. Maridia)"><input id="mg-ou" placeholder="Picture address (https://… .png)" style="flex:1"><button class="sm" id="mg-oadd">➕ Add</button><label class="sm btn-like">📁 Upload<input type="file" accept="image/*" id="mg-ofile" hidden></label></div>`);
    const gid = () => S && S.game ? S.game.id : 0;
    function drawOwn() {
      const l = (M.maps[gid()] || []);
      ownList.innerHTML = !gid() ? '<p class="hint">Start tracking a game first.</p>' : l.length ? l.map((m, i) => `<div class="row mgui-own"><b>${esc(m.label)}</b><span class="hint" style="flex:1;overflow:hidden;text-overflow:ellipsis">${esc(m.url)}</span><button class="sm" data-show="${i}">👁 Show</button><button class="sm danger" data-del="${i}">✕</button></div>`).join('') : `<p class="hint">None yet for ${esc(S.game.title)}.</p>`;
      $$('[data-del]', ownList).forEach(b => b.onclick = () => { l.splice(+b.dataset.del, 1); M.maps[gid()] = l; save(); drawOwn(); });
      $$('[data-show]', ownList).forEach(b => b.onclick = () => { const m = l[+b.dataset.show]; run(() => api('open', { url: m.url, label: m.label, source: 'Yours' })); });
    }
    const addOwn = (label, url) => { if (!gid()) return U.toast('Start tracking a game first'); (M.maps[gid()] = M.maps[gid()] || []).push({ label: label || 'Map', url }); save(); drawOwn(); };
    $('#mg-oadd', own).onclick = () => { const u = $('#mg-ou', own).value.trim(); if (!u) return; addOwn($('#mg-ol', own).value.trim(), u); $('#mg-ou', own).value = ''; $('#mg-ol', own).value = ''; };
    if (window.MapStitch && MapStitch.section) MapStitch.section(card, U, M, { save, game: () => S && S.game, ownChanged: () => drawOwn() }); // 🧩 build your own map while you play (map-stitch.js)
    $('#mg-ofile', own).onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const url = await U.upload(f); addOwn($('#mg-ol', own).value.trim() || f.name.replace(/\.[a-z]+$/i, ''), url); } catch (er) { U.toast(er.message); } };

    // ---------------------------------------------------------------- guide & steps
    // ---------------------------------------------------------------- 📚 which of my games have maps (map-library.js)
    const lib = card('📚 Which of my games have maps?', 'Goes through your LaunchBox library, finds each game on RetroAchievements and looks for its VGMaps maps — the same search Map & guide uses while you play. It takes a few minutes; you can keep using the app.');
    lib.insertAdjacentHTML('beforeend', '<div class="row wrap"><button class="sm primary" id="mg-lib-go">📚 Check my library</button><input id="mg-lib-f" placeholder="Filter by name or system" style="flex:1;min-width:180px"></div><div class="mgui-lib"></div>');
    let libT = null, libS = null;
    const LIB_SORT = [['order', 'As checked'], ['name', 'Name A → Z', r => r.title], ['name-d', 'Name Z → A', r => r.title, 'desc'], ['sys', 'System', r => r.platform + ' ' + r.title], ['maps', 'Most maps', r => +r.maps || 0, 'desc']];
    $('#mg-lib-f', lib).after(SortLists.bar('maplib', LIB_SORT, () => libDraw()));
    const libDraw = () => {
      const el = $('.mgui-lib', lib), st = libS; if (!st || st.none) { el.innerHTML = '<p class="hint">Not checked yet.</p>'; return; }
      const f = ($('#mg-lib-f', lib).value || '').toLowerCase(), hit = r => !f || (r.title + ' ' + r.platform + ' ' + (r.ra || '')).toLowerCase().includes(f);
      const rows = SortLists.sort('maplib', LIB_SORT, (st.rows || []).filter(hit)), yes = rows.filter(r => r.maps > 0), no = rows.filter(r => !r.maps);
      const per = {}; for (const r of st.rows || []) { const p = per[r.platform] = per[r.platform] || [0, 0]; p[r.maps > 0 ? 0 : 1]++; }
      const line = r => `<li><b>${esc(r.title)}</b> <span class="hint">${esc(r.platform)}${r.ra && r.ra !== r.title ? ' · RetroAchievements: ' + esc(r.ra) : ''}${r.maps ? ` · ${r.maps} map${r.maps > 1 ? 's' : ''}: ${esc(r.labels.join(', '))}${r.maps > r.labels.length ? '…' : ''}` : r.note ? ' · ' + esc(r.note) : ''}</span></li>`;
      el.innerHTML = (st.running ? `<p>⏳ Checking… ${st.done} of ${st.total}</p>` : `<p>✅ <b>${st.withMaps}</b> of ${(st.rows || []).length} games have VGMaps maps${st.at ? ` <span class="hint">(checked ${new Date(st.at).toLocaleString()})</span>` : ''}${st.error ? ' — ⚠ ' + esc(st.error) : ''}</p>`) +
        `<details><summary>By system</summary><ul>${Object.entries(per).sort().map(([p, n]) => `<li>${esc(p)}: ${n[0]} with maps, ${n[1]} without</li>`).join('')}</ul></details>` +
        `<details><summary>🗺️ With maps (${yes.length})</summary><ul>${yes.map(line).join('')}</ul></details>` +
        `<details><summary>❔ No maps found (${no.length})</summary><p class="hint">Most of these just aren’t on VGMaps (it covers some systems far better than others). If you know one is there under another name, type that name in 🔎 Find a map while playing it — the app remembers it.</p><ul>${no.map(line).join('')}</ul></details>`;
    };
    const libPoll = async () => { clearTimeout(libT); try { libS = await api('library-state'); } catch (e) { /* */ } libDraw(); if (libS && libS.running) libT = setTimeout(libPoll, 2000); };
    $('#mg-lib-go', lib).onclick = () => run(async () => { libS = await api('library-check'); libDraw(); libT = setTimeout(libPoll, 1500); });
    $('#mg-lib-f', lib).oninput = libDraw;
    libPoll();

    const gc = card('📖 Achievement guide', '');
    gc.insertAdjacentHTML('beforeend', `<div class="mgui-guidelink hint"></div><div class="row wrap"><select id="mg-ach" style="flex:1;min-width:220px"></select>
      <button class="sm primary" id="mg-gshow">📖 Show guide card</button><button class="sm" id="mg-ghide">✕ Hide card</button><button class="sm" id="mg-gread">👀 Read it here</button></div><div class="mgui-gtext hint"></div>`);
    const ach = () => $('#mg-ach', gc).value;
    $('#mg-gshow', gc).onclick = () => run(async () => { const r = await api('guide', { words: ach() }); U.toast(r.found ? 'Guide card on screen' : 'On screen — the guide has nothing about this one'); });
    $('#mg-ghide', gc).onclick = () => run(() => api('guide-off'));
    $('#mg-gread', gc).onclick = async () => { const el = $('.mgui-gtext', gc); el.textContent = 'Reading the guide…'; try { const r = await api('guide-text', { words: ach() }); el.textContent = r.text || (r.url ? 'The guide doesn’t mention this achievement by name.' : 'This game has no RetroAchievements guide yet.'); } catch (e) { el.textContent = '⚠ ' + e.message; } };
    const sc = card('🧭 Step-by-step', 'A checklist on the overlay for the achievement above — type your steps, one per line (the guide text from <b>👀 Read it here</b> helps). The current step is highlighted on screen; move along with the buttons or a Stream Deck button.');
    sc.insertAdjacentHTML('beforeend', `<div class="row wrap"><button class="sm" id="mg-sback">◀ Back</button><button class="sm" id="mg-snext">Next step ▶</button><button class="sm" id="mg-soff">✕ Clear</button></div>
      <textarea id="mg-stxt" rows="5" placeholder="Talk to the old man in the cave&#10;Get the bombs from…" style="width:100%"></textarea><div class="row"><button class="sm" id="mg-suse">✔ Use these steps</button><span class="hint mgui-scur"></span></div>`);
    $('#mg-suse', sc).onclick = () => { const list = $('#mg-stxt', sc).value.split('\n').map(s => s.trim()).filter(Boolean); if (!list.length) return; const a = (S && S.achievements || []).find(x => String(x.id) === ach()); run(() => api('steps', { title: a ? a.title : 'Steps', list }), 'Steps on screen'); };
    $('#mg-snext', sc).onclick = () => run(() => api('step', { d: 1 })); $('#mg-sback', sc).onclick = () => run(() => api('step', { d: -1 })); $('#mg-soff', sc).onclick = () => run(() => api('steps-off'));
    const mc = card('⚠️ Missable achievements', 'Achievements RetroAchievements marks as missable in this game — ✅ for the ones you have.');
    const missList = document.createElement('div'); mc.appendChild(missList);

    // ---------------------------------------------------------------- look, sources, Stream Deck
    const heatUp = window.MapHeat ? MapHeat.card(card, F, M, D, U, api, run) : () => {}; // 💀🏆 deaths & unlocks on the map (map-heat-ui.js)
    const lc = card('🎨 Look', '');
    lc.appendChild(F([{ p: 'position', l: 'Where', t: 'select', o: [['right', 'Right side'], ['left', 'Left side'], ['center', 'Middle'], ['top', 'Top'], ['bottom', 'Bottom'], ['full', 'Fill the whole source (size and crop it in OBS)']] },
      { p: 'width', l: 'Width (% of screen)', t: 'number', min: 15, max: 100 }, { p: 'height', l: 'Map height (% of screen)', t: 'number', min: 15, max: 100 },
      { p: 'theme', l: 'Panels', t: 'select', o: [['dark', 'Dark'], ['light', 'Light'], ['retro', 'Retro green'], ['glass', 'See-through']] }, { p: 'border', l: 'Border colour', t: 'color' },
      { p: 'radius', l: 'Corners (px)', t: 'number', min: 0, max: 40 }, { p: 'anim', l: 'Comes in with', t: 'select', o: [['slide', 'Slide'], ['fade', 'Fade'], ['zoom', 'Zoom']] },
      { p: 'showSec', l: 'Hide by itself after (s, 0 = stays)', t: 'number', min: 0, max: 600 }, { p: 'autoPan', l: 'Slowly pan across big maps', t: 'checkbox' },
      { p: 'panSec', l: 'Pan speed (seconds per sweep)', t: 'number', min: 8, max: 300 }, { p: 'showLabel', l: 'Show the map’s name', t: 'checkbox' }, { p: 'showCredit', l: 'Show where the map is from', t: 'checkbox' },
      { p: 'pinStyle', l: 'Pins', t: 'select', o: [['pulse', 'Pulsing'], ['plain', 'Still']] }, { p: 'guideCard', l: 'Show guide cards', t: 'checkbox' }, { p: 'guideChars', l: 'Longest guide text (characters)', t: 'number', min: 150, max: 3000 },
      { p: 'stepsCard', l: 'Show the step checklist', t: 'checkbox' }]));
    const cc = card('🔌 Map sources & Stream Deck', '');
    cc.appendChild(F([{ p: 'own', l: 'Search my own maps', t: 'checkbox' }, { p: 'vgmaps', l: 'Search VGMaps.com', t: 'checkbox' }], M.sources));
    cc.insertAdjacentHTML('beforeend', `<p class="hint">Stream Deck / hotkeys (open the address, e.g. with a “Website” or “API request” button): <code>${esc(location.origin)}/api/map/next</code> · <code>/prev</code> · <code>/show</code> · <code>/hide</code> · <code>/step-next</code> · <code>/step-back</code> · <code>/here-toggle</code> (📍 you are here on / off)</p>`);

    // ---------------------------------------------------------------- 🗂️ tidy: sections fold, a bar to jump between them, a setting search
    tidy();
    function tidy() {
      const KEY = 'cheevo.mapSecs', secs = $$('.mgui-sec', box);
      let open; try { open = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { open = null; }
      if (!Array.isArray(open)) open = ['🎮 On screen now', '📍 You are here'];
      const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(secs.filter(c => !c.classList.contains('closed')).map(c => c.dataset.t))); } catch (e) { /* private mode */ } };
      const bar = document.createElement('div'); bar.className = 'mgui-bar';
      bar.innerHTML = `<div class="row"><input type="search" class="mgui-find" placeholder="🔎 Find a setting… (e.g. pin, battle, zoom)"><button class="sm" data-x="open" title="Open every section">⊞</button><button class="sm" data-x="close" title="Fold every section">⊟</button></div><select class="mgui-jump"><option value="">↪ Jump to a section…</option></select>`;
      const jump = $('.mgui-jump', bar);
      for (const c of secs) {
        const h = $('h3', c), t = h.textContent.trim(); c.dataset.t = t;
        c.classList.toggle('closed', !open.includes(t)); h.tabIndex = 0; h.title = 'Click to open / fold';
        const flip = () => { c.classList.toggle('closed'); keep(); };
        h.onclick = flip; h.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } };
        const op = document.createElement('option'); op.value = String(secs.indexOf(c)); op.textContent = t.replace(/ — .*/, ''); jump.appendChild(op);
      }
      jump.onchange = () => { const c = secs[+jump.value]; jump.value = ''; if (!c) return; c.classList.remove('closed'); keep(); const y = c.getBoundingClientRect().top + scrollY - bar.offsetHeight - stickTop() - 6; scrollTo({ top: y, behavior: 'smooth' }); };
      const stickTop = () => { const h = document.querySelector('header'); return h ? h.offsetHeight : 0; };
      bar.style.top = stickTop() + 'px'; addEventListener('resize', () => { if (bar.isConnected) bar.style.top = stickTop() + 'px'; });
      $('[data-x=open]', bar).onclick = () => { secs.forEach(c => c.classList.remove('closed')); keep(); };
      $('[data-x=close]', bar).onclick = () => { secs.forEach(c => c.classList.add('closed')); keep(); };
      const find = $('.mgui-find', bar);
      find.oninput = () => {
        const q = find.value.trim().toLowerCase();
        for (const c of secs) {
          const fields = $$('.grid2 > *, .mgui-sub, .row, p.hint, details', c).filter(e => e.parentNode === c || e.parentNode.classList.contains('grid2'));
          if (!q) { c.classList.remove('mgui-miss', 'mgui-found'); fields.forEach(e => e.classList.remove('mgui-miss')); continue; }
          const title = c.dataset.t.toLowerCase().includes(q), any = c.textContent.toLowerCase().includes(q);
          c.classList.toggle('mgui-miss', !any); c.classList.toggle('mgui-found', any);
          if (any) $$('details', c).forEach(d => { if (d.textContent.toLowerCase().includes(q)) d.open = true; });
          for (const e of fields) e.classList.toggle('mgui-miss', !title && !e.textContent.toLowerCase().includes(q) && !$$('input,select,textarea', e).some(x => String(x.placeholder || '').toLowerCase().includes(q)));
        }
      };
      const st = $('.mgui-status', box); st.after(bar);
    }

    // ---------------------------------------------------------------- live state
    async function refresh() {
      try { S = await (await fetch('/api/map')).json(); } catch (e) { return; }
      drawName();
      if (!box.isConnected) return;
      const st = $('.mgui-status', box);
      const game = S.game ? `<b>${esc(S.game.title)}</b> (${esc(S.game.console || '')})` : 'No game tracked';
      st.innerHTML = `${game} · ${S.visible ? '🟢 on screen' : '⚪ hidden'}${S.presence ? ` · Rich Presence: “${esc(S.presence)}”` : ''}${S.followed ? ` · following → ${esc(S.followed)}` : ''}`;
      // achievement picker
      const sel = $('#mg-ach', gc), prev = sel.value;
      const achs = S.achievements || [];
      if (!sel.options.length || sel.dataset.game !== String(gid())) {
        sel.dataset.game = String(gid());
        sel.innerHTML = '<option value="">🎯 My target achievement (Focus tab)</option>' + achs.map(a => `<option value="${a.id}">${a.earned ? '✅ ' : ''}${/missable/i.test(a.type || '') ? '⚠️ ' : ''}${esc(a.title)}</option>`).join('');
        if (prev) sel.value = prev;
      }
      $('.mgui-guidelink', gc).innerHTML = S.guideUrl ? `RetroAchievements guide: <a href="${esc(S.guideUrl)}" target="_blank" rel="noopener">${esc(S.guideUrl)}</a>` : 'This game has no RetroAchievements guide yet — you can still type your own steps below.';
      $('.mgui-scur', sc).textContent = S.steps ? (S.steps.cur >= S.steps.list.length ? '✅ All steps done' : `Step ${S.steps.cur + 1} of ${S.steps.list.length}: ${S.steps.list[S.steps.cur]}`) : '';
      const ms = S.missables || [];
      missList.innerHTML = ms.length ? ms.map(a => `<div class="${a.earned ? 'hint' : ''}">${a.earned ? '✅' : '⚠️'} <b>${esc(a.title)}</b> — ${esc(a.description)}</div>`).join('') : '<p class="hint">None marked missable in this game.</p>';
      $('#mg-zoom', ctl).value = (S.view && S.view.zoom) || 1;
      if (S.here) here = S.here; drawOwn(); drawMap(); drawHere(); if (window.MapTargetUI) MapTargetUI.refresh(S);
      heatUp(S);
      if (results.length) drawResults();
    }
    function drawMap() {
      const el = $('.mgui-map', ctl);
      if (!S.map) { el.innerHTML = '<div class="mgui-empty hint">No map yet — search below.</div>'; $('.mgui-pins', ctl).innerHTML = ''; return; }
      let im = $('img', el);
      if (!im || im.dataset.src !== S.map.src) { el.innerHTML = `<div class="mgui-wrap"><img alt=""><div class="mgui-dots"></div><div class="mgui-vbox"></div></div><div class="hint">${esc(S.map.label)} · ${esc(S.map.credit || S.map.source || '')}</div>`; im = $('img', el); im.dataset.src = S.map.src; im.src = S.map.src; im.onload = drawMarks; im.onerror = () => { el.querySelector('.hint').textContent = '⚠ This picture didn’t load — try another map.'; }; im.onclick = onMapClick; }
      drawMarks();
      $('.mgui-pins', ctl).innerHTML = (S.pins || []).map((p, i) => `<span class="mgui-pin">${{ here: '🔴', goal: '⭐', note: '🔵', danger: '🟠' }[p.kind] || '📍'} ${esc(p.label || '')} <button class="sm" data-rm="${i}">✕</button></span>`).join(' ');
      $$('[data-rm]', ctl).forEach(b => b.onclick = () => { const l = (S.pins || []).slice(); l.splice(+b.dataset.rm, 1); run(() => api('pins', { pins: l })); });
    }
    function drawMarks() {
      const wrap = $('.mgui-wrap', ctl); if (!wrap || !S || !S.map) return;
      $('.mgui-dots', wrap).innerHTML = (S.pins || []).map(p => `<i class="k-${esc(p.kind)}" style="left:${p.x}%;top:${p.y}%"></i>`).join('') + hereDot() + (window.MapTargetUI ? MapTargetUI.dots(S, here, M) : '');
      const v = S.view || {}, z = Math.max(1, +v.zoom || 1), vb = $('.mgui-vbox', wrap);
      vb.style.display = z > 1 ? 'block' : 'none'; vb.style.width = 100 / z + '%'; vb.style.height = 100 / z + '%'; vb.style.left = Math.max(0, Math.min(100 - 100 / z, (+v.x || 50) - 50 / z)) + '%'; vb.style.top = Math.max(0, Math.min(100 - 100 / z, (+v.y || 50) - 50 / z)) + '%';
    }
    function onMapClick(e) {
      const r = e.target.getBoundingClientRect(), x = Math.round((e.clientX - r.left) / r.width * 1000) / 10, y = Math.round((e.clientY - r.top) / r.height * 1000) / 10;
      if (window.__mgSetMe) { window.__mgSetMe = false; run(() => api('here-set', { x, y }), '📍 Got it — following you from there'); return; } // 📍 I'm here
      if (window.MapTargetUI && MapTargetUI.click(x, y)) return; // ✋ placing the 🎯 pin
      if (mode === 'pin') { const l = (S.pins || []).slice(); if (pinKind === 'here') for (let i = l.length - 1; i >= 0; i--) if (l[i].kind === 'here') l.splice(i, 1); l.push({ x, y, kind: pinKind, label: $('#mg-plabel', ctl).value.trim() }); run(() => api('pins', { pins: l })); }
      else run(() => api('view', { x, y, zoom: Math.max(2, +((S.view || {}).zoom) || 1) }));
    }
    // 📍 the "you are here" marker on the preview (it moves without redrawing the rest)
    function hereDot() { const h = here; return h && S && S.map && h.map === S.map.url && h.x != null && (M.here || {}).enabled ? `<i class="k-me${h.lost ? ' lost' : ''}" title="📍 You are here (${Math.round((h.conf || 0) * 100)}% sure)" style="left:${h.x}%;top:${h.y}%"></i>` : ''; }
    drawHere = () => { if (box.isConnected && S) { drawMarks(); const st = $('.mgui-hstat', box) || (() => { const e = document.createElement('span'); e.className = 'mgui-hstat hint'; $('.mgui-status', box).after(e); return e; })(); st.textContent = (M.here || {}).enabled && here && here.map === (S.map || {}).url ? (here.lost ? (here.x != null ? '📍 lost you — the faded marker is the last spot' : '📍 searching…') + (here.area ? ` · 🤖 ${here.area}` : '') : `📍 found you (${Math.round((here.conf || 0) * 100)}% sure)${VIA[here.via] ? ' · ' + VIA[here.via] : ''}${here.area ? ` · 🤖 ${here.area}` : ''}`) : ''; } };
    current = refresh; refresh();
    if (!live && typeof Live === 'function') { live = Live('/events'); live.addEventListener('map', () => { if (current && $('.mgui-status')) current(); }); }
  }

  // ---------------------------------------------------------------- 📍 matching on this page
  // The overlay in OBS does the matching while it's open; this page only takes over when no overlay asks for pictures
  // (the app hands frames to one page at a time, overlays first), e.g. to try it before adding the overlay to OBS.
  let finder = null, busy = false, hs = null, hid = Math.random().toString(36).slice(2);
  async function matchFrame(f) {
    const st = hs || S, L = ((st && st.settings) || {}).here || {};
    if (!window.MapLocate) throw new Error('The map matcher didn’t load — reload the page.');
    if (!finder) finder = new MapLocate.Client('/js/map-locate.js');
    await finder.setMap(st.map.src);
    return finder.find(f.img, { console: f.console, nativeW: L.nativeW, nativeH: L.nativeH, ignoreTop: (+L.ignoreTop || 0) / 100, ignoreBottom: (+L.ignoreBottom || 0) / 100, minConf: L.minConf, area: L.area || 'auto', areaL: L.areaL, areaR: L.areaR, areaT: L.areaT, areaB: L.areaB, last: (here && here.map === f.map && here.hint) || f.hint, fast: f.fast, tiebreak: f.tiebreak });
  }
  async function loop() {
    const L = ((hs && hs.settings) || {}).here || {};
    setTimeout(loop, window.MapLocate && MapLocate.delay ? MapLocate.delay(L) : Math.max(1, +L.every || 3) * 1000); // quicker while following you room to room
    if (busy || !L.enabled || !hs || document.hidden) return;
    if (!hs.map && L.scanMaps !== false && window.MapLocate) { busy = true; try { const f = await (await fetch('/api/map/frame?who=app&id=' + hid)).json(); if (!f.skip && f.img && !hs.map) { if (!finder) finder = new MapLocate.Client('/js/map-locate.js'); finder.misses = 99; await finder.tryOtherMaps(f, { console: f.console, nativeW: L.nativeW, nativeH: L.nativeH, ignoreTop: (+L.ignoreTop || 0) / 100, ignoreBottom: (+L.ignoreBottom || 0) / 100, minConf: L.minConf, area: L.area || 'auto', areaL: L.areaL, areaR: L.areaR, areaT: L.areaT, areaB: L.areaB }, '', L); } } catch (e) { /* not now */ } finally { busy = false; } return; }
    if (!hs.visible || !hs.map) return;
    busy = true;
    try {
      const f = await (await fetch('/api/map/frame?who=app&id=' + hid)).json();
      if (f.skip || !f.img || f.map !== hs.map.url) return;
      const r = await matchFrame(f);
      await fetch('/api/map/here', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ map: f.map }, r)) });
      const L = ((hs && hs.settings) || {}).here || {};
      if (r.ok) finder.found(); else await finder.tryOtherMaps(f, { console: f.console, nativeW: L.nativeW, nativeH: L.nativeH, ignoreTop: (+L.ignoreTop || 0) / 100, ignoreBottom: (+L.ignoreBottom || 0) / 100, minConf: L.minConf, area: L.area || 'auto', areaL: L.areaL, areaR: L.areaR, areaT: L.areaT, areaB: L.areaB }, hs.map.src, L);
    } catch (e) { /* OBS not connected etc.: the Test button says why */ } finally { busy = false; }
  }
  if (typeof Live === 'function' && document.getElementById('tabs')) { // the app page (not the overlay)
    const es = Live('/events');
    es.addEventListener('map', e => { try { hs = JSON.parse(e.data); } catch (er) { /* ignore */ } });
    es.addEventListener('map-here', e => { try { here = JSON.parse(e.data); drawHere(); } catch (er) { /* ignore */ } });
    fetch('/api/map').then(r => r.json()).then(st => { if (!hs) hs = st; if (!here) here = st.here; }).catch(() => {});
    setTimeout(loop, 4000);
  }

  window.MapUI = { form };
})();
