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
