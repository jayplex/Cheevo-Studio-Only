#!/usr/bin/env node
// Cheevo Studio (tracker edition) — RetroAchievements tracker + OBS overlays with customizable achievement alerts.
// Zero dependencies: Node 18+ (uses built-in fetch).
'use strict';

const http = require('http');
const { pipeline } = require('stream');
const POLL_SECONDS = 30; // RetroAchievements is checked every 30 seconds — fixed in this edition
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
// ---------------------------------------------------------------- background mode
// launcher.js (what start.bat runs) starts the app as a hidden background process with CHEEVO_BACKGROUND set.
// After an update, a background copy starts its replacement the same way. Messages go to cheevo-studio.log.
const LOG_FILE = path.join(__dirname, 'cheevo-studio.log');
function spawnBackground(extraEnv) {
  const out = fs.openSync(LOG_FILE, extraEnv && extraEnv.CHEEVO_RESTART ? 'a' : 'w');
  const child = spawn(process.execPath, [__filename], {
    cwd: __dirname, detached: true, windowsHide: true, stdio: ['ignore', out, out],
    env: Object.assign({}, process.env, { CHEEVO_BACKGROUND: '1' }, extraEnv || {})
  });
  child.unref();
  return child;
}
// (Starting in the background is done by launcher.js, which start.bat runs.)

const Defaults = require('./public/js/defaults.js');
const { Updater } = require('./updater.js');
const keyReveal = require('./key-reveal.js');
const AppWindow = require('./app-window.js');
const { LaunchBox, TYPES: LB_TYPES } = require('./launchbox.js');

const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
const MEDIA = path.join(ROOT, 'media');
const { BackupMedia, mediaFiles, mediaSize } = require('./backup-media'); // 💾 backups that include the media folder
const backupMedia = new BackupMedia({ mediaDir: MEDIA, backupsDir: path.join(ROOT, 'backups'), extraFiles: [path.join(ROOT, 'library-maps.json')] });
const LABELS = path.join(ROOT, 'stream-labels');
const CONFIG_FILE = process.env.CHEEVO_CONFIG || path.join(ROOT, 'config.json');
const PORT = Number(process.env.PORT) || 4747;
const HOST = process.env.HOST || '127.0.0.1';
// For tests: point at a mock server instead of retroachievements.org.
const RA_URL = (process.env.RA_BASE_URL || 'https://retroachievements.org').replace(/\/$/, '');
// v2 (JSON:API) is the only API that knows about achievement sets (bonus / specialty / exclusive subsets).
const RA_V2_URL = (process.env.RA_V2_URL || (process.env.RA_BASE_URL ? process.env.RA_BASE_URL.replace(/\/$/, '') + '/v2' : 'https://api.retroachievements.org/v2')).replace(/\/$/, '');
const RA_MEDIA = (process.env.RA_MEDIA_URL || 'https://media.retroachievements.org').replace(/\/$/, '');

for (const d of [MEDIA, LABELS]) fs.mkdirSync(d, { recursive: true });

// ---------------------------------------------------------------- config
function loadConfig() {
  const cfg = Defaults.config();
  try {
    const saved = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    // Styles are a list the user owns: take it whole, but fill each style's missing fields from the base.
    const styles = saved.alerts && Array.isArray(saved.alerts.styles) ? saved.alerts.styles.map(s => {
      const st = Defaults.makeStyle(s);
      // The card delay used to live on the custom animation only; it is now one setting for every alert.
      if (!st.animation.delayMs && st.media.url && st.media.contentInMs) { st.animation.delayMs = st.media.contentInMs; st.media.contentInMs = 0; }
      return st;
    }) : null;
    Defaults.merge(cfg, saved);
    if (styles) cfg.alerts.styles = styles;
    addNewPresets(cfg, saved);
    // Overlays added in an update start from your ⚙ All overlays look, not the plain defaults.
    if (saved.overlayAll && saved.overlays) for (const k of Object.keys(cfg.overlays)) if (!saved.overlays[k]) for (const p of Object.keys(Defaults.commonOverlay)) if (saved.overlayAll[p] !== undefined && !['background', 'transparent'].includes(p)) cfg.overlays[k][p] = JSON.parse(JSON.stringify(saved.overlayAll[p]));
    // A config.json copied from the full Cheevo Studio: drop the settings (and sign-ins) of features this edition doesn't have.
    for (const k of ['twitch', 'chat', 'bot', 'extras']) delete cfg[k];
    const known = Defaults.overlayDefaults();
    for (const k of Object.keys(cfg.overlays || {})) if (!known[k]) delete cfg.overlays[k];
  } catch (e) {
    if (e.code !== 'ENOENT') console.error('config.json unreadable, using defaults:', e.message);
  }
  return cfg;
}
// Built-in alert styles that arrive with an update are added to saved style lists once — never over a style you
// already have for the same job, and never again after you delete it.
function addNewPresets(cfg, saved) {
  const done = saved.alerts && Array.isArray(saved.alerts.presetsAdded) ? saved.alerts.presetsAdded : [];
  const styles = cfg.alerts.styles; cfg.alerts.presetsAdded = done.slice();
  if (!saved.alerts || !Array.isArray(saved.alerts.styles)) { cfg.alerts.presetsAdded = Defaults.config().alerts.presetsAdded; return; } // fresh install: presets already in
  if (!done.includes('legendary')) {
    cfg.alerts.presetsAdded.push('legendary');
    const has = styles.some(s => s.id === 'legendary' || (s.match && s.match.kind === 'achievement' && +s.match.maxUnlockRate > 0 && +s.match.maxUnlockRate <= 1));
    if (!has) {
      // Rarest first: before the first style that already looks at rarity, else at the top of the unlock styles.
      let at = styles.findIndex(s => s.match && s.match.kind === 'achievement' && +s.match.maxUnlockRate > 0);
      if (at < 0) at = styles.findIndex(s => s.match && s.match.kind === 'achievement');
      styles.splice(Math.max(0, at), 0, Defaults.legendaryStyle());
      console.log('  Alerts: added the new 💎 Legendary ultra-rare alert style (≤ 1% of players)');
    }
  }
}
let config = loadConfig();
let saveTimer = null;
function saveConfig() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const tmp = CONFIG_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(config, null, 2));
    fs.renameSync(tmp, CONFIG_FILE);
  }, 250);
}
// 📢 Read alerts out loud (alert-voice.js): a voice server or the browser voice reads achievement alerts.
const AlertVoice = require('./alert-voice.js');
const alertVoice = new AlertVoice({ getConfig: () => config, tracker: true, log: m => console.log(m) });
// 🗺️ Map & guide (/overlay/map): maps, pins, the RetroAchievements guide and step-by-step checklists (guide.js).
const Guide = require('./guide.js');
const mapGuide = new Guide({ root: ROOT, getConfig: () => config, state: () => state, broadcast: (e, d) => broadcast(e, d), focus: () => focusAchievement(), log: m => console.log(m), ra: (e, q) => ra(e, q), lb: () => lb, save: () => saveConfig(), obs: () => obs });
function publicConfig() {
  const c = JSON.parse(JSON.stringify(config));
  c.hasKey = !!config.apiKey;
  c.apiKey = config.apiKey ? '••••••••' + config.apiKey.slice(-4) : '';
  if (c.updates) { c.updates.hasToken = !!c.updates.token; c.updates.token = c.updates.token ? '••••••••' + String(c.updates.token).slice(-4) : ''; } // the GitHub token never leaves the server
  if (c.alertVoice && c.alertVoice.apiKey) c.alertVoice.apiKey = '••••••••' + String(c.alertVoice.apiKey).slice(-4);
  if (c.mapGuide) delete c.mapGuide.heatData; // 💀🏆 marks on the maps stay on the server (map-heat.js)
  if (c.obs) { c.obs.hasPassword = !!c.obs.password; c.obs.password = c.obs.password ? '••••••••' : ''; } // the OBS WebSocket password stays on this computer
  return c;
}

// ---------------------------------------------------------------- RA API
class RAError extends Error {
  constructor(status, retryAfter) { super('RetroAchievements answered ' + status); this.status = status; this.retryAfter = retryAfter; }
}
async function ra(endpoint, params) {
  const qs = new URLSearchParams(Object.assign({ z: config.username, y: config.apiKey }, params));
  const res = await fetch(`${RA_URL}/API/${endpoint}.php?${qs}`, { headers: { 'Cache-Control': 'no-cache', 'User-Agent': 'CheevoStudio/1.0' }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new RAError(res.status, Number(res.headers.get('retry-after')) || 0);
  return res.json();
}
async function raV2(relative) {
  const res = await fetch(`${RA_V2_URL}/${relative}`, { headers: { 'X-API-Key': config.apiKey, Accept: 'application/vnd.api+json', 'Cache-Control': 'no-cache', 'User-Agent': 'CheevoStudio/1.0' }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new RAError(res.status, Number(res.headers.get('retry-after')) || 0);
  return res.json();
}
const v2Date = v => v ? new Date(v).toISOString() : null;

// Every achievement set of a game, core first, with subset achievement definitions (core ones come from v1).
// One call for the set list, plus ceil(total/100) pages of definitions only when the game has subsets.
async function fetchSets(gameId) {
  const doc = await raV2(`games/${gameId}?include=achievementSets`);
  const sets = [];
  for (const r of doc.included || []) {
    if (r.type !== 'achievement-sets') continue;
    const at = r.attributes || {};
    // "types" says what role the set plays for each game it is attached to; we want this game's.
    const role = (at.types || []).find(t => Number(t.gameId) === Number(gameId));
    const type = (role && role.type) || 'core';
    sets.push({ id: Number(r.id), title: type === 'core' ? 'Core' : (at.title || 'Bonus'), type, isCore: type === 'core', badge: imgUrl(at.badgeUrl || ''), achievements: [] });
  }
  if (!sets.some(x => x.isCore)) return null;
  const subsets = new Map(sets.filter(x => !x.isCore).map(x => [x.id, x]));
  for (let page = 1; subsets.size; page++) {
    const d = await raV2(`achievements?filter[gameId]=${gameId}&include=achievementSet&page[size]=100&page[number]=${page}`);
    for (const r of d.data || []) {
      const setId = Number(r.relationships && r.relationships.achievementSet && r.relationships.achievementSet.data && r.relationships.achievementSet.data.id);
      const set = subsets.get(setId); if (!set) continue;
      const at = r.attributes || {};
      set.achievements.push({
        id: Number(r.id), title: at.title, description: at.description, points: Number(at.points) || 0, trueRatio: Number(at.pointsWeighted) || 0,
        badge: imgUrl(at.badgeUrl || ''), badgeLocked: imgUrl(at.badgeLockedUrl || at.badgeUrl || ''), type: at.type || '', displayOrder: Number(at.orderColumn) || 0,
        unlockRate: null, dateHardcore: null, dateSoftcore: null, earned: null
      });
    }
    const last = Number(d.meta && d.meta.page && d.meta.page.lastPage) || page;
    if (page >= last || page >= 20) break;
  }
  sets.sort((a, b) => (b.isCore - a.isCore));
  return sets;
}
// The user's unlock times in one set, keyed by achievement id (v2 filters unlocks by set, not by subset game).
async function fetchSetUnlocks(setId) {
  const out = new Map();
  for (let page = 1; ; page++) {
    const d = await raV2(`users/${encodeURIComponent(config.username)}/player-achievements?filter[achievementSetId]=${setId}&page[size]=100&page[number]=${page}`);
    for (const r of d.data || []) {
      const id = r.relationships && r.relationships.achievement && r.relationships.achievement.data && r.relationships.achievement.data.id;
      const at = r.attributes || {};
      if (id) out.set(Number(id), { hardcore: v2Date(at.unlockedHardcoreAt), softcore: v2Date(at.unlockedAt) });
    }
    const last = Number(d.meta && d.meta.page && d.meta.page.lastPage) || page;
    if (page >= last || page >= 20) return out;
  }
}

const badgeUrl = (name, locked) => name ? `${RA_MEDIA}/Badge/${name}${locked ? '_lock' : ''}.png` : '';
const imgUrl = p => p ? (p.startsWith('http') ? p : RA_MEDIA + p) : '';
// RA dates are UTC "YYYY-MM-DD hh:mm:ss".
const raDate = s => s ? new Date(s.replace(' ', 'T') + (/[zZ+]/.test(s.slice(10)) ? '' : 'Z')).toISOString() : null;

function mapGame(g) {
  const players = Number(g.NumDistinctPlayers || g.NumDistinctPlayersHardcore || 0);
  const achievements = Object.values(g.Achievements || {}).map(a => ({
    id: Number(a.ID), title: a.Title, description: a.Description, points: Number(a.Points) || 0,
    trueRatio: Number(a.TrueRatio) || 0, badge: badgeUrl(a.BadgeName), badgeLocked: badgeUrl(a.BadgeName, true),
    type: a.type || a.Type || '', displayOrder: Number(a.DisplayOrder) || 0,
    numAwardedHardcore: Number(a.NumAwardedHardcore) || 0,
    unlockRate: players ? Math.round((Number(a.NumAwardedHardcore) || 0) / players * 1000) / 10 : null,
    dateHardcore: raDate(a.DateEarnedHardcore), dateSoftcore: raDate(a.DateEarned),
    earned: null, setId: 0, set: 'Core', setType: 'core'
  }));
  return {
    id: Number(g.ID), title: g.Title, console: g.ConsoleName, consoleId: Number(g.ConsoleID),
    icon: imgUrl(g.ImageIcon), imageTitle: imgUrl(g.ImageTitle), imageIngame: imgUrl(g.ImageIngame), boxArt: imgUrl(g.ImageBoxArt),
    publisher: g.Publisher || '', developer: g.Developer || '', genre: g.Genre || '', released: g.Released || '', guideUrl: g.GuideURL || '',
    players, achievements,
    sets: [{ id: 0, title: 'Core', type: 'core', isCore: true, badge: imgUrl(g.ImageIcon) }], setsLoaded: false
  };
}

// ---------------------------------------------------------------- LaunchBox
// Links the current game to the user's local LaunchBox library so overlays and alerts can use its artwork.
const lb = new LaunchBox();
const lbFiles = new Map();   // RA game id → { type: file path }
const lbHashNames = new Map(); // RA game id → ROM names RetroAchievements knows for it
function lbScan() {
  const c = config.launchbox || {};
  if (c.enabled === false) { lb.reset(); return; }
  const t0 = Date.now();
  try { lb.scan(c.dir); } catch (e) { lb.reset(); lb.error = e.message; }
  if (lb.ready) console.log(`  LaunchBox: ${lb.games.length} games from ${lb.dir} (${Date.now() - t0} ms)`);
  else if (c.dir) console.log('  LaunchBox:', lb.error);
}
async function lbHashes(id) {
  if (lbHashNames.has(id)) return lbHashNames.get(id);
  let names = [];
  try { const r = await ra('API_GetGameHashes', { i: id }); names = ((r && r.Results) || []).map(h => h.Name).filter(Boolean); } catch (e) { /* titles still match */ }
  lbHashNames.set(id, names);
  return names;
}
// Fills g.launchbox with the matched LaunchBox game and URLs for each kind of artwork it has.
async function attachLaunchBox(g) {
  if (!g) return;
  g.launchbox = null; lbFiles.delete(g.id);
  if (!lb.ready) return;
  const ov = (config.launchbox.overrides || {})[g.id];
  if (ov === 'none') return;
  let m = null;
  if (ov && lb.byId.has(ov)) m = { game: lb.byId.get(ov), score: 100, manual: true };
  else m = lb.match(g, await lbHashes(g.id));
  if (!m) return;
  const files = lb.artAll(m.game);
  lbFiles.set(g.id, files);
  const v = m.game.id.slice(0, 8);
  const art = {}; for (const t of Object.keys(files)) art[t] = `/launchbox/art/${g.id}/${t}?v=${v}`;
  g.launchbox = { id: m.game.id, title: m.game.title, platform: m.game.platform, score: m.score, manual: !!m.manual, art };
}
function lbStatus() {
  const c = config.launchbox || {}, g = state.game;
  return {
    enabled: c.enabled !== false, dir: lb.dir || c.dir || '', configuredDir: c.dir || '', detected: lb.ready && !c.dir, error: lb.ready ? null : (c.enabled === false ? null : lb.error),
    games: lb.games.length, platforms: lb.platforms, scannedAt: lb.scannedAt,
    current: g ? { raId: g.id, raTitle: g.title, console: g.console, match: g.launchbox || null, override: (c.overrides || {})[g.id] || '' } : null,
    types: Object.keys(LB_TYPES)
  };
}

// ---------------------------------------------------------------- tracker
const state = {
  status: { running: false, error: null, message: 'Stopped', nextPollAt: null, lastPollAt: null },
  user: null, game: null, recent: [], lastAlerts: []
};

function applyEarned(game) {
  for (const a of game.achievements) a.earned = config.hardcoreOnly ? a.dateHardcore : (a.dateHardcore || a.dateSoftcore);
}
const isSubsetAch = a => a.setType && a.setType !== 'core';
const coreOf = g => g.achievements.filter(a => !isSubsetAch(a));
const setAchievements = (g, set) => g.achievements.filter(a => set.isCore ? !isSubsetAch(a) : a.setId === set.id);
// Totals over the core set (what RA calls game completion) unless a list is given.
function totals(game, list) {
  const t = { count: 0, earned: 0, points: 0, pointsEarned: 0, truePoints: 0, truePointsEarned: 0, percent: 0 };
  for (const a of list || coreOf(game)) {
    t.count++; t.points += a.points; t.truePoints += a.trueRatio;
    if (a.earned) { t.earned++; t.pointsEarned += a.points; t.truePointsEarned += a.trueRatio; }
  }
  t.percent = t.count ? Math.round(t.earned / t.count * 10000) / 100 : 0;
  return t;
}
// Beaten: every progression achievement plus at least one win condition (if the game defines any).
function isBeaten(game) {
  const core = coreOf(game);
  const prog = core.filter(a => a.type === 'progression');
  const win = core.filter(a => a.type === 'win_condition');
  if (!prog.length && !win.length) return false;
  return prog.every(a => a.earned) && (!win.length || win.some(a => a.earned));
}
const isComplete = list => list.length > 0 && list.every(a => a.earned);
const isMastered = g => isComplete(coreOf(g));
// Per-set summary for overlays, labels and mastery alerts.
function setSummaries(g) {
  return g.sets.map(s => { const list = setAchievements(g, s); return { id: s.id, title: s.title, type: s.type, isCore: s.isCore, badge: s.badge, totals: totals(g, list), mastered: isComplete(list) }; });
}
const completedSetIds = g => new Set(setSummaries(g).filter(s => s.mastered).map(s => s.id));

class Tracker {
  constructor() { this.timer = null; this.session = 0; }

  start() {
    if (!config.username || !config.apiKey) { setStatus({ running: false, message: 'Enter your username and Web API key first.' }); return; }
    this.stop(true);
    this.session++;
    this.seen = null;          // achievement ids already reported this session
    this.lastGoodPoll = 0;
    this.backoff = 0;
    this.userFetchedAt = 0;
    this.rankStale = true;
    this.lastResync = 0;
    this.setsCache = new Map();  // set definitions per game; they change far less often than games do
    this.doneSets = new Set();
    // Picking up after an update restart: keep the unlocks already reported and the poll window,
    // so an unlock earned during the restart still alerts and nothing alerts twice.
    const saved = loadTrackerState();
    if (saved) { this.seen = new Set(saved.seen); this.lastGoodPoll = saved.lastGoodPoll; }
    state.game = null; state.recent = [];
    setStatus({ running: true, error: null, message: 'Starting…' });
    this.loop(this.session);
    // Rich Presence on its own, faster clock (just the profile): the map and overlays follow you sooner.
    clearInterval(this.rpTimer); const rs = this.session; this.rpAt = 0;
    this.rpTimer = setInterval(() => this.presenceTick(rs).catch(() => {}), 2000); if (this.rpTimer.unref) this.rpTimer.unref();
  }
  async presenceTick(session) {
    if (session !== this.session || this.rpBusy || this.backoff || !state.user) return;
    const every = Math.min(300, Math.max(10, Number(config.presenceSeconds) || 15)) * 1000;
    if (Date.now() - Math.max(this.rpAt || 0, this.userFetchedAt || 0) < every) return;
    this.rpBusy = true;
    try {
      const p = await ra('API_GetUserProfile', { u: config.username }); this.rpAt = Date.now();
      if (session !== this.session || !state.user) return;
      const rp = (p && p.RichPresenceMsg) || '';
      if (rp && rp !== state.user.richPresence) { state.user.richPresence = rp; writeLabels(); broadcastState(); }
    } finally { this.rpBusy = false; }
  }
  stop(silent) {
    clearTimeout(this.timer); this.timer = null; clearInterval(this.rpTimer); this.rpTimer = null; this.session++;
    if (!silent) setStatus({ running: false, message: 'Stopped', nextPollAt: null });
  }

  async loop(session) {
    try {
      await this.poll(session);
      if (session !== this.session) return;
      this.backoff = 0;
      setStatus({ error: null, message: state.game ? `Tracking ${state.game.title}` : 'No recently played game', lastPollAt: new Date().toISOString() });
    } catch (e) {
      if (session !== this.session) return;
      this.backoff = Math.max(e.retryAfter || 0, Math.min(300, this.backoff ? this.backoff * 2 : 60));
      setStatus({ error: e.status ? `RetroAchievements error ${e.status}` + (e.status === 401 ? ' (check username / API key)' : '') : `Can't reach RetroAchievements (${e.message})`, message: `Retrying in ${this.backoff}s` });
      console.error('[poll]', e.message);
    }
    const wait = (this.backoff || POLL_SECONDS) * 1000;
    setStatus({ nextPollAt: new Date(Date.now() + wait).toISOString() });
    this.timer = setTimeout(() => this.loop(session), wait);
  }

  async poll(session) {
    const started = Date.now();
    const guard = () => { if (session !== this.session) throw Object.assign(new Error('restarted'), { cancelled: true }); };

    const played = await ra('API_GetUserRecentlyPlayedGames', { u: config.username, c: 1 });
    guard();
    const gameId = played && played[0] ? Number(played[0].GameID) : 0;
    let changed = false;

    if (gameId && (!state.game || state.game.id !== gameId)) {
      setStatus({ message: 'Loading game…' });
      state.game = await this.loadGame(gameId); guard();
      state.recent = state.game.achievements.filter(a => a.earned).sort((a, b) => b.earned.localeCompare(a.earned)).slice(0, 50);
      this.doneSets = completedSetIds(state.game);
      this.wasBeaten = isBeaten(state.game);
      this.lastResync = Date.now();
      changed = true;
    }

    // Unlocks since the last good poll (+1 min overlap). The seen set de-duplicates the overlap.
    const minutes = this.lastGoodPoll ? Math.min(1440, Math.ceil((started - this.lastGoodPoll) / 60000) + 1) : 60;
    const unlocks = (await ra('API_GetUserRecentAchievements', { u: config.username, m: minutes }) || [])
      .filter(u => !config.hardcoreOnly || Number(u.HardcoreMode) === 1)
      .sort((a, b) => String(a.Date).localeCompare(String(b.Date)));
    guard();

    let pendingAlerts = null;
    const fresh = [];
    if (!this.seen) {
      // First look this session: everything so far is history, not news.
      this.seen = new Set(unlocks.map(u => Number(u.AchievementID)));
    } else {
      for (const u of unlocks) {
        const id = Number(u.AchievementID);
        if (this.seen.has(id)) continue;
        this.seen.add(id);
        fresh.push(u);
      }
    }

    // Apply fresh unlocks to the tracked game; an unknown id of this game means the set changed: reload it.
    let needReload = false;
    for (const u of fresh) {
      const a = state.game && state.game.achievements.find(x => x.id === Number(u.AchievementID));
      if (a) {
        const d = raDate(u.Date);
        if (Number(u.HardcoreMode) === 1) a.dateHardcore = a.dateHardcore || d; else a.dateSoftcore = a.dateSoftcore || d;
      } else if (state.game && (Number(u.GameID) === state.game.id || String(u.GameTitle || '').startsWith(state.game.title + ' [Subset'))) {
        // An achievement of this game no known set has: published mid-session. Drop the cached sets and reload.
        this.setsCache.delete(state.game.id);
        needReload = true;
      }
    }
    // Periodic resync also catches anything the recent-unlocks window missed.
    // It also retries the sets if v2 failed. Sets that only now arrived bring their history, not news.
    if (state.game && (needReload || Date.now() - this.lastResync > 5 * 60000)) {
      const before = new Set(state.game.achievements.filter(a => a.earned).map(a => a.id));
      const knownSets = new Set(state.game.sets.map(x => x.id));
      state.game = await this.loadGame(state.game.id); guard();
      this.lastResync = Date.now();
      for (const a of state.game.achievements) {
        if (!knownSets.has(a.setId)) { if (a.earned) this.seen.add(a.id); continue; }
        if (a.earned && !before.has(a.id) && !this.seen.has(a.id) && !fresh.some(u => Number(u.AchievementID) === a.id)) {
          this.seen.add(a.id);
          fresh.push({ AchievementID: a.id, GameID: state.game.id, Title: a.title, Description: a.description, Points: a.points, TrueRatio: a.trueRatio, BadgeURL: a.badge, Date: a.earned, HardcoreMode: a.dateHardcore ? 1 : 0, GameTitle: isSubsetAch(a) ? `${state.game.title} [Subset - ${a.set}]` : state.game.title, ConsoleName: state.game.console, Type: a.type });
        }
      }
      changed = true;
    }

    if (state.game) applyEarned(state.game);

    if (fresh.length) {
      changed = true;
      this.rankStale = true;
      const items = fresh.map(u => {
        const a = state.game && state.game.achievements.find(x => x.id === Number(u.AchievementID));
        if (a) return Object.assign({}, a);
        // Not in the tracked game (another game, or sets unavailable): v1 names subsets "Game [Subset - Name]".
        const sub = /\[Subset\s*-\s*([^\]]+)\]/i.exec(u.GameTitle || '');
        return {
          id: Number(u.AchievementID), title: u.Title, description: u.Description, points: Number(u.Points) || 0,
          trueRatio: Number(u.TrueRatio) || 0, badge: u.BadgeURL ? imgUrl(u.BadgeURL) : badgeUrl(u.BadgeName), type: u.Type || '',
          unlockRate: null, earned: raDate(u.Date), set: sub ? sub[1].trim() : 'Core', setType: sub ? 'bonus' : 'core',
          gameTitle: sub ? u.GameTitle.replace(sub[0], '').trim() : u.GameTitle, console: u.ConsoleName
        };
      });
      for (const it of items.slice().reverse()) {
        state.recent = [it].concat(state.recent.filter(r => r.id !== it.id)).slice(0, 50);
      }
      const alerts = items.map(a => ({ kind: 'achievement', achievement: a }));
      if (state.game) {
        const b = isBeaten(state.game);
        if (b && !this.wasBeaten) alerts.push({ kind: 'beaten' });
        this.wasBeaten = b;
        // A mastery alert for every set (core = the game, or a bonus / specialty / exclusive set) these unlocks completed.
        const freshIds = new Set(items.map(i => i.id));
        for (const s of setSummaries(state.game)) {
          if (s.mastered && !this.doneSets.has(s.id) && setAchievements(state.game, s).some(a => freshIds.has(a.id))) alerts.push({ kind: 'mastery', set: s });
        }
        this.doneSets = completedSetIds(state.game);
      }
      pendingAlerts = alerts;
    }

    // Rich presence / profile at most once a minute; rank only after unlocks or every 10 minutes.
    if (Date.now() - this.userFetchedAt > 60000 || this.rankStale) {
      const p = await ra('API_GetUserProfile', { u: config.username }); guard();
      const user = Object.assign(state.user || {}, {
        name: p.User || config.username, pic: imgUrl(p.UserPic), motto: p.Motto || '',
        points: Number(p.TotalPoints) || 0, softPoints: Number(p.TotalSoftcorePoints) || 0,
        truePoints: Number(p.TotalTruePoints) || 0, richPresence: p.RichPresenceMsg || ''
      });
      user.ratio = user.points ? (user.truePoints / user.points).toFixed(2) : '0.00';
      if (this.rankStale || !this.rankFetchedAt || Date.now() - this.rankFetchedAt > 600000) {
        try {
          const s = await ra('API_GetUserSummary', { u: config.username, g: 0, a: 0 }); guard();
          user.rank = Number(s.Rank) || null; user.totalRanked = Number(s.TotalRanked) || null;
          this.rankFetchedAt = Date.now();
        } catch (e) { if (e.cancelled) throw e; }
        this.rankStale = false;
      }
      state.user = user; this.userFetchedAt = Date.now(); changed = true;
    }

    this.lastGoodPoll = started;
    if (changed) { broadcastState(); writeLabels(); }
    // After the profile refresh, so {rank} / {userPoints} in alerts already include these unlocks.
    if (pendingAlerts) emitAlerts(pendingAlerts);
  }

  async loadGame(id) {
    const g = mapGame(await ra('API_GetGameInfoAndUserProgress', { u: config.username, g: id, a: 1 }));
    if (config.trackSubsets !== false) await this.loadSets(g);
    await attachLaunchBox(g);
    applyEarned(g);
    return g;
  }

  // Adds bonus / specialty / exclusive sets from v2. If v2 fails the game is tracked core-only and the next
  // resync (every 5 minutes) tries again; a v2 failure never fails the poll.
  async loadSets(g) {
    try {
      let sets = this.setsCache.get(g.id);
      if (!sets) { sets = await fetchSets(g.id); if (sets) this.setsCache.set(g.id, sets); }
      if (!sets) return;
      const core = sets.find(s => s.isCore);
      g.achievements.forEach(a => { a.setId = core.id; });
      g.sets = [{ id: core.id, title: 'Core', type: 'core', isCore: true, badge: core.badge || g.icon }];
      for (const s of sets.filter(x => !x.isCore)) {
        const unlocks = await fetchSetUnlocks(s.id);
        g.sets.push({ id: s.id, title: s.title, type: s.type, isCore: false, badge: s.badge });
        for (const def of s.achievements) {
          const u = unlocks.get(def.id) || {};
          g.achievements.push(Object.assign({}, def, { setId: s.id, set: s.title, setType: s.type, dateHardcore: u.hardcore || null, dateSoftcore: u.softcore || null }));
        }
      }
      g.setsLoaded = true;
    } catch (e) {
      if (e.cancelled) throw e;
      console.error('[sets] v2 unavailable, tracking core only:', e.message);
    }
  }
}
const tracker = new Tracker();

const TRACKER_STATE = path.join(ROOT, '.tracker-state.json');
function saveTrackerState() {
  if (!tracker.seen) return;
  try { fs.writeFileSync(TRACKER_STATE, JSON.stringify({ username: config.username, seen: [...tracker.seen], lastGoodPoll: tracker.lastGoodPoll, savedAt: Date.now() })); } catch (e) { console.error('[state]', e.message); }
}
function loadTrackerState() {
  try {
    const s = JSON.parse(fs.readFileSync(TRACKER_STATE, 'utf8'));
    fs.unlinkSync(TRACKER_STATE);
    if (s.username === config.username && Date.now() - s.savedAt < 15 * 60000 && Array.isArray(s.seen)) return s;
  } catch (e) { /* none saved */ }
  return null;
}

function setStatus(patch) { Object.assign(state.status, patch); broadcast('status', state.status); }

function snapshot() {
  const game = state.game ? Object.assign({}, state.game, { totals: totals(state.game), allTotals: totals(state.game, state.game.achievements), setSummaries: setSummaries(state.game), beaten: isBeaten(state.game), mastered: isMastered(state.game) }) : null;
  return { status: state.status, user: state.user, game, recent: state.recent, focus: focusAchievement(), lastAlerts: state.lastAlerts, hunt: huntState(), goal: goalState() };
}

// ---------------------------------------------------------------- achievement hunt
// A list of achievements picked on the Focus tab, kept per game (config.huntLists[gameId] = [ids, in order]).
function huntIds(gameId) { const L = config.huntLists || {}; return Array.isArray(L[gameId]) ? L[gameId] : []; }
function huntState(gameId) {
  const g = state.game; if (!g) return { gameId: 0, game: '', items: [], done: 0, total: 0 };
  gameId = gameId || g.id;
  const items = huntIds(gameId).map(id => g.achievements.find(a => a.id === id)).filter(Boolean)
    .map(a => ({ id: a.id, title: a.title, description: a.description, points: a.points, trueRatio: a.trueRatio, badge: a.badge, set: a.set, setType: a.setType, unlockRate: a.unlockRate, earned: a.earned || null }));
  return { gameId, game: g.title, items, done: items.filter(a => a.earned).length, total: items.length };
}
function setHunt(gameId, ids) {
  config.huntLists = config.huntLists || {};
  const clean = [...new Set(ids.map(Number).filter(Boolean))];
  if (clean.length) config.huntLists[gameId] = clean; else delete config.huntLists[gameId];
  saveConfig(); broadcastConfig(); broadcastState();
}

// ---------------------------------------------------------------- session (for the goal)
// What you unlocked since the session started. A new one starts after a long break (goal.gapHours) or with the button.
const SESSION_FILE = path.join(ROOT, '.session.json');
const session = {
  s: null,
  fresh() { return { id: Date.now().toString(36), startedAt: Date.now(), lastAt: Date.now(), unlocks: [], goalHit: null }; },
  load() { try { this.s = JSON.parse(fs.readFileSync(SESSION_FILE, 'utf8')).session; } catch (e) { /* none yet */ } if (!this.s || !Array.isArray(this.s.unlocks)) this.s = this.fresh(); },
  save() { clearTimeout(this.t); this.t = setTimeout(() => { try { fs.writeFileSync(SESSION_FILE + '.tmp', JSON.stringify({ session: this.s })); fs.renameSync(SESSION_FILE + '.tmp', SESSION_FILE); } catch (e) { /* retried next time */ } }, 500); },
  ensure() { const gap = Math.max(1, +((config.goal || {}).gapHours) || 4) * 3600000; if (this.s.unlocks.length && Date.now() - this.s.lastAt > gap) this.newSession(); },
  newSession() { this.s = this.fresh(); this.save(); },
  add(alerts) {
    this.ensure();
    for (const al of alerts) if (al.kind === 'achievement' && al.achievement) { const a = al.achievement; this.s.unlocks.push({ id: a.id, points: +a.points || 0, trueRatio: +a.trueRatio || 0, at: Date.now() }); }
    this.s.lastAt = Date.now(); this.save();
  },
  summary() { const u = this.s.unlocks; return { id: this.s.id, startedAt: this.s.startedAt, count: u.length, points: u.reduce((t, x) => t + x.points, 0), retroPoints: u.reduce((t, x) => t + x.trueRatio, 0) }; }
};
session.load();
mapGuide.heatSession = () => session.s.id; // 💀🏆 marks "this session" (map-heat.js)

// ---------------------------------------------------------------- session goal
// Progress towards the goal set on the Focus tab, counted from the start of the session (or the game's completion).
const GOAL_UNITS = { achievements: 'achievements', points: 'points', retropoints: 'RetroPoints', percent: '%', mastery: '%' };
function goalState() {
  const G = config.goal || {}; if (!G.enabled) return { enabled: false };
  const s = session.summary(), g = state.game, t = g ? totals(g) : null, type = GOAL_UNITS[G.type] ? G.type : 'achievements';
  let current = 0, target = Math.max(1, +G.target || 1);
  if (type === 'achievements') current = s.count;
  else if (type === 'points') current = s.points;
  else if (type === 'retropoints') current = s.retroPoints;
  else { current = t ? t.percent : 0; target = type === 'mastery' ? 100 : Math.min(100, target); }
  const reached = type === 'mastery' ? !!(g && isMastered(g)) : current >= target;
  return { enabled: true, type, label: G.label || '', current, target, unit: GOAL_UNITS[type], pct: Math.max(0, Math.min(100, Math.round(current / target * 1000) / 10)), reached, game: g ? g.title : '', sessionId: s.id };
}
const goalSig = st => st.type + ':' + st.target + (st.type === 'percent' || st.type === 'mastery' ? ':' + ((state.game && state.game.id) || 0) : '');
// quiet: the goal was changed in the app (a goal that's already met isn't celebrated, just marked).
function checkGoal(quiet) {
  const st = goalState();
  if (st.enabled && st.reached && session.s.goalHit !== goalSig(st)) {
    session.s.goalHit = goalSig(st); session.save();
    if (!quiet) {
      broadcast('goal-reached', st);
      console.log(`  Goal: reached “${st.label || 'the session goal'}” — ${st.current}/${st.target} ${st.unit}`);
    }
  }
  broadcast('goal', st);
  return st;
}

function focusAchievement() {
  const g = state.game; if (!g) return null;
  const mode = config.overlays.focus.mode;
  const order = new Map(g.sets.map((x, i) => [x.id, i]));
  const list = g.achievements.slice().sort((a, b) => (order.get(a.setId) || 0) - (order.get(b.setId) || 0) || a.displayOrder - b.displayOrder || a.id - b.id);
  if (mode === 'next') return list.find(a => !a.earned) || null;
  // From the badge you picked: it while it's locked, then the next locked one after it (wrapping round to the start).
  if (mode === 'after') {
    const i = Math.max(0, list.findIndex(a => a.id === Number(config.focusId)));
    return list.slice(i).concat(list.slice(0, i)).find(a => !a.earned) || null;
  }
  if (mode === 'last') return state.recent[0] || null;
  return g.achievements.find(a => a.id === Number(config.focusId)) || list.find(a => !a.earned) || null;
}

// ---------------------------------------------------------------- alerts
let lastAlertAt = 0;
function emitAlerts(alerts) {
  lastAlertAt = Date.now();
  const ctx = alertContext();
  const items = alerts.map(a => Object.assign({ ctx }, a));
  try { alertVoice.attachAchievements(items, 5); } catch (e) { console.log('  Alert voice: ' + e.message); }
  state.lastAlerts = items;
  broadcast('alerts', { items });
  try { session.add(alerts); checkGoal(false); } catch (e) { console.log('  Goal: ' + e.message); }
  try { obsAlerts(alerts); } catch (e) { console.log('  OBS: ' + e.message); }
  try { mapGuide.onUnlocks(alerts); } catch (e) { console.log('  Map heat: ' + e.message); } // 🏆 where it unlocked, on the map
  writeLastAlertLabels(items);
}
// OBS (obs-websocket): scene autopilot on unlocks, BRB when idle, alert volume per scene — see obs.js.
const { Obs } = require('./obs.js');
const obs = new Obs({ getConfig: () => config, saved: () => { saveConfig(); broadcastConfig(); }, emit: s => broadcast('obs', s), onVolume: v => broadcast('scene-volume', v), log: m => console.log(m) });
obs.start();
// Real unlocks drive the scene autopilot (the rule first, so a BRB screen goes straight to it) and reset the idle clock.
function obsAlerts(alerts) {
  const big = alerts.find(a => a.kind === 'mastery') || alerts.find(a => a.kind === 'beaten'), a = alerts.filter(x => x.achievement).pop();
  obs.fire(alerts.map(x => x.kind === 'achievement' ? { event: 'achievement', rate: x.achievement && x.achievement.unlockRate } : { event: x.kind }),
    big ? (big.kind === 'mastery' ? 'Mastery' : 'Beaten') + (state.game ? ' — ' + state.game.title : '') : a ? 'Unlocked “' + a.achievement.title + '”' : 'Unlock');
  obs.activity('An achievement unlocked');
}
function alertContext() {
  const g = state.game, t = g ? totals(g) : null;
  return {
    game: g ? { id: g.id, title: g.title, console: g.console, icon: g.icon, boxArt: g.boxArt, art: g.launchbox ? g.launchbox.art : {}, preferLb: !!g.launchbox } : null,
    totals: t, user: state.user ? { name: state.user.name, rank: state.user.rank, points: state.user.points, pic: state.user.pic } : { name: config.username }
  };
}
function sampleAchievement(kindId) {
  const g = state.game;
  if (g && g.achievements.length) {
    const pick = kindId ? g.achievements.find(a => a.id === Number(kindId)) : (state.recent[0] || g.achievements[Math.floor(Math.random() * g.achievements.length)]);
    if (pick) return Object.assign({ set: 'Core', setType: 'core' }, pick);
  }
  return { id: 1929, title: 'Professional Escape', description: 'Escape planet Zebes with at least 2 minutes remaining', points: 50, trueRatio: 338, badge: `${RA_MEDIA}/Badge/02322.png`, type: 'missable', unlockRate: 2.4, set: 'Core', setType: 'core' };
}
function sampleSet() {
  const sub = state.game && setSummaries(state.game).find(x => !x.isCore);
  return sub || { id: 9001, title: 'Bonus', type: 'bonus', isCore: false, badge: '', totals: { count: 8, earned: 8, points: 120, pointsEarned: 120, percent: 100 }, mastered: true };
}
function testAlert(kind, opts) {
  opts = opts || {};
  lastAlertAt = Date.now();
  if (opts.subset) {
    const set = sampleSet();
    if (kind === 'mastery') { broadcastTest([{ kind, set }], opts); return; }
    const subAch = state.game && state.game.achievements.find(a => a.setId === set.id);
    opts.override = Object.assign({ set: set.title, setType: set.type }, opts.override || {});
    if (subAch && !opts.achievementId) opts.achievementId = subAch.id;
  }
  if (opts.rare && !opts.achievementId && state.game) { const r = state.game.achievements.filter(a => a.unlockRate != null).sort((a, b) => a.unlockRate - b.unlockRate)[0]; if (r) opts.achievementId = r.id; }
  if (opts.rare && !opts.achievementId) opts.override = Object.assign({ unlockRate: 0.8 }, opts.override || {});
  const ctx = alertContext();
  if (!ctx.game) ctx.game = { id: 236, title: 'Super Metroid', console: 'SNES', icon: `${RA_MEDIA}/Images/042861.png`, boxArt: `${RA_MEDIA}/Images/014410.png` };
  if (!ctx.totals) ctx.totals = { count: 52, earned: 52, points: 487, pointsEarned: 487, percent: 100 };
  let items;
  if (kind === 'batch') items = [0, 1, 2, 3, 4].map(() => ({ kind: 'achievement', achievement: sampleAchievement(), ctx }));
  else if (kind === 'mastery' || kind === 'beaten') items = [{ kind, ctx, set: kind === 'mastery' ? { id: 0, title: 'Core', type: 'core', isCore: true } : undefined }];
  else items = [{ kind: 'achievement', achievement: Object.assign(sampleAchievement(opts.achievementId), opts.override || {}), ctx }];
  broadcast('alerts', { items, test: true, styleId: opts.styleId || null });
}
function broadcastTest(items, opts) {
  const ctx = alertContext();
  if (!ctx.game) ctx.game = { id: 236, title: 'Super Metroid', console: 'SNES', icon: `${RA_MEDIA}/Images/042861.png` };
  broadcast('alerts', { items: items.map(i => Object.assign({ ctx }, i)), test: true, styleId: opts.styleId || null });
}

// ---------------------------------------------------------------- stream labels
function writeFile(rel, text) {
  try {
    const f = path.join(LABELS, rel);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, text == null ? '' : String(text));
  } catch (e) { console.error('[labels]', e.message); }
}
function writeLabels() {
  const s = snapshot();
  if (s.user) {
    const u = s.user;
    Object.entries({ name: u.name, rank: u.rank, points: u.points, 'true-points': u.truePoints, 'softcore-points': u.softPoints, ratio: u.ratio }).forEach(([k, v]) => writeFile(`user/${k}.txt`, v ?? ''));
    writeFile('rich-presence.txt', u.richPresence);
    mapGuide.onPresence(u.richPresence).catch(() => {}); // 🗺️ the map follows where you are
    writeFile('user/data.json', JSON.stringify(u, null, 2));
  }
  if (s.game) {
    const g = s.game, t = g.totals;
    Object.entries({ title: g.title, console: g.console, developer: g.developer, publisher: g.publisher, genre: g.genre, released: g.released }).forEach(([k, v]) => writeFile(`game/${k}.txt`, v));
    Object.entries({ achievements: `${t.earned}/${t.count}`, points: `${t.pointsEarned}/${t.points}`, 'true-points': `${t.truePointsEarned}/${t.truePoints}`, percent: `${t.percent}%` }).forEach(([k, v]) => writeFile(`progress/${k}.txt`, v));
    writeFile('game/data.json', JSON.stringify(Object.assign({}, g, { achievements: undefined }), null, 2));
    writeFile('progress/sets.txt', g.setSummaries.map(x => `${x.title}: ${x.totals.earned}/${x.totals.count} (${x.totals.percent}%)${x.mastered ? ' ★' : ''}`).join('\n'));
    writeFile('progress/sets.json', JSON.stringify(g.setSummaries, null, 2));
  }
  const f = s.focus;
  writeFile('focus/title.txt', f ? f.title : ''); writeFile('focus/description.txt', f ? f.description : '');
  writeFile('focus/points.txt', f ? f.points : ''); writeFile('focus/data.json', JSON.stringify(f || {}, null, 2));
  writeFile('recent/last-five.txt', s.recent.slice(0, 5).map(a => `${a.title} (${a.points})`).join('\n'));
  writeFile('recent/data.json', JSON.stringify(s.recent.slice(0, 20), null, 2));
}
function writeLastAlertLabels(items) {
  const last = items.filter(i => i.achievement).pop();
  if (!last) return;
  const a = last.achievement;
  writeFile('last-alert/title.txt', a.title); writeFile('last-alert/description.txt', a.description);
  writeFile('last-alert/points.txt', a.points); writeFile('last-alert/data.json', JSON.stringify(a, null, 2));
}

// ---------------------------------------------------------------- SSE
// Each client is { send(event, json), ping() }: an SSE response or a WebSocket (see wsAccept below).
const clients = new Set();
function broadcast(event, data) {
  const json = JSON.stringify(data), shared = {}; // shared: the packed message, made once for all open pages
  for (const c of clients) c.send(event, json, shared);
}
function broadcastState() { broadcast('state', snapshot()); }

// Code version = newest modification time of the page files. Open pages (OBS Browser Sources included) reload
// themselves when it changes, so an update never leaves an old page running in OBS.
async function codeVersion() { // (in the background: never holds up chat, alerts or overlays)
  let v = 0;
  const walk = async d => { for (const f of await fs.promises.readdir(d, { withFileTypes: true })) {
    if (f.isDirectory()) { if (f.name !== 'fonts') await walk(path.join(d, f.name)); }
    else if (/\.(js|css|html)$/.test(f.name)) v = Math.max(v, (await fs.promises.stat(path.join(d, f.name))).mtimeMs);
  } };
  try { await walk(PUBLIC); } catch (e) { return currentVersion; /* a file mid-update: look again next time */ }
  return String(Math.round(v));
}
let currentVersion = '';
const checkVersion = async () => { const v = await codeVersion(); if (v && v !== currentVersion) { currentVersion = v; broadcast('version', { v }); } setTimeout(checkVersion, 5000).unref(); };
checkVersion();
function broadcastConfig() { broadcast('config', publicConfig()); }
// Tell open pages when the media folder changes (upload, delete, convert — or a file copied in by hand),
// so every video / sound dropdown shows the new list right away.
try { let mt = null; fs.watch(MEDIA, () => { clearTimeout(mt); mt = setTimeout(() => broadcast('media', {}), 300); }); } catch (e) { /* folder watching unavailable: pages still refresh after their own uploads */ }
setInterval(() => { for (const c of clients) c.ping(); }, 20000);

// ---------------------------------------------------------------- ffmpeg (found automatically; one-click install on Windows)
const FF = require('./ffmpeg.js');
FF.setListener(st => broadcast('ffmpeg', st));
const NO_FFMPEG = 'ffmpeg isn’t installed. Press “Install ffmpeg” in the Media tab (one click), then try again.';
// ---------------------------------------------------------------- background remover bake (ffmpeg)
// Turns a green-screen / black-background animation into a WebM with a real alpha channel, so it needs no live keying.
async function bake(srcRel, key) {
  const bin = await FF.find();
  if (!bin) throw new Error(NO_FFMPEG);
  return new Promise((resolve, reject) => {
    const src = path.join(MEDIA, path.basename(srcRel));
    if (!fs.existsSync(src)) return reject(new Error('Source file not found in media folder'));
    const out = path.basename(src).replace(/\.[^.]+$/, '') + '-keyed.webm';
    const hex = '0x' + String(key.color || '#00ff00').replace('#', '').slice(0, 6);
    const sim = Math.max(0.01, Math.min(1, Number(key.similarity) || 0.3));
    const blend = Math.max(0, Math.min(1, Number(key.smoothness) || 0.08));
    let vf;
    if (key.mode === 'black') vf = `format=rgba,colorkey=0x000000:${Math.max(0.01, key.threshold || 0.12)}:${Math.max(0.0, key.softness || 0.1)}`;
    else if (key.mode === 'white') vf = `format=rgba,colorkey=0xFFFFFF:${Math.max(0.01, key.threshold || 0.12)}:${Math.max(0.0, key.softness || 0.1)}`;
    else vf = `format=rgba,chromakey=${hex}:${sim}:${blend}` + (key.spill > 0 ? `,despill=type=${/^0x00ff00$/i.test(hex) || Number('0x' + hex.slice(4, 6)) < 0x80 ? 'green' : 'blue'}:mix=${Math.min(1, key.spill)}` : '');
    const args = ['-y', '-i', src, '-vf', vf + ',format=yuva420p', '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '30', '-deadline', 'good', '-cpu-used', '4', '-auto-alt-ref', '0', '-an', path.join(MEDIA, out)];
    let p;
    try { p = spawn(bin, args, { windowsHide: true }); } catch (e) { return reject(new Error(NO_FFMPEG)); }
    let err = '';
    p.stderr.on('data', d => { err = (err + d).slice(-2000); });
    p.on('error', () => reject(new Error(NO_FFMPEG)));
    p.on('close', code => code === 0 ? resolve('/media/' + out) : reject(new Error('ffmpeg failed: ' + err.split('\n').slice(-3).join(' '))));
  });
}

// MP4 / MOV (H.264) often won't play inside OBS's browser source, which has no H.264 decoder: convert to WebM.
async function toWebm(srcRel) {
  const bin = await FF.find();
  if (!bin) throw new Error(NO_FFMPEG);
  return new Promise((resolve, reject) => {
    const src = path.join(MEDIA, path.basename(srcRel));
    if (!fs.existsSync(src)) return reject(new Error('File not found in the media folder'));
    let out = path.basename(src).replace(/\.[^.]+$/, '') + '.webm', n = 2;
    while (fs.existsSync(path.join(MEDIA, out))) out = path.basename(src).replace(/\.[^.]+$/, '') + `-${n++}.webm`;
    const args = ['-y', '-i', src, '-c:v', 'libvpx', '-deadline', 'realtime', '-cpu-used', '8', '-threads', '4', '-b:v', '5M', '-maxrate', '6M', '-bufsize', '10M', '-c:a', 'libvorbis', '-b:a', '160k', path.join(MEDIA, out)];
    let p; try { p = spawn(bin, args, { windowsHide: true }); } catch (e) { return reject(new Error(NO_FFMPEG)); }
    let err = ''; p.stderr.on('data', d => { err = (err + d).slice(-2000); });
    p.on('error', () => reject(new Error(NO_FFMPEG)));
    p.on('close', code => code === 0 ? resolve('/media/' + encodeURIComponent(out)) : reject(new Error('ffmpeg failed: ' + err.split('\n').slice(-3).join(' '))));
  });
}

// ---------------------------------------------------------------- pre-stream check
// Every open overlay page by type: how many are open, how many of those inside OBS, and in-app previews (not counted).
function overlayPages() {
  const out = {};
  for (const c of clients) {
    if (!c.page) continue; // the control page
    const o = out[c.page] = out[c.page] || { open: 0, obs: 0, preview: 0 };
    if (c.embed) o.preview++; else { o.open++; if (/OBS/i.test(c.ua)) o.obs++; }
  }
  return out;
}
let ovPagesT = null;
function broadcastOverlayPages() { clearTimeout(ovPagesT); ovPagesT = setTimeout(() => broadcast('overlay-pages', overlayPages()), 300); }
// The "Pre-stream check" on the Setup tab plays one of each of these, one after another, on the overlay named by page.
const DATA_PAGES = ['focus', 'recent', 'list', 'user', 'game', 'progress', 'presence', 'media'];
const PRESTREAM = [
  { id: 'unlock', icon: '🏆', label: 'Achievement unlock', group: 'Achievement alerts', page: 'alerts', run: () => testAlert('achievement', {}) },
  { id: 'rare', icon: '💎', label: 'Rare achievement', group: 'Achievement alerts', page: 'alerts', run: () => testAlert('achievement', { rare: true }) },
  { id: 'mastery', icon: '👑', label: 'Mastery', group: 'Achievement alerts', page: 'alerts', run: () => testAlert('mastery', {}) },
  { id: 'beaten', icon: '🏁', label: 'Game beaten', group: 'Achievement alerts', page: 'alerts', run: () => testAlert('beaten', {}) },
  { id: 'switch', icon: '🔄', label: 'Data overlays (game-switch animation)', group: 'Data overlays', page: 'focus', pages: DATA_PAGES, run: () => broadcast('switch-test', {}) },
  { id: 'list', icon: '✨', label: 'Achievement list unlock', group: 'Data overlays', page: 'list', run: () => broadcast('list-test', {}) }
];
function prestreamState() {
  return { items: PRESTREAM.map(it => ({ id: it.id, icon: it.icon, label: it.label, group: it.group, page: it.page, pages: it.pages || [it.page], on: it.on !== false })), pages: overlayPages() };
}
function prestreamPlay(id) {
  const it = PRESTREAM.find(x => x.id === id); if (!it) throw Object.assign(new Error('Unknown check item'), { status: 404 });
  const pages = overlayPages();
  lastAlertAt = Date.now(); // counts as an alert: an automatic update waits
  it.run();
  console.log(`  Pre-stream check: ${it.label} → /overlay/${it.page}`);
  return { ok: true, page: it.page, open: (it.pages || [it.page]).some(p => pages[p] && pages[p].open > 0), pages };
}

// ---------------------------------------------------------------- settings export / import
// Same file format as Stream Station (so a file from either app imports into the other; parts this app has no use for
// are skipped). Passwords and keys are never in an export, and an import never touches this PC's.
const SB = require('./settings-backup.js');
function exportSettings() { return { app: 'cheevo-studio', kind: 'backup', edition: 'tracker', version: require('./package.json').version, exportedAt: new Date().toISOString(), secrets: false, config: SB.stripSecrets(config), botData: null }; }
function safetyCopy() { // how things were right before an import, sign-ins included (stays on this computer)
  try {
    const dir = path.join(ROOT, 'backups'); fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `before-import-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.json`), JSON.stringify(Object.assign(exportSettings(), { secrets: true, config }), null, 1));
    const all = fs.readdirSync(dir).filter(f => /^before-import-.*\.json$/.test(f)).sort().reverse();
    for (const f of all.slice(10)) fs.unlinkSync(path.join(dir, f));
  } catch (e) { console.log('  Settings import: couldn’t save a safety copy — ' + e.message); }
}

// ---------------------------------------------------------------- HTTP
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.bmp': 'image/bmp', '.apng': 'image/apng', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon', '.webm': 'video/webm', '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4' };
const MEDIA_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.apng', '.webm', '.mp4', '.mov', '.mp3', '.wav', '.ogg', '.m4a']);

// /overlay/<type>: the alerts canvas plus every RetroAchievements data overlay.
const OVERLAY_TYPES = new Set(['alerts', 'map', ...Object.keys(Defaults.overlayDefaults())]); // map: 🗺️ Map & guide (map-overlay.js)
function sendJson(res, code, obj) { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); }
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', c => { size += c.length; if (size > limit) { reject(new Error('Too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
// Serves files with Range support (videos need it to seek in Chromium/OBS). Every answer carries the file's fingerprint
// (size + time changed), so a page or OBS source that already has it gets a tiny "not changed" instead of the whole file.
function serveFile(req, res, file) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); return res.end('Not found'); }
    const etag = `"${st.size.toString(36)}-${Math.round(st.mtimeMs).toString(36)}"`;
    const head = { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache', ETag: etag, 'Last-Modified': st.mtime.toUTCString() };
    if (String(req.headers['if-none-match'] || '').split(/\s*,\s*/).includes(etag)) { res.writeHead(304, head); return res.end(); }
    // pipeline (not .pipe): closes the file when the browser stops a download halfway, which it often does with videos.
    const send = opts => pipeline(fs.createReadStream(file, opts), res, () => {});
    const m = req.headers.range && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range), ifr = req.headers['if-range'];
    if (m && (m[1] || m[2]) && (!ifr || ifr === etag || ifr === head['Last-Modified'])) {
      const start = m[1] ? Number(m[1]) : Math.max(0, st.size - Number(m[2])), end = m[1] && m[2] ? Math.min(Number(m[2]), st.size - 1) : st.size - 1;
      if (start > end) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
      res.writeHead(206, { ...head, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1 });
      return send({ start, end });
    }
    res.writeHead(200, { ...head, 'Content-Length': st.size });
    send();
  });
}
function safeJoin(base, rel) {
  const p = path.normalize(path.join(base, decodeURIComponent(rel)));
  return p.startsWith(base) ? p : null;
}

// A page connected for live updates (SSE or WebSocket): send it everything it needs, then keep it posted.
function addClient(c, url, req, ua) {
  c.page = url.searchParams.get('page') || ''; // the overlay type (empty for the control page)
  c.embed = url.searchParams.get('embed') === '1'; // a preview inside this app's own page, not a real overlay
  c.ua = String(ua || '');
  if (currentVersion) c.send('version', JSON.stringify({ v: currentVersion }));
  c.send('update', JSON.stringify(updater.status));
  c.send('config', JSON.stringify(publicConfig()));
  c.send('state', JSON.stringify(snapshot()));
  c.send('scene-volume', JSON.stringify(obs.volume()));
  clients.add(c);
  if (c.page) broadcastOverlayPages();
  req.on('close', () => { if (clients.delete(c) && c.page) broadcastOverlayPages(); });
}
// Minimal WebSocket server for /events (text frames out; reads only close/ping frames in).
// OBS's browser allows just 6 ordinary connections to one address across ALL its Browser Sources, so overlays
// holding EventSource connections starved each other (videos never loaded). WebSockets don't count toward that.
function wsFrame(op, payload) {
  const len = payload.length;
  const head = len < 126 ? Buffer.from([0x80 | op, len]) : len < 65536 ? Buffer.from([0x80 | op, 126, len >> 8, len & 255]) : (() => { const b = Buffer.alloc(10); b[0] = 0x80 | op; b[1] = 127; b.writeBigUInt64BE(BigInt(len), 2); return b; })();
  return Buffer.concat([head, payload]);
}
function wsAccept(req, socket) {
  const url = new URL(req.url, 'http://x');
  const key = req.headers['sec-websocket-key'];
  if (url.pathname !== '/events' || !key || String(req.headers.upgrade || '').toLowerCase() !== 'websocket') { socket.destroy(); return; }
  const accept = require('crypto').createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  socket.setNoDelay(true);
  let open = true;
  const close = () => { if (!open) return; open = false; socket.destroy(); };
  const raw = frame => {
    if (!open || socket.destroyed) return;
    if (socket.writableLength > 48 * 1048576) return close(); // a frozen page isn't reading: let it reconnect instead of filling memory
    socket.write(frame);
  };
  const write = (op, buf) => raw(wsFrame(op, buf));
  const c = {
    send: (e, json, shared) => raw((shared && shared.ws) || (o => { if (shared) shared.ws = o; return o; })(wsFrame(1, Buffer.from('{"e":' + JSON.stringify(e) + ',"d":' + JSON.stringify(json) + '}')))),
    ping: () => write(1, Buffer.from('ping'))
  };
  let buf = Buffer.alloc(0);
  socket.on('data', d => {
    buf = Buffer.concat([buf, d]);
    while (buf.length >= 2) {
      const op = buf[0] & 15, masked = buf[1] & 128; let len = buf[1] & 127, off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      if (len > 1 << 20) return close();
      const need = off + (masked ? 4 : 0) + len; if (buf.length < need) return;
      const mask = masked ? buf.slice(off, off + 4) : null; const body = Buffer.from(buf.slice(off + (masked ? 4 : 0), need));
      if (mask) for (let i = 0; i < body.length; i++) body[i] ^= mask[i & 3];
      buf = buf.slice(need);
      if (op === 8) { write(8, Buffer.alloc(0)); return close(); }
      if (op === 9) write(10, body);
    }
  });
  socket.on('error', close);
  socket.on('close', () => { open = false; });
  addClient(c, url, { on: (ev, fn) => socket.on(ev, fn) }, req.headers['user-agent']);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  try {
    if (p === '/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      addClient({ send: (e, json) => res.write(`event: ${e}\ndata: ${json}\n\n`), ping: () => res.write(': ping\n\n') }, url, req, req.headers['user-agent']);
      return;
    }
    if (p.startsWith('/api/')) {
      if (req.method === 'GET' && p === '/api/config') return sendJson(res, 200, publicConfig());
      if (req.method === 'GET' && p === '/api/state') return sendJson(res, 200, snapshot());
      if (req.method === 'GET' && p === '/api/obs') return sendJson(res, 200, obs.status());
      // Guide tab: the guide that came with this version (docs/USER_GUIDE.md).
      if (req.method === 'GET' && p.startsWith('/api/tts/')) { const a = await alertVoice.audio(p.slice(9)); if (!a) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': a.type, 'Content-Length': a.buf.length, 'Cache-Control': 'no-store' }); return res.end(a.buf); }
      if (req.method === 'GET' && p === '/api/guide') { try { res.writeHead(200, { 'Content-Type': 'text/markdown; charset=utf-8', 'Cache-Control': 'no-store' }); return res.end(fs.readFileSync(path.join(ROOT, 'docs', 'USER_GUIDE.md'))); } catch (e) { return sendJson(res, 404, { error: 'Guide not found' }); } }
      if (/^\/api\/map\/(own|stitch)\//.test(p)) return mapGuide.stitchRoute(req, res, p, url, { readBody, sendJson }); // 🧩 built maps (map-stitch.js; before the JSON body is read)
      if (req.method === 'GET' && p === '/api/map/img') { try { const f = await mapGuide.img(url.searchParams.get('u') || ''); return serveFile(req, res, f.file); } catch (e) { res.writeHead(502, { 'Content-Type': 'text/plain' }); return res.end(e.message); } }
      if (req.method === 'GET' && p === '/api/map') return sendJson(res, 200, Object.assign(mapGuide.state(), { missables: mapGuide.missables(), guideUrl: mapGuide.guideUrl(), game: state.game ? { id: state.game.id, title: state.game.title, console: state.game.console } : null, achievements: state.game ? state.game.achievements.map(a => ({ id: a.id, title: a.title, type: a.type || '', earned: !!a.earned })) : [], presence: (state.user || {}).richPresence || '' }));
      if (req.method === 'GET' && p === '/api/map/frame') { try { return sendJson(res, 200, await mapGuide.frame(String(url.searchParams.get('who') || ''), String(url.searchParams.get('id') || ''))); } catch (e) { return sendJson(res, 200, { error: e.message }); } } // 📍 a picture of the game for the page that finds it on the map
      if (req.method === 'GET' && p === '/api/map/sources') { try { const r = await mapGuide.hereSources(true); return sendJson(res, 200, { list: r.list, auto: r.auto }); } catch (e) { return sendJson(res, 200, { list: [], auto: '', error: e.message }); } }
      if (p === '/api/map/death') { const r = mapGuide.markDeath({ at: url.searchParams.has('x') ? { x: url.searchParams.get('x'), y: url.searchParams.get('y') } : null }); return sendJson(res, 200, Object.assign({ error: r.ok ? undefined : require('./map-heat.js').why(r.why) }, r)); } // 💀 Stream Deck: a death at my spot (GET or POST)
      if (/^\/api\/map\/(next|prev|hide|show|step-next|step-back|here-toggle)$/.test(p)) { try { const w = p.slice(9); if (w === 'here-toggle') { mapGuide.c.here.enabled = !mapGuide.c.here.enabled; saveConfig(); mapGuide.emit(); broadcastConfig(); } else if (w === 'next') mapGuide.step(1); else if (w === 'prev') mapGuide.step(-1); else if (w === 'hide') mapGuide.hide(); else if (w === 'show') mapGuide.show(null); else mapGuide.moveStep(w === 'step-next' ? 1 : -1); return sendJson(res, 200, { ok: true }); } catch (e) { return sendJson(res, 400, { error: e.message }); } } // Stream Deck buttons (GET or POST)
      if (req.method === 'GET' && p === '/api/update') return sendJson(res, 200, Object.assign({}, updater.status, { notice: updateNotice }));
      if (req.method === 'GET' && p === '/api/launchbox') return sendJson(res, 200, lbStatus());
      if (req.method === 'GET' && p === '/api/prestream') return sendJson(res, 200, prestreamState());
      if (req.method === 'GET' && p === '/api/app') return sendJson(res, 200, Object.assign(AppWindow.status(config), url.searchParams.get('plan') ? { plan: AppWindow.plan(`http://localhost:${PORT}`, url.searchParams.get('plan'), process.platform, (config.app || {}).seen) } : {})); // 🖥️ (changes: POST, below; ?plan=auto|window: what opening would run)
      if (req.method === 'GET' && p === '/api/backup/media-size') return sendJson(res, 200, { count: mediaFiles(MEDIA).length, bytes: mediaSize(MEDIA) });
      if (req.method === 'GET' && p === '/api/backup') { // settings only, never passwords or keys
        if (url.searchParams.get('media') === '1') return backupMedia.send(res, exportSettings(), 'cheevo-studio-backup'); // settings + the media folder in one zip
        res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Disposition': `attachment; filename="cheevo-studio-settings-${new Date().toISOString().slice(0, 10)}.json"` });
        return res.end(JSON.stringify(exportSettings(), null, 1));
      }
      if (req.method === 'GET' && p === '/api/ffmpeg') return sendJson(res, 200, await FF.status());
      if (req.method === 'GET' && p === '/api/launchbox/search') {
        return sendJson(res, 200, lb.search(url.searchParams.get('q') || '', 40).map(g => ({ id: g.id, title: g.title, platform: g.platform, box: !!lb.art(g, 'box') })));
      }
      if (req.method === 'GET' && p === '/api/media') {
        const files = fs.readdirSync(MEDIA).filter(f => MEDIA_EXT.has(path.extname(f).toLowerCase())).map(f => ({ name: f, url: '/media/' + encodeURIComponent(f), ...(st => ({ size: st.size, at: Math.round(st.mtimeMs) }))(fs.statSync(path.join(MEDIA, f))) }));
        return sendJson(res, 200, files);
      }
      if (req.method !== 'POST') return sendJson(res, 404, { error: 'Unknown endpoint (or POST only)' });

      if (p === '/api/upload') {
        const name = path.basename(url.searchParams.get('name') || 'upload').replace(/[^\w.\- ]+/g, '_');
        const ext = path.extname(name).toLowerCase();
        if (!MEDIA_EXT.has(ext)) return sendJson(res, 400, { error: 'Unsupported file type ' + ext });
        const body = await readBody(req, 200 * 1024 * 1024);
        let final = name, i = 1;
        while (fs.existsSync(path.join(MEDIA, final))) final = name.replace(ext, `-${i++}${ext}`);
        fs.writeFileSync(path.join(MEDIA, final), body);
        return sendJson(res, 200, { url: '/media/' + encodeURIComponent(final), name: final });
      }

      if (p === '/api/restore/upload') { // a backup .zip (settings + media): the media waits until the import is confirmed
        try { return sendJson(res, 200, backupMedia.stage(await readBody(req, 1536 * 1024 * 1024))); }
        catch (e) { return sendJson(res, 400, { error: e.message === 'Too large' ? 'That zip is over 1.5 GB — too big to import here.' : e.message }); }
      }
      if (p === '/api/restore') { // { backup, preview } → what would change; { backup, parts } → bring those parts in
        try {
          const b = JSON.parse((await readBody(req, 50 * 1024 * 1024)).toString() || '{}');
          if (b.preview) return sendJson(res, 200, Object.assign(SB.preview(config, b.backup, { keepLocal: b.keepLocal !== false, defaults: Defaults.config() }), { missingMedia: SB.missingMedia(b.backup.config, n => fs.existsSync(path.join(MEDIA, path.basename(n)))) }));
          const media = b.mediaToken ? backupMedia.apply(b.mediaToken) : null;
          if (Array.isArray(b.parts) && !b.parts.length && media) return sendJson(res, 200, { ok: true, restored: [], media });
          safetyCopy();
          const poll = config.pollSeconds; // fixed in this edition
          const done = SB.restore(config, b.backup, Array.isArray(b.parts) ? b.parts : null, { keepLocal: b.keepLocal !== false, defaults: Defaults.config() }); // a full backup's RetroAchievements key comes along
          config.pollSeconds = poll;
          if (config.alerts && Array.isArray(config.alerts.styles)) config.alerts.styles = config.alerts.styles.map(s => Defaults.makeStyle(s));
          saveConfig(); broadcastConfig(); broadcastState(); writeLabels();
          if (done.some(k => ['account', 'tracking', 'username', 'trackSubsets', 'hardcoreOnly'].includes(k)) && config.username && config.apiKey && (state.status.running || config.autoStart)) tracker.start();
          return sendJson(res, 200, { ok: true, restored: done, media });
        } catch (e) { return sendJson(res, 400, { error: e.message }); }
      }
      const body = JSON.parse((await readBody(req, 5 * 1024 * 1024)).toString() || '{}');
      if (p === '/api/key/show') { // 👁 the eye button in the key boxes
        if (!keyReveal.allowed(req)) return sendJson(res, 403, { error: 'Keys can only be shown on the computer this app runs on (open it at localhost)' });
        const value = keyReveal.value(config, body.key, body.id); if (value === null) return sendJson(res, 400, { error: 'Unknown key' });
        if (!body.sure && obs && obs.streaming) return sendJson(res, 200, { live: true });
        res.setHeader('Cache-Control', 'no-store');
        return sendJson(res, 200, { value: body.typed ? '' : value });
      }
      if (p.startsWith('/api/map/')) { // 🗺️ map & guide
        const G = mapGuide, w = p.slice(9);
        try {
          if (w === 'find') { const r = await G.find(String(body.q || '')); G.s.results = r.slice(0, 60); G.s.index = 0; return sendJson(res, 200, { results: G.s.results.map(m => Object.assign({}, m, { src: G.imgUrl(m.url) })) }); }
          if (w === 'maps') { const l = await G.find(''); if (!G.s.results.length) G.s.results = l.slice(0, 60); return sendJson(res, 200, { maps: l.slice(0, 40).map(m => ({ label: m.label, url: m.url, src: G.imgUrl(m.url), source: m.source, credit: m.credit })), followed: G.s.followed }); } // 📍 every map of the game (the page checks the picture against each)
          if (w === 'open') { let m = null; if (body.index != null && G.s.results[+body.index]) { G.s.index = +body.index; m = G.s.results[G.s.index]; } else if (body.url) m = { label: body.label || 'Map', url: String(body.url), source: body.source || '', credit: body.credit || '' }; if (!m) throw new Error('No such map'); if (body.by === 'match' && G.c.followHold && G.s.followed === '' && G.s.map && G.s.visible) return sendJson(res, 200, Object.assign(G.state(), { held: true })); /* you picked this map yourself: leave it */ G.s.followed = body.by === 'match' ? 'Match: ' + m.label : ''; return sendJson(res, 200, G.show(m, { stay: body.by === 'match' })); }
          if (w === 'query') return sendJson(res, 200, await G.showQuery(String(body.q || '')));
          if (w === 'view') return sendJson(res, 200, { view: G.view(body) });
          if (w === 'pins') return sendJson(res, 200, { pins: G.pins(body.pins) });
          if (w === 'guide') return sendJson(res, 200, await G.showGuide(String(body.words || '')));
          if (w === 'guide-off') { G.hideGuide(); return sendJson(res, 200, { ok: true }); }
          if (w === 'guide-text') { const a = G.pickAch(String(body.words || '')); return sendJson(res, 200, { title: a ? a.title : '', text: a ? await G.guideFor(a).catch(e => '⚠ ' + e.message) : '', url: G.guideUrl() }); }
          if (w === 'steps') { if (!Array.isArray(body.list)) throw new Error('Type the steps first — one per line.'); return sendJson(res, 200, { steps: G.setSteps(body.title, body.list) }); } // typed steps only in this edition
          if (w === 'step') return sendJson(res, 200, { steps: G.moveStep(+body.d || 1) });
          if (w === 'steps-off') { G.clearSteps(); return sendJson(res, 200, { ok: true }); }
          if (w.startsWith('heat')) return sendJson(res, 200, G.heatApi(w, body)); // 💀🏆 map-heat.js
          if (w.startsWith('target-')) return sendJson(res, 200, await G.targetApi(w, body)); // 🎯 target pin / ⚠️ missable alarm (map-target.js)
          if (w === 'here') return sendJson(res, 200, G.report(body)); // 📍 what the page found
          if (w === 'here-test') return sendJson(res, 200, await G.frame('test', 'test', true));
          if (w.startsWith('follow-')) return sendJson(res, 200, await G.followApi(w, body)); // 🚪🧭🎮 map-follow.js
          if (w === 'library-check') return sendJson(res, 200, await G.libCheck(body.platform || '')); // 📚 map-library.js
          if (w === 'library-state') return sendJson(res, 200, G.libState());
          if (w === 'here-set') return sendJson(res, 200, G.setHere(+body.x, +body.y)); // 📍 I'm here (clicked on the preview)
          if (w === 'look-forget') return sendJson(res, 200, G.forgetLook());
          if (w === 'here-forget') { G.forgetHere(); return sendJson(res, 200, { ok: true }); }
          if (w === 'name') { const g = G.game(); if (!g) throw new Error('No game is being tracked.'); if (String(body.name || '').trim()) G.rememberName(g, String(body.name)); else G.forgetName(g); G.emit(); return sendJson(res, 200, { ok: true }); }
          if (w === 'test-follow') { G.lastPresence = ''; await G.onPresence(String(body.text || '')); return sendJson(res, 200, { map: G.s.map, followed: G.s.followed }); }
          return sendJson(res, 404, { error: 'Unknown map action' });
        } catch (e) { return sendJson(res, 400, { error: e.message }); }
      }
      if (p === '/api/tts/test') { // 📢 hear one alert's line
        const k = String(body.kind || 'rare'), V = alertVoice.c;
        const sample = { title: 'No Hits on Kraid', points: 25, unlockRate: 1.2, game: (state.game && state.game.title) || 'Super Metroid' };
        const was = V.kinds[k] && V.kinds[k].on; if (V.kinds[k]) V.kinds[k].on = true; const en = V.enabled; V.enabled = true;
        const line = alertVoice.line(k, sample); V.enabled = en; if (V.kinds[k]) V.kinds[k].on = was;
        if (!line) return sendJson(res, 400, { error: 'Nothing to say for that alert' });
        const sp = alertVoice.prepare(line);
        if (sp.url) { const a = await alertVoice.audio(sp.url.slice(9)); if (!a) return sendJson(res, 502, { error: 'The voice server didn’t answer — check its address' }); }
        return sendJson(res, 200, { line, speak: sp });
      }
      if (p === '/api/config') {
        const credsChanged = (body.username !== undefined && body.username !== config.username) || (body.apiKey && !body.apiKey.startsWith('••'));
        if (body.apiKey && body.apiKey.startsWith('••')) delete body.apiKey;
        delete body.pollSeconds; delete body.pollUnlock; // fixed at 30 s
        if (body.updates) { delete body.updates.hasToken; if (typeof body.updates.token === 'string') { if (body.updates.token.startsWith('••')) delete body.updates.token; else body.updates.token = body.updates.token.trim(); } }
        const styles = body.alerts && Array.isArray(body.alerts.styles) ? body.alerts.styles.map(s => Defaults.makeStyle(s)) : null;
        delete body.huntLists; // changed only through /api/hunt
        if (body.mapGuide) { delete body.mapGuide.vgName; delete body.mapGuide.lastShown; delete body.mapGuide.zoom; } // the map on screen per game: kept by the app
        if (body.mapGuide) delete body.mapGuide.vgName; // the name VGMaps uses for a game: changed only through /api/map/name
        if (body.mapGuide) delete body.mapGuide.heatData; // 💀🏆 marks on the maps: kept by the app (map-heat.js)
        if (body.mapGuide) { delete body.mapGuide.herePos; delete body.mapGuide.looks; delete body.mapGuide.away; } // 📍 spots found on each map: kept by the app (guide.js)
        if (body.mapGuide) delete body.mapGuide.targets; // 🎯 pins per game + map + achievement: kept by the app (map-target.js)
        if (body.alertVoice && typeof body.alertVoice.apiKey === 'string') { if (body.alertVoice.apiKey.startsWith('••')) delete body.alertVoice.apiKey; else body.alertVoice.apiKey = body.alertVoice.apiKey.trim(); }
        if (body.obs) { delete body.obs.hasPassword; if (typeof body.obs.password === 'string' && body.obs.password.startsWith('••')) delete body.obs.password; }
        Defaults.merge(config, body);
        if (styles) config.alerts.styles = styles;
        if (body.hardcoreOnly !== undefined && state.game) { applyEarned(state.game); }
        saveConfig(); broadcastConfig();
        if (body.overlays || body.focusId !== undefined || body.hardcoreOnly !== undefined) { broadcastState(); writeLabels(); }
        if (body.goal) checkGoal(true);
        if ((credsChanged || body.trackSubsets !== undefined) && state.status.running) tracker.start();
        if (body.obs) obs.configChanged();
        if (body.mapGuide) mapGuide.emit(); // the map overlay gets its new settings (📍 you are here on / off …)
        return sendJson(res, 200, publicConfig());
      }
      if (p === '/api/media/delete') {
        const name = path.basename(String(body.name || ''));
        const file = path.join(MEDIA, name);
        if (!name || !MEDIA_EXT.has(path.extname(name).toLowerCase()) || !fs.existsSync(file)) return sendJson(res, 404, { error: 'File not found' });
        fs.unlinkSync(file);
        // Styles that used it stop pointing at a file that no longer exists.
        const url = '/media/' + encodeURIComponent(name);
        for (const s of config.alerts.styles) {
          if (s.media && s.media.url === url) s.media.url = '';
          if (s.sound && s.sound.url === url) s.sound.url = '';
        }
        saveConfig(); broadcastConfig();
        return sendJson(res, 200, { ok: true, config: publicConfig() });
      }
      if (p === '/api/app') { // 🖥️ the app window: how start opens it, and “start when I log in” (app-window.js)
        if (req.method === 'POST') {
          const b = body || {};
          if (b.open && AppWindow.MODES.includes(b.open)) { config.app = Object.assign({}, config.app, { open: b.open }); saveConfig(); }
          if (b.seen === 'chrome' || b.seen === 'edge') { if ((config.app || {}).seen !== b.seen) { config.app = Object.assign({}, config.app, { seen: b.seen }); saveConfig(); AppWindow.setupIconStart(config); } } // the installed window says hello
          if (typeof b.iconStart === 'boolean') { config.app = Object.assign({}, config.app, { iconStart: b.iconStart }); saveConfig(); if (AppWindow.setupIconStart(config) !== b.iconStart) return sendJson(res, 500, { error: 'Windows didn’t accept the change' }); }
          if (b.login) { try { AppWindow.setLogin(!!b.login.on, !!b.login.open); } catch (e) { return sendJson(res, 500, { error: 'Couldn’t change the log-in item: ' + e.message }); } }
          if (b.openNow) AppWindow.openWindow(`http://localhost:${PORT}`, b.openNow === 'window' ? 'window' : 'auto', (config.app || {}).seen);
        }
        return sendJson(res, 200, AppWindow.status(config));
      }
      if (p === '/api/quit') {
        sendJson(res, 200, { ok: true });
        broadcast('quit', {});
        console.log('\n  Stopped from the Setup tab.\n');
        saveTrackerState();
        setTimeout(() => process.exit(0), 300);
        return;
      }
      if (p === '/api/start') { tracker.start(); return sendJson(res, 200, state.status); }
      if (p === '/api/stop') { tracker.stop(); return sendJson(res, 200, state.status); }
      if (p.startsWith('/api/obs/')) { // OBS cards: connect, test settings, try a rule, “back now”
        try {
          if (p === '/api/obs/connect') { obs.restart(); return sendJson(res, 200, obs.status()); }
          if (p === '/api/obs/test') { const C = config.obs; const pw = typeof body.password === 'string' && !body.password.startsWith('••') ? body.password : C.password; return sendJson(res, 200, await obs.test({ host: body.host || C.host, port: +body.port || C.port, password: pw })); }
          if (p === '/api/obs/fire') { await obs.fireRule(String(body.id)); return sendJson(res, 200, obs.status()); }
          if (p === '/api/obs/back') { await obs.back(); return sendJson(res, 200, obs.status()); }
        } catch (e) { return sendJson(res, 400, { error: e.message }); }
        return sendJson(res, 404, { error: 'Unknown OBS action' });
      }
      if (p === '/api/test-alert') { testAlert(body.kind || 'achievement', body); return sendJson(res, 200, { ok: true }); }
      if (p === '/api/switch-test') { broadcast('switch-test', { anim: body.anim || '', only: body.only || '' }); return sendJson(res, 200, { ok: true }); }
      if (p === '/api/list-test') { broadcast('list-test', {}); return sendJson(res, 200, { ok: true }); }
      if (p === '/api/replay') { if (state.lastAlerts.length) broadcast('alerts', { items: state.lastAlerts, test: true }); return sendJson(res, 200, { ok: state.lastAlerts.length > 0 }); }
      if (p === '/api/hunt') { // the achievement hunt list of a game: add / remove / toggle / move / clear / set
        const gid = Number(body.gameId) || (state.game && state.game.id); if (!gid) return sendJson(res, 400, { error: 'Start tracking a game first.' });
        let ids = huntIds(gid).slice(); const id = Number(body.id);
        if (body.action === 'add' && !ids.includes(id)) ids.push(id);
        else if (body.action === 'remove') ids = ids.filter(x => x !== id);
        else if (body.action === 'toggle') ids = ids.includes(id) ? ids.filter(x => x !== id) : ids.concat(id);
        else if (body.action === 'move') { const i = ids.indexOf(id), j = i + (+body.dir || 0); if (i >= 0 && j >= 0 && j < ids.length) [ids[i], ids[j]] = [ids[j], ids[i]]; }
        else if (body.action === 'clear') ids = [];
        else if (body.action === 'set' && Array.isArray(body.ids)) ids = body.ids;
        else if (body.action === 'test') { broadcast('hunt-test', { id: id || 0 }); return sendJson(res, 200, { ok: true }); }
        setHunt(gid, ids);
        return sendJson(res, 200, { hunt: huntState(gid) });
      }
      if (p === '/api/goal') {
        if (body.action === 'test') { const st = goalState(); broadcast('goal-test', Object.assign({}, st, { enabled: true })); return sendJson(res, 200, { ok: true }); }
        if (body.action === 'new-session') { session.newSession(); broadcastState(); }
        return sendJson(res, 200, { goal: checkGoal(true) });
      }
      if (p === '/api/focus') { config.focusId = Number(body.id) || 0; saveConfig(); broadcastConfig(); broadcastState(); writeLabels(); return sendJson(res, 200, { ok: true }); }
      if (p === '/api/launchbox/scan') {
        config.launchbox = config.launchbox || {};
        if (body.enabled !== undefined) config.launchbox.enabled = !!body.enabled;
        if (body.dir !== undefined) config.launchbox.dir = String(body.dir || '').trim().replace(/^"|"$/g, '').replace(/[\\/]+(LaunchBox|BigBox)\.exe$/i, '');
        saveConfig(); broadcastConfig();
        lbScan();
        if (state.game) { await attachLaunchBox(state.game); broadcastState(); }
        return sendJson(res, 200, lbStatus());
      }
      if (p === '/api/launchbox/override') {
        const id = Number(body.gameId) || (state.game && state.game.id);
        if (!id) return sendJson(res, 400, { error: 'No game' });
        config.launchbox.overrides = config.launchbox.overrides || {};
        if (body.lbId) config.launchbox.overrides[id] = String(body.lbId); else delete config.launchbox.overrides[id];
        saveConfig(); broadcastConfig();
        if (state.game && state.game.id === id) { await attachLaunchBox(state.game); broadcastState(); }
        return sendJson(res, 200, lbStatus());
      }
      if (p === '/api/prestream/play') { try { return sendJson(res, 200, prestreamPlay(String(body.id || ''))); } catch (e) { return sendJson(res, e.status || 500, { error: e.message }); } }
      if (p === '/api/clear-alerts') { broadcast('clear', {}); return sendJson(res, 200, { ok: true }); }
      if (p === '/api/ffmpeg/install') return sendJson(res, 200, await FF.install());
      if (p === '/api/media/convert') {
        try { const url = await toWebm(decodeURIComponent(String(body.url || body.name || '').replace(/^\/media\//, ''))); return sendJson(res, 200, { url }); }
        catch (e) { return sendJson(res, 400, { error: e.message }); }
      }
      if (p === '/api/bake') {
        try { return sendJson(res, 200, { url: await bake(decodeURIComponent(String(body.url || '').replace(/^\/media\//, '')), body.key || {}) }); }
        catch (e) { return sendJson(res, 400, { error: e.message }); }
      }
      if (p === '/api/update/check') return sendJson(res, 200, await updater.check());
      if (p === '/api/update/apply') {
        sendJson(res, 200, { ok: true });
        if (!updater.status.available) await updater.check();
        if (updater.status.available && await updater.apply()) restartAfterUpdate();
        return;
      }
      if (p === '/api/update/dismiss') { updateNotice = null; return sendJson(res, 200, { ok: true }); }
      if (p === '/api/reset-styles') { config.alerts.styles = Defaults.presetStyles(); saveConfig(); broadcastConfig(); return sendJson(res, 200, publicConfig()); }
      return sendJson(res, 404, { error: 'Unknown endpoint' });
    }
    if (p.startsWith('/launchbox/')) {
      // /launchbox/art/<raGameId>/<type>  (current game's art)   /launchbox/file/<lbGameId>/<type>  (picker thumbnails)
      const [, , kind, id, type] = p.split('/');
      let file = '';
      if (kind === 'art') file = (lbFiles.get(Number(id)) || {})[type] || '';
      else if (kind === 'file' && lb.byId.has(decodeURIComponent(id || ''))) file = lb.art(lb.byId.get(decodeURIComponent(id)), type);
      if (!file || !lb.owns(file)) { res.writeHead(404); return res.end('Not found'); }
      return serveFile(req, res, file);
    }
    if (p.startsWith('/media/')) { const f = safeJoin(MEDIA, p.slice(7)); return f ? serveFile(req, res, f) : (res.writeHead(403), res.end()); }
    if (p === '/' || p === '/control') return serveFile(req, res, path.join(PUBLIC, 'control.html'));
    if (p.startsWith('/overlay/')) { if (!OVERLAY_TYPES.has(p.split('/')[2] || '')) { res.writeHead(404); return res.end('Not found'); } return serveFile(req, res, path.join(PUBLIC, 'overlay.html')); }
    const f = safeJoin(PUBLIC, p.slice(1));
    return f ? serveFile(req, res, f) : (res.writeHead(403), res.end());
  } catch (e) {
    console.error('[http]', e);
    if (!res.headersSent) sendJson(res, 500, { error: e.message });
  }
});

// ---------------------------------------------------------------- updates
const updater = new Updater({ onStatus: s => broadcast('update', s), getToken: () => (config.updates || {}).token || '' });
// Launched from start.bat / start.sh, which start the app again when it exits with code 75.
const LAUNCHER = !!process.env.CHEEVO_LAUNCHER;
const BACKGROUND = !!process.env.CHEEVO_BACKGROUND;
function restartAfterUpdate() {
  saveTrackerState();
  if (BACKGROUND) {
    // Start the new version (it waits for this one to let go of the port), then leave.
    console.log(`\n  Updated to ${updater.status.current} — restarting…\n`);
    broadcast('update', Object.assign({}, updater.status, { restarting: true }));
    setTimeout(() => { spawnBackground({ CHEEVO_RESTART: '1' }); server.close(); process.exit(0); }, 500);
    return;
  }
  if (!LAUNCHER) {
    // Started some other way (e.g. "node server.js"): pages already reload with the new files; the server part
    // waits for a manual restart.
    console.log(`\n  Updated to ${updater.status.current}. Restart Cheevo Studio to finish the update.\n`);
    return;
  }
  console.log(`\n  Updated to ${updater.status.current} — restarting…\n`);
  broadcast('update', Object.assign({}, updater.status, { restarting: true }));
  setTimeout(() => { server.close(); process.exit(75); }, 500);
}
// "What's new" notice: remember the version that last ran; if it changed, the app was just updated.
let updateNotice = null;
(() => {
  const f = path.join(ROOT, '.update-version'), cur = require('./package.json');
  let prev = ''; try { prev = fs.readFileSync(f, 'utf8').trim(); } catch (e) { /* first run */ }
  if (prev && prev !== cur.version) {
    const changes = Object.entries(cur.cheevoChanges || {}).filter(([v]) => newerThan(v, prev) && !newerThan(v, cur.version)).sort((a, b) => newerThan(a[0], b[0]) ? -1 : 1);
    updateNotice = { from: prev, to: cur.version, changes };
    console.log(`  Updated from ${prev} to ${cur.version}.`);
  }
  try { fs.writeFileSync(f, cur.version); } catch (e) { /* read-only folder */ }
  function newerThan(a, b) { const pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0); } return false; }
})();
// Automatic updates: checked once, shortly after the app starts — never in the middle of a stream. An update found
// then is installed as soon as no alert has played for a minute. (“Check for updates” on the Setup tab works any time.)
async function autoUpdate() {
  if (config.updates && config.updates.auto === false) return;
  await updater.check();
  if (!updater.status.available) return;
  const tryInstall = async () => {
    if (config.updates && config.updates.auto === false) return;
    if (Date.now() - lastAlertAt < 60000) return setTimeout(tryInstall, 30000);
    if (await updater.apply()) restartAfterUpdate();
  };
  tryInstall();
}
setTimeout(autoUpdate, Number(process.env.CHEEVO_UPDATE_DELAY_MS) || 20000);
// Left running for days (the app window, “start when I log in”): look again every 6 hours — installed only while
// you're not live and no alert has played for 10 minutes, so never in the middle of a stream.
setInterval(async () => {
  if ((config.updates && config.updates.auto === false) || updater.status.installing) return;
  const live = () => { try { return !!(obs && obs.streaming); } catch (e) { return false; } };
  if (live()) return;
  try { await updater.check(); } catch (e) { return; }
  if (!updater.status.available) return;
  const tryInstall = async () => {
    if (config.updates && config.updates.auto === false) return;
    if (live() || Date.now() - lastAlertAt < 600000) return setTimeout(tryInstall, 5 * 60000);
    if (await updater.apply()) restartAfterUpdate();
  };
  tryInstall();
}, Number(process.env.CHEEVO_UPDATE_EVERY_MS) || 6 * 3600 * 1000).unref();

// Already running (start.bat double-clicked twice, or an old window left open): say so instead of crashing.
let listenTries = 0;
server.on('error', e => {
  // A restart after an update: the old copy is still letting go of the port, so wait for it (up to ~15 s).
  if (e.code === 'EADDRINUSE' && process.env.CHEEVO_RESTART && listenTries++ < 30) { setTimeout(() => server.listen(PORT, HOST), 500); return; }
  if (e.code === 'EADDRINUSE') {
    console.log(`\n  Cheevo Studio is already running on port ${PORT}.`);
    console.log(`  Use the browser tab at http://localhost:${PORT} (refresh it to pick up updates),`);
    console.log('  or close the other black Cheevo Studio window first and start this one again.\n');
    process.exit(0);
  }
  throw e;
});
lbScan();
server.on('upgrade', (req, socket) => { try { wsAccept(req, socket); } catch (e) { socket.destroy(); } });
server.listen(PORT, HOST, () => {
  console.log(`\n  Cheevo Studio running → http://localhost:${PORT}\n  Overlays: http://localhost:${PORT}/overlay/<alerts|focus|hunt|goal|recent|list|user|game|progress|presence|media|map>\n`);
  if (config.autoStart && config.username && config.apiKey) tracker.start();
  setTimeout(() => AppWindow.setupIconStart(config), 1500); // 🖥️ the app window's icon can start the app
});
