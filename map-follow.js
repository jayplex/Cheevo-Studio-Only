// 🚪🧭🎮 Following you through look-alike rooms (a mixin for guide.js's Guide). One screen of a Zelda dungeon can match
// several rooms of the map equally well, so the picture match alone can't say which one you're in. This adds:
//  • 🚪 Door tracking: the page measures how far the screen scrolled between pictures (map-locate.js shift()); scrolling
//    one screen to the right means you're in the room to the right. While it's in look-alike rooms the app asks for
//    pictures quicker (follow.fastSec) so it sees the scroll. Identical rooms can read both ways: then only a look-alike
//    room on one side counts, else the status-bar map or the AI decides.
//  • 🧭 The status-bar map: the player's dot on the game's own little map (Zelda's top-left map) moving by one cell =
//    one room that way. Its cell size is learned per game (the smallest move seen).
//  • 🎮 Exact room from the game's memory (RetroArch only, off by default): RetroArch answers "READ_CORE_MEMORY" on its
//    network command port (UDP 55355) when Network Commands are on. Most games keep the room number at one address (The
//    Legend of Zelda: $EB, 16 rooms per row — built in). Lined up from one known spot (📍 I'm here or a sure picture
//    match), then every room change moves the pin straight away.
//  • 🤖 (main app, map-tiebreak.js) the AI picks between the look-alike rooms from one picture (followHeld()).
// Settings: config.mapGuide.track (before 1.70.35 they sat in mapGuide.follow, which is the Rich Presence on/off switch). Kept by the app: mapGuide.followData = { hud: { gameId: { x, y, n } } (dot step in
// px), mem: { gameId: { addr, width } }, cal: { gameId: { mapUrl: { a: [{ v, x, y }], rw, rh } } } }.
'use strict';
const dgram = require('dgram');

const FOLLOW = { doors: true, hud: true, aiPick: true, fastSec: 0.6, mem: false, memHost: '127.0.0.1', memPort: 55355, memEvery: 0.5 };
// Room-number addresses we know (RetroAchievements console + title). width: rooms per row of the game's grid.
const PRESETS = [{ console: /^nes/i, title: /^(the )?legend of zelda(, the)?$/i, addr: 'EB', width: 16, note: 'The Legend of Zelda: $EB (16 × 8 rooms)' }];
const clamp = v => Math.round(Math.max(0, Math.min(100, +v)) * 10) / 10;
const VIA = { follow: 'followed you', door: '🚪 through the door', hud: '🧭 status-bar map', memory: '🎮 game memory', ai: '🤖 AI picked', manual: '📍 you set it' };

// One UDP question to RetroArch → the answer line.
function udp(host, port, msg, ms) {
  return new Promise((ok, no) => {
    const s = dgram.createSocket('udp4'); let done = false;
    const end = (e, v) => { if (done) return; done = true; clearTimeout(t); try { s.close(); } catch (er) { /* closed */ } e ? no(e) : ok(v); };
    const t = setTimeout(() => end(new Error('RetroArch didn’t answer — is it running, with Network Commands on (Settings → Network → Network Commands, port ' + port + ')?')), ms);
    s.on('message', b => end(null, String(b)));
    s.on('error', e => end(e));
    s.send(msg, +port, host, e => { if (e) end(e); });
  });
}
// n bytes at addr (hex: 'EB', '0xEB', '$EB') from the game RetroArch is running → [numbers]
async function readMem(host, port, addr, n, ms) {
  const a = parseInt(String(addr || '').trim().replace(/^(0x|\$)/i, ''), 16);
  if (!isFinite(a) || a < 0) throw new Error('The memory address has to be hex, like EB or 0x00EB.');
  let last = null;
  for (const cmd of ['READ_CORE_MEMORY', 'READ_CORE_RAM']) { // newer RetroArch / older RetroArch
    let out; try { out = (await udp(host || '127.0.0.1', port || 55355, `${cmd} ${a.toString(16)} ${n}`, ms || 500)).trim(); } catch (e) { last = e; if (/didn’t answer/.test(e.message) && cmd === 'READ_CORE_RAM') break; continue; }
    const p = out.split(/\s+/);
    if (p[0] !== cmd) { last = new Error('RetroArch said: ' + out.slice(0, 80)); continue; }
    if (p[2] === '-1') { last = new Error('RetroArch couldn’t read that address' + (p.length > 3 ? ': ' + p.slice(3).join(' ') : '') + ' (is a game running?)'); continue; }
    const bytes = p.slice(2, 2 + n).map(h => parseInt(h, 16));
    if (bytes.length === n && bytes.every(isFinite)) return bytes;
    last = new Error('RetroArch gave an answer this app doesn’t understand: ' + out.slice(0, 80));
  }
  throw last || new Error('RetroArch didn’t answer.');
}

module.exports = function (Guide) {
  Guide.DEFAULTS.track = FOLLOW; Guide.FOLLOW = FOLLOW; Guide.readMem = readMem; Guide.FOLLOW_PRESETS = PRESETS; Guide.FOLLOW_VIA = VIA;
  if (Array.isArray(Guide.KEEP) && !Guide.KEEP.includes('followData')) Guide.KEEP.push('followData');
  const P = Guide.prototype;

  P.followC = function () {
    const a = this.c;
    if (a.follow && typeof a.follow === 'object') { a.track = Object.assign({}, a.track || {}, a.follow); a.follow = true; } // moved out of the presence switch (your old values win)
    if (!a.track || typeof a.track !== 'object') a.track = {}; for (const k in FOLLOW) if (a.track[k] === undefined) a.track[k] = FOLLOW[k]; return a.track; };
  P.folData = function () { const a = this.c; if (!a.followData || typeof a.followData !== 'object' || Array.isArray(a.followData)) a.followData = {}; for (const k of ['hud', 'mem', 'cal']) if (!a.followData[k] || typeof a.followData[k] !== 'object') a.followData[k] = {}; return a.followData; };
  P.folSave = function () { clearTimeout(this.folSaveT); this.folSaveT = setTimeout(() => this.save(), 3000); if (this.folSaveT.unref) this.folSaveT.unref(); };
  // the moves added up since the pin was last placed (rooms / screens): s = scroll, h = status-bar dot
  P.folT = function (url) { if (!this.fol || this.fol.map !== url) this.fol = { map: url, sx: 0, sy: 0, hx: 0, hy: 0, both: false, hud: false, at: 0 }; return this.fol; };
  P.folReset = function () { if (this.fol) Object.assign(this.fol, { sx: 0, sy: 0, hx: 0, hy: 0, both: false, hud: false, at: 0 }); };
  // the 🧭 dot moved (px) → rooms. The cell size is the smallest move seen (most moves are one room).
  P.hudSteps = function (g, m) {
    const all = this.folData().hud, p = all[g.id] = all[g.id] || { x: 0, y: 0, n: 0 }, out = { x: 0, y: 0 };
    for (const ax of ['x', 'y']) {
      const d = +m['d' + ax] || 0, a = Math.abs(d); if (a < 1.5) continue;
      if (!p[ax] || a < p[ax] * 0.8) { p[ax] = Math.round(a * 10) / 10; this.folSave(); }
      p.n = (p.n || 0) + 1;
      out[ax] = p[ax] && p.n >= 3 ? (Math.round(d / p[ax]) || Math.sign(d)) : Math.sign(d);
    }
    return out;
  };

  // Put the pin somewhere (not from a plain picture match). via: a VIA key.
  P.followSet = function (x, y, conf, via, room) {
    const H = this.hereState(), L = this.c.here;
    H.x = clamp(x); H.y = clamp(y); H.lost = false; H.conf = Math.round(conf * 1000) / 1000; H.at = Date.now(); H.ai = via === 'ai'; H.via = via; H.manual = false;
    if (room && room.w) H.rect = { x: clamp(H.x - room.w / 2), y: clamp(H.y - room.h / 2), w: room.w, h: room.h };
    const hint = H.hint || {}; H.hint = { tw: hint.tw || 0, th: hint.th || 0, manualX: H.x, manualY: H.y }; // the next search starts here
    const last = H.trail[H.trail.length - 1];
    if (!last || Math.hypot(last.x - H.x, last.y - H.y) > 0.4) H.trail = H.trail.concat([{ x: H.x, y: H.y }]).slice(-Math.max(1, Math.min(60, +L.trailLen || 15)));
    this.fails = 0; this.jumpWait = null; this.lastPinnedAt = Date.now(); this.folReset();
    delete H.avatar; this.s.here = H; this.emitHere(); this.rememberHere(H);
  };

  // Which look-alike room you're in, from where you were and how you moved. → { c (a candidate), via } | null (can't tell)
  P.followPick = function (r, H, T, room) {
    const F = this.followC(), cands = r.cands, dist = (c, p) => Math.hypot((c.x - p.x) / room.w, (c.y - p.y) / room.h);
    const nearest = p => cands.slice().sort((a, b) => dist(a, p) - dist(b, p))[0];
    const useHud = F.hud && T.hud, dx = useHud ? T.hx : F.doors ? T.sx : 0, dy = useHud ? T.hy : F.doors ? T.sy : 0, moved = Math.hypot(dx, dy);
    if (moved < 0.45) { const c = nearest(H); return dist(c, H) < 0.45 ? { c, via: 'follow' } : null; } // still in the same room
    const P1 = { x: H.x + dx * room.w, y: H.y + dy * room.h };
    if (useHud || !T.both) { const c = nearest(P1); return dist(c, P1) < 0.5 ? { c, via: useHud ? 'hud' : 'door' } : null; }
    // the scroll read both ways (identical rooms): the side that has a look-alike room
    const P2 = { x: H.x - dx * room.w, y: H.y - dy * room.h }, c1 = nearest(P1), c2 = nearest(P2), a = dist(c1, P1) < 0.5, b = dist(c2, P2) < 0.5;
    if (a && !b) return { c: c1, via: 'door' }; if (b && !a) return { c: c2, via: 'door' };
    return null;
  };

  const report0 = P.report;
  P.report = function (r) {
    r = r || {}; const url = this.s.map && this.s.map.url;
    if (!url || r.map !== url) return report0.call(this, r);
    const F = this.followC(), H = this.hereState(), T = this.folT(url), g = this.game();
    if (r.move && (+r.move.dx || +r.move.dy)) { T.sx += +r.move.dx || 0; T.sy += +r.move.dy || 0; if (r.move.both) T.both = true; T.at = Date.now(); }
    if (F.hud && r.hudMove && g) { const st = this.hudSteps(g, r.hudMove); if (st.x || st.y) { T.hx += st.x; T.hy += st.y; T.hud = true; T.at = Date.now(); } }
    if (r.ambiguous) { this.ambMaps = this.ambMaps || new Set(); this.ambMaps.add(url); this.lastAmbAt = Date.now(); }
    const room = r.rect && +r.rect.w > 0 ? { w: +r.rect.w, h: +r.rect.h } : H.rect && +H.rect.w > 0 ? { w: +H.rect.w, h: +H.rect.h } : null;
    // 🎮 the game's memory says which room: the picture only fine-tunes the spot inside it
    const mp = this.memPos();
    if (mp) {
      const inRoom = r.ok && !r.ambiguous && room && Math.abs(+r.x - mp.x) < room.w * 0.6 && Math.abs(+r.y - mp.y) < room.h * 0.6;
      if (inRoom) { this.memDisagree = 0; r = Object.assign({}, r, { via: 'memory' }); }
      else {
        if (r.ok && !r.ambiguous && +r.conf >= 0.9 && (this.memDisagree = (this.memDisagree || 0) + 1) >= 3) { this.memDisagree = 0; this.memRecal = true; } // sure matches keep disagreeing: line it up again
        else r = Object.assign({}, r, { ok: false, held: true });
      }
    } else if (H.x != null && room && Array.isArray(r.cands) && r.cands.length > 1 && r.ok) {
      // look-alike rooms: pick by how you moved; can't tell → hold the pin (and ask the AI, main app)
      const pk = this.followPick(r, H, T, room);
      if (pk) {
        const c = pk.c, kx = +r.x > 0 ? +r.cx / +r.x : 0, ky = +r.y > 0 ? +r.cy / +r.y : 0;
        r = Object.assign({}, r, { x: c.x, y: c.y, conf: c.conf || r.conf, ambiguous: false, near: true, via: pk.via, rect: { x: clamp(c.x - room.w / 2), y: clamp(c.y - room.h / 2), w: room.w, h: room.h } }, kx && ky ? { cx: Math.round(c.cx || c.x * kx), cy: Math.round(c.cy || c.y * ky) } : {});
      } else r = Object.assign({}, r, { near: false, ambiguous: true });
    } else if (!r.ok && H.x != null && room && F.doors && !T.both && !this.memPos() && Math.hypot(T.sx, T.sy) >= 0.9 && T.at && Date.now() - T.at < 15000) {
      // not found at all (a dark room?) but it clearly scrolled a whole room: the room that way
      const x = H.x + T.sx * room.w, y = H.y + T.sy * room.h;
      if (x >= 0 && x <= 100 && y >= 0 && y <= 100) { this.followSet(x, y, 0.5, 'door', room); return { ok: true, via: 'door' }; }
    }
    const out = report0.call(this, r);
    if (out.ok) {
      if (this.s.here) this.s.here.via = r.via || 'match';
      this.folReset();
      if (!r.via && !r.ambiguous && +r.conf >= 0.9) this.memAnchor(+r.x, +r.y, r.rect, true, this.memRecal); // a sure match lines up the game's memory
      if (this.memRecal && r.via !== 'memory') this.memRecal = false;
    } else if (r.ambiguous && r.cands && r.cands.length > 1 && room && H.x != null && this.followHeld) this.followHeld(r, H, T, room); // 🤖 main app: the AI picks
    return out;
  };

  const setHere0 = P.setHere;
  P.setHere = function (x, y) { const out = setHere0.call(this, x, y); this.folReset(); if (this.s.here) this.s.here.via = 'manual'; this.memAnchor(x, y, this.s.here && this.s.here.rect, false, true); return out; };

  // Pictures for the pages: quicker while following you in look-alike rooms; 🤖 ask the page for the tie-breaker picture.
  const frame0 = P.frame;
  P.frame = async function (who, id, force) {
    const out = await frame0.call(this, who, id, force);
    if (out && out.img) {
      const F = this.followC(); this.memEnsure();
      const look = this.ambMaps && out.map && this.ambMaps.has(out.map);
      out.fast = F.fastSec > 0 && (F.doors || F.hud) && look ? Math.round(Math.max(0.3, +F.fastSec) * 1000) : 0;
      out.tiebreak = !!(look && this.canPick && this.canPick());
      const st = this.memSt; if (st && st.v != null && Date.now() - st.at < 1500) this.memAtFrame = { v: st.v, at: Date.now() };
    }
    return out;
  };

  // ---------------------------------------------------------------- 🎮 the game's memory (RetroArch)
  P.memGame = function (g) {
    g = g || this.game(); if (!g) return null;
    const own = this.folData().mem[g.id]; if (own && own.addr) return { addr: own.addr, width: +own.width || 16, own: true };
    const p = PRESETS.find(q => q.console.test(g.console || '') && q.title.test(String(g.title || '').trim()));
    return p ? { addr: p.addr, width: p.width, preset: p.note } : null;
  };
  P.memEnsure = function () {
    const F = this.followC();
    if (F.mem && !this.memT) { this.memT = setInterval(() => this.memTick().catch(() => {}), Math.max(250, (+F.memEvery || 0.5) * 1000)); if (this.memT.unref) this.memT.unref(); }
    if (!F.mem && this.memT) { clearInterval(this.memT); this.memT = null; this.memSt = null; }
  };
  P.memTick = async function () {
    const F = this.followC(); if (!F.mem) return this.memEnsure();
    if (this.memBusy || !this.c.here.enabled || !this.s.map) return;
    const g = this.game(), mg = this.memGame(g); if (!mg) { this.memSt = { err: 'No memory address for this game yet.', at: Date.now() }; return; }
    this.memBusy = true;
    try {
      const [v] = await readMem(F.memHost, F.memPort, mg.addr, 1, 400);
      const was = this.memSt && this.memSt.v; this.memSt = { v, at: Date.now(), addr: mg.addr };
      if (v !== was) { this.memChgAt = Date.now(); const p = this.memPos(); if (p) this.followSet(p.x, p.y, 0.97, 'memory', p.room); }
    } catch (e) { this.memSt = { err: e.message, at: Date.now() }; } finally { this.memBusy = false; }
  };
  // The room the game's memory says → { x, y (% of this map), room } | null (not lined up yet / not on this map / no reading)
  P.memPos = function () {
    const F = this.followC(), st = this.memSt, g = this.game(), url = this.s.map && this.s.map.url;
    if (!F.mem || !st || st.v == null || Date.now() - st.at > 2000 || !g || !url) return null;
    const mg = this.memGame(g), cal = ((this.folData().cal[g.id] || {})[url]); if (!mg || !cal || !cal.a || !cal.a.length) return null;
    const W = Math.max(1, +mg.width || 16), cr = v => ({ c: v % W, r: Math.floor(v / W) }), a = cal.a[cal.a.length - 1], A = cr(a.v), V = cr(st.v);
    let pw = 0, ph = 0, nw = 0, nh = 0; // room size on the map: from lined-up spots in other columns / rows, else the screen's size
    for (const b of cal.a) { const B = cr(b.v); if (B.c !== A.c) { pw += (b.x - a.x) / (B.c - A.c); nw++; } if (B.r !== A.r) { ph += (b.y - a.y) / (B.r - A.r); nh++; } }
    pw = nw ? pw / nw : +cal.rw || 0; ph = nh ? ph / nh : +cal.rh || 0;
    if (!(pw > 0) || !(ph > 0)) return V.c === A.c && V.r === A.r ? { x: a.x, y: a.y, room: null } : null;
    const x = a.x + (V.c - A.c) * pw, y = a.y + (V.r - A.r) * ph;
    if (x < -2 || x > 102 || y < -2 || y > 102) return null; // that room isn't on this map (another area)
    return { x: clamp(x), y: clamp(y), room: { w: +cal.rw || pw, h: +cal.rh || ph } };
  };
  // A known spot ↔ the room number now: lines the memory up with this map. fromFrame: the number when the picture was taken.
  P.memAnchor = function (x, y, rect, fromFrame, fresh) {
    const F = this.followC(), g = this.game(), url = this.s.map && this.s.map.url; if (!F.mem || !g || !url || !this.memGame(g)) return;
    let v;
    if (fromFrame) { const fa = this.memAtFrame; if (!fa || (this.memChgAt || 0) > fa.at || Date.now() - fa.at > 5000) return; v = fa.v; } // the room changed since the picture: skip
    else { const st = this.memSt; if (!st || st.v == null || Date.now() - st.at > 2000) return; v = st.v; }
    const C = this.folData().cal, all = C[g.id] = C[g.id] || {}, cal = all[url] = all[url] || { a: [] };
    if (fresh) cal.a = [];
    cal.a = cal.a.filter(b => b.v !== v).concat([{ v, x: clamp(x), y: clamp(y) }]).slice(-12);
    if (rect && +rect.w > 0) { cal.rw = +rect.w; cal.rh = +rect.h; }
    this.folSave();
  };

  // Routes: /api/map/follow-* (server.js)
  P.followApi = async function (w, body) {
    const F = this.followC(), g = this.game(); body = body || {};
    if (w === 'follow-mem') { // this game's room address { addr, width } ('' = the built-in one / none)
      if (!g) throw new Error('No game is being tracked.');
      const M = this.folData().mem; if (String(body.addr || '').trim()) M[g.id] = { addr: String(body.addr).trim().replace(/^(0x|\$)/i, '').toUpperCase(), width: Math.max(1, Math.min(256, +body.width || 16)) }; else delete M[g.id];
      this.save();
    }
    if (w === 'follow-forget') { if (g && this.s.map) { const all = this.folData().cal[g.id]; if (all) delete all[this.s.map.url]; this.save(); } }
    const mg = this.memGame(g), url = this.s.map && this.s.map.url, cal = g && url ? (this.folData().cal[g.id] || {})[url] : null;
    let read = this.memSt || null;
    if (w === 'follow-test') { const addr = String(body.addr || '').trim() || (mg && mg.addr); if (!addr) throw new Error('Type this game’s room address first.'); try { const [v] = await readMem(F.memHost, F.memPort, addr, 1, 600); read = { v, at: Date.now() }; } catch (e) { read = { err: e.message }; } }
    return { game: g ? g.title : '', mem: mg, read, lined: !!(cal && cal.a && cal.a.length), spots: cal && cal.a ? cal.a.length : 0, pos: this.memPos(), hud: g ? this.folData().hud[g.id] || null : null };
  };
};
