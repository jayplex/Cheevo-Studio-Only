// Retro effects shared by alerts and overlays: decorative patterns, frames, badge filters, particle shapes
// and a tiny chiptune synthesizer. All patterns and jingles here are original.
(function (root) {
  'use strict';

  // ------------------------------------------------------------ patterns
  const svg = (w, h, body) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' shape-rendering='crispEdges'>${body}</svg>`)}")`;
  // Deterministic pseudo-random so a pattern looks the same on every reload.
  function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

  // Returns {bg, size, cls} for a pattern in a colour.
  function pattern(name, color) {
    const c = color || '#ffffff';
    switch (name) {
      case 'scanlines': return { bg: 'repeating-linear-gradient(0deg, rgba(0,0,0,.45) 0 2px, transparent 2px 4px)' };
      case 'crt': return { bg: `repeating-linear-gradient(0deg, rgba(0,0,0,.4) 0 2px, transparent 2px 4px), radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,.55) 100%)`, cls: 'dc-flicker' };
      case 'bricks': return { bg: svg(48, 24, `<rect width='48' height='24' fill='none'/><rect y='10' width='48' height='2' fill='${c}'/><rect y='22' width='48' height='2' fill='${c}'/><rect x='22' y='0' width='2' height='10' fill='${c}'/><rect x='46' y='12' width='2' height='10' fill='${c}'/><rect x='2' y='2' width='6' height='2' fill='${c}' opacity='.5'/><rect x='26' y='14' width='6' height='2' fill='${c}' opacity='.5'/>`) };
      case 'stone': return { bg: svg(96, 64, `<g fill='none' stroke='${c}' stroke-width='2'><path d='M0 20h96M0 44h96M30 0v20M78 0v20M10 20v24M58 20v24M38 44v20M86 44v20'/></g><g fill='${c}' opacity='.35'><rect x='40' y='6' width='8' height='3'/><rect x='14' y='30' width='5' height='5'/><rect x='66' y='50' width='9' height='3'/></g>`) };
      case 'stars': {
        const r = rng(7); let b = '';
        for (let i = 0; i < 46; i++) { const x = Math.floor(r() * 240), y = Math.floor(r() * 240), s = r() < .15 ? 3 : r() < .5 ? 2 : 1; b += `<rect x='${x}' y='${y}' width='${s}' height='${s}' fill='${c}' opacity='${(0.35 + r() * .65).toFixed(2)}'/>`; }
        return { bg: svg(240, 240, b), cls: 'dc-drift' };
      }
      case 'grid': return { bg: `linear-gradient(${c} 1px, transparent 1px), linear-gradient(90deg, ${c} 1px, transparent 1px)`, size: '24px 24px' };
      case 'horizon': return { bg: '', cls: 'dc-horizon' };
      case 'circuit': return { bg: svg(120, 120, `<g fill='none' stroke='${c}' stroke-width='2'><path d='M0 20h30l10 10h40M80 30v30l20 20h20M10 120V90l20-20h30M60 70v20l10 10h50M90 0v12l-8 8M30 0v8M0 60h14l8 8v22'/></g><g fill='${c}'><circle cx='80' cy='30' r='3.5'/><circle cx='60' cy='70' r='3.5'/><circle cx='30' cy='8' r='3'/><circle cx='22' cy='90' r='3'/><rect x='100' y='96' width='8' height='8'/><rect x='36' y='26' width='8' height='8'/></g>`), cls: 'dc-pulse' };
      case 'stripes': return { bg: `repeating-linear-gradient(-60deg, ${c} 0 18px, transparent 18px 44px)`, cls: 'dc-slide' };
      case 'checker': return { bg: svg(32, 32, `<rect width='16' height='16' fill='${c}'/><rect x='16' y='16' width='16' height='16' fill='${c}'/>`) };
      case 'lcd': return { bg: `linear-gradient(${c} 1px, transparent 1px), linear-gradient(90deg, ${c} 1px, transparent 1px)`, size: '4px 4px' };
      case 'dither': return { bg: svg(4, 4, `<rect width='2' height='2' fill='${c}'/><rect x='2' y='2' width='2' height='2' fill='${c}'/>`) };
      case 'blocks': {
        const cols = ['#00d8ff', '#ffd000', '#b14cff', '#2bd94a', '#ff3b3b', '#2f6bff', '#ff8a00'];
        const r = rng(11); let b = '';
        for (let i = 0; i < 22; i++) {
          const x = Math.floor(r() * 12) * 16, y = Math.floor(r() * 12) * 16, col = cols[i % cols.length];
          b += `<rect x='${x}' y='${y}' width='16' height='16' fill='${col}'/><rect x='${x + 2}' y='${y + 2}' width='12' height='3' fill='#fff' opacity='.45'/><rect x='${x}' y='${y + 13}' width='16' height='3' fill='#000' opacity='.3'/>`;
        }
        return { bg: svg(192, 192, b), cls: 'dc-fall' };
      }
      case 'leaves': {
        // Simple seven-leaflet leaf, drawn here; tiled at a few angles.
        const leaf = (x, y, a, sc) => `<g transform='translate(${x} ${y}) rotate(${a}) scale(${sc})' fill='${c}'>` +
          [[-80, 15], [-55, 22], [-28, 30], [0, 36], [28, 30], [55, 22], [80, 15]].map(([r, l]) => `<path transform='rotate(${r})' d='M0 0 Q${l * .16} ${-l * .5} 0 ${-l} Q${-l * .16} ${-l * .5} 0 0Z'/>`).join('') +
          `<rect x='-1' y='0' width='2' height='12'/></g>`;
        return { bg: svg(160, 160, leaf(40, 50, -15, 1) + leaf(120, 125, 20, .8) + leaf(125, 40, 35, .55) + leaf(35, 135, -40, .6)), cls: 'dc-drift' };
      }
      case 'bands': {
        const cols = ['#c84c0c', '#d88c18', '#bcbc3c', '#3c9c3c', '#1c78b4', '#5c3cb4'];
        return { bg: svg(8, 96, cols.map((k, i) => `<rect y='${i * 16}' width='8' height='12' fill='${k}'/>`).join('')), cls: 'dc-fall' };
      }
      case 'raster': return { bg: 'linear-gradient(180deg,#000 0,#24186c 6%,#6c5cd8 10%,#e8e8ff 12%,#6c5cd8 14%,#24186c 18%,#000 24%,#5c1010 30%,#d84c3c 34%,#ffe0a8 36%,#d84c3c 38%,#5c1010 42%,#000 48%,#104c10 54%,#4cc84c 58%,#e8ffd8 60%,#4cc84c 62%,#104c10 66%,#000 72%)', size: '100% 220px', cls: 'dc-fall' };
      case 'clash': {
        const cols = ['#0000d8', '#d80000', '#d800d8', '#00d800', '#00d8d8', '#d8d800', '#ffffff', '#000000'];
        const r = rng(5); let b = '';
        for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (r() < .45) b += `<rect x='${x * 16}' y='${y * 16}' width='16' height='16' fill='${cols[Math.floor(r() * cols.length)]}'/>`;
        return { bg: svg(128, 128, b) };
      }
      case 'bayer': {
        // 4x4 ordered-dither ramp from solid (left) to clear (right), tiled vertically.
        const m = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]; let b = '';
        for (let x = 0; x < 64; x++) for (let y = 0; y < 4; y++) if (m[y][x % 4] / 16 < 1 - x / 64) b += `<rect x='${x * 4}' y='${y * 4}' width='4' height='4' fill='${c}'/>`;
        return { bg: svg(256, 16, b), size: '100% 16px' };
      }
      case 'bullets': {
        let b = ''; const r = rng(3);
        for (let ring = 0; ring < 3; ring++) { const cx = 40 + r() * 140, cy = 40 + r() * 140, n = 10 + ring * 2, rad = 26 + ring * 8;
          for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; b += `<circle cx='${(cx + Math.cos(a) * rad).toFixed(1)}' cy='${(cy + Math.sin(a) * rad).toFixed(1)}' r='3.2' fill='${c}'/><circle cx='${(cx + Math.cos(a) * rad).toFixed(1)}' cy='${(cy + Math.sin(a) * rad).toFixed(1)}' r='1.4' fill='#fff'/>`; } }
        return { bg: svg(220, 220, b), cls: 'dc-fall' };
      }
      case 'halftone': return { bg: `radial-gradient(${c} 28%, transparent 30%)`, size: '12px 12px' };
      case 'bubbles': {
        let b = ''; const r = rng(9);
        for (let i = 0; i < 14; i++) { const x = r() * 200, y = r() * 200, rad = 4 + r() * 14; b += `<circle cx='${x.toFixed(0)}' cy='${y.toFixed(0)}' r='${rad.toFixed(1)}' fill='none' stroke='${c}' stroke-width='1.5'/><circle cx='${(x - rad * .35).toFixed(0)}' cy='${(y - rad * .35).toFixed(0)}' r='${(rad * .22).toFixed(1)}' fill='${c}'/>`; }
        return { bg: svg(200, 200, b), cls: 'dc-rise' };
      }
      case 'dmd': return { bg: `radial-gradient(circle, ${c} 38%, transparent 42%)`, size: '6px 6px' };
      case 'parchment': {
        const r = rng(4); let b = `<rect width='240' height='240' fill='none'/>`;
        // Stains are drawn again one tile over in every direction so the pattern tiles without seams.
        for (let i = 0; i < 9; i++) {
          const x = r() * 240, y = r() * 240, rx = 20 + r() * 50, ry = 10 + r() * 30, o = (.15 + r() * .25).toFixed(2);
          for (const dx of [-240, 0, 240]) for (const dy of [-240, 0, 240]) b += `<ellipse cx='${(x + dx).toFixed(0)}' cy='${(y + dy).toFixed(0)}' rx='${rx.toFixed(0)}' ry='${ry.toFixed(0)}' fill='${c}' opacity='${o}'/>`;
        }
        for (let i = 0; i < 40; i++) b += `<rect x='${(r() * 240).toFixed(0)}' y='${(r() * 240).toFixed(0)}' width='2' height='2' fill='${c}' opacity='.5'/>`;
        return { bg: svg(240, 240, b) };
      }
      case 'crosshair': return { bg: svg(120, 120, `<g fill='none' stroke='${c}' stroke-width='2'><circle cx='60' cy='60' r='22'/><circle cx='60' cy='60' r='6'/><path d='M60 26v16M60 78v16M26 60h16M78 60h16'/></g>`) };
      case 'rays': return { bg: `repeating-conic-gradient(from 0deg at 50% 50%, ${c} 0deg 6deg, transparent 6deg 18deg)`, cls: 'dc-spin' };
      default: return null;
    }
  }

  const CSS = `
.ce-decor{position:absolute;inset:0;pointer-events:none;z-index:0;border-radius:inherit;overflow:hidden}
.ce-decor.dc-drift{animation:dc-drift 30s linear infinite}
@keyframes dc-drift{to{background-position:-240px 120px}}
.ce-decor.dc-slide{animation:dc-slide 1.4s linear infinite;background-size:auto}
@keyframes dc-slide{to{background-position:88px 0}}
.ce-decor.dc-fall{animation:dc-fall 12s linear infinite}
.ce-decor.dc-rise{animation:dc-rise 14s linear infinite}
@keyframes dc-rise{to{background-position:0 -200px}}
@keyframes dc-fall{to{background-position:0 192px}}
.ce-decor.dc-spin{inset:-60%;animation:dc-spin 18s linear infinite}
@keyframes dc-spin{to{transform:rotate(360deg)}}
.ce-decor.dc-pulse{animation:dc-pulse 2.6s ease-in-out infinite}
@keyframes dc-pulse{50%{opacity:calc(var(--dop) * .45)}}
.ce-decor.dc-flicker{animation:dc-flicker .12s steps(2) infinite}
@keyframes dc-flicker{50%{opacity:calc(var(--dop) * .8)}}
.ce-decor.dc-horizon{background:linear-gradient(to bottom,transparent 45%,color-mix(in srgb,var(--dcol) 25%,transparent) 100%)}
.ce-decor.dc-horizon::after{content:'';position:absolute;left:-50%;right:-50%;top:55%;height:120%;
  background:linear-gradient(var(--dcol) 2px,transparent 2px) 0 0/100% 28px,linear-gradient(90deg,var(--dcol) 2px,transparent 2px) 0 0/48px 100%;
  transform:perspective(220px) rotateX(62deg);transform-origin:top;animation:dc-road 1.2s linear infinite}
@keyframes dc-road{to{background-position:0 28px,0 0}}
.ce-decor.still{animation:none!important}.ce-decor.still::after{animation:none!important}
.fr-rpg{box-shadow:0 0 0 3px #10123a,inset 0 0 0 3px #10123a,0 10px 30px rgba(0,0,0,.5)!important}
.fr-pixel{clip-path:polygon(0 12px,6px 12px,6px 6px,12px 6px,12px 0,calc(100% - 12px) 0,calc(100% - 12px) 6px,calc(100% - 6px) 6px,calc(100% - 6px) 12px,100% 12px,100% calc(100% - 12px),calc(100% - 6px) calc(100% - 12px),calc(100% - 6px) calc(100% - 6px),calc(100% - 12px) calc(100% - 6px),calc(100% - 12px) 100%,12px 100%,12px calc(100% - 6px),6px calc(100% - 6px),6px calc(100% - 12px),0 calc(100% - 12px))}
.fr-notched{clip-path:polygon(22px 0,100% 0,100% calc(100% - 22px),calc(100% - 22px) 100%,0 100%,0 22px)}
.fr-neon{box-shadow:0 0 6px var(--fcol),0 0 18px var(--fcol),inset 0 0 10px var(--fcol)!important}
.fr-double{outline:2px solid var(--fcol);outline-offset:4px}
.bf-grayscale{filter:grayscale(1)}
.bf-pocket{filter:grayscale(1) sepia(1) hue-rotate(38deg) saturate(2.6) brightness(.85) contrast(1.15)}
.bf-sepia{filter:sepia(.9) contrast(1.1)}
.bf-vector{filter:grayscale(1) contrast(1.8) brightness(1.3) drop-shadow(0 0 4px #fff)}
.ce-tw-hidden{opacity:0}
`;
  function injectCss() {
    if (document.getElementById('retro-fx-css')) return;
    const s = document.createElement('style'); s.id = 'retro-fx-css'; s.textContent = CSS; document.head.appendChild(s);
  }

  // Adds a decor layer to a positioned element. Children must sit above it (z-index:1).
  function applyDecor(host, name, color, opacity, animate) {
    const old = host.querySelector(':scope > .ce-decor'); if (old) old.remove();
    const p = pattern(name, color); if (!p) return null;
    injectCss();
    const d = document.createElement('div');
    d.className = 'ce-decor' + (p.cls ? ' ' + p.cls : '') + (animate === false ? ' still' : '');
    if (p.bg) d.style.backgroundImage = p.bg;
    if (p.size) d.style.backgroundSize = p.size;
    d.style.opacity = opacity == null ? .25 : opacity;
    d.style.setProperty('--dop', opacity == null ? .25 : opacity);
    d.style.setProperty('--dcol', color || '#fff');
    host.insertBefore(d, host.firstChild);
    return d;
  }
  function applyFrame(el, frame, color) {
    for (const c of Array.from(el.classList)) if (c.startsWith('fr-')) el.classList.remove(c);
    if (frame && frame !== 'none') { injectCss(); el.classList.add('fr-' + frame); el.style.setProperty('--fcol', color || '#fff'); }
  }

  // ------------------------------------------------------------ particles
  function drawParticle(ctx, p, shape) {
    ctx.fillStyle = p.c;
    if (shape === 'pixels') { const s = Math.round(p.w / 2) * 2; ctx.fillRect(Math.round(p.x / 4) * 4, Math.round(p.y / 4) * 4, s, s); return; }
    if (shape === 'stars') {
      const s = p.w * .8; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r * .3); ctx.beginPath();
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rr = i % 2 ? s * .28 : s; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill(); ctx.restore(); return;
    }
    if (shape === 'sparks') { ctx.strokeStyle = p.c; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 2.2, p.y - p.vy * 2.2); ctx.stroke(); return; }
    if (shape === 'bubbles') {
      ctx.save(); ctx.strokeStyle = p.c; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, p.w * .7, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = p.c; ctx.globalAlpha *= .6; ctx.beginPath(); ctx.arc(p.x - p.w * .25, p.y - p.w * .25, p.w * .15, 0, Math.PI * 2); ctx.fill(); ctx.restore(); return;
    }
    if (shape === 'shells') { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-3, -7, 6, 14); ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(-3, 4, 6, 3); ctx.restore(); return; }
    if (shape === 'paint') { ctx.beginPath(); ctx.arc(p.x, p.y, p.w * .6, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(p.x + p.w * .5, p.y + p.h * .3, p.w * .25, 0, Math.PI * 2); ctx.fill(); return; }
    if (shape === 'smoke') {
      p.w += .7; ctx.save(); ctx.globalAlpha *= Math.max(0, 1 - p.w / 160);
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.w); g.addColorStop(0, p.c); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, p.w, 0, Math.PI * 2); ctx.fill(); ctx.restore(); return;
    }
    if (shape === 'embers') { ctx.shadowColor = p.c; ctx.shadowBlur = 12; ctx.beginPath(); ctx.arc(p.x, p.y, p.h * .45, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0; return; }
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2))); ctx.restore();
  }
  // Physics per shape: embers rise, sparks are fast and short, pixels fall in chunky arcs.
  function particleInit(shape, x, y, cols) {
    const ang = Math.random() * Math.PI * 2;
    let sp = 6 + Math.random() * 16, vy, vx;
    if (shape === 'bubbles') { return { x: x + (Math.random() - .5) * 500, y: y + Math.random() * 80, vx: (Math.random() - .5) * 1.2, vy: -2 - Math.random() * 3, g: -0.02, drag: .995, r: 0, vr: 0, w: 8 + Math.random() * 18, h: 0, c: cols[Math.floor(Math.random() * cols.length)] }; }
    if (shape === 'shells') { return { x, y, vx: (Math.random() - .5) * 14, vy: -8 - Math.random() * 10, g: .6, drag: .99, r: Math.random() * 6, vr: (Math.random() - .5) * .6, w: 6, h: 14, c: cols[Math.floor(Math.random() * cols.length)] }; }
    if (shape === 'smoke') { return { x: x + (Math.random() - .5) * 420, y: y + Math.random() * 80, vx: (Math.random() - .5) * 1.6, vy: -1 - Math.random() * 2.5, g: -0.01, drag: .995, r: 0, vr: 0, w: 14 + Math.random() * 20, h: 0, c: cols[Math.floor(Math.random() * cols.length)] }; }
    if (shape === 'embers') { vx = (Math.random() - .5) * 6; vy = -2 - Math.random() * 6; return { x: x + (Math.random() - .5) * 400, y: y + Math.random() * 60, vx, vy, g: -0.03, drag: .99, r: 0, vr: 0, w: 6, h: 4 + Math.random() * 6, c: cols[Math.floor(Math.random() * cols.length)] }; }
    if (shape === 'sparks') sp = 14 + Math.random() * 22;
    vx = Math.cos(ang) * sp; vy = Math.sin(ang) * sp - (shape === 'sparks' ? 2 : 10);
    return { x, y, vx, vy, g: shape === 'sparks' ? .25 : .45, drag: shape === 'sparks' ? .94 : .985, r: Math.random() * Math.PI, vr: (Math.random() - .5) * .4, w: (shape === 'pixels' ? 8 : 8) + Math.random() * 10, h: 4 + Math.random() * 8, c: cols[Math.floor(Math.random() * cols.length)] };
  }

  // ------------------------------------------------------------ chiptune synth
  const NOTE = { C: -9, 'C#': -8, D: -7, 'D#': -6, E: -5, F: -4, 'F#': -3, G: -2, 'G#': -1, A: 0, 'A#': 1, B: 2 };
  const hz = n => { if (typeof n === 'number') return n; const m = /^([A-G]#?)(\d)$/.exec(n); return 440 * Math.pow(2, (NOTE[m[1]] + (Number(m[2]) - 4) * 12) / 12); };
  // [wave, note | [from,to], startMs, durMs, volume, attackMs]
  const S = (w, n, t, d, v, a) => ({ w, n, t, d, v: v == null ? 1 : v, a: a || 4 });
  // Supersaw: three detuned saws per note, optionally through a filter sweep (retrowave staple).
  const SS = (n, t, d, v, a, f, w) => [-14, 0, 14].map(dt => ({ w: w || 'sawtooth', n, t, d, v: (v == null ? 1 : v) * .45, a: a || 4, dt, f, ft: 'lowpass' }));
  const ARP = (notes, step, d, v, f) => notes.map((n, i) => ({ w: 'sawtooth', n, t: i * step, d, v, a: 3, f: f || 2400, ft: 'lowpass' }));
  const SONGS = {
    chime: [S('square', 'C6', 0, 80), S('square', 'E6', 70, 80), S('square', 'G6', 140, 80), S('square', 'C7', 210, 260)],
    powerup: ['G4', 'C5', 'E5', 'G5', 'C6', 'E6', 'G6'].map((n, i) => S('square', n, i * 45, 50, .9)).concat([S('square', 'C7', 320, 260), S('triangle', 'C5', 320, 260, .8)]),
    fanfare8: [S('square', 'E5', 0, 110), S('square', 'G5', 120, 110), S('square', 'E6', 240, 110), S('square', 'C6', 360, 110), S('square', 'D6', 480, 110), S('square', 'G6', 600, 520),
      S('triangle', 'C4', 0, 340, 1), S('triangle', 'G3', 360, 220, 1), S('triangle', 'C4', 600, 520, 1)],
    blip: [S('square', 'G5', 0, 55, .8), S('square', 'C6', 65, 55, .8), S('square', 'G6', 130, 160, .8)],
    jingle: [S('square', 'C5', 0, 140, .7), S('square', 'E5', 150, 140, .7), S('square', 'G5', 300, 140, .7), S('square', 'B5', 450, 140, .7), S('square', 'C6', 600, 480, .7), S('triangle', 'C3', 0, 1080, 1)],
    fanfare: [S('square', 'G4', 0, 150, .7), S('square', 'C5', 160, 150, .7), S('square', 'E5', 320, 150, .7), S('square', 'G5', 480, 300, .7), S('square', 'E5', 800, 150, .7), S('square', 'G5', 960, 300, .7), S('square', 'C6', 1280, 700, .7),
      S('triangle', 'C3', 0, 460), S('triangle', 'G3', 480, 460), S('triangle', 'E3', 960, 300), S('triangle', 'C3', 1280, 700)],
    laser: [S('sawtooth', [220, 1760], 0, 220, .55), S('square', 'A6', 250, 110, .6), S('square', 'E7', 370, 220, .6)],
    organ: [S('triangle', 'A3', 0, 1300, .7, 120), S('triangle', 'C4', 0, 1300, .7, 120), S('triangle', 'E4', 0, 1300, .7, 120), S('sine', 'A4', 0, 1300, .6, 120),
      S('triangle', 'E5', 350, 300, .7, 30), S('triangle', 'A5', 650, 700, .7, 30)],
    zap: [S('square', [1500, 150], 0, 200, .7), S('square', [150, 1500], 210, 170, .7), S('square', 'E6', 400, 160, .5)],
    speed: ['C5', 'E5', 'G5', 'C6', 'E6', 'G6', 'C7'].map((n, i) => S('square', n, i * 35, 40, .7)).concat([S('sine', 2093, 280, 420, .9), S('sine', 2637, 300, 380, .5)]),
    clear: [S('square', 'C6', 0, 60), S('square', 'G5', 60, 60), S('square', 'E6', 120, 60), S('square', 'C6', 180, 60), S('square', 'G6', 240, 60), S('square', 'C7', 300, 320)],
    impact: [{ noise: true, t: 0, d: 220, v: 1 }, S('sine', [140, 45], 0, 320, 1), S('square', [220, 55], 0, 160, .4), S('square', 'E5', 260, 90, .5), S('square', 'A5', 350, 220, .5)],
    ambient: [S('sine', 'A2', 0, 1500, .9, 200), S('sine', 'E3', 0, 1500, .7, 200), S('triangle', 'E6', 300, 160, .35), S('triangle', 'B6', 650, 420, .3)],
    smooth: [S('triangle', 'C4', 0, 1000, .6, 20), S('triangle', 'E4', 40, 960, .6, 20), S('triangle', 'G4', 80, 920, .6, 20), S('triangle', 'B4', 120, 880, .6, 20), S('sine', 'D6', 300, 600, .5, 10), S('sine', 'G6', 520, 600, .4, 10)],
    radio: [S('square', 1200, 0, 60, .5), S('square', 1200, 120, 60, .5), S('square', 1600, 240, 140, .5), { noise: true, t: 420, d: 260, v: .25 }],
    dub: [S('sine', 'G2', 0, 420, 1, 10), S('sine', 'G2', 600, 360, 1, 10),
      ...[150, 450, 750].flatMap((t, i) => ['B4', 'D5', 'G5'].map(n => S('triangle', n, t, 90, .5 - i * .14, 3))),
      S('triangle', 'D6', 900, 500, .35, 40)],
    woodgrain: [S('square', 'C4', 0, 90, .8), S('square', 'G4', 100, 90, .8), S('square', 'C5', 200, 90, .8), S('square', [523, 1046], 300, 260, .8)],
    sid: ['C5', 'E5', 'G5', 'C6', 'E5', 'G5', 'C6', 'E6', 'G5', 'C6', 'E6', 'G6'].map((n, i) => S('sawtooth', n, i * 40, 40, .45)).concat([S('square', 'C3', 0, 480, .7), S('triangle', 'C7', 480, 300, .5)]),
    beeper: [S('square', 'E6', 0, 50, .6), S('square', 'G6', 70, 50, .6), S('square', 'C7', 140, 50, .6), S('square', 'G6', 210, 50, .6), S('square', 'C7', 280, 160, .6)],
    pcspeaker: [S('square', 'A5', 0, 70, .5), S('square', 'C6', 80, 70, .5), S('square', 'E6', 160, 70, .5), S('square', 'A6', 240, 220, .5)],
    adventure: [S('square', 'G4', 0, 140, .5), S('square', 'C5', 150, 140, .5), S('square', 'D5', 300, 140, .5), S('square', 'E5', 450, 380, .5), S('triangle', 'C3', 0, 830, .8)],
    fmbell: [S('sine', 'E6', 0, 900, .7, 2), S('sine', 1318.5 * 3.5, 0, 260, .25, 2), S('sine', 'B6', 180, 900, .5, 2), S('sine', 1975.5 * 3.5, 180, 200, .18, 2), S('triangle', 'E4', 0, 900, .5, 10)],
    fmbrass: [S('sawtooth', 'G3', 0, 160, .55, 15), S('sawtooth', 'D4', 0, 160, .45, 15), S('sawtooth', 'G3', 220, 160, .55, 15), S('sawtooth', 'D4', 220, 160, .45, 15),
      S('sawtooth', 'C4', 440, 600, .55, 30), S('sawtooth', 'G4', 440, 600, .45, 30), S('square', 'G5', 440, 600, .35, 30)],
    typewriter: [{ noise: true, t: 0, d: 25, v: .8 }, { noise: true, t: 110, d: 25, v: .8 }, { noise: true, t: 200, d: 25, v: .8 }, { noise: true, t: 330, d: 25, v: .8 }, S('sine', 'C7', 480, 700, .55, 2), S('sine', 'G7', 480, 400, .2, 2)],
    techno: [S('sine', [160, 45], 0, 180, 1), S('sine', [160, 45], 250, 180, 1), ...['A4', 'C5', 'E5', 'A5', 'E5', 'C5'].map((n, i) => S('sawtooth', n, i * 83, 70, .35)), S('square', 'A5', 500, 300, .4)],
    scratch: [{ noise: true, t: 0, d: 120, v: .7 }, S('sawtooth', [900, 200], 0, 120, .4), S('sawtooth', [200, 1100], 140, 120, .4), S('square', 'E5', 300, 90, .5), S('square', 'G5', 400, 90, .5), S('square', 'B5', 500, 220, .5)],
    bubble: [S('sine', [400, 1200], 0, 80, .7), S('sine', [500, 1500], 120, 80, .7), S('sine', [600, 1800], 240, 80, .7), S('sine', 'C7', 360, 300, .4)],
    jingle64: [S('triangle', 'C5', 0, 130, .8), S('square', 'C5', 0, 130, .3), S('triangle', 'E5', 140, 130, .8), S('triangle', 'G5', 280, 130, .8), S('triangle', 'C6', 420, 500, .8), S('square', 'C6', 420, 500, .3), S('triangle', 'E4', 420, 500, .6)],
    pinball: [...['C6', 'E6', 'G6', 'C7'].flatMap((n, i) => [S('sine', n, i * 70, 140, .6, 2), S('square', n, i * 70, 40, .2)]), S('sine', 'C7', 300, 200, .6, 2), S('sine', 'E7', 380, 200, .5, 2), S('sine', 'G7', 460, 500, .5, 2)],
    lute: ['D4', 'A4', 'D5', 'F5', 'A5', 'D6'].map((n, i) => S('triangle', n, i * 90, 600 - i * 50, .6, 2)),
    rally: [S('sawtooth', [70, 220], 0, 350, .5), S('sawtooth', [90, 260], 0, 350, .3), S('square', 'E6', 400, 90, .5), S('square', 'B6', 500, 260, .5)],
    keyclick: [{ noise: true, t: 0, d: 15, v: .6 }, { noise: true, t: 70, d: 15, v: .6 }, { noise: true, t: 150, d: 15, v: .6 }, { noise: true, t: 210, d: 15, v: .6 }, S('square', 1800, 320, 60, .35), S('square', 2400, 400, 120, .35)],
    alarm: [S('sawtooth', [500, 900], 0, 300, .45), S('sawtooth', [500, 900], 350, 300, .45), S('square', 'A5', 700, 300, .35)],
    gunshot: [{ noise: true, t: 0, d: 160, v: 1 }, S('sine', [180, 50], 0, 200, .9), { noise: true, t: 380, d: 30, v: .5 }, { noise: true, t: 470, d: 40, v: .5 }, S('square', 'E6', 560, 160, .35)],
    // ---- general-purpose library (v1.3): bells, stingers, game sfx, sound effects, moods
    ding: [S('sine', 'A6', 0, 1400, .8, 2), S('sine', 1760 * 2.76, 0, 300, .2, 2), S('sine', 'A5', 0, 1000, .35, 2)],
    doorbell: [S('sine', 'E6', 0, 900, .8, 2), S('sine', 'E7', 0, 250, .15, 2), S('sine', 'C6', 450, 1300, .8, 2), S('sine', 'C7', 450, 300, .15, 2)],
    glock: ['C6', 'E6', 'G6', 'C7', 'E7'].map((n, i) => S('sine', n, i * 85, 700, .65, 1)).concat(['C6', 'E6', 'G6', 'C7', 'E7'].map((n, i) => S('sine', hz(n) * 2.76, i * 85, 120, .15, 1))),
    musicbox: [['E6', 0], ['G6', 180], ['C7', 360], ['B6', 540], ['G6', 720], ['E7', 900]].map(([n, t]) => S('sine', n, t, 900, .55, 1)).concat([['E6', 0], ['C7', 360], ['E7', 900]].map(([n, t]) => S('sine', hz(n) * 4, t, 120, .12, 1))),
    windchimes: ['A6', 'E7', 'C7', 'G6', 'D7', 'A7', 'E6', 'B6'].map((n, i) => S('sine', n, i * 110 + (i % 3) * 30, 1300, .35, 2)),
    xylophone: ['C5', 'E5', 'G5', 'C6', 'G5', 'C6'].map((n, i) => S('triangle', n, i * 95, 230, .85, 1)).concat([S('sine', 'C6', 475, 160, .25, 1)]),
    marimba: ['G4', 'B4', 'D5', 'G5', 'B5'].map((n, i) => S('sine', n, i * 110, 420, .9, 1)).concat(['G4', 'B4', 'D5', 'G5', 'B5'].map((n, i) => S('sine', hz(n) * 4, i * 110, 60, .2, 1))),
    kalimba: ['D5', 'F5', 'A5', 'D6', 'C6', 'A5'].map((n, i) => S('sine', n, i * 130, 650, .75, 1)).concat(['D5', 'A5', 'C6'].map((n, i) => S('sine', hz(n) * 5.4, i * 260, 80, .1, 1))),
    celesta: ['G6', 'A6', 'B6', 'D7', 'E7', 'G7', 'B7'].map((n, i) => S('sine', n, i * 55, 500, .45, 1)),
    crystal: [S('sine', 'E7', 0, 1600, .5, 1), S('sine', 2637 * 2.4, 0, 500, .2, 1), S('sine', 'B7', 260, 1400, .4, 1), S('sine', 3951 * 1.5, 260, 400, .15, 1)],
    gong: [S('sine', 'A2', 0, 3000, .9, 8), S('sine', 110 * 2.4, 0, 2600, .5, 8), S('sine', 110 * 3.9, 0, 2000, .3, 8), S('sine', 110 * 5.2, 0, 1400, .2, 8), { noise: true, t: 0, d: 600, v: .25, f: 1200 }],
    churchbell: [S('sine', 'C5', 0, 2600, .7, 2), S('sine', 523 * 1.19, 0, 2200, .35, 2), S('sine', 523 * 2, 0, 1600, .35, 2), S('sine', 523 * 2.98, 0, 900, .2, 2), S('sine', 'C4', 0, 2600, .4, 2)],
    tada: [S('sawtooth', 'G4', 0, 120, .4, 10), S('sawtooth', 'B4', 0, 120, .35, 10), S('sawtooth', 'D5', 0, 120, .35, 10),
      S('sawtooth', 'C5', 160, 900, .45, 15), S('sawtooth', 'E5', 160, 900, .4, 15), S('sawtooth', 'G5', 160, 900, .4, 15), S('sawtooth', 'C6', 160, 900, .3, 15), S('triangle', 'C3', 160, 900, .8, 15)],
    harp: ['C5', 'D5', 'E5', 'G5', 'A5', 'C6', 'D6', 'E6', 'G6', 'A6', 'C7'].map((n, i) => S('triangle', n, i * 38, 900 - i * 40, .5, 2)),
    piano: [S('triangle', 'C4', 0, 1500, .6, 3), S('triangle', 'E4', 0, 1500, .55, 3), S('triangle', 'G4', 0, 1500, .55, 3), S('triangle', 'C5', 0, 1500, .5, 3), S('sine', 'C6', 0, 500, .15, 3), S('triangle', 'C2', 0, 1500, .5, 3)],
    levelup: ['C5', 'D5', 'E5', 'F5', 'G5', 'A5', 'B5'].map((n, i) => S('square', n, i * 60, 60, .45)).concat([S('square', 'C6', 420, 500, .5), S('square', 'E6', 420, 500, .35), S('square', 'G6', 420, 500, .35), S('triangle', 'C4', 420, 500, .8)]),
    victory: [S('sine', 'C5', 0, 180, .7), S('sine', 'C5', 200, 90, .7), S('sine', 'C5', 300, 90, .7), S('sine', 'C5', 400, 160, .7), S('sine', 'G#4', 580, 180, .7), S('sine', 'A#4', 780, 180, .7), S('sine', 'C5', 980, 120, .7), S('sine', 'A#4', 1110, 80, .7), S('sine', 'C5', 1200, 800, .8),
      S('triangle', 'C3', 0, 560, .6), S('triangle', 'G#2', 580, 200, .6), S('triangle', 'A#2', 780, 400, .6), S('triangle', 'C3', 1200, 800, .7)],
    steeldrum: ['G5', 'E5', 'C5', 'E5', 'G5', 'C6'].map((n, i) => S('sine', n, i * 120, 380, .7, 2)).concat(['G5', 'E5', 'C5', 'E5', 'G5', 'C6'].map((n, i) => S('sine', hz(n) * 2.01, i * 120, 200, .25, 2))),
    orchhit: [S('sawtooth', 'C4', 0, 500, .5, 2), S('sawtooth', 'G4', 0, 500, .4, 2), S('sawtooth', 'C5', 0, 500, .4, 2), S('sawtooth', 'E5', 0, 500, .35, 2), S('sawtooth', 'C3', 0, 500, .5, 2), { noise: true, t: 0, d: 250, v: .5, f: 3000 }],
    notify: [S('sine', 'E6', 0, 160, .7, 2), S('sine', 'A6', 140, 380, .7, 2)],
    sparkle: ['C6', 'G6', 'E6', 'C7', 'G7', 'E7', 'C8'].map((n, i) => S('sine', n, i * 45, 300, .35, 1)).concat([{ noise: true, t: 0, d: 500, v: .12, f: [9000, 14000], ft: 'highpass' }]),
    drumroll: Array.from({ length: 18 }, (_, i) => ({ noise: true, t: i * 45, d: 40, v: .25 + i * .03, f: 2500 })).concat([{ noise: true, t: 840, d: 1100, v: .8, f: [12000, 4000], ft: 'highpass' }, S('sine', [140, 60], 840, 260, .9)]),
    coin: [S('square', 'B5', 0, 70, .5), S('square', 'E6', 70, 380, .5)],
    secret: ['G5', 'F#5', 'D#5', 'A4', 'G#4', 'E5', 'G#5', 'C6'].map((n, i) => S('square', n, i * 110, 100, .45)),
    slots: Array.from({ length: 14 }, (_, i) => S('square', ['C6', 'E6', 'G6'][i % 3], i * 50, 40, .3)).concat([S('sine', 'C7', 720, 700, .6, 2), S('sine', 'E7', 820, 700, .5, 2), S('sine', 'G7', 920, 800, .5, 2)]),
    register: [{ noise: true, t: 0, d: 60, v: .7, f: 4000 }, { noise: true, t: 90, d: 40, v: .5, f: 6000 }, S('sine', 'E7', 160, 900, .7, 1), S('sine', 2637 * 2.76, 160, 200, .2, 1), S('sine', 'C7', 160, 900, .4, 1)],
    oneup: ['E5', 'G5', 'E6', 'C6', 'D6', 'G6'].map((n, i) => S('square', n, i * 90, 85, .45)),
    whoosh: [{ noise: true, t: 0, d: 600, v: .9, f: [300, 4000], ft: 'bandpass' }, S('sine', 'C6', 550, 400, .4, 2)],
    pop: [S('sine', [300, 1400], 0, 50, .9), S('sine', [400, 1700], 140, 50, .8), S('sine', 'G6', 220, 200, .35, 2)],
    swoosh: [S('sine', [200, 2400], 0, 350, .5), { noise: true, t: 0, d: 350, v: .4, f: [500, 6000], ft: 'bandpass' }, S('triangle', 'C7', 360, 300, .4)],
    applause: Array.from({ length: 70 }, (_, i) => ({ noise: true, t: Math.floor(i * 25 + Math.sin(i * 7.3) * 12 + 12), d: 20, v: .2 + .35 * Math.sin(i / 70 * Math.PI), f: 5000, ft: 'bandpass' })),
    heartbeat: [S('sine', [90, 50], 0, 120, 1), S('sine', [80, 45], 180, 140, .8), S('sine', [90, 50], 800, 120, 1), S('sine', [80, 45], 980, 140, .8)],
    thunder: [{ noise: true, t: 0, d: 2200, v: 1, f: [900, 120] }, S('sine', [70, 35], 0, 1600, .8)],
    sonar: [S('sine', 'C6', 0, 1600, .7, 2), S('sine', 'C6', 900, 900, .25, 2)],
    shutter: [{ noise: true, t: 0, d: 25, v: .9, f: 6000, ft: 'highpass' }, { noise: true, t: 90, d: 35, v: .7, f: 3000 }, S('sine', 'G6', 200, 150, .3, 2)],
    pad: [S('sine', 'C4', 0, 2400, .45, 700), S('sine', 'G4', 0, 2400, .4, 700), S('sine', 'E5', 200, 2200, .35, 700), S('sine', 'B5', 400, 2000, .25, 700), S('triangle', 'C3', 0, 2400, .3, 700)],
    lofi: [S('triangle', 'D4', 0, 1400, .45, 20), S('triangle', 'F4', 30, 1370, .4, 20), S('triangle', 'A4', 60, 1340, .4, 20), S('triangle', 'C5', 90, 1310, .35, 20), S('triangle', 'E5', 120, 1280, .3, 20), { noise: true, t: 0, d: 1400, v: .06, f: 2500 }],
    nightsky: ['A5', 'E6', 'B5', 'F#6', 'C#6', 'A6'].map((n, i) => S('sine', n, i * 260, 1200, .3, 200)),
    spooky: [S('sine', ['A4', 'D#5'].map(hz), 0, 900, .45, 300), S('sine', ['D#5', 'A4'].map(hz), 900, 900, .45, 100), S('triangle', 'A2', 0, 1800, .4, 400), S('triangle', 'D#3', 0, 1800, .3, 400)],
    // ---- retrowave pack
    neonarp: ARP(['A3', 'C4', 'E4', 'A4', 'C5', 'E5', 'A5', 'E5', 'C5', 'A4', 'E5', 'A5'], 75, 70, .55, 2600).concat(SS('A2', 0, 900, .7, 10, 900)),
    supersaw: [...SS('F4', 0, 700, .7, 6, [5000, 1500]), ...SS('A4', 0, 700, .6, 6, [5000, 1500]), ...SS('C5', 0, 700, .6, 6, [5000, 1500]), ...SS('F2', 0, 700, .8, 6, 900)],
    sunsetpad: [...SS('D4', 0, 2600, .55, 600, [400, 3200]), ...SS('F#4', 0, 2600, .5, 600, [400, 3200]), ...SS('A4', 0, 2600, .5, 600, [400, 3200]), ...SS('C#5', 150, 2450, .4, 600, [400, 3200]), S('triangle', 'D2', 0, 2600, .6, 400)],
    nightdrive: Array.from({ length: 8 }, (_, i) => ({ w: 'sawtooth', n: i % 2 ? 'E3' : 'E2', t: i * 110, d: 100, v: .7, f: 900, ft: 'lowpass' }))
      .concat(SS('B4', 0, 880, .45, 40, 2800), SS('E5', 0, 880, .4, 40, 2800), SS('G5', 440, 440, .4, 10, 2800)),
    gatedsnare: [{ noise: true, t: 0, d: 340, v: .85, f: 7000 }, S('sine', [220, 140], 0, 140, .9), S('sine', [180, 70], 420, 260, .9), { noise: true, t: 420, d: 340, v: .8, f: 7000 }],
    lasertoms: [S('sine', [520, 110], 0, 220, .9), S('sine', [420, 90], 160, 220, .9), S('sine', [320, 70], 320, 260, .9), S('sine', [240, 50], 480, 400, 1), { noise: true, t: 480, d: 300, v: .4, f: 6000 }],
    chromebass: [{ w: 'sawtooth', n: 'A1', t: 0, d: 900, v: .9, a: 4, f: [150, 3500], ft: 'lowpass' }, { w: 'sawtooth', n: 'A1', t: 0, d: 900, v: .6, a: 4, dt: 10, f: [150, 3500], ft: 'lowpass' }, S('square', 'A5', 780, 400, .35)],
    vhs: [S('sine', [880, 220], 0, 700, .6), S('sine', [890, 225], 0, 700, .4), { noise: true, t: 0, d: 700, v: .25, f: 5000, ft: 'highpass' }, ...SS('E4', 760, 600, .5, 10, 2500), ...SS('B4', 760, 600, .45, 10, 2500)],
    outrunlead: [['E5', 0, 220], ['G5', 240, 220], ['A5', 480, 220], ['B5', 720, 140], ['D6', 880, 140], ['E6', 1040, 700]]
      .flatMap(([n, t, d]) => [{ w: 'square', n, t, d, v: .35, a: 8, dt: -8 }, { w: 'sawtooth', n, t, d, v: .3, a: 8, dt: 8, f: 3000, ft: 'lowpass' }]).concat(SS('E3', 0, 1740, .5, 80, 1200)),
    epiano: [['A3', 0], ['C#4', 0], ['E4', 0], ['G#4', 0], ['B4', 90]].flatMap(([n, t]) => [S('sine', n, t, 1800, .45, 3), S('sine', hz(n) * 4, t, 220, .12, 2), S('sine', hz(n) * 1.003, t, 1800, .25, 3)]),
    stadium: [...SS('E3', 0, 1100, .75, 5, [6000, 1800]), ...SS('B3', 0, 1100, .65, 5, [6000, 1800]), ...SS('E4', 0, 1100, .6, 5, [6000, 1800]), { noise: true, t: 0, d: 900, v: .6, f: [12000, 3000], ft: 'highpass' }, S('sine', [120, 45], 0, 300, 1)],
    // Cyberpunk: a glitchy data burst over a sub drop, and a "neural sync" chord climb for big moments.
    netrunner: [{ noise: true, t: 0, d: 40, v: .55 }, { noise: true, t: 70, d: 30, v: .4 }, S('square', [2400, 300], 0, 90, .3), S('sine', [120, 40], 0, 420, 1, 2),
      ...['E5', 'G5', 'B5', 'E6', 'B5', 'G6'].map((n, i) => ({ w: 'square', n, t: 120 + i * 55, d: 45, v: .3, a: 2, f: 3200, ft: 'lowpass' })), ...SS('E3', 120, 650, .55, 8, 1400), S('sawtooth', 'B6', 470, 260, .2, 4)],
    neuralsync: [{ noise: true, t: 0, d: 120, v: .35 }, S('sine', [60, 30], 0, 900, 1, 4),
      ...SS('E3', 0, 1400, .5, 40, 900), ...SS('B3', 250, 1150, .45, 40, 1600), ...SS('E4', 500, 900, .45, 30, 2600), ...SS('G4', 750, 650, .4, 20, 3400),
      ...['E6', 'G6', 'B6', 'E7'].map((n, i) => ({ w: 'square', n, t: 900 + i * 60, d: 50, v: .22, a: 2 }))],
    gridrise: ['C4', 'E4', 'G4', 'B4', 'C5', 'E5', 'G5', 'B5', 'C6'].map((n, i) => ({ w: 'sawtooth', n, t: i * 70, d: 120, v: .35 + i * .03, a: 3, dt: i % 2 ? 7 : -7, f: 1200 + i * 450, ft: 'lowpass' }))
      .concat(SS('C5', 640, 900, .6, 10, [6000, 1500]), SS('E5', 640, 900, .5, 10, [6000, 1500]), SS('B5', 640, 900, .45, 10, [6000, 1500]), [{ noise: true, t: 640, d: 900, v: .45, f: [12000, 4000], ft: 'highpass' }]),
    // 🚂 Trains
    steamwhistle: (() => { const toot = (t, d) => ['F#4', 'A4', 'C#5'].flatMap(n => [{ w: 'triangle', n, t, d, v: .42, a: 45, dt: -7 }, { w: 'sawtooth', n, t, d, v: .1, a: 45, dt: 7, f: 2200 }]).concat([{ noise: true, t, d, v: .2, a: 30, f: 2100, ft: 'bandpass' }]); return toot(0, 380).concat(toot(520, 1250)); })(),
    choochoo: [0, 260, 480, 680, 860, 1020, 1170, 1310].flatMap((t, i) => [{ noise: true, t, d: 120, v: i % 2 ? .6 : .95, a: 6, f: 750, ft: 'bandpass' }, S('sine', [95, 50], t, 90, i % 2 ? .3 : .5, 3)])
      .concat(['G4', 'B4', 'D5'].flatMap(n => [{ w: 'triangle', n, t: 1480, d: 320, v: .4, a: 40, dt: -6 }, { w: 'triangle', n, t: 1900, d: 900, v: .4, a: 40, dt: 6 }]), [{ noise: true, t: 1480, d: 320, v: .18, a: 30, f: 2000, ft: 'bandpass' }, { noise: true, t: 1900, d: 900, v: .18, a: 30, f: 2000, ft: 'bandpass' }]),
    trainbell: [0, 480, 960, 1440].flatMap(t => [S('sine', 'E5', t, 900, .55, 2), S('sine', 659 * 2.01, t, 600, .22, 2), S('sine', 659 * 2.76, t, 380, .14, 2), S('triangle', 'E4', t, 500, .2, 2)]),
    dieselhorn: [[0, 650], [820, 1300]].flatMap(([t, d]) => ['D#4', 'F#4', 'A#4'].flatMap(n => [{ w: 'sawtooth', n, t, d, v: .32, a: 60, dt: -10, f: 1500 }, { w: 'sawtooth', n, t, d, v: .32, a: 60, dt: 10, f: 1500 }])),
    clickety: [0, 600, 1200, 1800].flatMap(t => [{ noise: true, t, d: 35, v: .9, f: 2600, ft: 'highpass' }, S('sine', [180, 70], t, 60, .45), { noise: true, t: t + 115, d: 35, v: .75, f: 2600, ft: 'highpass' }, S('sine', [180, 70], t + 115, 60, .4)]),
    synthwave: [S('sawtooth', 'F3', 0, 1100, .35, 60), S('sawtooth', 'A3', 0, 1100, .35, 60), S('sawtooth', 'C4', 0, 1100, .35, 60), S('sawtooth', 'E4', 0, 1100, .3, 60),
      S('triangle', 'C5', 0, 200, .8), S('triangle', 'E5', 220, 200, .8), S('triangle', 'A5', 440, 600, .8)]
  };
  let actx = null;
  // Sounds that ring out get a soft echo.
  const ECHO = { steamwhistle: [.3, .32], dieselhorn: [.32, .28], trainbell: [.2, .25], choochoo: [.3, .25], ding: [.18, .3], doorbell: [.2, .25], glock: [.16, .3], musicbox: [.22, .3], windchimes: [.25, .35], celesta: [.14, .3], crystal: [.2, .35],
    harp: [.16, .3], piano: [.22, .25], neonarp: [.225, .4], supersaw: [.3, .35], sunsetpad: [.33, .45], nightdrive: [.22, .3], gatedsnare: [.09, .2], lasertoms: [.16, .35],
    chromebass: [.25, .25], netrunner: [.18, .35], neuralsync: [.3, .4], vhs: [.3, .35], outrunlead: [.24, .42], epiano: [.28, .4], stadium: [.3, .3], gridrise: [.21, .38], synthwave: [.25, .3], kalimba: [.18, .3], pad: [.3, .4], nightsky: [.3, .45], lofi: [.25, .3], sonar: [.35, .35], fmbell: [.2, .3], sparkle: [.12, .3], spooky: [.3, .4], churchbell: [.3, .3] };
  // Loudness balance: lifts the quiet sounds so the library plays at a similar level.
  const GAIN = { clickety: 1.5, choochoo: 1.4, steamwhistle: 2.2, trainbell: 1.6, dieselhorn: 1.7, applause: 5, shutter: 2.6, keyclick: 2.6, whoosh: 2.4, radio: 1.9, alarm: 1.9, neonarp: 1.8, pop: 1.8, drumroll: 1.7, swoosh: 1.6, gridrise: 1.5,
    bubble: 1.5, oneup: 1.5, secret: 1.5, scratch: 1.5, pad: 1.4, nightsky: 1.4, typewriter: 1.4, rally: 1.4, fmbrass: 1.3, vhs: 1.3, outrunlead: 1.3, supersaw: 1.3, nightdrive: 1.3, pcspeaker: 1.3, beeper: 1.3 };
  const RANDOM_POOL = () => Object.keys(SONGS).filter(k => !['ambient', 'thunder', 'heartbeat', 'applause', 'drumroll', 'gunshot', 'alarm'].includes(k));
  function playSynth(name, volume) {
    if (name === 'random') { const pool = RANDOM_POOL(); name = pool[Math.floor(Math.random() * pool.length)]; }
    const song = SONGS[name]; if (!song) return;
    try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    if (actx.state === 'suspended') actx.resume().catch(() => {});
    const t0 = actx.currentTime + 0.03, master = actx.createGain();
    master.gain.value = Math.max(0, Math.min(1, volume == null ? .7 : volume)) * .22 * (GAIN[name] || 1);
    const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = name === 'synthwave' ? 1800 : 9000;
    master.connect(lp); lp.connect(actx.destination);
    if (ECHO[name]) {
      const dl = actx.createDelay(1), fb = actx.createGain(), wet = actx.createGain();
      dl.delayTime.value = ECHO[name][0]; fb.gain.value = ECHO[name][1]; wet.gain.value = .5;
      lp.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(actx.destination);
    }
    for (const n of song) {
      const start = t0 + n.t / 1000, end = start + n.d / 1000;
      const g = actx.createGain();
      g.gain.setValueAtTime(0, start); g.gain.linearRampToValueAtTime(n.v, start + (n.a || 4) / 1000);
      g.gain.setValueAtTime(n.v, Math.max(start + .005, end - .04)); g.gain.linearRampToValueAtTime(0, end);
      g.connect(master);
      let src;
      if (n.noise) {
        const buf = actx.createBuffer(1, Math.ceil(actx.sampleRate * n.d / 1000), actx.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
        src = actx.createBufferSource(); src.buffer = buf;
      } else {
        src = actx.createOscillator(); src.type = n.w; if (n.dt) src.detune.value = n.dt;
        if (Array.isArray(n.n)) { src.frequency.setValueAtTime(n.n[0], start); src.frequency.exponentialRampToValueAtTime(n.n[1], end); }
        else src.frequency.value = hz(n.n);
      }
      if (n.f) { // optional per-note filter (number, or [from, to] sweep)
        const fl = actx.createBiquadFilter(); fl.type = n.ft || 'lowpass';
        if (Array.isArray(n.f)) { fl.frequency.setValueAtTime(n.f[0], start); fl.frequency.exponentialRampToValueAtTime(n.f[1], end); } else fl.frequency.value = n.f;
        src.connect(fl); fl.connect(g);
      } else src.connect(g);
      src.start(start); src.stop(end + .02);
    }
  }

  root.RetroFX = { pattern, applyDecor, applyFrame, injectCss, drawParticle, particleInit, playSynth, SONGS };
})(window);
