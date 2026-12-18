// 💀🏆 Deaths & unlocks on the map (server: map-heat.js).
//  • On the overlay (/overlay/map): map-overlay.js calls MapHeat.draw(view, tx, ty, sw, sh, S) every time it places the
//    map picture — tx/ty is where the picture's top-left is in the box, sw/sh its shown size, so a mark at x/y % of
//    the map is at tx + x% · sw, ty + y% · sh (exactly like pins). Deaths: a soft red heat layer drawn once in map
//    space on a canvas that's moved / scaled with the picture (cheap while the camera glides), plus 💀 icons with counts
//    when zoomed in. Unlocks: small achievement badges, the newest few with their title.
//  • In the app (Overlays → 🗺️ Map & guide): MapHeat.card(…) adds the 💀🏆 section; it returns update(S) for refresh.
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DEF = { enabled: true, deaths: 'stream', unlocks: true, style: 'auto', opacity: 0.65, size: 1, titles: 3, max: 500, lostSec: 30, trigger: '!death', perm: 'mods', statsTrigger: '!deaths', format: '💀 {count} deaths in {map}{near}' };
  let css = false;
  function addCss() {
    if (css) return; css = true;
    const st = document.createElement('style');
    st.textContent = `.mh-heat{position:absolute;left:0;top:0;transform-origin:0 0;pointer-events:none;will-change:transform;z-index:0}
    .mh-icons{position:absolute;inset:0;pointer-events:none;z-index:1}
    .mh-skull{position:absolute;transform:translate(-50%,-50%);font:800 22px/1 Rubik,'Segoe UI',sans-serif;filter:drop-shadow(0 2px 2px #000);display:flex;align-items:center;gap:1px}
    .mh-skull b{font-size:13px;color:#fff;background:#d4223a;border:2px solid #fff;border-radius:99px;padding:1px 5px;margin-left:-6px;margin-top:-14px;box-shadow:0 1px 3px #000}
    .mh-ach{position:absolute;transform:translate(-50%,-17px);display:flex;flex-direction:column;align-items:center;pointer-events:none}
    .mh-ach img,.mh-ach i{width:30px;height:30px;border-radius:7px;border:2px solid #ffd23f;box-shadow:0 0 0 2px rgba(0,0,0,.6),0 0 10px rgba(255,210,63,.7);background:#222;display:block;font-style:normal;font-size:18px;line-height:30px;text-align:center}
    .mh-ach span{margin-top:3px;font:800 12px/1.1 Rubik,'Segoe UI',sans-serif;color:#fff;background:rgba(0,0,0,.7);border-radius:6px;padding:2px 6px;white-space:nowrap;max-width:180px;overflow:hidden;text-overflow:ellipsis}
    .mh-ach.new img,.mh-ach.new i{animation:mh-pop 1.6s ease-out}@keyframes mh-pop{0%{transform:scale(2.2);opacity:0}30%{transform:scale(1);opacity:1}}`;
    document.head.appendChild(st);
  }

  // ---------------------------------------------------------------- the heat picture, in map space
  // Each death adds a soft round blob (about one game screen wide); where they overlap it gets hotter: red → orange → yellow.
  function paintHeat(cv, deaths, nw, nh, size) {
    let k = Math.min(1, 1024 / Math.max(nw, nh));
    if (Math.min(nw, nh) * k < 96) k = Math.min(1, 96 / Math.min(nw, nh), 4096 / Math.max(nw, nh)); // long thin maps keep some height
    const cw = Math.max(1, Math.round(nw * k)), ch = Math.max(1, Math.round(nh * k));
    cv.width = cw; cv.height = ch;
    const g = cv.getContext('2d'); g.clearRect(0, 0, cw, ch); g.globalCompositeOperation = 'lighter';
    for (const [x, y, w] of deaths) {
      const base = w > 0 ? w / 100 * nw * 0.6 : Math.max(24, Math.min(nw, nh) * 0.06); // half a screen wide, or 6% of the map
      const r = Math.max(4, base * k * Math.max(0.3, Math.min(4, +size || 1))), cx = x / 100 * cw, cy = y / 100 * ch;
      const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r);
      for (const [at, v] of [[0, 1], [0.2, 0.89], [0.4, 0.62], [0.6, 0.34], [0.8, 0.13], [1, 0]]) gr.addColorStop(at, `rgba(0,0,0,${(v * 0.24).toFixed(3)})`); // a soft bell; about 4 deaths in one spot = the hottest
      g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    const im = g.getImageData(0, 0, cw, ch), d = im.data;
    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3]; if (!a) continue;
      const t = a / 255, u = Math.min(1, t * 1.1);
      d[i] = 255; d[i + 1] = Math.round(u < 0.5 ? 40 + u * 2 * 100 : 140 + (u - 0.5) * 2 * 105); d[i + 2] = Math.round(u < 0.75 ? 40 : 40 + (u - 0.75) * 4 * 140);
      d[i + 3] = Math.round(Math.pow(Math.min(1, t * 2.6), 1.1) * 255); // fades out softly at the edge
    }
    g.putImageData(im, 0, 0);
  }

  let heatKey = '', iconKey = '', seen = null;
  function draw(view, tx, ty, sw, sh, S) {
    if (!view) return;
    addCss();
    const V = S && S.heat, C = Object.assign({}, DEF, ((S && S.settings) || {}).heat || {}), img = view.querySelector('.mg-img');
    let cv = view.querySelector('.mh-heat'), ic = view.querySelector('.mh-icons');
    if (!cv) { cv = document.createElement('canvas'); cv.className = 'mh-heat'; if (img && img.nextSibling) view.insertBefore(cv, img.nextSibling); else view.appendChild(cv); }
    if (!ic) { ic = document.createElement('div'); ic.className = 'mh-icons'; const me = view.querySelector('.mg-me'); view.insertBefore(ic, me || null); }
    const nw = img && img.naturalWidth, nh = img && img.naturalHeight;
    if (!V || !V.on || !nw || !sw) { cv.style.display = 'none'; if (ic.innerHTML) ic.innerHTML = ''; heatKey = iconKey = ''; return; }
    const deaths = V.deaths || [], ups = V.unlocks || [];
    // how big a death spot looks right now (screen px): small → the heat layer; big (zoomed in) → 💀 icons with counts
    const avgW = deaths.length ? deaths.reduce((s, d) => s + (d[2] > 0 ? d[2] / 100 * nw * 0.6 : Math.max(24, Math.min(nw, nh) * 0.06)), 0) / deaths.length : 0;
    const rPx = avgW * (sw / nw) * Math.max(0.3, +C.size || 1), style = ['heat', 'icons', 'both', 'auto'].includes(C.style) ? C.style : 'auto';
    const showHeat = deaths.length && style !== 'icons', showIcons = deaths.length && (style === 'icons' || style === 'both' || (style === 'auto' && rPx >= 80));
    if (showHeat) {
      const k = JSON.stringify([deaths, nw, nh, C.size]);
      if (k !== heatKey) { heatKey = k; paintHeat(cv, deaths, nw, nh, C.size); }
      cv.style.display = 'block'; cv.style.opacity = String(Math.max(0.05, Math.min(1, +C.opacity || 0.65)));
      cv.style.transform = `translate(${tx}px,${ty}px) scale(${sw / cv.width},${sh / cv.height})`;
    } else { cv.style.display = 'none'; heatKey = ''; }
    // icons & badges: only rebuilt when they or the view moved (like pins)
    const key = [tx, ty, sw, sh].map(n => Math.round(n)).join() + JSON.stringify([showIcons ? deaths : 0, ups, C.titles]);
    if (key === iconKey) return; iconKey = key;
    const X = p => tx + p / 100 * sw, Y = p => ty + p / 100 * sh;
    let h = '';
    if (showIcons) { // nearby deaths share one 💀 with a count (cells of ~44 px on screen)
      const cells = new Map();
      for (const [x, y] of deaths) { const px = X(x), py = Y(y), id = Math.round(px / 44) + ',' + Math.round(py / 44), c = cells.get(id) || { n: 0, sx: 0, sy: 0 }; c.n++; c.sx += px; c.sy += py; cells.set(id, c); }
      for (const c of cells.values()) h += `<div class="mh-skull" style="left:${(c.sx / c.n).toFixed(1)}px;top:${(c.sy / c.n).toFixed(1)}px">💀${c.n > 1 ? `<b>${c.n}</b>` : ''}</div>`;
    }
    const nT = Math.max(0, Math.min(20, +C.titles || 0)), first = seen === null; if (first) seen = new Set();
    const spots = new Map();
    ups.forEach((u, i) => {
      const sk = Math.round(X(u.x) / 20) + ',' + Math.round(Y(u.y) / 20), n = spots.get(sk) || 0; spots.set(sk, n + 1); // a few at one spot sit side by side
      const isNew = !first && !seen.has(u.t + ':' + u.id); seen.add(u.t + ':' + u.id);
      h += `<div class="mh-ach${isNew ? ' new' : ''}" data-id="${esc(u.id)}" style="left:${(X(u.x) + n * 22).toFixed(1)}px;top:${Y(u.y).toFixed(1)}px">${u.badge ? `<img src="${esc(u.badge)}" alt="">` : '<i>🏆</i>'}${i >= ups.length - nT && u.title ? `<span>${esc(u.title)}</span>` : ''}</div>`;
    });
    ic.innerHTML = h;
  }

  // ---------------------------------------------------------------- the app's section (Overlays → 🗺️ Map & guide)
  // mk(title, hint) → a section; F(fields, obj) → a settings grid; api(path, body) → /api/map/…; run(fn, ok) runs + refreshes.
  function card(mk, F, M, D, U, api, run) {
    const esc2 = U.esc || esc, chat = !!(U.D && U.D.config && U.D.config().bot), HC = M.heat = Object.assign({}, DEF, (D && D.heat) || {}, M.heat || {});
    const c = mk('💀🏆 Deaths & unlocks on the map', 'Every death and every achievement unlock is marked where it happened — at your 📍 spot on the map (needs 📍 You are here to have found you in the last 30 seconds). The overlay shows death hotspots as a red glow (💀 with counts when zoomed in) and the achievement badges where they unlocked. Deaths come from ' + (chat ? 'the AI death watch' : '') + (chat ? ' (Chatbot → 🤖 AI co-host → 👀)' : '') + (chat ? ', ' : '') + 'the button below, a Stream Deck button' + (chat ? ' or <code>' + esc2(HC.trigger || '!death') + '</code> in chat' : '') + '.');
    c.classList.add('mh-sec');
    c.appendChild(F([{ p: 'enabled', l: '💀🏆 Mark deaths & unlocks on the map', t: 'checkbox' },
      { p: 'deaths', l: 'Show deaths', t: 'select', o: [['stream', chat ? 'This stream' : 'This session'], ['all', 'All time'], ['off', 'Off']] },
      { p: 'style', l: 'Deaths look like', t: 'select', o: [['auto', '🔥 Red glow — 💀 with counts when zoomed in'], ['heat', '🔥 Red glow only'], ['icons', '💀 Icons with counts'], ['both', '🔥 + 💀 both']] },
      { p: 'opacity', l: 'Glow strength (0.05 – 1)', t: 'number', min: 0.05, max: 1, step: 0.05 }, { p: 'size', l: 'Glow size (× a game screen)', t: 'number', min: 0.3, max: 4, step: 0.1 },
      { p: 'unlocks', l: '🏆 Show achievement badges where they unlocked', t: 'checkbox' }, { p: 'titles', l: 'Titles on the newest … badges', t: 'number', min: 0, max: 20 },
      { p: 'max', l: 'Marks kept per map (oldest go first)', t: 'number', min: 10, max: 5000 }].concat(!chat ? [] : [
      { p: 'trigger', l: 'Chat: mark a death' }, { p: 'perm', l: 'Who can mark deaths', t: 'select', o: [['broadcaster', 'Only me'], ['mods', 'Me and mods'], ['vips', 'VIPs and up'], ['everyone', 'Everyone']] },
      { p: 'statsTrigger', l: 'Chat: deaths on this map (+ “map”)' }, { p: 'format', l: 'Reply ({count} {stream} {map} {near} {place})' }]), HC));
    c.insertAdjacentHTML('beforeend', `<div class="row wrap"><button class="sm primary" data-h="death">+💀 Death here</button><button class="sm" data-h="place">🖱 Click the map to mark a death</button><button class="sm danger" data-h="clear">🧹 Clear this map’s marks</button></div>
      <p class="hint mh-stats"></p><p class="hint">Stream Deck: <code>${esc2(location.origin)}/api/map/death</code> marks a death at your spot.${!chat ? '' : ` Chat: <code>${esc2(HC.statsTrigger || '!deaths')} map</code> → “${esc2((HC.format || DEF.format).replace('{count}', '14').replace('{map}', 'Knight Man').replace('{near}', ', most near the boss door'))}”.`}</p>`);
    let placing = false;
    c.addEventListener('click', e => {
      const a = e.target.dataset && e.target.dataset.h; if (!a) return;
      if (a === 'death') run(() => api('heat-death'), '💀 Marked');
      else if (a === 'clear') { (U.ask ? U.ask('Remove every 💀 and 🏆 mark on this map (all streams)?', '🧹 Clear') : Promise.resolve(true)).then(ok => ok && run(async () => { const r = await api('heat-clear'); U.toast(`🧹 ${r.cleared} mark${r.cleared === 1 ? '' : 's'} removed`); })); }
      else if (a === 'place') { placing = !placing; e.target.classList.toggle('primary', placing); U.toast(placing ? '🖱 Click the map above where you died' : 'Cancelled'); }
    });
    // the next click on the map preview places the mark (caught before the map's own click: view / pins)
    const pv = c.parentNode && c.parentNode.querySelector('.mgui-map');
    if (pv) pv.addEventListener('click', e => {
      if (!placing || e.target.tagName !== 'IMG') return;
      e.stopPropagation(); e.preventDefault(); placing = false; const b = c.querySelector('[data-h=place]'); if (b) b.classList.remove('primary');
      const r = e.target.getBoundingClientRect(), x = Math.round((e.clientX - r.left) / r.width * 1000) / 10, y = Math.round((e.clientY - r.top) / r.height * 1000) / 10;
      run(() => api('heat-death', { x, y }), '💀 Marked');
    }, true);
    return function update(S) {
      const el = c.querySelector('.mh-stats'); if (!el || !S) return;
      const V = S.heat, T = V && V.stats;
      el.innerHTML = !HC.enabled ? 'Off.' : !S.map ? 'Show a map to see its marks.' : !T ? '' :
        `💀 <b>${T.deaths}</b> death${T.deaths === 1 ? '' : 's'} on this map (${T.deathsNow} this ${chat ? 'stream' : 'session'})${T.near && T.deaths ? `, most near <b>${esc2(T.near)}</b>` : ''} · 🏆 ${T.unlocks} unlock${T.unlocks === 1 ? '' : 's'} here · ${V.spot ? '📍 your spot is known — new marks go there' : '📍 spot not known right now — marks wait for 📍 You are here to find you'}`;
    };
  }

  window.MapHeat = { draw, card, paintHeat, DEF };
})();
