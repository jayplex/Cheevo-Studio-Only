// 🎯 Target pin, ➰ the way there and ⚠️ the missable alarm — for the 🗺️ Map & guide overlay (a mixin on guide.js).
//  • 🎯 Target pin: you place it where your target achievement is by clicking the app's map preview (✋). Kept per game +
//    map + achievement (config.mapGuide.targets — kept by the app, the settings form never overwrites it). The saved pin
//    of your Focus achievement comes up by itself when its map is on screen.
//  • ➰ The overlay draws a moving dotted line from 📍 you-are-here to the 🎯 pin, and an edge arrow + "→ right, ↑ up"
//    chip when the pin is off-screen (public/js/map-target-ui.js).
//  • ⚠️ Missable alarm: when you get somewhere new (Rich Presence's place words or the map on screen), locked missable
//    achievements whose words / guide text name that place come up as a card for a few seconds. Once per place per run
//    of the app (a stream session). Challenge achievements too, if you like.
// Settings: config.mapGuide.target (defaults below, also in public/js/defaults.js).
'use strict';

const TARGET_DEFAULTS = {
  enabled: true, autoFocus: true, color: '#3ddcff', size: 34, route: true, routeAnim: true, edge: true,
  miss: true, missSec: 12, missChallenge: false, missOnly: false, missBoss: true, missSecret: true, missPower: true, missPos: 'map'
};
const norm = s => String(s || '').toLowerCase().replace(/&amp;/g, '&').replace(/['’]s\b/g, '').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const STOP = /^(the|and|for|with|from|into|this|that|your|you|are|was|get|got|all|any|its|his|her|where|wheres|what|whats|how|find|show|tell|me|my|map|pin|achievement|cheevo|can|does|did|is|it|on|in|at|of|to|go|located|place|spot)$/;
const askWords = s => norm(s).split(' ').filter(w => w.length >= 3 && !STOP.test(w));
const PLACE_GENERIC = /^(area|stage|level|world|room|zone|lives?|tanks?|with|from|into|playing|game|maps?|screen|seen|rich|presence|enemies|enemy|items?|part|round|section|floor|full|ingame|score|time|points?|health|life|menu|title|paused|loading)$/;
// Words that name a place in Rich Presence / the map (“In Plant's Forgotten Area” → plant, forgotten …).
const placeWords = s => String(s || '').toLowerCase().replace(/['’]s\b/g, '').split(/[^\p{L}]+/u).map(norm).filter(w => w.length >= 4 && !PLACE_GENERIC.test(w));
const isMissable = a => /missable/i.test((a && a.type) || '');
// ⚠️ “Only warn about”: kinds of achievement, from the title + description (any locked one of these kinds, labelled missable or not).
const MISS_KINDS = {
  boss: a => /\b(without|no|never)\s+(taking\s+|getting\s+|being\s+)?(any\s+)?(damage|hit|hits|hurt)\b|\bdamage(less|-free)\b|\bno[- ]?damage\b|\bhitless\b|\bflawless\b|\bwithout\s+(being|getting)\s+(hit|touched|damaged)\b/i.test(a._t) && /\b(boss|defeat|beat|kill|destroy|vanquish|slay|best)\b/i.test(a._t),
  secret: a => /\b(secret|hidden)\b/i.test(a._t),
  power: a => /\bpower[- ]?ups?\b|\bupgrades?\b|\benergy tanks?\b|\b[es]-?tanks?\b|\bsub-?tanks?\b|\bheart (containers?|pieces?)\b|\bpieces? of heart\b|\blife (ups?|containers?|capsules?)\b|\bheart tanks?\b/i.test(a._t)
};
const missKind = (a, C) => { a._t = `${a.title || ''} ${a.description || ''}`; return (C.missBoss !== false && MISS_KINDS.boss(a)) || (C.missSecret !== false && MISS_KINDS.secret(a)) || (C.missPower !== false && MISS_KINDS.power(a)); };
// A challenge: an achievement with a condition on top of just doing something (no damage, no items, a time limit, only …).
const CHALLENGE = /\b(without|no[- ](damage|hit|hits|death|deaths|items?|weapons?|upgrades?|special|buster|jump|dash|slide|charge|continues?|e-?tanks?|healing|magic)|never|don'?t|do not|only (the|use|using|with)|using only|under \d+|within \d+|in less than|less than \d+|before the timer|flawless|perfect|deathless|hitless|pacifist|minimal|low%|speed ?run|at least \d+ (lives|health)|full health|max(imum)? health|single life|one life|first try)\b/i;
const isChallenge = a => CHALLENGE.test(`${(a && a.title) || ''} ${(a && a.description) || ''}`);
const cut = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n).replace(/\s+\S*$/, '') + '…' : t; };
const short = t => cut(t, 22);
const has = (text, w) => (' ' + text + ' ').includes(' ' + w + ' ');
const pct = v => v == null || v === '' || !isFinite(+v) ? null : Math.round(Math.max(0, Math.min(100, +v)) * 10) / 10;
// Where on the map, in words: "near the top right", "in the middle".
function whereWords(x, y) { const v = y < 34 ? 'top' : y > 66 ? 'bottom' : '', h = x < 34 ? 'left' : x > 66 ? 'right' : ''; return v || h ? `near the ${[v, h].filter(Boolean).join(' ')}` : 'in the middle'; }
// Which way from one spot to another (both in % of the map): { dx, dy, dist (% of the map's diagonal, by its shape), arrows }.
function direction(from, to, ratio) {
  const dx = to.x - from.x, dy = to.y - from.y, r = ratio || 1, dist = Math.round(Math.hypot(dx * r, dy) / Math.hypot(100 * r, 100) * 1000) / 10;
  const h = dx > 3 ? '→ right' : dx < -3 ? '← left' : '', v = dy < -3 ? '↑ up' : dy > 3 ? '↓ down' : '';
  return { dx, dy, dist, arrows: [h, v].filter(Boolean).join(', ') };
}

module.exports = function (Guide) {
  Guide.missKind = missKind; // ⚠️ “Only warn about” (tests)
  const P = Guide.prototype;
  Guide.DEFAULTS.target = TARGET_DEFAULTS; // filled into config.mapGuide.target by tc()
  Object.assign(Guide, { TARGET_DEFAULTS, whereWords, direction, targetWords: askWords, isChallenge });

  P.tc = function () { const c = this.c, t = c.target = (c.target && typeof c.target === 'object') ? c.target : {}; for (const k in TARGET_DEFAULTS) if (t[k] === undefined) t[k] = TARGET_DEFAULTS[k]; return t; };
  P.targetStore = function (gid) { const c = this.c; if (!c.targets || typeof c.targets !== 'object') c.targets = {}; return gid == null ? c.targets : (c.targets[gid] = c.targets[gid] || {}); };

  // ---------------------------------------------------------------- hooks on the Guide's own methods
  const state0 = P.state;
  P.state = function () {
    const st = state0.call(this);
    if (st.settings) delete st.settings.targets; // per-game data stays on the server
    try { st.target = this.targetPin(); } catch (e) { st.target = null; }
    st.missAlarm = this.missAlarm && Date.now() < this.missAlarm.until ? this.missAlarm : null;
    return st;
  };
  const emit0 = P.emit;
  P.emit = function () {
    const r = emit0.apply(this, arguments), url = (this.s.map && this.s.map.url) || '';
    if (url !== (this.missMapSeen || '')) { this.missMapSeen = url; if (url) this.missSoon(); } // a new map on screen: a new place
    return r;
  };
  const pres0 = P.onPresence;
  P.onPresence = async function (text) {
    const r = await pres0.apply(this, arguments);
    this.presence = String(text || ''); // where Rich Presence says you are (for the ⚠️ alarm)
    if (String(text || '') !== (this.missPresSeen || '')) { this.missPresSeen = String(text || ''); this.missSoon(); }
    return r;
  };

  // ---------------------------------------------------------------- 🎯 the target pin
  // The achievement the pin is for: the one you placed last (until cleared), else the Focus achievement (autoFocus).
  P.targetId = function () {
    const g = this.game(); if (!g) return null;
    const T = this.tgt && this.tgt.gameId === g.id ? this.tgt : null;
    if (T && T.id != null && !T.off) return T.id;
    if (!this.tc().autoFocus) return null;
    const f = this.o.focus && this.o.focus(); if (!f || f.id == null) return null;
    return T && T.off && T.id === f.id ? null : f.id;
  };
  P.targetPin = function () {
    const C = this.tc(), g = this.game(), m = this.s.map; if (!C.enabled || !g || !m) return null;
    const id = this.targetId(); if (id == null) return null;
    const spot = ((this.targetStore(g.id)[m.url]) || {})[id]; if (!spot || spot.none || spot.x == null) return null;
    const a = (g.achievements || []).find(x => x.id === id) || {};
    return { id, title: a.title || spot.title || '', label: short(a.title || spot.title || ''), description: a.description || '', x: spot.x, y: spot.y, sure: spot.sure, why: spot.why || '', by: spot.by || 'you', earned: !!a.earned, unsure: false, map: m.url };
  };
  P.keepSpot = function (gid, url, id, spot) {
    const all = this.targetStore(gid), per = all[url] = all[url] || {};
    per[id] = spot;
    const ks = Object.keys(all); if (ks.length > 100) delete all[ks[0]]; // oldest maps out
    const ids = Object.keys(per); if (ids.length > 300) delete per[ids[0]];
    this.save();
  };
  // The achievement asked for: words → the locked one that fits best (title words count most), else any; none → Focus.
  P.targetPick = function (words) {
    const g = this.game(); if (!g) return null;
    const w = String(words || '').trim(), focus = () => (this.o.focus && this.o.focus()) || null;
    if (!w || /^(focus|this|that|it|target|this one)$/i.test(w)) return focus();
    const all = g.achievements || [];
    if (/^\d+$/.test(w)) { const a = all.find(x => String(x.id) === w); if (a) return a; }
    const q = askWords(w); if (!q.length) return focus();
    const score = a => {
      const t = norm(a.title), d = norm(a.description); let s = t === norm(w) ? 20 : 0;
      for (const x of q) { if (has(t, x)) s += 3; else if (t.includes(x)) s += 2; if (has(d, x)) s += 1; else if (d.includes(x)) s += 0.5; }
      return s;
    };
    const best = l => l.map(a => [score(a), a]).filter(x => x[0] >= 1).sort((x, y) => y[0] - x[0])[0];
    const b = best(all.filter(a => !a.earned)) || best(all);
    return b ? b[1] : (this.pickAch ? this.pickAch(w) : null);
  };
  // 🎯 Placed or moved by you (a click on the app's preview). id: the achievement (default: the one the pin is for / Focus).
  P.setTarget = function (x, y, id) {
    const g = this.game(), m = this.s.map; if (!g) throw new Error('No game is being tracked.'); if (!m) throw new Error('Show a map first.');
    const all = g.achievements || [], aid = id != null && id !== '' ? (all.find(a => String(a.id) === String(id)) || {}).id : (this.targetPin() || {}).id != null ? this.targetPin().id : this.targetId();
    if (aid == null) throw new Error('Pick the achievement first (here or on the Focus tab).');
    const a = all.find(z => z.id === aid) || {};
    this.keepSpot(g.id, m.url, aid, { x: pct(x), y: pct(y), sure: 1, why: 'placed by you', by: 'you', title: a.title || '', at: Date.now() });
    this.tgt = { gameId: g.id, id: aid, by: 'you' }; this.emit();
    return this.targetPin();
  };
  P.clearTarget = function () { const g = this.game(), pin = this.targetPin(), id = pin ? pin.id : this.targetId(); this.tgt = g ? { gameId: g.id, id, off: true } : null; this.emit(); return { ok: true }; };
  P.forgetTarget = function () {
    const g = this.game(), m = this.s.map, id = (this.targetPin() || {}).id != null ? this.targetPin().id : this.targetId();
    if (g && m && id != null) { const per = this.targetStore(g.id)[m.url]; if (per) { delete per[id]; if (!Object.keys(per).length) delete this.targetStore(g.id)[m.url]; this.save(); } }
    return this.clearTarget();
  };

  // ---------------------------------------------------------------- ⚠️ missable alarm
  P.missSoon = function () { clearTimeout(this.missT); this.missT = setTimeout(() => this.missCheck().catch(e => this.note('⚠️ missable alarm: ' + e.message)), +this.missDelay || 300); if (this.missT.unref) this.missT.unref(); };
  // Where you are, in words: Rich Presence and the map's name.
  P.missPlace = function () {
    const st = (this.o.state && this.o.state()) || {}, pres = this.presence || ((st.user || {}).richPresence) || '';
    const m = this.s.map;
    return { pres, label: m ? String(m.label || '').replace(/\([^)]*\)/g, ' ').trim() : '', area: '' };
  };
  P.missCheck = async function (force) {
    const C = this.tc(), g = this.game(); if (!g || !C.enabled || (!C.miss && !force)) return null;
    if (this.missBusy) { this.missAgain = true; return null; }
    this.missBusy = true;
    try {
      const all = g.achievements || [], P0 = this.missPlace(), text = [P0.pres, P0.label, P0.area].filter(Boolean).join(' · ');
      const gameWords = new Set(placeWords(g.title));
      // words most of the game's achievements use (the hero's name …) don't tell a place apart
      const common = w => all.length >= 10 && all.filter(a => has(norm(a.title + ' ' + a.description), w)).length > all.length * 0.4;
      const words = [...new Set(placeWords([P0.pres, P0.label, P0.area].join(' ')))].filter(w => !gameWords.has(w) && !common(w));
      if (!words.length) return null;
      const key = g.id + '|' + words.slice().sort().join(' ');
      if (key === this.missKey && !force) return null; this.missKey = key;
      const list = all.filter(a => !a.earned && (C.missOnly ? missKind(a, C) : (isMissable(a) || (C.missChallenge && isChallenge(a))))); // “Only warn about” picks the kinds itself
      if (!list.length) return null;
      const hits = new Map();
      for (const a of list) {
        let w = words.find(x => has(norm(a.title + ' ' + a.description), x));
        if (!w && Date.now() > (this.missGuideOff || 0)) { try { const gt = norm(await this.guideFor(a)); w = gt && words.find(x => has(gt, x)); } catch (e) { this.missGuideOff = Date.now() + 10 * 60000; } } // the guide can't be read: not again for a while
        if (w) hits.set(a.id, { a, why: w });
      }
      this.missSeen = this.missSeen || new Set();
      const fresh = [...hits.values()].filter(h => force || !this.missSeen.has(key + '|' + h.a.id));
      if (!fresh.length) return null;
      for (const h of fresh) this.missSeen.add(key + '|' + h.a.id);
      return this.missShow(fresh.map(h => h.a), cut(text, 80));
    } finally { this.missBusy = false; if (this.missAgain) { this.missAgain = false; this.missSoon(); } }
  };
  P.missShow = function (list, place) {
    const C = this.tc(), sec = Math.max(3, Math.min(120, +C.missSec || 12));
    const items = list.slice(0, 4).map(a => ({ id: a.id, title: a.title, description: a.description || '', badge: a.badge || '', missable: isMissable(a), challenge: !isMissable(a) && isChallenge(a) }));
    this.missAlarm = { at: Date.now(), until: Date.now() + sec * 1000, sec, place: place || '', items, pos: C.missPos || 'map' };
    clearTimeout(this.missHideT); this.missHideT = setTimeout(() => { this.missAlarm = null; this.emit(); }, sec * 1000 + 50); if (this.missHideT.unref) this.missHideT.unref();
    this.emit();
    this.note('⚠️ Don’t leave without: ' + items.map(i => `${i.title} — ${i.description}`).join(' · '));
    return this.missAlarm;
  };
  P.missTest = function () {
    const g = this.game(), l = g ? (g.achievements || []).filter(a => isMissable(a) && !a.earned) : [];
    return this.missShow(l.length ? l.slice(0, 2) : [{ id: 0, title: 'Knight Lifer', description: 'Collect the 1-Up in Knight Man’s stage', type: 'missable' }], 'Test');
  };

  // POST /api/map/target-… (server.js)
  P.targetApi = async function (w, b) {
    b = b || {};
    if (w === 'target-set') return { pin: this.setTarget(b.x, b.y, b.id) };
    if (w === 'target-clear') return this.clearTarget();
    if (w === 'target-forget') return this.forgetTarget();
    if (w === 'target-miss-test') return { alarm: this.missTest() };
    if (w === 'target-miss-check') return { alarm: await this.missCheck(true) };
    if (w === 'target-miss-reset') { this.missSeen = new Set(); this.missKey = ''; return { ok: true }; }
    throw new Error('Unknown target action');
  };
};
