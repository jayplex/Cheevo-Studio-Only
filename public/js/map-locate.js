// 📍 "You are here" for the 🗺️ Map & guide overlay: finds a small picture of the game (grabbed from OBS) on the big
// map picture, by comparing pixels. Works for 2D games whose maps are stitched from real screens (VGMaps maps of
// Metroid, Zelda, Castlevania, Mega Man …): a screen of the game shows up 1:1 somewhere in the map. Not for 3D games.
// How: both pictures in grayscale; the map in a small pyramid (½, ¼, ⅛ … size); the frame shrunk to the same scale;
// a full scan at the coarsest level (normalized cross-correlation, so OBS colour / brightness changes don't matter),
// then the best few spots refined level by level. Near the last spot first, so following the player is cheap.
// The game's size on the map is unknown (OBS scales the capture): a few native screen sizes are tried (NES, SNES, Game
// Boy …), or the one you set; the size that worked is remembered per map.
// One file for everything: plain functions (node tests require() it), a Web Worker (new Worker('/js/map-locate.js')
// answers 'map' / 'find' messages, so the overlay stays smooth) and, in a page, MapLocate.Client (loads the pictures
// into canvases and talks to the worker).
(function (root, factory) {
  const M = factory();
  if (typeof module === 'object' && module.exports) module.exports = M;
  else root.MapLocate = M;
  if (typeof module !== 'object' && typeof document === 'undefined' && typeof root.importScripts === 'function') M.serve(root); // inside a Web Worker
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const MAXPX = 12e6; // bigger maps are matched at a smaller size (browsers limit canvas size, and memory)
  // Native screen sizes by RetroAchievements console name (the frame's shape may differ: emulators stretch to 4:3).
  const NATIVE = { 'nes/famicom': [256, 240], 'snes/super famicom': [256, 224], 'game boy': [160, 144], 'game boy color': [160, 144], 'game boy advance': [240, 160],
    'genesis/mega drive': [320, 224], 'master system': [256, 192], 'game gear': [160, 144], 'pc engine/turbografx-16': [256, 224], 'pc engine cd/turbografx-cd': [256, 224],
    'sega cd': [320, 224], '32x': [320, 224], 'atari lynx': [160, 102], 'neo geo pocket': [160, 152], wonderswan: [224, 144], 'virtual boy': [384, 224], msx: [256, 192],
    'atari 7800': [320, 240], colecovision: [256, 192], playstation: [320, 240], 'nintendo ds': [256, 192] };
  const GENERIC = [[256, 224], [256, 240], [160, 144], [240, 160], [320, 224], [256, 192], [320, 240]];

  // ---------------------------------------------------------------- pictures as grayscale { w, h, d }
  function gray(rgba, w, h, bytes) {
    const d = bytes ? new Uint8Array(w * h) : new Float32Array(w * h);
    for (let i = 0, j = 0; i < d.length; i++, j += 4) d[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) * (rgba[j + 3] / 255) / 256;
    return { w, h, d };
  }
  // Area-average resize (each output pixel = the mean of the input pixels it covers), separable.
  function weights(n, no) {
    const s = n / no, out = [];
    for (let o = 0; o < no; o++) {
      const a = o * s, b = a + s, i0 = Math.floor(a), i1 = Math.min(n, Math.ceil(b - 1e-9)), w = [];
      for (let i = i0; i < Math.max(i1, i0 + 1); i++) w.push((Math.min(b, i + 1) - Math.max(a, i)) / s);
      out.push([Math.min(i0, n - 1), w]);
    }
    return out;
  }
  function resize(img, nw, nh) {
    nw = Math.max(1, Math.round(nw)); nh = Math.max(1, Math.round(nh));
    if (nw === img.w && nh === img.h) return img;
    const { w, h, d } = img, tmp = new Float32Array(nw * h), out = new Float32Array(nw * nh), WX = weights(w, nw), WY = weights(h, nh);
    for (let y = 0; y < h; y++) { const r = y * w, o = y * nw; for (let x = 0; x < nw; x++) { const [i0, ws] = WX[x]; let s = 0; for (let k = 0; k < ws.length; k++) s += ws[k] * d[r + i0 + k]; tmp[o + x] = s; } }
    for (let y = 0; y < nh; y++) { const [i0, ws] = WY[y], o = y * nw; for (let k = 0; k < ws.length; k++) { const wk = ws[k], r = (i0 + k) * nw; for (let x = 0; x < nw; x++) out[o + x] += wk * tmp[r + x]; } }
    return { w: nw, h: nh, d: out };
  }
  function crop(img, x, y, w, h) {
    x = Math.max(0, Math.round(x)); y = Math.max(0, Math.round(y)); w = Math.max(1, Math.min(img.w - x, Math.round(w))); h = Math.max(1, Math.min(img.h - y, Math.round(h)));
    const out = new Float32Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) out[j * w + i] = img.d[(y + j) * img.w + x + i];
    return { w, h, d: out };
  }
  // Black bars around the game (letterboxing in the capture) are cut off: only rows / columns that are black all the way.
  function trim(img) {
    const { w, h, d } = img, dark = (n, at) => { for (let k = 0; k < n; k++) if (d[at(k)] > 24) return false; return true; };
    let t = 0, b = h, l = 0, r = w;
    while (t < b - 1 && dark(w, k => t * w + k)) t++;
    while (b - 1 > t && dark(w, k => (b - 1) * w + k)) b--;
    while (l < r - 1 && dark(b - t, k => (t + k) * w + l)) l++;
    while (r - 1 > l && dark(b - t, k => (t + k) * w + r - 1)) r--;
    if ((r - l) * (b - t) < w * h * 0.4) return { img, box: { x: 0, y: 0, w, h } }; // mostly black: a dark screen, not bars
    return { img: t || l || b < h || r < w ? crop(img, l, t, r - l, b - t) : img, box: { x: l, y: t, w: r - l, h: b - t } };
  }
  // A template: zero-mean pixels and their spread, ready for normalized cross-correlation.
  function prep(img) {
    const n = img.w * img.h, z = new Float32Array(n); let m = 0, ss = 0;
    for (let i = 0; i < n; i++) m += img.d[i]; m /= n;
    for (let i = 0; i < n; i++) { const v = img.d[i] - m; z[i] = v; ss += v * v; }
    return { w: img.w, h: img.h, n, z, norm: Math.sqrt(ss), flat: ss / n < 9 }; // under ~3 gray levels of contrast: nothing to match
  }
  function integrals(L) {
    const W = L.w + 1, S = new Float64Array(W * (L.h + 1)), S2 = new Float64Array(W * (L.h + 1));
    for (let y = 0; y < L.h; y++) { let a = 0, a2 = 0; for (let x = 0; x < L.w; x++) { const v = L.d[y * L.w + x]; a += v; a2 += v * v; S[(y + 1) * W + x + 1] = S[y * W + x + 1] + a; S2[(y + 1) * W + x + 1] = S2[y * W + x + 1] + a2; } }
    L.S = S; L.S2 = S2;
  }
  // Normalized cross-correlation of template T with level L at (x, y): 1 = the same picture, ~0 = unrelated.
  function ncc(L, T, x, y) {
    const lw = L.w, d = L.d, z = T.z; let num = 0, s = 0, s2 = 0;
    if (L.S) {
      for (let j = 0; j < T.h; j++) { const r = (y + j) * lw + x, t = j * T.w; for (let i = 0; i < T.w; i++) num += z[t + i] * d[r + i]; }
      const W = lw + 1, a = y * W + x, b = (y + T.h) * W + x;
      s = L.S[b + T.w] - L.S[b] - L.S[a + T.w] + L.S[a]; s2 = L.S2[b + T.w] - L.S2[b] - L.S2[a + T.w] + L.S2[a];
    } else for (let j = 0; j < T.h; j++) { const r = (y + j) * lw + x, t = j * T.w; for (let i = 0; i < T.w; i++) { const v = d[r + i]; num += z[t + i] * v; s += v; s2 += v * v; } }
    const v = s2 - s * s / T.n;
    return v < T.n * 9 || !T.norm ? 0 : num / (T.norm * Math.sqrt(v));
  }
  // Scan a region of a level; the best k spots that aren't on top of each other.
  function scan(L, T, reg, k) {
    const x0 = Math.max(0, reg ? reg.x0 : 0), y0 = Math.max(0, reg ? reg.y0 : 0), x1 = Math.min(L.w - T.w, reg ? reg.x1 : 1e9), y1 = Math.min(L.h - T.h, reg ? reg.y1 : 1e9);
    if (x1 < x0 || y1 < y0) return [];
    const gw = x1 - x0 + 1, gh = y1 - y0 + 1, g = new Float32Array(gw * gh);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g[(y - y0) * gw + x - x0] = ncc(L, T, x, y);
    const out = [], rx = Math.max(1, T.w >> 1), ry = Math.max(1, T.h >> 1);
    for (let n = 0; n < k; n++) {
      let bi = -1, bv = 0.05; for (let i = 0; i < g.length; i++) if (g[i] > bv) { bv = g[i]; bi = i; }
      if (bi < 0) break;
      const px = bi % gw, py = (bi / gw) | 0; out.push({ x: px + x0, y: py + y0, s: bv });
      for (let y = Math.max(0, py - ry); y <= Math.min(gh - 1, py + ry); y++) for (let x = Math.max(0, px - rx); x <= Math.min(gw - 1, px + rx); x++) g[y * gw + x] = -1;
    }
    return out;
  }

  // ---------------------------------------------------------------- the map, ready for searching
  // base: the map in grayscale (maybe shrunk to fit MAXPX; scale = base px per real map px). Levels are made when needed.
  function MapIndex(base, scale, natW, natH) {
    this.base = base; this.scale = scale || 1; this.natW = natW || Math.round(base.w / this.scale); this.natH = natH || Math.round(base.h / this.scale);
    this.levels = { 1: Object.assign({ fx: 1, fy: 1 }, base) };
  }
  MapIndex.prototype.level = function (f, sums) {
    let L = this.levels[f];
    if (!L) { const prev = this.level(f / 2); L = resize(prev, prev.w / 2, prev.h / 2); L.fx = this.base.w / L.w; L.fy = this.base.h / L.h; this.levels[f] = L; }
    if (sums && !L.S) integrals(L);
    return L;
  };
  const pow2 = v => Math.pow(2, Math.max(0, Math.floor(Math.log2(Math.max(1, v)))));

  // Sizes to try for the whole game screen on the (real) map, in map pixels: [w, h].
  function sizes(o, fw, fh) {
    const shape = fh / fw, out = [], add = (w, h) => { if (w > 8 && h > 8 && !out.some(s => Math.abs(s[0] - w) < w * 0.03 && Math.abs(s[1] - h) < h * 0.03)) out.push([w, h]); };
    if (o.last && o.last.tw) add(o.last.tw, o.last.th);
    if (+o.nativeW > 0) { add(+o.nativeW, +o.nativeH > 0 ? +o.nativeH : Math.round(o.nativeW * shape)); return out; }
    const c = NATIVE[String(o.console || '').toLowerCase()];
    if (c) { add(c[0], c[1]); add(c[0], Math.round(c[0] * shape)); }
    for (const g of GENERIC) add(g[0], g[1]);
    if (c) { add(c[0] * 2, c[1] * 2); }
    for (const w of [256, 160, 240, 320]) add(w, Math.round(w * shape));
    return out;
  }

  // Find the frame on the map. frame: grayscale { w, h, d } (any size: OBS's capture). o: { nativeW, nativeH (0 = auto),
  // console, ignoreTop, ignoreBottom (0..0.5 of the screen: a status bar that isn't on the map), last: { cx, cy, tw, th }
  // (map px, from the previous find), minConf }. → { ok, conf, x, y (centre, % of the map), rect (% of the map),
  // size: { tw, th } (map px, the whole screen), cx, cy, near, ambiguous, tried, ms }
  function locate(map, frame, o) {
    o = o || {}; const t0 = Date.now(), minConf = o.minConf != null ? +o.minConf : 0.6, b = map.scale;
    const tr = o.trim === false ? { img: frame } : trim(frame), F = tr.img;
    const top = Math.max(0, Math.min(0.45, +o.ignoreTop || 0)), bot = Math.max(0, Math.min(0.45, +o.ignoreBottom || 0));
    const P = crop(F, 0, F.h * top, F.w, F.h * (1 - top - bot)); // the play area (without the status bar)
    const list = sizes(o, F.w, F.h);
    let best = null, tried = 0, flat = false;
    const one = (tw, th, near) => {
      tried++;
      const bw = tw * b, bh = th * (1 - top - bot) * b; // the play area on the base level
      if (bw < 8 || bh < 6 || bw > map.base.w || bh > map.base.h) return null;
      const fc = pow2(Math.min(bw / 12, bh / 8)); let fmin = 1; while (fmin < fc && bw / fmin > P.w * 1.01) fmin *= 2; // finest level: the frame isn't blown up
      const Lc = map.level(fc, true), Tc = prep(resize(P, bw / Lc.fx, bh / Lc.fy));
      if (Tc.flat) { flat = true; return null; }
      let reg = null;
      if (near) { const cx = near.cx * b / Lc.fx, cy = near.cy * b / Lc.fy, rx = Tc.w * 1.6, ry = Tc.h * 1.6; reg = { x0: Math.floor(cx - Tc.w / 2 - rx), x1: Math.ceil(cx - Tc.w / 2 + rx), y0: Math.floor(cy - Tc.h / 2 - ry), y1: Math.ceil(cy - Tc.h / 2 + ry) }; }
      const peaks = scan(Lc, Tc, reg, near ? 2 : 5); if (!peaks.length) return null;
      const res = peaks.map(p => { // down the pyramid, ±2 px at each level around where the coarser level pointed
        let L = Lc, x = p.x, y = p.y, s = p.s;
        for (let f = fc / 2; f >= fmin; f /= 2) {
          const N = map.level(f), T = prep(resize(P, bw / N.fx, bh / N.fy)), gx = Math.round(x * L.fx / N.fx), gy = Math.round(y * L.fy / N.fy);
          const r = f === fc / 2 ? 3 : 2, q = scan(N, T, { x0: gx - r, x1: gx + r, y0: gy - r, y1: gy + r }, 1)[0];
          if (!q) { s = 0; break; }
          L = N; x = q.x; y = q.y; s = q.s;
        }
        const T = { w: bw / L.fx, h: bh / L.fy };
        return { s, cx: (x + T.w / 2) * L.fx / b, cy: (y + T.h / 2) * L.fy / b, tw, th, pw: bw / b, ph: bh / b };
      }).sort((a, z) => z.s - a.s);
      const r = res[0], other = res.find(q => Math.abs(q.cx - r.cx) > r.pw / 2 || Math.abs(q.cy - r.cy) > r.ph / 2);
      for (const q of res) q.near = !!near;
      r.ambiguous = !!(other && other.s > r.s - 0.03 && other.s > minConf);
      if (r.ambiguous && o.last && o.last.cx != null) { // the same-looking spot twice (repeated rooms): the one nearer the last spot
        const dist = q => Math.hypot(q.cx - o.last.cx, q.cy - o.last.cy);
        if (dist(other) < dist(r)) { other.ambiguous = true; return other; }
      }
      return r;
    };
    const better = r => { if (r && (!best || r.s > best.s)) best = r; };
    // 1) near the last spot, at the last size  2) the whole map at the last size  3) every size
    if (o.last && o.last.tw && o.last.cx != null) { better(one(o.last.tw, o.last.th, o.last)); }
    let whole = false;
    if (!best || best.s < minConf + 0.1) { if (o.last && o.last.tw) { better(one(o.last.tw, o.last.th)); whole = true; } }
    if (!best || best.s < minConf + 0.1) for (const [w, h] of list) { if (whole && w === o.last.tw && h === o.last.th) continue; better(one(w, h)); if (best && best.s > 0.93) break; }
    if (!best) return { ok: false, conf: 0, flat, tried, ms: Date.now() - t0, why: flat ? 'The game picture is too plain to match (a dark or blank screen).' : 'Not found on this map.' };
    const W = map.natW, H = map.natH, pct = v => Math.round(v * 1000) / 10;
    return { ok: best.s >= minConf, conf: Math.round(best.s * 1000) / 1000, x: pct(best.cx / W), y: pct(best.cy / H), cx: Math.round(best.cx), cy: Math.round(best.cy),
      rect: { x: pct((best.cx - best.pw / 2) / W), y: pct((best.cy - best.ph / 2) / H), w: pct(best.pw / W), h: pct(best.ph / H) },
      size: { tw: Math.round(best.tw), th: Math.round(best.th) }, near: !!best.near, ambiguous: !!best.ambiguous, tried, ms: Date.now() - t0 };
  }

  // ---------------------------------------------------------------- Web Worker: { type:'map', key, map:{w,h,d}, scale, natW, natH } then { type:'find', key, frame, opts }
  function serve(scope) {
    let cur = null;
    scope.onmessage = e => {
      const m = e.data || {};
      try {
        if (m.type === 'map') { cur = { key: m.key, index: new MapIndex(m.map, m.scale, m.natW, m.natH) }; scope.postMessage({ id: m.id, ok: true }); }
        else if (m.type === 'find') { if (!cur || cur.key !== m.key) throw new Error('map not loaded'); scope.postMessage({ id: m.id, result: locate(cur.index, m.frame, m.opts) }); }
      } catch (er) { scope.postMessage({ id: m.id, error: er.message }); }
    };
  }

  // ---------------------------------------------------------------- in a page: pictures → canvases → the worker
  function Client(url) {
    this.url = url || '/js/map-locate.js'; this.key = ''; this.loading = null; this.n = 0; this.wait = new Map(); this.local = null; this.w = null;
    try {
      this.w = new Worker(this.url);
      this.w.onmessage = e => { const p = this.wait.get(e.data.id); if (!p) return; this.wait.delete(e.data.id); if (e.data.error) p.no(new Error(e.data.error)); else p.ok(e.data); };
      this.w.onerror = () => { this.w = null; this.key = ''; for (const p of this.wait.values()) p.no(new Error('matcher stopped')); this.wait.clear(); };
    } catch (e) { this.w = null; } // no workers: match on this page
  }
  Client.prototype.call = function (msg, transfer) {
    if (!this.w) { // same work, in this page
      if (msg.type === 'map') { this.local = { key: msg.key, index: new MapIndex(msg.map, msg.scale, msg.natW, msg.natH) }; return Promise.resolve({ ok: true }); }
      if (!this.local || this.local.key !== msg.key) return Promise.reject(new Error('map not loaded'));
      return Promise.resolve({ result: locate(this.local.index, msg.frame, msg.opts) });
    }
    return new Promise((ok, no) => { const id = ++this.n; this.wait.set(id, { ok, no }); this.w.postMessage(Object.assign({ id }, msg), transfer || []); });
  };
  function loadImage(src) {
    return new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error('picture didn’t load')); im.src = src; });
  }
  function pixels(im, w, h) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, w, h);
    return x.getImageData(0, 0, w, h).data;
  }
  // The map picture (same address as the overlay uses: /api/map/img?u=… is on this app, so the canvas can be read).
  Client.prototype.setMap = function (src) {
    if (this.key === src && this.loading) return this.loading;
    this.key = src;
    this.loading = loadImage(src).then(im => {
      const W = im.naturalWidth, H = im.naturalHeight, s = Math.min(1, Math.sqrt(MAXPX / (W * H))), w = Math.max(1, Math.round(W * s)), h = Math.max(1, Math.round(H * s));
      const g = gray(pixels(im, w, h), w, h, true);
      return this.call({ type: 'map', key: src, map: g, scale: w / W, natW: W, natH: H }, [g.d.buffer]).then(() => ({ w: W, h: H }));
    });
    this.loading.catch(() => { if (this.key === src) { this.key = ''; this.loading = null; } });
    return this.loading;
  };
  // frame: a data: URL or base64 PNG / JPG. → the result of locate()
  Client.prototype.find = async function (frame, opts) {
    if (!this.loading) throw new Error('no map');
    const key = this.key; await this.loading;
    const im = await loadImage(/^data:/.test(frame) ? frame : 'data:image/png;base64,' + frame), w = im.naturalWidth, h = im.naturalHeight;
    const g = gray(pixels(im, w, h), w, h);
    const r = await this.call({ type: 'find', key, frame: g, opts }, [g.d.buffer]);
    return r.result;
  };

  return { gray, resize, crop, trim, prep, ncc, scan, sizes, locate, MapIndex, serve, Client, NATIVE, MAXPX };
});
