// 🧩 Build your own map while you play — the app side. The app page does the stitching (public/js/map-stitch.js:
// it has canvas, this app has no picture libraries); here: pictures of the game from OBS for it, and saving the
// finished map as one of your own maps for the game (config.mapGuide.maps[gameId] = [{ label, url }], source "Yours"),
// so it shows in 🔎 Find a map and 📍 you-are-here works on it.
// Built maps are PNG files in media/maps/ (your own files: not in git, not in settings backups), served at
// /api/map/own/<file>. Settings: config.mapGuide.stitch. Mixed into Guide: require('./map-stitch.js')(Guide) in guide.js.
'use strict';
const fs = require('fs');
const path = require('path');

// every: seconds between pictures; shotW: picture width asked from OBS; minConf: how sure a scroll must be;
// hudTop / hudBottom: status bar in % of the screen (0 = autoHud finds it); nativeW / H: the game's screen (0 = like 📍);
// flips: guess the side of a new screen; maxSide: biggest map side (px); undoSec: what Undo takes back; show: on screen when saved.
const STITCH = { every: 0.7, shotW: 768, minConf: 0.7, hudTop: 0, hudBottom: 0, autoHud: true, nativeW: 0, nativeH: 0, flips: true, maxSide: 8192, undoSec: 10, show: true };
const slug = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'map';

module.exports = function (Guide) {
  Guide.DEFAULTS.stitch = STITCH; // filled into config.mapGuide by Guide's settings getter
  Guide.STITCH = STITCH;
  const P = Guide.prototype;
  P.stitchC = function () { const a = this.c; if (!a.stitch || typeof a.stitch !== 'object') a.stitch = {}; for (const k in STITCH) if (a.stitch[k] === undefined) a.stitch[k] = STITCH[k]; return a.stitch; };
  P.ownDir = function () { return path.join(this.o.root, 'media', 'maps'); };
  // A picture of the game for the building page — always (no taking turns with the 📍 pages), with the settings it needs.
  P.stitchFrame = async function () {
    const L = this.c.here, S = this.stitchC(), g = this.game();
    const obs = this.o.obs && this.o.obs(); if (!obs || !obs.sess) throw new Error('OBS isn’t connected — set it up on the OBS tab first.');
    let source = L.source; if (!source) { source = (await this.hereSources()).auto; if (!source) throw new Error('No game or video capture source found in OBS — pick the game’s source in 📍 You are here.'); }
    const img = await obs.screenshot(source, Math.max(256, Math.min(1920, +S.shotW || 768)), 'png');
    if (!img) throw new Error('OBS sent no picture of “' + source + '”.');
    const num = (v, d) => isFinite(+v) ? +v : d;
    return { img, source, at: Date.now(), game: g ? { id: g.id, title: g.title, console: g.console || '' } : null,
      opts: { console: g ? g.console || '' : '', area: L.area || 'auto', areaL: num(L.areaL, 0), areaR: num(L.areaR, 0), areaT: num(L.areaT, 0), areaB: num(L.areaB, 0),
        nativeW: +S.nativeW || +L.nativeW || 0, nativeH: +S.nativeW ? +S.nativeH || 0 : +S.nativeH || +L.nativeH || 0, minConf: Math.max(0.5, Math.min(0.95, num(S.minConf, 0.7))),
        hudTop: num(S.hudTop, 0), hudBottom: num(S.hudBottom, 0), autoHud: S.autoHud !== false, flips: S.flips !== false, maxSide: Math.max(1024, Math.min(16384, +S.maxSide || 8192)),
        keepSec: Math.max(30, (+S.undoSec || 10) * 3), stitch: Object.assign({}, S) } };
  };
  // The finished map (PNG bytes) → media/maps/<game>-<name>.png and an own map of the game. q: { label, url (the own map
  // that was continued: its file is replaced, so its saved pins / spot stay), show }
  P.stitchSave = function (buf, q) {
    q = q || {}; const g = this.game(); if (!g) throw new Error('Start tracking a game first.');
    if (!buf || buf.length < 60 || buf.slice(1, 4).toString() !== 'PNG' || buf.slice(12, 16).toString() !== 'IHDR') throw new Error('That isn’t a PNG picture.');
    const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20); if (!w || !h || w > 32768 || h > 32768) throw new Error('That picture is too big.');
    const label = String(q.label || '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'My map', dir = this.ownDir();
    fs.mkdirSync(dir, { recursive: true });
    const maps = this.c.maps, list = maps[g.id] = Array.isArray(maps[g.id]) ? maps[g.id] : [];
    const was = String(q.url || ''), m = /^\/api\/map\/own\/([\w.-]+\.png)$/.exec(was);
    let file;
    if (m && list.some(e => e && e.url === was)) file = m[1]; // continued: the same file (and address)
    else { const base = `${g.id}-${slug(label)}`; file = base + '.png'; for (let i = 2; fs.existsSync(path.join(dir, file)); i++) file = `${base}-${i}.png`; }
    const f = path.join(dir, file), tmp = f + '.tmp'; fs.writeFileSync(tmp, buf); fs.renameSync(tmp, f);
    const url = '/api/map/own/' + file;
    let e = list.find(x => x && x.url === url) || (was && list.find(x => x && x.url === was));
    if (e) { e.url = url; e.label = label; } else list.push(e = { label, url });
    this.save();
    const map = { label, url, source: 'Yours', credit: e.credit || '' }, v = Date.now();
    this.note(`🧩 built map “${label}” saved (${w}×${h}) for ${g.title}`);
    if (q.show) { this.s.followed = ''; this.show(map, { stay: true }); }
    if (this.s.map && this.s.map.url === url) { this.s.map.src = url + '?v=' + v; this.emit(); } // the new picture, not the cached one
    return { map, maps: list, file, w, h, bytes: buf.length };
  };
  // Routes: GET /api/map/own/<file> · GET /api/map/stitch/frame · POST /api/map/stitch/save?label=&url=&show= (body: the PNG).
  // h: { readBody, sendJson } from server.js. Handled before the JSON body is read (the PNG is bigger than JSON's limit).
  P.stitchRoute = async function (req, res, p, url, h) {
    try {
      if (p.startsWith('/api/map/own/') && (req.method === 'GET' || req.method === 'HEAD')) {
        const name = decodeURIComponent(p.slice(13)); if (!/^[\w.-]+\.png$/.test(name) || name.startsWith('.')) { res.writeHead(400); return res.end(); }
        const f = path.join(this.ownDir(), name);
        fs.stat(f, (err, st) => {
          if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
          res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': st.size, 'Cache-Control': 'no-cache' }); // “Continue building” replaces the file
          if (req.method === 'HEAD') return res.end();
          fs.createReadStream(f).pipe(res);
        });
        return;
      }
      if (p === '/api/map/stitch/frame' && req.method === 'GET') { try { return h.sendJson(res, 200, await this.stitchFrame()); } catch (e) { return h.sendJson(res, 200, { error: e.message }); } }
      if (p === '/api/map/stitch/save' && req.method === 'POST') {
        const buf = await h.readBody(req, 200 * 1024 * 1024), q = url.searchParams;
        return h.sendJson(res, 200, this.stitchSave(buf, { label: q.get('label') || '', url: q.get('url') || '', show: q.get('show') === '1' }));
      }
      return h.sendJson(res, 404, { error: 'Unknown map action' });
    } catch (e) { return h.sendJson(res, 400, { error: e.message }); }
  };
};
module.exports.STITCH = STITCH;
