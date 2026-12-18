// 💀🏆 Heatmap on the map (a mixin for guide.js's Guide): every death and every achievement unlock is marked at the
// 📍 you-are-here spot on the map on screen, so the overlay can show death hotspots (a soft red heat layer, or 💀 icons
// with counts when zoomed in) and little achievement badges where they unlocked.
//  • Deaths: the AI death watch (ai-vision.js onDeath → markDeath), !death in chat, the Stream Deck address
//    /api/map/death and the "+💀 here" button. Unlocks: server.js emitAlerts → onUnlocks(alerts).
//  • A mark needs a known spot: the picture match (or the AI map watch) found you on the map on screen within the
//    last 30 seconds (heat.lostSec). No spot → nothing is marked (the reply says why).
// Settings: config.mapGuide.heat. Kept by the app (the settings form never overwrites it, and it isn't sent to the
// browser with the config): mapGuide.heatData[gameId][mapUrl] = { label, marks: [{ k: 'death'|'unlock', x, y (% of the
// map), t, s (stream session id), w (screen width, % of the map), a (area name), id, title, badge }] } — the newest
// `max` marks per map (500), oldest out.
'use strict';

const HEAT = {
  enabled: true, deaths: 'stream', unlocks: true, style: 'auto', opacity: 0.65, size: 1, titles: 3, max: 500, lostSec: 30,
  trigger: '!death', perm: 'mods', statsTrigger: '!deaths', format: '💀 {count} deaths in {map}{near}'
};
const clamp = v => Math.round(Math.max(0, Math.min(100, +v)) * 10) / 10;
const fill = (tpl, t) => String(tpl || '').replace(/\{(\w+)\}/g, (m, k) => (k in t && t[k] != null ? t[k] : m));

module.exports = function (Guide) {
  Guide.DEFAULTS.heat = HEAT; Guide.HEAT = HEAT; // the `c` getter copies missing top-level defaults in
  if (Array.isArray(Guide.KEEP) && !Guide.KEEP.includes('heatData')) Guide.KEEP.push('heatData'); // main edition: kept like pins & notes
  const P = Guide.prototype;

  P.heatC = function () { const a = this.c; if (!a.heat || typeof a.heat !== 'object') a.heat = {}; for (const k in HEAT) if (a.heat[k] === undefined) a.heat[k] = HEAT[k]; return a.heat; };
  P.heatAll = function () { const a = this.c; if (!a.heatData || typeof a.heatData !== 'object' || Array.isArray(a.heatData)) a.heatData = {}; return a.heatData; };
  // The stream session marks belong to (server.js sets heatSession; without it: since the app started).
  P.heatSid = function () { let s = ''; try { s = this.heatSession ? String(this.heatSession() || '') : ''; } catch (e) { /* not ready */ } return s || this.heatBoot || (this.heatBoot = 'run-' + Date.now().toString(36)); };
  P.heatMarks = function () { const g = this.game(), url = this.s.map && this.s.map.url; return g && url ? (((this.heatAll()[g.id] || {})[url] || {}).marks || []) : []; };

  // 📍 Where you are now, if it's known: found on the map on screen within the last lostSec seconds.
  P.heatSpot = function () {
    const url = this.s.map && this.s.map.url; if (!url) return null;
    const H = this.hereState(), G = this.heatGood, lim = Math.max(1, +this.heatC().lostSec || 30) * 1000;
    if (H.x == null || H.y == null || !G || G.map !== url || Date.now() - G.at > lim) return null;
    return { x: H.x, y: H.y, w: H.rect && +H.rect.w > 0 ? +H.rect.w : 0, area: H.area || '' };
  };
  // the picture match found you → the spot is fresh
  const report = P.report;
  P.report = function () { const out = report.apply(this, arguments); if (out && out.ok && this.s.map) this.heatGood = { map: this.s.map.url, at: Date.now() }; return out; };
  if (P.askAi) { // the AI map watch's rough spot counts too
    const ask = P.askAi;
    P.askAi = async function () { const r = await ask.apply(this, arguments); if (r && r.x != null && this.s.map) this.heatGood = { map: this.s.map.url, at: Date.now() }; return r; };
  }

  // One mark at the spot (or at `at` = { x, y } for a mark placed by hand). → { ok, why?, mark, deaths, deathsNow }
  P.heatMark = function (kind, extra, at, quiet) {
    if (this.syncGame) this.syncGame();
    const C = this.heatC(), g = this.game(), url = this.s.map && this.s.map.url;
    if (!C.enabled) return { ok: false, why: 'off' };
    if (!g) return { ok: false, why: 'no game' };
    if (!url) return { ok: false, why: 'no map' };
    const spot = at && at.x != null && at.y != null && isFinite(+at.x) && isFinite(+at.y) ? { x: clamp(at.x), y: clamp(at.y), w: 0, area: '' } : this.heatSpot();
    if (!spot) return { ok: false, why: 'no spot' };
    const m = { k: kind, x: spot.x, y: spot.y, t: Date.now(), s: this.heatSid() };
    if (spot.w) m.w = Math.round(spot.w * 10) / 10;
    if (spot.area) m.a = String(spot.area).slice(0, 60);
    if (extra) { if (extra.id != null) m.id = extra.id; if (extra.title) m.title = String(extra.title).slice(0, 80); if (extra.badge) m.badge = String(extra.badge).slice(0, 300); }
    const all = this.heatAll(), per = all[g.id] = (all[g.id] && typeof all[g.id] === 'object') ? all[g.id] : {};
    const cur = per[url] && Array.isArray(per[url].marks) ? per[url] : { marks: [] };
    delete per[url]; per[url] = cur; cur.label = this.s.map.label || cur.label || ''; // newest map last (the oldest map goes first when there are too many)
    cur.marks.push(m);
    const max = Math.max(10, Math.min(5000, Math.round(+C.max) || 500)); if (cur.marks.length > max) cur.marks.splice(0, cur.marks.length - max);
    const ks = Object.keys(per); if (ks.length > 100) delete per[ks[0]];
    const gs = Object.keys(all); if (gs.length > 60) delete all[gs[0]];
    this.save(); if (!quiet) this.emit();
    const d = cur.marks.filter(x => x.k === 'death');
    return { ok: true, mark: m, deaths: d.length, deathsNow: d.filter(x => x.s === m.s).length, map: cur.label };
  };
  P.markDeath = function (o) { return this.heatMark('death', null, o && o.at); };
  // Achievement unlocks (server.js emitAlerts): a 🏆 mark for each achievement, at the spot.
  P.onUnlocks = function (alerts) {
    const out = [];
    for (const a of alerts || []) if (a && a.kind === 'achievement' && a.achievement) { const A = a.achievement; out.push(this.heatMark('unlock', { id: A.id, title: A.title, badge: A.badge }, null, true)); }
    if (out.some(r => r.ok)) this.emit();
    return out;
  };
  P.heatClear = function () {
    const g = this.game(), url = this.s.map && this.s.map.url, all = this.heatAll();
    if (!g || !url) throw new Error('Show a map first.');
    const n = ((all[g.id] || {})[url] || { marks: [] }).marks.length;
    if (all[g.id]) { delete all[g.id][url]; if (!Object.keys(all[g.id]).length) delete all[g.id]; }
    this.save(); this.emit(); return { cleared: n };
  };

  // Where the deaths pile up: the mark with the most others close by (within ~6% of the map), and a name for the place —
  // the area the AI named there, a labelled pin / route point near it, or a part of the map ("the top left").
  P.heatNear = function (list) {
    if (!list.length) return null;
    const key = list.length + '|' + list[list.length - 1].t + '|' + list[0].t + '|' + JSON.stringify([this.s.pins, this.s.route]);
    if (this.heatNearKey === key) return this.heatNearHit;
    let best = null;
    for (const a of list) {
      let n = 0, sx = 0, sy = 0; const near = [];
      for (const b of list) if (Math.abs(a.x - b.x) <= 6 && Math.abs(a.y - b.y) <= 6) { n++; sx += b.x; sy += b.y; near.push(b); }
      if (!best || n > best.n) best = { n, x: Math.round(sx / n * 10) / 10, y: Math.round(sy / n * 10) / 10, near };
    }
    const areas = {}; for (const b of best.near) if (b.a) areas[b.a] = (areas[b.a] || 0) + 1;
    let place = Object.keys(areas).sort((p, q) => areas[q] - areas[p])[0] || '';
    if (!place) {
      const spots = [].concat(this.s.pins || [], this.s.route || []).filter(p => p && p.label);
      let d0 = 12; for (const p of spots) { const d = Math.hypot(p.x - best.x, p.y - best.y); if (d < d0) { d0 = d; place = p.label; } }
    }
    if (!place) {
      const v = best.y < 33 ? 'top' : best.y > 67 ? 'bottom' : '', h = best.x < 33 ? 'left' : best.x > 67 ? 'right' : '';
      place = v || h ? `the ${[v, h].filter(Boolean).join(' ')} of the map` : 'the middle of the map';
    }
    const hit = { x: best.x, y: best.y, n: best.n, place };
    this.heatNearKey = key; this.heatNearHit = hit; return hit;
  };
  // What the overlay and the app page get for the map on screen (filtered by the settings).
  P.heatView = function () {
    const C = this.heatC(), g = this.game(), url = this.s.map && this.s.map.url;
    const out = { on: !!C.enabled, deaths: [], unlocks: [], stats: null, spot: !!this.heatSpot() };
    if (!C.enabled || !g || !url) return out;
    const marks = this.heatMarks(), sid = this.heatSid();
    const dAll = marks.filter(m => m.k === 'death'), dNow = dAll.filter(m => m.s === sid), ups = marks.filter(m => m.k === 'unlock');
    const shown = C.deaths === 'off' ? [] : C.deaths === 'all' ? dAll : dNow;
    out.deaths = shown.map(m => [m.x, m.y, m.w || 0]);
    if (C.unlocks !== false) out.unlocks = ups.slice(-60).map(m => ({ x: m.x, y: m.y, id: m.id, title: m.title || '', badge: m.badge || '', t: m.t }));
    const near = this.heatNear(shown.length ? shown : dAll);
    out.stats = { deaths: dAll.length, deathsNow: dNow.length, unlocks: ups.length, near: near ? near.place : '', nearN: near ? near.n : 0, map: this.s.map.label || '' };
    return out;
  };
  // the overlay's state: heat added, the stored marks left out of the settings it gets
  const state = P.state;
  P.state = function () { const st = state.apply(this, arguments); if (st.settings) delete st.settings.heatData; try { st.heat = this.heatView(); } catch (e) { st.heat = null; } return st; };

  // POST /api/map/heat-… from the app page
  P.heatApi = function (w, body) {
    body = body || {};
    if (w === 'heat-death') { const r = this.markDeath({ at: body.x != null ? { x: body.x, y: body.y } : null }); if (!r.ok) throw new Error(heatWhy(r.why)); return r; }
    if (w === 'heat-clear') return this.heatClear();
    if (w === 'heat') return this.heatView();
    throw new Error('Unknown map action');
  };

  // ---------------------------------------------------------------- chat (main edition): !death · !deaths map
  if (P.command) {
    const cmd = P.command;
    P.command = async function (m, is, rest) { if (await this.heatCommand(m, is, rest)) return true; return cmd.apply(this, arguments); };
  }
  P.heatCommand = async function (m, is, rest) {
    const C = this.heatC(); if (!this.c.enabled || !C.enabled) return false;
    const H = this.o.hub && this.o.hub(); if (!H) return false;
    const a0 = String(rest[0] || '').toLowerCase();
    if (C.trigger && is(C.trigger)) { // 💀 a death at the spot I'm at
      if (!H.allowed(C.perm || 'mods', m.roles)) return true;
      const r = this.markDeath();
      await H.reply(m, r.ok ? `💀 Marked on the map — ${r.deathsNow} death${r.deathsNow === 1 ? '' : 's'} in ${r.map || 'this area'} this stream (${r.deaths} in all).` : '💀 ' + heatWhy(r.why), 'map deaths');
      return true;
    }
    if (C.statsTrigger && is(C.statsTrigger) && (a0 === 'map' || a0 === 'here')) { // everyone: the deaths on the map on screen
      await H.reply(m, this.heatLine(), 'map deaths');
      return true;
    }
    return false; // a plain !deaths is the chatbot's own counter
  };
  P.heatLine = function () {
    const C = this.heatC(); if (!this.s.map) return '💀 There’s no map on screen right now.';
    const v = this.heatView(), S = v.stats || { deaths: 0 }, H = this.hereState();
    if (!S.deaths) return `💀 No deaths marked in ${S.map || 'this area'} yet.`;
    return fill(C.format || HEAT.format, { count: S.deaths, stream: S.deathsNow, map: S.map || 'this area', area: H.area || S.map || '', near: S.near ? `, most near ${S.near}` : '', place: S.near || '', unlocks: S.unlocks });
  };
};
function heatWhy(why) {
  return why === 'no spot' ? 'I don’t know where you are on the map right now — 📍 You are here has to find you first (or click the map to place it).'
    : why === 'no map' ? 'Show a map first.' : why === 'no game' ? 'No game is being tracked.' : why === 'off' ? 'Death & unlock marks are off (Map & guide → 💀🏆).' : String(why || 'Not marked');
}
module.exports.HEAT = HEAT; module.exports.why = heatWhy;
