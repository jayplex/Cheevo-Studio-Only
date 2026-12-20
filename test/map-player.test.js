// 🎯 The pin on your character: what's in the picture but not on the map (in colour, after lining the two up exactly).
const test = require('node:test');
const assert = require('node:assert');
const ML = require('../public/js/map-locate.js');
const OBSMock = require('./mock-obs.js');

const map = OBSMock.makeMap(42); // { w, h, d: RGB }
// a piece of the map as RGBA, optionally stretched sideways (emulators do that)
const piece = (x0, y0, w, h, sx = 1) => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const mx = Math.round(x0 + w / 2 + (x - w / 2) * sx), my = y0 + y, j = (my * map.w + mx) * 3, i = (y * w + x) * 4; d[i] = map.d[j]; d[i + 1] = map.d[j + 1]; d[i + 2] = map.d[j + 2]; d[i + 3] = 255; } return { w, h, d }; };
// a 12×16 character: green with a dark outline (unlike anything on the map)
const hero = (F, x, y, c = [40, 200, 60]) => { for (let j = 0; j < 16; j++) for (let i = 0; i < 12; i++) { const k = ((y + j) * F.w + x + i) * 4, edge = !i || !j || i === 11 || j === 15; F.d[k] = edge ? 10 : c[0]; F.d[k + 1] = edge ? 10 : c[1]; F.d[k + 2] = edge ? 10 : c[2]; } return F; };
const MG = 16, X = 400, Y = 300, W = 192, H = 160;
const mapAround = () => piece(X - MG, Y - MG, W + 2 * MG, H + 2 * MG);
const near = (p, x, y, tol = 3) => assert.ok(p && Math.abs(p.mx - x) <= tol && Math.abs(p.my - y) <= tol, JSON.stringify(p && { mx: p.mx, my: p.my }) + ` wanted ${x},${y}`);

test('finds the character anywhere on the screen', () => {
  near(ML.spotRGBA(hero(piece(X, Y, W, H), 20, 120), mapAround(), MG), 26, 128);
});
test('still finds it when the picture is stretched a few % (emulator aspect)', () => {
  const p = ML.spotRGBA(hero(piece(X, Y, W, H, 0.95), 140, 30), mapAround(), MG);
  assert.ok(p, 'found'); assert.ok(Math.abs(p.my - 38) <= 3 && Math.abs(p.mx - (W / 2 + (146 - W / 2) * 0.95)) <= 4, JSON.stringify(p));
});
test('two characters: follows the one you were; no history → the one nearer the middle', () => {
  const F = () => hero(hero(piece(X, Y, W, H), 20, 120), W / 2 - 6, H / 2 - 8, [200, 60, 200]);
  near(ML.spotRGBA(F(), mapAround(), MG), W / 2, H / 2);
  near(ML.spotRGBA(F(), mapAround(), MG, { last: { x: 24, y: 125 } }), 26, 128);
});
test('VGMaps printing over the middle (you under “START”) is not a character, and it doesn’t guess elsewhere', () => {
  const M = mapAround();
  for (let j = 0; j < 22; j++) for (let i = 0; i < 70; i++) { const k = ((MG + H / 2 - 11 + j) * M.w + MG + W / 2 - 35 + i) * 4, v = (j > 5 && j < 16 && i % 7 < 3) ? 255 : 0; M.d[k] = M.d[k + 1] = M.d[k + 2] = v; }
  const F = hero(hero(piece(X, Y, W, H), W / 2 - 6, H / 2 - 8), 150, 20, [220, 80, 220]); // you (under the label) + an enemy
  { const r = ML.spotRGBA(F, M, MG); assert.ok(!r || r.x == null, "no spot"); }
});
test('nothing on screen but the map: no spot', () => {
  { const r = ML.spotRGBA(piece(X, Y, W, H), mapAround(), MG); assert.ok(!r || r.x == null, "no spot"); }
});

test('animated parts (a waterfall) are left out of the search, so the match stays confident', () => {
  const rgbGray = img => { const d = new Float32Array(img.w * img.h); for (let i = 0; i < d.length; i++) d[i] = (img.d[i * 3] * 77 + img.d[i * 3 + 1] * 150 + img.d[i * 3 + 2] * 29) / 256; return { w: img.w, h: img.h, d }; };
  const M = new ML.MapIndex(rgbGray(map), 1);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // the screen at 400,300 with its left 60% replaced by fresh “waterfall” noise in every picture
  const shot = () => { const g = rgbGray(OBSMock.shot(map, { x: 400, y: 300, width: 256 })); for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w * 0.6; x++) g.d[y * g.w + x] = rnd() * 255; return g; };
  const plain = ML.locate(M, shot(), { console: 'SNES/Super Famicom' });
  const m = {}; ML.animMask(m, shot()); const mk = ML.animMask(m, shot());
  assert.ok(mk, 'the animating part was found');
  const masked = ML.locate(M, shot(), { console: 'SNES/Super Famicom', mask: mk });
  assert.ok(masked.conf > plain.conf + 0.15, `${plain.conf} → ${masked.conf}`);
  assert.ok(masked.ok && Math.abs(masked.cx - 528) <= 6, JSON.stringify({ cx: masked.cx, cy: masked.cy }));
});

test('learned look: picks the character that looks like you, even away from the middle', () => {
  const F = () => hero(hero(piece(X, Y, W, H), 20, 120), W / 2 - 6, H / 2 - 8, [200, 60, 200]); // you're the green one, bottom left
  const first = ML.spotRGBA(F(), mapAround(), MG, { last: { x: 24, y: 125 } });
  assert.equal(first.why, 'track'); assert.equal(first.hist.length, 64);
  const p = ML.spotRGBA(F(), mapAround(), MG, { look: { h: first.hist, w: first.bw } });
  near(p, 26, 128); assert.equal(p.why, 'look');
});
test('learned screen spot: with two look-alikes, the one where this game keeps you', () => {
  const F = () => hero(hero(piece(X, Y, W, H), 30, 40), 150, 120);
  near(ML.spotRGBA(F(), mapAround(), MG, { prior: { x: 156 / W, y: 128 / H } }), 156, 128);
});
test('flowing water: bits with differences all around them aren’t characters', () => {
  const F = hero(piece(X, Y, W, H), 30, 120);
  for (let y = 10; y < 70; y++) for (let x = 120; x < 180; x++) if (((x >> 2) + (y >> 2)) % 2) { const k = (y * W + x) * 4; F.d[k] = 30; F.d[k + 1] = 90; F.d[k + 2] = 250; } // a 60×60 rippling patch
  const p = ML.spotRGBA(F, mapAround(), MG);
  near(p, 36, 128);
});
test('the plain map instead of its “(Enemies)” copy', () => {
  const ml = [{ label: 'Bubble Man (Enemies)', src: 'a' }, { label: 'Bubble Man', src: 'b' }, { label: 'Air Man (Enemies)', src: 'c' }];
  assert.equal(ML.cleanOf(ml, ml[0]).src, 'b');
  assert.equal(ML.cleanOf(ml, ml[2]).src, 'c'); // no plain one: keep it
});
