// Game-switch transitions for the data overlays: when you change games, the old panel animates out
// and the new one animates in. `ghost` is a frozen copy of the old content laid exactly over the new one.
(function (root) {
  'use strict';
  const ANIMS = [
    ['fade', 'Crossfade'], ['slide', 'Slide & stagger'], ['cascade', 'Cascade (items drop in)'], ['flip', 'Card flip'], ['cube', 'Cube turn'],
    ['blinds', 'Venetian blinds'], ['zoom', 'Zoom through'], ['crt', 'CRT power off / on'], ['glitch', 'Glitch swap'], ['wipe', 'Diagonal wipe'],
    ['iris', 'Iris open'], ['scramble', 'Text decode (scramble)'], ['shuffle', 'Shuffle in'], ['pixel', 'Pixel dissolve'],
    ['onebyone', 'Pop in one by one'], ['buildup', 'Tear down & build up, one by one'], ['typeon', 'Type on one by one'], ['dropone', 'Drop in one by one']
  ];
  const MODES = [['cycle', '🔁 Cycle through all of them'], ['random', '🎲 Random each time'], ...ANIMS, ['none', 'No animation']];
  let cycleI = -1;
  const rand = (a, b) => a + Math.random() * (b - a);

  // Which animation plays: a fixed one, the next in the cycle, or a random one (from `pool` if given).
  function pick(mode, pool) {
    const ids = (pool && pool.length ? pool : ANIMS.map(a => a[0])).filter(id => ANIMS.some(a => a[0] === id));
    if (mode === 'cycle') { cycleI = (cycleI + 1) % ids.length; return ids[cycleI]; }
    if (mode === 'random') return ids[Math.floor(Math.random() * ids.length)];
    return mode || 'fade';
  }
  // The pieces inside a panel that animate one after another (heading, rows, badges…).
  function items(el) {
    if (!el) return [];
    const sel = '.panel > *:not(.ce-decor):not(.scroller), .scroller-inner > * > *:not(.grid), .grid > *, .rows > *, .stats > *, .rc-stats > *';
    // Every piece animates (big sets too). Pieces you can see go in order; ones scrolled out of view start with the last visible one.
    const all = [...el.querySelectorAll(sel)].filter(x => !x.classList.contains('ce-decor') && x.getBoundingClientRect().height > 0);
    const list = all.length ? all : [...el.children];
    const box = el.getBoundingClientRect(), H = Math.min(innerHeight, box.bottom), W = Math.min(innerWidth, box.right);
    const seen = x => { const r = x.getBoundingClientRect(); return r.bottom > Math.max(0, box.top) && r.top < H && r.right > Math.max(0, box.left) && r.left < W; };
    const vis = list.filter(seen), hid = list.filter(x => !seen(x));
    const out = vis.concat(hid); out.visible = vis.length || out.length;
    return out;
  }
  const slot = (list, i) => Math.min(i, Math.max(0, (list.visible || list.length) - 1)); // where piece i sits in the running order
  const stag = (n, ms) => Math.min(ms * .6 / Math.max(1, n), 60);
  const done = (anims, fn) => Promise.all(anims.filter(Boolean).map(a => a.finished.catch(() => {}))).then(fn);

  // Text decode: letters cycle through random glyphs and settle left to right.
  function scramble(el, ms) {
    const glyphs = '█▓▒░<>/\\|=+*#%&@$?!01ABCDEFGHJKLMNPQRSTUVWXYZ';
    const nodes = []; const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n, total = 0;
    while ((n = w.nextNode()) && total < 1500) { const t = n.nodeValue; if (t.trim() && t.length <= 80) { nodes.push([n, t]); total += t.length; } }
    const t0 = performance.now();
    return new Promise(res => {
      const tick = now => {
        const p = Math.min(1, (now - t0) / ms);
        for (const [node, txt] of nodes) {
          const keep = Math.floor(txt.length * p);
          node.nodeValue = txt.slice(0, keep) + [...txt.slice(keep)].map(ch => (ch === ' ' ? ' ' : glyphs[Math.floor(Math.random() * glyphs.length)])).join('');
        }
        if (p < 1) requestAnimationFrame(tick); else { for (const [node, txt] of nodes) node.nodeValue = txt; res(); }
      };
      requestAnimationFrame(tick);
    });
  }

  // Plays `kind` from ghost (old) to el (new). Returns a promise that resolves once finished and the ghost is gone.
  function play(kind, ghost, el, o) {
    o = o || {};
    const ms = Math.round(900 / Math.max(.25, +o.speed || 1));
    const E = 'cubic-bezier(.2,.8,.2,1)', anims = [];
    const A = (node, kf, opt) => { if (!node) return null; const a = node.animate(kf, Object.assign({ duration: ms, easing: E, fill: 'both' }, opt)); anims.push(a); return a; };
    const fadeGhost = (d, delay) => A(ghost, [{ opacity: 1 }, { opacity: 0 }], { duration: d || ms * .45, delay: delay || 0, easing: 'ease-in' });
    const its = items(el), s = stag(its.visible || its.length, ms);
    if (['wipe', 'iris', 'pixel'].includes(kind) && ghost) ghost.style.zIndex = '-1'; // reveals: the new panel uncovers the old one from above
    const staggerIn = (kf, base, extra) => its.forEach((it, i) => A(it, kf, Object.assign({ duration: ms * (base || .6), delay: ms * .25 + slot(its, i) * s }, extra)));
    // One-by-one: each piece gets its own beat (about 2.4 s for the whole panel at speed 1, quicker for short lists).
    const beat = (n, budget) => Math.max(5, Math.min(220, ((budget || 2400) / Math.max(.25, +o.speed || 1)) / Math.max(1, n)));
    const oneByOne = (list, kf, start, dur, extra, budget) => { const n = list.visible || list.length, b = beat(n, budget); list.forEach((it, i) => A(it, kf, Object.assign({ duration: dur, delay: start + slot(list, i) * b }, extra))); return start + n * b + dur; };
    switch (kind) {
      case 'onebyone':
        fadeGhost(ms * .3);
        oneByOne(its, [{ transform: 'scale(0)', opacity: 0 }, { transform: 'scale(1.15)', opacity: 1, offset: .6 }, { transform: 'scale(.97)', offset: .8 }, { transform: 'none', opacity: 1 }], ms * .3, 380, { easing: 'ease-out' }); break;
      case 'buildup': {
        const o0 = items(ghost), old = o0.slice(0, o0.visible).reverse().concat(o0.slice(o0.visible)); old.visible = o0.visible; // last visible piece leaves first
        const end = oneByOne(old, [{ transform: 'none', opacity: 1 }, { transform: 'scale(.4)', opacity: 0 }], 0, 220, { easing: 'ease-in' }, 1400);
        if (!old.length) fadeGhost(ms * .3);
        A(el, [{ opacity: 0 }, { opacity: 0 }], { duration: Math.max(1, end - 220), fill: 'none' }); // new panel waits until the old one is taken apart
        oneByOne(its, [{ transform: 'translateY(16px) scale(.6)', opacity: 0 }, { transform: 'translateY(-3px) scale(1.06)', opacity: 1, offset: .7 }, { transform: 'none', opacity: 1 }], end - 120, 360, { easing: 'ease-out' }, 1600);
        A(ghost, [{ opacity: 1 }, { opacity: 0 }], { duration: 150, delay: Math.max(0, end - 260) }); break;
      }
      case 'typeon':
        fadeGhost(ms * .3);
        oneByOne(its, [{ clipPath: 'inset(0 100% 0 0)', opacity: 1 }, { clipPath: 'inset(0 0 0 0)', opacity: 1 }], ms * .3, 320, { easing: 'steps(8, end)' }); break;
      case 'dropone':
        fadeGhost(ms * .3);
        oneByOne(its, [{ transform: 'translateY(-90px)', opacity: 0 }, { transform: 'translateY(0)', opacity: 1, offset: .55 }, { transform: 'translateY(-14px)', offset: .75 }, { transform: 'none', opacity: 1 }], ms * .3, 520, { easing: 'ease-in' }); break;
      case 'fade': fadeGhost(ms * .6); A(el, [{ opacity: 0 }, { opacity: 1 }], { duration: ms * .6, delay: ms * .2 }); break;
      case 'slide':
        A(ghost, [{ transform: 'none', opacity: 1 }, { transform: 'translateX(-60px)', opacity: 0 }], { duration: ms * .45, easing: 'ease-in' });
        staggerIn([{ transform: 'translateX(60px)', opacity: 0 }, { transform: 'none', opacity: 1 }]); break;
      case 'cascade': {
        const old = items(ghost);
        old.forEach((it, i) => A(it, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(40px) rotate(4deg)', opacity: 0 }], { duration: ms * .4, delay: slot(old, i) * stag(old.visible || old.length, ms) * .5, easing: 'ease-in' }));
        fadeGhost(ms * .2, ms * .45);
        staggerIn([{ transform: 'translateY(-50px)', opacity: 0 }, { transform: 'translateY(6px)', opacity: 1, offset: .75 }, { transform: 'none', opacity: 1 }], .55); break;
      }
      case 'flip':
        A(ghost, [{ transform: 'perspective(1200px) rotateY(0)', opacity: 1 }, { transform: 'perspective(1200px) rotateY(90deg)', opacity: 1 }], { duration: ms / 2, easing: 'ease-in' });
        A(el, [{ transform: 'perspective(1200px) rotateY(-90deg)' }, { transform: 'perspective(1200px) rotateY(0)' }], { duration: ms / 2, delay: ms / 2, easing: 'ease-out' }); break;
      case 'cube':
        A(ghost, [{ transform: 'perspective(1000px) translateY(0) rotateX(0)', transformOrigin: '50% 100%', filter: 'brightness(1)' }, { transform: 'perspective(1000px) translateY(-100%) rotateX(90deg)', transformOrigin: '50% 100%', filter: 'brightness(.4)' }], { easing: 'ease-in-out' });
        A(el, [{ transform: 'perspective(1000px) translateY(100%) rotateX(-90deg)', transformOrigin: '50% 0', filter: 'brightness(.4)' }, { transform: 'perspective(1000px) translateY(0) rotateX(0)', transformOrigin: '50% 0', filter: 'brightness(1)' }], { easing: 'ease-in-out' }); break;
      case 'blinds':
        fadeGhost(ms * .35);
        staggerIn([{ transform: 'perspective(600px) rotateX(-90deg)', transformOrigin: '50% 0', opacity: 0 }, { transform: 'perspective(600px) rotateX(0)', transformOrigin: '50% 0', opacity: 1 }], .5); break;
      case 'zoom':
        A(ghost, [{ transform: 'scale(1)', filter: 'blur(0)', opacity: 1 }, { transform: 'scale(1.35)', filter: 'blur(8px)', opacity: 0 }], { duration: ms * .55, easing: 'ease-in' });
        A(el, [{ transform: 'scale(.7)', filter: 'blur(8px)', opacity: 0 }, { transform: 'none', filter: 'blur(0)', opacity: 1 }], { duration: ms * .6, delay: ms * .3 }); break;
      case 'crt':
        A(ghost, [{ transform: 'scale(1,1)', filter: 'brightness(1)', opacity: 1 }, { transform: 'scale(1,.012)', filter: 'brightness(3)', opacity: 1, offset: .55 }, { transform: 'scale(0,.012)', filter: 'brightness(5)', opacity: 0 }], { duration: ms * .5, easing: 'ease-in' });
        A(el, [{ transform: 'scale(0,.012)', filter: 'brightness(5)', opacity: 0 }, { transform: 'scale(1,.012)', filter: 'brightness(3)', opacity: 1, offset: .45 }, { transform: 'scale(1,1)', filter: 'brightness(1)', opacity: 1 }], { duration: ms * .55, delay: ms * .45, easing: 'ease-out' }); break;
      case 'glitch': {
        const K = (off, x, clip, hue, op) => ({ offset: off, transform: `translateX(${x}px) skewX(${x / 5}deg)`, clipPath: clip, filter: `hue-rotate(${hue}deg) drop-shadow(${-x / 3}px 0 #ff003c) drop-shadow(${x / 3}px 0 #00f0ff)`, opacity: op });
        A(ghost, [K(0, 0, 'inset(0 0 0 0)', 0, 1), K(.3, 18, 'inset(20% 0 50% 0)', 90, 1), K(.6, -26, 'inset(60% 0 5% 0)', -80, .8), K(1, 40, 'inset(45% 0 45% 0)', 160, 0)], { duration: ms * .45, easing: 'linear' });
        A(el, [K(0, -40, 'inset(45% 0 45% 0)', 160, 0), K(.25, 24, 'inset(10% 0 60% 0)', -60, 1), K(.5, -14, 'inset(50% 0 10% 0)', 90, 1), K(.75, 6, 'inset(0 0 0 0)', 0, 1), { offset: 1, transform: 'none', clipPath: 'inset(0 0 0 0)', filter: 'none', opacity: 1 }], { duration: ms * .6, delay: ms * .35, easing: 'linear' }); break;
      }
      case 'wipe':
        A(el, [{ clipPath: 'polygon(0 0, 0 0, -30% 100%, 0 100%)' }, { clipPath: 'polygon(0 0, 130% 0, 100% 100%, 0 100%)' }], { easing: 'ease-in-out' });
        fadeGhost(ms * .2, ms * .8); break;
      case 'iris':
        A(el, [{ clipPath: 'circle(0% at 50% 50%)' }, { clipPath: 'circle(75% at 50% 50%)' }], { easing: 'ease-in-out' });
        A(ghost, [{ clipPath: 'circle(75% at 50% 50%)', opacity: 1 }, { clipPath: 'circle(0% at 50% 50%)', opacity: .2 }], { duration: ms * .6, easing: 'ease-in' }); break;
      case 'scramble':
        fadeGhost(ms * .3);
        A(el, [{ opacity: 0 }, { opacity: 1 }], { duration: ms * .25, delay: ms * .15 });
        anims.push({ finished: scramble(el, ms * 1.1) }); break;
      case 'shuffle': {
        fadeGhost(ms * .35);
        its.forEach((it, i) => A(it, [{ transform: `translate(${rand(-260, 260)}px, ${rand(-160, 160)}px) rotate(${rand(-60, 60)}deg) scale(.4)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: ms * .75, delay: ms * .15 + Math.random() * ms * .3 })); break;
      }
      case 'pixel': {
        // Blocky dissolve: the new panel appears square by square (a mosaic of clip rectangles) over the old one.
        const r = el.getBoundingClientRect(), cols = 14, rows = Math.max(4, Math.round(cols * r.height / Math.max(1, r.width)));
        const cw = r.width / cols, chh = r.height / rows, order = [...Array(cols * rows).keys()].sort(() => Math.random() - .5), steps = 10, frames = [];
        for (let k = 1; k <= steps; k++) {
          const on = order.slice(0, Math.round(order.length * k / steps));
          frames.push({ clipPath: `path('${on.map(c => `M${(c % cols) * cw} ${Math.floor(c / cols) * chh}h${cw + .5}v${chh + .5}h${-(cw + .5)}z`).join('')}')` });
        }
        frames.unshift({ clipPath: "path('M0 0h0v0z')" });
        A(el, frames, { easing: 'linear', duration: ms });
        fadeGhost(ms * .2, ms); break;
      }
      default: fadeGhost(1);
    }
    return done(anims, () => { if (ghost && ghost.parentNode) ghost.remove(); anims.forEach(a => { try { if (a.cancel) a.cancel(); } catch (e) { /* ignore */ } }); });
  }
  root.SwitchFX = { ANIMS, MODES, pick, play };
})(window);
