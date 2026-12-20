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
    // a row/column is black border even with a few bright specks on it (the mouse pointer, an emulator's little icon)
    const { w, h, d } = img, dark = (n, at) => { let lit = 0; const max = Math.max(2, n * 0.04); for (let k = 0; k < n; k++) if (d[at(k)] > 24 && ++lit > max) return false; return true; };
    let t = 0, b = h, l = 0, r = w;
    while (t < b - 1 && dark(w, k => t * w + k)) t++;
    while (b - 1 > t && dark(w, k => (b - 1) * w + k)) b--;
    while (l < r - 1 && dark(b - t, k => (t + k) * w + l)) l++;
    while (r - 1 > l && dark(b - t, k => (t + k) * w + r - 1)) r--;
    if ((r - l) * (b - t) < w * h * 0.4) return { img, box: { x: 0, y: 0, w, h } }; // mostly black: a dark screen, not bars
    return { img: t || l || b < h || r < w ? crop(img, l, t, r - l, b - t) : img, box: { x: l, y: t, w: r - l, h: b - t } };
  }
  // A template: zero-mean pixels and their spread, ready for normalized cross-correlation.
  // mk (optional, same size): >127 = a pixel that animates or moves in the game (a waterfall, flowing water, sprites) — it
  // isn't drawn that way on the map, so it's left out of the comparison (q = the share that's kept).
  function prep(img, mk) {
    const n = img.w * img.h, z = new Float32Array(n); let m = 0, ss = 0, k = 0;
    const use = mk && mk.w === img.w && mk.h === img.h ? mk.d : null;
    for (let i = 0; i < n; i++) if (!use || use[i] < 128) { m += img.d[i]; k++; }
    const masked = use && k >= n * 0.15 && k < n * 0.98; // mostly animating (or almost nothing): compare everything as usual
    if (!masked) { k = n; m = 0; for (let i = 0; i < n; i++) m += img.d[i]; }
    m /= k;
    for (let i = 0; i < n; i++) { if (masked && use[i] >= 128) { z[i] = 0; continue; } const v = img.d[i] - m; z[i] = v; ss += v * v; }
    return { w: img.w, h: img.h, n, z, norm: Math.sqrt(ss), q: masked ? k / n : 1, flat: ss / k < 9 }; // under ~3 gray levels of contrast: nothing to match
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
    const v = (s2 - s * s / T.n) * (T.q || 1); // (only the kept share of the map window counts)
    return v < T.n * (T.q || 1) * 9 || !T.norm ? 0 : Math.min(1, num / (T.norm * Math.sqrt(v)));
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

  // ---------------------------------------------------------------- 🎯 where on the screen YOU are (the character, not the screen)
  // The map is the level without characters, so what's in the picture but not on the map are the sprites. In colour:
  //  1. line the map up with the picture exactly (emulators stretch the picture a few %, so the match is a few px off),
  //  2. per pixel, how different the picture is from the map (colours fitted first; a pixel 1 px off still counts as same),
  //  3. leave out VGMaps' own printing (black-and-white labels like “START”, letters, frames) and the picture's edges,
  //  4. group what's left into sprite-sized blobs and pick yours: the one you were a moment ago; else near the middle
  //     of the screen; else the only one / a clearly strongest one. Not sure → null (the pin stays on the screen's middle).
  // F, M: { w, h, d: RGBA bytes }. F = the play area scaled to real map pixels (F.w ≈ onMap.w); M = the map around it with
  // `mg` px margin on every side. o.last = { x, y } (px in F) where you were. → { x, y, n } in F's px | null
  // A 16×12 stamp of a picture (zero mean, unit spread) to recognise screens like battles and menus.
  function awayThumb(g) {
    if (!g || !g.w || !g.h) return null;
    const t = resize(g, 16, 12), n = t.d.length; let m = 0; for (let i = 0; i < n; i++) m += t.d[i]; m /= n;
    let v = 0; for (let i = 0; i < n; i++) v += (t.d[i] - m) ** 2; const sd = Math.sqrt(v / n); if (sd < 4) return null; // a blank screen
    return Array.from(t.d, x => Math.round((x - m) / sd * 100) / 100);
  }
  function awayLike(a, b) { if (!a || !b || a.length !== b.length) return -1; let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s / a.length; }
  function spotRGBA(F, M, mg, o) {
    o = o || {};
    const W = F.w, H = F.h, N = W * H;
    if (W < 24 || H < 24) return null;
    const lum = (d, i) => d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
    const Fl = new Float32Array(N); for (let i = 0; i < N; i++) Fl[i] = lum(F.d, i * 4);
    const Ml = new Float32Array(M.w * M.h); for (let i = 0; i < Ml.length; i++) Ml[i] = lum(M.d, i * 4);
    // 1) lining up: picture px (x, y) ↔ map px (mg + dx + (x - W/2)·sx + W/2, …). Coarse on every 3rd px, then fine.
    const mAt = (sx, sy, dx, dy, x, y) => { const mx = Math.round(mg + dx + (x - W / 2) * sx + W / 2), my = Math.round(mg + dy + (y - H / 2) * sy + H / 2); return mx < 0 || my < 0 || mx >= M.w || my >= M.h ? -1 : my * M.w + mx; };
    let keep = null; // (pixels to line up on; null = all)
    const score = (sx, sy, dx, dy, st) => {
      let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
      for (let y = 4; y < H - 4; y += st) for (let x = 4; x < W - 4; x += st) { if (keep && !keep[y * W + x]) continue; const j = mAt(sx, sy, dx, dy, x, y); if (j < 0) continue; const a = Fl[y * W + x], b = Ml[j]; n++; sa += a; sb += b; saa += a * a; sbb += b * b; sab += a * b; }
      const va = saa - sa * sa / n, vb = sbb - sb * sb / n; return n > 50 && va > 0 && vb > 0 ? (sab - sa * sb / n) / Math.sqrt(va * vb) : -1;
    };
    let A = { sx: 1, sy: 1, dx: 0, dy: 0, s: score(1, 1, 0, 0, 3) };
    const fine = () => { const C = Object.assign({}, A);
      for (let k = -2; k <= 2; k++) for (let l = -2; l <= 2; l++) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const sx = C.sx + k * 0.006, sy = C.sy + l * 0.006, v = score(sx, sy, C.dx + dx, C.dy + dy, 3); if (v > A.s) A = { sx, sy, dx: C.dx + dx, dy: C.dy + dy, s: v };
      } };
    // the stretch found last time (same game, same capture) is almost always still right: start there, search wide only if not
    if (o.A) { const v = score(o.A.sx, o.A.sy, o.A.dx, o.A.dy, 3); if (v > A.s) A = { sx: o.A.sx, sy: o.A.sy, dx: o.A.dx, dy: o.A.dy, s: v }; fine(); }
    if (!o.A || A.s < 0.8) {
      const lim = Math.max(2, Math.min(mg - 2, 10));
      for (const sx of [0.92, 0.95, 0.98, 1, 1.02, 1.05, 1.08]) for (const sy of [0.92, 0.95, 0.98, 1, 1.02, 1.05, 1.08])
        for (let dy = -lim; dy <= lim; dy += 2) for (let dx = -lim; dx <= lim; dx += 2) { const v = score(sx, sy, dx, dy, 5); if (v > A.s) A = { sx, sy, dx, dy, s: v }; }
      fine();
    }
    // a waterfall / flowing water / a big moving thing spoils lining up: line up again on the parts that fit best (the
    // still scenery) — twice, each time leaving out what still doesn't fit
    for (let pass = 0; pass < 3 && A.s < 0.6; pass++) {
      const res = [], C = A; let n = 0, sa = 0, sb = 0, saa = 0, sab = 0;
      for (let y = 4; y < H - 4; y += 2) for (let x = 4; x < W - 4; x += 2) { const j = mAt(C.sx, C.sy, C.dx, C.dy, x, y); if (j < 0) continue; const a = Fl[y * W + x], b = Ml[j]; n++; sa += a; sb += b; saa += b * b; sab += a * b; }
      if (n < 100) break;
      const vb = saa - sb * sb / n, gg = vb > 0 ? (sab - sa * sb / n) / vb : 1, k0 = (sa - gg * sb) / n;
      const E = new Float32Array(N).fill(-1);
      for (let y = 4; y < H - 4; y++) for (let x = 4; x < W - 4; x++) { const j = mAt(C.sx, C.sy, C.dx, C.dy, x, y); if (j < 0) continue; const e = Math.abs(Fl[y * W + x] - (gg * Ml[j] + k0)); E[y * W + x] = e; if (!(x & 1) && !(y & 1)) res.push(e); }
      res.sort((p2, q2) => p2 - q2); const cut = res[Math.floor(res.length * (pass ? 0.3 : 0.5))];
      keep = new Uint8Array(N); for (let i = 0; i < N; i++) keep[i] = E[i] >= 0 && E[i] <= cut ? 1 : 0;
      A = Object.assign({}, C, { s: score(C.sx, C.sy, C.dx, C.dy, 3) });
      const lim = Math.max(2, Math.min(mg - 2, 10));
      for (const sx of [0.95, 0.98, 1, 1.02, 1.05]) for (const sy of [0.95, 0.98, 1, 1.02, 1.05]) for (let dy = -lim; dy <= lim; dy += 2) for (let dx = -lim; dx <= lim; dx += 2) { const v = score(C.sx * sx, C.sy * sy, C.dx + dx, C.dy + dy, 5); if (v > A.s) A = { sx: C.sx * sx, sy: C.sy * sy, dx: C.dx + dx, dy: C.dy + dy, s: v }; }
      fine(); A.robust = true;
    }
    keep = null;
    if (A.s < 0.5) return { why: 'align', s: Math.round(A.s * 100) / 100, cands: [] }; // can't line it up well: not worth guessing
    // 2) colour fit per channel (picture ≈ g·map + k), then the difference — the smallest among the map px around
    const g = [1, 1, 1], kk = [0, 0, 0];
    for (let ch = 0; ch < 3; ch++) {
      let n = 0, sa = 0, sb = 0, sbb = 0, sab = 0;
      for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) { const j = mAt(A.sx, A.sy, A.dx, A.dy, x, y); if (j < 0) continue; const a = F.d[(y * W + x) * 4 + ch], b = M.d[j * 4 + ch]; n++; sa += a; sb += b; sbb += b * b; sab += a * b; }
      const vb = sbb - sb * sb / n; g[ch] = vb > 1 ? (sab - sa * sb / n) / vb : 1; kk[ch] = (sa - g[ch] * sb) / n;
    }
    const D = new Float32Array(N), isLabel = new Uint8Array(N);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4; let best = 1e9;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const j = mAt(A.sx, A.sy, A.dx, A.dy, x + ox, y + oy); if (j < 0) continue;
        let d = 0; for (let ch = 0; ch < 3; ch++) d += Math.abs(F.d[i + ch] - (g[ch] * M.d[j * 4 + ch] + kk[ch]));
        if (d < best) best = d;
      }
      D[y * W + x] = best === 1e9 ? 0 : best;
    }
    // 3) VGMaps' printing: map blocks that are mostly pure black + pure white (text boxes, letters) don't count
    const B = 6, grey = (d, j) => { const r = d[j], gg = d[j + 1], b = d[j + 2], mx = Math.max(r, gg, b), mn = Math.min(r, gg, b); return mx - mn < 40 ? (mx < 45 ? 1 : mn > 210 ? 2 : 0) : 0; };
    for (let by = 0; by < H; by += B) for (let bx = 0; bx < W; bx += B) {
      let k0 = 0, k1 = 0, k2 = 0;
      for (let y = by; y < Math.min(H, by + B); y++) for (let x = bx; x < Math.min(W, bx + B); x++) { const j = mAt(A.sx, A.sy, A.dx, A.dy, x, y); if (j < 0) continue; const t = grey(M.d, j * 4); k0++; if (t === 1) k1++; else if (t === 2) k2++; }
      if (k0 && k1 >= k0 * 0.15 && k2 >= k0 * 0.15 && k1 + k2 >= k0 * 0.6) for (let y = Math.max(0, by - 2); y < Math.min(H, by + B + 2); y++) for (let x = Math.max(0, bx - 2); x < Math.min(W, bx + B + 2); x++) isLabel[y * W + x] = 1;
    }
    // 4) what's left, in blobs
    const vals = []; for (let i = 0; i < N; i += 3) vals.push(D[i]); vals.sort((p, q) => p - q);
    const thr0 = vals[Math.floor(vals.length * 0.5)] * 5, thr = Math.max(90, Math.min(220, thr0)), busy = thr0 > 220; // (capped: busy scenery — a waterfall — shouldn't hide you; but then no guessing)
    const edge = 3, on = new Uint8Array(N);
    for (let y = edge; y < H - edge; y++) for (let x = edge; x < W - edge; x++) { const i = y * W + x; if (D[i] > thr && !isLabel[i]) on[i] = 1; }
    const blobs = [], maxW = Math.min(56, W * 0.35), maxH = Math.min(64, H * 0.4);
    // groups of different pixels (gap: how far apart pixels of one group may be). A group too big to be a character (a map
    // label, a strip of scenery) is split again with no gap, so a character standing right next to it comes loose.
    const group = (mask, gap, keep) => {
      const seen = new Uint8Array(N), st = [], out = [];
      for (let i = 0; i < N; i++) {
        if (!mask[i] || seen[i]) continue;
        const px = []; let n = 0, sx = 0, sy = 0, pow = 0, x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1; st.push(i); seen[i] = 1;
        while (st.length) {
          const j = st.pop(), x = j % W, y = (j / W) | 0; px.push(j); n++; sx += x; sy += y; pow += D[j] - thr; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
          for (let oy = -gap - 1; oy <= gap + 1; oy++) for (let ox = -gap - 1; ox <= gap + 1; ox++) { const xx = x + ox, yy = y + oy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const q = yy * W + xx; if (mask[q] && !seen[q]) { seen[q] = 1; st.push(q); } }
        }
        out.push({ x: sx / n, y: sy / n, n, pow, bw: x1 - x0 + 1, bh: y1 - y0 + 1, px });
      }
      return out;
    };
    const ok = q => q.n >= 12 && q.bw >= 8 && q.bh >= 8 && q.bw <= maxW && q.bh <= maxH && q.n >= q.bw * q.bh * 0.15 && q.bh <= q.bw * 3.2 && q.bw <= q.bh * 3.2; // (a ladder or a pole isn't a character) // characters are ≥ ~8 px each way
    for (const q of group(on, 1)) {
      if (ok(q)) { blobs.push(q); continue; }
      if (q.bw <= maxW && q.bh <= maxH) continue; // too small / thin: not a character
      const sub = new Uint8Array(N); for (const j of q.px) sub[j] = 1;
      for (const r of group(sub, 0)) if (ok(r)) blobs.push(r);
    }
    // 3b) a character stands alone: one compact blob with the scenery around it matching the map. A waterfall or flowing
    //     water differs everywhere around its bits too — those bits aren't characters.
    for (const q of blobs) {
      let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1; for (const j of q.px) { const x = j % W, y = (j / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      let ring = 0, rn = 0; const R = 6;
      for (let y = Math.max(0, y0 - R); y <= Math.min(H - 1, y1 + R); y++) for (let x = Math.max(0, x0 - R); x <= Math.min(W - 1, x1 + R); x++) { if (x >= x0 && x <= x1 && y >= y0 && y <= y1) continue; rn++; if (D[y * W + x] > thr * 0.7) ring++; }
      q.alone = rn ? ring / rn : 0;
      // its colours: 4×4×4 bins of the picture's pixels in the blob (what the character looks like)
      const h = new Float32Array(64); for (const j of q.px) { const i = j * 4; h[((F.d[i] >> 6) << 4) | ((F.d[i + 1] >> 6) << 2) | (F.d[i + 2] >> 6)]++; }
      for (let k = 0; k < 64; k++) h[k] /= q.px.length; q.hist = h;
    }
    const lone = blobs.filter(q => q.alone < 0.22), crowded = (busy || !lone.length) && blobs.length > 0; // all in busy scenery (you in front of a waterfall): only what you look like / where you just were can tell
    const all = crowded && !lone.length ? blobs.slice().sort((p2, q2) => q2.pow - p2.pow).slice(0, 8) : lone;
    const lookSim = q => { const L = o.look && o.look.h; if (!L || L.length !== 64) return 0; let s2 = 0; for (let k = 0; k < 64; k++) s2 += Math.min(q.hist[k], +L[k] || 0); const sz = o.look.w ? Math.min(q.bw, o.look.w) / Math.max(q.bw, o.look.w) : 1; return s2 * (0.7 + 0.3 * sz); };
    // where on the map that is, from the map area's top-left (the lining up included)
    const at = q => ({ mx: A.dx + (q.x - W / 2) * A.sx + W / 2, my: A.dy + (q.y - H / 2) * A.sy + H / 2 });
    const cands = all.slice(0, 8).map(q => Object.assign({ x: q.x, y: q.y, bw: q.bw, bh: q.bh, hist: Array.from(q.hist) }, at(q)));
    const none = why => ({ A, cands, why, n: all.length, crowded, blobs: blobs.length });
    if (!all.length || (!crowded && all.length > 12)) return none(all.length ? 'busy' : 'nothing'); // nothing — or too much differs (wrong spot, a menu, a cutscene)
    const pick = (q, why) => Object.assign({ A, x: q.x, y: q.y, bw: q.bw, bh: q.bh, hist: Array.from(q.hist), why, n: all.length, sure: A.s, cands }, at(q));
    const lp = o.last, dist = (q, p) => Math.hypot(q.x - p.x, q.y - p.y);
    // 1) the one that was you a moment ago
    if (lp) { const near = all.filter(q => dist(q, lp) < Math.max(28, Math.min(W, H) * 0.25)).sort((p, q) => dist(p, lp) - dist(q, lp))[0]; if (near) return pick(near, 'track'); }
    // 2) the one that looks like you (learned for this game)
    if (o.look) { const sc = all.map(q => ({ q, v: lookSim(q) })).sort((p, q) => q.v - p.v); if (sc[0].v >= (crowded ? 0.6 : 0.5) && sc[0].v >= (sc[1] ? sc[1].v : 0) + 0.12) return pick(sc[0].q, 'look'); }
    if (crowded) return none('crowded');
    // 3) near where this game keeps you on screen (learned; else the middle)
    const mid = o.prior && o.prior.x != null ? { x: o.prior.x * W, y: o.prior.y * H } : { x: W / 2, y: H / 2 };
    const c0 = all.slice().sort((p, q) => dist(p, mid) - dist(q, mid))[0];
    if (Math.abs(c0.x - mid.x) < W * 0.2 && Math.abs(c0.y - mid.y) < H * 0.2) return pick(c0, 'middle');
    // map printing over the middle of the screen (e.g. “START” where you begin): you may be hidden under it — don't guess
    let lab = 0, tot = 0; for (let y = Math.round(H * 0.38); y < H * 0.62; y++) for (let x = Math.round(W * 0.38); x < W * 0.62; x++) { tot++; lab += isLabel[y * W + x]; }
    if (lab > tot * 0.08) return none('label');
    if (all.length === 1) return pick(c0, 'only');
    const byPow = all.slice().sort((p, q) => q.pow - p.pow);
    return byPow[0].pow >= 1.8 * byPow[1].pow ? pick(byPow[0], 'strongest') : none('unsure');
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
    if (o.sizeOnly && o.sizeOnly.tw) { add(o.sizeOnly.tw, o.sizeOnly.th); return out; } // the size this game's maps already matched at: try only that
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
  // ---------------------------------------------------------------- where the game picture is inside the capture
  // Captures often have a bezel / side art / a border around the game. The bezel never changes and the game does, so the
  // pixels that change between frames show where the game is. motion: { w, h, prev, hits, frames } kept between frames.
  function motionUpdate(m, F) {
    if (!m.prev || m.w !== F.w || m.h !== F.h) { m.w = F.w; m.h = F.h; m.prev = F.d.slice(); m.hits = new Uint16Array(F.w * F.h); m.frames = 0; return m; }
    let changed = 0;
    for (let i = 0; i < F.d.length; i++) if (Math.abs(F.d[i] - m.prev[i]) > 10) { if (m.hits[i] < 65535) m.hits[i]++; changed++; }
    if (changed > F.d.length * 0.002) m.frames++; // a frame where something moved
    m.prev = F.d.slice();
    return m;
  }
  const ASPECT = { 'game boy': 10 / 9, 'game boy color': 10 / 9, 'game boy advance': 3 / 2, 'game gear': 10 / 9, 'nintendo ds': 4 / 3, 'atari lynx': 160 / 102, 'neo geo pocket': 160 / 152, 'wonderswan': 224 / 144, 'virtual boy': 384 / 224, 'playstation portable': 16 / 9 };
  // → { x, y, w, h } in frame pixels (the part to match) and how it was found.
  function gameArea(F, o, m) {
    o = o || {};
    const A = o.area || 'auto';
    if (A === 'custom') {
      const l = clampP(o.areaL), r = clampP(o.areaR), t = clampP(o.areaT), b = clampP(o.areaB);
      const x = Math.round(F.w * l / 100), y = Math.round(F.h * t / 100), w = Math.max(8, Math.round(F.w * (100 - l - r) / 100)), h = Math.max(8, Math.round(F.h * (100 - t - b) / 100));
      return { x, y, w: Math.min(w, F.w - x), h: Math.min(h, F.h - y), how: 'custom' };
    }
    const tb = trim(F).box; // black bars off
    if (A === 'full') return Object.assign({ how: 'full' }, tb);
    const asp = +o.aspect || ASPECT[String(o.console || '').toLowerCase()] || (o.nativeW && o.nativeH && o.nativeW / o.nativeH < 1.25 ? o.nativeW / o.nativeH : 4 / 3);
    if (tb.w / tb.h <= asp * 1.12) return Object.assign({ how: 'whole' }, tb); // the capture is (about) the game's shape: nothing around it
    // wider than the game: find the moving columns
    let L = -1, R = -1, T = -1, B = -1;
    if (m && m.hits && m.w === F.w && m.h === F.h && m.frames >= 2) {
      const need = Math.max(1, Math.round(m.frames * 0.05)), colN = new Uint16Array(F.w), rowN = new Uint16Array(F.h);
      for (let y = tb.y; y < tb.y + tb.h; y++) for (let x = tb.x; x < tb.x + tb.w; x++) if (m.hits[y * F.w + x] >= need) { colN[x]++; rowN[y]++; }
      const minC = Math.max(1, tb.h * 0.01), minR = Math.max(1, tb.w * 0.005);
      for (let x = tb.x; x < tb.x + tb.w; x++) if (colN[x] >= minC) { if (L < 0) L = x; R = x; }
      for (let y = tb.y; y < tb.y + tb.h; y++) if (rowN[y] >= minR) { if (T < 0) T = y; B = y; }
    }
    const h = tb.h, w = Math.min(tb.w, Math.round(h * asp));
    if (L < 0) return { x: Math.round(tb.x + (tb.w - w) / 2), y: tb.y, w, h, how: 'centre (waiting for movement)', guess: true, asp };
    // the game box: game-shaped, as tall as the capture, around what moves (wider movement than that: use the movement itself)
    const mw = R - L + 1;
    if (mw > w * 0.6) return { x: L, y: tb.y, w: mw, h, how: 'movement' }; // it scrolled across most of the game: its edges are the game's edges
    // side art / bezels are usually centred: keep the game box in the middle unless the movement reaches outside it
    const mid = Math.round(tb.x + (tb.w - w) / 2), x = L >= mid && R <= mid + w ? mid : Math.round(Math.max(tb.x, Math.min(tb.x + tb.w - w, L < mid ? L : R - w + 1)));
    return { x, y: tb.y, w, h, how: 'movement', guess: true, asp };
  }
  const clampP = v => Math.max(0, Math.min(45, +v || 0));

  function locate(map, frame, o) {
    o = o || {}; const t0 = Date.now(), minConf = o.minConf != null ? +o.minConf : 0.6, b = map.scale;
    let G = null; const fw0 = frame.w, fh0 = frame.h; let MK = o.mask && o.mask.w === frame.w && o.mask.h === frame.h ? o.mask : null;
    if (o.box) { G = o.box; frame = crop(frame, G.x, G.y, G.w, G.h); if (MK) MK = crop(MK, G.x, G.y, G.w, G.h); } // only the game picture (no bezel / border)
    const tr = o.trim === false ? { img: frame } : trim(frame), F = tr.img;
    if (MK && tr.box && (tr.box.w !== MK.w || tr.box.h !== MK.h)) MK = crop(MK, tr.box.x, tr.box.y, tr.box.w, tr.box.h);
    const top = Math.max(0, Math.min(0.45, +o.ignoreTop || 0)), bot = Math.max(0, Math.min(0.45, +o.ignoreBottom || 0));
    const P = crop(F, 0, F.h * top, F.w, F.h * (1 - top - bot)); // the play area (without the status bar)
    const PM = MK ? crop(MK, 0, MK.h * top, MK.w, MK.h * (1 - top - bot)) : null, tmpl = (w, h) => prep(resize(P, w, h), PM ? resize(PM, w, h) : null);
    const list = sizes(o, F.w, F.h);
    let best = null, tried = 0, flat = false;
    const one = (tw, th, near) => {
      tried++;
      const bw = tw * b, bh = th * (1 - top - bot) * b; // the play area on the base level
      if (bw < 8 || bh < 6 || bw > map.base.w || bh > map.base.h) return null;
      const fc = pow2(Math.min(bw / 12, bh / 8)); let fmin = 1; while (fmin < fc && bw / fmin > P.w * 1.01) fmin *= 2; // finest level: the frame isn't blown up
      const Lc = map.level(fc, true), Tc = tmpl(bw / Lc.fx, bh / Lc.fy);
      if (Tc.flat) { flat = true; return null; }
      let reg = null;
      if (near) { const cx = near.cx * b / Lc.fx, cy = near.cy * b / Lc.fy, rx = Tc.w * 1.6, ry = Tc.h * 1.6; reg = { x0: Math.floor(cx - Tc.w / 2 - rx), x1: Math.ceil(cx - Tc.w / 2 + rx), y0: Math.floor(cy - Tc.h / 2 - ry), y1: Math.ceil(cy - Tc.h / 2 + ry) }; }
      const peaks = scan(Lc, Tc, reg, near ? 9 : 10); if (!peaks.length) return null;
      const res = peaks.map(p => { // down the pyramid, ±2 px at each level around where the coarser level pointed
        let L = Lc, x = p.x, y = p.y, s = p.s;
        for (let f = fc / 2; f >= fmin; f /= 2) {
          const N = map.level(f), T = tmpl(bw / N.fx, bh / N.fy), gx = Math.round(x * L.fx / N.fx), gy = Math.round(y * L.fy / N.fy);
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
      r.margin = r.s - (other ? other.s : 0); // how far ahead of the best spot elsewhere on the map
      // look-alike rooms: every distinct spot about as good as the best (the app picks between them: 🚪 / 🧭 / 🤖 / 🎮)
      const cands = [];
      for (const q of res) if (q.s >= Math.max(minConf, r.s - 0.06) && cands.length < 8 && !cands.some(c => Math.abs(q.cx - c.cx) < r.pw / 2 && Math.abs(q.cy - c.cy) < r.ph / 2)) cands.push(q);
      if (r.ambiguous && o.last && o.last.cx != null) { // the same-looking spot twice (repeated rooms): the one nearer the last spot
        const dist = q => Math.hypot(q.cx - o.last.cx, q.cy - o.last.cy);
        if (dist(other) < dist(r)) { other.ambiguous = true; other.cands = cands; return other; }
      }
      r.cands = cands;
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
    // A bit under the bar but clearly the only good spot on the map (map labels / colour filters lower the score): still a match.
    const clear = !best.ambiguous && best.s >= minConf - 0.15 && (best.margin || 0) >= 0.1;
    // where the play area is: in the picture (px of the picture given) and on the map (real map px) — for 🎯 spotting you in it
    const tb = tr.box || { x: 0, y: 0 }, play = { x: (G ? G.x : 0) + tb.x, y: (G ? G.y : 0) + tb.y + F.h * top, w: F.w, h: F.h * (1 - top - bot), fw: fw0, fh: fh0 }, onMap = { x: best.cx - best.pw / 2, y: best.cy - best.ph / 2, w: best.pw, h: best.ph };
    return { play, onMap, ok: best.s >= minConf || clear, clear: best.s < minConf && clear, margin: Math.round((best.margin || 0) * 1000) / 1000, conf: Math.round(best.s * 1000) / 1000, x: pct(best.cx / W), y: pct(best.cy / H), cx: Math.round(best.cx), cy: Math.round(best.cy),
      rect: { x: pct((best.cx - best.pw / 2) / W), y: pct((best.cy - best.ph / 2) / H), w: pct(best.pw / W), h: pct(best.ph / H) },
      size: { tw: Math.round(best.tw), th: Math.round(best.th) }, near: !!best.near, ambiguous: !!best.ambiguous, tried, ms: Date.now() - t0,
      cands: best.ambiguous && best.cands && best.cands.length > 1 ? best.cands.map(q => ({ x: pct(q.cx / W), y: pct(q.cy / H), cx: Math.round(q.cx), cy: Math.round(q.cy), conf: Math.round(q.s * 1000) / 1000 })) : undefined };
  }
  // The game area, then locate() on it. m: the motion state for this page.
  // The status bar, found by watching: rows at the top / bottom of the game that hardly ever change while the rows under
  // them do (walking into a new room changes the whole play area, not the bar). → [top, bottom] (fractions) | null
  function hudRows(m, F, A) {
    if (!m || !m.hits || m.w !== F.w || m.h !== F.h || m.frames < 3) return null;
    const tb = trim(crop(F, A.x, A.y, A.w, A.h)).box, y0 = A.y + tb.y, x0 = A.x + tb.x, rows = [];
    for (let y = y0; y < y0 + tb.h; y++) { let n = 0; for (let x = x0; x < x0 + tb.w; x++) if (m.hits[y * F.w + x]) n++; rows.push(n / tb.w); }
    const med = rows.slice().sort((a, b) => a - b)[rows.length >> 1]; if (!(med >= 0.08)) return null; // the play area hasn't changed enough yet
    const quiet = v => v < med * 0.3; let t = 0, b = 0;
    while (t < rows.length && quiet(rows[t])) t++;
    while (b < rows.length && quiet(rows[rows.length - 1 - b])) b++;
    const ft = Math.round(t / rows.length * 1000) / 1000, fb = Math.round(b / rows.length * 1000) / 1000;
    const out = [ft >= 0.08 && ft <= 0.4 ? ft : 0, fb >= 0.08 && fb <= 0.4 ? fb : 0];
    return out[0] || out[1] ? out : null;
  }
  // locate() in the game area A; a status bar is found by itself (watched rows, or the usual sizes) and kept per map.
  function findIn(map, frame, o, m, A, manual, hudKey, trial) {
    const whole = A.x === 0 && A.y === 0 && A.w === frame.w && A.h === frame.h, box = whole ? null : A;
    const kept = !manual && m && m.hud && m.hud.key === hudKey ? m.hud : null;
    let r = locate(map, frame, Object.assign({}, o, { box }, kept ? { ignoreTop: kept.t, ignoreBottom: kept.b } : {}));
    if (kept) r.hud = { t: kept.t, b: kept.b };
    if ((!r.ok || r.conf < 0.8) && !manual && o.autoHud !== false && (trial || !(m && m.hudPause > Date.now()))) {
      const base = r, seen = hudRows(m, frame, A);
      const tries = [seen, [0.15, 0], [0.22, 0], [0.25, 0], [0, 0.18]].filter((v, i, all) => v && (!kept || v[0] !== kept.t || v[1] !== kept.b) && all.findIndex(q => q && Math.abs(q[0] - v[0]) < 0.01 && Math.abs(q[1] - v[1]) < 0.01) === i);
      if (kept) tries.unshift([0, 0]);
      for (const [t, b] of tries) {
        const q = locate(map, frame, Object.assign({}, o, { box, ignoreTop: t, ignoreBottom: b }));
        if (q.conf > r.conf + (r === base ? 0.05 : 0)) { r = q; r.hud = { t, b }; } // a strip has to clearly help
        if (r.ok && r.conf > 0.85) break;
      }
      if (m && !trial) { if (r !== base && r.ok && r.hud && (r.hud.t || r.hud.b)) m.hud = { key: hudKey, t: r.hud.t, b: r.hud.b }; else m.hudPause = Date.now() + 15000; }
    }
    return r;
  }
  // The game area, then locate() in it. m: the motion state for this page.
  // What animates or moves between this picture and the last one, after allowing for the camera scrolling: a waterfall,
  // flowing water, flickering torches, characters. Those parts aren't on the map the way the game shows them, so the
  // search leaves them out. → { w, h, d } (frame size; 255 = animating) | null (no earlier picture / can't tell)
  function animMask(m, F) {
    const prev = m.aprev; m.aprev = F;
    if (!prev || prev.w !== F.w || prev.h !== F.h) return null;
    const sw = 80, sh = Math.max(8, Math.round(F.h * sw / F.w)), A = resize(prev, sw, sh), B = resize(F, sw, sh), S = F.w / sw;
    let best = { s: -1, dx: 0, dy: 0 };
    const rx = Math.round(sw * 0.4), ry = Math.round(sh * 0.4);
    for (let dy = -ry; dy <= ry; dy++) for (let dx = -rx; dx <= rx; dx++) {
      let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
      for (let y = Math.max(0, dy); y < Math.min(sh, sh + dy); y += 2) for (let x = Math.max(0, dx); x < Math.min(sw, sw + dx); x += 2) { const b = B.d[y * sw + x], a = A.d[(y - dy) * sw + x - dx]; n++; sa += a; sb += b; saa += a * a; sbb += b * b; sab += a * b; }
      if (n < sw * sh * 0.12) continue;
      const va = saa - sa * sa / n, vb = sbb - sb * sb / n; if (va < n * 9 || vb < n * 9) continue;
      const v = (sab - sa * sb / n) / Math.sqrt(va * vb); if (v > best.s + 1e-6 || (Math.abs(v - best.s) < 1e-6 && Math.abs(dx) + Math.abs(dy) < Math.abs(best.dx) + Math.abs(best.dy))) best = { s: v, dx, dy };
    }
    if (best.s < 0.45) return null; // a different scene (a room change, a menu): nothing to compare
    const DX = Math.round(best.dx * S), DY = Math.round(best.dy * S), W = F.w, H = F.h, raw = new Uint8Array(W * H); let k = 0, tot = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const px = x - DX, py = y - DY; if (px < 0 || py < 0 || px >= W || py >= H) continue; tot++; if (Math.abs(F.d[y * W + x] - prev.d[py * W + px]) > 28) { raw[y * W + x] = 1; k++; } }
    if (!tot || k > tot * 0.7 || k < tot * 0.02) return null; // nearly everything changed (a flash) or nearly nothing
    const d = new Float32Array(W * H); // grown by 2 px: edges of animated parts count too
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (!raw[y * W + x]) continue; for (let j = Math.max(0, y - 2); j <= Math.min(H - 1, y + 2); j++) for (let i = Math.max(0, x - 2); i <= Math.min(W - 1, x + 2); i++) d[j * W + i] = 255; }
    return { w: W, h: H, d };
  }
  function locateGame(map, frame, o, m) {
    o = o || {}; if (m) motionUpdate(m, frame);
    if (m && o.anim !== false) { const mk = animMask(m, frame); if (mk) o = Object.assign({}, o, { mask: mk }); else if (o.mask) o = Object.assign({}, o, { mask: null }); }
    const manual = +o.ignoreTop || +o.ignoreBottom, hudKey = o.mapKey || '';
    const keptA = m && m.asp && m.asp.key === hudKey ? m.asp.a : 0;
    let A = gameArea(frame, keptA ? Object.assign({}, o, { aspect: keptA }) : o, m);
    let r = findIn(map, frame, o, m, A, manual, hudKey);
    // The game's width inside a wider capture (side art, a bezel) is a guess from its shape: emulators show NES / SNES
    // games at 4:3 or at their pixel shape (8:7, a bit narrower) — try the other shapes, keep the one that works per map.
    if (A.guess && m && (!r.ok || r.conf < 0.85) && !(m.aspPause > Date.now())) {
      let best = null;
      for (const a of [4 / 3, 8 / 7 * 256 / 224, 1.25, 3 / 2]) {
        if (Math.abs(a - A.asp) < 0.01) continue;
        const B = gameArea(frame, Object.assign({}, o, { aspect: a }), m), q = findIn(map, frame, o, m, B, manual, hudKey, true);
        if (q.conf > (best ? best.r.conf : r.conf + 0.04)) best = { r: q, A: B, a };
        if (best && best.r.ok && best.r.conf > 0.85) break;
      }
      if (best) { r = best.r; A = best.A; m.asp = { key: hudKey, a: best.a }; if (r.hud && (r.hud.t || r.hud.b) && r.ok) m.hud = { key: hudKey, t: r.hud.t, b: r.hud.b }; }
      else m.aspPause = Date.now() + 20000;
    }
    r.area = { x: Math.round(A.x / frame.w * 1000) / 10, y: Math.round(A.y / frame.h * 1000) / 10, w: Math.round(A.w / frame.w * 1000) / 10, h: Math.round(A.h / frame.h * 1000) / 10, how: A.how };
    if (m && o.follow !== false) followUpdate(m, frame, A, manual ? [+o.ignoreTop || 0, +o.ignoreBottom || 0] : r.hud ? [r.hud.t, r.hud.b] : [0, 0], hudKey, r);
    return r;
  }

  // ---------------------------------------------------------------- 🚪 room to room (look-alike rooms, e.g. Zelda's dungeons)
  // Between two pictures of the game: how far the screen scrolled (🚪 the camera moved to the next room) and how far the
  // dot on the status bar's little map moved (🧭). The app adds these up and picks the look-alike room you walked into.
  // shift(A, B): the content of B is A slid by (dx, dy) → the camera moved the other way. → { dx, dy } (fractions of the
  // picture) | { dx: 0, dy: 0, still | none }. Overlapping readings (identical rooms) → the smaller slide wins.
  function shift(A, B, prev) {
    if (!A || !B || A.w !== B.w || A.h !== B.h) return null;
    const w = A.w, h = A.h;
    const nc = (dx, dy) => {
      const x0 = Math.max(0, dx), x1 = Math.min(w, w + dx), y0 = Math.max(0, dy), y1 = Math.min(h, h + dy), n = (x1 - x0) * (y1 - y0);
      if (n < w * h * 0.28) return -1;
      let sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
      for (let y = y0; y < y1; y++) { const rb = y * w, ra = (y - dy) * w - dx; for (let x = x0; x < x1; x++) { const b = B.d[rb + x], a = A.d[ra + x]; sa += a; sb += b; saa += a * a; sbb += b * b; sab += a * b; } }
      const va = saa - sa * sa / n, vb = sbb - sb * sb / n; if (va < n * 9 || vb < n * 9) return -1; // a plain screen: no reading
      return (sab - sa * sb / n) / Math.sqrt(va * vb);
    };
    const s0 = nc(0, 0);
    if (s0 > 0.97) return { dx: 0, dy: 0, s: s0, still: true };
    const all = []; // the best reading for each direction (camera moves: +x right, +y down)
    const tryAxis = (ax, n, mk) => { const B = {}; for (let d = Math.max(2, Math.round(n * 0.04)); d <= Math.round(n * 0.72); d++) for (const sg of [1, -1]) { const s = nc(...mk(sg * d)); if (s >= 0 && (!B[sg] || s > B[sg].s + 0.005)) B[sg] = { ax, s, f: sg * d / n }; } for (const sg of [1, -1]) if (B[sg]) all.push(B[sg]); };
    tryAxis('x', w, d => [d, 0]); tryAxis('y', h, d => [0, d]);
    const ok = all.filter(q => q.s >= 0.8 && q.s >= s0 + 0.1).sort((a, b) => b.s - a.s || Math.abs(a.f) - Math.abs(b.f));
    if (!ok.length) return { dx: 0, dy: 0, s: s0, none: true };
    const top = ok.filter(q => q.s >= ok[0].s - 0.02), move = q => ({ dx: q.ax === 'x' ? -q.f : 0, dy: q.ax === 'y' ? -q.f : 0, s: Math.round(q.s * 1000) / 1000 });
    if (prev && (prev.dx || prev.dy)) { // a scroll keeps going the same way (identical rooms read both ways)
      const same = top.find(q => q.ax === (prev.dx ? 'x' : 'y') && Math.sign(-q.f) === Math.sign(prev.dx || prev.dy)); if (same) return Object.assign(move(same), { both: !!prev.both });
    }
    const pick = top.sort((a, b) => Math.abs(a.f) - Math.abs(b.f))[0]; // else the smaller slide
    return Object.assign(move(pick), { both: top.some(q => q.ax === pick.ax && Math.sign(q.f) !== Math.sign(pick.f)) }); // both ways fit: the direction is a guess
  }
  // hudDot(A, B): the status-bar strips of two pictures. A small dot that left one spot and showed up at another (the
  // player's dot on the little map) → { dx, dy } in pixels | null. Changing numbers, hearts and a blinking dot don't count.
  function hudDot(A, B) {
    if (!A || !B || A.w !== B.w || A.h !== B.h) return null;
    const w = A.w, h = A.h, ch = new Uint8Array(w * h); let n = 0;
    for (let i = 0; i < ch.length; i++) if (Math.abs(A.d[i] - B.d[i]) > 40) { ch[i] = 1; n++; }
    if (!n || n > w * h * 0.03) return null; // nothing, or the whole bar changed (a menu, a flash)
    const seen = new Uint8Array(w * h), comps = [], maxN = Math.max(6, w * h * 0.003);
    for (let i = 0; i < ch.length; i++) {
      if (!ch[i] || seen[i]) continue;
      const st = [i], px = []; seen[i] = 1;
      while (st.length) { const k = st.pop(); px.push(k); const x = k % w, y = (k - x) / w; for (const q of [x > 0 ? k - 1 : -1, x < w - 1 ? k + 1 : -1, y > 0 ? k - w : -1, y < h - 1 ? k + w : -1]) if (q >= 0 && ch[q] && !seen[q]) { seen[q] = 1; st.push(q); } }
      if (px.length < 2 || px.length > maxN) continue;
      let x0 = w, x1 = 0, y0 = h, y1 = 0, ma = 0, mb = 0, cx = 0, cy = 0;
      for (const k of px) { const x = k % w, y = (k - x) / w; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); ma += A.d[k]; mb += B.d[k]; cx += x; cy += y; }
      ma /= px.length; mb /= px.length; cx /= px.length; cy /= px.length;
      let ra = 0, rb = 0, rn = 0; // the ring around it (the background the dot sits on)
      for (let y = Math.max(0, y0 - 2); y <= Math.min(h - 1, y1 + 2); y++) for (let x = Math.max(0, x0 - 2); x <= Math.min(w - 1, x1 + 2); x++) { const k = y * w + x; if (!ch[k]) { ra += A.d[k]; rb += B.d[k]; rn++; } }
      if (!rn) continue; ra /= rn; rb /= rn;
      const gone = Math.abs(ma - ra) > 25 && Math.abs(mb - rb) < 20, came = Math.abs(mb - rb) > 25 && Math.abs(ma - ra) < 20;
      if (gone || came) comps.push({ gone, cx, cy, n: px.length, v: gone ? ma : mb });
    }
    const pairs = [];
    for (const a of comps) if (a.gone) for (const b of comps) if (!b.gone && Math.abs(a.v - b.v) < 30 && Math.max(a.n, b.n) / Math.min(a.n, b.n) < 2.5 && Math.hypot(b.cx - a.cx, b.cy - a.cy) >= 1.5) pairs.push({ dx: b.cx - a.cx, dy: b.cy - a.cy, e: Math.abs(a.v - b.v) });
    if (pairs.length !== 1 && !(pairs.length > 1 && (pairs.sort((p, q) => p.e - q.e), pairs[1].e - pairs[0].e > 15))) return null;
    return { dx: Math.round(pairs[0].dx * 10) / 10, dy: Math.round(pairs[0].dy * 10) / 10 };
  }
  // Kept per page (m): the last play area (small) and status bar. Adds r.move { dx, dy } (screens) and r.hudMove (px).
  function followUpdate(m, frame, A, hud, key, r) {
    const t = Math.max(0, Math.min(0.45, +hud[0] || 0)), b = Math.max(0, Math.min(0.45, +hud[1] || 0));
    const G = crop(frame, A.x, A.y, A.w, A.h), py = Math.round(G.h * t), ph = Math.max(4, G.h - py - Math.round(G.h * b));
    const play = (resize(crop(G, 0, py, G.w, ph), 64, Math.max(8, Math.round(64 * ph / G.w))));
    const strip = t ? crop(G, 0, 0, G.w, py) : b ? crop(G, 0, G.h - Math.round(G.h * b), G.w, Math.round(G.h * b)) : null;
    const F = m.fol && m.fol.key === key && m.fol.t === t && m.fol.b === b ? m.fol : null; let mv = null;
    if (F) {
      const sh = shift(F.play, play, F.mv); if (sh && (sh.dx || sh.dy)) r.move = { dx: Math.round(sh.dx * 1000) / 1000, dy: Math.round(sh.dy * 1000) / 1000, s: sh.s, both: !!sh.both }; mv = r.move || null;
      const hd = strip && F.strip ? hudDot(F.strip, strip) : null; if (hd) r.hudMove = hd;
    }
    m.fol = { key, t, b, play, strip, mv };
  }
  // How long a page waits before the next picture: quicker for a while when the app asks (following you through look-alike
  // rooms needs a picture mid-scroll), otherwise “Look every” (here.every).
  const FAST = { until: 0, ms: 700 };
  function delay(L) { return Date.now() < FAST.until ? Math.max(300, FAST.ms) : Math.max(1, +(L && L.every) || 3) * 1000; }

  // ---------------------------------------------------------------- Web Worker: { type:'map', key, map:{w,h,d}, scale, natW, natH } then { type:'find', key, frame, opts }
  // Which of several maps the picture is on: { key → small MapIndex } kept (up to 30), each checked at every size.
  const SCANPX = 1.5e6, SMALLMAX = 80; // a game's whole map list stays ready (FF4 has 60); ~2 MB each
  function scanAll(small, keys, frame, o, m) {
    o = Object.assign({}, o || {}, { last: null }); if (m) motionUpdate(m, frame);
    const A = gameArea(frame, o, m), whole = A.x === 0 && A.y === 0 && A.w === frame.w && A.h === frame.h, out = [];
    const manual = +o.ignoreTop || +o.ignoreBottom, box = whole ? null : A;
    const strips = manual ? [null] : [m && m.hud ? [m.hud.t, m.hud.b] : null, [0.15, 0], [0.22, 0], [0.25, 0], [0, 0.18]].filter((v, i, a) => i === 0 || !a[0] || v[0] !== a[0][0] || v[1] !== a[0][1]);
    const best = {};
    for (const st of strips) { // without a status bar first; if nothing is sure, with the usual status-bar strips left out
      for (const k of keys) {
        const I = small.get(k); if (!I) continue;
        const r = locate(I, frame, Object.assign({}, o, { box }, st ? { ignoreTop: st[0], ignoreBottom: st[1] } : {}));
        if (!best[k] || (r.conf || 0) > best[k].conf) best[k] = { key: k, ok: r.ok, conf: r.conf || 0, x: r.x, y: r.y, hud: st ? { t: st[0], b: st[1] } : null };
      }
      if (Object.values(best).some(b => b.ok && b.conf >= 0.7)) break;
    }
    out.push(...Object.values(best));
    return out.sort((a, b) => b.conf - a.conf);
  }
  function serve(scope) {
    let cur = null; const motion = {}, small = new Map();
    scope.onmessage = e => {
      const m = e.data || {};
      try {
        if (m.type === 'map') { cur = { key: m.key, index: new MapIndex(m.map, m.scale, m.natW, m.natH) }; scope.postMessage({ id: m.id, ok: true }); }
        else if (m.type === 'small') { small.delete(m.key); small.set(m.key, new MapIndex(m.map, m.scale, m.natW, m.natH)); if (small.size > SMALLMAX) small.delete(small.keys().next().value); scope.postMessage({ id: m.id, ok: true }); }
        else if (m.type === 'scan') scope.postMessage({ id: m.id, result: scanAll(small, m.keys, m.frame, m.opts, motion) });
        else if (m.type === 'spot') scope.postMessage({ id: m.id, result: spotRGBA(m.F, m.M, m.mg, m.o) }); // 🎯 off the page's thread
        else if (m.type === 'find') { if (!cur || cur.key !== m.key) throw new Error('map not loaded'); scope.postMessage({ id: m.id, result: locateGame(cur.index, m.frame, Object.assign({ mapKey: cur.key }, m.opts), motion) }); }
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
      this.smallL = this.smallL || new Map();
      if (msg.type === 'small') { this.smallL.set(msg.key, new MapIndex(msg.map, msg.scale, msg.natW, msg.natH)); return Promise.resolve({ ok: true }); }
      if (msg.type === 'scan') return Promise.resolve({ result: scanAll(this.smallL, msg.keys, msg.frame, msg.opts, this.motion = this.motion || {}) });
      if (msg.type === 'spot') return Promise.resolve({ result: spotRGBA(msg.F, msg.M, msg.mg, msg.o) });
      if (msg.type === 'map') { this.local = { key: msg.key, index: new MapIndex(msg.map, msg.scale, msg.natW, msg.natH) }; return Promise.resolve({ ok: true }); }
      if (!this.local || this.local.key !== msg.key) return Promise.reject(new Error('map not loaded'));
      return Promise.resolve({ result: locateGame(this.local.index, msg.frame, Object.assign({ mapKey: this.local.key }, msg.opts), this.motion = this.motion || {}) });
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
      this.nat = { w: W, h: H }; this.img = im; // (kept for the 🤖 tie-breaker picture)
      return this.call({ type: 'map', key: src, map: g, scale: w / W, natW: W, natH: H }, [g.d.buffer]).then(() => ({ w: W, h: H }));
    });
    this.loading.catch(() => { if (this.key === src) { this.key = ''; this.loading = null; } });
    return this.loading;
  };
  // Check the picture against several maps ([{ src }]) → [{ key: src, ok, conf, x, y }], best first. Maps are loaded small, once.
  // One map's small copy for the all-maps check (once; kept).
  Client.prototype.addSmall = async function (mp) {
    this.smallKeys = this.smallKeys || new Set();
    if (this.smallKeys.has(mp.src)) return;
    try {
      const im = await loadImage(mp.src), W = im.naturalWidth, H = im.naturalHeight, s = Math.min(1, Math.sqrt(SCANPX / (W * H))), w = Math.max(1, Math.round(W * s)), h = Math.max(1, Math.round(H * s));
      const g = gray(pixels(im, w, h), w, h, true);
      await this.call({ type: 'small', key: mp.src, map: g, scale: w / W, natW: W, natH: H }, [g.d.buffer]); this.smallKeys.add(mp.src);
      if (this.smallKeys.size > SMALLMAX) this.smallKeys.delete(this.smallKeys.values().next().value);
    } catch (e) { /* a map that won't load is skipped */ }
  };
  // While nothing else is going on, get every map of this game ready for the all-maps check, one at a time — so the
  // first time you're lost it answers in a moment instead of loading dozens of maps right then.
  Client.prototype.prewarm = async function (list) {
    const id = this.warmId = (this.warmId || 0) + 1;
    for (const mp of (list || []).slice(0, SMALLMAX)) {
      if (this.warmId !== id) return; // a newer game's list took over
      if (this.smallKeys && this.smallKeys.has(mp.src)) continue;
      await new Promise(r => (typeof requestIdleCallback === 'function' ? requestIdleCallback(r, { timeout: 2000 }) : setTimeout(r, 200)));
      await this.addSmall(mp);
    }
  };
  Client.prototype.scan = async function (list, frame, opts) {
    for (const mp of list) await this.addSmall(mp);
    const im = await loadImage(/^data:/.test(frame) ? frame : 'data:image/png;base64,' + frame), g = gray(pixels(im, im.naturalWidth, im.naturalHeight), im.naturalWidth, im.naturalHeight);
    const r = await this.call({ type: 'scan', keys: list.map(m => m.src).filter(k => this.smallKeys.has(k)), frame: g, opts }, [g.d.buffer]);
    return r.result;
  };
  // 📍 Not found on the map on screen a few times in a row: check the picture against all of this game's maps and bring up
  // the one it's on (the app's own routes). At most every 10 s. → { switched, label, conf } | null
  // 🧹 “Plant Man (Enemies)” matched: show the plain “Plant Man” instead when the game has it (same place, less clutter —
  // and the character finder has fewer drawn enemies to mix you up with).
  function cleanOf(ml, m) {
    if (!m || !/enem|monster|\bfoes?\b/i.test(m.label || '')) return m;
    const base = l => String(l || '').replace(/\([^)]*\)/g, ' ').replace(/\b(with|w\/)?\s*(enemies|enemy|monsters?|foes?)\b/gi, ' ').replace(/\s+/g, ' ').trim().toLowerCase(), b = base(m.label);
    return ml.find(x => x !== m && base(x.label) === b && !/enem|monster|\bfoes?\b/i.test(x.label || '')) || m;
  }
  Client.prototype.tryOtherMaps = async function (f, opts, current, L) {
    this.misses = (this.misses || 0) + 1;
    if (L.scanMaps === false || this.misses < Math.max(1, +L.scanAfter || 3)) return null;
    const now = Date.now(), quick = now - (this.quickAt || 0) >= 2500, full = now - (this.scanAt || 0) >= 6000;
    if (!quick && !full) return null;
    const post = (p, b) => fetch(p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b || {}) }).then(r => r.json());
    if (!this.mapList || now - this.mapList.at > 30000) this.mapList = { at: now, maps: (await post('/api/map/maps')).maps || [] }; // the game's maps (asked again every 30 s)
    const ml = this.mapList.maps; if (ml.length < 2) return null;
    // Quick first: the maps you were just on and the world map, checked at full detail (a big overworld shrunk down for the
    // all-maps check below loses too much to be found). Leaving a town almost always means one of these.
    const ai = this.aiMaps && Date.now() - (this.aiMaps.at || 0) < 90000 ? ml.filter(m => this.aiMaps.urls.includes(m.url)).map(m => m.src) : []; // the 🤖 AI's guesses first
    const likely = [...ai, ...(this.recent || []), ...ml.filter(m => /\b(world|overworld|world map|field)\b/i.test(m.label || '')).map(m => m.src)]
      .filter((k, i, a) => k && k !== current && a.indexOf(k) === i && ml.some(m => m.src === k)).slice(0, 4);
    if (likely.length && quick) {
      this.quickAt = now;
      // One matcher per likely map, kept ready (no reloading a big overworld every time); all checked at once.
      this.probes = this.probes || new Map();
      for (const k of likely) if (!this.probes.has(k)) { this.probes.set(k, new Client(this.url)); if (this.probes.size > 4) { const [old, c] = this.probes.entries().next().value; this.probes.delete(old); if (c.w) c.w.terminate(); } }
      const got = await Promise.all(likely.map(k => { const c = this.probes.get(k); return c.setMap(k).then(() => c.find(f.img, Object.assign({}, opts, { last: null }))).then(r => ({ k, r })).catch(() => null); }));
      for (const g of got.filter(Boolean).sort((a, b) => b.r.conf - a.r.conf)) {
        const k = g.k, r = g.r;
        try {
          if (r && r.ok && !r.ambiguous) {
            const m = cleanOf(ml, ml.find(x => x.src === k));
            const o = await post('/api/map/open', { url: m.url, label: m.label, source: m.source, credit: m.credit, by: 'match' });
            this.misses = 0; return { switched: !o.held, label: m.label, conf: r.conf };
          }
        } catch (e) { /* skipped */ }
      }
    }
    if (!full) return null;
    this.scanAt = now;
    // Every other time, only at the size this game already matched at (several times quicker); otherwise every size.
    this.fullSizes = !this.fullSizes;
    const res = await this.scan(ml, f.img, this.lastSize && !this.fullSizes ? Object.assign({}, opts, { sizeOnly: this.lastSize }) : opts), best = res[0];
    const minC = (+L.minConf || 0.6) + 0.05;
    const base = k => { const x = ml.find(mm => mm.src === k); return x ? String(x.label).replace(/\s*\([^)]*\)\s*/g, ' ').trim().toLowerCase() : k; }; // “Amazon” and “Amazon (Full)” are one place
    const rival = best && res.find(q => q.key !== best.key && base(q.key) !== base(best.key));
    if (!best || !best.ok || best.conf < minC || best.key === current || (rival && rival.conf > best.conf - 0.04 && rival.key !== current)) return { switched: false, conf: best ? best.conf : 0 }; // not clearly one map
    const m = cleanOf(ml, ml.find(x => x.src === best.key)); if (!m) return null;
    const r = await post('/api/map/open', { url: m.url, label: m.label, source: m.source, credit: m.credit, by: 'match' });
    this.misses = 0;
    return { switched: !r.held, label: m.label, conf: best.conf };
  };
  // Found on the map on screen: remember it (most recent first) so coming back to it is checked first.
  // 🤖 Which of these is the player? The screen with the candidates numbered goes to the app's AI (main app only); the answer
  // is followed from the next picture on and teaches what you look like.
  Client.prototype.askPlayer = async function (key, Q, F, cands) {
    const S = 2, cv = document.createElement('canvas'); cv.width = F.w * S; cv.height = F.h * S; const x = cv.getContext('2d');
    const t = document.createElement('canvas'); t.width = F.w; t.height = F.h; t.getContext('2d').putImageData(new ImageData(F.d, F.w, F.h), 0, 0);
    x.imageSmoothingEnabled = false; x.drawImage(t, 0, 0, cv.width, cv.height);
    x.lineWidth = 3; x.font = 'bold 18px sans-serif';
    cands.forEach((c, i) => { const bx = (c.x - c.bw / 2 - 3) * S, by = (c.y - c.bh / 2 - 3) * S; x.strokeStyle = '#ff2bd6'; x.strokeRect(bx, by, (c.bw + 6) * S, (c.bh + 6) * S); x.fillStyle = '#ff2bd6'; x.fillRect(bx, by - 20, 18, 20); x.fillStyle = '#fff'; x.fillText(String(i + 1), bx + 4, by - 4); });
    const r = await fetch('/api/map/ai-player', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ img: cv.toDataURL('image/png'), n: cands.length }) }).then(q => q.ok ? q.json() : null);
    const k = r && Math.round(+r.pick || 0); if (!k || k > cands.length || (r.sure != null && +r.sure < 0.5)) return null;
    const c = cands[k - 1];
    this.lastPlayer = { key, px: Q.x + c.mx, py: Q.y + c.my, at: Date.now(), why: 'ai', streak: 1 };
    this.teach = { key, h: c.hist, w: c.bw };
    return c;
  };
  // ⚔️ Battles and menus: the game leaves the map for a while (a battle screen, the menu) and comes back to the same spot.
  // Those screens are learned per game — after you were found again where you left — and when one shows up again the
  // pin stays where you were (no hunting through other maps, no hiding) until you're back. Rich Presence saying you're in
  // a battle counts too (opts.battle). At most 5 minutes in a row.
  Client.prototype.awayCheck = function (key, res, thumb, opts) {
    if (!res || (opts && opts.awayOff)) return;
    const now = Date.now(), A = this.awayRun;
    if (res.ok) {
      const P = this.goodAt;
      if (A && A.key === key && P && A.thumbs.length && now - A.from >= 2000 && now - A.from < 300000 && res.size && Math.abs(res.cx - P.cx) <= res.size.tw * 1.5 && Math.abs(res.cy - P.cy) <= res.size.th * 1.5) {
        const T = A.thumbs; res.awayLearn = [T[0], T[Math.floor(T.length / 2)], T[T.length - 1]].filter((t, i, a) => a.indexOf(t) === i);
      }
      this.awayRun = null; this.goodAt = { key, cx: res.cx, cy: res.cy, at: now }; return;
    }
    const recent = this.goodAt && this.goodAt.key === key && now - this.goodAt.at < 90000;
    if (thumb && (recent || (A && A.key === key))) { const R2 = this.awayRun = A && A.key === key ? A : { key, from: now, thumbs: [] }; if (R2.thumbs.length < 12) R2.thumbs.push(thumb); }
    const known = thumb && (opts && opts.away || []).some(t => awayLike(thumb, t) >= 0.82);
    if ((known || (opts && opts.battle)) && this.goodAt && this.goodAt.key === key && (!A || now - A.from < 300000)) { res.away = true; res.awayWhy = known ? 'seen' : 'presence'; }
  };
  // Lost: pictures every ~1.2 s for a few seconds (not the usual every few seconds) so the right map/spot comes back sooner.
  Client.prototype.hurry = function () { const n = Date.now(); this.lostAt = this.lostAt || n; if (n - this.lostAt < 30000 && n >= FAST.until) { FAST.until = n + 8000; FAST.ms = 1200; } }; // only the first 30 s (menus, cutscenes)
  Client.prototype.found = function () { this.misses = 0; this.lostAt = 0; if (this.key) this.recent = [this.key, ...(this.recent || []).filter(k => k !== this.key)].slice(0, 4); };
  // frame: a data: URL or base64 PNG / JPG. → the result of locate()
  Client.prototype.find = async function (frame, opts) {
    if (!this.loading) throw new Error('no map');
    const key = this.key; await this.loading;
    if (opts && opts.last && opts.last.manualX != null && this.nat) { // 📍 “I'm here”: the clicked spot, in map pixels, so the search starts there
      const L0 = opts.last; opts = Object.assign({}, opts, { last: { cx: L0.manualX / 100 * this.nat.w, cy: L0.manualY / 100 * this.nat.h, tw: +L0.tw || 0, th: +L0.th || 0 } });
      if (!opts.last.tw) { const n = (NATIVE[String(opts.console || '').toLowerCase()] || [256, 224]); opts.last.tw = n[0]; opts.last.th = n[1]; }
    }
    const im = await loadImage(/^data:/.test(frame) ? frame : 'data:image/png;base64,' + frame), w = im.naturalWidth, h = im.naturalHeight;
    const g = gray(pixels(im, w, h), w, h), thumb = awayThumb(g); // (before the picture goes to the worker)
    const r = await this.call({ type: 'find', key, frame: g, opts }, [g.d.buffer]), res = r.result;
    // Two pictures in a row landing on the same spot, each only a little under the bar: that's where you are.
    const mc = opts && opts.minConf != null ? +opts.minConf : 0.6, P = this.prevHit;
    if (res && !res.ok && !res.ambiguous && res.conf >= mc - 0.15 && P && P.key === key && Date.now() - P.at < 20000 && res.size &&
      Math.abs(res.cx - P.cx) <= res.size.tw * 0.6 && Math.abs(res.cy - P.cy) <= res.size.th * 0.6) { res.ok = true; res.agreed = true; }
    this.prevHit = res && res.conf >= mc - 0.15 && !res.ambiguous ? { key, cx: res.cx, cy: res.cy, at: Date.now() } : null;
    if (res && res.ok && res.size && res.size.tw) this.lastSize = { tw: res.size.tw, th: res.size.th }; // this game's screen size on its maps
    this.awayCheck(key, res, thumb, opts);
    // The pin goes on your character (not just the middle of the screen) when it can be told apart from the map.
    // 🎯 the pin on your character (not just the middle of the screen), when it can be picked out
    if (res && res.ok && !(opts && opts.sprite === false) && res.play && res.onMap && this.img) {
      try {
        const LP = this.lastPlayer && this.lastPlayer.key === key && Date.now() - this.lastPlayer.at < 15000 ? this.lastPlayer : null;
        const P = res.play, Q = res.onMap, sc = im.naturalWidth / P.fw, Wd = Math.round(Q.w), Hd = Math.round(Q.h), mg = Math.round(Math.max(Wd, Hd) * 0.06) + 6;
        if (Wd >= 24 && Hd >= 24 && Wd * Hd < 1.5e6) {
          const cv = document.createElement('canvas'); cv.width = Wd; cv.height = Hd; let x = cv.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
          x.drawImage(im, P.x * sc, P.y * sc, P.w * sc, P.h * sc, 0, 0, Wd, Hd); const Fd = x.getImageData(0, 0, Wd, Hd).data;
          const cm = document.createElement('canvas'); cm.width = Wd + 2 * mg; cm.height = Hd + 2 * mg; x = cm.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = false;
          x.drawImage(this.img, Q.x - mg, Q.y - mg, Wd + 2 * mg, Hd + 2 * mg, 0, 0, Wd + 2 * mg, Hd + 2 * mg); const Md = x.getImageData(0, 0, cm.width, cm.height).data;
          const so = { last: LP ? { x: LP.px - Q.x, y: LP.py - Q.y } : null, A: this.spotA && this.spotA.key === key ? this.spotA.A : null, look: opts && opts.look || null, prior: opts && opts.look && opts.look.pos || null };
          const keepF = new Uint8ClampedArray(Fd); // (the worker gets the pixels; this copy is for asking the AI)
          const sp = (await this.call({ type: 'spot', F: { w: Wd, h: Hd, d: Fd }, M: { w: cm.width, h: cm.height, d: Md }, mg, o: so }, [Fd.buffer, Md.buffer])).result;
          if (sp && sp.A) this.spotA = { key, A: { sx: sp.A.sx, sy: sp.A.sy, dx: 0, dy: 0 } }; // the stretch carries over (the shift doesn't)
          if (sp && sp.x != null) {
            const px = Q.x + sp.mx, py = Q.y + sp.my, nw = this.nat.w, nh = this.nat.h;
            res.player = { x: Math.round(px / nw * 1000) / 10, y: Math.round(py / nh * 1000) / 10, px: Math.round(px), py: Math.round(py), sprites: sp.n, why: sp.why };
            res.screenX = res.x; res.screenY = res.y; res.x = res.player.x; res.y = res.player.y; res.onPlayer = true;
            // learning what you look like (and where the game keeps you): only from picks we trust — the same character
            // followed twice in a row, a match with what was learned, the only character there, or the AI's answer
            const streak = sp.why === 'track' && this.lastPlayer && this.lastPlayer.why ? (this.lastPlayer.streak || 0) + 1 : 0;
            if (this.teach && this.teach.key === key) { res.look = { h: this.teach.h, w: this.teach.w, pos: { x: sp.x / Wd, y: sp.y / Hd }, from: 'ai' }; this.teach = null; }
            else if (streak >= 2 || sp.why === 'look' || sp.why === 'only') res.look = { h: sp.hist, w: sp.bw, pos: { x: sp.x / Wd, y: sp.y / Hd }, from: sp.why };
            this.lastPlayer = { key, px, py, at: Date.now(), why: sp.why, streak };
          } else {
            this.lastPlayer = null; res.playerCands = sp && sp.cands ? sp.cands.map(c => [Math.round(c.x), Math.round(c.y), c.bw, c.bh]) : null; res.playerWhy = sp ? sp.why + (sp.s != null ? ' ' + sp.s : '') + ':' + (sp.cands || []).length + '/' + sp.blobs : 'none';
            // several characters and no way to tell which is you: once in a while the AI says (and that teaches the look)
            if (sp && sp.cands && sp.cands.length >= (sp.crowded ? 1 : 2) && opts && opts.aiPlayer && Date.now() - (this.aiAskAt || 0) > 45000) { this.aiAskAt = Date.now(); this.askPlayer(key, Q, { w: Wd, h: Hd, d: keepF }, sp.cands).catch(() => {}); }
          }
        }
      } catch (e) { res.playerWhy = 'error: ' + e.message; } // (the middle of the screen, as before)
    }
    return res;
  };
  // 🤖 Look-alike rooms: one picture for the AI — the game now (status bar too: its little map may show the spot) and the
  // look-alike spots cut out of the map, numbered in the order of r.cands. → a JPEG data: URL
  Client.prototype.sheet = function (fim, r) {
    const map = this.img, W = map.naturalWidth, H = map.naturalHeight, C = r.cands.slice(0, 6);
    const rw = Math.max(8, (r.rect ? +r.rect.w : 10) / 100 * W), rh = Math.max(8, (r.rect ? +r.rect.h : 10) / 100 * H);
    const pad = 10, tw = 210, th = Math.max(60, Math.round(tw * rh / rw)), cols = Math.min(3, C.length), rows = Math.ceil(C.length / cols);
    const fw = 360, fh = Math.round(fw * fim.naturalHeight / fim.naturalWidth), cw = Math.max(fw + 2 * pad, cols * (tw + pad) + pad), y1 = 28 + fh + 34;
    const c = document.createElement('canvas'); c.width = cw; c.height = y1 + rows * (th + 30) + pad;
    const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.fillStyle = '#101018'; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#fff'; x.font = 'bold 18px sans-serif'; x.fillText('NOW — the game', pad, 20); x.drawImage(fim, pad, 28, fw, fh);
    x.fillText('Look-alike spots on the map:', pad, y1 - 10);
    C.forEach((q, i) => {
      const X = pad + (i % cols) * (tw + pad), Y = y1 + Math.floor(i / cols) * (th + 30);
      x.fillStyle = '#ffd23f'; x.font = 'bold 20px sans-serif'; x.fillText('#' + (i + 1), X, Y + 18);
      x.drawImage(map, q.cx - rw / 2, q.cy - rh / 2, rw, rh, X, Y + 24, tw, th);
    });
    return c.toDataURL('image/jpeg', 0.8);
  };

  return { awayThumb, awayLike, animMask, spotRGBA, cleanOf, gray, resize, crop, trim, prep, ncc, scan, sizes, locate, locateGame, hudRows, scanAll, gameArea, motionUpdate, shift, hudDot, MapIndex, serve, Client, NATIVE, MAXPX, delay };
});
