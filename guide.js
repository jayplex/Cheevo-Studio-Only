// 🗺️ Map & guide: helps you find your way through the game you're playing, on its own overlay (/overlay/map).
//  • Maps: your own map pictures for the game, VGMaps.com (full maps of retro games, by console), or the pictures on
//    any web page you paste. Pictures are kept in a cache folder so OBS loads them instantly next time.
//  • Follows Rich Presence: when RetroAchievements says where you are ("…in Maridia"), the matching map comes up.
//  • Pins: “you are here” / “go here” markers and notes you place on the map from the app.
//  • Guide: the game's RetroAchievements guide (its GuideURL) — the part about an achievement on a guide card.
//  • Step-by-step: a checklist you type and tick off on stream (buttons or Stream Deck addresses).
//  • Missable achievements of the game, listed in the app.
// Settings: config.mapGuide. Your own maps: config.mapGuide.maps[gameId] = [{ label, url }].
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const VGMAPS = (process.env.VGMAPS_URL || 'https://www.vgmaps.com').replace(/\/$/, '');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36 CheevoStudio';
const norm = s => String(s || '').toLowerCase().replace(/&amp;/g, '&').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const squash = s => norm(s).replace(/^the /, '').replace(/\s/g, '');
const decode = s => String(s || '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&copy;/g, '©').replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n));

// RetroAchievements console names → VGMaps atlas folders (used when the atlas index can't be read).
const FOLDERS = {
  'nes/famicom': 'NES', nes: 'NES', 'snes/super famicom': 'SuperNES', snes: 'SuperNES', 'game boy': 'GB', 'game boy color': 'GBC', 'game boy advance': 'GBA',
  'genesis/mega drive': 'Genesis', 'master system': 'MasterSystem', 'game gear': 'GameGear', 'nintendo 64': 'N64', playstation: 'PSX', 'playstation 2': 'PS2',
  'pc engine/turbografx-16': 'TG16', 'pc engine cd/turbografx-cd': 'TG16', 'sega cd': 'SegaCD', '32x': '32X', saturn: 'Saturn', dreamcast: 'Dreamcast', 'nintendo ds': 'NDS',
  'atari 2600': 'Atari2600', 'atari 7800': 'Atari7800', 'atari lynx': 'Lynx', 'virtual boy': 'VirtualBoy', gamecube: 'GameCube', wonderswan: 'WonderSwan', 'neo geo pocket': 'NeoGeoPocket',
  msx: 'MSX', 'apple ii': 'AppleII', colecovision: 'ColecoVision', intellivision: 'Intellivision', psp: 'PSP', '3do interactive multiplayer': '3DO', 'atari jaguar': 'Jaguar', 'playstation portable': 'PSP', 'nintendo 3ds': '3DS', 'neo geo cd': 'NeoGeoCD'
};
// Words in VGMaps' own console names, to find the folder in its atlas index.
const CONSOLE_WORDS = {
  'nes/famicom': ['nintendo entertainment system'], 'snes/super famicom': ['super nintendo entertainment system', 'super nintendo'], 'game boy': ['nintendo game boy', 'game boy'],
  'game boy color': ['nintendo game boy color', 'game boy color'], 'game boy advance': ['nintendo game boy advance', 'game boy advance'], 'genesis/mega drive': ['sega genesis', 'genesis', 'sega mega drive'],
  'master system': ['sega master system'], 'game gear': ['sega game gear'], 'nintendo 64': ['nintendo 64'], playstation: ['sony playstation'], 'playstation 2': ['sony playstation 2'],
  'pc engine/turbografx-16': ['nec turbografx 16', 'turbografx 16'], saturn: ['sega saturn'], dreamcast: ['sega dreamcast'], 'nintendo ds': ['nintendo ds'], 'atari 2600': ['atari 2600'],
  'atari 7800': ['atari 7800'], 'atari lynx': ['atari lynx'], 'virtual boy': ['nintendo virtual boy'], gamecube: ['nintendo gamecube'], wonderswan: ['bandai wonderswan'], 'neo geo pocket': ['snk neo geo pocket'],
  colecovision: ['colecovision'], intellivision: ['mattel intellivision'], '3do interactive multiplayer': ['3do'], psp: ['sony playstation portable']
};

const DEFAULTS = {
  follow: true, followHold: true, sources: { own: true, vgmaps: true }, showSec: 0, autoPan: true, panSec: 30,
  position: 'right', width: 42, height: 70, theme: 'dark', anim: 'slide', radius: 16, border: '#8a6bff', showCredit: true, showLabel: true,
  guideCard: true, guideChars: 600, stepsCard: true, pinStyle: 'pulse', maps: {}
};

class Guide {
  // o: { root, getConfig(), state() → app state, broadcast(e, d), focus() → target achievement, log(msg) }
  constructor(o) {
    this.o = o; this.cacheDir = path.join(o.root, 'map-cache');
    this.pages = new Map(); this.guides = new Map(); this.folderMap = null;
    this.s = { visible: false, map: null, results: [], index: 0, view: { x: 50, y: 50, zoom: 1 }, pins: [], guide: null, steps: null, at: 0, followed: '' };
    this.lastPresence = ''; this.hideT = null;
  }
  get c() {
    const cfg = this.o.getConfig(), a = cfg.mapGuide = cfg.mapGuide || {};
    for (const k of Object.keys(DEFAULTS)) if (a[k] === undefined) a[k] = JSON.parse(JSON.stringify(DEFAULTS[k]));
    a.sources = Object.assign({}, DEFAULTS.sources, a.sources); if (!a.maps || typeof a.maps !== 'object') a.maps = {};
    return a;
  }
  game() { const s = (this.o.state && this.o.state()) || {}; return s.game || null; }
  note(t) { this.o.log && this.o.log('  Map & guide: ' + t); }

  // ---------------------------------------------------------------- web
  async get(url, type, sec) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), (sec || 20) * 1000);
    try {
      const r = await fetch(url, { signal: ctl.signal, headers: { 'user-agent': UA, accept: type === 'buf' ? 'image/*,*/*' : 'text/html,*/*' }, redirect: 'follow' });
      if (!r.ok) throw Object.assign(new Error(`${r.status} from ${new URL(url).host}`), { status: r.status });
      return type === 'buf' ? { buf: Buffer.from(await r.arrayBuffer()), type: r.headers.get('content-type') || '' } : await r.text();
    } catch (e) { if (e.name === 'AbortError') throw new Error(`${new URL(url).host} took too long`); throw e.status ? e : new Error(`Can't reach ${new URL(url).host} (${(e.cause && e.cause.code) || e.message})`); }
    finally { clearTimeout(t); }
  }
  async page(url, hours) { // cached text of a web page
    const hit = this.pages.get(url); if (hit && Date.now() - hit.at < (hours || 24) * 3600000) return hit.text;
    const text = await this.get(url, 'text', 30); this.pages.set(url, { text, at: Date.now() });
    if (this.pages.size > 30) this.pages.delete(this.pages.keys().next().value);
    return text;
  }
  // Links and text of an HTML page, in order: [{ t: 'text', v } | { t: 'img', href, text }].
  tokens(html, base) {
    const out = [], re = /<a\b[^>]*href\s*=\s*["']?([^"'\s>]+)["']?[^>]*>([\s\S]*?)<\/a>|<img\b[^>]*src\s*=\s*["']?([^"'\s>]+)["']?[^>]*>|<[^>]+>|([^<]+)/gi;
    let m;
    while ((m = re.exec(html))) {
      if (m[1]) { const href = abs(m[1], base), text = decode(m[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim(); if (/\.(png|gif|jpe?g|webp)(\?|$)/i.test(href)) out.push({ t: 'img', href, text }); else if (text) out.push({ t: 'text', v: text, href }); }
      else if (m[3]) out.push({ t: 'pic', href: abs(m[3], base) });
      else if (m[4]) { const v = decode(m[4]).replace(/\s+/g, ' ').trim(); if (v) out.push({ t: 'text', v }); }
    }
    return out;
  }

  // ---------------------------------------------------------------- VGMaps
  async vgFolder(consoleName) {
    const key = String(consoleName || '').toLowerCase().trim();
    if (!this.folderMap) {
      this.folderMap = {};
      try {
        const html = await this.page(VGMAPS + '/Atlas/index.htm', 168), re = /href\s*=\s*["']?(?:[^"'\s>]*\/)?(?:Atlas\/)?([A-Za-z0-9-]+)\/index\.htm["']?[^>]*>([\s\S]*?)<\/a>/gi;
        let m; while ((m = re.exec(html))) { const name = norm(decode(m[2].replace(/<[^>]+>/g, ' '))); if (name) this.folderMap[name] = m[1]; }
      } catch (e) { this.note('VGMaps atlas index: ' + e.message); }
    }
    const words = CONSOLE_WORDS[key] || [key];
    const names = Object.entries(this.folderMap);
    for (const [name, folder] of names) if (words.includes(name)) return folder; // exact name first
    // RetroAchievements leaves the maker out ("PlayStation Portable"); VGMaps doesn't ("Sony PlayStation Portable").
    const bare = n => n.replace(/^(sony|nintendo|sega|nec|atari|snk|bandai|mattel|microsoft|philips|coleco|apple|commodore)\s+/, '');
    const keys = [key, ...key.split('/')].map(k => norm(k)).filter(Boolean);
    for (const [name, folder] of names) if (keys.includes(bare(name))) return folder;
    const near = names.filter(([name]) => words.some(w => name.startsWith(w))).sort((a, b) => a[0].length - b[0].length)[0]; // "nintendo game boy" before "… color"
    if (near) return near[1];
    return FOLDERS[key] || FOLDERS[key.split('/')[0]] || FOLDERS[norm(key)] || null;
  }
  // All maps VGMaps has for a game: [{ label, url, source, credit }].
  async vgMaps(game) {
    const folder = await this.vgFolder(game.console || ''); if (!folder) return [];
    const base = `${VGMAPS}/Atlas/${folder}/index.htm`, html = await this.page(base, 24), toks = this.tokens(html, base);
    const want = squash(game.title.replace(/\s*[[(].*$/, '')), wantWords = norm(game.title.replace(/\s*[[(].*$/, '')).replace(/^the /, '');
    // Sections start at "<Game> Maps ©"; an image link belongs to the last section heading before it.
    let cur = null; const out = [];
    for (let i = 0; i < toks.length; i++) {
      const k = toks[i];
      if (k.t === 'text') { const h = /^(.*?)\s*Maps\s*(©|\(c\)|$)/i.exec(k.v); if (h && h[1] && k.v.length < 160 && /Maps/.test(k.v)) cur = norm(h[1]).replace(/^the /, ''); continue; }
      if (k.t !== 'img') continue;
      const file = decodeURIComponent(k.href.split('/').pop() || ''), fsq = file.toLowerCase().replace(/[^a-z0-9]/g, '');
      const inSection = cur && (cur === wantWords || squash(cur) === want);
      if (!inSection && !(want.length >= 5 && fsq.startsWith(want))) continue;
      let label = k.text && !/^\d+\s*x\s*\d+/.test(k.text) ? k.text : '';
      if (!label) { for (let j = i - 1; j >= 0 && j > i - 4; j--) if (toks[j].t === 'text' && !/^\d|kB|MB|PNG|GIF|ripped/i.test(toks[j].v)) { label = toks[j].v; break; } }
      if (!label) label = file.replace(/\.[a-z]+$/i, '').replace(/^[^-]*-/, '').replace(/[-_]+/g, ' ');
      out.push({ label: label.replace(/\s+\d+\s*x\s*\d+.*$/, '').trim(), url: k.href, source: 'VGMaps', credit: 'map: VGMaps.com' });
    }
    return dedupe(out);
  }
  // Pictures on any web page (a wiki or guide page with maps), biggest-looking first.
  async pageMaps(url) {
    const html = await this.page(url, 6), toks = this.tokens(html, url), out = [];
    for (const k of toks) if ((k.t === 'img' || k.t === 'pic') && /\.(png|gif|jpe?g|webp)(\?|$)/i.test(k.href) && !/(icon|logo|avatar|sprite|button|banner|thumb\/\d+px)/i.test(k.href))
      out.push({ label: k.text || decodeURIComponent(k.href.split('/').pop()).replace(/\.[a-z]+(\?.*)?$/i, '').replace(/[-_]+/g, ' '), url: k.href.replace(/\/revision\/latest\/scale-to-width-down\/\d+/, '/revision/latest'), source: new URL(url).host, credit: 'map: ' + new URL(url).host });
    return dedupe(out).slice(0, 40);
  }
  own(game) { const l = (this.c.maps || {})[game.id] || []; return l.filter(m => m && m.url).map(m => ({ label: m.label || 'Map', url: m.url, source: 'Yours', credit: m.credit || '' })); }
  // Maps for the current game, matching the words asked for (all of them when nothing is asked).
  async find(query) {
    const g = this.game(); const q = String(query || '').trim();
    if (/^https?:\/\//i.test(q)) return this.pageMaps(q);
    if (!g) throw new Error('No game is being tracked.');
    const C = this.c, all = [], errors = [];
    if (C.sources.own !== false) all.push(...this.own(g));
    if (C.sources.vgmaps !== false) { try { all.push(...await this.vgMaps(g)); } catch (e) { errors.push('VGMaps: ' + e.message); } }
    if (!all.length && errors.length) throw new Error(errors.join(' · '));
    return rank(all, q);
  }

  // ---------------------------------------------------------------- pictures (cached on disk, served to the overlay)
  imgUrl(url) { return /^(\/|data:)/.test(url) ? url : '/api/map/img?u=' + encodeURIComponent(url); }
  async img(url) {
    if (!/^https?:\/\//i.test(url)) throw new Error('Bad address');
    fs.mkdirSync(this.cacheDir, { recursive: true });
    const id = crypto.createHash('sha1').update(url).digest('hex').slice(0, 20), f = path.join(this.cacheDir, id);
    for (const ext of ['.png', '.jpg', '.gif', '.webp']) if (fs.existsSync(f + ext)) { try { fs.utimesSync(f + ext, new Date(), new Date()); } catch (e) { /* ok */ } return { file: f + ext }; }
    const r = await this.get(url, 'buf', 60);
    if (!/^image\//.test(r.type) && !/\.(png|gif|jpe?g|webp)/i.test(url)) throw new Error('That address isn’t a picture');
    const ext = /jpe?g/i.test(r.type) ? '.jpg' : /gif/i.test(r.type) ? '.gif' : /webp/i.test(r.type) ? '.webp' : /png/i.test(r.type) ? '.png' : (/\.(jpe?g|gif|webp|png)/i.exec(url) || ['.png'])[0].replace('jpeg', 'jpg').toLowerCase();
    fs.writeFileSync(f + ext, r.buf);
    this.trimCache();
    return { file: f + ext };
  }
  trimCache() { // keeps the cache under ~500 MB, oldest out first
    try {
      const l = fs.readdirSync(this.cacheDir).filter(f => /\.(png|jpg|gif|webp)$/.test(f)).map(f => { const st = fs.statSync(path.join(this.cacheDir, f)); return { f, size: st.size, t: st.mtimeMs }; }).sort((a, b) => a.t - b.t);
      let tot = l.reduce((s, x) => s + x.size, 0);
      for (const x of l) { if (tot < 500 * 1024 * 1024) break; fs.rmSync(path.join(this.cacheDir, x.f), { force: true }); tot -= x.size; }
    } catch (e) { /* cache only */ }
  }

  // ---------------------------------------------------------------- what's on the overlay
  state() { return Object.assign({}, this.s, { settings: this.c, maps: undefined }); }
  emit() { this.s.at = Date.now(); const st = this.state(); delete st.settings.maps; this.o.broadcast('map', st); }
  show(map, opts) {
    opts = opts || {};
    if (map) { this.s.map = Object.assign({}, map, { src: this.imgUrl(map.url) }); if (!opts.keepView) this.s.view = { x: 50, y: 50, zoom: 1 }; if (!opts.keepPins) this.s.pins = []; }
    if (!this.s.map && !this.s.guide && !this.s.steps) throw new Error('Nothing to show yet — find a map first.');
    this.s.visible = true; this.emit();
    clearTimeout(this.hideT); const sec = +this.c.showSec || 0; if (sec > 0 && !opts.stay) this.hideT = setTimeout(() => this.hide(), sec * 1000);
    if (map) this.img(map.url).catch(e => this.note(`couldn’t load “${map.label}”: ${e.message}`)); // warm the cache
    return this.state();
  }
  hide() { clearTimeout(this.hideT); this.s.visible = false; this.emit(); }
  async showQuery(q) {
    const res = await this.find(q); if (!res.length) throw new Error(q ? `No map matching “${q}” for ${(this.game() || {}).title || 'this game'}.` : `No maps found for ${(this.game() || {}).title || 'this game'}.`);
    this.s.results = res.slice(0, 60); this.s.index = 0; this.s.followed = '';
    return this.show(res[0]);
  }
  step(dir) { // next / previous result
    if (!this.s.results.length) throw new Error('Find a map first.');
    this.s.index = (this.s.index + dir + this.s.results.length) % this.s.results.length;
    return this.show(this.s.results[this.s.index]);
  }
  view(v) { Object.assign(this.s.view, v || {}); this.s.view.zoom = Math.max(1, Math.min(12, +this.s.view.zoom || 1)); this.emit(); return this.s.view; }
  pins(list) { this.s.pins = (Array.isArray(list) ? list : []).slice(0, 20).map(p => ({ x: +p.x, y: +p.y, label: String(p.label || '').slice(0, 60), kind: p.kind || 'here' })); this.emit(); return this.s.pins; }

  // ---------------------------------------------------------------- following Rich Presence
  // Called after every RetroAchievements check. When the presence text names one of this game's maps, it comes up.
  async onPresence(text) {
    const C = this.c; if (!C.follow) return;
    const t = String(text || ''); if (!t || t === this.lastPresence) return; this.lastPresence = t;
    if (this.s.visible && this.s.followed === '' && this.s.map && C.followHold) return; // you picked a map yourself: leave it
    let res; try { res = await this.find(''); } catch (e) { return; }
    const n = ' ' + norm(t) + ' ';
    const hit = res.filter(m => { const l = norm(m.label).replace(/\b(map|in game map|ingame map|full)\b/g, '').trim(); return l.length >= 3 && n.includes(' ' + l + ' '); })
      .sort((a, b) => /in.?game/i.test(a.label) - /in.?game/i.test(b.label) || norm(b.label).length - norm(a.label).length)[0];
    if (!hit || (this.s.map && this.s.map.url === hit.url && this.s.visible)) return;
    this.s.results = res; this.s.index = res.indexOf(hit); this.s.followed = hit.label;
    this.note(`Rich Presence says “${t}” → ${hit.label}`);
    if (this.s.visible || C.follow === 'show') this.show(hit); else { this.s.map = Object.assign({}, hit, { src: this.imgUrl(hit.url) }); this.s.view = { x: 50, y: 50, zoom: 1 }; this.s.pins = []; this.emit(); }
  }

  // ---------------------------------------------------------------- the RetroAchievements guide
  guideUrl() { const g = this.game(); return g && g.guideUrl ? g.guideUrl : ''; }
  // The guide as plain text (markdown when it's the RetroAchievements guides wiki).
  async guideText() {
    const url = this.guideUrl(); if (!url) return '';
    const hit = this.guides.get(url); if (hit && Date.now() - hit.at < 6 * 3600000) return hit.text;
    let text = '', m = /github\.com\/RetroAchievements\/guides\/wiki\/([^?#]+)/i.exec(url);
    try {
      if (m) text = await this.get(`${process.env.RA_GUIDES_RAW || 'https://raw.githubusercontent.com/wiki/RetroAchievements/guides'}/${m[1]}.md`, 'text', 20);
      else text = (await this.get(url, 'text', 20)).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<(br|\/p|\/li|\/h\d|\/tr|\/div)[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/[ \t]+/g, ' ');
    } catch (e) { this.note('guide: ' + e.message); throw e; }
    text = decode(text).replace(/\n{3,}/g, '\n\n').trim();
    this.guides.set(url, { text, at: Date.now() });
    return text;
  }
  // The part of the guide about one achievement (its heading / mention and what follows), as plain text.
  async guideFor(a) {
    const text = await this.guideText(); if (!text || !a) return '';
    const lines = text.split('\n'), t = norm(a.title);
    let i = lines.findIndex(l => norm(l).includes(t) && /^\s*(#|\||\*\*|-|\d)/.test(l));
    if (i < 0) i = lines.findIndex(l => norm(l).includes(t));
    if (i < 0) return '';
    const out = []; let n = 0;
    for (let j = i; j < lines.length && n < 2400; j++) {
      if (j > i && /^#{1,4}\s/.test(lines[j]) && out.length > 2) break; // the next achievement's heading
      const l = lines[j].replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/<[^>]+>/g, '').replace(/[*_`#>|]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (l) { out.push(l); n += l.length; }
    }
    return out.join('\n');
  }
  async showGuide(words) {
    const a = this.pickAch(words); if (!a) throw new Error(words ? `No achievement matching “${words}”.` : 'No target achievement right now.');
    let text = ''; try { text = await this.guideFor(a); } catch (e) { /* no guide reachable */ }
    const max = Math.max(150, +this.c.guideChars || 600);
    this.s.guide = { id: a.id, title: a.title, description: a.description, badge: a.badge, points: a.points, type: a.type || '', text: text ? (text.length > max ? text.slice(0, max).replace(/\s+\S*$/, '') + '…' : text) : '', source: text ? 'RetroAchievements guide' : '' };
    this.s.visible = true; this.emit();
    return { guide: this.s.guide, url: this.guideUrl(), found: !!text };
  }
  hideGuide() { this.s.guide = null; this.emit(); }
  pickAch(words) {
    const g = this.game(); if (!g) return null; const w = norm(words);
    if (!w || w === 'focus' || w === 'this') return (this.o.focus && this.o.focus()) || null;
    const all = g.achievements || [];
    if (/^\d+$/.test(w)) { const byId = all.find(a => a.id === +w); if (byId) return byId; } // the app's picker sends the id
    return all.find(a => norm(a.title) === w) || all.find(a => norm(a.title).includes(w)) || all.find(a => w.split(' ').every(x => norm(a.title + ' ' + a.description).includes(x))) || null;
  }
  // ---------------------------------------------------------------- step-by-step
  setSteps(title, steps) { this.s.steps = { title: String(title || 'Steps'), list: (steps || []).map(String).filter(Boolean).slice(0, 12), cur: 0 }; this.s.visible = true; this.emit(); return this.s.steps; }
  moveStep(d) {
    const S = this.s.steps; if (!S) throw new Error('No steps yet.');
    S.cur = Math.max(0, Math.min(S.list.length, S.cur + d)); this.emit();
    return S;
  }
  clearSteps() { this.s.steps = null; this.emit(); }
  missables() { const g = this.game(); return g ? (g.achievements || []).filter(a => /missable/i.test(a.type || '')).map(a => ({ id: a.id, title: a.title, description: a.description, earned: !!a.earned })) : []; }
}

function abs(u, base) { try { return new URL(decode(u), base).href; } catch (e) { return u; } }
function dedupe(l) { const seen = new Set(); return l.filter(m => { if (seen.has(m.url)) return false; seen.add(m.url); return true; }); }
// Best matches first: every asked word in the label, then some words; own maps first on a tie.
function rank(list, q) {
  const words = norm(q).split(' ').filter(w => w && !['map', 'the', 'of', 'show', 'me'].includes(w));
  if (!words.length) return list;
  const score = m => { const l = ' ' + norm(m.label) + ' ' + norm(decodeURIComponent(m.url.split('/').pop() || '')) + ' '; let s = 0; for (const w of words) if (l.includes(' ' + w)) s += 2; else if (l.includes(w)) s += 1; if (/in.?game/i.test(m.label) && !/game/.test(norm(q))) s -= 0.5; if (m.source === 'Yours') s += 0.25; return s; };
  return list.map(m => [score(m), m]).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]).map(x => x[1]);
}

Guide.DEFAULTS = DEFAULTS; Guide.rank = rank;
module.exports = Guide;
