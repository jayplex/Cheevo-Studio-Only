// A stand-in for retroachievements.org so the tracker can be tested offline.
//   node test/mock-ra.js            (port 4800)
//   RA_BASE_URL=http://127.0.0.1:4800 RA_MEDIA_URL=http://127.0.0.1:4800 node server.js
//   curl -X POST "http://127.0.0.1:4800/mock/unlock?ids=1003,1004"  unlock achievements now (hardcore)
//   ids 2001-2003 are the "Bonus" subset (v2); /mock/v2?fail=1 makes v2 fail to test the core-only fallback
'use strict';
const http = require('http');
const PORT = Number(process.env.MOCK_PORT) || 4800;
const types = ['progression', 'progression', 'progression', '', 'missable', '', 'win_condition', '', '', 'missable', '', ''];
const names = ['Landing Site', 'Morph Ball', 'Bombs Away', 'Speed Demon', 'No Hits on Kraid', 'Charge!', 'Mother Brain Defeated', 'Hundred Percent', 'Spore Spawn Down', 'Low% Escape', 'Shinespark', 'Professional Escape'];
const pts = [5, 5, 10, 10, 25, 5, 25, 50, 10, 50, 10, 25];
const now = () => new Date().toISOString().replace('T', ' ').slice(0, 19);
const game = {
  ID: 236, Title: 'Super Metroid', ConsoleID: 3, ConsoleName: 'SNES', GuideURL: process.env.MOCK_GUIDE_URL || 'https://github.com/RetroAchievements/guides/wiki/Super-Metroid-(SNES)', ImageIcon: '/Images/icon.png', ImageTitle: '/Images/title.png', ImageIngame: '/Images/ingame.png', ImageBoxArt: '/Images/box.png',
  Publisher: 'Nintendo', Developer: 'Nintendo R&D1, Intelligent Systems', Genre: 'Action-adventure', Released: 'March 19, 1994', NumDistinctPlayers: 10000,
  Achievements: {}
};
names.forEach((n, i) => {
  const id = 1000 + i;
  game.Achievements[id] = { ID: id, Title: n, Description: `Description of ${n.toLowerCase()} – do the thing.`, Points: pts[i], TrueRatio: pts[i] * 3, BadgeName: String(10000 + i), DisplayOrder: i, type: types[i] || null,
    NumAwarded: 5000, NumAwardedHardcore: [8000, 6000, 5000, 3000, 120, 4000, 2500, 900, 3500, 80, 2000, 210][i],
    DateEarned: i < 3 ? '2026-12-01 10:00:00' : undefined, DateEarnedHardcore: i < 3 ? '2026-12-01 10:00:00' : undefined };
});
// v2: one bonus set (9001) attached to the game, with its own achievements (2000-2003).
const bonus = [['Ridley Rush', 10], ['Crateria Speedrun', 25], ['Pacifist Maridia', 10], ['Item Collector', 5]].map(([t, p], i) => ({ id: 2000 + i, title: t, points: p, badge: 20000 + i }));
const bonusUnlocks = new Map([[2000, '2026-12-02T12:00:00Z']]);
let v2Fails = process.env.MOCK_V2_FAIL === '1';
let recent = []; // unlocks served by API_GetUserRecentAchievements
const user = { User: 'TestPlayer', UserPic: '/UserPic/TestPlayer.png', TotalPoints: 24682, TotalSoftcorePoints: 120, TotalTruePoints: 80704, RichPresenceMsg: 'Exploring Brinstar | 🔋 3 tanks | 99 missiles', Motto: 'Hardcore or bust' };
let calls = 0;

function badge(seed, locked) {
  const hue = (seed * 47) % 360;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="hsl(${hue},70%,${locked ? 25 : 45}%)"/><circle cx="32" cy="32" r="18" fill="hsl(${(hue + 180) % 360},90%,${locked ? 40 : 65}%)"/><text x="32" y="38" font-size="16" text-anchor="middle" fill="#fff" font-family="sans-serif">${seed % 100}</text></svg>`;
}

http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'), p = u.pathname, q = u.searchParams;
  const json = o => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (p.startsWith('/API/')) {
    calls++;
    if (!q.get('y')) { res.writeHead(401); return res.end('{}'); }
  }
  if (p === '/API/API_GetGameHashes.php') return json({ Results: [{ MD5: '21f3e98df4780ee1c667b84e57d88675', Name: 'Super Metroid (Japan, USA) (En,Ja)', Labels: ['nointro'] }] });
  if (p === '/API/API_GetUserRecentlyPlayedGames.php') return json([{ GameID: game.ID, ConsoleName: game.ConsoleName, Title: game.Title }]);
  if (p === '/mock/big') { // make the game a big set (n achievements) to test large lists
    const n = +(q.get('n') || 150);
    for (let i = names.length; i < n; i++) { const id = 1000 + i; game.Achievements[id] = { ID: id, Title: 'Extra ' + i, Description: 'Big set filler ' + i, Points: 5, TrueRatio: 15, BadgeName: String(10000 + i), DisplayOrder: i, NumAwarded: 100, NumAwardedHardcore: 50 + i, DateEarned: i % 3 === 0 ? '2026-12-01 10:00:00' : undefined, DateEarnedHardcore: i % 3 === 0 ? '2026-12-01 10:00:00' : undefined }; }
    return json({ count: Object.keys(game.Achievements).length });
  }
  if (p === '/mock/switch') { // pretend the player started another game (toggles between two)
    const second = game.ID === 236;
    Object.assign(game, second ? { ID: 237, Title: 'Pocket Quest DX', ConsoleName: 'Game Boy Color' } : { ID: 236, Title: 'Super Metroid', ConsoleName: 'SNES' });
    Object.values(game.Achievements).forEach((a, i) => { a.Title = (second ? 'Quest: ' : '') + names[i]; const e = second ? i % 2 === 0 : i < 3; a.DateEarned = a.DateEarnedHardcore = e ? '2026-12-01 10:00:00' : undefined; });
    return json({ id: game.ID, title: game.Title });
  }
  if (p === '/API/API_GetGameInfoAndUserProgress.php') return json(game);
  if (p === '/API/API_GetUserRecentAchievements.php') {
    const since = Date.now() - Number(q.get('m') || 60) * 60000;
    return json(recent.filter(r => Date.parse(r.Date.replace(' ', 'T') + 'Z') >= since));
  }
  if (p === '/API/API_GetUserProfile.php') return json(user);
  if (p === '/API/API_GetUserSummary.php') return json(Object.assign({ Rank: 1864, TotalRanked: 90000 }, user));
  if (p === '/mock/unlock') {
    const ids = (q.get('ids') || '').split(',').map(Number).filter(Boolean);
    for (const id of ids) {
      const b = bonus.find(x => x.id === id);
      if (b) {
        if (bonusUnlocks.has(id)) continue;
        const d = now(); bonusUnlocks.set(id, d.replace(' ', 'T') + 'Z'); user.TotalPoints += b.points;
        // v1 reports subset unlocks under the subset's own game.
        recent.push({ Date: d, HardcoreMode: 1, AchievementID: id, Title: b.title, Description: 'Bonus challenge', BadgeName: String(b.badge), Points: b.points, TrueRatio: b.points * 4, Type: null, GameTitle: game.Title + ' [Subset - Bonus]', GameID: 30236, ConsoleName: 'SNES', BadgeURL: `/Badge/${b.badge}.png` });
        continue;
      }
      const a = game.Achievements[id]; if (!a) continue;
      const d = now(); a.DateEarned = a.DateEarned || d; a.DateEarnedHardcore = a.DateEarnedHardcore || d;
      user.TotalPoints += a.Points; user.TotalTruePoints += a.TrueRatio;
      recent.push({ Date: d, HardcoreMode: 1, AchievementID: id, Title: a.Title, Description: a.Description, BadgeName: a.BadgeName, Points: a.Points, TrueRatio: a.TrueRatio, Type: a.type, GameTitle: game.Title, GameID: 236, ConsoleName: 'SNES', BadgeURL: `/Badge/${a.BadgeName}.png` });
    }
    return json({ ok: true, ids });
  }
  if (p === '/mock/calls') return json({ calls });
  if (p === '/mock/v2') { v2Fails = q.get('fail') === '1'; return json({ v2Fails }); }
  if (p.startsWith('/v2/')) {
    calls++;
    if (req.headers['x-api-key'] == null) { res.writeHead(401); return res.end('{}'); }
    if (v2Fails) { res.writeHead(503); return res.end('{}'); }
    const jsonapi = o => { res.writeHead(200, { 'Content-Type': 'application/vnd.api+json' }); res.end(JSON.stringify(o)); };
    if (p === '/v2/games/236') return jsonapi({ data: { type: 'games', id: '236' }, included: [
      { type: 'achievement-sets', id: '500', attributes: { title: null, badgeUrl: '/Images/icon.png', types: [{ gameId: 236, type: 'core' }] } },
      { type: 'achievement-sets', id: '9001', attributes: { title: 'Bonus', badgeUrl: '/Images/bonus.png', types: [{ gameId: 236, type: 'bonus' }, { gameId: 30236, type: 'core' }] } },
      { type: 'achievement-sets', id: '9002', attributes: { title: 'Speedrun Challenges', badgeUrl: '/Images/speed.png', types: [{ gameId: 236, type: 'specialty' }] } },
      { type: 'achievement-sets', id: '9003', attributes: { title: 'Randomizer', badgeUrl: '/Images/rando.png', types: [{ gameId: 236, type: 'bonus' }] } }
    ] });
    if (p === '/v2/achievements') {
      const core = Object.values(game.Achievements).map(a => ({ type: 'achievements', id: String(a.ID), attributes: { title: a.Title, points: a.Points }, relationships: { achievementSet: { data: { type: 'achievement-sets', id: '500' } } } }));
      const sub = bonus.map((b, i) => ({ type: 'achievements', id: String(b.id), attributes: { title: b.title, description: 'Bonus challenge: ' + b.title.toLowerCase(), points: b.points, pointsWeighted: b.points * 4, badgeUrl: `/Badge/${b.badge}.png`, orderColumn: i }, relationships: { achievementSet: { data: { type: 'achievement-sets', id: '9001' } } } }));
      // Two more small sets so overlays can be tested with several bonus sets.
      const extra = [[9002, 3000, 'Sub-minute'], [9002, 3001, 'No Saves'], [9003, 3100, 'Seed Cleared'], [9003, 3101, 'Rando Master']].map(([set, id, t], i) => ({ type: 'achievements', id: String(id), attributes: { title: t, description: t, points: 10, pointsWeighted: 30, badgeUrl: `/Badge/${30000 + i}.png`, orderColumn: i }, relationships: { achievementSet: { data: { type: 'achievement-sets', id: String(set) } } } }));
      return jsonapi({ data: core.concat(sub, extra), meta: { page: { lastPage: 1 } } });
    }
    if (p === '/v2/users/TestPlayer/player-achievements') {
      if (q.get('filter[achievementSetId]') !== '9001') return jsonapi({ data: [], meta: { page: { lastPage: 1 } } });
      return jsonapi({ data: [...bonusUnlocks].map(([id, at]) => ({ type: 'player-achievements', id: 'pa' + id, attributes: { unlockedAt: at, unlockedHardcoreAt: at }, relationships: { achievement: { data: { type: 'achievements', id: String(id) } } } })), meta: { page: { lastPage: 1 } } });
    }
    res.writeHead(404); return res.end('{}');
  }
  const b = /\/Badge\/(\d+)(_lock)?\.png/.exec(p);
  if (b) { res.writeHead(200, { 'Content-Type': 'image/svg+xml' }); return res.end(badge(Number(b[1]), !!b[2])); }
  if (p.startsWith('/Images/') || p.startsWith('/UserPic/')) { res.writeHead(200, { 'Content-Type': 'image/svg+xml' }); return res.end(badge(p.length * 7)); }
  res.writeHead(404); res.end();
}).listen(PORT, '127.0.0.1', () => console.log('mock RA on ' + PORT));
