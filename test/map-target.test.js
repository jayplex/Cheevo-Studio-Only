// 🎯 Target pin · ➰ the way there · ⚠️ missable alarm (map-target.js, public/js/map-target-ui.js) — tracker edition.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
process.env.VGMAPS_URL = 'http://127.0.0.1:9/vg'; // nothing there: following Rich Presence finds no maps (fast)
const Guide = require('../guide.js');

let dir;
test.before(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mtarget-trk-')); });
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

const MEGAMAN = () => ({ id: 600, title: 'Mega Man 6', console: 'NES/Famicom',
  achievements: [{ id: 20, title: 'Knight Lifer', description: 'Collect the 1-Up in Knight Man’s stage', type: 'missable' }, { id: 21, title: 'Bubble Trouble', description: 'Pop every bubble in the stage', type: 'missable' },
    { id: 22, title: 'Hidden Pearl', description: 'Find the underwater pearl', type: 'missable' }, { id: 23, title: 'Knight Flawless', description: 'Beat Knight Man without taking damage', type: '' },
    { id: 24, title: 'Knight Done', description: 'Get the 1-Up in Knight Man’s stage', type: 'missable', earned: true }, { id: 25, title: 'Tomahawk', description: 'Beat Tomahawk Man', type: '' }] });
function make(o) {
  o = o || {};
  const cfg = o.cfg || {}, game = o.game || MEGAMAN(), events = [], user = { richPresence: '' };
  let focus = o.focus === undefined ? game.achievements[0] : o.focus, saves = 0;
  const g = new Guide({ root: dir, getConfig: () => cfg, state: () => ({ game, user }), broadcast: (e, d) => events.push([e, d]), focus: () => focus, save() { saves++; } });
  g.missDelay = 5;
  return { g, cfg, game, events, setFocus: a => { focus = a; }, saves: () => saves };
}
const wait = ms => new Promise(r => setTimeout(r, ms));
const lastMap = events => { for (let i = events.length - 1; i >= 0; i--) if (events[i][0] === 'map') return events[i][1]; return null; };
const MAP = { label: 'Knight Man', url: 'https://example.com/MegaMan6-KnightMan.png', source: 'Yours' };

test('🎯 placed by a click, kept per game + map + achievement, comes back for the Focus achievement; clear / forget', () => {
  const { g, cfg, events, setFocus, game } = make({ cfg: { mapGuide: { follow: false } } });
  assert.throws(() => g.setTarget(10, 10), /Show a map first/);
  g.show(MAP);
  const pin = g.setTarget(62.44, 41); // the Focus achievement by default
  assert.deepEqual([pin.id, pin.x, pin.y, pin.by, pin.label, pin.unsure], [20, 62.4, 41, 'you', 'Knight Lifer', false]);
  assert.equal(lastMap(events).target.id, 20);
  assert.equal(cfg.mapGuide.targets[600][MAP.url][20].x, 62.4);
  assert.equal(g.state().settings.targets, undefined); // per-game data stays on the server
  g.setTarget(10, 90, 22); assert.equal(g.state().target.id, 22); // another achievement, picked in the app
  g.clearTarget(); assert.equal(g.state().target.id, 20); // cleared: back to the Focus achievement's pin
  g.clearTarget(); assert.equal(g.state().target, null);
  setFocus(game.achievements[2]); assert.equal(g.state().target.id, 22); // a new Focus achievement with a saved pin
  g.show({ label: 'Other', url: 'https://example.com/other.png' }); assert.equal(g.state().target, null); // not on this map
  g.show(MAP); g.forgetTarget(); assert.equal(cfg.mapGuide.targets[600][MAP.url][22], undefined); assert.ok(cfg.mapGuide.targets[600][MAP.url][20]);
  g.tc().enabled = false; setFocus(game.achievements[0]); g.tgt = null; assert.equal(g.state().target, null);
});

test('⚠️ missable alarm: the place named in Rich Presence → the card once per place; challenges when asked', async () => {
  const { g, events } = make({ focus: null, cfg: { mapGuide: { follow: false } } });
  await g.onPresence('In Knight Man’s stage');
  for (let i = 0; i < 50 && !g.missAlarm; i++) await wait(20);
  assert.deepEqual(g.missAlarm.items.map(i => i.title), ['Knight Lifer']); // not the earned one, not the challenge
  assert.equal(lastMap(events).missAlarm.items[0].title, 'Knight Lifer'); assert.equal(lastMap(events).missAlarm.pos, 'map');
  g.missAlarm = null;
  await g.onPresence('In Knight Man’s stage, 2 lives'); await wait(60); assert.equal(g.missAlarm, null); // same place
  await g.onPresence('Stage select'); await wait(60);
  await g.onPresence('In Knight Man’s stage'); await wait(60); assert.equal(g.missAlarm, null); // once per place per session
  await g.onPresence('Bubble Man’s stage'); for (let i = 0; i < 50 && !g.missAlarm; i++) await wait(20);
  assert.deepEqual(g.missAlarm.items.map(i => i.title), ['Bubble Trouble']); // the words only (no AI in this edition)
  g.missAlarm = null; g.tc().missChallenge = true; await g.targetApi('target-miss-reset');
  await g.onPresence('In Knight Man’s stage'); for (let i = 0; i < 50 && !g.missAlarm; i++) await wait(20);
  assert.deepEqual(g.missAlarm.items.map(i => i.title).sort(), ['Knight Flawless', 'Knight Lifer']);
  assert.equal(g.missAlarm.items.find(i => i.title === 'Knight Flawless').challenge, true);
  assert.equal((await g.targetApi('target-miss-test')).alarm.place, 'Test');
  await assert.rejects(g.targetApi('target-find', {}), /Unknown target action/); // no AI here
});

test('⚠️ a new map is a new place; the guide text counts; words most achievements share don’t; off = nothing', async () => {
  const game = MEGAMAN(); game.achievements.push(...[1, 2, 3, 4, 5].map(i => ({ id: 90 + i, title: 'Rock ' + i, description: 'Rock clears stage ' + i, type: '' })));
  game.achievements.push({ id: 30, title: 'Secret Shop', description: 'Buy the thing', type: 'missable' });
  const { g } = make({ game, focus: null, cfg: { mapGuide: { follow: false } } });
  g.guideFor = async a => a.id === 30 ? 'The shop is hidden behind the waterfall in Plant Man’s stage.' : '';
  g.show({ label: 'Rock Knight', url: 'https://example.com/k.png', source: 'Yours' }); // “rock” is in most achievements: only “knight” counts
  for (let i = 0; i < 50 && !g.missAlarm; i++) await wait(20);
  assert.deepEqual(g.missAlarm.items.map(i => i.title), ['Knight Lifer']); assert.match(g.missAlarm.place, /Rock Knight/);
  g.missAlarm = null; g.show({ label: 'Plant Man', url: 'https://example.com/p.png', source: 'Yours' });
  for (let i = 0; i < 50 && !g.missAlarm; i++) await wait(20);
  assert.deepEqual(g.missAlarm.items.map(i => i.title), ['Secret Shop']); // named in its guide text
  const { g: g2 } = make({ cfg: { mapGuide: { follow: false, target: { miss: false } } } });
  await g2.onPresence('In Knight Man’s stage'); await wait(60); assert.equal(g2.missAlarm, undefined);
});

test('challenge rule (copied from the main app) and direction helper', () => {
  assert.equal(Guide.isChallenge({ title: 'Untouchable', description: 'Beat the boss without taking damage' }), true);
  assert.equal(Guide.isChallenge({ title: 'Boss', description: 'Beat the boss' }), false);
  assert.equal(Guide.direction({ x: 10, y: 80 }, { x: 60, y: 40 }).arrows, '→ right, ↑ up');
  assert.equal(Guide.TARGET_DEFAULTS.missAi, undefined);
});

test('⚠️ “Only warn about”: no-damage bosses, secret items, power-ups — whether labelled missable or not', async () => {
  const Guide = require('../guide.js'), k = (title, description, C) => Guide.missKind({ title, description }, C || {});
  assert.ok(k('Knight Flawless', 'Beat Knight Man without taking damage')); assert.ok(k('Untouchable', 'Defeat the Twin Dragons without getting hit'));
  assert.ok(k('Perfect Guardian', 'Defeat Guardian with no damage')); assert.ok(!k('Speedy', 'Finish the stage without taking damage')); // no boss in it
  assert.ok(k('Secret Path', 'Find the secret room in Wood Man’s stage')); assert.ok(k('Hidden Pearl', 'Obtain the hidden pearl'));
  assert.ok(k('Tank Up', 'Get the energy tank in Maridia')); assert.ok(k('Powered', 'Collect the power-up in stage 2')); assert.ok(k('Hearty', 'Find a Piece of Heart'));
  assert.ok(!k('Knight Lifer', 'Collect the 1-Up in Knight Man’s stage')); assert.ok(!k('Tomahawk', 'Beat Tomahawk Man'));
  assert.ok(!k('Knight Flawless', 'Beat Knight Man without taking damage', { missBoss: false }), 'a kind can be switched off');
  const game = MEGAMAN(); game.achievements.push({ id: 26, title: 'Knight Secret', description: 'Find the secret room in Knight Man’s stage', type: '' }, { id: 27, title: 'Knight Tank', description: 'Get the energy tank in Knight Man’s stage', type: '' });
  const { g } = make({ game, focus: null }); g.tc().missOnly = true; g.tc().missAi = false;
  await g.onPresence('In Knight Man’s stage'); for (let i = 0; i < 50 && !g.missAlarm; i++) await wait(20);
  assert.deepEqual(g.missAlarm.items.map(i => i.title).sort(), ['Knight Flawless', 'Knight Secret', 'Knight Tank']); // not the plain 1-Up missable
  g.missAlarm = null; g.tc().missSecret = false; g.tc().missPower = false; await g.targetApi('target-miss-reset'); await g.onPresence('Stage select'); await wait(60);
  await g.onPresence('In Knight Man’s stage'); for (let i = 0; i < 50 && !g.missAlarm; i++) await wait(20);
  assert.deepEqual(g.missAlarm.items.map(i => i.title), ['Knight Flawless']);
});
