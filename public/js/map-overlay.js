// /overlay/map — 🗺️ Map & guide: the map you asked for (zoom, slow pan, pins), the guide card for an achievement and
// a step-by-step checklist. The app keeps the state (guide.js) and sends all of it on every change; this page draws it.
// 📍 You are here: this page also grabs a picture of the game from OBS every few seconds (through the app), finds it on
// the map (public/js/map-locate.js, in a Web Worker) and tells the app; the marker comes back with the 'map-here' event.
(function () {
  'use strict';
  if ((location.pathname.split('/')[2] || '') !== 'map' || !location.pathname.startsWith('/overlay/')) return;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  document.body.style.background = 'transparent';
  const css = document.createElement('style');
  css.textContent = `html,body{background:transparent!important;overflow:hidden;margin:0}
  .mg{position:fixed;display:flex;flex-direction:column;gap:12px;pointer-events:none;font-family:Rubik,'Segoe UI',sans-serif;transition:opacity .45s,transform .55s cubic-bezier(.2,1,.3,1)}
  .mg.p-right{top:4%;right:2%;bottom:4%;align-items:flex-end}.mg.p-left{top:4%;left:2%;bottom:4%;align-items:flex-start}
  .mg.p-center{inset:0;align-items:center;justify-content:center}.mg.p-bottom{left:0;right:0;bottom:3%;align-items:center}
  .mg.p-top{left:0;right:0;top:3%;align-items:center}.mg.p-full{inset:0;align-items:stretch;justify-content:stretch;padding:0;gap:8px}.p-full .mg-box{box-shadow:none}.p-full .mg-card{width:auto}
  .mg.hide{opacity:0}.mg.hide.a-slide.p-right{transform:translateX(60px)}.mg.hide.a-slide.p-left{transform:translateX(-60px)}.mg.hide.a-zoom{transform:scale(.85)}.mg.hide.a-slide.p-bottom{transform:translateY(60px)}.mg.hide.a-slide.p-top{transform:translateY(-60px)}
  .mg-box{background:var(--bg);color:var(--fg);border:3px solid var(--bd);border-radius:var(--r);box-shadow:0 10px 34px rgba(0,0,0,.5);overflow:hidden;position:relative}
  .mg-map{width:var(--w);height:var(--h);flex:none}.p-full .mg-map{width:auto;height:auto;flex:1}
  .mg-view{position:absolute;inset:0;overflow:hidden;background:#000}
  .mg-img{position:absolute;left:0;top:0;transform-origin:0 0;image-rendering:pixelated;will-change:transform;max-width:none}
  .mg-pin{position:absolute;transform:translate(-50%,-100%);font:800 18px/1 Rubik,sans-serif;color:#fff;text-shadow:0 2px 3px #000;white-space:nowrap;display:flex;flex-direction:column;align-items:center}
  .mg-pin i{display:block;width:22px;height:22px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:var(--pc);border:3px solid #fff;box-shadow:0 2px 6px #000;margin-top:4px}
  .mg-pin.pulse i::after{content:'';position:absolute;inset:-8px;border-radius:50%;border:3px solid var(--pc);animation:mg-pulse 1.4s ease-out infinite}
  .mg-pin.k-goal{--pc:#ffd23f}.mg-pin.k-here{--pc:#ff4f6b}.mg-pin.k-note{--pc:#4fb3ff}.mg-pin.k-danger{--pc:#ff8a00}
  @keyframes mg-pulse{from{opacity:.9;transform:scale(.6)}to{opacity:0;transform:scale(1.8)}}
  .mg-bar{position:absolute;left:0;right:0;bottom:0;display:flex;justify-content:space-between;gap:10px;padding:6px 12px;background:linear-gradient(transparent,rgba(0,0,0,.75));font-size:15px;font-weight:700}
  .mg-bar .cr{opacity:.7;font-weight:500;font-size:12px;align-self:flex-end}
  .mg-card{width:var(--w);box-sizing:border-box;padding:12px 14px;font-size:17px;line-height:1.35}
  .mg-card h3{margin:0 0 6px;font-size:19px;display:flex;gap:10px;align-items:center}.mg-card h3 img{width:44px;height:44px;border-radius:8px}
  .mg-card .d{opacity:.8;font-size:15px;margin-bottom:6px}.mg-card .t{white-space:pre-line;font-size:15px;max-height:12em;overflow:hidden}
  .mg-card .tag{font-size:11px;padding:2px 7px;border-radius:9px;background:var(--bd);color:#000;font-weight:800;text-transform:uppercase;margin-left:auto}
  .mg-steps ol{margin:0;padding-left:1.4em}.mg-steps li{margin:3px 0;opacity:.55;transition:opacity .3s}
  .mg-steps li.done{text-decoration:line-through;opacity:.4}.mg-steps li.cur{opacity:1;font-weight:800;color:var(--bd)}
  .mg-steps li.cur::marker{color:var(--bd)}
  .mg-steps .all{color:#5cff9d;font-weight:800;margin-top:6px}
  .mg-me{position:absolute;left:0;top:0;pointer-events:none;transition:opacity .8s;--mc:#ff4f6b;--ms:26px;z-index:2}
  .mg-me>*{position:absolute;transform:translate(-50%,-50%)}.mg-me.lost{opacity:.35}
  .mg-me i{display:block;width:var(--ms);height:var(--ms);border-radius:50%;box-sizing:border-box}
  .mg-me.dot i{background:var(--mc);border:3px solid #fff;box-shadow:0 0 0 2px rgba(0,0,0,.55),0 0 16px var(--mc)}
  .mg-me.ring i{border:4px solid var(--mc);box-shadow:0 0 0 2px rgba(0,0,0,.55),inset 0 0 0 2px rgba(0,0,0,.55)}
  .mg-me i::after,.mg-me .av::after,.mg-me .em::after{content:'';position:absolute;inset:-9px;border-radius:50%;border:3px solid var(--mc);animation:mg-pulse 1.4s ease-out infinite}
  .mg-me.lost i::after,.mg-me.lost .av::after,.mg-me.lost .em::after{animation:none;opacity:0}
  .mg-me .av{width:calc(var(--ms)*1.5);height:calc(var(--ms)*1.5)}.mg-me .av img{width:100%;height:100%;border-radius:50%;border:3px solid var(--mc);box-sizing:border-box;box-shadow:0 2px 8px #000;display:block}
  .mg-me .em{font-size:calc(var(--ms)*1.2);line-height:1;filter:drop-shadow(0 2px 3px #000)}
  .mg-me .bx{transform:none;border:3px solid var(--mc);border-radius:4px;box-shadow:0 0 0 2px rgba(0,0,0,.55),0 0 14px var(--mc);animation:mg-glow 1.4s ease-in-out infinite alternate}
  .mg-me.lost .bx{animation:none}@keyframes mg-glow{from{opacity:.55}to{opacity:1}}
  .mg-me .pn{transform:translate(-50%,-100%);display:flex;flex-direction:column;align-items:center;z-index:2;animation:mg-bob 1.1s ease-in-out infinite}
  .mg-me .pn b{font:800 calc(var(--ms)*.5)/1 Rubik,'Segoe UI',sans-serif;color:#fff;background:var(--mc);border:2px solid #fff;border-radius:99px;padding:.18em .55em;margin-bottom:2px;white-space:nowrap;box-shadow:0 0 0 2px rgba(0,0,0,.55),0 0 18px var(--mc);letter-spacing:.04em;text-shadow:0 1px 2px rgba(0,0,0,.5)}
  .mg-me .pn svg{width:calc(var(--ms)*1.25);height:calc(var(--ms)*1.6);filter:drop-shadow(0 0 2px #000) drop-shadow(0 0 10px var(--mc)) drop-shadow(0 4px 4px rgba(0,0,0,.6));overflow:visible}
  .mg-me .gr{width:calc(var(--ms)*1.6);height:calc(var(--ms)*.7);border-radius:50%;border:3px solid var(--mc);box-shadow:0 0 0 2px rgba(0,0,0,.5),0 0 14px var(--mc);animation:mg-ground 1.4s ease-out infinite}
  .mg-me.away .pn b::after{content:' ⚔️'}.mg-me.away .pn,.mg-me.away .gr,.mg-me.away i::after{animation:none}
  .mg-me.pin.lost{opacity:.65}.mg-me.pin.lost .pn{animation:none}.mg-me.pin.lost .gr{animation:none;opacity:.5}.mg-me.pin.lost .pn b::after{content:' ?'}
  @keyframes mg-bob{0%,100%{margin-top:0}50%{margin-top:calc(var(--ms)*-.35)}}
  @keyframes mg-ground{0%{transform:translate(-50%,-50%) scale(.6);opacity:1}100%{transform:translate(-50%,-50%) scale(1.8);opacity:0}}
  .mg-spot{position:absolute;inset:0;pointer-events:none;z-index:1;transition:background .6s}
  .mg-trail{position:absolute;inset:0;pointer-events:none}.mg-trail i{position:absolute;width:9px;height:9px;margin:-4.5px 0 0 -4.5px;border-radius:50%;background:var(--mc,#ff4f6b);border:1px solid rgba(0,0,0,.6)}
  .mg-bar .sk{font-weight:600;font-size:13px;opacity:.85;animation:mg-glow 1s ease-in-out infinite alternate}`;
  document.head.appendChild(css);
  const THEMES = { dark: ['rgba(14,14,28,.92)', '#fff'], light: ['rgba(250,250,255,.95)', '#111'], retro: ['#10102a', '#c8ffd0'], glass: ['rgba(20,24,40,.55)', '#fff'] };
  const root = document.createElement('div'); (document.getElementById('root') || document.body).appendChild(root);
  let S = null, lastMap = '', img = null, panRaf = 0, panT0 = 0, nat = { w: 0, h: 0 };
  let lostSince = 0, lostHid = false; // hidden because you can't be found (see lostCheck)

  function frame(st) {
    const o = st.settings || {}, th = THEMES[o.theme] || THEMES.dark;
    root.className = `mg p-${o.position || 'right'} a-${o.anim || 'slide'}${st.visible && !lostHid ? '' : ' hide'}`;
    root.style.cssText = `--w:${o.position === 'full' ? 'auto' : (+o.width || 42) + 'vw'};--h:${(+o.height || 70) * (o.guideCard !== false && st.guide || st.steps ? .62 : 1)}vh;--bg:${th[0]};--fg:${th[1]};--bd:${o.border || '#8a6bff'};--r:${+o.radius >= 0 ? +o.radius : 16}px`;
  }
  function render(st) {
    S = st; frame(st);
    const o = st.settings || {};
    // the map box (kept between updates so the picture doesn't reload)
    let box = root.querySelector('.mg-map');
    if (st.map) {
      if (!box) { box = document.createElement('div'); box.className = 'mg-box mg-map'; box.innerHTML = '<div class="mg-view"><img class="mg-img" alt=""><div class="mg-trail"></div><div class="mg-pins"></div><div class="mg-me"></div></div><div class="mg-bar"><span class="lb"></span><span class="sk"></span><span class="cr"></span></div>'; root.prepend(box); img = box.querySelector('img'); img.onload = () => { nat = { w: img.naturalWidth, h: img.naturalHeight }; place(); }; }
      if (lastMap !== st.map.src) { lastMap = st.map.src; nat = { w: 0, h: 0 }; img.src = st.map.src; panT0 = performance.now(); }
      box.querySelector('.lb').textContent = o.showLabel !== false ? st.map.label || '' : '';
      box.querySelector('.cr').textContent = o.showCredit !== false ? st.map.credit || '' : '';
      if (st.here) H = st.here;
      seeking(); place();
    } else if (box) { box.remove(); lastMap = ''; img = null; }
    // guide card
    let g = root.querySelector('.mg-guide');
    if (st.guide && o.guideCard !== false) {
      if (!g) { g = document.createElement('div'); g.className = 'mg-box mg-card mg-guide'; root.appendChild(g); }
      const G = st.guide;
      g.innerHTML = `<h3>${G.badge ? `<img src="${esc(G.badge)}">` : ''}<span>${esc(G.title)}</span>${/missable/i.test(G.type) ? '<span class="tag">missable</span>' : ''}</h3><div class="d">${esc(G.description)}</div>${G.text ? `<div class="t">${esc(G.text)}</div>` : ''}`;
    } else if (g) g.remove();
    // steps
    let s = root.querySelector('.mg-steps');
    if (st.steps && o.stepsCard !== false) {
      if (!s) { s = document.createElement('div'); s.className = 'mg-box mg-card mg-steps'; root.appendChild(s); }
      const L = st.steps;
      s.innerHTML = `<h3>🧭 ${esc(L.title)}</h3><ol>${L.list.map((x, i) => `<li class="${i < L.cur ? 'done' : i === L.cur ? 'cur' : ''}">${esc(x)}</li>`).join('')}</ol>${L.cur >= L.list.length ? '<div class="all">✅ All done!</div>' : ''}`;
    } else if (s) s.remove();
    if (window.MapTarget) MapTarget.render(st); // ⚠️ missable alarm card (map-target-ui.js)
    cancelAnimationFrame(panRaf); if (st.map && st.visible) panRaf = requestAnimationFrame(tick);
  }
  // Fit the picture into the box, then zoom / pan around the view centre (x, y in % of the picture).
  function place(t) {
    if (!img || !nat.w || !S) return;
    const box = img.parentElement, W = box.clientWidth, H = box.clientHeight, o = S.settings || {}, v = S.view || { x: 50, y: 50, zoom: 1 };
    const fit = Math.min(W / nat.w, H / nat.h), z = fit * Math.max(1, +v.zoom || 1);
    let cx = (+v.x || 50) / 100 * nat.w, cy = (+v.y || 50) / 100 * nat.h;
    let zz = z;
    // 📍 Keep the player in view: the camera glides to the marker, close enough to see a few screens around it.
    const me = mine(), L = (o.here || {});
    if (me && L.follow !== false) {
      const sw = me.rect && me.rect.w ? me.rect.w / 100 * nat.w : nat.w / 10;
      const want = { x: me.x / 100 * nat.w, y: me.y / 100 * nat.h, z: Math.min(fit * 12, Math.max(z, W / (sw * Math.max(1.2, +L.screens || 4)))) };
      if (!cam || cam.map !== lastMap) cam = Object.assign({ map: lastMap }, want);
      else if (t != null) { const k = Math.min(1, ((t - (cam.t || t)) || 16) / 450); for (const q of ['x', 'y', 'z']) cam[q] += (want[q] - cam[q]) * k; }
      if (t != null) cam.t = t;
      cx = cam.x; cy = cam.y; zz = cam.z;
    } else cam = null;
    // Slow pan across a big map that's shown whole (no zoom and no pins chosen): a gentle tour, zoomed in a little.
    if (!cam && o.autoPan !== false && (+v.zoom || 1) <= 1 && !(S.pins || []).length && t != null) {
      const ratio = Math.max(nat.w / nat.h, nat.h / nat.w);
      if (ratio > 1.6 || nat.w * fit < W * .6 || nat.h * fit < H * .6 || Math.max(nat.w, nat.h) > 3000) {
        zz = Math.max(W / nat.w, H / nat.h, fit * 1.8); // fill the box (a bit closer on big square maps), then glide across it
        const per = Math.max(8, +o.panSec || 30) * 1000, p = ((t - panT0) % (per * 2)) / per, k = p < 1 ? p : 2 - p, e = k * k * (3 - 2 * k);
        const halfW = W / 2 / zz, halfH = H / 2 / zz;
        cx = nat.w > W / zz ? halfW + e * (nat.w - 2 * halfW) : nat.w / 2;
        cy = nat.h > H / zz ? halfH + e * (nat.h - 2 * halfH) : nat.h / 2;
      }
    }
    let tx = W / 2 - cx * zz, ty = H / 2 - cy * zz;
    const sw = nat.w * zz, sh = nat.h * zz;
    tx = sw <= W ? (W - sw) / 2 : Math.min(0, Math.max(W - sw, tx)); ty = sh <= H ? (H - sh) / 2 : Math.min(0, Math.max(H - sh, ty));
    img.style.transform = `translate(${tx}px,${ty}px) scale(${zz})`;
    drawMe(box, tx, ty, sw, sh, o);
    if (window.MapHeat) MapHeat.draw(box, tx, ty, sw, sh, S); // 💀🏆 deaths & unlocks on the map (map-heat-ui.js)
    if (window.MapTarget) MapTarget.draw(box, tx, ty, sw, sh, S, mine()); // 🎯 the target pin, ➰ the way there (map-target-ui.js)
    const pins = box.querySelector('.mg-pins');
    pins.innerHTML = (S.pins || []).map(p => `<div class="mg-pin k-${esc(p.kind || 'here')} ${o.pinStyle === 'pulse' ? 'pulse' : ''}" style="left:${tx + p.x / 100 * sw}px;top:${ty + p.y / 100 * sh}px">${p.label ? `<span>${esc(p.label)}</span>` : ''}<i></i></div>`).join('');
  }
  // ---------------------------------------------------------------- 📍 you are here
  let H = null, cam = null, finder = null, busy = false, loopT = null, trailKey = '';
  let inFrame = false; try { inFrame = window.top !== window; } catch (e) { inFrame = true; }
  const ID = Math.random().toString(36).slice(2), WHO = inFrame ? 'preview' : 'overlay'; // OBS's overlay goes before the app's preview
  const mine = () => H && S && S.map && H.map === S.map.url && H.x != null && (S.settings || {}).here && S.settings.here.enabled ? H : null;
  let glide = null;
  function drawMe(box, tx, ty, sw, sh, o) {
    const el = box.querySelector('.mg-me'), tr = box.querySelector('.mg-trail'), me = mine(), L = o.here || {};
    let spot = el.parentNode && el.parentNode.querySelector('.mg-spot');
    if (!spot && el.parentNode) { spot = document.createElement('div'); spot.className = 'mg-spot'; el.parentNode.insertBefore(spot, el); }
    if (!me) { el.innerHTML = ''; el.dataset.k = ''; tr.innerHTML = ''; trailKey = ''; if (spot) spot.style.background = 'none'; return; }
    const kind = ['pin', 'dot', 'ring', 'avatar', 'emoji', 'box'].includes(L.marker) ? (L.marker === 'avatar' && !me.avatar ? 'pin' : L.marker) : 'pin';
    el.className = 'mg-me ' + kind + (me.lost ? ' lost' : '') + (me.away ? ' away' : ''); el.style.setProperty('--mc', L.color || '#ff4f6b'); el.style.setProperty('--ms', Math.max(10, Math.min(90, +L.size || 40)) + 'px');
    const label = String(L.label == null ? 'YOU' : L.label).replace(/\{name\}/g, ((S && S.objective && S.objective.user) || '')).slice(0, 24);
    const k = kind + '|' + (kind === 'avatar' ? me.avatar : kind === 'emoji' ? L.emoji : kind === 'pin' ? label : '');
    const PIN = '<svg viewBox="0 0 24 32"><path d="M12 1C6 1 1.5 5.6 1.5 11.4 1.5 19.3 12 31 12 31s10.5-11.7 10.5-19.6C22.5 5.6 18 1 12 1z" fill="var(--mc)" stroke="#fff" stroke-width="2"/><circle cx="12" cy="11.5" r="4.2" fill="#fff"/></svg>';
    if (el.dataset.k !== k) { el.dataset.k = k; el.innerHTML = kind === 'pin' ? `<span class="gr"></span><span class="pn">${label ? `<b>${esc(label)}</b>` : ''}${PIN}</span>` : kind === 'avatar' ? `<span class="av"><img src="${esc(me.avatar)}" alt=""></span>` : kind === 'emoji' ? `<span class="em">${esc(L.emoji || '🎮')}</span>` : kind === 'box' ? '<span class="bx"></span>' : '<i></i>'; }
    const c = el.firstElementChild, X = p => tx + p / 100 * sw, Y = p => ty + p / 100 * sh;
    if (kind === 'box' && me.rect) Object.assign(c.style, { left: X(me.rect.x) + 'px', top: Y(me.rect.y) + 'px', width: me.rect.w / 100 * sw + 'px', height: me.rect.h / 100 * sh + 'px' });
    else { // 🧈 glides to each new reading (no hopping a few pixels back and forth); a real jump snaps straight there
      const now = performance.now(), G = glide;
      if (!G || G.map !== (S.map && S.map.url) || Math.hypot(me.x - G.x, me.y - G.y) > 12 || now - G.t > 1500) glide = { x: me.x, y: me.y, t: now, map: S.map && S.map.url };
      else { const k = 1 - Math.exp(-(now - G.t) / 220); G.x += (me.x - G.x) * k; G.y += (me.y - G.y) * k; G.t = now; }
      for (const ch of el.children) Object.assign(ch.style, { left: X(glide.x) + 'px', top: Y(glide.y) + 'px' });
    }
    if (spot) { // 🔦 spotlight: the rest of the map dimmed around you
      const r = Math.max(60, me.rect ? Math.max(me.rect.w / 100 * sw, me.rect.h / 100 * sh) * 0.75 : 110);
      spot.style.background = L.spotlight ? `radial-gradient(circle at ${X(me.x)}px ${Y(me.y)}px, transparent ${r}px, rgba(0,0,0,${me.lost ? .3 : .55}) ${r * 1.9}px)` : 'none';
    }
    const T = L.trail !== false ? (me.trail || []).slice(0, -1) : [], tk = JSON.stringify([T, Math.round(tx), Math.round(ty), Math.round(sw), L.color]);
    if (tk !== trailKey) { trailKey = tk; tr.style.setProperty('--mc', L.color || '#ff4f6b'); tr.innerHTML = T.map((p, i) => `<i style="left:${X(p.x)}px;top:${Y(p.y)}px;opacity:${(0.15 + 0.6 * (i + 1) / T.length).toFixed(2)}"></i>`).join(''); }
  }
  function seeking() { // "📍 searching…" while the player isn't found (if wanted)
    const sk = root.querySelector('.mg-bar .sk'); if (!sk) return;
    const L = (S && S.settings && S.settings.here) || {};
    sk.textContent = L.enabled && L.searching !== false && S.visible && (!H || H.map !== (S.map || {}).url || H.lost) ? (H && H.x != null && H.map === (S.map || {}).url ? '📍 looking for you…' : '📍 searching…') : '';
  }
  async function look() {
    clearTimeout(loopT); const L = (S && S.settings && S.settings.here) || {};
    loopT = setTimeout(look, window.MapLocate && MapLocate.delay ? MapLocate.delay(L) : Math.max(1, +L.every || 3) * 1000); // quicker while following you room to room
    if (busy || !L.enabled || !S || !window.MapLocate || document.hidden) return;
    if (!S.map || !S.visible) { if (!S.map && L.scanMaps !== false) return noMapYet(L); return; } // no map yet: find which one
    busy = true;
    try {
      const f = await (await fetch(`/api/map/frame?who=${WHO}&id=${ID}`)).json();
      if (f.skip || !f.img) { if (f.error) console.warn('📍 ' + f.error); return; }
      if (!S.map || f.map !== S.map.url) return;
      if (!finder) finder = new MapLocate.Client('/js/map-locate.js');
      const lo = { console: f.console, nativeW: L.nativeW, nativeH: L.nativeH, ignoreTop: (+L.ignoreTop || 0) / 100, ignoreBottom: (+L.ignoreBottom || 0) / 100, minConf: L.minConf, area: L.area || 'auto', areaL: L.areaL, areaR: L.areaR, areaT: L.areaT, areaB: L.areaB };
      try { await finder.setMap(S.map.src); } catch (e) { finder.misses = 99; await finder.tryOtherMaps(f, lo, S.map.src, L); throw e; } // this map won't load: try the others
      if (S.aiMaps && S.aiMaps.length) finder.aiMaps = { urls: S.aiMaps, at: S.aiMapsAt || Date.now() }; // the AI's guesses, checked first when lost
      if (finder.warmFor !== S.map.gameId) { // once per game: get all its maps ready for the “which map am I on?” check, in idle time
        finder.warmFor = S.map.gameId;
        fetch('/api/map/maps', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then(x => x.json()).then(j => finder.prewarm(j.maps || [])).catch(() => {});
      }
      const r = await finder.find(f.img, { console: f.console, nativeW: L.nativeW, nativeH: L.nativeH, ignoreTop: (+L.ignoreTop || 0) / 100, ignoreBottom: (+L.ignoreBottom || 0) / 100, minConf: L.minConf, area: L.area || 'auto', areaL: L.areaL, areaR: L.areaR, areaT: L.areaT, areaB: L.areaB, last: (H && H.map === f.map && H.hint) || f.hint, sprite: L.sprite, look: f.look, away: f.away, battle: f.battle, awayOff: L.battle === false, fast: f.fast, tiebreak: f.tiebreak });
      await fetch('/api/map/here', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ map: f.map }, r)) });
      if (r.ok) finder.found(); else if (!r.away) { finder.hurry(); await finder.tryOtherMaps(f, lo, S.map.src, L); } // (⚔️ in a battle / a menu: you're still where you were) // lost: look a bit more often until found
    } catch (e) { console.warn('📍 ' + e.message); } finally { busy = false; }
  }
  // No map on screen yet (a new game, Rich Presence names no place): check the picture against all the game's maps.
  async function noMapYet(L) {
    busy = true;
    try {
      const f = await (await fetch(`/api/map/frame?who=${WHO}&id=${ID}`)).json();
      if (f.skip || !f.img || (S && S.map)) return;
      if (!finder) finder = new MapLocate.Client('/js/map-locate.js');
      finder.misses = 99;
      await finder.tryOtherMaps(f, { console: f.console, nativeW: L.nativeW, nativeH: L.nativeH, ignoreTop: (+L.ignoreTop || 0) / 100, ignoreBottom: (+L.ignoreBottom || 0) / 100, minConf: L.minConf, area: L.area || 'auto', areaL: L.areaL, areaR: L.areaR, areaT: L.areaT, areaB: L.areaB }, '', L);
    } catch (e) { console.warn('📍 ' + e.message); } finally { busy = false; }
  }
  setTimeout(look, 1500);

  function tick(t) { place(t); if (S && S.visible && S.map) panRaf = requestAnimationFrame(tick); }
  addEventListener('resize', () => place());
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S && S.visible) { cancelAnimationFrame(panRaf); panRaf = requestAnimationFrame(tick); } });

  fetch('/api/map').then(r => r.json()).then(st => { if (!S) render(st); }).catch(() => {});
  if (typeof Live === 'function') {
    const es = Live('/events?page=map');
    es.addEventListener('map', e => { try { render(JSON.parse(e.data)); } catch (er) { console.error(er); } });
    es.addEventListener('map-here', e => { try { H = JSON.parse(e.data); seeking(); place(); } catch (er) { console.error(er); } });
  }
  // Can't find you on any map for a while: slide the map away (it keeps looking) and bring it back once you're found.
  const POPOUT = /[?&]popout=1/.test(location.search);
  function lostCheck() {
    const L = (S && S.settings && S.settings.here) || {};
    const on = L.enabled && L.hideLost !== false && !POPOUT && S && S.visible;
    const found = !!(S && S.map && H && H.map === S.map.url && !H.lost && H.x != null && Date.now() - (H.at || 0) < 30000);
    if (!on || found) lostSince = 0; else if (!lostSince) lostSince = Date.now();
    const hide = !!(on && lostSince && Date.now() - lostSince > Math.max(3, +L.hideAfter || 10) * 1000);
    if (hide !== lostHid) { lostHid = hide; root.classList.toggle('hide', hide || !(S && S.visible)); }
  }
  setInterval(lostCheck, 500);
  window.cheevoMap = { state: () => S, here: () => H, look, lostHidden: () => lostHid };
})();
