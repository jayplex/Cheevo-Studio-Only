// 🚪🧭🎮🤖 Following you through look-alike rooms: the screen-scroll and status-bar-dot readings (map-locate.js) on a made-up
// dungeon of identical rooms, and the app side (map-follow.js; map-tiebreak.js in the main app) with a pretend RetroArch.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path'), dgram = require('dgram');
const ML = require('../public/js/map-locate.js');
const Guide = require('../guide.js');
const HAS_AI = fs.existsSync(path.join(__dirname, '..', 'map-tiebreak.js'));

// ---------------------------------------------------------------- a dungeon: 4 × 3 identical rooms (doors on every side)
let k = 7; const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647;
const RW = 256, RH = 176, tile = 16, room = new Float32Array(RW * RH), pat = [];
for (let i = 0; i < (RW / tile) * (RH / tile); i++) pat.push(rnd() < 0.25 ? 200 : rnd() < 0.5 ? 90 : 60);
for (let y = 0; y < RH; y++) for (let x = 0; x < RW; x++) {
  const tx = (x / tile) | 0, ty = (y / tile) | 0; let v = pat[ty * (RW / tile) + tx];
  if (tx < 2 || ty < 2 || tx >= RW / tile - 2 || ty >= RH / tile - 2) v = 140;
  if ((tx === 7 || tx === 8) && (ty < 2 || ty >= RH / tile - 2)) v = 20; if (ty === 5 && (tx < 2 || tx >= RW / tile - 2)) v = 20;
  room[y * RW + x] = v + ((x * 7 + y * 3) % 5);
}
const MW = RW * 4, MH = RH * 3, map = new Float32Array(MW * MH);
for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) map[y * MW + x] = room[(y % RH) * RW + (x % RW)];
const shot = (px, py) => { const d = new Float32Array(RW * RH); for (let y = 0; y < RH; y++) for (let x = 0; x < RW; x++) d[y * RW + x] = map[Math.min(MH - 1, Math.round(py) + y) * MW + Math.min(MW - 1, Math.round(px) + x)] + (rnd() - 0.5) * 6; return { w: RW, h: RH, d }; };
const small = f => ML.resize(f, 64, 44);
// the status bar: a little map (dark box) with the player's dot, and a heart that changes
const bar = (c, r, heart) => { const w = 320, h = 60, d = new Float32Array(w * h); for (let y = 10; y < 40; y++) for (let x = 20; x < 84; x++) d[y * w + x] = 40; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) d[(14 + r * 8 + y) * w + 24 + c * 16 + x] = 170; if (heart) for (let y = 20; y < 30; y++) for (let x = 200; x < 210; x++) d[y * w + x] = 200; return { w, h, d }; };

test('🚪 a scroll to the next room adds up to one room, and keeps its direction through the scroll', () => {
  const A = small(shot(RW, RH)), M = small(shot(RW * 1.3, RH)), B = small(shot(RW * 2, RH));
  const s1 = ML.shift(A, M, null), s2 = ML.shift(M, B, s1);
  assert.ok(Math.abs(s1.dx + s2.dx - 1) < 0.08, `one room to the right: ${s1.dx} + ${s2.dx}`);
  assert.strictEqual(s1.both, true, 'identical rooms: the direction is flagged as a guess');
  const D = small(shot(RW, RH * 1.3)), E = small(shot(RW, RH * 2)), t1 = ML.shift(A, D, null), t2 = ML.shift(D, E, t1);
  assert.ok(Math.abs(t1.dy + t2.dy - 1) < 0.08, `one room down: ${t1.dy} + ${t2.dy}`);
  assert.ok(ML.shift(A, small(shot(RW, RH)), null).still, 'the same room: no move');
});
test('🧭 the status-bar dot: one cell right / down; a changing heart or no change is no move', () => {
  assert.deepStrictEqual(ML.hudDot(bar(1, 1, true), bar(2, 1, true)), { dx: 16, dy: 0 });
  assert.deepStrictEqual(ML.hudDot(bar(1, 1, true), bar(1, 2, false)), { dx: 0, dy: 8 });
  assert.strictEqual(ML.hudDot(bar(1, 1, true), bar(1, 1, false)), null);
});
test('locate() lists every look-alike room as a candidate', () => {
  const I = new ML.MapIndex({ w: MW, h: MH, d: map }, 1), r = ML.locate(I, shot(RW * 2, RH), { nativeW: RW, nativeH: RH });
  assert.ok(r.ok && r.ambiguous, JSON.stringify({ ok: r.ok, amb: r.ambiguous, conf: r.conf }));
  assert.ok(r.cands && r.cands.length >= 6, 'candidates: ' + (r.cands || []).length);
  // following from the room to the left: the real room and its neighbours are all candidates
  const n = ML.locate(I, shot(RW * 2, RH), { nativeW: RW, nativeH: RH, last: { cx: RW * 1.5, cy: RH * 1.5, tw: RW, th: RH } });
  assert.ok(n.cands && n.cands.some(c => Math.abs(c.x - 62.5) < 2 && Math.abs(c.y - 50) < 2), 'the real room is one of them: ' + JSON.stringify((n.cands || []).map(c => [c.x, c.y])));
  assert.ok(n.cands.some(c => Math.abs(c.x - 37.5) < 2 && Math.abs(c.y - 50) < 2), 'and the room you came from');
});

test('📺 side art around an NES game shown 8:7, with a status bar: found, and the status bar is spotted by watching', () => {
  const OBS = require('./mock-obs.js'), mp = OBS.makeMap(42), gy = img => { const d = new Float32Array(img.w * img.h); for (let i = 0; i < d.length; i++) d[i] = (img.d[i * 3] * 77 + img.d[i * 3 + 1] * 150 + img.d[i * 3 + 2] * 29) / 256; return { w: img.w, h: img.h, d }; };
  const I = new ML.MapIndex(gy(mp), 1), bez = new Float32Array(320 * 180).map((_, i) => 60 + ((i * 37) % 97));
  const cap = (px, py, dot) => { const out = new Float32Array(bez), gw = 235, x0 = Math.round((320 - gw) / 2); for (let y = 0; y < 180; y++) for (let x = 0; x < gw; x++) { const sy = y / 180 * 224, sx = x / gw * 256; let v; if (sy < 56) { v = sy > 10 && sy < 40 && sx > 16 && sx < 80 ? 40 : 0; if (Math.abs(sx - (20 + dot * 16)) < 3 && Math.abs(sy - 24) < 3) v = 170; } else { const i = (Math.min(mp.h - 1, Math.round(py + sy - 56)) * mp.w + Math.min(mp.w - 1, Math.round(px + sx))) * 3; v = (mp.d[i] * 77 + mp.d[i + 1] * 150 + mp.d[i + 2] * 29) / 256; } out[y * 320 + x0 + x] = v; } return { w: 320, h: 180, d: out }; };
  const m = {}; let r;
  [[300, 200], [310, 200], [556, 200], [556, 368], [800, 368]].forEach(([x, y], i) => { r = ML.locateGame(I, cap(x, y, i), { console: 'NES/Famicom', mapKey: 'k' }, m); assert.ok(r.ok && Math.abs(r.x - (x + 128) / mp.w * 100) < 1 && Math.abs(r.y - (y + 84) / mp.h * 100) < 1.5, `frame ${i}: ${r.x},${r.y}`); });
  assert.ok(r.hud && r.hud.t > 0.15, 'status bar left out');
  const hr = ML.hudRows(m, cap(800, 368, 4), { x: 43, y: 0, w: 235, h: 180 }); assert.ok(hr && hr[0] > 0.18 && hr[0] < 0.27 && !hr[1], 'watched rows: ' + JSON.stringify(hr));
});

// ---------------------------------------------------------------- the app side
const cx = c => 12.5 + 25 * c, cy = r => Math.round((100 / 6 + 100 / 3 * r) * 10) / 10;
const ALL = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) ALL.push({ x: cx(c), y: cy(r), conf: 0.9 });
const rect = { x: 0, y: 0, w: 25, h: 33.3 };
function make(ai) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'follow-')), cfg = {};
  const game = { id: 1, title: 'The Legend of Zelda', console: 'NES/Famicom', achievements: [] };
  const g = new Guide({ root: dir, getConfig: () => cfg, state: () => ({ game, user: {} }), broadcast() {}, ai: ai ? () => ai : undefined });
  g.c.here = Object.assign({}, g.c.here, { enabled: true }); g.show({ label: 'Level-1', url: 'http://x/l1.png' });
  return { g, cfg, dir };
}
const rep = (g, extra) => g.report(Object.assign({ map: 'http://x/l1.png', ok: true, conf: 0.9, x: cx(0), y: cy(0), cx: 0, cy: 0, ambiguous: true, near: true, cands: ALL, rect }, extra));

test('🚪 door tracking picks the look-alike room you scrolled into (and holds when it can’t tell)', () => {
  const { g } = make();
  g.setHere(cx(1), cy(1));
  rep(g, { move: { dx: 0.4, dy: 0, s: 0.95 } }); assert.strictEqual(g.hereState().x, cx(1), 'mid-scroll: not a whole room yet');
  rep(g, { move: { dx: 0.6, dy: 0, s: 0.95 } }); assert.strictEqual(g.hereState().x, cx(2), 'one room right'); assert.strictEqual(g.hereState().via, 'door');
  rep(g, { move: { dx: 0, dy: 1, s: 0.95 } }); assert.deepStrictEqual([g.hereState().x, g.hereState().y], [cx(2), cy(2)], 'one room down');
  // identical rooms, direction unsure: only the side with a room counts (none below the bottom row)…
  rep(g, { move: { dx: 0, dy: 1, s: 0.95, both: true } }); assert.deepStrictEqual([g.hereState().x, g.hereState().y], [cx(2), cy(1)], 'only up has a room');
  // …rooms on both sides: hold
  rep(g, { move: { dx: 1, dy: 0, s: 0.95, both: true } }); assert.strictEqual(g.hereState().x, cx(2), 'both sides fit: the pin stays');
});
test('🧭 the status-bar dot decides the direction (its cell size is learned)', () => {
  const { g } = make();
  g.setHere(cx(1), cy(1));
  rep(g, { move: { dx: 1, dy: 0, s: 0.95, both: true }, hudMove: { dx: -16, dy: 0 } }); assert.strictEqual(g.hereState().x, cx(0), 'dot went left'); assert.strictEqual(g.hereState().via, 'hud');
  for (const d of [16, -16, 16]) rep(g, { hudMove: { dx: d, dy: 0 } });
  assert.strictEqual(g.hereState().x, cx(1));
  rep(g, { hudMove: { dx: 32, dy: 0 } }); assert.strictEqual(g.hereState().x, cx(3), 'two cells = two rooms once the cell size is known');
});
test('🚪 not found at all after a clear one-room scroll (a dark room): the room that way', () => {
  const { g } = make(); g.setHere(cx(1), cy(1));
  rep(g, { ok: false, conf: 0.2, cands: undefined, ambiguous: false, move: { dx: 1, dy: 0, s: 0.9 } });
  assert.strictEqual(g.hereState().x, cx(2)); assert.strictEqual(g.hereState().lost, false);
});
test('📸 pictures come quicker on maps with look-alike rooms', async () => {
  const { g } = make();
  g.o.obs = () => ({ sess: {}, screenshot: async () => 'iVBOR', request: async () => ({ inputs: [{ inputName: 'Game', inputKind: 'game_capture' }] }) });
  let f = await g.frame('app', 'a'); assert.ok(!f.fast);
  rep(g, {}); g.frameHit = null;
  f = await g.frame('app', 'a'); assert.strictEqual(f.fast, 600);
});

test('🎮 exact room from RetroArch’s memory (Zelda built in): lined up by “I’m here”, then follows the room number', async () => {
  let value = 0x22; const seen = [];
  const sock = dgram.createSocket('udp4');
  sock.on('message', (b, from) => { const q = String(b).trim().split(' '); seen.push(q[0]); const out = q[0] === 'READ_CORE_MEMORY' ? `READ_CORE_MEMORY ${q[1]} ${value.toString(16).padStart(2, '0')}` : 'READ_CORE_RAM ' + q[1] + ' -1'; sock.send(out, from.port, from.address); });
  await new Promise(r => sock.bind(0, '127.0.0.1', r));
  const { g } = make();
  try {
    Object.assign(g.followC(), { mem: true, memPort: sock.address().port, memEvery: 0.25 });
    assert.deepStrictEqual(await Guide.readMem('127.0.0.1', sock.address().port, '$EB', 1, 500), [0x22]);
    const st = await g.followApi('follow-test', {}); assert.strictEqual(st.mem.addr, 'EB'); assert.strictEqual(st.read.v, 0x22); assert.strictEqual(st.lined, false);
    await g.memTick();
    g.setHere(cx(1), cy(1)); g.s.here.rect = rect; g.memAnchor(cx(1), cy(1), rect, false, true); // 0x22 = column 2, row 2 of the game's 16-wide grid
    value = 0x23; await g.memTick(); // the room to the right
    assert.deepStrictEqual([g.hereState().x, g.hereState().y], [cx(2), cy(1)]); assert.strictEqual(g.hereState().via, 'memory');
    value = 0x33; await g.memTick(); assert.deepStrictEqual([g.hereState().x, g.hereState().y], [cx(2), cy(2)], 'one row down = one room down');
    rep(g, { x: cx(0), y: cy(0), ambiguous: false, cands: undefined }); assert.strictEqual(g.hereState().x, cx(2), 'a picture match in another room doesn’t move it');
    value = 0x7f; await g.memTick(); assert.strictEqual(g.hereState().x, cx(2), 'a room that isn’t on this map is ignored');
    await assert.rejects(Guide.readMem('127.0.0.1', 9, 'EB', 1, 200), /didn’t answer/);
  } finally { clearInterval(g.memT); sock.close(); }
});

test('🤖 the AI picks between look-alike rooms when moving doesn’t settle it (main app)', { skip: !HAS_AI && 'no AI in this edition' }, async () => {
  let asked = null;
  const ai = { c: { enabled: true, model: 'eyes' }, canSee: () => true, once: async (p, o) => { asked = { p, o }; return { pick: 3, sure: 0.9 }; } };
  const { g } = make(ai); g.setHere(cx(1), cy(1));
  rep(g, { move: { dx: 1, dy: 0, s: 0.95, both: true }, sheet: 'data:image/jpeg;base64,AAAA' }); // both sides fit
  await new Promise(r => setTimeout(r, 30));
  assert.ok(asked && /SAME room/.test(asked.p) && asked.o.image.startsWith('data:image/jpeg'), 'asked with the picture');
  assert.deepStrictEqual([g.hereState().x, g.hereState().y], [ALL[2].x, ALL[2].y]); assert.strictEqual(g.hereState().via, 'ai');
  asked = null; rep(g, { move: { dx: 1, dy: 0, s: 0.95, both: true }, sheet: 'data:image/jpeg;base64,AAAA' }); await new Promise(r => setTimeout(r, 30));
  assert.strictEqual(asked, null, 'at most one question every 8 s');
});

test('room-tracking settings live in mapGuide.track; the Rich Presence switch stays a plain on/off (older settings moved over)', () => {
  const config = { mapGuide: { enabled: true, follow: { doors: false, mem: true }, here: { enabled: true } } };
  const g = new Guide({ root: require('os').tmpdir(), getConfig: () => config, state: () => ({ game: null, user: {} }), broadcast() {} });
  const t = g.followC();
  assert.equal(config.mapGuide.follow, true);
  assert.equal(t.doors, false); assert.equal(t.mem, true); assert.equal(t.hud, true);
  assert.strictEqual(config.mapGuide.track, t);
});
