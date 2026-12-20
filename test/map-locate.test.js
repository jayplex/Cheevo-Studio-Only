// 📍 You are here: the matcher (public/js/map-locate.js) on a generated map, and the app side (guide.js) with a pretend OBS.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const ML = require('../public/js/map-locate.js');
const OBSMock = require('./mock-obs.js');
const { Obs } = require('../obs.js');
const Guide = require('../guide.js');

let OBS_PORT = 0; // a free port, picked when the pretend OBS starts
const rgbGray = img => { const d = new Float32Array(img.w * img.h); for (let i = 0; i < d.length; i++) d[i] = (img.d[i * 3] * 77 + img.d[i * 3 + 1] * 150 + img.d[i * 3 + 2] * 29) / 256; return { w: img.w, h: img.h, d }; };
const map = OBSMock.makeMap(42), M = new ML.MapIndex(rgbGray(map), 1);
const near = (r, cx, cy, tol) => { assert.ok(r.ok, 'found: ' + JSON.stringify(r)); assert.ok(Math.abs(r.cx - cx) <= (tol || 4) && Math.abs(r.cy - cy) <= (tol || 4), `at ${r.cx},${r.cy} — wanted ${cx},${cy}`); };

test('finds a scaled game frame on the map (any size OBS sends)', () => {
  for (const [x, y, width] of [[512, 448, 320], [100, 30, 400], [1100, 800, 256]]) {
    const r = ML.locate(M, rgbGray(OBSMock.shot(map, { x, y, width })), { console: 'SNES/Super Famicom' });
    near(r, x + 128, y + 112); assert.ok(r.conf > 0.9); assert.deepEqual(r.size, { tw: 256, th: 224 });
    assert.ok(Math.abs(r.x - (x + 128) / map.w * 100) < 0.5 && Math.abs(r.rect.w - 256 / map.w * 100) < 0.5);
  }
});
test('auto size: a 4:3-stretched capture with black side bars, without knowing the console', () => {
  const r = ML.locate(M, rgbGray(OBSMock.shot(map, { x: 700, y: 300, width: 360, stretch: 1, bars: 1 })), {});
  near(r, 828, 412, 5);
});
test('colour / brightness changes and noise (capture filters, compression) still match', () => {
  const f = rgbGray(OBSMock.shot(map, { x: 900, y: 650, width: 320 })); let k = 1;
  for (let i = 0; i < f.d.length; i++) { k = (k * 16807) % 2147483647; f.d[i] = f.d[i] * 0.7 + 30 + (k / 2147483647 - 0.5) * 30; }
  const r = ML.locate(M, f, {}); near(r, 1028, 762); assert.ok(r.conf > 0.75, String(r.conf));
});
test('a status bar that is not on the map is left out', () => {
  const f = rgbGray(OBSMock.shot(map, { x: 300, y: 500, hud: 32, width: 320 }));
  const r = ML.locate(M, f, { nativeW: 256, nativeH: 224, ignoreTop: 32 / 224 });
  near(r, 428, 500 + 96); // the play area is 256×192 under the bar
});
test('follows from the last spot (cheap), and rejects a picture that is not on the map', () => {
  const r1 = ML.locate(M, rgbGray(OBSMock.shot(map, { x: 600, y: 600, width: 320 })), {});
  const t = Date.now(), r2 = ML.locate(M, rgbGray(OBSMock.shot(map, { x: 640, y: 610, width: 320 })), { last: { cx: r1.cx, cy: r1.cy, tw: r1.size.tw, th: r1.size.th } });
  near(r2, 768, 722); assert.equal(r2.near, true); assert.equal(r2.tried, 1); assert.ok(Date.now() - t < 2000);
  const noise = { w: 320, h: 280, d: new Float32Array(320 * 280).map((_, i) => (Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1 * 255) };
  const bad = ML.locate(M, noise, { minConf: 0.6 });
  assert.equal(bad.ok, false); assert.ok(bad.conf < 0.6);
  const flat = ML.locate(M, { w: 320, h: 280, d: new Float32Array(320 * 280).fill(3) }, {});
  assert.equal(flat.ok, false); assert.equal(flat.flat, true);
});
test('helpers: trim black bars, sizes to try, resize keeps the mean', () => {
  const img = { w: 10, h: 6, d: new Float32Array(60) }; for (let y = 1; y < 5; y++) for (let x = 2; x < 8; x++) img.d[y * 10 + x] = 100 + x;
  assert.deepEqual(ML.trim(img).box, { x: 2, y: 1, w: 6, h: 4 });
  assert.deepEqual(ML.sizes({ nativeW: 160 }, 320, 288), [[160, 144]]);
  assert.deepEqual(ML.sizes({ console: 'Game Boy' }, 300, 270)[0], [160, 144]);
  const r = ML.resize({ w: 4, h: 4, d: Float32Array.from({ length: 16 }, (_, i) => i) }, 2, 2);
  assert.deepEqual([...r.d], [2.5, 4.5, 10.5, 12.5]);
});

// ---------------------------------------------------------------- the app side, with the pretend OBS
let srv, dir;
test.before(async () => { srv = OBSMock.serve(0); await new Promise(r => srv.once('listening', r)); OBS_PORT = srv.address().port; dir = fs.mkdtempSync(path.join(os.tmpdir(), 'here-')); });
test.after(() => { srv && srv.close(); fs.rmSync(dir, { recursive: true, force: true }); });

function make(extra) {
  const cfg = Object.assign({ obs: { enabled: true, host: '127.0.0.1', port: OBS_PORT }, mapGuide: { here: { enabled: true } } }, extra || {});
  const game = { id: 236, title: 'Super Metroid', console: 'SNES/Super Famicom', achievements: [] }, events = [];
  const obs = new Obs({ getConfig: () => cfg, saved() {}, emit() {}, onVolume() {}, log() {} });
  const g = new Guide({ root: dir, getConfig: () => cfg, state: () => ({ game, user: { pic: '/pic.png' } }), broadcast: (e, d) => events.push([e, d]), focus: () => null, obs: () => obs, save() {} });
  g.find = async () => [{ label: 'Crateria', url: 'http://x/c.png' }, { label: 'Norfair', url: 'http://x/n.png' }]; g.img = async () => ({});
  return { g, cfg, obs, events };
}
const ready = async obs => { obs.start(); for (let i = 0; i < 50 && !obs.sess; i++) await new Promise(r => setTimeout(r, 50)); assert.ok(obs.sess, 'connected to the pretend OBS'); };

test('OBS sources: the game capture is picked automatically (audio left out)', async () => {
  const { g, obs } = make(); await ready(obs);
  const r = await g.hereSources(true);
  assert.equal(r.auto, 'RetroArch'); assert.ok(!r.list.some(i => i.name === 'Mic/Aux'));
  assert.equal(Guide.pickSource([{ name: 'Cam', kind: 'dshow_input' }, { name: 'Win', kind: 'window_capture' }]), 'Cam');
  assert.equal(Guide.pickSource([{ name: 'Text', kind: 'text_ft2_source' }]), '');
  obs.stop();
});
test('frames go to one page at a time (an overlay before the app page), and the spot is kept per map', async () => {
  const { g, obs, cfg, events } = make(); await ready(obs);
  cfg.mapGuide.here.scanMaps = false; assert.equal((await g.frame('overlay', 'a')).skip, true); cfg.mapGuide.here.scanMaps = true; // no map on screen yet (and not looking for one)
  g.show({ label: 'Crateria', url: 'http://x/c.png' });
  const f = await g.frame('overlay', 'a');
  assert.ok(f.img.length > 1000 && f.source === 'RetroArch' && f.map === 'http://x/c.png' && f.console === 'SNES/Super Famicom');
  assert.equal((await g.frame('app', 'b')).skip, true); // the overlay has it
  assert.equal((await g.frame('preview', 'c')).skip, true);
  assert.ok(!(await g.frame('overlay', 'a')).skip);
  assert.ok((await g.frame('test', 'x', true)).img); // Test now always gets one
  // what the page found
  assert.equal(g.report({ map: 'http://x/other.png', ok: true, x: 1, y: 1, conf: 1 }).stale, true);
  g.report({ map: 'http://x/c.png', ok: true, x: 40, y: 50, conf: 0.9, cx: 600, cy: 500, size: { tw: 256, th: 224 }, rect: { x: 30, y: 40, w: 10, h: 12 } });
  let H = g.hereState(); assert.equal(H.lost, false); assert.equal(H.x, 40); assert.deepEqual(H.hint, { cx: 600, cy: 500, tw: 256, th: 224 }); assert.equal(H.avatar, '/pic.png');
  assert.equal(events[events.length - 1][0], 'map-here');
  g.report({ map: 'http://x/c.png', ok: true, x: 42, y: 50, conf: 0.9 }); g.report({ map: 'http://x/c.png', ok: true, x: 42.1, y: 50, conf: 0.9 });
  assert.equal(g.hereState().trail.length, 2); // tiny moves don't add trail spots
  g.report({ map: 'http://x/c.png', ok: true, x: 60, y: 60, conf: 0.3 }); // under the confidence setting: lost, the last spot stays
  H = g.hereState(); assert.equal(H.lost, true); assert.equal(H.x, 42.1);
  assert.equal(cfg.mapGuide.herePos[236]['http://x/c.png'].tw, 256);
  g.show({ label: 'Norfair', url: 'http://x/n.png' }); assert.equal(g.hereState().x, null);
  g.show({ label: 'Crateria', url: 'http://x/c.png' }); assert.equal(g.hereState().x, 42.1); assert.equal(g.hereState().lost, true); // remembered, faded until found
  assert.equal(g.state().here.hint.cx, 600); assert.ok(!('herePos' in g.state().settings));
  g.forgetHere(); assert.equal(g.hereState().x, null);
  g.c.here.enabled = !g.c.here.enabled; assert.equal(cfg.mapGuide.here.enabled, false); // toggled in place (Stream Deck)
  obs.stop();
});
test('mock OBS answers GetSourceScreenshot with a real PNG of the map', async () => {
  const { session } = require('../obs.js'), s = await session({ host: '127.0.0.1', port: OBS_PORT });
  try { const r = await s.request('GetSourceScreenshot', { sourceName: 'RetroArch', imageFormat: 'png', imageWidth: 200 }); const b = Buffer.from(r.imageData.split(',')[1], 'base64'); assert.equal(b.readUInt32BE(16), 200); assert.equal(b.slice(1, 4).toString(), 'PNG'); }
  finally { s.close(); }
});

test('a bezel around the game (static side art): the moving game picture is found and only that is matched', () => {
  // 16:9 capture: 4:3 game in the middle (scaled 256×224 SNES screen), busy static artwork on both sides
  const bezel = (g, x0) => { let k = 7; const W = g.w, H = g.h; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x < x0 || x >= W - x0) { k = (k * 16807) % 2147483647; g.d[y * W + x] = ((x >> 3) + (y >> 3)) % 2 ? 40 + (k % 120) : 200 - (k % 60); } return g; };
  const frameAt = (x, y) => { const s = rgbGray(OBSMock.shot(map, { x, y, width: 240 })); // 240×210 game picture
    const W = 373, H = s.h, off = Math.round((W - s.w) / 2), g = { w: W, h: H, d: new Float32Array(W * H) };
    for (let yy = 0; yy < H; yy++) for (let xx = 0; xx < s.w; xx++) g.d[yy * W + off + xx] = s.d[yy * s.w + xx];
    return bezel(g, off); };
  const m = {}; let r;
  const spots = [[500, 400], [520, 400], [540, 410], [560, 410], [580, 420]];
  const now0 = Date.now, T0 = now0(); let tick = 0; Date.now = () => T0 + (tick += 50); // the same clock every run (the matcher waits 20 s before retrying shapes; a slow machine shouldn't change the result)
  try { for (const [x, y] of spots) r = ML.locateGame(M, frameAt(x, y), { console: 'SNES/Super Famicom' }, m); } finally { Date.now = now0; }
  assert.strictEqual(r.area.how, 'movement'); assert.ok(Math.abs(r.area.x - 100 * 66 / 373) < 3 && Math.abs(r.area.w - 100 * 240 / 373) < 4, JSON.stringify(r.area));
  near(r, 580 + 128, 420 + 112, 6);
  // without the game area the bezel spoils it
  const bad = ML.locate(M, frameAt(580, 420), { console: 'SNES/Super Famicom' }); assert.ok(!bad.ok || Math.abs(bad.cx - 708) > 6 || bad.conf < r.conf);
  // custom edges
  const A = ML.gameArea(frameAt(580, 420), { area: 'custom', areaL: 10, areaR: 20 }); assert.strictEqual(A.how, 'custom'); assert.strictEqual(A.x, 37);
});

test('a far, unsure jump must be seen twice before the pin moves; a sure one moves at once', async () => {
  const { g, obs } = make(); await ready(obs);
  g.show({ label: 'Crateria', url: 'http://x/c.png' });
  g.report({ map: 'http://x/c.png', ok: true, conf: 0.9, x: 20, y: 80, rect: { x: 19, y: 75, w: 3, h: 19 } });
  g.report({ map: 'http://x/c.png', ok: true, conf: 0.74, x: 48, y: 82, rect: { x: 47, y: 75, w: 3, h: 19 } });
  assert.equal(g.hereState().x, 20); assert.equal(g.hereState().lost, false, 'held, not lost');
  g.report({ map: 'http://x/c.png', ok: true, conf: 0.75, x: 48.5, y: 82, rect: { x: 47, y: 75, w: 3, h: 19 } });
  assert.equal(g.hereState().x, 48.5);
  g.report({ map: 'http://x/c.png', ok: true, conf: 0.95, x: 5, y: 10, rect: { x: 4, y: 5, w: 3, h: 19 } }); assert.equal(g.hereState().x, 5);
  g.report({ map: 'http://x/c.png', ok: true, conf: 0.7, x: 6, y: 10, rect: { x: 4, y: 5, w: 3, h: 19 } }); assert.equal(g.hereState().x, 6, 'a small move is fine');
  obs.stop();
});

test('not on the map on screen: the picture is checked against every map, and the right one wins', () => {
  const other = OBSMock.makeMap(7), O = new ML.MapIndex(rgbGray(other), 1);
  const small = new Map([['A', M], ['B', O]]);
  const shotB = rgbGray(OBSMock.shot(other, { x: 300, y: 200, width: 320 }));
  const r = ML.scanAll(small, ['A', 'B'], shotB, { console: 'SNES/Super Famicom' }, {});
  assert.strictEqual(r[0].key, 'B'); assert.ok(r[0].ok && r[0].conf > 0.9); assert.ok(r[1].conf < r[0].conf - 0.1, JSON.stringify(r));
});

test('a status bar on the game screen (not on the map) is found and left out by itself, then kept for the map', () => {
  const f = () => rgbGray(OBSMock.shot(map, { x: 600, y: 500, width: 320, hud: 40 }));
  const plain = ML.locate(M, f(), { console: 'SNES/Super Famicom' });
  const m = {}; const r = ML.locateGame(M, f(), { console: 'SNES/Super Famicom', mapKey: 'k' }, m);
  assert.ok(r.ok, JSON.stringify(r)); assert.ok(r.conf > plain.conf); assert.ok(r.hud && r.hud.t > 0); assert.ok(m.hud && m.hud.key === 'k');
  const r2 = ML.locateGame(M, f(), { console: 'SNES/Super Famicom', mapKey: 'k' }, m); assert.ok(r2.ok); assert.deepStrictEqual(r2.hud, r.hud);
});

test('the all-maps check also leaves out a status bar (Castlevania-style) to find the right map', () => {
  const other = OBSMock.makeMap(7), O = new ML.MapIndex(rgbGray(other), 1), small = new Map([['A', M], ['B', O]]);
  const f = rgbGray(OBSMock.shot(other, { x: 300, y: 200, width: 320, hud: 48 }));
  const r = ML.scanAll(small, ['A', 'B'], f, { console: 'SNES/Super Famicom' }, {});
  assert.strictEqual(r[0].key, 'B'); assert.ok(r[0].ok, JSON.stringify(r[0]));
});
