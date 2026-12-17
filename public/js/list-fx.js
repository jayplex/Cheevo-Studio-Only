// Cheevo Studio — unlock animations for the achievement list overlay.
// A new unlock plays a motion on its badge (pop, flip, spin…), an effect around it (burst, confetti, fireworks…),
// optional floating text ("+25") and an optional sound. Every part is chosen separately in the Overlays tab.
(function (root) {
  'use strict';
  const MOTIONS = [['none', 'None'], ['pop', 'Pop'], ['flip', 'Card flip'], ['spin', 'Spin'], ['bounce', 'Bounce'], ['shake', 'Shake'], ['jelly', 'Jelly wobble'], ['heartbeat', 'Heartbeat'],
    ['stamp', 'Stamp (slams down)'], ['pixel', 'Pixel reveal'], ['colorize', 'Colour wipe'], ['zoom', 'Zoom to centre and back'], ['drop', 'Drop in'], ['tada', 'Ta-da'], ['glitch', 'Glitch']];
  const EFFECTS = [['none', 'None'], ['burst', 'Burst'], ['ring', 'Shockwave ring'], ['sparkle', 'Sparkles'], ['confetti', 'Confetti'], ['fireworks', 'Fireworks'], ['shine', 'Shine sweep'],
    ['glow', 'Glow pulse'], ['rainbow', 'Rainbow'], ['spotlight', 'Spotlight'], ['coins', 'Coin shower'], ['pixels', 'Pixel explosion'], ['stars', 'Star ring'], ['lightning', 'Electric'], ['hearts', 'Hearts']];
  // How a badge travels when unlocking it moves it to another place in the list (e.g. "unlocked first" sorting).
  const MOVES = [['fly', 'Fly over in an arc'], ['slide', 'Slide into place'], ['hop', 'Hop along'], ['warp', 'Warp (vanish & reappear)'], ['zip', 'Zip with a trail'],
    ['rise', 'Float up & drop in'], ['spiral', 'Spiral'], ['bubble', 'Bubble float'], ['none', 'Jump straight there']];
  const HIGHLIGHTS = [['outline', 'Outline'], ['glow', 'Glow'], ['pulse', 'Pulsing glow'], ['bounce', 'Gentle bob'], ['none', 'None']];
  let layer = null;
  function fxLayer() {
    if (layer && layer.isConnected) return layer;
    layer = document.createElement('div'); layer.className = 'lfx-layer';
    layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:50;overflow:hidden';
    document.body.appendChild(layer);
    if (!document.getElementById('lfx-css')) {
      const s = document.createElement('style'); s.id = 'lfx-css';
      s.textContent = `.lfx-p{position:absolute;left:0;top:0;will-change:transform,opacity}
.lfx-text{position:absolute;font-weight:900;white-space:nowrap;text-shadow:0 2px 0 #000,0 0 8px rgba(0,0,0,.8);transform:translate(-50%,-50%)}
.ov .grid img.just{position:relative;z-index:2}
.ov.hl-outline .grid img.just{outline:3px solid var(--lfx-col);outline-offset:1px}
.ov.hl-glow .grid img.just{box-shadow:0 0 0 2px var(--lfx-col),0 0 16px 4px var(--lfx-col)}
.ov.hl-pulse .grid img.just{animation:lfx-pulse 1.2s ease-in-out infinite}
.ov.hl-bounce .grid img.just{animation:lfx-bob 1s ease-in-out infinite}
@keyframes lfx-pulse{0%,100%{box-shadow:0 0 0 2px var(--lfx-col),0 0 6px 1px var(--lfx-col)}50%{box-shadow:0 0 0 3px var(--lfx-col),0 0 22px 8px var(--lfx-col)}}
@keyframes lfx-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}`;
      document.head.appendChild(s);
    }
    return layer;
  }
  const rand = (a, b) => a + Math.random() * (b - a);
  const palette = o => (String(o.unlockColors || '').split(/[\s,]+/).filter(x => /^#|rgb|hsl/.test(x)).length ? String(o.unlockColors).split(/[\s,]+/).filter(Boolean) : [o.color1, '#ffffff', '#ffe066', '#4dd4ff', '#ff7ad9', '#7dff7d']);
  function part(html, css) { const d = document.createElement('div'); d.className = 'lfx-p'; d.innerHTML = html || ''; if (css) d.style.cssText += css; fxLayer().appendChild(d); return d; }
  const done = (anim, el) => { anim.onfinish = () => el.remove(); anim.oncancel = () => el.remove(); };

  // ---------------------------------------------------------------- badge motions
  function motion(img, kind, ms) {
    const K = {
      pop: [[{ transform: 'scale(.2)' }, { transform: 'scale(1.6)', offset: .45 }, { transform: 'scale(.9)', offset: .7 }, { transform: 'scale(1)' }], 'ease-out'],
      flip: [[{ transform: 'perspective(400px) rotateY(0)', filter: 'grayscale(1) brightness(.6)' }, { transform: 'perspective(400px) rotateY(90deg) scale(1.3)', filter: 'grayscale(1) brightness(.6)', offset: .45 }, { transform: 'perspective(400px) rotateY(270deg) scale(1.3)', filter: 'none', offset: .55 }, { transform: 'perspective(400px) rotateY(360deg)', filter: 'none' }], 'ease-in-out'],
      spin: [[{ transform: 'rotate(0) scale(.4)' }, { transform: 'rotate(540deg) scale(1.5)', offset: .7 }, { transform: 'rotate(720deg) scale(1)' }], 'ease-out'],
      bounce: [[{ transform: 'translateY(0)' }, { transform: 'translateY(-60%) scale(1.15)', offset: .25 }, { transform: 'translateY(0)', offset: .45 }, { transform: 'translateY(-30%)', offset: .6 }, { transform: 'translateY(0)', offset: .75 }, { transform: 'translateY(-10%)', offset: .87 }, { transform: 'translateY(0)' }], 'ease-in-out'],
      shake: [[0, -18, 18, -15, 15, -10, 10, -5, 5, 0].map(x => ({ transform: `translateX(${x}px) rotate(${x / 1.5}deg) scale(1.15)` })), 'linear'],
      jelly: [[{ transform: 'scale(1,1)' }, { transform: 'scale(1.35,.7)', offset: .2 }, { transform: 'scale(.75,1.3)', offset: .4 }, { transform: 'scale(1.18,.86)', offset: .6 }, { transform: 'scale(.94,1.06)', offset: .8 }, { transform: 'scale(1,1)' }], 'ease-out'],
      heartbeat: [[{ transform: 'scale(1)' }, { transform: 'scale(1.4)', offset: .14 }, { transform: 'scale(1)', offset: .28 }, { transform: 'scale(1.4)', offset: .42 }, { transform: 'scale(1)', offset: .7 }, { transform: 'scale(1)' }], 'ease-in-out'],
      stamp: [[{ transform: 'scale(3.2) rotate(-12deg)', opacity: 0 }, { transform: 'scale(1) rotate(0)', opacity: 1, offset: .35 }, { transform: 'scale(1.12)', offset: .45 }, { transform: 'scale(1)' }], 'cubic-bezier(.5,0,.75,0)'],
      pixel: [[{ transform: 'scale(.15)', filter: 'blur(3px) grayscale(1)', imageRendering: 'pixelated' }, { transform: 'scale(1.2)', filter: 'blur(1px) grayscale(.5)', offset: .7 }, { transform: 'scale(1)', filter: 'none' }], 'steps(7)'],
      colorize: [[{ filter: 'grayscale(1) brightness(.5)', clipPath: 'inset(0 0 0 0)' }, { filter: 'grayscale(1) brightness(1.6)', offset: .4 }, { filter: 'grayscale(0) brightness(1)' }], 'ease-in'],
      drop: [[{ transform: 'translateY(-300%) scale(1.2)', opacity: 0 }, { transform: 'translateY(0) scale(1.2)', opacity: 1, offset: .5 }, { transform: 'translateY(-15%) scale(1)', offset: .7 }, { transform: 'translateY(0)' }], 'ease-in'],
      tada: [[{ transform: 'scale(1)' }, { transform: 'scale(.9) rotate(-4deg)', offset: .1 }, { transform: 'scale(1.3) rotate(4deg)', offset: .3 }, { transform: 'scale(1.3) rotate(-4deg)', offset: .5 }, { transform: 'scale(1.3) rotate(4deg)', offset: .7 }, { transform: 'scale(1)' }], 'ease-in-out'],
      glitch: [[{ transform: 'translate(0)', filter: 'none' }, { transform: 'translate(-4px,2px)', filter: 'hue-rotate(90deg) saturate(3)', offset: .15 }, { transform: 'translate(4px,-2px)', filter: 'invert(1)', offset: .3 }, { transform: 'translate(-2px,0)', filter: 'hue-rotate(-90deg)', offset: .45 }, { transform: 'translate(2px,1px)', filter: 'none', offset: .6 }, { transform: 'translate(0)', filter: 'none' }], 'steps(1,end)']
    };
    if (kind === 'zoom') return zoom(img, ms);
    const k = K[kind]; if (!k) return;
    try { img.animate(k[0], { duration: ms, easing: k[1] }); } catch (e) { /* old browser */ }
  }
  // A copy of the badge flies to the middle of the overlay, grows, then returns to its place.
  function zoom(img, ms) {
    const r = img.getBoundingClientRect(), W = innerWidth, H = innerHeight;
    const big = Math.min(W, H) * 0.5 / Math.max(r.width, 1);
    const c = part(`<img src="${img.src}" style="width:${r.width}px;height:${r.height}px;display:block;border-radius:6px;box-shadow:0 10px 40px rgba(0,0,0,.6)">`, `left:${r.left}px;top:${r.top}px`);
    const dx = W / 2 - r.left - r.width / 2, dy = H / 2 - r.top - r.height / 2;
    const a = c.animate([{ transform: 'translate(0,0) scale(1)' }, { transform: `translate(${dx}px,${dy}px) scale(${big})`, offset: .3 }, { transform: `translate(${dx}px,${dy}px) scale(${big * 1.05})`, offset: .7 }, { transform: 'translate(0,0) scale(1)' }], { duration: ms * 1.6, easing: 'ease-in-out' });
    done(a, c);
  }

  // ---------------------------------------------------------------- effects around the badge
  function effect(img, kind, o, ms, rect) {
    const r = rect || img.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, size = Math.max(r.width, 40) * 1.5 * (+o.unlockSize || 1);
    const cols = palette(o), n = Math.max(4, Math.min(200, +o.particleCount || 24)), col = () => cols[Math.floor(Math.random() * cols.length)];
    const fly = (html, css, from, to, dur, easing) => { const p = part(html, css); const a = p.animate([from, to], { duration: dur, easing: easing || 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' }); done(a, p); return p; };
    const at = (x, y, extra) => `translate(${x}px,${y}px) ${extra || ''}`;
    switch (kind) {
      case 'burst': case 'pixels': case 'stars': case 'hearts':
        for (let i = 0; i < n; i++) {
          const ang = (i / n) * Math.PI * 2 + rand(-.2, .2), dist = size * rand(.9, 2), c = col();
          const glyph = kind === 'stars' ? `<span style="display:block;font-size:${size * .42}px;line-height:1;color:${c};text-shadow:0 0 6px ${c};transform:translate(-50%,-50%)">★</span>` : kind === 'hearts' ? `<span style="display:block;font-size:${size * .4}px;line-height:1;color:${c};text-shadow:0 0 6px ${c};transform:translate(-50%,-50%)">♥</span>` : '';
          const sz = kind === 'pixels' ? size * .16 : size * .13;
          const css = glyph ? '' : `width:${sz}px;height:${sz}px;margin:${-sz / 2}px 0 0 ${-sz / 2}px;background:${c};border-radius:${kind === 'pixels' ? 0 : 50}%;box-shadow:0 0 ${sz}px ${c}`;
          fly(glyph, css, { transform: at(cx, cy, 'scale(.6)'), opacity: 1 }, { transform: at(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist, `scale(${kind === 'pixels' ? 1 : .5}) rotate(${rand(-180, 180)}deg)`), opacity: 0 }, ms * rand(1, 1.5), kind === 'pixels' ? 'steps(8)' : undefined);
        }
        break;
      case 'ring':
        for (let i = 0; i < 2; i++) setTimeout(() => fly('', `width:${size}px;height:${size}px;margin:${-size / 2}px 0 0 ${-size / 2}px;border:${Math.max(2, size * .06)}px solid ${col()};border-radius:50%`, { transform: at(cx, cy, 'scale(.4)'), opacity: 1 }, { transform: at(cx, cy, 'scale(3)'), opacity: 0 }, ms * .8, 'ease-out'), i * 180);
        break;
      case 'sparkle':
        for (let i = 0; i < Math.round(n / 2); i++) {
          const x = cx + rand(-size, size), y = cy + rand(-size, size), d = rand(0, ms * .6);
          setTimeout(() => fly(`<span style="display:block;font-size:${size * rand(.35, .6)}px;line-height:1;color:${col()};text-shadow:0 0 8px currentColor;transform:translate(-50%,-50%)">✦</span>`, '', { transform: at(x, y, 'scale(0) rotate(0)'), opacity: 1 }, { transform: at(x, y, 'scale(1.3) rotate(180deg)'), opacity: 0, offset: 1 }, ms * .8, 'ease-out'), d);
        }
        break;
      case 'confetti': case 'coins':
        for (let i = 0; i < n; i++) {
          const x0 = cx + rand(-size * .3, size * .3), y1 = innerHeight + 30, x1 = x0 + rand(-size * 2, size * 2), up = cy - rand(size, size * 2.5);
          const html = kind === 'coins' ? `<span style="display:block;width:${size * .22}px;height:${size * .22}px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#fff7b0,#ffcc00 45%,#b88400);box-shadow:inset 0 0 0 2px #8a6200"></span>` : '';
          const css = kind === 'coins' ? '' : `width:${size * .1}px;height:${size * .16}px;background:${col()}`;
          const p = part(html, css);
          const a = p.animate([{ transform: at(x0, cy, 'rotate(0)'), opacity: 1 }, { transform: at((x0 + x1) / 2, up, `rotate(${rand(180, 540)}deg)`), opacity: 1, offset: .3 }, { transform: at(x1, y1, `rotate(${rand(540, 1080)}deg)`), opacity: .9 }], { duration: ms * rand(1.4, 2.2), easing: 'cubic-bezier(.3,.6,.5,1)', delay: rand(0, 200), fill: 'backwards' }); // backwards: not parked in the top-left corner while it waits
          done(a, p);
        }
        break;
      case 'fireworks':
        for (let b = 0; b < 3; b++) setTimeout(() => {
          const bx = cx + rand(-size * 1.5, size * 1.5), by = cy + rand(-size * 1.5, -size * .2), c = col();
          for (let i = 0; i < Math.round(n * .8); i++) { const ang = (i / (n * .8)) * Math.PI * 2, d = size * rand(1, 1.6); fly('', `width:${size * .07}px;height:${size * .07}px;border-radius:50%;background:${c};box-shadow:0 0 6px ${c}`, { transform: at(bx, by), opacity: 1 }, { transform: at(bx + Math.cos(ang) * d, by + Math.sin(ang) * d + size * .3), opacity: 0 }, ms * .9); }
        }, b * ms * .25);
        break;
      case 'shine': {
        const p = part(`<div style="width:${r.width}px;height:${r.height}px;overflow:hidden;border-radius:6px"><div style="width:40%;height:200%;margin-top:-50%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.9),transparent);transform:rotate(20deg)" class="sh"></div></div>`, `left:${r.left}px;top:${r.top}px`);
        const a = p.querySelector('.sh').animate([{ transform: `translateX(-${r.width}px) rotate(20deg)` }, { transform: `translateX(${r.width * 2}px) rotate(20deg)` }], { duration: ms * .6, iterations: 2, easing: 'ease-in-out' });
        done(a, p); break;
      }
      case 'glow': case 'rainbow': {
        const c = cols[0];
        const kf = kind === 'rainbow' ? [0, 90, 180, 270, 360].map(h => ({ filter: `hue-rotate(${h}deg) saturate(2) drop-shadow(0 0 ${size * .2}px hsl(${h},100%,60%))` }))
          : [{ filter: 'drop-shadow(0 0 0 transparent)' }, { filter: `drop-shadow(0 0 ${size * .35}px ${c}) brightness(1.4)` }, { filter: 'drop-shadow(0 0 0 transparent)' }];
        try { img.animate(kf, { duration: ms, iterations: kind === 'rainbow' ? 2 : 2 }); } catch (e) { /* */ }
        break;
      }
      case 'spotlight': {
        const p = part('', `left:0;top:0;width:100%;height:100%;background:radial-gradient(circle at ${cx}px ${cy}px, transparent ${size * .9}px, rgba(0,0,0,.75) ${size * 1.6}px)`);
        const a = p.animate([{ opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 1, offset: .75 }, { opacity: 0 }], { duration: ms * 1.6 });
        done(a, p); break;
      }
      case 'lightning': {
        for (let i = 0; i < 6; i++) {
          const ang = rand(0, Math.PI * 2), len = size * rand(.8, 1.4);
          let d = `M0 0`; for (let k = 1; k <= 5; k++) d += ` L${(len * k / 5).toFixed(1)} ${rand(-size * .12, size * .12).toFixed(1)}`;
          const p = part(`<svg width="${len + 10}" height="${size * .4}" style="overflow:visible;transform:rotate(${ang}rad);transform-origin:0 0"><path d="${d}" stroke="${cols[0] || '#9ff'}" stroke-width="3" fill="none" style="filter:drop-shadow(0 0 4px #fff)"/></svg>`, `left:${cx}px;top:${cy}px`);
          const a = p.animate([{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }, { opacity: 1 }, { opacity: 0 }], { duration: ms * .7, delay: i * 60, easing: 'steps(1,end)' });
          done(a, p);
        }
        break;
      }
    }
  }
  function floatText(img, o, a, ms, rect) {
    const tpl = String(o.unlockText || ''); if (!tpl.trim()) return;
    const text = tpl.replace(/\{(\w+)\}/g, (m, k) => (a && a[k] != null ? a[k] : m));
    const r = rect || img.getBoundingClientRect();
    const p = part(`<div class="lfx-text" style="font-family:'${o.font || 'Rubik'}',system-ui;font-size:${Math.max(14, r.height * .45 * (+o.unlockSize || 1))}px;color:${o.unlockTextColor || o.color1}">${String(text).replace(/</g, '&lt;')}</div>`, `left:${r.left + r.width / 2}px;top:${r.top}px`);
    const an = p.animate([{ transform: 'translateY(0) scale(.6)', opacity: 0 }, { transform: 'translateY(-20px) scale(1.1)', opacity: 1, offset: .2 }, { transform: 'translateY(-60px) scale(1)', opacity: 0 }], { duration: ms * 1.4, easing: 'ease-out' });
    done(an, p);
  }

  // Plays the full unlock animation on one badge.
  function play(img, o, a) {
    if (!img) return;
    o = Object.assign({}, o); o.color1 = o.unlockColor || o.accent || '#f5c542';
    const ms = Math.round(1500 / Math.max(.2, +o.unlockSpeed || 1));
    if (o.scrollToNew !== false) { try { img.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) { /* */ } }
    requestAnimationFrame(() => {
      const rect = img.getBoundingClientRect(); // measured before the badge starts moving
      motion(img, o.unlockMotion || 'pop', ms);
      effect(img, o.unlockEffect || 'burst', o, ms, rect);
      if (o.unlockEffect2 && o.unlockEffect2 !== 'none') effect(img, o.unlockEffect2, o, ms, rect);
      floatText(img, o, a, ms, rect);
      if (o.unlockSound && root.RetroFX && root.RetroFX.playSynth) root.RetroFX.playSynth(o.unlockSound, +o.unlockVolume || .6);
    });
  }
  // ---------------------------------------------------------------- moving to a new place in the list
  // `first` = each badge's rect (by id) before the list re-sorted. Every other badge glides to its new spot;
  // the unlocked one travels in the chosen style (a copy flies above the list, so it is never clipped). Returns the duration.
  function move(container, id, first, o) {
    const kind = o.unlockMove || 'fly', ms = Math.round(1100 / Math.max(.2, +o.unlockSpeed || 1));
    if (kind === 'none') return 0;
    let longest = 0;
    container.querySelectorAll('.grid img[data-id]').forEach(img => {
      const f = first[img.dataset.id]; if (!f) return;
      const r = img.getBoundingClientRect(), dx = f.left - r.left, dy = f.top - r.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      if (String(img.dataset.id) !== String(id)) { img.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: ms * .8, easing: 'cubic-bezier(.5,0,.2,1)', delay: ms * .1 }); return; }
      longest = travel(img, f, r, kind, ms, o);
    });
    return longest;
  }
  function travel(img, f, r, kind, ms, o) {
    const c = part(`<img src="${img.src}" style="width:${r.width}px;height:${r.height}px;display:block;border-radius:6px">`, `left:${r.left}px;top:${r.top}px;z-index:3`);
    const dx = f.left - r.left, dy = f.top - r.top, dist = Math.hypot(dx, dy), col = o.unlockColor || o.accent || '#f5c542';
    const glow = `drop-shadow(0 0 ${r.width * .25}px ${col})`, T = (x, y, s, rot) => ({ transform: `translate(${x}px,${y}px) scale(${s}) rotate(${rot || 0}deg)` });
    let kf, dur = ms, easing = 'ease-in-out';
    const lift = Math.max(r.height * 1.4, dist * .35);
    // A sideways direction to the path, turned towards the middle of the screen, so arcs and hops stay visible
    // even when the badge travels to the top corner (with “unlocked first” it always does).
    let nx = dist ? -dy / dist : 0, ny = dist ? dx / dist : -1;
    { const cx = innerWidth / 2 - (r.left + r.width / 2 + dx / 2), cy = innerHeight / 2 - (r.top + r.height / 2 + dy / 2); if (nx * cx + ny * cy < 0) { nx = -nx; ny = -ny; } }
    const along = (n, f) => { const out = []; for (let i = 0; i <= n; i++) { const t = i / n, q = f(t, i); out.push({ ...T(dx * (1 - q.p) + nx * q.b, dy * (1 - q.p) + ny * q.b, q.s, q.rot), offset: t, ...(q.extra || {}) }); } return out; };
    const bulge = Math.min(Math.max(r.height * 2, dist * .45), Math.max(innerWidth, innerHeight) * .35);
    switch (kind) {
      case 'slide': // straight line, no growing, a small overshoot and settle
        kf = [T(dx, dy, 1), { ...T(-dx * .06, -dy * .06, 1), offset: .82 }, { ...T(dx * .02, dy * .02, 1), offset: .92 }, T(0, 0, 1)]; easing = 'cubic-bezier(.3,0,.3,1)'; break;
      case 'hop': { const hops = Math.max(3, Math.min(6, Math.round(dist / (r.width * 2.5)) || 3)), h = r.height * 1.3;
        kf = along(hops * 8, (t, i) => { const ph = (t * hops) % 1; return { p: t, b: Math.sin(ph * Math.PI) * h, s: 1 + Math.sin(ph * Math.PI) * .15, rot: 0 }; });
        dur = ms * 1.4; easing = 'linear'; break; }
      case 'warp': {
        const out = part(`<img src="${img.src}" style="width:${r.width}px;height:${r.height}px;display:block;border-radius:6px">`, `left:${f.left}px;top:${f.top}px`);
        done(out.animate([{ transform: 'scale(1) rotate(0)', opacity: 1, filter: 'brightness(1)' }, { transform: 'scale(1.3) rotate(0)', opacity: 1, filter: 'brightness(3)', offset: .3 }, { transform: 'scale(0) rotate(180deg)', opacity: 0, filter: 'brightness(3)' }], { duration: ms * .5, easing: 'ease-in', fill: 'forwards' }), out);
        effect(img, 'ring', o, ms * .6, f); setTimeout(() => effect(img, 'ring', o, ms * .6, r), ms * .5);
        kf = [{ transform: 'scale(0) rotate(-180deg)', opacity: 0, offset: 0 }, { transform: 'scale(0) rotate(-180deg)', opacity: 0, offset: .45 }, { transform: 'scale(1.35) rotate(0)', opacity: 1, filter: 'brightness(2.5)', offset: .8 }, { transform: 'scale(1)', opacity: 1, filter: 'brightness(1)' }];
        dur = ms * 1.1; break; }
      case 'zip': {
        kf = [T(dx, dy, 1), { ...T(dx * .05, dy * .05, 1.1), offset: .85 }, T(0, 0, 1)]; dur = ms * .6; easing = 'cubic-bezier(.7,0,.3,1)';
        for (let g = 1; g <= 4; g++) { const gh = part(`<img src="${img.src}" style="width:${r.width}px;height:${r.height}px;display:block;border-radius:6px;opacity:${.5 - g * .1}">`, `left:${r.left}px;top:${r.top}px`); done(gh.animate(kf, { duration: dur, easing, delay: g * 35, fill: 'backwards' }), gh); }
        break; }
      case 'rise': { const up = Math.min(lift * 1.5, Math.max(0, f.top) + r.height * .5), drop = Math.max(r.height * 1.5, Math.min(lift * 1.5, Math.max(0, r.top)));
        kf = [T(dx, dy, 1), { ...T(dx, dy - up, 1.3), opacity: 0, offset: .4 }, { ...T(0, -drop, 1.3), opacity: 0, offset: .5 }, { ...T(0, 0, 1.1), opacity: 1, offset: .85 }, T(0, 0, 1)]; dur = ms * 1.4; break; }
      case 'spiral': { kf = []; for (let i = 0; i <= 12; i++) { const t = i / 12, a = t * Math.PI * 4, rad = Math.sin(t * Math.PI) * r.width * 1.2; kf.push({ ...T(dx * (1 - t) + Math.cos(a) * rad, dy * (1 - t) + Math.sin(a) * rad, 1 + Math.sin(t * Math.PI) * .5, t * 720), offset: t }); } dur = ms * 1.3; easing = 'ease-in-out'; break; }
      case 'bubble': { kf = along(20, t => ({ p: t, b: Math.sin(t * Math.PI * 4) * r.width * .7 + Math.sin(t * Math.PI) * bulge * .4, s: 1 + Math.sin(t * Math.PI) * .45, rot: Math.sin(t * Math.PI * 4) * 12 })); dur = ms * 1.7; easing = 'linear'; break; }
      default: // fly: a big swooping arc with a full spin, growing in the middle
        kf = along(16, t => ({ p: t, b: Math.sin(t * Math.PI) * bulge, s: 1 + Math.sin(t * Math.PI) * .8, rot: t * 360 })); dur = ms * 1.1;
    }
    kf = kf.map(k => k.filter ? k : { ...k, filter: glow });
    img.style.opacity = '0';
    const a = c.animate(kf, { duration: dur, easing, fill: 'backwards' });
    // A glittering trail behind it while it travels.
    if (kind !== 'warp' && kind !== 'none') { const t0 = performance.now(), tick = () => { if (!c.isConnected || performance.now() - t0 > dur) return; const q = c.getBoundingClientRect(); const sp = part('', `width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:50%;background:${col};box-shadow:0 0 8px ${col}`); done(sp.animate([{ transform: `translate(${q.left + q.width / 2 + rand(-6, 6)}px,${q.top + q.height / 2 + rand(-6, 6)}px) scale(1)`, opacity: .9 }, { transform: `translate(${q.left + q.width / 2}px,${q.top + q.height / 2 + 14}px) scale(0)`, opacity: 0 }], { duration: 500, fill: 'forwards' }), sp); setTimeout(tick, 45); }; tick(); }
    a.onfinish = a.oncancel = () => { c.remove(); img.style.opacity = ''; };
    return dur;
  }
  // A burst around any element (the hunt and goal overlays' celebrations): sized by the element's height, centred on it.
  function burstAt(el, kind, o, ms) {
    const r = el.getBoundingClientRect(), s = Math.max(24, r.height * 1.6), cx = r.left + r.width / 2;
    effect(el, kind, Object.assign({ color1: '#ffd23f' }, o), ms || 900, { left: cx - s / 2, top: r.top + r.height / 2 - s / 2, width: s, height: s });
  }
  root.ListFX = { play, burstAt, move, MOTIONS, EFFECTS, HIGHLIGHTS, MOVES, msFor: o => Math.round(1500 / Math.max(.2, +o.unlockSpeed || 1)) };
})(window);
