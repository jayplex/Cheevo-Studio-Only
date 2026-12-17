// Setup tab → 🧪 Pre-stream check: plays one sample of every alert / overlay, one after another, so every OBS Browser
// Source can be checked before going live. Shows which overlays are connected right now (the app knows every open
// overlay page; previews inside this app don't count) and a ✓ / ✗ per item to tick through.
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const NAMES = { alerts: 'Achievement alerts', points: 'Twitch alerts', shoutout: 'Shoutouts', redemptions: 'Redemptions', games: 'Chat games', chat: 'Chat',
    focus: 'Focus', recent: 'Recent unlocks', list: 'Achievement list', user: 'User info', game: 'Game info', progress: 'Game progress', presence: 'Rich presence',
    media: 'Game art', recap: 'Session recap', credits: 'End credits' };
  let UI = null, P = null, data = null, root = null, run = null, saveT = null;
  const status = {}, seen = {}, errs = {}; // per item: '' | 'playing' | 'done' | 'noov' | 'err'; seen: true (✓) / false (✗)
  const url = p => location.origin + '/overlay/' + p;
  const on = it => P.items[it.id] !== undefined ? P.items[it.id] !== false : it.on;
  function save() { clearTimeout(saveT); saveT = setTimeout(() => UI.api('/api/config', { prestream: P }).catch(e => UI.toast(e.message)), 400); }

  // One overlay's connection, as a coloured chip.
  function conn(page) {
    const s = (data.pages || {})[page] || { open: 0, obs: 0, preview: 0 };
    if (s.obs) return { cls: 'ok', text: s.obs > 1 ? `in OBS ×${s.obs}` : 'in OBS', tip: 'Open in OBS' };
    if (s.open) return { cls: 'warn', text: 'open in a browser', tip: 'Open in a browser tab, but not in OBS — add it to OBS as a Browser Source' };
    return { cls: 'bad', text: s.preview ? 'only previewed here' : 'not open', tip: `Not open anywhere${s.preview ? ' (only the preview inside this app)' : ''}. Add ${url(page)} to OBS as a Browser Source.` };
  }
  function itemConn(it) {
    if (it.pages.length < 2) return conn(it.page);
    const open = it.pages.filter(p => ((data.pages || {})[p] || {}).open), obs = it.pages.filter(p => ((data.pages || {})[p] || {}).obs);
    return obs.length ? { cls: 'ok', text: `${obs.length} in OBS`, tip: obs.map(p => NAMES[p] || p).join(', ') } : open.length ? { cls: 'warn', text: `${open.length} open in a browser`, tip: open.map(p => NAMES[p] || p).join(', ') } : { cls: 'bad', text: 'none open', tip: `None of these overlays is open: ${it.pages.map(p => NAMES[p] || p).join(', ')}` };
  }
  const chip = c => `<span class="ps-conn ${c.cls}" title="${esc(c.tip)}">${c.cls === 'ok' ? '🟢' : c.cls === 'warn' ? '🟡' : '🔴'} ${esc(c.text)}</span>`;
  const STATE = { playing: '▶ playing now', done: 'played', noov: '⚠ played, but that overlay isn’t open', err: '⚠ couldn’t play' };

  function draw() {
    if (!root || !data) return;
    const items = data.items, picked = items.filter(on);
    // overlays the ticked items need, then any other overlay that is open
    const need = [...new Set(picked.flatMap(it => it.pages.length > 1 ? [] : [it.page]))];
    const others = Object.keys(data.pages || {}).filter(p => !need.includes(p) && (data.pages[p].open || data.pages[p].preview));
    const missing = need.filter(p => !((data.pages || {})[p] || {}).open);
    $('.ps-overlays', root).innerHTML = `<div class="tq-label">📡 Overlays connected right now</div>
      ${need.concat(others).map(p => `<div class="ps-ov"><b>${esc(NAMES[p] || p)}</b> ${chip(conn(p))} <code>${esc(url(p))}</code></div>`).join('') || '<p class="hint">Tick something to check.</p>'}
      ${missing.length ? `<p class="ps-warn">🔴 ${missing.length === 1 ? 'One overlay isn’t' : missing.length + ' overlays aren’t'} open anywhere: ${missing.map(p => esc(NAMES[p] || p)).join(', ')}. Add ${missing.length === 1 ? 'it' : 'them'} to OBS as a Browser Source, or untick ${missing.length === 1 ? 'its samples' : 'their samples'}.</p>` : need.length ? '<p class="hint">✅ Every overlay this check uses is open.</p>' : ''}`;
    let h = '', grp = '';
    for (const it of items) {
      if (it.group !== grp) { grp = it.group; h += `<div class="ps-group">${esc(grp)}</div>`; }
      const st = status[it.id] || '', s = seen[it.id];
      h += `<div class="ps-item ${st} ${on(it) ? '' : 'off'}" data-id="${esc(it.id)}">
        <label class="check" title="Include in the check"><input type="checkbox" data-on ${on(it) ? 'checked' : ''}> <span class="ps-ic">${it.icon}</span> ${esc(it.label)}</label>
        <span class="ps-where" title="Shows on ${esc(it.pages.length > 1 ? it.pages.map(p => NAMES[p] || p).join(', ') : url(it.page))}">→ ${esc(it.pages.length > 1 ? it.group.toLowerCase() : NAMES[it.page] || it.page)}</span>
        ${chip(itemConn(it))}
        <span class="ps-st" title="${esc(errs[it.id] || '')}">${esc(STATE[st] || '')}${st === 'err' && errs[it.id] ? ': ' + esc(errs[it.id]) : ''}</span>
        <span class="grow"></span>
        <button class="sm ps-yes ${s === true ? 'on' : ''}" data-seen="1" title="I saw it on stream">✓</button><button class="sm ps-no ${s === false ? 'on' : ''}" data-seen="0" title="It didn’t show up">✗</button>
        <button class="sm" data-one title="Play just this one">▶</button>
      </div>`;
    }
    $('.ps-list', root).innerHTML = h;
    const yes = picked.filter(it => seen[it.id] === true).length, no = picked.filter(it => seen[it.id] === false).length;
    $('.ps-sum', root).innerHTML = run ? `Playing ${run.i + 1} of ${run.list.length}…` : picked.length ? `${yes} of ${picked.length} seen ✓${no ? ` · <b class="ps-bad">${no} didn’t show ✗</b>` : ''}` : '';
    $('.ps-run', root).disabled = !!run || !picked.length; $('.ps-stop', root).hidden = !run;
    $$('.ps-item', root).forEach(row => {
      const it = items.find(x => x.id === row.dataset.id);
      $('[data-on]', row).onchange = e => { P.items[it.id] = e.target.checked; save(); draw(); };
      $$('[data-seen]', row).forEach(b => b.onclick = () => { const v = b.dataset.seen === '1'; seen[it.id] = seen[it.id] === v ? undefined : v; draw(); });
      $('[data-one]', row).onclick = () => playOne(it).then(draw);
    });
  }
  async function playOne(it) {
    status[it.id] = 'playing'; delete errs[it.id]; draw();
    try { const r = await UI.api('/api/prestream/play', { id: it.id }); data.pages = r.pages || data.pages; status[it.id] = r.open ? 'playing' : 'noov'; }
    catch (e) { status[it.id] = 'err'; errs[it.id] = e.message; }
  }
  const sleep = (ms, r) => new Promise(res => { const t0 = Date.now(); const tick = () => (r.stop || Date.now() - t0 >= ms) ? res() : setTimeout(tick, 100); tick(); });
  async function start() {
    if (run) return;
    const list = data.items.filter(on); if (!list.length) return;
    for (const it of list) { status[it.id] = ''; delete seen[it.id]; }
    run = { stop: false, list, i: 0 }; draw();
    for (; run.i < list.length && !run.stop; run.i++) {
      const it = list[run.i];
      await playOne(it); draw();
      await sleep(Math.max(1000, +P.gapMs || 7000), run);
      if (status[it.id] === 'playing') status[it.id] = 'done';
    }
    const stopped = run.stop; run = null; draw();
    UI.toast(stopped ? 'Pre-stream check stopped' : 'Pre-stream check done — tick ✓ / ✗ for what you saw', 3500);
  }
  async function stop() {
    if (!run) return; run.stop = true;
    for (const it of run.list) if (status[it.id] === 'playing') status[it.id] = 'done';
    // take what's still on screen / waiting off the overlays
    await Promise.all([UI.api('/api/clear-alerts', {}).catch(() => {}), UI.api('/api/queue', { action: 'clear' }).catch(() => {}), UI.api('/api/queue', { action: 'skip-current' }).catch(() => {})]);
  }
  async function refresh() { try { const d = await (await fetch('/api/prestream')).json(); data = d; draw(); } catch (e) { /* app restarting */ } }

  function build() {
    root = $('#prestream-card'); if (!root) return;
    root.innerHTML = `<h2>🧪 Pre-stream check</h2>
      <p class="hint">Plays one of each alert and overlay sample, one after another, so you can check every OBS Browser Source before going live. Watch OBS (or your stream preview) and tick <b>✓</b> for each one you saw, <b>✗</b> for any that didn’t show up. Untick what you don’t use.</p>
      <div class="row wrap"><button class="primary ps-run">▶ Run the check</button><button class="danger ps-stop" hidden>■ Stop</button><button class="sm ps-reset">Clear ticks</button><span class="grow"></span><span class="ps-gap"></span></div>
      <div class="ps-sum hint"></div>
      <div class="ps-cols"><div class="ps-list"></div><div class="ps-overlays"></div></div>`;
    $('.ps-gap', root).appendChild(UI.field(P, { p: 'gapMs', l: 'Wait between samples (ms)', t: 'range', min: 2000, max: 60000, step: 500, def: 7000 }, () => save()));
    $('.ps-run', root).onclick = start; $('.ps-stop', root).onclick = stop;
    $('.ps-reset', root).onclick = () => { for (const k of Object.keys(seen)) delete seen[k]; for (const k of Object.keys(status)) delete status[k]; draw(); };
    window.Live('/events').addEventListener('overlay-pages', () => refresh()); // an overlay opened / closed: shoutout & redemption targets can change too
    refresh();
  }
  // Header button: jump to the check from any tab.
  function wireHeader() {
    const b = $('#btn-prestream'); if (!b) return;
    b.onclick = () => { $('#tabs [data-tab=setup]').click(); const c = $('#prestream-card'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  }
  // Starts once the control page has its settings.
  (function wait() {
    UI = window.CheevoUI;
    if (!UI || !UI.config) return setTimeout(wait, 200);
    P = UI.clone(UI.config.prestream || {}); P.items = P.items || {}; if (!(+P.gapMs > 0)) P.gapMs = 7000;
    build(); wireHeader();
  })();
  window.PrestreamUI = { refresh };
})();
