// /overlay/map — 🗺️ Map & guide: the map you asked for (zoom, slow pan, pins), the guide card for an achievement and
// a step-by-step checklist. The app keeps the state (guide.js) and sends all of it on every change; this page draws it.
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
  .mg.p-top{left:0;right:0;top:3%;align-items:center}.mg.p-full{inset:0;align-items:stretch;justify-content:stretch;padding:2%}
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
  .mg-steps .all{color:#5cff9d;font-weight:800;margin-top:6px}`;
  document.head.appendChild(css);
  const THEMES = { dark: ['rgba(14,14,28,.92)', '#fff'], light: ['rgba(250,250,255,.95)', '#111'], retro: ['#10102a', '#c8ffd0'], glass: ['rgba(20,24,40,.55)', '#fff'] };
  const root = document.createElement('div'); (document.getElementById('root') || document.body).appendChild(root);
  let S = null, lastMap = '', img = null, panRaf = 0, panT0 = 0, nat = { w: 0, h: 0 };

  function frame(st) {
    const o = st.settings || {}, th = THEMES[o.theme] || THEMES.dark;
    root.className = `mg p-${o.position || 'right'} a-${o.anim || 'slide'}${st.visible ? '' : ' hide'}`;
    root.style.cssText = `--w:${o.position === 'full' ? 'auto' : (+o.width || 42) + 'vw'};--h:${(+o.height || 70) * (o.guideCard !== false && st.guide || st.steps ? .62 : 1)}vh;--bg:${th[0]};--fg:${th[1]};--bd:${o.border || '#8a6bff'};--r:${+o.radius >= 0 ? +o.radius : 16}px`;
  }
  function render(st) {
    S = st; frame(st);
    const o = st.settings || {};
    // the map box (kept between updates so the picture doesn't reload)
    let box = root.querySelector('.mg-map');
    if (st.map) {
      if (!box) { box = document.createElement('div'); box.className = 'mg-box mg-map'; box.innerHTML = '<div class="mg-view"><img class="mg-img" alt=""><div class="mg-pins"></div></div><div class="mg-bar"><span class="lb"></span><span class="cr"></span></div>'; root.prepend(box); img = box.querySelector('img'); img.onload = () => { nat = { w: img.naturalWidth, h: img.naturalHeight }; place(); }; }
      if (lastMap !== st.map.src) { lastMap = st.map.src; nat = { w: 0, h: 0 }; img.src = st.map.src; panT0 = performance.now(); }
      box.querySelector('.lb').textContent = o.showLabel !== false ? st.map.label || '' : '';
      box.querySelector('.cr').textContent = o.showCredit !== false ? st.map.credit || '' : '';
      place();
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
    cancelAnimationFrame(panRaf); if (st.map && st.visible) panRaf = requestAnimationFrame(tick);
  }
  // Fit the picture into the box, then zoom / pan around the view centre (x, y in % of the picture).
  function place(t) {
    if (!img || !nat.w || !S) return;
    const box = img.parentElement, W = box.clientWidth, H = box.clientHeight, o = S.settings || {}, v = S.view || { x: 50, y: 50, zoom: 1 };
    const fit = Math.min(W / nat.w, H / nat.h), z = fit * Math.max(1, +v.zoom || 1);
    let cx = (+v.x || 50) / 100 * nat.w, cy = (+v.y || 50) / 100 * nat.h;
    // Slow pan across a big map that's shown whole (no zoom and no pins chosen): a gentle tour, zoomed in a little.
    let zz = z;
    if (o.autoPan !== false && (+v.zoom || 1) <= 1 && !(S.pins || []).length && t != null) {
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
    const pins = box.querySelector('.mg-pins');
    pins.innerHTML = (S.pins || []).map(p => `<div class="mg-pin k-${esc(p.kind || 'here')} ${o.pinStyle === 'pulse' ? 'pulse' : ''}" style="left:${tx + p.x / 100 * sw}px;top:${ty + p.y / 100 * sh}px">${p.label ? `<span>${esc(p.label)}</span>` : ''}<i></i></div>`).join('');
  }
  function tick(t) { place(t); if (S && S.visible && S.map) panRaf = requestAnimationFrame(tick); }
  addEventListener('resize', () => place());
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S && S.visible) { cancelAnimationFrame(panRaf); panRaf = requestAnimationFrame(tick); } });

  fetch('/api/map').then(r => r.json()).then(st => { if (!S) render(st); }).catch(() => {});
  if (typeof Live === 'function') Live('/events?page=map').addEventListener('map', e => { try { render(JSON.parse(e.data)); } catch (er) { console.error(er); } });
  window.cheevoMap = { state: () => S };
})();
