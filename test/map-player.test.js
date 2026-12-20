// 📍 The pin on your character: what's on the screen but not on the map (the sprites) is found, and the player's one picked.
const test = require('node:test');
const assert = require('node:assert');
const ML = require('../public/js/map-locate.js');
const OBSMock = require('./mock-obs.js');

const rgbGray = img => { const d = new Float32Array(img.w * img.h); for (let i = 0; i < d.length; i++) d[i] = (img.d[i * 3] * 77 + img.d[i * 3 + 1] * 150 + img.d[i * 3 + 2] * 29) / 256; return { w: img.w, h: img.h, d }; };
const map = OBSMock.makeMap(42), M = new ML.MapIndex(rgbGray(map), 1);
// a 12×16 "character" (checkered, unlike the map) at x, y of a 256×224 screen
const sprite = (g, x, y) => { for (let j = 0; j < 16; j++) for (let i = 0; i < 12; i++) g.d[(y + j) * g.w + x + i] = (i + j) % 2 ? 250 : 5; return g; };

test('the pin goes on the character, not the middle of the screen', () => {
  const g = sprite(rgbGray(OBSMock.shot(map, { x: 400, y: 300, width: 256 })), 30, 170);
  const r = ML.locate(M, g, { console: 'SNES/Super Famicom' });
  assert.ok(r.ok);
  assert.ok(r.player, 'a character was found');
  assert.ok(Math.abs(r.player.px - (400 + 36)) <= 4 && Math.abs(r.player.py - (300 + 178)) <= 4, JSON.stringify(r.player));
  assert.ok(Math.abs(r.cx - 528) <= 4, 'the screen centre is still reported for following');
});
test('two characters: follows the one that was the player last time; no history → the one nearer the middle', () => {
  const g = () => sprite(sprite(rgbGray(OBSMock.shot(map, { x: 400, y: 300, width: 256 })), 40, 170), 122, 104);
  const fresh = ML.locate(M, g(), { console: 'SNES/Super Famicom' });
  assert.ok(Math.abs(fresh.player.px - (400 + 128)) <= 4, 'middle one: ' + JSON.stringify(fresh.player));
  const followed = ML.locate(M, g(), { console: 'SNES/Super Famicom', lastPlayer: { px: 400 + 40, py: 300 + 175 } });
  assert.ok(Math.abs(followed.player.px - (400 + 46)) <= 4, 'followed: ' + JSON.stringify(followed.player));
});
test('no character on screen (or turned off): no player spot', () => {
  const r = ML.locate(M, rgbGray(OBSMock.shot(map, { x: 400, y: 300, width: 256 })), { console: 'SNES/Super Famicom' });
  assert.equal(r.player, null);
  const off = ML.locate(M, sprite(rgbGray(OBSMock.shot(map, { x: 400, y: 300, width: 256 })), 30, 170), { console: 'SNES/Super Famicom', player: false });
  assert.equal(off.player, null);
});
test('a VGMaps label printed on the map (not in the game) is not taken for the character', () => {
  const g0 = rgbGray(map), lab = { w: g0.w, h: g0.h, d: Float32Array.from(g0.d) };
  // “START”-style label: black box with white bars, on the map only, over the middle of the screen at 400,300
  for (let j = 0; j < 14; j++) for (let i = 0; i < 40; i++) lab.d[(300 + 106 + j) * lab.w + 400 + 108 + i] = (j > 3 && j < 10 && i % 6 < 3) ? 255 : 0;
  const L = new ML.MapIndex(lab, 1);
  const g = sprite(rgbGray(OBSMock.shot(map, { x: 400, y: 300, width: 256 })), 122, 104); // you, standing under the label
  const r = ML.locate(L, g, { console: 'SNES/Super Famicom' });
  assert.ok(r.ok);
  assert.equal(r.player, null, 'falls back to the middle of the screen: ' + JSON.stringify(r.player));
});
