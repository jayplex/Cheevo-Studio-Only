// Alerts tab → 📢 Read alerts out loud (alert-voice.js on the server). Works in both editions: Stream Station adds the
// Twitch / StreamElements alerts and can use the AI co-host's voice; the tracker edition has the achievement alerts.
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  let built = false, saveT = null, V = null;
  const ACH = [['achievement', '🏆 Achievement unlocked', '{title} {points} {game}'], ['rare', '💎 Rare achievement', '{title} {unlockRate} {game}'], ['mastery', '👑 Mastery', '{game}'], ['beaten', '🏁 Game beaten', '{game}']];
  const TW = [['follow', '❤️ Follow', '{user}'], ['sub', '⭐ New sub', '{user} {message}'], ['resub', '🔁 Resub', '{user} {months} {message}'], ['giftsub', '🎁 Gift subs', '{user} {amount}'],
    ['cheer', '💎 Cheer', '{user} {amount} {message}'], ['raid', '🚀 Raid', '{user} {amount}'], ['tip', '💵 Donation (StreamElements)', '{user} {amount} {message}'], ['redemption', '🎟️ Channel-point redemption', '{user} {reward} {message}']];
  function render() {
    const UI = window.CheevoUI, box = $('#alert-voice'); if (!UI || !UI.config || !box) return;
    const D = window.Defaults && window.Defaults.config().alertVoice;
    V = UI.clone(UI.config.alertVoice || D || {}); V.kinds = Object.assign({}, (D || {}).kinds, V.kinds);
    for (const k of Object.keys(V.kinds)) V.kinds[k] = Object.assign({}, ((D || {}).kinds || {})[k], V.kinds[k]);
    const full = !!UI.config.twitch || !!UI.config.bot; // Stream Station (not the tracker edition)
    if (!full && V.source === 'ai') V.source = V.url ? 'server' : 'browser';
    const save = () => { clearTimeout(saveT); saveT = setTimeout(() => UI.api('/api/config', { alertVoice: V }).catch(e => UI.toast(e.message)), 400); };
    const F = (obj, f) => UI.field(obj, f, () => { save(); if (f.re) render2(); });
    const grid = (obj, fs) => { const g = document.createElement('div'); g.className = 'grid2 av-grid'; for (const f of fs) if (!f.show || f.show(obj)) g.appendChild(F(obj, f)); return g; };
    function render2() {
      box.innerHTML = `<h2>📢 Read alerts out loud</h2><p class="hint">A voice says something after the alert's sound — on the overlay that shows the alert, so it goes into your stream (tick <b>Control audio via OBS</b> on those Browser Sources).</p>`;
      box.appendChild(grid(V, [{ p: 'enabled', l: 'Read alerts out loud', t: 'checkbox', re: true },
        { p: 'source', l: 'Voice', t: 'select', re: true, o: (full ? [['ai', 'The AI co-host’s voice (Chatbot → 🤖 AI co-host)']] : []).concat([['server', 'A voice server (Kokoro, Piper …)'], ['browser', 'Built-in browser voice (robotic)']]) },
        { p: 'engine', l: 'Voice server kind', t: 'select', show: o => o.source === 'server', o: [['openai', 'OpenAI-style (Kokoro-FastAPI, AllTalk …)'], ['piper', 'Piper HTTP server']] },
        { p: 'url', l: 'Voice server address', show: o => o.source === 'server', ph: 'http://192.168.1.194:8880' },
        { p: 'apiKey', key: 'alertVoice.apiKey', l: 'Voice server key (if any)', show: o => o.source === 'server' },
        { p: 'model', l: 'Voice model', show: o => o.source === 'server' && o.engine === 'openai', ph: 'kokoro' },
        { p: 'voice', l: 'Voice', show: o => o.source === 'server', ph: 'af_heart' },
        { p: 'speed', l: 'Speed', t: 'number', min: 0.5, max: 2, step: 0.05, show: o => o.source !== 'ai' },
        { p: 'volume', l: 'Volume', t: 'range', min: 0, max: 1, step: 0.05 },
        { p: 'delayMs', l: 'Starts after the alert begins (ms)', t: 'number', min: 0, max: 10000, step: 100 }]));
      if (V.source === 'browser') {
        const l = document.createElement('label'); l.innerHTML = 'Browser voice<select></select>'; const s = $('select', l);
        const fillV = () => { const vs = 'speechSynthesis' in window ? speechSynthesis.getVoices() : []; s.innerHTML = '<option value="">Default</option>' + vs.map(v => `<option ${v.name === V.browserVoice ? 'selected' : ''}>${UI.esc(v.name)}</option>`).join(''); };
        fillV(); if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = fillV; s.onchange = () => { V.browserVoice = s.value; save(); };
        box.appendChild(l);
        box.appendChild(Object.assign(document.createElement('p'), { className: 'hint', innerHTML: 'Browser voices come from the computer showing the overlay — OBS may have none. A voice server always works in OBS.' }));
      }
      if (V.source === 'ai') box.appendChild(Object.assign(document.createElement('p'), { className: 'hint', innerHTML: 'Uses the voice set on <b>Chatbot → 🤖 AI co-host → The AI’s voice</b> (the AI co-host doesn’t need to be on).' }));
      const tbl = document.createElement('div'); tbl.className = 'av-kinds';
      const rows = full ? ACH.concat(TW) : ACH;
      for (const [k, label, tokens] of rows) {
        const K = V.kinds[k] = V.kinds[k] || { on: false, text: '' };
        const r = document.createElement('div'); r.className = 'av-row';
        r.innerHTML = `<label class="check"><input type="checkbox" ${K.on ? 'checked' : ''}> ${label}</label><input type="text" placeholder="What to say"><button class="sm" title="Hear it">▶</button><span class="hint">${UI.esc(tokens)}</span>`;
        $('input[type=checkbox]', r).onchange = e => { K.on = e.target.checked; save(); };
        const t = $('input[type=text]', r); t.value = K.text || ''; t.oninput = () => { K.text = t.value; save(); };
        $('button', r).onclick = async () => {
          clearTimeout(saveT); await UI.api('/api/config', { alertVoice: V }).catch(() => {});
          try { const res = await UI.api('/api/tts/test', { kind: k }); UI.toast('“' + res.line + '”'); if (window.AlertEngine && AlertEngine.speak) AlertEngine.speak(Object.assign({}, res.speak, { delayMs: 0 })); }
          catch (e) { UI.toast(e.message); }
        };
        tbl.appendChild(r);
      }
      box.appendChild(tbl);
      if (full) box.appendChild(grid(V, [{ p: 'readMessages', l: 'Read the viewer’s message ({message})', t: 'checkbox' }, { p: 'minBits', l: 'Only for cheers of at least (bits)', t: 'number', min: 0 },
        { p: 'minTip', l: 'Only for donations of at least', t: 'number', min: 0 }, { p: 'maxChars', l: 'Longest message read (characters)', t: 'number', min: 20, max: 500 },
        { p: 'skipLinks', l: 'Skip links', t: 'checkbox' }]));
      const bl = document.createElement('label'); bl.className = 'full'; bl.innerHTML = 'Never read a message with these words (comma separated)<input type="text">';
      const bi = $('input', bl); bi.value = (V.blocked || []).join(', '); bi.oninput = () => { V.blocked = bi.value.split(',').map(s => s.trim()).filter(Boolean); save(); };
      if (full) box.appendChild(bl);
    }
    render2();
  }
  function tryBuild() { if (built) return; if (window.CheevoUI && window.CheevoUI.config && $('#alert-voice')) { built = true; render(); } }
  const t = setInterval(() => { tryBuild(); if (built) clearInterval(t); }, 500);
  document.addEventListener('click', e => { if (e.target && e.target.dataset && e.target.dataset.tab === 'alerts') { built = false; tryBuild(); } });
})();
