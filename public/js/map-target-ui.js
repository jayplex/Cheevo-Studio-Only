// 🎯 Target pin · ➰ the way there · ⚠️ missable alarm — the page side of map-target.js (server).
// On the overlay (/overlay/map, loaded after map-overlay.js): the 🎯 pin, the dotted line from 📍 you to it, an edge
// arrow + "→ right, ↑ up" chip when it's off-screen, and the ⚠️ card. map-overlay.js calls MapTarget.draw() / .render().
// In the app (Overlays → 🗺️ Map & guide): the "🎯 Target pin" card, the pin on the preview (✋ + click places it) —
// map-ui.js calls MapTargetUI.card() / .dots() / .click() / .refresh().
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const post = (p, b) => fetch('/api/map/' + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b || {}) }).then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.statusText); return j; });
  const css = document.createElement('style');
  css.textContent = `
  .mt-layer{position:absolute;inset:0;pointer-events:none;z-index:3;--tc:#3ddcff;--ts:34px}
  .mt-route{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
  .mt-route .sh{fill:none;stroke:rgba(0,0,0,.6);stroke-width:9;stroke-linecap:round}
  .mt-route .ln{fill:none;stroke:var(--tc);stroke-width:5;stroke-linecap:round;stroke-dasharray:3 11}
  .mt-route.anim .ln{animation:mt-dash .8s linear infinite}@keyframes mt-dash{to{stroke-dashoffset:-28}}
  .mt-route .ar{fill:var(--tc);stroke:#000;stroke-width:1.5}
  .mt-pin{position:absolute;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center}
  .mt-pin .bull{position:relative;width:var(--ts);height:var(--ts);border-radius:50%;box-sizing:border-box;background:radial-gradient(circle,#fff 0 16%,var(--tc) 17% 36%,#fff 37% 52%,var(--tc) 53% 70%,rgba(0,0,0,.35) 71%);border:2px solid #fff;box-shadow:0 0 0 2px rgba(0,0,0,.55),0 0 18px var(--tc);animation:mt-spin 6s linear infinite}
  .mt-pin .bull::after{content:'';position:absolute;inset:-10px;border-radius:50%;border:3px solid var(--tc);animation:mt-ping 1.6s ease-out infinite}
  .mt-pin b{position:absolute;bottom:calc(100% - var(--ts) / 2 + 6px);font:800 calc(var(--ts)*.42)/1 Rubik,'Segoe UI',sans-serif;color:#001018;background:var(--tc);border:2px solid #fff;border-radius:6px;padding:.22em .5em;white-space:nowrap;box-shadow:0 0 0 2px rgba(0,0,0,.55),0 3px 8px rgba(0,0,0,.5)}
  .mt-pin.unsure{opacity:.5}.mt-pin.unsure .bull{animation:none;border-style:dashed}.mt-pin.unsure .bull::after{animation:none;opacity:0}.mt-pin.unsure b::after{content:' ?'}
  @keyframes mt-ping{from{opacity:.9;transform:scale(.55)}to{opacity:0;transform:scale(1.7)}}@keyframes mt-spin{to{transform:rotate(360deg)}}
  .mt-edge{position:absolute;width:0;height:0}.mt-edge svg{position:absolute;left:-22px;top:-22px;width:44px;height:44px;filter:drop-shadow(0 0 2px #000) drop-shadow(0 0 8px var(--tc));animation:mt-nudge .9s ease-in-out infinite alternate}
  @keyframes mt-nudge{from{transform:translateX(-3px)}to{transform:translateX(4px)}}
  .mt-chip{position:absolute;transform:translate(-50%,0);font:800 15px/1 Rubik,'Segoe UI',sans-serif;color:#001018;background:var(--tc);border:2px solid #fff;border-radius:99px;padding:5px 10px;white-space:nowrap;box-shadow:0 0 0 2px rgba(0,0,0,.5),0 3px 8px rgba(0,0,0,.5)}
  .mt-miss{position:fixed;left:50%;transform:translateX(-50%);z-index:50;max-width:min(760px,90vw);box-sizing:border-box;padding:14px 18px 16px;border-radius:14px;background:rgba(40,16,0,.93);color:#fff;border:3px solid #ff8a00;box-shadow:0 0 0 3px rgba(0,0,0,.4),0 0 34px rgba(255,138,0,.6);font-family:Rubik,'Segoe UI',sans-serif;overflow:hidden;animation:mt-in .5s cubic-bezier(.2,1.4,.4,1) both,mt-glow 1s ease-in-out infinite alternate;transition:opacity .4s,transform .4s}
  .mt-miss.p-top{top:3%}.mt-miss.p-bottom{bottom:4%}.mt-miss.p-middle{top:40%}.mt-miss.out{opacity:0;transform:translate(-50%,-20px)}
  .mt-miss .hd{font-size:22px;font-weight:900;color:#ffb347;letter-spacing:.02em;margin-bottom:6px;text-shadow:0 2px 3px #000}
  .mt-miss .it{display:flex;gap:10px;align-items:center;margin:5px 0;font-size:18px}.mt-miss .it img{width:44px;height:44px;border-radius:8px;border:2px solid #ff8a00}
  .mt-miss .it b{font-size:20px}.mt-miss .it .d{opacity:.85;font-size:16px}.mt-miss .tg{font-size:11px;padding:2px 7px;border-radius:9px;background:#ff8a00;color:#000;font-weight:800;text-transform:uppercase;vertical-align:middle}
  .mt-miss .pl{opacity:.7;font-size:13px;margin-top:4px}.mt-miss .bar{position:absolute;left:0;bottom:0;height:4px;width:100%;background:#ff8a00;transform-origin:left;animation:mt-bar linear both}
  @keyframes mt-bar{to{transform:scaleX(0)}}@keyframes mt-in{from{opacity:0;transform:translate(-50%,-30px) scale(.9)}}@keyframes mt-glow{to{box-shadow:0 0 0 3px rgba(0,0,0,.4),0 0 50px rgba(255,138,0,.9)}}
  .mgui-dots .mt-dot{position:absolute;transform:translate(-50%,-50%);pointer-events:none;font-size:20px;line-height:1;filter:drop-shadow(0 1px 2px #000)}
  .mgui-dots .mt-dot.unsure{opacity:.45}.mgui-dots .mt-dot small{position:absolute;left:50%;bottom:100%;transform:translateX(-50%);font:700 11px/1.2 sans-serif;background:#3ddcff;color:#001018;border-radius:4px;padding:1px 5px;white-space:nowrap}
  .mgui-dots .mt-line{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible}.mgui-dots .mt-line line{stroke-width:3;stroke-dasharray:2 6;stroke-linecap:round;vector-effect:non-scaling-stroke}
  .mt-armed .mgui-wrap img{cursor:cell;outline:3px dashed #3ddcff}.mt-stat{margin:6px 0}`;
  document.head.appendChild(css);

  // Which way, from one spot to another (% of the map): "→ right, ↑ up" and how far (% of the map's diagonal).
  function way(from, to, ratio) {
    const dx = to.x - from.x, dy = to.y - from.y, r = ratio || 1, dist = Math.round(Math.hypot(dx * r, dy) / Math.hypot(100 * r, 100) * 100);
    return { dist, arrows: [dx > 3 ? '→ right' : dx < -3 ? '← left' : '', dy < -3 ? '↑ up' : dy > 3 ? '↓ down' : ''].filter(Boolean).join(', ') };
  }

  // ---------------------------------------------------------------- the overlay
  function draw(box, tx, ty, sw, sh, S, me) {
    const view = box && (box.classList.contains('mg-view') ? box : box.querySelector('.mg-view')); if (!view) return; // map-overlay.js passes the picture's box
    let L = view.querySelector('.mt-layer');
    if (!L) { L = document.createElement('div'); L.className = 'mt-layer'; L.innerHTML = '<svg class="mt-route"></svg><div class="mt-pin"></div><div class="mt-edge"></div><div class="mt-chip"></div>'; view.appendChild(L); }
    const T = S && S.target, C = ((S && S.settings) || {}).target || {};
    if (!T || C.enabled === false || !S.map || T.map !== S.map.url) { L.style.display = 'none'; L.dataset.k = ''; return; }
    L.style.display = '';
    const W = view.clientWidth, H = view.clientHeight, X = tx + T.x / 100 * sw, Y = ty + T.y / 100 * sh;
    const mx = me ? tx + me.x / 100 * sw : null, my = me ? ty + me.y / 100 * sh : null;
    const key = [X, Y, mx, my, W, H].map(n => n == null ? '' : Math.round(n)).join() + JSON.stringify([T.id, T.label, T.unsure, C.color, C.size, C.route, C.routeAnim, C.edge, me && me.lost]);
    if (key === L.dataset.k) return; L.dataset.k = key;
    L.style.setProperty('--tc', C.color || '#3ddcff'); L.style.setProperty('--ts', Math.max(16, Math.min(90, +C.size || 34)) + 'px');
    const pin = L.querySelector('.mt-pin'), ph = `<b>🎯 ${esc(T.label || T.title)}</b><span class="bull"></span>`;
    pin.className = 'mt-pin' + (T.unsure ? ' unsure' : ''); pin.style.left = X + 'px'; pin.style.top = Y + 'px'; if (pin.dataset.h !== ph) { pin.dataset.h = ph; pin.innerHTML = ph; }
    pin.title = T.why || '';
    // ➰ the way there: a moving dotted line from 📍 you to the 🎯, an arrow head on it pointing the way
    const svg = L.querySelector('.mt-route'); svg.setAttribute('class', 'mt-route' + (C.routeAnim !== false ? ' anim' : ''));
    if (me && C.route !== false && Math.hypot(X - mx, Y - my) > 30) {
      const a = Math.atan2(Y - my, X - mx) * 180 / Math.PI, ax = mx + (X - mx) * 0.55, ay = my + (Y - my) * 0.55, pts = `${mx.toFixed(1)},${my.toFixed(1)} ${X.toFixed(1)},${Y.toFixed(1)}`;
      svg.innerHTML = `<polyline class="sh" points="${pts}"/><polyline class="ln" points="${pts}"/><path class="ar" d="M-11,-9 L11,0 L-11,9 Z" transform="translate(${ax.toFixed(1)},${ay.toFixed(1)}) rotate(${a.toFixed(1)})"/>`;
    } else svg.innerHTML = '';
    // off-screen: an arrow on the edge pointing at it, and a chip near you ("🎯 → right, ↑ up · 23%")
    const edge = L.querySelector('.mt-edge'), chip = L.querySelector('.mt-chip'), m = 26, off = X < 0 || X > W || Y < 0 || Y > H;
    if (!off || C.edge === false) { edge.innerHTML = ''; chip.style.display = 'none'; return; }
    let ox = mx != null ? Math.max(m, Math.min(W - m, mx)) : W / 2, oy = my != null ? Math.max(m, Math.min(H - m, my)) : H / 2;
    const dx = X - ox, dy = Y - oy; let t = 1;
    if (dx) t = Math.min(t, dx > 0 ? (W - m - ox) / dx : (m - ox) / dx); if (dy) t = Math.min(t, dy > 0 ? (H - m - oy) / dy : (m - oy) / dy);
    const ex = ox + dx * t, ey = oy + dy * t, ang = Math.atan2(dy, dx) * 180 / Math.PI;
    Object.assign(edge.style, { left: ex + 'px', top: ey + 'px', transform: `rotate(${ang.toFixed(1)}deg)` });
    edge.innerHTML = '<svg viewBox="-22 -22 44 44"><path d="M-14,-12 L16,0 L-14,12 L-7,0 Z" fill="var(--tc)" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/></svg>';
    const from = me ? { x: me.x, y: me.y } : { x: (W / 2 - tx) / sw * 100, y: (H / 2 - ty) / sh * 100 }, wy = way(from, T, sw / sh);
    chip.textContent = `🎯 ${wy.arrows || 'here'} · ${wy.dist}%`; chip.style.display = '';
    const cx = me ? mx : ex, cy = me ? my + Math.max(18, (+C.size || 34) * .6) : ey + 24;
    Object.assign(chip.style, { left: Math.max(70, Math.min(W - 70, cx)) + 'px', top: Math.max(4, Math.min(H - 34, cy)) + 'px' });
  }
  let missT = null;
  function render(st) {
    const A = st && st.missAlarm; let el = document.querySelector('.mt-miss');
    if (!A) { if (el && !el.classList.contains('out')) { el.classList.add('out'); setTimeout(() => { if (el.classList.contains('out')) el.remove(); }, 500); } return; }
    if (!el) { el = document.createElement('div'); document.body.appendChild(el); }
    // over the map box when it's on screen (default), else at the top / middle / bottom of the overlay
    const mb = document.querySelector('.mg-map'), onMap = (A.pos || 'map') === 'map' && mb && !mb.closest('.mg.hide'), r = onMap ? mb.getBoundingClientRect() : null;
    el.className = 'mt-miss p-' + (onMap ? 'map' : A.pos === 'map' ? 'top' : A.pos || 'top');
    Object.assign(el.style, onMap ? { left: r.left + r.width / 2 + 'px', top: r.top + 12 + 'px', maxWidth: Math.max(280, r.width - 24) + 'px' } : { left: '', top: '', maxWidth: '' });
    if (el.dataset.k === String(A.at)) return; el.dataset.k = String(A.at);
    el.innerHTML = `<div class="hd">⚠️ Don’t leave without:</div>${(A.items || []).map(i => `<div class="it">${i.badge ? `<img src="${esc(i.badge)}" alt="">` : ''}<div><b>${esc(i.title)}</b>${i.challenge ? ' <span class="tg">challenge</span>' : ''}<div class="d">${esc(i.description)}</div></div></div>`).join('')}${A.place ? `<div class="pl">📍 ${esc(A.place)}</div>` : ''}<i class="bar" style="animation-duration:${+A.sec || 12}s"></i>`;
    clearTimeout(missT); missT = setTimeout(() => { if (el.dataset.k === String(A.at)) { el.classList.add('out'); setTimeout(() => { if (el.classList.contains('out')) el.remove(); }, 500); } }, (+A.sec || 12) * 1000); // also gone if the app's "gone" never comes
  }
  window.MapTarget = { draw, render, way };

  // ---------------------------------------------------------------- the app (Overlays → 🗺️ Map & guide)
  let armed = false, X = null, lastS = null;
  // The 🎯 on the map preview, and a dotted line from 📍 you to it.
  function dots(S, here, M) {
    const T = S && S.target, C = ((M || {}).target) || {}; if (!T || !S.map || T.map !== S.map.url || C.enabled === false) return '';
    const h = here && here.map === S.map.url && here.x != null && ((M || {}).here || {}).enabled ? here : null, col = esc(C.color || '#3ddcff');
    return (h && C.route !== false ? `<svg class="mt-line" viewBox="0 0 100 100" preserveAspectRatio="none"><line x1="${h.x}" y1="${h.y}" x2="${T.x}" y2="${T.y}" style="stroke:${col}"/></svg>` : '') +
      `<span class="mt-dot${T.unsure ? ' unsure' : ''}" title="🎯 ${esc(T.title)}${T.why ? ' — ' + esc(T.why) : ''}" style="left:${T.x}%;top:${T.y}%"><small style="background:${col}">${esc(T.label || T.title)}</small>🎯</span>`;
  }
  function setArmed(on) {
    armed = !!on; if (!X) return;
    const b = X.el.querySelector('#mt-place'); if (b) b.textContent = armed ? '✋ Now click the map preview above… (Esc: cancel)' : '✋ Place / move it on the preview';
    document.body.classList.toggle('mt-armed', armed); // the preview's picture gets a dashed outline
    const w = armed && document.querySelector('.mgui-wrap'); if (w && w.scrollIntoView) w.scrollIntoView({ block: 'center', behavior: 'smooth' }); // the preview is higher up the card
  }
  function click(x, y) { // map-ui.js: a click on the preview while ✋ is on puts the 🎯 there
    if (!armed || !X) return false; setArmed(false);
    X.run(() => post('target-set', { x, y, id: X.el.querySelector('#mt-ach').value || undefined }), '🎯 Pin placed — saved for this map');
    return true;
  }
  function card(c) {
    X = c; const { M, F } = c;
    const D = c.U.D.config().mapGuide.target || {}, T = M.target = Object.assign({}, D, M.target || {});
    const sec = c.card('🎯 Target pin — where your achievement is', 'Drop a 🎯 pin where your target achievement is: pick it below, press <b>✋</b> and click the map preview. It’s remembered per game, map and achievement. With 📍 You are here on, a dotted line ➰ shows the way from you to it, and an arrow on the edge points to it when it’s off-screen.');
    X.el = sec;
    sec.insertAdjacentHTML('beforeend', `<div class="row wrap"><select id="mt-ach" style="flex:1;min-width:220px"><option value="">🎯 My Focus achievement</option></select>
      <button class="sm primary" id="mt-place">✋ Place / move it on the preview</button>
      <button class="sm" id="mt-clear">Clear</button><button class="sm" id="mt-forget">🗑 Forget the saved spot</button></div><div class="mt-stat hint"></div>`);
    sec.appendChild(F([{ p: 'enabled', l: '🎯 Show the target pin', t: 'checkbox' }, { p: 'autoFocus', l: 'Show the saved pin for my Focus achievement by itself', t: 'checkbox' },
      { p: 'color', l: 'Pin & line colour', t: 'color' }, { p: 'size', l: 'Pin size (px)', t: 'number', min: 16, max: 90 },
      { p: 'route', l: '➰ Dotted line from 📍 me to the pin', t: 'checkbox' }, { p: 'routeAnim', l: 'Moving dots on the line', t: 'checkbox' },
      { p: 'edge', l: 'Arrow on the edge + “→ right, ↑ up” when the pin is off-screen', t: 'checkbox' }], T));
    sec.insertAdjacentHTML('beforeend', `<h4>⚠️ Missable alarm</h4><p class="hint">When you get somewhere new (Rich Presence names a new place, or the map changes) and a missable achievement you still need belongs there — its words or its guide name the place — a ⚠️ card comes up on the map overlay: “Don’t leave without: …”. Once per place per session.</p>`);
    sec.appendChild(F([{ p: 'miss', l: '⚠️ Warn me about missables where I am', t: 'checkbox' }, { p: 'missSec', l: 'Card stays (seconds)', t: 'number', min: 3, max: 120 },
      { p: 'missChallenge', l: 'Also challenge achievements (no damage, time limits …)', t: 'checkbox', show: o => !o.missOnly },
      { p: 'missOnly', l: '🎯 Only warn about these kinds (labelled missable or not):', t: 'checkbox', full: true, re: true },
      { p: 'missBoss', l: '🛡️ Bosses without taking damage', t: 'checkbox', show: o => o.missOnly }, { p: 'missSecret', l: '🔑 Secret / hidden items', t: 'checkbox', show: o => o.missOnly },
      { p: 'missPower', l: '⚡ Power-ups & upgrades (heart pieces, energy tanks …)', t: 'checkbox', show: o => o.missOnly }, { p: 'missPos', l: 'Card at the', t: 'select', o: [['map', 'Over the map'], ['top', 'Top of the screen'], ['middle', 'Middle'], ['bottom', 'Bottom']] }], T));
    sec.insertAdjacentHTML('beforeend', '<div class="row wrap"><button class="sm" id="mt-mtest">▶ Test the card</button><button class="sm" id="mt-mcheck">🔍 Check where I am now</button><button class="sm" id="mt-mreset">🔁 Let every alarm show again</button><span class="hint mt-mout"></span></div>');
    const $ = s => sec.querySelector(s), out = $('.mt-mout');
    $('#mt-place').onclick = () => { if (!(c.S() || {}).map) return c.U.toast('Show a map first'); setArmed(!armed); };
    $('#mt-clear').onclick = () => c.run(() => post('target-clear'));
    $('#mt-forget').onclick = () => c.run(() => post('target-forget'), 'Forgot the 🎯 spot for this map');
    $('#mt-mtest').onclick = () => c.run(() => post('target-miss-test'), '⚠️ Test card on the map overlay');
    $('#mt-mcheck').onclick = async () => { try { const r = await post('target-miss-check'); out.textContent = r.alarm ? `⚠️ ${r.alarm.items.map(i => i.title).join(' · ')}` : 'Nothing missable here (or no place words yet).'; } catch (er) { out.textContent = '⚠ ' + er.message; } };
    $('#mt-mreset').onclick = () => c.run(() => post('target-miss-reset'), 'Alarms can show again');
    if (!window.__mtEsc) { window.__mtEsc = true; document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && armed) setArmed(false); }); }
    setArmed(false); if (lastS) refresh(lastS);
  }
  function refresh(S) {
    lastS = S;
    if (!X || !X.el || !X.el.isConnected || !S) return;
    const sel = X.el.querySelector('#mt-ach'), gid = String((S.game || {}).id || '');
    if (sel.dataset.game !== gid) {
      const prev = sel.value, l = (S.achievements || []).slice().sort((a, b) => (a.earned ? 1 : 0) - (b.earned ? 1 : 0));
      sel.dataset.game = gid; sel.innerHTML = '<option value="">🎯 My Focus achievement</option>' + l.map(a => `<option value="${a.id}">${a.earned ? '✅ ' : ''}${/missable/i.test(a.type || '') ? '⚠️ ' : ''}${esc(a.title)}</option>`).join('');
      if (prev) sel.value = prev;
    }
    const T = S.target, st = X.el.querySelector('.mt-stat');
    st.innerHTML = T ? `🎯 <b>${esc(T.title)}</b> at ${T.x}% · ${T.y}% of ${esc((S.map || {}).label || 'the map')}` : (S.map ? 'No 🎯 pin on this map.' : 'Show a map first.');
  }
  window.MapTargetUI = { card, dots, click, refresh };
})();
