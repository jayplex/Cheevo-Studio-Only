// 🎨🎯 The app remembers what your character looks like in each game (and where on screen the game keeps you), learned
// from picks the page trusts; the AI is asked which boxed thing is you when the page can't tell (main app only).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const Guide = require('../guide.js');
const HAS_AI = fs.existsSync(path.join(__dirname, '..', 'map-tiebreak.js'));

function make(ai) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'look-')), cfg = {};
  const game = { id: 7, title: 'Some Game', console: 'NES/Famicom', achievements: [] };
  const g = new Guide({ root: dir, getConfig: () => cfg, state: () => ({ game, user: {} }), broadcast() {}, ai: ai ? () => ai : undefined });
  g.c.here = Object.assign({}, g.c.here, { enabled: true }); g.show({ label: 'Stage 1', url: 'http://x/s1.png' });
  return g;
}
const H = k => { const h = new Array(64).fill(0); h[k] = 0.7; h[(k + 1) % 64] = 0.3; return h; };

test('learns the look from trusted picks, blended, and forgets it on request', () => {
  const g = make();
  assert.equal(g.lookFor(), null);
  g.report({ map: 'http://x/s1.png', ok: true, conf: 0.9, x: 50, y: 50, look: { h: H(5), w: 14, pos: { x: 0.5, y: 0.6 }, from: 'track' } });
  assert.equal(g.lookFor(), null, 'one pick isn’t enough yet');
  g.report({ map: 'http://x/s1.png', ok: true, conf: 0.9, x: 50, y: 50, look: { h: H(5), w: 16, pos: { x: 0.5, y: 0.6 }, from: 'look' } });
  const L = g.lookFor(); assert.ok(L && L.h.length === 64 && L.h[5] > 0.6 && L.w > 14 && L.w < 16 && L.pos.y === 0.6, JSON.stringify(L));
  g.report({ map: 'http://x/s1.png', ok: false, conf: 0.2, look: { h: H(30), w: 40 } }); // not found: not learned
  assert.ok(g.lookFor().h[5] > 0.6);
  g.forgetLook(); assert.equal(g.lookFor(), null);
});
test('bad look data is ignored', () => {
  const g = make();
  for (let i = 0; i < 3; i++) g.report({ map: 'http://x/s1.png', ok: true, conf: 0.9, x: 50, y: 50, look: { h: [1, 2, 3], w: 9 } });
  assert.equal(g.lookFor(), null);
});
test('the frame for the page carries the learned look', async () => {
  const g = make();
  g.c.looks = { 7: { h: H(9), w: 12, pos: { x: 0.4, y: 0.5 }, n: 4 } };
  g.o.obs = () => ({ sess: true, screenshot: async () => 'data:image/png;base64,AAAA' }); g.c.here.source = 'Game'; g.s.visible = true;
  const f = await g.frame('overlay', 'a');
  assert.equal(f.look.w, 12); assert.ok(!f.aiPlayer);
});
test('AI: which boxed one is the player', { skip: !HAS_AI }, async () => {
  let asked = 0; const ai = { c: { enabled: true, model: 'm' }, canSee: () => true, once: async (p, o) => { asked++; assert.ok(/PLAYER/.test(p) && o.image); return { pick: 2, sure: 0.8 }; } };
  const g = make(ai);
  assert.equal(g.canSeePlayer(), true);
  assert.deepEqual(await g.aiPlayer({ img: 'data:image/png;base64,AAAA', n: 3 }), { pick: 2, sure: 0.8 });
  assert.equal((await g.aiPlayer({ img: 'data:image/png;base64,AAAA', n: 3 })).busy, true, 'at most every 30 s');
  assert.equal(asked, 1);
  g.c.here.aiPlayer = false; assert.equal(g.canSeePlayer(), false);
  assert.equal((await g.aiPlayer({ img: 'nope', n: 3 })).pick, 0);
});

// ---------------------------------------------------------------- ⚔️ battles and menus
const ML = require('../public/js/map-locate.js');
const pic = (seed, w = 64, h = 48) => { const d = new Float32Array(w * h), fx = 0.05 + (seed % 7) * 0.07, fy = 0.31 - (seed % 5) * 0.06; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d[y * w + x] = 128 + 90 * Math.sin(x * fx + y * fy + seed); return { w, h, d }; };
test('page: a battle screen is learned when you come back to the same spot, and recognised next time', () => {
  const C = { awayCheck: ML.Client.prototype.awayCheck }, now0 = Date.now; let t = 1e9; Date.now = () => t;
  try {
    const found = () => ({ ok: true, cx: 500, cy: 400, size: { tw: 256, th: 224 } });
    const battle = ML.awayThumb(pic(3)), battle2 = ML.awayThumb(pic(3)), other = ML.awayThumb(pic(99));
    assert.ok(ML.awayLike(battle, battle2) > 0.99 && ML.awayLike(battle, other) < 0.82);
    C.awayCheck('m', found(), null, {});
    t += 3000; let r = { ok: false }; C.awayCheck('m', r, battle, {}); assert.ok(!r.away, 'not known yet');
    t += 20000; r = { ok: false }; C.awayCheck('m', r, battle, {});
    t += 3000; r = found(); C.awayCheck('m', r, null, {});
    assert.ok(r.awayLearn && r.awayLearn.length >= 1, 'learned when back at the same spot');
    t += 5000; r = { ok: false }; C.awayCheck('m', r, battle2, { away: r.awayLearn || [battle] }); assert.equal(r.away, true);
    r = { ok: false }; C.awayCheck('m', r, other, { away: [battle] }); assert.ok(r.away === undefined || r.away === true); // (still in the same run)
    t += 3000; C.awayCheck('m', found(), null, {}); t += 1000;
    r = { ok: false }; C.awayCheck('m', r, other, { away: [battle] }); assert.ok(!r.away, 'a different screen isn’t a battle');
    r = { ok: false }; C.awayCheck('m', r, other, { battle: true }); assert.equal(r.away, true, 'Rich Presence says battle');
    r = { ok: false }; C.awayCheck('m', r, battle, { away: [battle], awayOff: true }); assert.ok(!r.away, 'turned off');
  } finally { Date.now = now0; }
});
test('app: in a battle the pin stays where you were (not lost), and battle screens are kept per game', () => {
  const g = make();
  g.report({ map: 'http://x/s1.png', ok: true, conf: 0.9, x: 30, y: 40 });
  const st = ML.awayThumb(pic(3));
  g.report({ map: 'http://x/s1.png', ok: true, conf: 0.9, x: 30, y: 40, awayLearn: [st, [1, 2]] });
  assert.equal(g.awayFor().length, 1);
  const r = g.report({ map: 'http://x/s1.png', ok: false, conf: 0.1, away: true });
  assert.equal(r.away, true); const H = g.hereState(); assert.equal(H.x, 30); assert.equal(H.lost, false); assert.equal(H.away, true);
  g.report({ map: 'http://x/s1.png', ok: false, conf: 0.1 }); assert.equal(g.hereState().lost, true, 'not a battle: lost as before');
  g.c.here.battle = false; g.report({ map: 'http://x/s1.png', ok: false, conf: 0.1, away: true }); assert.equal(g.hereState().away, false);
  g.forgetLook(); assert.equal(g.awayFor(), null);
});
