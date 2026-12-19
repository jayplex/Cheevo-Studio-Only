// 📚 Which of my games have maps? (a mixin for guide.js's Guide). Goes through every game in the linked LaunchBox library,
// finds it in RetroAchievements' game list for its console (the name the map search really uses while you play), and
// runs the same VGMaps search as Map & guide. One RetroAchievements call and one VGMaps page per console (both cached).
// The result is kept in library-maps.json next to config.json (and shown in Map & guide → 📚).
'use strict';
const fs = require('fs');
const path = require('path');
const { CONSOLES, normTitle } = require('./launchbox.js');

// A LaunchBox title ↔ a RetroAchievements title (“Legend of Zelda, The: Link's Awakening DX”, “A | B”, ~Hack~ tags…)
const SUBTAG = /~(hack|homebrew|demo|prototype|unlicensed|test kit|z)~/i;
function raKeys(t) { // all the ways a RetroAchievements title can be written
  const out = new Set();
  for (let p of String(t || '').split('|')) {
    p = p.trim().replace(/^(.*?), (The|A|An)(?=:| -|$)/i, '$2 $1'); // “Legend of Zelda, The: …” → “The Legend of Zelda: …”
    const n = normTitle(p); if (n) { out.add(n); out.add(n.replace(/ /g, '')); }
  }
  return out;
}
const lbKeys = t => { const n = normTitle(String(t || '').replace(/^(.*?), (The|A|An)(?=:| -|$)/i, '$2 $1')); return n ? [n, n.replace(/ /g, '')] : []; };
// The RetroAchievements game for a LaunchBox game: same name first, then the closest one (shared words), else null.
function pickRa(list, title, also) {
  for (const t of [title].concat(also || [])) { const r = pickOne(list, t); if (r && r.score >= 100) return r; }
  return pickOne(list, title);
}
function pickOne(list, title) {
  const want = lbKeys(title); if (!want.length) return null;
  let best = null, bs = 0;
  const words = new Set(want[0].split(' '));
  for (const g of list) {
    if (SUBTAG.test(g.Title)) continue; // hacks / homebrew / subsets aren't the game itself
    const ks = g.keys || (g.keys = raKeys(g.Title));
    let s = want.some(k => ks.has(k)) ? 100 : 0;
    if (!s) for (const k of ks) { if (k.includes(' ')) { const w = k.split(' '), n = w.filter(x => words.has(x)).length, d = 2 * n / (w.length + words.size); if (d >= .8) s = Math.max(s, Math.round(d * 90)); } }
    if (s > bs) { bs = s; best = g; }
  }
  return best ? { game: best, score: bs } : null;
}

module.exports = function (Guide) {
  const P = Guide.prototype;
  Guide.pickRa = pickRa;
  P.libFile = function () { return path.join(this.o.root || '.', 'library-maps.json'); };
  P.libState = function () {
    if (!this.lib) { try { this.lib = JSON.parse(fs.readFileSync(this.libFile(), 'utf8')); this.lib.running = false; } catch (e) { this.lib = null; } }
    const L = this.lib; if (!L) return { none: true };
    const rows = L.rows || [], withMaps = rows.filter(r => r.maps > 0).length;
    return { running: !!L.running, at: L.at, done: L.done || 0, total: L.total || 0, error: L.error || '', withMaps, without: rows.length - withMaps, rows };
  };
  // Go through the whole library (or one platform). Runs in the background; libState() shows the progress.
  P.libCheck = async function (only) {
    if (this.lib && this.lib.running) return this.libState();
    let lb = this.o.lb && this.o.lb(); const raCall = this.o.ra;
    if (!lb || !lb.ready) { // the LaunchBox link is off: just read its game list for this (artwork stays off)
      const { LaunchBox } = require('./launchbox.js'); lb = new LaunchBox(); try { lb.scan(((this.o.getConfig() || {}).launchbox || {}).dir || ''); } catch (e) { /* below */ }
    }
    if (!lb.ready || !lb.games || !lb.games.length) throw new Error((lb && lb.error) || 'No LaunchBox library found — set its folder in Setup → LaunchBox.');
    if (!raCall) throw new Error('RetroAchievements isn’t set up.');
    const byConsole = new Map(); // RetroAchievements console ID → the LaunchBox games on it
    const idOf = p => { p = String(p || '').toLowerCase(); for (const [id, names] of Object.entries(CONSOLES)) if (names.some(n => n.toLowerCase() === p)) return +id; return 0; };
    const games = lb.games.filter(g => !g.hidden && (!only || g.platform === only));
    const rows = [], skipped = [];
    for (const g of games) { const id = idOf(g.platform); if (!id) { skipped.push(g); continue; } if (!byConsole.has(id)) byConsole.set(id, []); byConsole.get(id).push(g); }
    for (const g of skipped) rows.push({ platform: g.platform, title: g.title, ra: '', raId: 0, console: '', maps: 0, labels: [], note: 'not a RetroAchievements console' });
    this.lib = { running: true, at: Date.now(), done: skipped.length, total: games.length, rows, error: '' };
    const save = () => { try { fs.writeFileSync(this.libFile(), JSON.stringify(Object.assign({}, this.lib, { running: false }), null, 1)); } catch (e) { /* read-only folder */ } };
    (async () => {
      try {
        for (const [cid, list] of byConsole) {
          let ras = []; try { ras = await raCall('API_GetGameList', { i: cid }); } catch (e) { /* RetroAchievements busy: names from LaunchBox */ }
          if (!Array.isArray(ras)) ras = [];
          const cname = (ras[0] && ras[0].ConsoleName) || (CONSOLES[cid] || [''])[0];
          for (const g of list) {
            const rom = String(g.rom || '').split(/[\\/]/).pop().replace(/\.[^.]+$/, ''), m = pickRa(ras, g.title, (g.alts || []).concat(rom ? [rom] : [])), title = m && m.score >= 80 ? m.game.Title : g.title;
            let maps = [], note = '';
            try { maps = await this.vgMaps({ title, console: cname, names: (this.c.vgName || {})[m && m.score >= 80 ? m.game.ID : 0] }); } catch (e) { note = e.message; } // the same search as while playing (exact names first)
            rows.push({ platform: g.platform, title: g.title, ra: m && m.score >= 80 ? m.game.Title : '', raId: m && m.score >= 80 ? m.game.ID : 0, console: cname, maps: maps.length, labels: maps.slice(0, 6).map(x => x.label), folder: maps[0] ? maps[0].url.split('/Atlas/')[1].split('/')[0] : '', note });
            this.lib.done++;
            if (this.lib.done % 10 === 0 && this.o.broadcast) this.o.broadcast('maplib', { done: this.lib.done, total: this.lib.total });
          }
          save();
        }
      } catch (e) { this.lib.error = e.message; }
      this.lib.running = false; this.lib.at = Date.now(); save();
      this.note(`📚 Library check: ${this.libState().withMaps} of ${rows.length} games have VGMaps maps`);
      this.o.broadcast && this.o.broadcast('maplib', { done: this.lib.done, total: this.lib.total, finished: true });
    })();
    return this.libState();
  };
};
