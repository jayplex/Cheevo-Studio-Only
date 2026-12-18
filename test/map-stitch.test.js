// 🧩 Build your own map while you play: the stitcher (public/js/map-stitch.js) on pictures of a generated map, as the
// pretend OBS (test/mock-obs.js) takes them — pans, screen flips, a status bar, a sprite, menus, undo, continue — and
// the app side (map-stitch.js mixed into guide.js): frames from OBS, saving the map as one of your own maps.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const MS = require('../public/js/map-stitch.js');
const ML = require('../public/js/map-locate.js');
const OBSMock = require('./mock-obs.js');
const { Obs } = require('../obs.js');
const Guide = require('../guide.js');

const map = OBSMock.makeMap(42), other = OBSMock.makeMap(7);
// a capture as OBS sends it (768×672: the 256×224 screen at 3×), RGBA; sprite: a 16×24 magenta block at that screen spot
function frame(x, y, o) {
  o = o || {}; const img = OBSMock.shot(o.map || map, Object.assign({ x, y, width: 768 }, o)), d = new Uint8ClampedArray(img.w * img.h * 4);
  for (let i = 0; i < img.w * img.h; i++) { d[i * 4] = img.d[i * 3]; d[i * 4 + 1] = img.d[i * 3 + 1]; d[i * 4 + 2] = img.d[i * 3 + 2]; d[i * 4 + 3] = 255; }
  if (o.sprite) { const s = img.w / 256; for (let yy = Math.round(o.sprite[1] * s); yy < Math.round((o.sprite[1] + 24) * s); yy++) for (let xx = Math.round(o.sprite[0] * s); xx < Math.round((o.sprite[0] + 16) * s); xx++) { const i = (yy * img.w + xx) * 4; d[i] = 255; d[i + 1] = 0; d[i + 2] = 255; } }
  return { w: img.w, h: img.h, d };
}
const native = (x, y) => { const f = MS.resizeRGBA(frame(x, y), 256, 224); return ML.gray(f.d, 256, 224); };
// The built map against the real one, its world (0, 0) at map (x0, y0): correlation of what was built, and leftovers of the sprite.
function compare(b, x0, y0) {
  const bb = b.cv.bbox(), e = b.cv.export(bb); let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0, mag = 0, out = 0;
  for (let y = 0; y < e.h; y++) for (let x = 0; x < e.w; x++) {
    const i = (y * e.w + x) * 4; if (!e.d[i + 3]) continue;
    if (e.d[i] > 230 && e.d[i + 1] < 30 && e.d[i + 2] > 230) mag++;
    const mx = bb.x + x0 + x, my = bb.y + y0 + y; if (mx < 0 || my < 0 || mx >= map.w || my >= map.h) { out++; continue; }
    const j = (my * map.w + mx) * 3, u = e.d[i] * 0.3 + e.d[i + 1] * 0.59 + e.d[i + 2] * 0.11, v = map.d[j] * 0.3 + map.d[j + 1] * 0.59 + map.d[j + 2] * 0.11;
    n++; sa += u; sb += v; saa += u * u; sbb += v * v; sab += u * v;
  }
  return { bb, ncc: (sab - sa * sb / n) / Math.sqrt((saa - sa * sa / n) * (sbb - sb * sb / n)), mag, out, n };
}
function feed(b, path, o, t0) { let t = t0 || 0; const states = []; for (const [x, y] of path) { const r = b.add(frame(x, y, typeof o === 'function' ? o(x, y) : o), t += 700); states.push(r.state); } return states; }

test('offset finder: scrolls in any direction, the last speed first, too little overlap is not a match', () => {
  const A = native(400, 300);
  for (const [dx, dy] of [[40, 0], [-64, 0], [0, 30], [0, -50], [37, -21], [150, 0], [0, 140]]) {
    const r = MS.findOffset(A, native(400 + dx, 300 + dy), {});
    assert.deepStrictEqual([r.dx, r.dy], [dx, dy], JSON.stringify(r)); assert.ok(r.conf > 0.9, String(r.conf));
  }
  const q = MS.findOffset(A, native(424, 300), { pred: { dx: 24, dy: 0 } }); assert.ok(q.quick && q.dx === 24);
  const far = MS.findOffset(A, native(400 + 210, 300 + 100), {}); assert.ok(far.conf < 0.7 || far.dx !== 210, 'under 30 % overlap is not trusted: ' + JSON.stringify(far));
  const none = MS.findOffset(A, ML.gray(MS.resizeRGBA(frame(200, 200, { map: other }), 256, 224).d, 256, 224), {}); assert.ok(none.conf < 0.7, JSON.stringify(none));
  // alike rooms (same walls, other insides): good correlation, but too much differs to be the same place
  assert.ok(MS.mismatch(native(256, 224), native(512, 224), 0, 0) > 0.2);
  assert.ok(MS.mismatch(native(300, 224), native(340, 224), 40, 0) < 0.05);
});

test('a pan right then down builds the map picture: the same as the real map, 1:1', () => {
  const b = new MS.Builder({ console: 'SNES' }), path = [];
  for (let x = 100; x <= 900; x += 50) path.push([x, 300]);
  for (let y = 300; y <= 700; y += 40) path.push([900, y]);
  const st = feed(b, path); assert.ok(st.every(s => s === 'run'), st.join());
  const c = compare(b, 100, 300);
  assert.deepStrictEqual([c.bb.w, c.bb.h], [800 + 256, 400 + 224]); assert.ok(c.ncc > 0.98, String(c.ncc)); assert.strictEqual(c.out, 0);
  assert.deepStrictEqual(b.pos, { x: 800, y: 400 }); assert.ok(b.info().used >= path.length - 1);
  // a map that's grown left / up too (the canvas grows the other way)
  const b2 = new MS.Builder({ console: 'SNES' }), p2 = [];
  for (let x = 1100; x >= 300; x -= 45) p2.push([x, 800]); for (let y = 800; y >= 100; y -= 35) p2.push([300, y]);
  feed(b2, p2); const c2 = compare(b2, 1100, 800); assert.ok(c2.ncc > 0.98, String(c2.ncc)); assert.deepStrictEqual(b2.pos, { x: -800, y: -700 });
});

test('screen-by-screen (Zelda-style flips): the new screen goes on the side its edges join, back again is found', () => {
  const b = new MS.Builder({ console: 'SNES' }); let t = 0; const msgs = [];
  for (const [x, y] of [[100, 60], [356, 60], [612, 60], [612, 284], [612, 508], [356, 508], [100, 508], [356, 508]]) { const m1 = b.add(frame(x, y, { sprite: [120, 100] }), t += 700).msg, m2 = b.add(frame(x, y, { sprite: [124, 104] }), t += 700).msg; msgs.push(/New|Found/.test(m1) ? m1 : m2); }
  assert.strictEqual(b.state, 'run'); assert.deepStrictEqual(b.pos, { x: 256, y: 448 });
  assert.match(msgs[1], /right/); assert.match(msgs[3], /below/); assert.match(msgs[5], /left/); assert.match(msgs[7], /Found/); // the last one was there already
  assert.strictEqual(b.stats.flips, 6);
  const c = compare(b, 100, 60); assert.ok(c.ncc > 0.98, String(c.ncc)); assert.deepStrictEqual([c.bb.w, c.bb.h], [768, 672]);
});

test('a status bar that does not scroll is found and left out; a sprite that walks along is voted away', () => {
  const b = new MS.Builder({ console: 'SNES' }), path = [];
  for (let x = 200; x <= 800; x += 40) path.push([x, 200]); for (let y = 200; y <= 600; y += 30) path.push([800, y]);
  feed(b, path, () => ({ hud: 32, sprite: [120, 120] }));
  assert.strictEqual(b.hud.t, 32); assert.strictEqual(b.ref.h, 224 - 32);
  const c = compare(b, 240, 200); // started again (without the bar) at the first scroll
  assert.ok(c.ncc > 0.98, String(c.ncc)); assert.strictEqual(c.mag, 0, 'no sprite pixels left'); assert.deepStrictEqual([c.bb.w, c.bb.h], [560 + 256, 390 + 192]);
  // set by hand (% of the screen)
  const m = new MS.Builder({ console: 'SNES', hudTop: 32 / 224 * 100 }); feed(m, [[300, 300], [340, 300], [380, 320]], { hud: 32 });
  assert.deepStrictEqual(m.hud, { t: 32, b: 0 }); assert.ok(compare(m, 300, 300).ncc > 0.98);
  // standing still: the picture isn't pasted again and again (the player would burn in)
  const s = new MS.Builder({ console: 'SNES' }); feed(s, [[300, 300], [300, 300], [300, 300], [300, 300]]); assert.strictEqual(s.stats.used, 1);
});

test('menus, a far jump to a place already built, undo, and Continue building', () => {
  const b = new MS.Builder({ console: 'SNES' }); let t = 0;
  for (let x = 100; x <= 500; x += 50) b.add(frame(x, 400), t += 700);
  const menu = frame(300, 300, { map: other });
  assert.strictEqual(b.add(menu, t += 700).state, 'cut'); // a big change: wait
  b.add(menu, t += 700); b.add(menu, t += 700); assert.strictEqual(b.state, 'lost'); // a picture that stays but isn't on the map: lost (nothing pasted)
  assert.strictEqual(b.add(frame(500, 400), t += 700).state, 'run'); // the menu closed
  const r = b.add(frame(180, 400), t += 700); assert.strictEqual(r.state, 'run'); assert.match(r.msg, /Found/); assert.deepStrictEqual(b.pos, { x: 80, y: 0 });
  const before = compare(b, 100, 400); assert.ok(before.ncc > 0.98); assert.deepStrictEqual([before.bb.w, before.bb.h], [656, 224]);
  // undo the last 2 s: back to how it was, then it looks for you again
  for (let x = 180; x >= 20; x -= 40) b.add(frame(x, 400), t += 700); assert.strictEqual(b.cv.bbox().w, 656 + 80);
  assert.ok(b.undo(2.5, t) >= 3); assert.strictEqual(b.cv.bbox().w, 656); assert.strictEqual(b.state, 'lost');
  assert.strictEqual(b.add(frame(140, 400), t += 700).state, 'run'); assert.deepStrictEqual(b.pos, { x: 40, y: 0 });
  // continue: the saved picture back in, the current screen found on it, and it grows from there
  const saved = b.cv.export(), c = new MS.Builder({ console: 'SNES' }); c.load(saved);
  const r1 = c.add(frame(300, 400), t += 700); assert.strictEqual(r1.state, 'run'); assert.deepStrictEqual(c.pos, { x: 200, y: 0 }); // world (0,0) of the loaded picture = map x 100
  for (let x = 300; x <= 900; x += 60) c.add(frame(x, 400), t += 700);
  const cc = compare(c, 100, 400); assert.ok(cc.ncc > 0.98, String(cc.ncc)); assert.strictEqual(cc.bb.w, 900 - 100 + 256);
  // continue somewhere that isn't on it: lost until you get there
  const d = new MS.Builder({ console: 'SNES' }); d.load(saved); assert.strictEqual(d.add(frame(1200, 800), t += 700).state, 'lost'); assert.strictEqual(d.add(frame(200, 400), t += 2000).state, 'run');
});

test('lost on a new screen: you say which side it goes; the biggest-size cap; a bezel capture', () => {
  const b = new MS.Builder({ console: 'SNES', flips: false }); let t = 0;
  b.add(frame(100, 100), t += 700); const f = frame(356, 100); b.add(f, t += 700); b.add(f, t += 700);
  assert.strictEqual(b.state, 'lost'); assert.throws(() => b.placeManual('sideways'));
  b.placeManual('right'); assert.strictEqual(b.state, 'run'); assert.deepStrictEqual(b.pos, { x: 256, y: 0 });
  assert.ok(compare(b, 100, 100).ncc > 0.98);
  const cap = new MS.Builder({ console: 'SNES', maxSide: 512 }); const st = []; for (let x = 0; x <= 600; x += 50) st.push(cap.add(frame(x, 100), t += 700).msg);
  assert.ok(st.some(m => /biggest/.test(m))); assert.ok(cap.cv.w <= 512);
  // a 4:3 capture with black bars, game screen size from the console: the bars are cut off and the 4:3 stretch undone
  const s = new MS.Builder({ console: 'SNES/Super Famicom' }), p = []; for (let y = 50; y <= 500; y += 35) p.push([600, y]);
  feed(s, p, { stretch: 1, bars: 1 }); assert.strictEqual(s.ref.h, 224); assert.ok(compare(s, 600, 50).ncc > 0.97);
});

test('helpers: edges that join, status bar rows, keep one-sided dark edges', () => {
  const A = native(100, 60), B = native(356, 60), sc = ['right', 'left', 'down', 'up'].map(d => MS.edgeScore(A, B, d));
  assert.ok(sc[0] > sc[1] + 0.15 && sc[0] > sc[2] + 0.15 && sc[0] > sc[3] + 0.15, sc.join());
  const H = (x) => { const f = MS.resizeRGBA(frame(x, 300, { hud: 40 }), 256, 224); return ML.gray(f.d, 256, 224); };
  assert.strictEqual(MS.staticBand(H(300), H(340)).t, 40); assert.deepStrictEqual(MS.staticBand(native(300, 300), native(340, 300)), { t: 0, b: 0 });
  assert.deepStrictEqual(MS.keepEdges({ how: 'whole', x: 0, y: 20, w: 768, h: 652 }, 768, 672), { how: 'whole', x: 0, y: 0, w: 768, h: 672 });
  assert.deepStrictEqual(MS.keepEdges({ how: 'whole', x: 0, y: 20, w: 768, h: 632 }, 768, 672), { how: 'whole', x: 0, y: 20, w: 768, h: 632 }); // letterbox: both sides
  const cv = new MS.Canvas(1024); assert.ok(cv.ensure(-10, -10, 300, 20)); assert.deepStrictEqual([cv.ox, cv.oy, cv.w, cv.h], [-256, -256, 768, 512]); assert.ok(!cv.ensure(0, 0, 2000, 10));
});

// ---------------------------------------------------------------- the app side
let srv, dir, OBS_PORT = 0;
test.before(async () => { srv = OBSMock.serve(0); await new Promise(r => srv.once('listening', r)); OBS_PORT = srv.address().port; dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stitch-')); });
test.after(() => { srv && srv.close(); fs.rmSync(dir, { recursive: true, force: true }); });
function make() {
  const cfg = { obs: { enabled: true, host: '127.0.0.1', port: OBS_PORT }, mapGuide: { here: { area: 'auto' } } };
  const game = { id: 236, title: 'Super Metroid', console: 'SNES/Super Famicom', achievements: [] }, events = [];
  const obs = new Obs({ getConfig: () => cfg, saved() {}, emit() {}, onVolume() {}, log() {} });
  const g = new Guide({ root: dir, getConfig: () => cfg, state: () => ({ game }), broadcast: (e, d) => events.push([e, d]), focus: () => null, obs: () => obs, save() {} });
  g.img = async () => ({}); return { g, cfg, obs, events, game };
}
const ready = async obs => { obs.start(); for (let i = 0; i < 50 && !obs.sess; i++) await new Promise(r => setTimeout(r, 50)); assert.ok(obs.sess, 'connected to the pretend OBS'); };

test('app side: a frame from OBS with the settings, saving a built map as an own map, serving it, continuing it', async () => {
  const { g, cfg, obs } = make();
  await assert.rejects(g.stitchFrame(), /OBS isn’t connected/);
  await ready(obs);
  cfg.mapGuide.stitch = { shotW: 640, hudTop: 10 };
  const f = await g.stitchFrame();
  assert.strictEqual(f.source, 'RetroArch'); assert.strictEqual(Buffer.from(f.img, 'base64').readUInt32BE(16), 640); assert.strictEqual(f.game.id, 236);
  assert.strictEqual(f.opts.hudTop, 10); assert.strictEqual(f.opts.console, 'SNES/Super Famicom'); assert.strictEqual(f.opts.minConf, 0.7); assert.strictEqual(cfg.mapGuide.stitch.every, 0.7, 'defaults filled in');
  // save: PNG → media/maps, an own map for the game ("Yours" in Find a map), on screen
  const png = OBSMock.png({ w: 300, h: 200, d: Buffer.alloc(300 * 200 * 3, 90) });
  assert.throws(() => g.stitchSave(Buffer.from('nope'), { label: 'x' }), /PNG/);
  const r = g.stitchSave(png, { label: 'World 1-1', show: true });
  assert.strictEqual(r.map.url, '/api/map/own/236-world-1-1.png'); assert.deepStrictEqual([r.w, r.h], [300, 200]);
  assert.ok(fs.existsSync(path.join(dir, 'media', 'maps', '236-world-1-1.png')));
  assert.deepStrictEqual(cfg.mapGuide.maps[236], [{ label: 'World 1-1', url: '/api/map/own/236-world-1-1.png' }]);
  assert.deepStrictEqual(g.own({ id: 236 }), [{ label: 'World 1-1', url: '/api/map/own/236-world-1-1.png', source: 'Yours', credit: '' }]);
  assert.strictEqual(g.s.visible, true); assert.strictEqual(g.s.map.url, r.map.url); assert.match(g.s.map.src, /^\/api\/map\/own\/236-world-1-1\.png\?v=\d+$/);
  // the same name again (a new map): its own file; continuing the first: the same file and address (pins / spot stay)
  const r2 = g.stitchSave(png, { label: 'World 1-1' }); assert.strictEqual(r2.map.url, '/api/map/own/236-world-1-1-2.png');
  const r3 = g.stitchSave(OBSMock.png({ w: 500, h: 200, d: Buffer.alloc(500 * 200 * 3, 50) }), { label: 'World 1-1 (more)', url: r.map.url });
  assert.strictEqual(r3.map.url, r.map.url); assert.strictEqual(cfg.mapGuide.maps[236].length, 2); assert.strictEqual(cfg.mapGuide.maps[236][0].label, 'World 1-1 (more)');
  // the routes, as server.js hands them over
  const { readBody, sendJson } = { readBody: req => new Promise(ok => { const c = []; req.on('data', x => c.push(x)); req.on('end', () => ok(Buffer.concat(c))); }), sendJson: (res, code, o) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); } };
  const web = http.createServer((req, res) => { const u = new URL(req.url, 'http://x'); g.stitchRoute(req, res, u.pathname, u, { readBody, sendJson }); }).listen(0);
  await new Promise(ok => web.once('listening', ok)); const base = 'http://127.0.0.1:' + web.address().port;
  try {
    const got = await fetch(base + r.map.url); assert.strictEqual(got.status, 200); assert.strictEqual(got.headers.get('cache-control'), 'no-cache');
    assert.strictEqual(Buffer.from(await got.arrayBuffer()).readUInt32BE(16), 500);
    assert.strictEqual((await fetch(base + '/api/map/own/..%2Fconfig.json')).status, 400); assert.strictEqual((await fetch(base + '/api/map/own/nothing.png')).status, 404);
    const fr = await (await fetch(base + '/api/map/stitch/frame')).json(); assert.ok(fr.img.length > 1000 && fr.opts);
    const sv = await (await fetch(base + '/api/map/stitch/save?label=Sky%20Fortress&show=1', { method: 'POST', headers: { 'content-type': 'image/png' }, body: png })).json();
    assert.strictEqual(sv.map.label, 'Sky Fortress'); assert.strictEqual(sv.maps.length, 3); assert.strictEqual(g.s.map.label, 'Sky Fortress');
    assert.match((await (await fetch(base + '/api/map/stitch/save?label=x', { method: 'POST', body: 'hello' })).json()).error, /PNG/);
  } finally { web.close(); obs.stop(); }
});

test('the whole loop: frames from the pretend OBS through the builder, saved, then 📍 finds you on the built map', async () => {
  const { g, obs } = make(); await ready(obs);
  const decode = async b64 => { // the page decodes the PNG with the browser; here: zlib (the pretend OBS writes RGB, filter 0)
    const buf = Buffer.from(b64, 'base64'), w = buf.readUInt32BE(16), h = buf.readUInt32BE(20); let i = 8; const idat = [];
    while (i < buf.length) { const n = buf.readUInt32BE(i), t = buf.slice(i + 4, i + 8).toString(); if (t === 'IDAT') idat.push(buf.slice(i + 8, i + 8 + n)); i += 12 + n; }
    const raw = require('zlib').inflateSync(Buffer.concat(idat)), d = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = y * (w * 3 + 1) + 1 + x * 3, o = (y * w + x) * 4; d[o] = raw[s]; d[o + 1] = raw[s + 1]; d[o + 2] = raw[s + 2]; d[o + 3] = 255; }
    return { w, h, d };
  };
  const b = new MS.Builder({}); let t = 0;
  for (let x = 200; x <= 800; x += 60) {
    await fetch(`http://127.0.0.1:${OBS_PORT}/mock/pos?x=${x}&y=500&hud=0&stretch=0&bars=0`);
    const f = await g.stitchFrame(); b.setOpts(f.opts); b.add(await decode(f.img), t += 700);
  }
  obs.stop();
  assert.strictEqual(b.state, 'run'); const c = compare(b, 200, 500); assert.ok(c.ncc > 0.97, String(c.ncc)); assert.deepStrictEqual([c.bb.w, c.bb.h], [856, 224]);
  // 📍 you-are-here on the built map: a screen from the middle of it is found where it is
  const e = b.cv.export(), gray = ML.gray(e.d, e.w, e.h, true), idx = new ML.MapIndex(gray, 1);
  const shot = OBSMock.shot(map, { x: 500, y: 500, width: 320 }), sg = { w: shot.w, h: shot.h, d: new Float32Array(shot.w * shot.h) };
  for (let i = 0; i < sg.d.length; i++) sg.d[i] = (shot.d[i * 3] * 77 + shot.d[i * 3 + 1] * 150 + shot.d[i * 3 + 2] * 29) / 256;
  const r = ML.locate(idx, sg, { console: 'SNES/Super Famicom' });
  assert.ok(r.ok && r.conf > 0.9, JSON.stringify(r)); assert.ok(Math.abs(r.cx - (300 + 128)) <= 3 && Math.abs(r.cy - 112) <= 3, JSON.stringify(r));
});
