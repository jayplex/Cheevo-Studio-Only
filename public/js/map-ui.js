// Overlays tab → 🗺️ Map & guide (/overlay/map): find maps for the game you're playing and show them, pan / zoom and
// drop pins on them, let the map follow Rich Presence, add your own maps, show the achievement guide and run a
// step-by-step checklist you type. Server: guide.js. Settings: config.mapGuide.
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  let live = null, S = null, results = [], pinKind = 'here', mode = 'view', current = null;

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
        <label class="mgui-zoom">Zoom <input type="range" min="1" max="8" step="0.25" id="mg-zoom"></label><button class="sm" data-a="fit">⤢ Whole map</button></div>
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
    fc.insertAdjacentHTML('beforeend', `<div class="row wrap"><input id="mg-q" placeholder="e.g. maridia, world 2, dungeon 3 — or a web page address" style="flex:1;min-width:220px"><button class="sm primary" id="mg-go">🔎 Search</button><button class="sm" id="mg-all">📚 All maps for this game</button></div><div class="mgui-results"></div>`);
    const search = async q => { const el = $('.mgui-results', fc); el.innerHTML = '<span class="hint">Searching…</span>'; try { const r = await api('find', { q }); results = r.results || []; drawResults(); } catch (e) { el.innerHTML = `<span class="hint">⚠ ${esc(e.message)}</span>`; } };
    $('#mg-go', fc).onclick = () => search($('#mg-q', fc).value); $('#mg-q', fc).onkeydown = e => { if (e.key === 'Enter') search(e.target.value); };
    $('#mg-all', fc).onclick = () => { $('#mg-q', fc).value = ''; search(''); };
    function drawResults() {
      const el = $('.mgui-results', fc);
      el.innerHTML = results.length ? `<div class="hint">${results.length} map${results.length > 1 ? 's' : ''} — click one to put it on screen:</div>` + results.map((m, i) => `<button class="sm mgui-res${S && S.map && S.map.url === m.url ? ' on' : ''}" data-i="${i}" title="${esc(m.url)}">${esc(m.label)} <span class="hint">${esc(m.source)}</span></button>`).join('') : '<span class="hint">No maps found.</span>';
      $$('.mgui-res', el).forEach(b => b.onclick = () => run(() => api('open', { index: +b.dataset.i })));
    }

    // ---------------------------------------------------------------- follow Rich Presence
    const fo = card('🧭 Follow where I am', 'RetroAchievements Rich Presence says where you are (e.g. “Samus is in Maridia”). When it names one of this game’s maps, that map comes up by itself.');
    fo.appendChild(F([{ p: 'follow', l: 'Switch the map to where I am', t: 'checkbox' }, { p: 'followHold', l: 'Not while I’ve picked a map myself', t: 'checkbox' }]));
    fo.insertAdjacentHTML('beforeend', `<div class="row wrap"><input id="mg-pres" placeholder="Try a Rich Presence line, e.g. Samus is in Norfair" style="flex:1"><button class="sm" id="mg-pres-go">▶ Try</button></div>`);
    $('#mg-pres-go', fo).onclick = () => run(async () => { const r = await api('test-follow', { text: $('#mg-pres', fo).value }); U.toast(r.followed ? `→ ${r.followed}` : 'No map matches that'); });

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
    $('#mg-ofile', own).onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const url = await U.upload(f); addOwn($('#mg-ol', own).value.trim() || f.name.replace(/\.[a-z]+$/i, ''), url); } catch (er) { U.toast(er.message); } };

    // ---------------------------------------------------------------- guide & steps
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
    const lc = card('🎨 Look', '');
    lc.appendChild(F([{ p: 'position', l: 'Where', t: 'select', o: [['right', 'Right side'], ['left', 'Left side'], ['center', 'Middle'], ['top', 'Top'], ['bottom', 'Bottom'], ['full', 'Whole screen']] },
      { p: 'width', l: 'Width (% of screen)', t: 'number', min: 15, max: 100 }, { p: 'height', l: 'Map height (% of screen)', t: 'number', min: 15, max: 100 },
      { p: 'theme', l: 'Panels', t: 'select', o: [['dark', 'Dark'], ['light', 'Light'], ['retro', 'Retro green'], ['glass', 'See-through']] }, { p: 'border', l: 'Border colour', t: 'color' },
      { p: 'radius', l: 'Corners (px)', t: 'number', min: 0, max: 40 }, { p: 'anim', l: 'Comes in with', t: 'select', o: [['slide', 'Slide'], ['fade', 'Fade'], ['zoom', 'Zoom']] },
      { p: 'showSec', l: 'Hide by itself after (s, 0 = stays)', t: 'number', min: 0, max: 600 }, { p: 'autoPan', l: 'Slowly pan across big maps', t: 'checkbox' },
      { p: 'panSec', l: 'Pan speed (seconds per sweep)', t: 'number', min: 8, max: 300 }, { p: 'showLabel', l: 'Show the map’s name', t: 'checkbox' }, { p: 'showCredit', l: 'Show where the map is from', t: 'checkbox' },
      { p: 'pinStyle', l: 'Pins', t: 'select', o: [['pulse', 'Pulsing'], ['plain', 'Still']] }, { p: 'guideCard', l: 'Show guide cards', t: 'checkbox' }, { p: 'guideChars', l: 'Longest guide text (characters)', t: 'number', min: 150, max: 3000 },
      { p: 'stepsCard', l: 'Show the step checklist', t: 'checkbox' }]));
    const cc = card('🔌 Map sources & Stream Deck', '');
    cc.appendChild(F([{ p: 'own', l: 'Search my own maps', t: 'checkbox' }, { p: 'vgmaps', l: 'Search VGMaps.com', t: 'checkbox' }], M.sources));
    cc.insertAdjacentHTML('beforeend', `<p class="hint">Stream Deck / hotkeys (open the address, e.g. with a “Website” or “API request” button): <code>${esc(location.origin)}/api/map/next</code> · <code>/prev</code> · <code>/show</code> · <code>/hide</code> · <code>/step-next</code> · <code>/step-back</code></p>`);

    // ---------------------------------------------------------------- live state
    async function refresh() {
      try { S = await (await fetch('/api/map')).json(); } catch (e) { return; }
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
      drawOwn(); drawMap();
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
      $('.mgui-dots', wrap).innerHTML = (S.pins || []).map(p => `<i class="k-${esc(p.kind)}" style="left:${p.x}%;top:${p.y}%"></i>`).join('');
      const v = S.view || {}, z = Math.max(1, +v.zoom || 1), vb = $('.mgui-vbox', wrap);
      vb.style.display = z > 1 ? 'block' : 'none'; vb.style.width = 100 / z + '%'; vb.style.height = 100 / z + '%'; vb.style.left = Math.max(0, Math.min(100 - 100 / z, (+v.x || 50) - 50 / z)) + '%'; vb.style.top = Math.max(0, Math.min(100 - 100 / z, (+v.y || 50) - 50 / z)) + '%';
    }
    function onMapClick(e) {
      const r = e.target.getBoundingClientRect(), x = Math.round((e.clientX - r.left) / r.width * 1000) / 10, y = Math.round((e.clientY - r.top) / r.height * 1000) / 10;
      if (mode === 'pin') { const l = (S.pins || []).slice(); if (pinKind === 'here') for (let i = l.length - 1; i >= 0; i--) if (l[i].kind === 'here') l.splice(i, 1); l.push({ x, y, kind: pinKind, label: $('#mg-plabel', ctl).value.trim() }); run(() => api('pins', { pins: l })); }
      else run(() => api('view', { x, y, zoom: Math.max(2, +((S.view || {}).zoom) || 1) }));
    }
    current = refresh; refresh();
    if (!live && typeof Live === 'function') { live = Live('/events'); live.addEventListener('map', () => { if (current && $('.mgui-status')) current(); }); }
  }
  window.MapUI = { form };
})();
