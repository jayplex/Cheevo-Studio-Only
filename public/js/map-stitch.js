// 🧩 Build your own map while you play (🗺️ Map & guide → 🧩 Build a map) — for games VGMaps doesn't cover, or the
// parts it leaves out. While it's on, the app page takes a picture of the game from OBS every ~0.7 s, cuts out the game
// (bezel, black bars, status bar), finds how far the picture scrolled since the last one and pastes it into one growing
// map picture. "Stop & save" keeps it as one of your own maps for the game (source "Yours"), so 📍 you-are-here works on it.
// How (all in this page — the app has no picture libraries):
//  • The game area is found like 📍 does (public/js/map-locate.js gameArea: what moves is the game) and shrunk to the
//    game's own pixels (NES 256×240, SNES 256×224 …), so the map is 1:1 like a VGMaps map.
//  • Scrolling: normalized cross-correlation of the new picture against the last one, coarse to fine (a small copy first,
//    every shift with ≥ 30 % overlap, then ±2 px on bigger copies); near the last speed wins a tie (repeating tiles).
//  • A big change (a door, a menu, a screen flip): wait for the picture to settle, then try where it could be — the
//    4 screens next to the last one when they're on the map already, anywhere on the map built so far, and for a new
//    screen (Zelda-style flip) the side whose edge joins the last screen's edge. Not sure → "lost": go back to a place
//    you've been, or say which side it's on.
//  • Sprites: every pixel keeps a small vote (the colour seen most wins), so the player walking past doesn't stick;
//    a picture that didn't scroll only counts every 3rd time (standing still doesn't burn the player in).
//  • A status bar (score, hearts) is found by itself: rows that stay the same while the rest scrolls (or across a flip).
// Plain functions (node tests require() it, like map-locate.js); in the app page also MapStitch.section() — the UI.
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const M = factory(node ? require('./map-locate.js') : root.MapLocate);
  if (node) module.exports = M; else root.MapStitch = M;
})(typeof self !== 'undefined' ? self : this, function (ML) {
  'use strict';
  const CHUNK = 256, CAP = 6; // the map grows in 256-px steps; votes per pixel go up to 6

  // ---------------------------------------------------------------- pictures: RGBA { w, h, d } and grayscale { w, h, d: Float32Array }
  function cropRGBA(img, x, y, w, h) {
    x = Math.max(0, Math.round(x)); y = Math.max(0, Math.round(y)); w = Math.max(1, Math.min(img.w - x, Math.round(w))); h = Math.max(1, Math.min(img.h - y, Math.round(h)));
    const d = new Uint8ClampedArray(w * h * 4);
    for (let j = 0; j < h; j++) d.set(img.d.subarray(((y + j) * img.w + x) * 4, ((y + j) * img.w + x + w) * 4), j * w * 4);
    return { w, h, d };
  }
  // Area-average resize, one channel at a time (map-locate's resize).
  function resizeRGBA(img, nw, nh) {
    nw = Math.max(1, Math.round(nw)); nh = Math.max(1, Math.round(nh));
    if (nw === img.w && nh === img.h) return img;
    const n = img.w * img.h, out = new Uint8ClampedArray(nw * nh * 4);
    for (let c = 0; c < 3; c++) {
      const ch = new Float32Array(n); for (let i = 0; i < n; i++) ch[i] = img.d[i * 4 + c];
      const r = ML.resize({ w: img.w, h: img.h, d: ch }, nw, nh).d; for (let i = 0; i < r.length; i++) out[i * 4 + c] = r[i];
    }
    for (let i = 0; i < nw * nh; i++) out[i * 4 + 3] = 255;
    return { w: nw, h: nh, d: out };
  }
  const grayOf = img => ML.gray(img.d, img.w, img.h);
  function rows(img, g, t, b) { // the play area: status bar rows off the top / bottom
    if (!t && !b) return { w: img.w, h: img.h, rgba: img.d, gray: g };
    const h = img.h - t - b;
    return { w: img.w, h, rgba: img.d.slice(t * img.w * 4, (t + h) * img.w * 4), gray: { w: g.w, h, d: g.d.slice(t * g.w, (t + h) * g.w) } };
  }
  function spread(g) { let s = 0, s2 = 0; const n = g.d.length; for (let i = 0; i < n; i++) { s += g.d[i]; s2 += g.d[i] * g.d[i]; } const m = s / n; return Math.sqrt(Math.max(0, s2 / n - m * m)); }
  // Share of pixels that changed (more than a little) between two pictures of the same size.
  function changed(A, B) { let n = 0; for (let i = 0; i < A.d.length; i++) if (Math.abs(A.d[i] - B.d[i]) > 12) n++; return n / A.d.length; }
  // Share of the overlap that clearly differs with B at (dx, dy) in A — rooms built alike (same walls, other insides)
  // correlate well, but a lot of their pixels differ; the same place scrolled differs only where sprites are.
  function mismatch(A, B, dx, dy) {
    const w = A.w, h = A.h, x0 = Math.max(0, dx), x1 = Math.min(w, w + dx), y0 = Math.max(0, dy), y1 = Math.min(h, h + dy); let n = 0, bad = 0;
    for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) { n++; if (Math.abs(A.d[y * w + x] - B.d[(y - dy) * w + x - dx]) > 32) bad++; }
    return n ? bad / n : 1;
  }

  // ---------------------------------------------------------------- how far did it scroll?
  // Normalized cross-correlation of A and B where they overlap, with B's top-left at (dx, dy) in A: B(x, y) = A(x+dx, y+dy).
  function corr(A, B, dx, dy) {
    const w = A.w, h = A.h, x0 = Math.max(0, dx), x1 = Math.min(w, w + dx), y0 = Math.max(0, dy), y1 = Math.min(h, h + dy);
    if (x1 - x0 < 2 || y1 - y0 < 2) return 0;
    const a = A.d, b = B.d, n = (x1 - x0) * (y1 - y0); let sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
    for (let y = y0; y < y1; y++) { let ia = y * w + x0, ib = (y - dy) * w + x0 - dx; for (let x = x0; x < x1; x++, ia++, ib++) { const u = a[ia], v = b[ib]; sa += u; sb += v; saa += u * u; sbb += v * v; sab += u * v; } }
    const va = saa - sa * sa / n, vb = sbb - sb * sb / n;
    if (va < n * 4 || vb < n * 4) return 0; // flat (a plain sky on both): nothing to go by
    return (sab - sa * sb / n) / Math.sqrt(va * vb);
  }
  // → { dx, dy, conf, second, overlap } — B's top-left in A's pixels. o: { minOverlap (0.3), pred: { dx, dy } (the last move) }
  function findOffset(A, B, o) {
    o = o || {}; const w = A.w, h = A.h, minOv = o.minOverlap != null ? +o.minOverlap : 0.3, pred = o.pred || { dx: 0, dy: 0 };
    const pen = (dx, dy, sx, sy, W) => 0.05 * Math.hypot(dx - pred.dx * sx, dy - pred.dy * sy) / W; // a tie goes to the last speed
    const ov = (dx, dy) => (w - Math.abs(dx)) * (h - Math.abs(dy)) / (w * h);
    // the same speed as last time, almost always right while scrolling: check it first
    if (ov(pred.dx, pred.dy) >= minOv) {
      let best = null;
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const dx = pred.dx + x, dy = pred.dy + y; if (ov(dx, dy) < minOv) continue; const s = corr(A, B, dx, dy); if (!best || s > best.conf) best = { dx, dy, conf: s }; }
      if (best && best.conf >= 0.97) return Object.assign(best, { second: 0, overlap: ov(best.dx, best.dy), quick: true });
    }
    // coarse to fine
    let f = 1; while (w / (f * 2) >= 48 && h / (f * 2) >= 32) f *= 2;
    const L = []; for (let k = f; k >= 1; k /= 2) L.push({ a: k === 1 ? A : ML.resize(A, w / k, h / k), b: k === 1 ? B : ML.resize(B, w / k, h / k) });
    const C = L[0], aw = C.a.w, ah = C.a.h, sx = aw / w, sy = ah / h, peaks = [];
    for (let dy = -ah + 2; dy <= ah - 2; dy++) for (let dx = -aw + 2; dx <= aw - 2; dx++) {
      if ((aw - Math.abs(dx)) * (ah - Math.abs(dy)) < minOv * aw * ah) continue;
      const s = corr(C.a, C.b, dx, dy); if (s < 0.2) continue;
      const sc = s - pen(dx, dy, sx, sy, aw);
      peaks.push({ dx, dy, s, sc });
    }
    peaks.sort((p, q) => q.sc - p.sc);
    const top = []; for (const p of peaks) { if (top.some(q => Math.abs(q.dx - p.dx) <= 2 && Math.abs(q.dy - p.dy) <= 2)) continue; top.push(p); if (top.length >= 5) break; }
    if (!top.length) return { dx: 0, dy: 0, conf: 0, second: 0, overlap: 0 };
    const res = top.map(p => {
      let dx = p.dx, dy = p.dy, s = p.s;
      for (let i = 1; i < L.length; i++) {
        const P = L[i - 1].a, N = L[i], kx = N.a.w / P.w, ky = N.a.h / P.h, cx = Math.round(dx * kx), cy = Math.round(dy * ky), r = i === 1 ? 3 : 2;
        let b = null;
        for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) { if (Math.abs(x) >= N.a.w - 1 || Math.abs(y) >= N.a.h - 1) continue; const q = corr(N.a, N.b, x, y); if (!b || q > b.s) b = { x, y, s: q }; }
        if (!b) { s = 0; break; }
        dx = b.x; dy = b.y; s = b.s;
      }
      return { dx, dy, conf: s, sc: s - pen(dx, dy, 1, 1, w) };
    }).sort((p, q) => q.sc - p.sc);
    const r = res[0], other = res.find(q => Math.abs(q.dx - r.dx) > 3 || Math.abs(q.dy - r.dy) > 3);
    return { dx: r.dx, dy: r.dy, conf: Math.max(0, r.conf), second: other ? Math.max(0, other.conf) : 0, overlap: ov(r.dx, r.dy) };
  }
  // A status bar: rows that stayed the same (and have something drawn in them) while the rest of the picture moved.
  function staticBand(A, B) {
    const w = A.w, h = A.h, info = [];
    for (let y = 0; y < h; y++) { let d = 0, s = 0, s2 = 0; for (let x = 0; x < w; x++) { const u = A.d[y * w + x], v = B.d[y * w + x]; d += Math.abs(u - v); s += u; s2 += u * u; } const m = s / w; info.push({ same: d / w < 3, tex: s2 / w - m * m > 36 }); }
    const moving = info.filter(r => !r.same).length; if (moving < h * 0.4) return { t: 0, b: 0 }; // most of it has to move
    const band = fromEnd => {
      const at = k => info[fromEnd ? h - 1 - k : k];
      let last = -1, tex = 0;
      for (let k = 0; k < h * 0.45; k++) { const r = at(k); if (!r.same) break; if (r.tex) { last = k; tex++; } }
      if (last < 0 || tex < 2) return 0;
      let n = last + 1; for (let k = 0; k < 8 && n < h * 0.45 && at(n).same; k++) n++; // the bar's plain border rows too
      return n >= 4 ? n + 1 : 0; // + the row where bar and game blur together
    };
    return { t: band(false), b: band(true) };
  }
  // Does B continue A on that side? (the edge rows / columns of two screens that join look alike) → about -2 … 1
  function edgeScore(A, B, dir) {
    const w = A.w, h = A.h, a = [], b = [];
    if (dir === 'right') for (let y = 0; y < h; y++) { a.push(A.d[y * w + w - 1]); b.push(B.d[y * w]); }
    else if (dir === 'left') for (let y = 0; y < h; y++) { a.push(A.d[y * w]); b.push(B.d[y * w + w - 1]); }
    else if (dir === 'down') for (let x = 0; x < w; x++) { a.push(A.d[(h - 1) * w + x]); b.push(B.d[x]); }
    else for (let x = 0; x < w; x++) { a.push(A.d[x]); b.push(B.d[(h - 1) * w + x]); }
    const n = a.length; let sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0, ad = 0;
    for (let i = 0; i < n; i++) { sa += a[i]; sb += b[i]; saa += a[i] * a[i]; sbb += b[i] * b[i]; sab += a[i] * b[i]; ad += Math.abs(a[i] - b[i]); }
    const va = saa - sa * sa / n, vb = sbb - sb * sb / n;
    if (va < n * 16 || vb < n * 16) return ad / n < 6 ? 0.3 : 0; // a plain edge: only "same colour" to go by
    // the same shapes (correlation) and about the same values (the gap, against how much the edges vary)
    return (sab - sa * sb / n) / Math.sqrt(va * vb) - (ad / n) / (Math.sqrt(va / n) + Math.sqrt(vb / n) + 1);
  }

  // ---------------------------------------------------------------- the map being built
  // World pixels: the first screen's top-left is (0, 0); the canvas covers [ox, ox + w) × [oy, oy + h) and grows in chunks.
  // rgba (alpha 0 = nothing yet), cnt = votes for the colour there, gray = for finding pictures on it.
  function Canvas(max) { this.max = Math.max(512, +max || 8192); this.ox = 0; this.oy = 0; this.w = 0; this.h = 0; this.rgba = new Uint8ClampedArray(0); this.cnt = new Uint8Array(0); this.gray = new Uint8Array(0); this.ver = 0; this.dirty = null; this.resized = true; }
  Canvas.prototype.ensure = function (x0, y0, x1, y1) {
    const a0 = Math.floor(x0 / CHUNK) * CHUNK, b0 = Math.floor(y0 / CHUNK) * CHUNK, a1 = Math.ceil(x1 / CHUNK) * CHUNK, b1 = Math.ceil(y1 / CHUNK) * CHUNK;
    const nx0 = this.w ? Math.min(this.ox, a0) : a0, ny0 = this.h ? Math.min(this.oy, b0) : b0, nx1 = this.w ? Math.max(this.ox + this.w, a1) : a1, ny1 = this.h ? Math.max(this.oy + this.h, b1) : b1;
    if (nx0 === this.ox && ny0 === this.oy && nx1 - nx0 === this.w && ny1 - ny0 === this.h) return true;
    const W = nx1 - nx0, H = ny1 - ny0;
    if (W > this.max || H > this.max || W * H > this.max * this.max) return false;
    const rgba = new Uint8ClampedArray(W * H * 4), cnt = new Uint8Array(W * H), gray = new Uint8Array(W * H), dx = this.ox - nx0, dy = this.oy - ny0;
    for (let y = 0; y < this.h; y++) { const s = y * this.w, t = (y + dy) * W + dx; rgba.set(this.rgba.subarray(s * 4, (s + this.w) * 4), t * 4); cnt.set(this.cnt.subarray(s, s + this.w), t); gray.set(this.gray.subarray(s, s + this.w), t); }
    Object.assign(this, { rgba, cnt, gray, ox: nx0, oy: ny0, w: W, h: H, resized: true });
    return true;
  };
  Canvas.prototype.region = function (wx, wy, w, h) { // a copy of a part (for undo)
    const x = wx - this.ox, y = wy - this.oy, rgba = new Uint8ClampedArray(w * h * 4), cnt = new Uint8Array(w * h), gray = new Uint8Array(w * h);
    for (let j = 0; j < h; j++) { const s = (y + j) * this.w + x; rgba.set(this.rgba.subarray(s * 4, (s + w) * 4), j * w * 4); cnt.set(this.cnt.subarray(s, s + w), j * w); gray.set(this.gray.subarray(s, s + w), j * w); }
    return { wx, wy, w, h, rgba, cnt, gray };
  };
  Canvas.prototype.restore = function (r) {
    const x = r.wx - this.ox, y = r.wy - this.oy;
    for (let j = 0; j < r.h; j++) { const t = (y + j) * this.w + x; this.rgba.set(r.rgba.subarray(j * r.w * 4, (j + 1) * r.w * 4), t * 4); this.cnt.set(r.cnt.subarray(j * r.w, (j + 1) * r.w), t); this.gray.set(r.gray.subarray(j * r.w, (j + 1) * r.w), t); }
    this.touch(r.wx, r.wy, r.w, r.h);
  };
  Canvas.prototype.touch = function (wx, wy, w, h) { this.ver++; const D = this.dirty; this.dirty = D ? { x0: Math.min(D.x0, wx), y0: Math.min(D.y0, wy), x1: Math.max(D.x1, wx + w), y1: Math.max(D.y1, wy + h) } : { x0: wx, y0: wy, x1: wx + w, y1: wy + h }; };
  // Paste a play-area picture P ({ w, h, rgba, gray }) at world (wx, wy) → its undo record, or null (the map is at its biggest).
  Canvas.prototype.paste = function (P, wx, wy) {
    if (!this.ensure(wx, wy, wx + P.w, wy + P.h)) return null;
    const rec = this.region(wx, wy, P.w, P.h), x0 = wx - this.ox, y0 = wy - this.oy, R = this.rgba, C = this.cnt, G = this.gray, S = P.rgba, g = P.gray.d;
    for (let j = 0; j < P.h; j++) for (let i = 0; i < P.w; i++) {
      const k = (y0 + j) * this.w + x0 + i, s = (j * P.w + i) * 4, c = C[k], q = k * 4;
      const put = () => { R[q] = S[s]; R[q + 1] = S[s + 1]; R[q + 2] = S[s + 2]; R[q + 3] = 255; G[k] = g[j * P.w + i]; C[k] = 1; };
      if (!c) { put(); continue; }
      const agree = Math.abs(R[q] - S[s]) + Math.abs(R[q + 1] - S[s + 1]) + Math.abs(R[q + 2] - S[s + 2]) < 60;
      if (agree) { if (c < CAP) C[k] = c + 1; } else if (c <= 1) put(); else C[k] = c - 1; // the colour seen most wins
    }
    this.touch(wx, wy, P.w, P.h);
    return rec;
  };
  // How well a gray picture fits the map at world (wx, wy), where the map has something: { s, filled (0..1), mis (share that clearly differs) }
  Canvas.prototype.score = function (G, wx, wy) {
    const cx = wx - this.ox, cy = wy - this.oy, d = G.d; let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0, bad = 0;
    for (let y = 0; y < G.h; y++) {
      const yy = cy + y; if (yy < 0 || yy >= this.h) continue;
      for (let x = 0; x < G.w; x++) { const xx = cx + x; if (xx < 0 || xx >= this.w) continue; const k = yy * this.w + xx; if (!this.cnt[k]) continue; const u = this.gray[k], v = d[y * G.w + x]; n++; if (Math.abs(u - v) > 32) bad++; sa += u; sb += v; saa += u * u; sbb += v * v; sab += u * v; }
    }
    const filled = n / (G.w * G.h); if (filled < 0.25) return { s: 0, filled, mis: 1 };
    const va = saa - sa * sa / n, vb = sbb - sb * sb / n;
    return { s: va < n * 4 || vb < n * 4 ? 0 : (sab - sa * sb / n) / Math.sqrt(va * vb), filled, mis: bad / n };
  };
  Canvas.prototype.searchAt = function (G, wx, wy, r) {
    let b = null;
    for (let y = wy - r; y <= wy + r; y++) for (let x = wx - r; x <= wx + r; x++) { const q = this.score(G, x, y); if (!b || q.s > b.s) b = { x, y, s: q.s, filled: q.filled, mis: q.mis }; }
    return b;
  };
  Canvas.prototype.bbox = function () { // the part that has something (world px) or null
    let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
    for (let y = 0; y < this.h; y++) { const r = y * this.w; let a = -1, b = -1; for (let x = 0; x < this.w; x++) if (this.cnt[r + x]) { if (a < 0) a = x; b = x; } if (a >= 0) { if (a < x0) x0 = a; if (b > x1) x1 = b; if (y < y0) y0 = y; y1 = y; } }
    return x1 < 0 ? null : { x: x0 + this.ox, y: y0 + this.oy, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  };
  Canvas.prototype.export = function (bb) { // RGBA of a world rect (see-through where there's nothing)
    bb = bb || this.bbox(); if (!bb) return null;
    const out = new Uint8ClampedArray(bb.w * bb.h * 4);
    for (let j = 0; j < bb.h; j++) { const s = (bb.y - this.oy + j) * this.w + bb.x - this.ox; out.set(this.rgba.subarray(s * 4, (s + bb.w) * 4), j * bb.w * 4); }
    return { w: bb.w, h: bb.h, d: out };
  };
  Canvas.prototype.load = function (img, wx, wy) { // a saved map back in (Continue building): everything on it counts as seen twice
    wx = wx || 0; wy = wy || 0; if (!this.ensure(wx, wy, wx + img.w, wy + img.h)) return false;
    for (let j = 0; j < img.h; j++) for (let i = 0; i < img.w; i++) {
      const s = (j * img.w + i) * 4; if (img.d[s + 3] < 16) continue;
      const k = (wy - this.oy + j) * this.w + wx - this.ox + i, q = k * 4;
      this.rgba[q] = img.d[s]; this.rgba[q + 1] = img.d[s + 1]; this.rgba[q + 2] = img.d[s + 2]; this.rgba[q + 3] = 255; this.cnt[k] = 2;
      this.gray[k] = (img.d[s] * 77 + img.d[s + 1] * 150 + img.d[s + 2] * 29) >> 8;
    }
    this.touch(wx, wy, img.w, img.h); return true;
  };

  // Black edges trimmed on one side only are the game's own (a dark status bar, a night sky), not letterboxing: keep them,
  // or the screen would be squeezed to the game's size wrongly.
  function keepEdges(A, fw, fh) {
    if (!['whole', 'full'].includes(A.how)) return A;
    const t = A.y, b = fh - A.y - A.h, l = A.x, r = fw - A.x - A.w, odd = (p, q) => Math.max(p, q) > 2 && Math.min(p, q) < Math.max(p, q) * 0.5;
    const o = Object.assign({}, A);
    if (odd(t, b)) { o.y = 0; o.h = fh; }
    if (odd(l, r)) { o.x = 0; o.w = fw; }
    return o;
  }
  // ---------------------------------------------------------------- the builder: one picture at a time
  // o: { minConf (0.7), minOverlap (0.3), hudTop / hudBottom (% of the screen, 0 = find it), autoHud, flips, maxSide,
  //      nativeW / nativeH (0 = by console / 256 wide), console, area / areaL … (like 📍), keepSec (undo history) }
  function Builder(o) {
    this.o = Object.assign({ minConf: 0.7, minOverlap: 0.3, hudTop: 0, hudBottom: 0, autoHud: true, flips: true, maxSide: 8192, nativeW: 0, nativeH: 0, console: '', area: 'auto', keepSec: 120 }, o || {});
    this.cv = new Canvas(this.o.maxSide); this.hist = []; this.histBytes = 0;
    this.state = 'start'; this.ref = null; this.refFull = null; this.pos = null; this.vel = { dx: 0, dy: 0 }; this.motion = {}; this.area = null; this.areaPrev = null;
    this.hud = null; this.hudLocked = false; this.cand = null; this.cutN = 0; this.stillN = 0; this.relocAt = 0; this.idx = null; this.last = null;
    this.stats = { frames: 0, used: 0, jumps: 0, flips: 0, last: null, conf: 0 }; this.msg = 'Waiting for the first picture…';
  }
  Builder.prototype.setOpts = function (o) { const was = JSON.stringify([this.o.hudTop, this.o.hudBottom, this.o.autoHud]); Object.assign(this.o, o || {}); this.cv.max = Math.max(512, +this.o.maxSide || 8192); if (JSON.stringify([this.o.hudTop, this.o.hudBottom, this.o.autoHud]) !== was) { this.hudLocked = false; this.hud = null; } };
  Builder.prototype.native = function (A) {
    const n = ML.NATIVE[String(this.o.console || '').toLowerCase()] || null, W = +this.o.nativeW || (n ? n[0] : 256);
    return [W, +this.o.nativeH || (n && !+this.o.nativeW ? n[1] : Math.round(W * A.h / A.w))];
  };
  Builder.prototype.out = function (state, msg) { if (state) this.state = state; this.msg = msg; return { state: this.state, msg, stats: this.stats }; };
  // img: RGBA { w, h, d } of the whole capture; t: ms (Date.now() when left out).
  Builder.prototype.add = function (img, t) {
    t = t == null ? Date.now() : t; this.now = t; this.stats.frames++;
    const F = grayOf(img);
    // 1) where the game is in the capture — found once, then kept (the picture has to stay put for offsets to mean anything)
    if (!this.area || this.area.fw !== img.w || this.area.fh !== img.h) {
      if (this.area) { this.area = null; this.motion = {}; this.hud = null; this.hudLocked = false; }
      ML.motionUpdate(this.motion, F);
      const A = ML.gameArea(F, this.o, this.motion), P = this.areaPrev; this.areaPrev = A;
      const same = P && Math.abs(P.x - A.x) <= img.w * 0.02 && Math.abs(P.w - A.w) <= img.w * 0.02 && Math.abs(P.y - A.y) <= img.h * 0.02 && Math.abs(P.h - A.h) <= img.h * 0.02;
      if (/waiting/.test(A.how) || !(['whole', 'full', 'custom'].includes(A.how) || same)) return this.out(this.state === 'start' ? 'start' : null, '🔎 Finding the game picture in your capture — play a little…');
      this.area = Object.assign({ fw: img.w, fh: img.h }, keepEdges(A, img.w, img.h));
    }
    const A = this.area, [NW, NH] = this.native(A);
    const full = resizeRGBA(cropRGBA(img, A.x, A.y, A.w, A.h), NW, NH), fullG = grayOf(full);
    // 2) the status bar
    const manual = +this.o.hudTop > 0 || +this.o.hudBottom > 0;
    if (manual || this.o.autoHud === false) { this.hud = { t: Math.round(NH * Math.min(45, +this.o.hudTop || 0) / 100), b: Math.round(NH * Math.min(45, +this.o.hudBottom || 0) / 100) }; this.hudLocked = true; }
    const H = this.hud || { t: 0, b: 0 }, P = rows(full, fullG, H.t, H.b); P.fullG = fullG;
    if (spread(P.gray) < 6) return this.out(null, '🌑 Dark or blank screen — waiting…');
    this.last = P;
    const S = this.state;
    if (S === 'start') { if (this.cv.ver && this.cv.bbox()) return this.lost(P, !this.ref); return this.first(P); }
    if (S === 'run') return this.run(P);
    if (S === 'cut') return this.cutting(P);
    return this.lost(P);
  };
  Builder.prototype.first = function (P) {
    this.pos = { x: 0, y: 0 }; this.vel = { dx: 0, dy: 0 };
    if (!this.put(P, 0, 0, null, null)) return this.out('run', '📏 The map can’t get any bigger.');
    this.ref = P; return this.out('run', '🧩 Building — play normally, the map grows as you go.');
  };
  Builder.prototype.restart = function (P) { this.cv = new Canvas(this.o.maxSide); this.hist = []; this.histBytes = 0; this.idx = null; this.state = 'start'; this.stats.used = 0; return this.first(P); };
  // the paste, kept for undo with where it was before (oldest dropped past ~64 MB or keepSec)
  Builder.prototype.put = function (P, x, y, ref, pos) {
    const rec = this.cv.paste(P, x, y); if (!rec) return false;
    const bytes = rec.w * rec.h * 6 + P.w * P.h * 4;
    this.hist.push({ t: this.now, rec, ref: ref ? { w: ref.w, h: ref.h, gray: ref.gray } : null, pos: pos ? Object.assign({}, pos) : null, bytes }); this.histBytes += bytes;
    while (this.hist.length > 1 && (this.histBytes > 64e6 || this.now - this.hist[0].t > (+this.o.keepSec || 120) * 1000)) this.histBytes -= this.hist.shift().bytes;
    this.stats.used++; return true;
  };
  Builder.prototype.goodEnough = function (r, A, B) { return r.conf >= +this.o.minConf && (!A || mismatch(A, B, r.dx, r.dy) <= 0.2); };
  Builder.prototype.run = function (P) {
    const r = findOffset(this.ref.gray, P.gray, { minOverlap: this.o.minOverlap, pred: this.vel });
    if (this.goodEnough(r, this.ref.gray, P.gray)) return this.moved(P, r);
    return this.bigChange(P);
  };
  // P is where the last picture was, moved by r
  Builder.prototype.moved = function (P, r) {
    this.stats.last = { dx: r.dx, dy: r.dy }; this.stats.conf = r.conf;
    if (!this.hudLocked && (r.dx || r.dy) && this.o.autoHud !== false) { // first scroll: is there a status bar that didn't move?
      this.hudLocked = true; const band = staticBand(this.ref.fullG || this.ref.gray, P.fullG || P.gray);
      if (band.t || band.b) { this.hud = band; return this.restart(this.cutPlay(P)); } // the map so far has the bar in it: start again without it
    }
    let x = this.pos.x + r.dx, y = this.pos.y + r.dy;
    const q = this.cv.searchAt(P.gray, x, y, 1); if (q && q.filled > 0.5 && q.s > r.conf + 0.01 && q.mis <= 0.2) { x = q.x; y = q.y; } // pinned to the map built so far (no drift)
    const still = !r.dx && !r.dy;
    const ref = this.ref, was = this.pos; this.vel = { dx: x - was.x, dy: y - was.y }; this.pos = { x, y };
    if (still) {
      const ch = changed(ref.gray, P.gray);
      if (ch < 0.002 || ++this.stillN % 3) { this.ref = P; return this.out('run', '🧍 Standing still'); } // nothing moved / only every 3rd picture
    }
    if (!this.put(P, x, y, ref, was)) { this.ref = P; return this.out('run', '📏 The map reached its biggest size — save it, or start a new map for the next part.'); }
    this.ref = P; return this.out('run', '🧩 Building…');
  };
  // the play area of a whole screen P (status bar not decided yet: P is the whole screen) with this.hud taken off
  Builder.prototype.cutPlay = function (P) {
    const g = P.fullG || P.gray, H = this.hud || { t: 0, b: 0 }, h = g.h - H.t - H.b;
    return { w: g.w, h, gray: { w: g.w, h, d: g.d.slice(H.t * g.w, (H.t + h) * g.w) }, rgba: P.rgba.slice(H.t * g.w * 4, (H.t + h) * g.w * 4), fullG: g };
  };
  // Not where the last picture was: somewhere on the map already? Else wait for the picture to settle.
  Builder.prototype.bigChange = function (P) {
    const hit = this.place(P, true);
    if (hit) return this.jump(P, hit, '📍 Found this spot on the map — carrying on.');
    this.cand = P; this.cutN = 1;
    return this.out('cut', '⏳ Big change on screen (a door? a menu?) — waiting for the game…');
  };
  Builder.prototype.cutting = function (P) {
    const r0 = findOffset(this.ref.gray, P.gray, { minOverlap: this.o.minOverlap, pred: { dx: 0, dy: 0 } });
    if (this.goodEnough(r0, this.ref.gray, P.gray)) { this.cand = null; return this.moved(P, r0); } // back to the game (a menu closed)
    const C = this.cand, rc = findOffset(C.gray, P.gray, { minOverlap: this.o.minOverlap, pred: { dx: 0, dy: 0 } });
    if (!this.goodEnough(rc, C.gray, P.gray)) { this.cand = P; if (++this.cutN > 6) return this.out('lost', '❓ Lost — go back to a place you’ve been (or say where this screen goes: ⬅ ⬆ ⬇ ➡).'); return this.out('cut', '⏳ Big change on screen — waiting for the game…'); }
    // a new picture that stays: a new screen (or a menu)
    if (!this.hudLocked && this.o.autoHud !== false) { // a flip shows the status bar too: the rows that didn't change
      const band = staticBand(this.ref.fullG || this.ref.gray, C.fullG || C.gray);
      this.hudLocked = true;
      if (band.t || band.b) { this.hud = band; return this.restart(this.cutPlay(P)); }
    }
    const hit = this.place(C, true) || (this.o.flips !== false ? this.flip(C) : null);
    if (!hit) return this.lost(P);
    this.jump(C, hit, hit.dir ? `${{ right: '➡', left: '⬅', down: '⬇', up: '⬆' }[hit.dir]} New screen ${hit.dir === 'up' ? 'above' : hit.dir === 'down' ? 'below' : 'to the ' + hit.dir}.` : '📍 Found this spot on the map.');
    if (hit.dir) this.stats.flips++;
    this.vel = { dx: 0, dy: 0 };
    if (rc.dx || rc.dy) return this.moved(P, rc);
    this.ref = P; return { state: this.state, msg: this.msg, stats: this.stats };
  };
  Builder.prototype.jump = function (P, hit, msg) {
    const ref = this.ref, was = this.pos; this.pos = { x: hit.x, y: hit.y }; this.vel = { dx: 0, dy: 0 }; this.cand = null; this.stats.jumps++; this.stats.conf = hit.s || 0;
    if (!this.put(P, hit.x, hit.y, ref, was)) { this.ref = P; return this.out('run', '📏 The map reached its biggest size.'); }
    this.ref = P; return this.out('run', msg);
  };
  Builder.prototype.lost = function (P, first) {
    if (this.ref && !first) {
      const r0 = findOffset(this.ref.gray, P.gray, { minOverlap: this.o.minOverlap });
      if (this.goodEnough(r0, this.ref.gray, P.gray)) { this.state = 'run'; return this.moved(P, r0); }
    }
    const hit = this.place(P, !this.relocAt || this.now - this.relocAt > 1500);
    if (hit) return this.jump(P, hit, '📍 Found you on the map — carrying on.');
    return this.out('lost', first ? '❓ Go to a place that’s on the map already — building carries on from there.' : '❓ Lost — go back to a place you’ve been (or say where this screen goes: ⬅ ⬆ ⬇ ➡).');
  };
  // Where is P on the map built so far? The 4 screens around the last one first, then anywhere. → { x, y, s } | null
  Builder.prototype.place = function (P, anywhere) {
    const need = +this.o.minConf + 0.1;
    if (this.pos) {
      let best = null;
      for (const [ax, ay] of [[P.w, 0], [-P.w, 0], [0, P.h], [0, -P.h], [0, 0]]) { const q = this.cv.searchAt(P.gray, this.pos.x + ax, this.pos.y + ay, 3); if (q && q.filled >= 0.6 && q.s >= need && q.mis <= 0.2 && (!best || q.s > best.s)) best = q; }
      if (best) return best;
    }
    if (!anywhere) return null;
    this.relocAt = this.now;
    const bb = this.cv.bbox(); if (!bb || bb.w < P.w || bb.h < P.h) return null;
    if (!this.idx || this.idx.ver !== this.cv.ver) { // the map so far, its empty parts filled with its average grey (black there would spoil the match at its edges)
      const cv = this.cv, g = Uint8Array.from(cv.gray); let s = 0, n = 0;
      for (let i = 0; i < g.length; i++) if (cv.cnt[i]) { s += g[i]; n++; }
      const avg = n ? Math.round(s / n) : 0; for (let i = 0; i < g.length; i++) if (!cv.cnt[i]) g[i] = avg;
      this.idx = { ver: cv.ver, m: new ML.MapIndex({ w: cv.w, h: cv.h, d: g }, 1) };
    }
    const r = ML.locate(this.idx.m, P.gray, { nativeW: P.w, nativeH: P.h, trim: false, minConf: 0.45, last: this.pos ? { cx: this.pos.x - this.cv.ox + P.w / 2, cy: this.pos.y - this.cv.oy + P.h / 2, tw: P.w, th: P.h } : null });
    if (!r || !r.ok) return null; // only a hint: checked below where the map has something
    const q = this.cv.searchAt(P.gray, Math.round(r.cx - P.w / 2) + this.cv.ox, Math.round(r.cy - P.h / 2) + this.cv.oy, 2);
    return q && q.filled >= 0.6 && q.s >= need - 0.05 && q.mis <= 0.2 ? q : null;
  };
  // A screen flip to a part that isn't on the map yet: the side whose edges join best (and that's still empty).
  Builder.prototype.flip = function (P) {
    if (!this.ref || !this.pos || this.ref.w !== P.w || this.ref.h !== P.h) return null;
    const A = this.ref.gray, B = P.gray, out = [];
    for (const [dir, ax, ay] of [['right', P.w, 0], ['left', -P.w, 0], ['down', 0, P.h], ['up', 0, -P.h]]) {
      const x = this.pos.x + ax, y = this.pos.y + ay, f = this.cv.score(B, x, y).filled;
      out.push({ dir, x, y, s: f >= 0.3 ? -1 : edgeScore(A, B, dir) }); // something's there already (and it didn't match): not that side
    }
    out.sort((a, b) => b.s - a.s);
    return out[0].s >= 0.4 && out[0].s - out[1].s >= 0.15 ? out[0] : null;
  };
  // You say where the new screen goes (when lost): next to the last screen, on that side.
  Builder.prototype.placeManual = function (dir) {
    const P = this.last; if (!P || !this.pos) throw new Error('Nothing to place yet.');
    const R = this.ref || P, d = { right: [R.w, 0], left: [-R.w, 0], down: [0, R.h], up: [0, -R.h] }[dir]; if (!d) throw new Error('Pick a side.');
    this.now = Date.now(); return this.jump(P, { x: this.pos.x + d[0], y: this.pos.y + d[1] }, '✔ Placed — carrying on.');
  };
  // Undo the last sec seconds of pastes: back to where it was then (then it looks for you again).
  Builder.prototype.undo = function (sec, now) {
    now = now == null ? Date.now() : now; const cut = now - Math.max(0, +sec || 0) * 1000; let n = 0, last = null;
    while (this.hist.length && this.hist[this.hist.length - 1].t >= cut) { const h = this.hist.pop(); this.histBytes -= h.bytes; this.cv.restore(h.rec); last = h; n++; }
    if (!n) return 0;
    this.stats.used = Math.max(0, this.stats.used - n);
    if (last.ref && last.pos) { this.ref = last.ref; this.pos = last.pos; this.state = 'lost'; this.msg = `↶ Took back ${n} picture${n > 1 ? 's' : ''} — go back there and it carries on.`; }
    else if (this.cv.bbox()) { this.ref = null; this.pos = null; this.state = 'start'; this.msg = '↶ Took back — go to a place that’s on the map.'; }
    else { this.ref = null; this.pos = null; this.state = 'start'; this.msg = '↶ Took back everything — it starts again with the next picture.'; }
    this.vel = { dx: 0, dy: 0 }; this.cand = null;
    return n;
  };
  Builder.prototype.load = function (img) { this.cv.load(img, 0, 0); this.state = 'start'; this.ref = null; this.pos = null; this.msg = '❓ Go to a place that’s on the map already — building carries on from there.'; };
  Builder.prototype.info = function () {
    const bb = this.cv.bbox();
    return { state: this.state, msg: this.msg, size: bb ? { w: bb.w, h: bb.h } : { w: 0, h: 0 }, pos: this.pos, frames: this.stats.frames, used: this.stats.used, jumps: this.stats.jumps, flips: this.stats.flips, last: this.stats.last, conf: this.stats.conf, hud: this.hud, area: this.area, play: this.ref ? { w: this.ref.w, h: this.ref.h } : null, history: this.hist.length };
  };

  const API = { cropRGBA, resizeRGBA, corr, findOffset, staticBand, edgeScore, changed, mismatch, keepEdges, Canvas, Builder };
  if (typeof document === 'undefined') return API;

  // ================================================================ the app page: 🗺️ Map & guide → 🧩 Build a map
  // The builder lives here (not in the form), so switching tabs or the form redrawing doesn't stop it.
  const K = { b: null, on: false, paused: false, label: '', from: '', busy: false, t: null, full: null, err: '', ui: null, game: null, ST: {} };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  function css() {
    if (document.getElementById('mst-css')) return;
    const s = document.createElement('style'); s.id = 'mst-css';
    s.textContent = `.mst-prev{display:block;max-width:100%;background:repeating-conic-gradient(#1a1d26 0 25%,#232735 0 50%) 0 0/16px 16px;border-radius:8px;margin:6px 0;image-rendering:pixelated}
      .mst-stat{font-variant-numeric:tabular-nums}.mst-lost{border:1px dashed #ffb347;border-radius:8px;padding:6px 8px;margin:6px 0}.mst-state-lost{color:#ffb347}.mst-state-run{color:#7ddc8f}`;
    document.head.appendChild(s);
  }
  function decode(b64) {
    return new Promise((ok, no) => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); ok({ w: c.width, h: c.height, d: x.getImageData(0, 0, c.width, c.height).data }); }; im.onerror = () => no(new Error('the picture from OBS didn’t load')); im.src = /^data:/.test(b64) ? b64 : 'data:image/png;base64,' + b64; });
  }
  function loadMap(src) {
    return new Promise((ok, no) => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); ok({ w: c.width, h: c.height, d: x.getImageData(0, 0, c.width, c.height).data }); }; im.onerror = () => no(new Error('that map picture didn’t load')); src = /^(\/|data:)/.test(src) ? src : '/api/map/img?u=' + encodeURIComponent(src); im.src = src + (src.includes('?') ? '&' : '?') + 'v=' + Date.now(); }); // through the app: a picture from another site can't be read
  }
  // the map so far, full size, in a canvas that's never on the page (the preview is a scaled copy)
  function blit() {
    const cv = K.b && K.b.cv; if (!cv || !cv.w) return;
    if (!K.full) K.full = document.createElement('canvas');
    const x = K.full.getContext('2d');
    if (cv.resized || K.full.width !== cv.w || K.full.height !== cv.h) { K.full.width = cv.w; K.full.height = cv.h; x.putImageData(new ImageData(cv.rgba, cv.w, cv.h), 0, 0); cv.resized = false; cv.dirty = null; }
    else if (cv.dirty) { const D = cv.dirty; x.putImageData(new ImageData(cv.rgba, cv.w, cv.h), 0, 0, D.x0 - cv.ox, D.y0 - cv.oy, D.x1 - D.x0, D.y1 - D.y0); cv.dirty = null; }
  }
  // The beat comes from a tiny worker: a page in a background tab (the app while you play) gets its own timers slowed to
  // once a minute after a while, a worker's aren't.
  const CLOCK = 'let t;onmessage=e=>{clearInterval(t);if(e.data>0)t=setInterval(()=>postMessage(0),e.data)}';
  function clock(ms) {
    if (K.ms === ms && (K.clock || K.t)) return; K.ms = ms; clearInterval(K.t); K.t = null;
    if (!K.clock && ms > 0) { try { K.clock = new Worker(URL.createObjectURL(new Blob([CLOCK], { type: 'text/javascript' }))); K.clock.onmessage = () => tick(); } catch (e) { K.clock = null; } }
    if (K.clock) K.clock.postMessage(ms); else if (ms > 0) K.t = setInterval(tick, ms);
  }
  async function tick() {
    if (!K.on) return;
    clock(Math.round(Math.max(0.25, Math.min(5, +K.ST.every || 0.7)) * 1000)); // the setting may have changed
    if (!K.paused && !K.busy) {
      K.busy = true;
      try {
        const f = await (await fetch('/api/map/stitch/frame')).json();
        if (f.error) K.err = f.error;
        else {
          K.err = ''; if (f.opts) { K.ST = Object.assign({}, K.ST, f.opts.stitch || {}); K.b.setOpts(f.opts); }
          if (K.game && f.game && f.game.id !== K.game.id) { K.err = 'Another game is being tracked now — save or discard this map first.'; K.paused = true; }
          else { K.b.add(await decode(f.img)); blit(); }
        }
      } catch (e) { K.err = e.message; } finally { K.busy = false; }
      draw();
    }
  }
  function startLoop() { K.ms = 0; tick(); }
  async function start(label, from) {
    if (K.on) throw new Error('A map is being built already — save or discard it first.');
    K.b = new Builder({}); K.label = String(label || '').trim() || 'My map'; K.from = ''; K.full = null; K.err = ''; K.paused = false;
    if (from) { const img = await loadMap(from.url); K.b.load(img); K.from = from.url; K.label = from.label || K.label; blit(); }
    K.on = true; startLoop(); draw();
  }
  function stop() { K.on = false; clock(0); }
  async function save(hooks) {
    const b = K.b; if (!b) throw new Error('Nothing built yet.');
    const bb = b.cv.bbox(); if (!bb) throw new Error('Nothing on the map yet — play a little first.');
    const px = b.cv.export(bb), c = document.createElement('canvas'); c.width = px.w; c.height = px.h; c.getContext('2d').putImageData(new ImageData(px.d, px.w, px.h), 0, 0);
    const blob = await new Promise(ok => c.toBlob(ok, 'image/png'));
    const q = new URLSearchParams({ label: K.label, url: K.from || '', show: K.ST.show === false ? '0' : '1' });
    const r = await (await fetch('/api/map/stitch/save?' + q, { method: 'POST', headers: { 'content-type': 'image/png' }, body: blob })).json();
    if (r.error) throw new Error(r.error);
    stop(); K.b = null; K.full = null; K.from = '';
    if (hooks && hooks.saved) hooks.saved(r);
    return r;
  }
  function status() { return Object.assign({ on: K.on, paused: K.paused, label: K.label, err: K.err, continuing: !!K.from }, K.b ? K.b.info() : {}); }

  // ---------------------------------------------------------------- the section (card from map-ui.js, U = CheevoUI helpers, M = config.mapGuide)
  function section(card, U, M, hooks) {
    css();
    const D = (U.D && U.D.config().mapGuide && U.D.config().mapGuide.stitch) || {};
    const ST = M.stitch = Object.assign({}, D, M.stitch || {}); K.ST = Object.assign({}, K.ST, ST);
    const c = card('🧩 Build your own map while you play', 'For games VGMaps doesn’t cover, or the parts it leaves out: start it, play normally, and the app pastes the game screens together into one big map as you scroll and walk from screen to screen. <b>2D games</b> (side-scrollers, top-down, screen-by-screen like Zelda). Uses the OBS source and “where the game is” settings of 📍 You are here. When you save it, it becomes one of your own maps for this game — and 📍 you-are-here works on it.');
    const el = document.createElement('div'); c.appendChild(el);
    const game = () => (hooks.game && hooks.game()) || null;
    const own = () => { const g = game(); return g ? ((M.maps || {})[g.id] || []).filter(m => m && m.url) : []; };
    const run = async fn => { try { await fn(); } catch (e) { U.toast(e.message); } draw(); };
    const saved = r => { const g = game(); if (g) { M.maps = M.maps || {}; M.maps[g.id] = r.maps; } if (hooks.ownChanged) hooks.ownChanged(); U.toast(`🧩 Saved “${r.map.label}” (${r.w}×${r.h}) — it’s in your own maps${K.ST.show === false ? '' : ' and on screen'}.`); };
    el.innerHTML = `<div class="mst-idle"><div class="row wrap"><input class="mst-name" placeholder="Name it, e.g. World 1-1" maxlength="60" style="flex:1;min-width:180px"><button class="sm primary mst-start">🧩 Start building a map</button></div>
        <div class="row wrap"><select class="mst-from" style="flex:1;min-width:180px"></select><button class="sm mst-cont">➕ Continue building</button></div></div>
      <div class="mst-busy" hidden><div class="row wrap"><b class="mst-title"></b><button class="sm mst-pause">⏸ Pause</button><button class="sm mst-undo">↶ Undo last ${esc(ST.undoSec || 10)} s</button><button class="sm primary mst-save">💾 Stop &amp; save</button><button class="sm danger mst-drop">✕ Discard</button></div>
        <div class="mst-msg hint"></div><div class="mst-lost" hidden>Lost, and the screen isn’t on the map yet? Say where it goes, next to the last screen: <button class="sm" data-dir="left">⬅</button><button class="sm" data-dir="up">⬆</button><button class="sm" data-dir="down">⬇</button><button class="sm" data-dir="right">➡</button></div>
        <div class="mst-stat hint"></div></div>
      <canvas class="mst-prev" width="1" height="1" hidden></canvas>`;
    const fill = () => { const sel = $('.mst-from'); if (!sel) return; const l = own(), v = sel.value, sig = JSON.stringify([!!game(), l.map(m => m.label)]); if (sel.dataset.sig === sig) return; sel.dataset.sig = sig; sel.innerHTML = l.length ? l.map((m, i) => `<option value="${i}">${esc(m.label)}</option>`).join('') : `<option value="">${game() ? 'No own maps for this game yet' : 'Start tracking a game first'}</option>`; if (v && v < l.length) sel.value = v; };
    const $ = s => el.querySelector(s);
    $('.mst-from').addEventListener('pointerdown', fill); $('.mst-from').addEventListener('focus', fill); fill();
    const ft = setInterval(() => { if (!el.isConnected) clearInterval(ft); else if (document.activeElement !== $(".mst-from")) fill(); }, 1000); // the game / own maps change outside this card
    $('.mst-start').onclick = () => run(async () => { if (!game()) throw new Error('Start tracking a game first.'); K.game = game(); await start($('.mst-name').value, null); });
    $('.mst-cont').onclick = () => run(async () => { const m = own()[+$('.mst-from').value]; if (!m) throw new Error('Pick one of your maps first.'); K.game = game(); await start(m.label, m); });
    $('.mst-pause').onclick = () => run(async () => { K.paused = !K.paused; if (!K.paused) K.err = ''; });
    $('.mst-undo').onclick = () => run(async () => { const n = K.b ? K.b.undo(+K.ST.undoSec || 10) : 0; if (K.b) { K.b.cv.resized = true; blit(); } U.toast(n ? `↶ Took back ${n} picture${n > 1 ? 's' : ''}` : 'Nothing to take back'); });
    $('.mst-save').onclick = () => run(async () => { const b = $('.mst-save'); b.disabled = true; b.textContent = '💾 Saving…'; try { await save({ saved }); } finally { b.disabled = false; b.textContent = '💾 Stop & save'; } });
    $('.mst-drop').onclick = () => run(async () => { if (K.b && K.b.stats.used > 3 && !confirm('Throw away this map?')) return; stop(); K.b = null; K.full = null; });
    el.querySelectorAll('[data-dir]').forEach(b => b.onclick = () => run(async () => { K.b.placeManual(b.dataset.dir); blit(); }));
    // settings (config.mapGuide.stitch)
    const det = document.createElement('details'); det.innerHTML = '<summary class="hint" style="cursor:pointer">⚙️ Settings — how often, status bar, screen size…</summary>';
    const g = document.createElement('div'); g.className = 'grid2'; det.appendChild(g);
    for (const f of [{ p: 'every', l: 'Take a picture every (seconds — faster for fast scrolling)', t: 'number', min: 0.25, max: 5, step: 0.05 }, { p: 'shotW', l: 'Picture width from OBS (px)', t: 'number', min: 256, max: 1920, step: 32 },
      { p: 'minConf', l: 'How sure before pasting (0.5 – 0.95)', t: 'number', min: 0.5, max: 0.95, step: 0.05 }, { p: 'autoHud', l: 'Find the status bar by itself (rows that don’t scroll)', t: 'checkbox' },
      { p: 'hudTop', l: 'Status bar at the top (% of the screen, 0 = find it)', t: 'number', min: 0, max: 45 }, { p: 'hudBottom', l: 'Status bar at the bottom (%)', t: 'number', min: 0, max: 45 },
      { p: 'nativeW', l: 'Game screen width in pixels (0 = like 📍 / by console)', t: 'number', min: 0, max: 2048 }, { p: 'nativeH', l: 'Game screen height (0 = auto)', t: 'number', min: 0, max: 2048 },
      { p: 'flips', l: 'Screen-by-screen games: guess the side of a new screen from its edges', t: 'checkbox' }, { p: 'undoSec', l: 'Undo takes back (seconds)', t: 'number', min: 2, max: 120 },
      { p: 'maxSide', l: 'Biggest map side (px)', t: 'number', min: 1024, max: 16384, step: 256 }, { p: 'show', l: 'Put the map on screen when saved', t: 'checkbox' }])
      g.appendChild(U.field(ST, f, () => { K.ST = Object.assign({}, K.ST, ST); if (hooks.save) hooks.save(); }));
    c.appendChild(det);
    K.ui = { el, draw: () => {
      if (!el.isConnected) return;
      const s = status(); $('.mst-idle').hidden = s.on; $('.mst-busy').hidden = !s.on;
      $('.mst-title').textContent = `${s.paused ? '⏸' : '🔴'} ${s.continuing ? 'Continuing' : 'Building'} “${s.label}”`; $('.mst-pause').textContent = s.paused ? '▶ Resume' : '⏸ Pause';
      $('.mst-msg').innerHTML = s.err ? '⚠ ' + esc(s.err) : esc(s.paused ? '⏸ Paused — Resume when you’re back in the game.' : s.msg || '');
      $('.mst-msg').className = 'mst-msg hint mst-state-' + (s.state || '');
      $('.mst-lost').hidden = !(s.on && s.state === 'lost' && s.pos);
      $('.mst-stat').textContent = s.on ? `Map ${s.size.w}×${s.size.h} px · ${s.used} pictures used of ${s.frames}${s.last ? ` · last move ${s.last.dx}, ${s.last.dy}` : ''} · ${Math.round((s.conf || 0) * 100)}% sure${s.flips ? ` · ${s.flips} screen flips` : ''}${s.hud && (s.hud.t || s.hud.b) ? ` · status bar left out (${s.hud.t ? 'top' : 'bottom'})` : ''}` : '';
      const pv = $('.mst-prev'), cv = K.b && K.b.cv;
      if (!s.on || !cv || !cv.w || !K.full) { pv.hidden = true; return; }
      const bb = cv.bbox() || { x: cv.ox, y: cv.oy, w: cv.w, h: cv.h }, maxW = Math.max(200, (el.clientWidth || 560) - 4), sc = Math.min(maxW / bb.w, 340 / bb.h, 3);
      pv.hidden = false; pv.width = Math.max(1, Math.round(bb.w * sc)); pv.height = Math.max(1, Math.round(bb.h * sc));
      const x = pv.getContext('2d'); x.imageSmoothingEnabled = sc < 1; x.clearRect(0, 0, pv.width, pv.height);
      x.drawImage(K.full, bb.x - cv.ox, bb.y - cv.oy, bb.w, bb.h, 0, 0, pv.width, pv.height);
      if (s.pos && s.play) { x.strokeStyle = s.state === 'run' ? '#ff4f6b' : '#ffb347'; x.lineWidth = 2; x.setLineDash(s.state === 'run' ? [] : [5, 4]); x.strokeRect((s.pos.x - bb.x) * sc, (s.pos.y - bb.y) * sc, s.play.w * sc, s.play.h * sc); }
    } };
    draw();
  }
  function draw() { if (K.ui) K.ui.draw(); }
  return Object.assign(API, { section, status, start, stop, save, K });
});
