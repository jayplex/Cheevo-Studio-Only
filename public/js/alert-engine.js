// Alert engine: rule matching, rendering, animation, effects, sound and the background-removing media layer.
// Used by the OBS alerts overlay and by the designer's live preview, so what you design is exactly what plays.
(function (root) {
  'use strict';
  const D = root.Defaults;
  // Canvas the alerts are laid out on: the alerts overlay's Browser Source size (Alerts → Overlay canvas).
  let STAGE_W = 1920, STAGE_H = 1080;
  function setStageSize(w, h) { STAGE_W = Math.max(200, Math.round(+w) || 1920); STAGE_H = Math.max(100, Math.round(+h) || 1080); }

  // ------------------------------------------------------------ fonts
  const loadedFonts = new Set();
  function loadFont(name) {
    // Every font in the picker ships in /fonts (works offline in OBS); anything else falls back to Google Fonts.
    if (!name || loadedFonts.has(name) || D.SYSTEM_FONTS.includes(name) || D.FONTS.includes(name)) return;
    loadedFonts.add(name);
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(name).replace(/%20/g, '+') + ':wght@400;600;700;800&display=swap';
    document.head.appendChild(l);
  }
  const fontStack = n => `'${n}', system-ui, sans-serif`;

  // ------------------------------------------------------------ tokens + rules
  function tokens(p) {
    const a = p.achievement || {}, ctx = p.ctx || {}, g = ctx.game || {}, u = ctx.user || {};
    // Set mastery counts the mastered set; everything else counts the core game.
    const t = (p.kind === 'mastery' && p.set && p.set.totals) || ctx.totals || {};
    const isGame = p.kind === 'mastery' || p.kind === 'beaten';
    return {
      title: isGame ? (g.title || '') : (a.title || ''), description: a.description || '',
      points: a.points ?? '', trueRatio: a.trueRatio ?? '', game: a.gameTitle || g.title || '', console: a.console || g.console || '',
      set: (p.set && p.set.title) || a.set || 'Core', setType: (p.set && p.set.type) || a.setType || 'core', type: (a.type || '').replace('_', ' '),
      unlockRate: a.unlockRate == null ? '?' : a.unlockRate, rarity: '', rarityIcon: '', // full-edition tokens: blank here, so imported styles don't show them raw
      earned: t.earned ?? '', total: t.count ?? '', percent: t.percent ?? '', gamePoints: t.points ?? '',
      count: p.count ?? '', totalPoints: p.totalPoints ?? '',
      user: u.name || '', rank: u.rank ?? '', userPoints: u.points ?? ''
    };
  }
  const fill = (tpl, tk) => String(tpl || '').replace(/\{(\w+)\}/g, (m, k) => (k in tk ? tk[k] : m));

  // Which set an alert is about: core / bonus / specialty / exclusive.
  function setTypeOf(p) {
    if (p.kind === 'mastery') return (p.set && p.set.type) || 'core';
    if (p.kind === 'achievement') { const a = p.achievement || {}; return a.setType || (a.set && a.set !== 'Core' ? 'bonus' : 'core'); }
    return 'core';
  }
  function setMatches(want, type) {
    if (!want || want === 'any') return true;
    if (want === 'core') return type === 'core';
    if (want === 'subset') return type !== 'core';
    return type === want; // bonus | specialty | exclusive
  }
  function matches(style, p) {
    const m = style.match || {};
    if (m.kind !== p.kind) return false;
    if (!setMatches(m.set, setTypeOf(p))) return false;
    if (p.kind !== 'achievement') return true;
    const a = p.achievement || {};
    if (m.minPoints > 0 && !(a.points >= m.minPoints)) return false;
    if (m.maxPoints > 0 && !(a.points <= m.maxPoints)) return false;
    if (m.types && m.types.length && !m.types.includes(a.type || 'none')) return false;
    if (m.maxUnlockRate > 0 && !(a.unlockRate != null && a.unlockRate <= m.maxUnlockRate)) return false;
    return true;
  }
  // First enabled style whose rule matches wins (list order = priority).
  function pickStyle(styles, p, forcedId) {
    if (forcedId) { const f = styles.find(s => s.id === forcedId); if (f) return f; }
    return styles.find(s => s.enabled && matches(s, p))
      || styles.find(s => s.enabled && s.match.kind === p.kind)
      || (p.kind === 'batch' ? null : D.makeStyle({ match: { kind: p.kind } }));
  }

  // ------------------------------------------------------------ CSS (injected once)
  const CSS = `
.ce-stage{position:absolute;left:0;top:0;transform-origin:0 0;overflow:hidden;pointer-events:none}
.ce-wrap{position:absolute;will-change:transform}
.ce-alert{position:relative;display:flex;align-items:center;gap:22px;box-sizing:border-box;width:var(--w);padding:18px 24px;
  background:var(--bg);border:var(--bw) solid var(--border);border-radius:var(--r);opacity:var(--op);
  box-shadow:0 12px 40px var(--shadow),0 0 var(--glow-size) var(--glow);overflow:hidden;color:var(--text)}
.ce-badge{flex:none;width:var(--bs);height:var(--bs);position:relative;z-index:1}
.ce-badge img{width:100%;height:100%;object-fit:cover;display:block;border-radius:var(--br);image-rendering:auto}
.ce-badge.ring img{box-shadow:0 0 0 3px var(--heading),0 0 18px var(--glow)}
.ce-text{flex:1;min-width:0;position:relative;z-index:1;display:flex;flex-direction:column;gap:4px}
.ce-heading{font-family:var(--fh);font-size:var(--hs);color:var(--heading);font-weight:var(--fw);letter-spacing:var(--ls);text-transform:var(--tt)}
.ce-title{font-family:var(--ft);font-size:var(--ts);color:var(--title);font-weight:var(--fw);line-height:1.1}
.ce-body{font-family:var(--fb);font-size:var(--bsz);color:var(--text);line-height:1.25}
.ce-footer{font-family:var(--fb);font-size:calc(var(--bsz)*.8);color:var(--text);opacity:.75}
.ce-heading:empty,.ce-title:empty,.ce-body:empty,.ce-footer:empty,.ce-pill:empty{display:none}
.ce-pill{flex:none;position:relative;z-index:1;font-family:var(--ft);font-weight:800;font-size:calc(var(--ts)*.8);color:var(--pill);background:var(--pill-bg);padding:6px 14px;border-radius:999px}
.ce-outline .ce-heading,.ce-outline .ce-title,.ce-outline .ce-body,.ce-outline .ce-footer{-webkit-text-stroke:var(--ow) var(--oc);paint-order:stroke fill}
.ce-tshadow .ce-title,.ce-tshadow .ce-heading{text-shadow:0 2px 8px rgba(0,0,0,.5)}
.ce-shine{position:absolute;inset:0;z-index:2;pointer-events:none;background:linear-gradient(105deg,transparent 35%,rgba(255,255,255,.45) 50%,transparent 65%);transform:translateX(-120%)}
.ce-shine.go{animation:ce-shine 1.1s ease-in-out forwards}
@keyframes ce-shine{to{transform:translateX(120%)}}
.ce-pulse{animation:ce-pulse 1.4s ease-in-out infinite}
@keyframes ce-pulse{50%{box-shadow:0 12px 40px var(--shadow),0 0 calc(var(--glow-size)*2 + 10px) var(--glow)}}
/* layouts */
.ce-layout-stacked{flex-direction:column;text-align:center;padding:30px 34px 26px}
.ce-layout-stacked .ce-pill{position:absolute;top:16px;right:16px}
.ce-layout-banner{padding:14px 28px}
.ce-layout-banner .ce-text{flex-direction:row;flex-wrap:wrap;align-items:baseline;column-gap:16px}
.ce-layout-banner .ce-heading{flex-basis:100%}
.ce-layout-toast{padding:10px 22px 10px 10px;gap:14px}
.ce-layout-toast .ce-text{gap:1px}
.ce-layout-pixel{border-style:solid;box-shadow:0 0 0 var(--bw) #000,0 0 0 calc(var(--bw)*2) var(--border),8px 8px 0 calc(var(--bw)*2) rgba(0,0,0,.6);image-rendering:pixelated}
.ce-layout-pixel .ce-badge img{image-rendering:pixelated}
.ce-layout-pill{padding:8px 34px 8px 8px;gap:18px}
.ce-gbg{position:absolute;inset:0;z-index:0;pointer-events:none;background-size:cover;background-position:center;border-radius:inherit}
.ce-gart{flex:none;position:relative;z-index:1;display:block;object-fit:contain;max-height:var(--gas);max-width:calc(var(--gas)*1.8);filter:drop-shadow(0 4px 10px rgba(0,0,0,.45))}
.ce-layout-stacked .ce-gart{order:-1;max-width:80%}
.ce-media{position:absolute;left:50%;top:50%;transform-origin:center}
.ce-media video,.ce-media img,.ce-media canvas{display:block}
.ce-flash{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none}
.ce-confetti{position:absolute;inset:0;pointer-events:none}
`;
  function injectCss() {
    if (document.getElementById('ce-css')) return;
    const s = document.createElement('style'); s.id = 'ce-css'; s.textContent = CSS; document.head.appendChild(s);
  }

  // ------------------------------------------------------------ background remover (WebGL keyer)
  const VS = 'attribute vec2 p;varying vec2 uv;void main(){uv=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';
  const FS = `precision mediump float;varying vec2 uv;uniform sampler2D tex;uniform vec2 px;uniform vec3 key;
uniform int mode;uniform float sim,smth,spill,thr,soft,feather;
vec2 cbcr(vec3 c){return vec2(-.168736*c.r-.331264*c.g+.5*c.b,.5*c.r-.418688*c.g-.081312*c.b);}
float amask(vec3 c){
  if(mode==1){float d=distance(cbcr(c),cbcr(key));return smoothstep(sim*.5,sim*.5+smth*.5+.0001,d);}
  if(mode==2){float m=max(c.r,max(c.g,c.b));return smoothstep(thr,thr+soft+.0001,m);}
  if(mode==3){float m=1.-min(c.r,min(c.g,c.b));return smoothstep(thr,thr+soft+.0001,m);}
  return 1.;}
void main(){
  vec4 c=texture2D(tex,uv);
  float a=amask(c.rgb);
  if(feather>0.){vec2 o=px*feather;
    a=(a*2.+amask(texture2D(tex,uv+vec2(o.x,0.)).rgb)+amask(texture2D(tex,uv-vec2(o.x,0.)).rgb)+amask(texture2D(tex,uv+vec2(0.,o.y)).rgb)+amask(texture2D(tex,uv-vec2(0.,o.y)).rgb))/6.;}
  vec3 rgb=c.rgb;
  if(mode==1&&spill>0.){float d=distance(cbcr(c.rgb),cbcr(key));float s=pow(clamp(d/(sim*.5+smth*.5+spill*.3+.0001),0.,1.),1.5);
    float l=dot(rgb,vec3(.2126,.7152,.0722));rgb=mix(mix(vec3(l),rgb,s),rgb,1.-spill);}
  a*=c.a;gl_FragColor=vec4(rgb*a,a);}`;

  function hexToRgb(h) {
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(h || '');
    return m ? [parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255] : [0, 1, 0];
  }
  const toHex = (r, g, b) => '#' + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('');

  // Guess the background colour from the frame's border: the most common colour bucket along the edges.
  function detectKeyColor(source) {
    const w = source.videoWidth || source.naturalWidth || source.width, h = source.videoHeight || source.naturalHeight || source.height;
    if (!w || !h) return null;
    const c = document.createElement('canvas'); c.width = 64; c.height = Math.max(1, Math.round(64 * h / w));
    const x = c.getContext('2d', { willReadFrequently: true });
    try { x.drawImage(source, 0, 0, c.width, c.height); } catch (e) { return null; }
    let data; try { data = x.getImageData(0, 0, c.width, c.height).data; } catch (e) { return null; }
    const buckets = new Map();
    const add = (i) => {
      if (data[i + 3] < 200) return;
      const k = (data[i] >> 4) + ',' + (data[i + 1] >> 4) + ',' + (data[i + 2] >> 4);
      const b = buckets.get(k) || { n: 0, r: 0, g: 0, b: 0 };
      b.n++; b.r += data[i]; b.g += data[i + 1]; b.b += data[i + 2]; buckets.set(k, b);
    };
    for (let i = 0; i < c.width; i++) { add(i * 4); add(((c.height - 1) * c.width + i) * 4); }
    for (let j = 0; j < c.height; j++) { add(j * c.width * 4); add((j * c.width + c.width - 1) * 4); }
    let best = null, total = 0; for (const b of buckets.values()) { total += b.n; if (!best || b.n > best.n) best = b; }
    if (!best) return null;
    const hex = toHex(best.r / best.n, best.g / best.n, best.b / best.n);
    detectKeyColor.share = best.n / total; // how much of the border is that one colour (1 = a solid background)
    return hex;
  }
  // Loads a file and looks at its border: {color, mode, solid} where solid means a flat background worth removing.
  function analyzeBackground(url) {
    return new Promise(resolve => {
      const video = isVideo(url);
      const el = video ? document.createElement('video') : new Image();
      el.crossOrigin = 'anonymous'; el.muted = true; el.preload = 'auto';
      const done = () => {
        const color = detectKeyColor(el); const share = detectKeyColor.share || 0;
        resolve(color ? { color, mode: suggestMode(color), solid: share >= 0.6, share, width: el.videoWidth || el.naturalWidth || 0 } : null);
      };
      setTimeout(() => resolve(null), 8000);
      if (video) {
        el.addEventListener('loadeddata', () => { el.currentTime = Math.min(0.5, (el.duration || 1) / 3); }, { once: true });
        el.addEventListener('seeked', done, { once: true });
        el.addEventListener('error', () => resolve(null), { once: true });
      } else { el.onload = done; el.onerror = () => resolve(null); }
      el.src = url;
    });
  }
  // What the detected colour suggests: near-black → black mode, near-white → white mode, else chroma.
  function suggestMode(hex) {
    const [r, g, b] = hexToRgb(hex), mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    if (mx < 0.15) return 'black';
    if (mn > 0.88) return 'white';
    return 'chroma';
  }

  class Keyer {
    constructor(source, key) {
      this.source = source; this.key = Object.assign({}, key);
      this.canvas = document.createElement('canvas');
      const gl = this.gl = this.canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true });
      if (!gl) { this.failed = true; return; }
      const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
      const pr = this.prog = gl.createProgram();
      gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
      const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.tex);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      this.u = {}; for (const n of ['key', 'mode', 'sim', 'smth', 'spill', 'thr', 'soft', 'feather', 'px']) this.u[n] = gl.getUniformLocation(pr, n);
      this.running = false;
    }
    setKey(key) { this.key = Object.assign({}, key); }
    frame() {
      const s = this.source, gl = this.gl;
      const w = s.videoWidth || s.naturalWidth, h = s.videoHeight || s.naturalHeight;
      if (!w || !h) return;
      if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; gl.viewport(0, 0, w, h); }
      if (this.key.auto && !this.autoColor) {
        this.autoColor = detectKeyColor(s);
        if (this.autoColor && this.onDetect) this.onDetect(this.autoColor);
      }
      const k = this.key, mode = { chroma: 1, black: 2, white: 3 }[k.mode] || 0;
      const col = (k.auto && this.autoColor) || k.color;
      try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, s); } catch (e) { return; }
      gl.uniform3fv(this.u.key, hexToRgb(col)); gl.uniform1i(this.u.mode, mode);
      gl.uniform1f(this.u.sim, +k.similarity || 0); gl.uniform1f(this.u.smth, +k.smoothness || 0); gl.uniform1f(this.u.spill, +k.spill || 0);
      gl.uniform1f(this.u.thr, +k.threshold || 0); gl.uniform1f(this.u.soft, +k.softness || 0); gl.uniform1f(this.u.feather, +k.feather || 0);
      gl.uniform2f(this.u.px, 1 / w, 1 / h);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    start() {
      this.running = true;
      const tick = () => { if (!this.running) return; this.frame(); requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    }
    stop() { this.running = false; }
  }

  // Plays a sound file with trimming: start partway in, stop after a set length, fade in / out, optionally loop
  // until the length is used up. Returns { stop() }.
  function playClip(url, o) {
    o = o || {};
    const au = new Audio(url), vol = Math.max(0, Math.min(1, o.volume == null ? .7 : +o.volume));
    const start = Math.max(0, +o.startMs || 0) / 1000, len = Math.max(0, +o.lengthMs || 0), fin = Math.max(0, +o.fadeInMs || 0), fout = Math.max(0, +o.fadeOutMs || 0);
    let timer = 0, t0 = 0, stopped = false;
    au.loop = !!o.loop && len > 0; au.volume = fin ? 0 : vol;
    const tick = () => {
      if (stopped) return;
      const el = performance.now() - t0;
      let v = vol;
      if (fin && el < fin) v *= el / fin;
      const total = len || (isFinite(au.duration) ? (au.duration - start) * 1000 : 0);
      if (fout && total && el > total - fout) v *= Math.max(0, (total - el) / fout);
      au.volume = Math.max(0, Math.min(1, v));
      if (len && el >= len) { api.stop(); return; }
      timer = requestAnimationFrame(tick);
    };
    const go = () => { if (stopped) return; try { au.currentTime = start; } catch (e) { /* not seekable yet */ } t0 = performance.now(); au.play().catch(() => {}); timer = requestAnimationFrame(tick); };
    const api = { audio: au, stop() { stopped = true; cancelAnimationFrame(timer); au.pause(); } };
    au.addEventListener('ended', () => { if (!au.loop) api.stop(); });
    const begin = () => { if (start && au.readyState < 1) au.addEventListener('loadedmetadata', go, { once: true }); else go(); };
    if (+o.delayMs > 0) setTimeout(begin, +o.delayMs); else begin();
    return api;
  }
  const isVideo = url => /\.(webm|mp4|mov)(\?|$)/i.test(url || '');

  // Builds the uploaded animation, keyed if asked. Returns {el, source, keyer, ready:Promise, duration()}.
  function createMedia(media, opts) {
    opts = opts || {};
    const holder = document.createElement('div');
    holder.className = 'ce-media';
    let source;
    if (isVideo(media.url)) {
      source = document.createElement('video');
      source.muted = !!opts.muteVideo; source.playsInline = true; source.preload = 'auto'; source.loop = !!media.loop;
      source.crossOrigin = 'anonymous';
    } else {
      source = new Image(); source.crossOrigin = 'anonymous'; source.decoding = 'async';
    }
    source.src = media.url;
    const key = media.key || { mode: 'none' };
    let keyer = null;
    if (key.mode === 'chroma' || key.mode === 'black' || key.mode === 'white') {
      keyer = new Keyer(source, key);
      if (keyer.failed) { keyer = null; holder.appendChild(source); }
      else holder.appendChild(keyer.canvas);
    } else {
      holder.appendChild(source);
      if (key.mode === 'screen') holder.style.mixBlendMode = 'screen';
    }
    const ready = new Promise(res => {
      if (source.tagName === 'VIDEO') { source.addEventListener('loadeddata', res, { once: true }); source.addEventListener('error', res, { once: true }); }
      else if (source.complete && source.naturalWidth) res(); else { source.onload = res; source.onerror = res; }
      setTimeout(res, 4000);
    });
    if (media.pixelated) { source.style.imageRendering = 'pixelated'; if (keyer) keyer.canvas.style.imageRendering = 'pixelated'; }
    let anchor = null, k = 1; // k: extra scale when the alert is fitted to the canvas
    const place = () => {
      const w = source.videoWidth || source.naturalWidth || 0;
      const s = (+media.scale || 1) * k;
      if (anchor) { holder.style.left = anchor[0] + 'px'; holder.style.top = anchor[1] + 'px'; }
      holder.dataset.fit = k;
      holder.style.transform = `translate(calc(-50% + ${(+media.x || 0) * k}px), calc(-50% + ${(+media.y || 0) * k}px)) scale(${s})`;
      if (!w) holder.style.width = '0';
      else holder.style.width = '';
    };
    return {
      el: holder, source, keyer, ready, place, setAnchor(x, y, fit) { anchor = [x, y]; if (fit) k = fit; place(); },
      size() { return [source.videoWidth || source.naturalWidth || 0, source.videoHeight || source.naturalHeight || 0]; },
      play() { place(); if (keyer) keyer.start(); if (source.tagName === 'VIDEO') { source.currentTime = 0; const pr = source.play(); if (pr) pr.catch(() => { source.muted = true; source.play().catch(() => {}); }); } },
      stop() { if (keyer) keyer.stop(); if (source.tagName === 'VIDEO') source.pause(); },
      durationMs() { return source.tagName === 'VIDEO' && isFinite(source.duration) && !media.loop ? source.duration * 1000 : 0; }
    };
  }

  // ------------------------------------------------------------ animations
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  function inFrames(type, el) {
    const d = 320;
    switch (type) {
      case 'fade': return [{ opacity: 0 }, { opacity: 1 }];
      case 'slide-up': return [{ transform: `translateY(${d}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }];
      case 'slide-down': return [{ transform: `translateY(-${d}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }];
      case 'slide-left': return [{ transform: `translateX(${d + 200}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }];
      case 'slide-right': return [{ transform: `translateX(-${d + 200}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }];
      case 'zoom': return [{ transform: 'scale(.3)', opacity: 0 }, { transform: 'none', opacity: 1 }];
      case 'pop': return [{ transform: 'scale(0)', opacity: 0 }, { transform: 'scale(1.12)', opacity: 1, offset: .65 }, { transform: 'scale(.97)', offset: .85 }, { transform: 'none', opacity: 1 }];
      case 'bounce': return [{ transform: 'translateY(-260px)', opacity: 0 }, { transform: 'translateY(0)', opacity: 1, offset: .5 }, { transform: 'translateY(-40px)', offset: .68 }, { transform: 'translateY(0)', offset: .82 }, { transform: 'translateY(-10px)', offset: .92 }, { transform: 'none', opacity: 1 }];
      case 'drop': return [{ transform: 'translateY(-700px)' }, { transform: 'translateY(0)', offset: .6 }, { transform: 'translateY(-24px)', offset: .78 }, { transform: 'none' }];
      case 'flip': return [{ transform: 'perspective(900px) rotateX(90deg)', opacity: 0 }, { transform: 'perspective(900px) rotateX(-12deg)', opacity: 1, offset: .7 }, { transform: 'none', opacity: 1 }];
      case 'spin': return [{ transform: 'rotate(-200deg) scale(.2)', opacity: 0 }, { transform: 'none', opacity: 1 }];
      case 'blur': return [{ filter: 'blur(24px)', opacity: 0, transform: 'scale(1.15)' }, { filter: 'blur(0)', opacity: 1, transform: 'none' }];
      case 'glitch': { // digital glitch: RGB-split slices jump around, then lock in
        const K = (o, x, clip, hue, op) => ({ offset: o, transform: `translateX(${x}px) skewX(${x / 4}deg)`, clipPath: clip, filter: `hue-rotate(${hue}deg) drop-shadow(${-x / 3}px 0 0 #ff003c) drop-shadow(${x / 3}px 0 0 #00f0ff)`, opacity: op });
        return [K(0, -60, 'inset(40% 0 45% 0)', 90, 0), K(.08, 40, 'inset(10% 0 70% 0)', -60, 1), K(.16, -30, 'inset(60% 0 10% 0)', 120, 1), K(.24, 24, 'inset(0 0 0 0)', 0, .4),
          K(.32, -18, 'inset(30% 0 30% 0)', 200, 1), K(.42, 12, 'inset(0 0 55% 0)', -30, 1), K(.52, -8, 'inset(0 0 0 0)', 0, .7), K(.62, 6, 'inset(70% 0 0 0)', 60, 1),
          K(.74, -3, 'inset(0 0 0 0)', 0, 1), { offset: 1, transform: 'none', clipPath: 'inset(0 0 0 0)', filter: 'none', opacity: 1 }];
      }
      case 'expand': {
        const cut = Math.max(0, el.offsetWidth - el.offsetHeight);
        return [{ clipPath: `inset(0 ${cut}px 0 0 round 999px)`, transform: 'scale(0)', opacity: 0 },
          { clipPath: `inset(0 ${cut}px 0 0 round 999px)`, transform: 'scale(1)', opacity: 1, offset: .35 },
          { clipPath: 'inset(0 0px 0 0 round 999px)', transform: 'none', opacity: 1 }];
      }
      default: return [{ opacity: 1 }, { opacity: 1 }];
    }
  }
  function outFrames(type, el) {
    if (type === 'shrink') {
      const cut = Math.max(0, el.offsetWidth - el.offsetHeight);
      return [{ clipPath: 'inset(0 0px 0 0 round 999px)', transform: 'none', opacity: 1 }, { clipPath: `inset(0 ${cut}px 0 0 round 999px)`, transform: 'scale(1)', opacity: 1, offset: .6 }, { clipPath: `inset(0 ${cut}px 0 0 round 999px)`, transform: 'scale(0)', opacity: 0 }];
    }
    if (type === 'zoom') return [{ transform: 'none', opacity: 1 }, { transform: 'scale(1.4)', opacity: 0 }];
    if (type === 'none') return [{ opacity: 1 }, { opacity: 0 }];
    return inFrames(type, el).slice().reverse().map((f, i, arr) => { const o = Object.assign({}, f); if ('offset' in o) o.offset = 1 - o.offset; return o; });
  }

  // ------------------------------------------------------------ effects
  function confetti(stage, x, y, count, colors, before, shape) {
    const FX = root.RetroFX;
    const c = document.createElement('canvas'); c.className = 'ce-confetti'; c.width = STAGE_W; c.height = STAGE_H;
    stage.insertBefore(c, before && before.parentNode === stage ? before : null);
    const ctx = c.getContext('2d'), cols = String(colors || '#fff').split(',').map(s => s.trim()).filter(Boolean);
    shape = shape || 'confetti';
    const parts = Array.from({ length: count }, () => FX.particleInit(shape, x, y, cols));
    const t0 = performance.now();
    (function step(t) {
      const life = (t - t0) / 3200;
      ctx.clearRect(0, 0, STAGE_W, STAGE_H);
      if (life >= 1) { c.remove(); return; }
      ctx.globalAlpha = Math.min(1, (1 - life) * 2);
      for (const p of parts) {
        p.vy += p.g; p.vx *= p.drag; p.vy *= p.drag; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        FX.drawParticle(ctx, p, shape);
      }
      requestAnimationFrame(step);
    })(t0);
  }
  function flash(stage) {
    const f = document.createElement('div'); f.className = 'ce-flash'; stage.appendChild(f);
    f.animate([{ opacity: .7 }, { opacity: 0 }], { duration: 500, easing: 'ease-out' }).onfinish = () => f.remove();
  }

  // ------------------------------------------------------------ build + play one alert
  // [x, y, translateX%, translateY%] for each anchor on the current canvas.
  function anchorPoint(name) {
    const m = Math.min(40, Math.round(Math.min(STAGE_W, STAGE_H) * 0.04)), W = STAGE_W, H = STAGE_H;
    const col = { left: [m, 0], center: [W / 2, -50], right: [W - m, -100] }, row = { top: [m, 0], middle: [H / 2, -50], bottom: [H - m, -100] };
    const [r, c] = name === 'center' ? ['middle', 'center'] : (name || 'bottom-center').split('-');
    const cx = col[c] || col.center, ry = row[r] || row.bottom;
    return [cx[0], ry[0], cx[1], ry[1]];
  }

  function build(style, p) {
    const c = style.colors, f = style.fonts, b = style.badge, tk = tokens(p);
    [f.heading, f.title, f.body].forEach(loadFont);
    const wrap = document.createElement('div'); wrap.className = 'ce-wrap';
    const [ax, ay, tx, ty] = anchorPoint(style.position.anchor);
    wrap.style.left = (ax + (+style.position.x || 0)) + 'px';
    wrap.style.top = (ay + (+style.position.y || 0)) + 'px';
    wrap.style.transform = `translate(${tx}%, ${ty}%) scale(${+style.position.scale || 1})`;
    wrap.style.transformOrigin = `${-tx}% ${-ty}%`;

    const el = document.createElement('div');
    el.className = `ce-alert ce-layout-${style.layout}` + (f.outlineSize > 0 ? ' ce-outline' : '') + (f.textShadow ? ' ce-tshadow' : '');
    const v = {
      '--w': (+style.position.width || 600) + 'px',
      '--bg': c.gradient ? `linear-gradient(${+c.angle || 0}deg, ${c.bg}, ${c.bg2})` : c.bg,
      '--border': c.border, '--bw': (+c.borderWidth || 0) + 'px', '--r': (+c.radius || 0) + 'px', '--op': c.opacity ?? 1,
      '--shadow': c.shadow, '--glow': c.glow, '--glow-size': (+c.glowSize || 0) + 'px',
      '--heading': c.heading, '--title': c.title, '--text': c.text, '--pill': c.pill, '--pill-bg': c.pillBg,
      '--fh': fontStack(f.heading), '--ft': fontStack(f.title), '--fb': fontStack(f.body),
      '--hs': f.headingSize + 'px', '--ts': f.titleSize + 'px', '--bsz': f.bodySize + 'px', '--fw': f.weight || 700,
      '--ls': (+f.letterSpacing || 0) + 'px', '--tt': f.uppercaseHeading ? 'uppercase' : 'none',
      '--oc': f.outline, '--ow': (+f.outlineSize || 0) + 'px',
      '--bs': (+b.size || 80) + 'px', '--br': b.shape === 'circle' ? '50%' : b.shape === 'rounded' ? '18%' : '0'
    };
    for (const k in v) el.style.setProperty(k, v[k]);

    // LaunchBox artwork for the current game (when the game is linked to a LaunchBox library).
    const ga = style.gameArt || {}, artOf = t => (p.ctx && p.ctx.game && p.ctx.game.art && p.ctx.game.art[t]) || '';
    const badgeArt = ga.image && ga.image !== 'none' && ga.placement === 'badge' ? artOf(ga.image) : '';
    const img = badgeArt || (p.kind === 'achievement' ? p.achievement && p.achievement.badge
      : (p.kind === 'mastery' && p.set && !p.set.isCore && p.set.badge) || (p.ctx && p.ctx.game && ((p.ctx.game.preferLb && (artOf('square') || artOf('box'))) || p.ctx.game.icon)))
      || (p.kind === 'batch' && p.achievements && p.achievements[p.achievements.length - 1].badge) || '';
    const textOrder = ['heading', 'title', 'body', 'footer'];
    el.innerHTML = (b.show && img ? `<div class="ce-badge${b.ring ? ' ring' : ''}"><img alt=""></div>` : '') +
      '<div class="ce-text">' + textOrder.map(k => `<div class="ce-${k}"></div>`).join('') + '</div><div class="ce-pill"></div>' +
      (style.effects.shine ? '<div class="ce-shine"></div>' : '');
    if (b.show && img) { const im = el.querySelector('.ce-badge img'); im.src = img; if (badgeArt || String(img).startsWith('/launchbox/')) im.style.objectFit = 'contain'; if (b.filter && b.filter !== 'none') im.className = 'bf-' + b.filter; }
    const sideArt = ga.image && ga.image !== 'none' && ga.placement !== 'badge' ? artOf(ga.image) : '';
    if (sideArt) {
      const gi = document.createElement('img'); gi.className = 'ce-gart'; gi.src = sideArt; el.style.setProperty('--gas', (+ga.size || 110) + 'px');
      if (ga.placement === 'left') el.insertBefore(gi, el.firstChild); else el.insertBefore(gi, el.querySelector('.ce-pill'));
    }
    const bgArt = ga.background && ga.background !== 'none' ? artOf(ga.background) : '';
    if (bgArt) { const bg = document.createElement('div'); bg.className = 'ce-gbg'; bg.style.backgroundImage = `url("${bgArt}")`; bg.style.opacity = ga.bgOpacity ?? .35; el.insertBefore(bg, el.firstChild); }
    const dc = style.decor || {};
    if (root.RetroFX) {
      root.RetroFX.injectCss();
      if (dc.pattern && dc.pattern !== 'none') root.RetroFX.applyDecor(el, dc.pattern, dc.color, dc.opacity, dc.animate);
      root.RetroFX.applyFrame(el, dc.frame, c.border);
    }
    for (const k of textOrder) el.querySelector('.ce-' + k).textContent = fill(style.text[k], tk);
    el.querySelector('.ce-pill').textContent = fill(style.text.pill, tk);

    if (style.customCss) {
      // Users target .ce-alert, .ce-title, .ce-badge img etc. Rules are scoped to this alert only, so two styles
      // on screen (or in the theme gallery) never restyle each other. Lives only while this alert is on screen.
      el.id = 'ce-' + Math.random().toString(36).slice(2, 9);
      const s = document.createElement('style');
      s.textContent = scopeCss(style.customCss, '#' + el.id);
      el.appendChild(s);
    }
    if (style.hideCard) el.style.visibility = 'hidden'; // only the custom animation shows (it still follows the card's spot)
    wrap.appendChild(el);
    return { wrap, el };
  }

  // Prefixes every selector with the alert's id; @keyframes / @font-face blocks pass through, @media is recursed.
  function scopeCss(css, scope) {
    let out = '', i = 0;
    const src = String(css).replace(/\/\*[\s\S]*?\*\//g, '');
    while (i < src.length) {
      const open = src.indexOf('{', i); if (open < 0) break;
      const sel = src.slice(i, open).trim();
      let depth = 1, j = open + 1;
      while (j < src.length && depth) { if (src[j] === '{') depth++; else if (src[j] === '}') depth--; j++; }
      const body = src.slice(open + 1, j - 1);
      if (sel.startsWith('@media') || sel.startsWith('@supports')) out += `${sel}{${scopeCss(body, scope)}}`;
      else if (sel.startsWith('@')) out += `${sel}{${body}}`;
      else out += sel.split(',').map(x => { x = x.trim(); return x.startsWith('.ce-alert') ? scope + x.slice(9) : `${scope} ${x}`; }).join(',') + `{${body}}`;
      i = j;
    }
    return out;
  }

  // Fit mode: centre the card (plus a custom animation that follows it) and scale them to fill the canvas,
  // ignoring the style's anchor/offset/scale. Sizes are layout sizes, so transforms don't skew the maths.
  // A locked animation remembers its exact spot (stage pixels) and size from when it was locked.
  function lockFor(md, opts) { const l = md && md.locked && md.lockAt; return l && !!l.fit === !!(opts && opts.fit) ? l : null; }
  function fitToCanvas(wrap, el, style, md, media, pad) {
    const pos = style.position || {}, lk = media ? lockFor(md, { fit: true }) : null;
    if (pos.fitCard) {
      // Card-only fit: the card is sized to the canvas by itself, so moving or resizing the animation never changes the card.
      const cw0 = el.offsetWidth || 1, ch0 = el.offsetHeight || 1;
      const f = Math.max(0.05, Math.min((STAGE_W - 2 * pad) / cw0, (STAGE_H - 2 * pad) / ch0) * (+pos.fitScale || 1));
      const cx = STAGE_W / 2 + (+pos.fitX || 0), cy = STAGE_H / 2 + (+pos.fitY || 0);
      wrap.style.left = cx + 'px'; wrap.style.top = cy + 'px';
      wrap.style.transform = `translate(-50%, -50%) scale(${f})`; wrap.style.transformOrigin = '50% 50%'; wrap.dataset.fit = f;
      if (lk) media.setAnchor(lk.ax, lk.ay, lk.k); else if (media && md.follow !== 'screen') media.setAnchor(cx, cy, f);
      return;
    }
    if (lk && lk.f) {
      // Animation locked: the card keeps the fit it had then (so nothing jumps), and moves / resizes on its own.
      const f = lk.f * ((+pos.fitScale || 1) / (+lk.fitScale || 1)), cx = lk.cx + ((+pos.fitX || 0) - (+lk.fitX || 0)), cy = lk.cy + ((+pos.fitY || 0) - (+lk.fitY || 0));
      wrap.style.left = cx + 'px'; wrap.style.top = cy + 'px';
      wrap.style.transform = `translate(-50%, -50%) scale(${f})`; wrap.style.transformOrigin = '50% 50%'; wrap.dataset.fit = f;
      media.setAnchor(lk.ax, lk.ay, lk.k);
      return;
    }
    const cw = el.offsetWidth, ch = el.offsetHeight;
    let minX = -cw / 2, maxX = cw / 2, minY = -ch / 2, maxY = ch / 2;
    const follows = media && md.follow !== 'screen';
    if (follows) {
      const [mw, mh] = media.size(), ms = +md.scale || 1, mx = +md.x || 0, my = +md.y || 0;
      if (mw && mh) { minX = Math.min(minX, mx - mw * ms / 2); maxX = Math.max(maxX, mx + mw * ms / 2); minY = Math.min(minY, my - mh * ms / 2); maxY = Math.max(maxY, my + mh * ms / 2); }
    }
    const f = Math.max(0.05, Math.min((STAGE_W - 2 * pad) / (maxX - minX), (STAGE_H - 2 * pad) / (maxY - minY)) * (+pos.fitScale || 1));
    const cx = STAGE_W / 2 - (minX + maxX) / 2 * f + (+pos.fitX || 0), cy = STAGE_H / 2 - (minY + maxY) / 2 * f + (+pos.fitY || 0);
    wrap.style.left = cx + 'px'; wrap.style.top = cy + 'px';
    wrap.style.transform = `translate(-50%, -50%) scale(${f})`; wrap.style.transformOrigin = '50% 50%';
    wrap.dataset.fit = f;
    if (follows) media.setAnchor(cx, cy, f);
  }

  // Centre of the (laid out) card in stage pixels, whatever the stage's on-screen scale.
  function cardCenter(stage, wrap) {
    const r = wrap.getBoundingClientRect(), sr = stage.getBoundingClientRect();
    if (!sr.width) return null;
    const k = STAGE_W / sr.width;
    return [(r.left + r.width / 2 - sr.left) * k, (r.top + r.height / 2 - sr.top) * k];
  }

  // 📢 Alert voice: plays the spoken line the app prepared for an alert (sp from the server), after sp.delayMs.
  // Returns { done } (resolves when it has finished, or at once when there's nothing to say) and stop().
  function speak(sp) {
    if (!sp || (!sp.url && !sp.text)) return { done: Promise.resolve(), stop() {} };
    let au = null, stopped = false, timer = null;
    const done = new Promise(resolve => {
      const finish = () => resolve();
      timer = setTimeout(() => {
        if (stopped) return finish();
        if (sp.url) {
          au = new Audio(sp.url); au.volume = Math.max(0, Math.min(1, +sp.volume || .9));
          au.onended = finish; au.onerror = finish; au.play().catch(finish);
          setTimeout(finish, 45000);
        } else if ('speechSynthesis' in root) {
          const u = new SpeechSynthesisUtterance(sp.text), v = speechSynthesis.getVoices().find(x => x.name === sp.browserVoice);
          if (v) u.voice = v; u.rate = +sp.rate || 1; u.volume = Math.max(0, Math.min(1, +sp.volume || .9));
          u.onend = finish; u.onerror = finish; speechSynthesis.speak(u); setTimeout(finish, 45000);
        } else finish();
      }, Math.max(0, +sp.delayMs || 0));
    });
    return { done, stop() { stopped = true; clearTimeout(timer); if (au) au.pause(); if (!sp.url && 'speechSynthesis' in root) speechSynthesis.cancel(); } };
  }

  // Plays one alert on a stage. Resolves when it has fully left the screen.
  async function play(stage, style, p, opts) {
    opts = opts || {};
    injectCss();
    const token = { cancelled: false };
    stage._ceCurrent = token;
    const { wrap, el } = build(style, p);
    const a = style.animation, fx = style.effects, md = style.media || {};
    let media = null;
    // Lay the card out (hidden) first so an animation that follows the card knows where the card will be.
    wrap.style.visibility = 'hidden';
    stage.appendChild(wrap);
    // Load the style's fonts before measuring: document.fonts.ready alone can resolve before a font has even
    // started loading, and a card measured in the fallback font comes out the wrong size (matters for Fit).
    const fw = (style.fonts && style.fonts.weight) || 700;
    void el.offsetHeight;
    await Promise.race([
      Promise.all([style.fonts.heading, style.fonts.title, style.fonts.body].map(n => document.fonts.load(`${fw} 24px '${n}'`).catch(() => {}))),
      sleep(3000)
    ]);
    await document.fonts.ready.catch(() => {});

    if (md.url) {
      media = createMedia(md, { muteVideo: opts.muted || !!md.muteVideo });
      if (md.layer === 'front') stage.appendChild(media.el);
      else stage.insertBefore(media.el, stage.firstChild);
      const lk = lockFor(md, opts);
      if (lk) media.setAnchor(lk.ax, lk.ay, lk.k); // locked: stays exactly where it was locked, whatever the card does
      else if (md.follow !== 'screen') { const c = cardCenter(stage, wrap); if (c) media.setAnchor(c[0], c[1]); }
      await media.ready;
    }
    if (opts.fit) fitToCanvas(wrap, el, style, md, media, +opts.padding || 0);
    if (token.cancelled) { if (media) { media.stop(); media.el.remove(); } wrap.remove(); return; }

    if (style.sound.url && !opts.muted) {
      playClip(style.sound.url, style.sound);
    } else if (style.sound.synth && !opts.muted && root.RetroFX) {
      setTimeout(() => root.RetroFX.playSynth(style.sound.synth, +style.sound.volume), +style.sound.delayMs || 0);
    }
    if (p && p.speak && !opts.muted) speak(p.speak); // 📢 the spoken line (alert voice)
    const t0 = performance.now();
    if (media) media.play();

    // Card entrance delay: the alert's sound and animation start right away, the card enters after this.
    // (Older styles kept it on the custom animation as contentInMs.)
    const contentIn = opts.holdForever ? 0 : (+a.delayMs || (md.url ? +md.contentInMs || 0 : 0));
    if (contentIn) { const until = performance.now() + contentIn; while (performance.now() < until && !token.cancelled) await sleep(Math.min(50, until - performance.now())); }
    if (token.cancelled) { if (media) { media.stop(); media.el.remove(); } wrap.remove(); return; }

    wrap.style.visibility = '';
    // Typewriter: text is laid out in full (so the card never resizes) and revealed letter by letter.
    const tw = fx.typewriter && !opts.holdForever ? ['.ce-title', '.ce-body', '.ce-footer'].map(q => el.querySelector(q)).filter(n => n && n.textContent) : [];
    const twText = tw.map(n => n.textContent);
    tw.forEach(n => { n.innerHTML = `<span></span><span class="ce-tw-hidden"></span>`; n.lastChild.textContent = n.dataset.full = twText[tw.indexOf(n)]; });
    const inAnim = el.animate(inFrames(a.in, el), { duration: a.in === 'none' ? 1 : +a.inMs || 1, easing: a.easing || 'ease-out', fill: 'both' });
    await inAnim.finished.catch(() => {});
    for (let i = 0; i < tw.length && !token.cancelled; i++) {
      const full = twText[i];
      for (let k = 1; k <= full.length && !token.cancelled; k++) { tw[i].firstChild.textContent = full.slice(0, k); tw[i].lastChild.textContent = full.slice(k); await sleep(22); }
    }

    const rect = () => { const r = el.getBoundingClientRect(), s = stage.getBoundingClientRect(), k = STAGE_W / s.width; return [(r.left + r.width / 2 - s.left) * k, (r.top + r.height / 2 - s.top) * k]; };
    if (fx.confetti) { const [cx, cy] = rect(); confetti(stage, cx, cy, +fx.confettiCount || 120, fx.confettiColors, fx.particlesBehind ? wrap : null, fx.particleShape); }
    if (fx.flash) flash(stage);
    if (fx.shine) { const sh = el.querySelector('.ce-shine'); if (sh) sh.classList.add('go'); }
    if (fx.pulse) el.classList.add('ce-pulse');
    if (fx.shake) el.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-10px) rotate(-1deg)' }, { transform: 'translateX(10px) rotate(1deg)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'none' }], { duration: 500, composite: 'add' });

    // Hold: until contentOutMs on the media timeline if set, else the style's hold time.
    const holdUntil = md.url && +md.contentOutMs > 0 ? t0 + +md.contentOutMs : performance.now() + (+a.hold || 0);
    while (performance.now() < holdUntil && !token.cancelled && !opts.holdForever) await sleep(Math.min(100, holdUntil - performance.now()));
    if (opts.holdForever) await new Promise(r => { token.release = r; });

    el.classList.remove('ce-pulse');
    const outAnim = el.animate(outFrames(a.out, el), { duration: token.cancelled ? 150 : (+a.outMs || 1), easing: 'ease-in', fill: 'forwards' });
    await outAnim.finished.catch(() => {});
    wrap.remove();

    if (media) {
      const end = t0 + media.durationMs();
      while (!token.cancelled && performance.now() < end && performance.now() - t0 < 60000) await sleep(100);
      media.stop(); media.el.remove();
    }
  }
  function cancel(stage) { const t = stage._ceCurrent; if (t) { t.cancelled = true; if (t.release) t.release(); } }

  // ------------------------------------------------------------ queue
  class AlertQueue {
    constructor(stage, getConfig) { this.stage = stage; this.getConfig = getConfig; this.q = []; this.busy = false; }
    push(items, opts) {
      opts = opts || {};
      const cfg = this.getConfig();
      const ach = items.filter(i => i.kind === 'achievement'), rest = items.filter(i => i.kind !== 'achievement');
      const th = +cfg.alerts.batchThreshold || 0;
      const batchStyle = cfg.alerts.styles.find(s => s.enabled && s.match.kind === 'batch');
      if (!opts.styleId && th > 1 && ach.length >= th && batchStyle) {
        this.q.push({ p: { kind: 'batch', achievements: ach.map(i => i.achievement), count: ach.length, totalPoints: ach.reduce((s, i) => s + (i.achievement.points || 0), 0), ctx: ach[0].ctx, speak: (ach.find(i => i.speak) || {}).speak } });
      } else ach.forEach(i => this.q.push({ p: i, styleId: opts.styleId }));
      rest.forEach(i => this.q.push({ p: i, styleId: opts.styleId }));
      this.run();
    }
    clear() { this.q = []; cancel(this.stage); }
    async run() {
      if (this.busy) return;
      this.busy = true;
      while (this.q.length) {
        const { p, styleId } = this.q.shift();
        const cfg = this.getConfig();
        const style = pickStyle(cfg.alerts.styles, p, styleId);
        if (style) {
          const cv = cfg.alerts.canvas || {};
          try { await play(this.stage, style, p, { muted: cfg.alerts.muted, fit: !!cv.fit, padding: cv.padding }); } catch (e) { console.error(e); }
          await sleep(+cfg.alerts.gapMs || 0);
        }
      }
      this.busy = false;
    }
  }

  // Fits a 1920x1080 stage into a box.
  function fitStage(stage, box) {
    const r = box.getBoundingClientRect ? box.getBoundingClientRect() : { width: innerWidth, height: innerHeight };
    const s = Math.min(r.width / STAGE_W, r.height / STAGE_H);
    stage.style.width = STAGE_W + 'px'; stage.style.height = STAGE_H + 'px';
    stage.style.transform = `scale(${s})`;
    return s;
  }

  root.AlertEngine = { playClip, speak, build, play, cancel, pickStyle, matches, tokens, fill, AlertQueue, createMedia, detectKeyColor, analyzeBackground, cardCenter, suggestMode, Keyer, fitStage, setStageSize, loadFont, injectCss, get STAGE_W() { return STAGE_W; }, get STAGE_H() { return STAGE_H; } };
})(window);
