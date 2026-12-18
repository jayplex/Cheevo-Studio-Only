// 💀🏆 Deaths & unlocks on the map (map-heat.js): recording at the 📍 spot, the cap, "this stream" filtering, the unlock
// hook — and end to end (tracker edition: no chat / AI death watch; deaths are marked by hand) in the app (the server hooks, plus a Playwright check that the
// badges and the heat layer sit on the right spots of the overlay: map_heat_browser.py; skipped without Playwright).
const test = require('node:test');
const assert = require('node:assert');
const { spawn, spawnSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const Guide = require('../guide.js');

const MAP = { label: 'Knight Man', url: '/media/knight.png', source: 'Yours' };
function make(extra) {
  const cfg = Object.assign({}, extra || {});
  const game = { id: 448, title: 'Mega Man 6', console: 'NES/Famicom', achievements: [{ id: 7, title: 'Knight Fall', description: 'Beat Knight Man', badge: '/Badge/7.png' }] };
  const events = [], replies = [];
  const g = new Guide({ root: os.tmpdir(), getConfig: () => cfg, state: () => ({ game }), broadcast: (e, d) => events.push([e, d]), focus: () => null, save() {} });
  let sid = 'stream-1'; g.heatSession = () => sid;
  g.show(MAP, { stay: true });
  return { g, cfg, game, events, replies, setSid: s => { sid = s; } };
}
const found = (g, x, y, extra) => g.report(Object.assign({ map: MAP.url, ok: true, x, y, conf: 0.95, rect: { x: x - 5, y: y - 5, w: 10, h: 10 } }, extra || {}));

test('a death is marked at the 📍 spot — only while the spot is known (found in the last 30 s)', () => {
  const { g, cfg } = make();
  assert.equal(g.markDeath().why, 'no spot'); // nothing found yet
  found(g, 40, 60);
  const r = g.markDeath();
  assert.ok(r.ok); assert.equal(r.deaths, 1); assert.equal(r.deathsNow, 1);
  const m = cfg.mapGuide.heatData[448][MAP.url].marks[0];
  assert.deepEqual([m.k, m.x, m.y, m.s, m.w], ['death', 40, 60, 'stream-1', 10]);
  assert.equal(cfg.mapGuide.heatData[448][MAP.url].label, 'Knight Man');
  g.report({ map: MAP.url, ok: false, conf: 0.1 }); // lost — still the last spot for up to 30 s
  assert.ok(g.markDeath().ok);
  g.heatGood.at -= 31000; // lost for more than 30 s
  assert.equal(g.markDeath().why, 'no spot');
  cfg.mapGuide.heat.lostSec = 60; assert.ok(g.markDeath().ok); // the limit is a setting
  assert.ok(g.markDeath({ at: { x: 12, y: 34 } }).ok); // placed by hand: no spot needed
  g.heatGood = null; assert.equal(g.markDeath().why, 'no spot');
  // another map on screen: its own marks, and the old spot doesn't count there
  found(g, 40, 60); g.show({ label: 'Plant Man', url: '/media/plant.png' }, { stay: true });
  assert.equal(g.markDeath().why, 'no spot');
  cfg.mapGuide.heat.enabled = false; assert.equal(g.markDeath().why, 'off');
});

test('the newest marks are kept (500 per map by default), oldest out', () => {
  const { g, cfg } = make();
  found(g, 50, 50);
  for (let i = 0; i < 505; i++) g.markDeath();
  const L = cfg.mapGuide.heatData[448][MAP.url].marks;
  assert.equal(L.length, 500);
  cfg.mapGuide.heat.max = 10; g.markDeath({ at: { x: 1, y: 2 } });
  assert.equal(L.length, 10); assert.deepEqual([L[9].x, L[9].y], [1, 2]); // the last one stays
});

test('deaths shown: this stream / all time / off; stats name the hotspot', () => {
  const { g, cfg, setSid } = make();
  found(g, 20, 20); g.markDeath(); g.markDeath();
  setSid('stream-2'); found(g, 80, 70); g.markDeath(); g.markDeath(); g.markDeath();
  let v = g.state().heat;
  assert.equal(v.deaths.length, 3); assert.ok(v.deaths.every(d => d[0] === 80 && d[1] === 70)); // this stream only (default)
  assert.equal(v.stats.deaths, 5); assert.equal(v.stats.deathsNow, 3);
  assert.equal(v.stats.near, 'the bottom right of the map');
  g.pins([{ x: 78, y: 72, kind: 'danger', label: 'the boss door' }]); // a labelled pin close by names the place
  assert.equal(g.state().heat.stats.near, 'the boss door');
  cfg.mapGuide.heat.deaths = 'all'; v = g.state().heat; assert.equal(v.deaths.length, 5);
  cfg.mapGuide.heat.deaths = 'off'; v = g.state().heat; assert.equal(v.deaths.length, 0); assert.equal(v.stats.deaths, 5);
  // the overlay never gets the stored marks in its settings
  assert.equal(g.state().settings.heatData, undefined);
});

test('the area the AI named wins over pins for "most near"', () => {
  const { g } = make();
  found(g, 30, 30); g.s.here.area = 'Spike pit'; g.markDeath(); g.markDeath();
  g.pins([{ x: 30, y: 31, kind: 'note', label: 'start' }]);
  assert.equal(g.state().heat.stats.near, 'Spike pit');
});

test('unlock hook: a 🏆 mark with the achievement for each unlocked achievement', () => {
  const { g, cfg, events } = make();
  const before = events.length;
  assert.deepEqual(g.onUnlocks([{ kind: 'achievement', achievement: { id: 7, title: 'Knight Fall', badge: '/Badge/7.png' } }]).map(r => r.why), ['no spot']);
  assert.equal(events.length, before); // nothing marked: nothing sent
  found(g, 66, 33);
  const n = events.length;
  const r = g.onUnlocks([{ kind: 'achievement', achievement: { id: 7, title: 'Knight Fall', badge: '/Badge/7.png' } }, { kind: 'achievement', achievement: { id: 8, title: 'Second', badge: '' } }, { kind: 'mastery' }]);
  assert.equal(r.length, 2); assert.ok(r.every(x => x.ok));
  assert.equal(events.length, n + 1); // one update for the batch
  const L = cfg.mapGuide.heatData[448][MAP.url].marks;
  assert.deepEqual(L.map(m => [m.k, m.id, m.title, m.x, m.y]), [['unlock', 7, 'Knight Fall', 66, 33], ['unlock', 8, 'Second', 66, 33]]);
  const v = g.state().heat;
  assert.equal(v.unlocks.length, 2); assert.equal(v.unlocks[0].badge, '/Badge/7.png'); assert.equal(v.stats.unlocks, 2);
  cfg.mapGuide.heat.unlocks = false; assert.equal(g.state().heat.unlocks.length, 0);
});

// ---------------------------------------------------------------- end to end
const ROOT = path.join(__dirname, '..');
const APP = +process.env.HEAT_APP_PORT || 4986, RA = +process.env.HEAT_RA_PORT || 4981, OBS = +process.env.HEAT_OBS_PORT || 4985;
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const canBrowse = spawnSync('python3', ['-c', 'import playwright'], { stdio: 'ignore' }).status === 0 && fs.existsSync(CHROME);
const kids = []; let dir = '';
const start = (file, env, cwd) => { const k = spawn(process.execPath, [file], { cwd, env: Object.assign({}, process.env, env), stdio: ['ignore', 'pipe', 'pipe'] }); let log = ''; k.stdout.on('data', d => { log += d; }); k.stderr.on('data', d => { log += d; }); k.log = () => log; kids.push(k); return k; };
const up = async u => { for (let i = 0; i < 100; i++) { try { await fetch(u); return; } catch (e) { await new Promise(r => setTimeout(r, 100)); } } throw new Error('not up: ' + u); };
const api = async (p, b) => (await fetch(`http://127.0.0.1:${APP}${p}`, b === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json();
test.after(() => { kids.forEach(k => k.kill()); if (dir) fs.rmSync(dir, { recursive: true, force: true }); });

test('in the app: Stream Deck death, an unlock from RetroAchievements, kept out of the page config; overlay drawing', { timeout: 120000 }, async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-heat-'));
  for (const f of fs.readdirSync(ROOT)) if (/\.js$|^package\.json$/.test(f)) fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
  fs.symlinkSync(path.join(ROOT, 'public'), path.join(dir, 'public'), 'junction'); fs.mkdirSync(path.join(dir, 'media'));
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ username: 'TestPlayer', apiKey: 'x', pollSeconds: 10, mapGuide: { autoPan: false } }));
  start(path.join(__dirname, 'mock-ra.js'), { MOCK_PORT: RA }); start(path.join(__dirname, 'mock-obs.js'), { OBS_WS: OBS });
  await up(`http://127.0.0.1:${RA}/mock/calls`); await up(`http://127.0.0.1:${OBS}/mock/state`);
  const srv = start(path.join(dir, 'server.js'), { PORT: APP, CHEEVO_UPDATE_DELAY_MS: 99999999, RA_BASE_URL: `http://127.0.0.1:${RA}`, RA_MEDIA_URL: `http://127.0.0.1:${RA}`, VGMAPS_URL: `http://127.0.0.1:${RA}/vg` }, dir);
  try {
    await up(`http://127.0.0.1:${APP}/api/config`);
    let st; for (let i = 0; i < 100; i++) { st = await api('/api/map'); if (st.game) break; await new Promise(r => setTimeout(r, 200)); }
    assert.ok(st.game, 'tracking the mock game');
    const url = `http://127.0.0.1:${OBS}/map.png`;
    await api('/api/map/open', { url, label: 'Knight Man' });
    assert.match((await api('/api/map/death')).error, /don’t know where you are/);
    await api('/api/map/here', { map: url, ok: true, x: 25, y: 30, conf: 0.95, rect: { x: 20, y: 25, w: 10, h: 10 } });
    const d = await api('/api/map/death'); assert.ok(d.ok, JSON.stringify(d)); // GET, like a Stream Deck button
    await api('/api/map/death', {}); // POST too
    await api('/api/map/here', { map: url, ok: true, x: 70, y: 60, conf: 0.95, rect: { x: 65, y: 55, w: 10, h: 10 } });
    await fetch(`http://127.0.0.1:${RA}/mock/unlock?ids=1004`, { method: 'POST' });
    let v; for (let i = 0; i < 180; i++) { await api('/api/map/here', { map: url, ok: true, x: 70, y: 60, conf: 0.95, rect: { x: 65, y: 55, w: 10, h: 10 } }); v = (await api('/api/map')).heat; if (v.unlocks.length) break; await new Promise(r => setTimeout(r, 250)); }
    assert.equal(v.unlocks.length, 1, 'the unlock came through emitAlerts (checked every 30 s here)'); assert.equal(v.unlocks[0].title, 'No Hits on Kraid'); assert.deepEqual([v.unlocks[0].x, v.unlocks[0].y], [70, 60]);
    assert.match(v.unlocks[0].badge, /Badge\/10004/);
    assert.deepEqual(v.deaths, [[25, 30, 10], [25, 30, 10]]);
    const pc = await api('/api/config'); assert.equal(pc.mapGuide.heatData, undefined); assert.equal(pc.mapGuide.heat.deaths, 'stream');
    await api('/api/config', { mapGuide: { heatData: {}, heat: { opacity: 0.8 } } }); // the settings form can't wipe the marks
    v = (await api('/api/map')).heat; assert.equal(v.deaths.length, 2);
    if (canBrowse) {
      const r = spawnSync('python3', [path.join(__dirname, 'map_heat_browser.py')], { env: Object.assign({}, process.env, { HEAT_SHOTS: process.env.HEAT_SHOTS || '', APP_URL: `http://127.0.0.1:${APP}`, MAP_URL: url, CHROME }), encoding: 'utf8', timeout: 90000 });
      assert.equal(r.status, 0, (r.stdout || '') + (r.stderr || '') + '\n--- app log ---\n' + srv.log().slice(-3000));
      assert.match(r.stdout, /passed/);
    }
    const c = await api('/api/map/heat-clear', {}); assert.equal(c.cleared, canBrowse ? 4 : 3); // the browser check adds a death
    assert.equal((await api('/api/map')).heat.stats.deaths, 0);
  } catch (e) { e.message += '\n--- app log ---\n' + srv.log().slice(-3000); throw e; }
});
