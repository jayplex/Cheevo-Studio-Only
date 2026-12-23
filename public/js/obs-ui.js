// OBS card(s): connection to obs-websocket, scene autopilot rules, BRB when idle, alert volume per scene.
// Shared by both editions; the tracker edition shows only the RetroAchievements events (no chat / Twitch).
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  let UI = null, O = null, st = null, saveT = null, built = false, listening = false, tick = null;
  const CHAT = !!document.querySelector('#tabs [data-tab=chat]'); // main app: chat & Twitch events too
  const EVENTS = [['mastery', '👑 Mastery'], ['beaten', '🏁 Beaten game'], ['rare', '💎 Rare unlock'], ['achievement', '🏆 Any achievement']]
    .concat(CHAT ? [['raid', '🚀 Raid'], ['sub', '⭐ Sub / resub / gift'], ['follow', '💜 Follow'], ['bits', '💎 Bits'], ['donation', '💵 Donation'], ['command', '⌨️ Chat command (mods)']] : []);

  const api = (p, b) => UI.api(p, b || {});
  function save() { clearTimeout(saveT); saveT = setTimeout(() => api('/api/config', { obs: O }).catch(e => UI.toast(e.message)), 400); }
  const F = (obj, f, cb) => UI.field(obj, f, (p, v) => { save(); if (cb) cb(p, v); });
  function grid(obj, fields, cb) { const g = el('div', 'obs-grid'); for (const f of fields) g.appendChild(F(obj, f, cb)); return g; }
  function btn(label, cls, fn) { const b = el('button', 'sm ' + (cls || ''), label); b.onclick = async e => { e.preventDefault(); b.disabled = true; try { await fn(b); } catch (er) { UI.toast(er.message); } b.disabled = false; }; return b; }
  function card(title, intro) { const c = el('div', 'card obs-card'); c.innerHTML = `<h2>${title}</h2>${intro ? `<p class="hint">${intro}</p>` : ''}`; return c; }
  const secs = ms => { const s = Math.ceil(ms / 1000); return s >= 60 ? `${Math.floor(s / 60)} min ${s % 60 ? (s % 60) + ' s' : ''}` : s + ' s'; };
  // A scene picker: OBS's scenes, plus the saved one if OBS doesn't have it (yet).
  function sceneSelect(value, onPick, blank) {
    const names = (st && st.scenes) || [], list = value && !names.includes(value) ? [value, ...names] : names;
    const s = el('select', 'obs-scene', `<option value="">${esc(blank || '— pick a scene —')}</option>` + list.map(n => `<option value="${esc(n)}" ${n === value ? 'selected' : ''}>${esc(n)}${names.length && !names.includes(n) ? ' ⚠ not in OBS' : ''}</option>`).join(''));
    if (value && !names.includes(value)) s.title = names.length ? 'This scene isn’t in OBS right now' : 'Connect to OBS to see your scenes';
    s.onchange = () => onPick(s.value); return s;
  }

  const STYLE = `.obs-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:4px 14px;margin:8px 0}.obs-grid .full{grid-column:1/-1}
.obs-dot{width:10px;height:10px;border-radius:50%;display:inline-block;flex:none;background:#6b7080;margin-right:4px}.obs-dot.ok{background:#3ccf7a;box-shadow:0 0 8px #3ccf7a}.obs-dot.warn{background:#f5c542}.obs-dot.bad{background:#ff5d5d}
.obs-st{display:flex;align-items:center;gap:6px;padding:8px 10px;border-radius:10px;background:#ffffff08;margin:8px 0}.obs-st .err{color:#ff7b7b}
.obs-rule{display:grid;grid-template-columns:auto minmax(130px,1.2fr) minmax(120px,1.4fr) 88px auto auto;gap:8px;align-items:end;padding:8px 0;border-top:1px solid var(--line)}
.obs-rule label{margin:0}.obs-rule .obs-extra{grid-column:2/-1;display:flex;gap:10px;flex-wrap:wrap}.obs-rule .obs-extra label{flex:0 1 280px;min-width:160px}
.obs-rule.off>*:not(.obs-on){opacity:.5}.obs-on{align-self:center}
.obs-now{padding:8px 10px;border-radius:10px;background:#3ccf7a18;margin:8px 0}.obs-now.idle{background:#f5c54218}
.obs-vol{display:grid;grid-template-columns:minmax(120px,1fr) 2fr 54px;gap:10px;align-items:center;padding:4px 6px;border-radius:8px}.obs-vol.cur{background:#f5c54214}.obs-vol input{width:100%}
.obs-log{max-height:240px;overflow:auto;font-size:12.5px}.obs-log div{padding:3px 0;border-bottom:1px solid #ffffff0a}.obs-log .err{color:#ff9b9b}
.obs-steps{margin:6px 0 0 18px;padding:0}.obs-steps li{margin:3px 0}
@media (max-width:700px){.obs-rule{grid-template-columns:auto 1fr 1fr}}`;

  // ============================================================ connection
  function connCard() {
    const c = card('🎥 OBS connection', 'Connects to OBS through OBS’s own WebSocket server (OBS 28 or newer — nothing to install).');
    c.appendChild(grid(O, [{ p: 'enabled', l: 'Connect to OBS', t: 'checkbox', full: true }, { p: 'host', l: 'Host (OBS on this PC: localhost)' }, { p: 'port', l: 'Port (OBS default 4455)', t: 'number', min: 1, max: 65535 }]));
    const pw = el('label', '', `Password (from OBS → Show Connect Info)<input type="password" autocomplete="off" placeholder="${O.hasPassword ? '•••••••• saved — type to change' : 'leave empty if authentication is off'}">`);
    $('input', pw).onchange = e => { O.password = e.target.value; O.hasPassword = !!e.target.value; save(); };
    window.KeyEye.attach($('input', pw), 'obs.password');
    $('.obs-grid', c).appendChild(pw);
    const s = el('div', 'obs-st'); c.appendChild(s); c._st = s;
    const r = el('div', 'row wrap');
    r.appendChild(btn('🔌 Connect now', 'primary', async () => { clearTimeout(saveT); await api('/api/config', { obs: O }); st = await api('/api/obs/connect'); draw(); }));
    r.appendChild(btn('🧪 Test these settings', '', async () => {
      const t = await api('/api/obs/test', { host: O.host, port: O.port, password: $('input', pw).value || (O.hasPassword ? '••' : '') });
      UI.toast(`✅ OBS ${t.obs || ''} answered — ${t.scenes.length} scene(s), on “${t.current}”`, 6000);
    }));
    c.appendChild(r);
    c.appendChild(el('details', 'obs-help', `<summary>How do I switch on OBS’s WebSocket server?</summary><ol class="obs-steps">
      <li>In OBS: <b>Tools → WebSocket Server Settings</b>.</li><li>Tick <b>Enable WebSocket server</b>. Keep the port (4455) unless you changed it.</li>
      <li>Leave <b>Enable Authentication</b> on and press <b>Show Connect Info</b> → copy the <b>Server Password</b> into the box above. (Or switch authentication off and leave the box empty.)</li>
      <li>Press <b>Apply</b>, then <b>Connect now</b> here.</li></ol>
      <p class="hint">OBS runs as administrator on your PC? That’s fine — the WebSocket server works the same. If Windows Firewall asks about OBS, allow it on private networks. The password stays on this computer and is never put in backups.</p>`));
    return c;
  }
  function drawConn(c) {
    const s = st || {};
    const dot = s.state === 'connected' ? 'ok' : s.state === 'connecting' ? 'warn' : s.enabled && s.error ? 'bad' : '';
    c._st.innerHTML = `<span class="obs-dot ${dot}"></span>` + (s.state === 'connected' ? `Connected${s.version ? ' (WebSocket ' + esc(s.version) + ')' : ''} — on <b>${esc(s.current)}</b>${s.streaming ? ' · 🔴 streaming' : ''}`
      : s.state === 'connecting' ? 'Connecting…' : !s.enabled ? 'Off — tick “Connect to OBS”.' : `<span class="err">${esc(s.error || 'Not connected')}</span>`);
  }

  // ============================================================ autopilot
  function ruleRow(r, i, list) {
    const row = el('div', 'obs-rule' + (r.enabled === false ? ' off' : ''));
    const on = el('label', 'check obs-on', `<input type="checkbox" ${r.enabled !== false ? 'checked' : ''} title="On / off">`); $('input', on).onchange = e => { r.enabled = e.target.checked; row.classList.toggle('off', !r.enabled); save(); }; row.appendChild(on);
    const ev = el('label', '', 'When'); const evs = el('select', '', EVENTS.map(([k, l]) => `<option value="${k}" ${k === r.event ? 'selected' : ''}>${esc(l)}</option>`).join('')); ev.appendChild(evs);
    evs.onchange = () => { r.event = evs.value; save(); drawRules(); }; row.appendChild(ev);
    const sc = el('label', '', 'Switch to'); sc.appendChild(sceneSelect(r.scene, v => { r.scene = v; save(); })); row.appendChild(sc);
    const sec = el('label', '', `For (seconds)<input type="number" min="1" max="3600" value="${esc(r.seconds || 10)}">`); $('input', sec).oninput = e => { r.seconds = Math.max(1, +e.target.value || 10); save(); }; row.appendChild(sec);
    row.appendChild(btn('▶ Try', '', async () => { clearTimeout(saveT); await api('/api/config', { obs: O }); st = await api('/api/obs/fire', { id: r.id }); draw(); }));
    row.appendChild(btn('✕', 'danger', async () => { list.splice(list.indexOf(r), 1); save(); drawRules(); }));
    const ex = [];
    if (r.event === 'rare') ex.push({ p: 'rareAt', l: 'Rare = at most this % of players have it', t: 'number', min: 0.1, max: 100, step: 0.1 });
    if (r.event === 'bits') ex.push({ p: 'min', l: 'Only for at least (bits)', t: 'number', min: 0 });
    if (r.event === 'donation') ex.push({ p: 'min', l: 'Only for at least (amount)', t: 'number', min: 0, step: 0.01 });
    if (r.event === 'raid') ex.push({ p: 'min', l: 'Only for raids of at least (viewers)', t: 'number', min: 0 });
    if (r.event === 'command') ex.push({ p: 'command', l: 'Command a mod types, e.g. !hype' });
    if (ex.length) { const x = el('div', 'obs-extra'); for (const f of ex) x.appendChild(F(r, f)); row.appendChild(x); }
    return row;
  }
  const RULE_SORT = [['order', 'My order'], ['event', 'What happens A → Z', r => (EVENTS.find(e => e[0] === r.event) || ['', r.event])[1]], ['scene', 'Scene A → Z', r => r.scene], ['sec-d', 'Longest first', r => +r.seconds || 10, 'desc'], ['sec', 'Shortest first', r => +r.seconds || 10], ['on', 'Switched on first', r => r.enabled === false ? 1 : 0]];
  let rulesBox = null;
  function drawRules() {
    if (!rulesBox) return; rulesBox.innerHTML = '';
    const list = O.rules = O.rules || [];
    if (list.length > 1) { const b = el('div', 'sl-row'); b.appendChild(SortLists.bar('obsrules', RULE_SORT, drawRules)); rulesBox.appendChild(b); }
    SortLists.sort('obsrules', RULE_SORT, list).forEach(r => rulesBox.appendChild(ruleRow(r, list.indexOf(r), list)));
    if (!list.length) rulesBox.appendChild(el('p', 'hint', 'No rules yet — add one below. Example: <b>👑 Mastery → “Celebration” for 15 seconds</b>.'));
  }
  function autoCard() {
    const c = card('🤖 Scene autopilot', 'Switch OBS to a scene when something happens, for as many seconds as you set — then <b>back to the scene you were on</b>, automatically.');
    const now = el('div', 'obs-nowbox'); c.appendChild(now); c._now = now;
    rulesBox = el('div', 'obs-rules'); c.appendChild(rulesBox); drawRules();
    const r = el('div', 'row wrap');
    r.appendChild(btn('＋ Add rule', 'primary', async () => { O.rules.push({ id: 'r' + Date.now().toString(36), enabled: true, event: 'mastery', scene: '', seconds: 10, min: 0, rareAt: 5, command: '' }); save(); drawRules(); }));
    c.appendChild(r);
    c.appendChild(grid(O, [{ p: 'onlyLive', l: CHAT ? 'Only while I’m live (OBS streaming, or live on Twitch / Kick / YouTube)' : 'Only while OBS is streaming', t: 'checkbox', full: true }]));
    if (CHAT) {
      c.appendChild(grid(O, [{ p: 'command', l: 'Mods’ scene command (empty = off)' }, { p: 'commandSec', l: 'Seconds before it switches back (0 = stay)', t: 'number', min: 0, max: 3600 }]));
      c.appendChild(el('p', 'hint', `Mods and you can type <code>${esc(O.command || '!scene')} Gameplay</code> (part of a name is enough), <code>${esc(O.command || '!scene')} Gameplay 20</code> for 20 seconds, <code>${esc(O.command || '!scene')} back</code>, or just <code>${esc(O.command || '!scene')}</code> for the list.`));
    }
    c.appendChild(el('p', 'hint', 'Several at once? A mastery beats a plain unlock from the same moment; anything else waits its turn (up to 5), then you go back to the <b>first</b> scene you were on. Switch scenes yourself while a timer runs and Stream Station leaves you there.'));
    return c;
  }
  function drawNow(c) {
    const s = st || {};
    c._now.innerHTML = s.hold ? `<div class="obs-now">🎬 On <b>${esc(s.hold.scene)}</b> — ${esc(s.hold.why || '')} · back to <b>${esc(s.hold.original)}</b> in ${secs(s.hold.left)}${s.queue.length ? ` · next: ${s.queue.map(q => esc(q.scene)).join(', ')}` : ''} <button class="sm" data-back>↩ Back now</button></div>`
      : s.idle ? `<div class="obs-now idle">💤 BRB since ${new Date(s.idle.since).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} — back to <b>${esc(s.idle.original)}</b> when something happens <button class="sm" data-back>↩ Back now</button></div>` : '';
    const b = $('[data-back]', c._now); if (b) b.onclick = async () => { b.disabled = true; try { st = await api('/api/obs/back'); draw(); } catch (e) { UI.toast(e.message); } };
  }

  // ============================================================ idle → BRB
  function idleCard() {
    const I = O.idle = O.idle || {};
    const c = card('💤 BRB when idle', CHAT ? 'No unlock and no chat for a while? Switch to your BRB scene — and back when things pick up again.' : 'No unlock for a while? Switch to your BRB scene — and back when you unlock something again.');
    c.appendChild(grid(I, [{ p: 'enabled', l: 'Switch to BRB when nothing happens', t: 'checkbox', full: true }, { p: 'minutes', l: 'After (minutes)', t: 'number', min: 1, max: 240 }]));
    const sc = el('label', '', 'BRB scene'); sc.appendChild(sceneSelect(I.scene, v => { I.scene = v; save(); })); $('.obs-grid', c).appendChild(sc);
    c.appendChild(grid(I, [
      ...(CHAT ? [{ p: 'chat', l: 'Chat counts as activity', t: 'select', o: [['any', 'Anyone chatting'], ['me', 'Only my own messages'], ['off', 'No — only unlocks']] }] : []),
      { p: 'onlyLive', l: CHAT ? 'Only while I’m live' : 'Only while OBS is streaming', t: 'checkbox' }, { p: 'returnOnActivity', l: 'Go back by itself when something happens', t: 'checkbox' }
    ]));
    const n = el('p', 'hint obs-idle-in'); c.appendChild(n); c._n = n;
    c.appendChild(el('p', 'hint', 'Unlocking an achievement always counts as activity. Switching scenes yourself in OBS ends BRB (and restarts the clock).'));
    return c;
  }
  function drawIdle(c) { const s = st || {}; c._n.innerHTML = s.idleIn != null ? `⏱ BRB in about ${secs(s.idleIn)} unless something happens.` : ''; }

  // ============================================================ volume per scene
  function volCard() {
    const c = card('🔊 Alert volume per scene', 'How loud alert sounds are on each OBS scene — e.g. quieter on “Just Chatting”, full on your game scene. Changes are heard right away, even mid-alert.');
    c.appendChild(grid(O, [{ p: 'defaultVolume', l: 'Every other scene (%)', t: 'number', min: 0, max: 200 }]));
    const box = el('div', 'obs-vols'); c.appendChild(box); c._box = box;
    c.appendChild(el('p', 'hint', CHAT ? 'Applies to every overlay that plays sound: achievement alerts, Twitch alerts, redemptions, shoutouts and chat games. Above 100% only the built-in chiptune sounds get louder; videos and sound files are already at full volume.'
      : 'Applies to the alerts overlay. Above 100% only the built-in chiptune sounds get louder; videos and sound files are already at full volume.'));
    return c;
  }
  function drawVols(c) {
    const s = st || {}, V = O.volumes = O.volumes || [];
    const names = [...new Set([...(s.scenes || []), ...V.map(v => v.scene)])];
    const k = names.join('\n') + '|' + s.current;
    if (c._k === k && c._box.childNodes.length) return; c._k = k; // don't redraw under a dragging slider
    c._box.innerHTML = names.length ? '' : '<p class="hint">Connect to OBS to list your scenes.</p>';
    for (const n of names) {
      const v = V.find(x => x.scene === n), val = v ? +v.percent : +O.defaultVolume || 100;
      const row = el('div', 'obs-vol' + (n === s.current ? ' cur' : ''), `<span title="${esc(n)}">${n === s.current ? '🔴 ' : ''}${esc(n)}${s.scenes && !s.scenes.includes(n) ? ' <span class="hint">(not in OBS)</span>' : ''}</span><input type="range" min="0" max="200" step="5" value="${val}"><span>${v ? val + '%' : '<span class="hint">' + val + '%</span>'}</span>`);
      const r = $('input', row), out = row.lastChild;
      r.oninput = () => { let x = V.find(y => y.scene === n); if (!x) V.push(x = { scene: n, percent: +r.value }); x.percent = +r.value; out.textContent = r.value + '%'; save(); };
      row.ondblclick = () => { const i = V.findIndex(y => y.scene === n); if (i >= 0) { V.splice(i, 1); save(); c._k = ''; drawVols(c); } };
      row.title = 'Double-click to use the “every other scene” volume again';
      c._box.appendChild(row);
    }
  }

  function logCard() { const c = card('📜 Scene switches', ''); const l = el('div', 'obs-log'); c.appendChild(l); c._l = l; return c; }
  function drawLog(c) { const l = (st && st.log) || []; c._l.innerHTML = l.map(e => `<div class="${e.error ? 'err' : ''}"><span class="hint">${new Date(e.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })}</span> ${esc(e.text)}</div>`).join('') || '<p class="hint">Scene switches show up here.</p>'; }

  // ============================================================ build
  let cards = {};
  function build(root) {
    root.innerHTML = '';
    if (!$('#obs-style')) { const s = el('style'); s.id = 'obs-style'; s.textContent = STYLE; document.head.appendChild(s); }
    if (root.dataset.head !== 'no') root.appendChild(el('div', 'obs-head', '<h1 style="margin:0 0 4px">OBS</h1><p class="hint">Scene autopilot, a BRB screen when you’re idle, and alert volume per scene — straight through OBS.</p>'));
    else root.appendChild(el('h2', 'obs-head', 'OBS — scene autopilot, BRB when idle, alert volume per scene'));
    const g = el('div', 'cols'); root.appendChild(g);
    const a = el('div', ''), b = el('div', ''); g.appendChild(a); g.appendChild(b);
    cards = { conn: connCard(), auto: autoCard(), idle: idleCard(), vol: volCard(), log: logCard() };
    a.appendChild(cards.conn); a.appendChild(cards.auto); b.appendChild(cards.idle); b.appendChild(cards.vol); b.appendChild(cards.log);
    built = true;
  }
  function draw() {
    if (!built) return;
    const scenesKey = ((st && st.scenes) || []).join('\n');
    if (cards._scenes !== undefined && cards._scenes !== scenesKey && !(document.activeElement && document.activeElement.closest('.obs-card'))) { cards._scenes = scenesKey; const root = $('#obs'); build(root); }
    cards._scenes = scenesKey;
    drawConn(cards.conn); drawNow(cards.auto); drawIdle(cards.idle); drawVols(cards.vol); drawLog(cards.log);
  }
  async function refresh() { try { st = await fetch('/api/obs').then(r => r.json()); draw(); } catch (e) { /* offline */ } }

  window.ObsUI = {
    async show() {
      UI = window.CheevoUI; const root = $('#obs');
      if (!root) return;
      if (!UI || !UI.config) { setTimeout(() => window.ObsUI.show(), 300); return; }
      O = UI.clone(UI.config.obs || {}); O.rules = O.rules || []; O.idle = O.idle || {}; O.volumes = O.volumes || [];
      build(root); await refresh();
      if (!listening) { listening = true; Live('/events').addEventListener('obs', e => { st = JSON.parse(e.data); draw(); }); }
      // count-downs
      clearInterval(tick); tick = setInterval(() => {
        if (!root.offsetParent) return;
        if (st && st.hold) { st.hold.left = Math.max(0, st.hold.left - 1000); drawNow(cards.auto); }
        if (st && st.idleIn != null) { st.idleIn = Math.max(0, st.idleIn - 1000); drawIdle(cards.idle); }
      }, 1000);
    }
  };
  // The tracker edition shows these cards on its first tab: open them straight away.
  const r0 = $('#obs'); if (r0 && r0.closest('.tab.active')) window.ObsUI.show();
})();
