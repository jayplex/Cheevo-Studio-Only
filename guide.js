// 🗺️ Map & guide: helps you find your way through the game you're playing, on its own overlay (/overlay/map).
//  • Maps: your own map pictures for the game, VGMaps.com (full maps of retro games, by console), or the pictures on
//    any web page you paste. Pictures are kept in a cache folder so OBS loads them instantly next time.
//  • Follows Rich Presence: when RetroAchievements says where you are ("…in Maridia"), the matching map comes up.
//  • Pins: “you are here” / “go here” markers and notes you place on the map from the app.
//  • Guide: the game's RetroAchievements guide (its GuideURL) — the part about an achievement on a guide card.
//  • Step-by-step: a checklist you type and tick off on stream (buttons or Stream Deck addresses).
//  • Missable achievements of the game, listed in the app.
//  • 📍 You are here: a picture of the game from OBS every few seconds is looked for on the map (in the browser —
//    public/js/map-locate.js), and a marker shows where you are. For 2D games whose maps are stitched screens.
// Settings: config.mapGuide. Your own maps: config.mapGuide.maps[gameId] = [{ label, url }].
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const VGMAPS = (process.env.VGMAPS_URL || 'https://www.vgmaps.com').replace(/\/$/, '');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36 CheevoStudio';
const norm = s => String(s || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/&amp;/g, '&').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim(); // “Pokémon” = “Pokemon”
// A looser key for names written a bit differently: no little words (“Ninja Gaiden - Episode III” = “Ninja Gaiden III”,
// “Battle Network 3 - Blue” = “Battle Network 3: Blue Version”), numbers as digits, word order ignored.
const LOOSE_SKIP = new Set(['the', 'of', 'a', 'an', 'and', 'episode', 'chapter', 'version', 'edition', 'vol', 'volume']);
const looseKey = s => { const w = [...new Set(norm(s).split(' ').map(x => ({ ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', x: '10' })[x] || x).filter(x => x && !LOOSE_SKIP.has(x)))].sort(); return w.length >= 2 ? w.join(' ') : ''; };
const squash = s => norm(s).replace(/^the /, '').replace(/\s/g, '');
// Games that map sites list under another region's name: [RetroAchievements words, other name].
// Which of the game's maps Rich Presence names: every telling word of the map's label must be in the presence text
// (“Knight Man” ← “In Knight's Capital of Science”; “Norfair” ← “Samus is in Norfair”). Plain maps before “(Enemies)” copies.
const GENERIC = /^(map|maps|in|game|ingame|full|the|of|and|man|woman|stage|level|world|zone|area|act|part|round|room|rooms|dungeon|floor|enemies|enemy|items|item|with|overworld|section|areas|levels|stages|\d+)$/;
function matchPresence(maps, text) {
  const n = ' ' + norm(String(text || '').replace(/'s\b/gi, '')) + ' ';
  let best = null;
  for (const m of maps) {
    const label = String(m.label || ''), plain = norm(label.replace(/\([^)]*\)/g, ' '));
    if (!plain) continue;
    let ok = false, score = 0;
    if (plain.length >= 3 && n.includes(' ' + plain + ' ')) { ok = true; score = 100 + plain.length; } // the whole label
    else { const words = plain.split(' ').filter(w => w.length >= 3 && !GENERIC.test(w)); if (words.length && words.every(w => n.includes(' ' + w + ' '))) { ok = true; score = 50 + words.join('').length; } }
    if (!ok) continue;
    if (/\(|in.?game|enem/i.test(label)) score -= 20; // “Plant Man (Enemies)” after “Plant Man”
    if (!best || score > best.score) best = { m, score };
  }
  if (!best && /\b(overworld|over world|world map|field|outside)\b/i.test(String(text || ''))) { // “Overworld” and the map is called “Hyrule”
    const isPart = l => /\d|level|dungeon|stage|castle|cave|room|boss|warp|items?|detail|unmarked|interior|underworld|tower|palace|temple|labyrinth|enemies|second|2nd|third/i.test(l);
    const main = maps.find(m => !isPart(String(m.label || '')) && /first quest|1st/i.test(String(m.label || ''))) || maps.find(m => !isPart(String(m.label || '')));
    if (main) return main;
  }
  return best ? best.m : null;
}
const ALIASES = [['dragon quest', 'dragon warrior'], ['rockman', 'mega man'], ['rock man', 'mega man'], ['akumajou dracula', 'castlevania'], ['akumajo dracula', 'castlevania'],
  ['biohazard', 'resident evil'], ['pocket monsters', 'pokemon'], ['street fighter zero', 'street fighter alpha'], ['bare knuckle', 'streets of rage'], ['hoshi no kirby', 'kirby'],
  ['seiken densetsu 2', 'secret of mana'], ['seiken densetsu', 'final fantasy adventure'], ['ganbare goemon', 'legend of the mystical ninja'], ['zelda no densetsu', 'the legend of zelda'],
  ['super mario bros 2', 'super mario bros the lost levels'], ['super mario usa', 'super mario bros 2'], ['contra spirits', 'contra iii'], ['probotector', 'contra'], ['gradius', 'nemesis'],
  ['salamander', 'life force'], ['ninja ryukenden', 'ninja gaiden'], ['megami tensei', 'shin megami tensei'],
  ['final fantasy iv', 'final fantasy ii'], ['final fantasy vi', 'final fantasy iii'], ['mother 2', 'earthbound'], ['mother', 'earthbound beginnings'], ['makaimura', 'ghosts n goblins'],
  ['chou makaimura', 'super ghouls n ghosts'], ['shin megami tensei', 'megami tensei'], ['kaeru no tame ni', 'frog for whom the bell tolls'],
  ['sonic the hedgehog', 'sonic'], ['kaze no klonoa', 'klonoa'], ['densetsu no stafy', 'densetsu no starfy'], ['quest brian s journey', 'quest rpg brian s journey'], ['gg shinobi', 'shinobi']];
const ROMAN = ['', 'i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'];
// All the names a game might be listed under: itself, known other-region names, 2 ↔ II, without a subtitle, each half of “A | B”.
function titleVariants(title, loose) {
  const base = String(title || '').replace(/\s*[[(].*$/, '').replace(/~[^~]*~\s*/g, '').replace(/^(.*?), (The|A|An)(?=:| -| \||$)/i, '$2 $1'), out = new Set(); // “Legend of Zelda, The: …” → “The Legend of Zelda: …”
  const add = t => { t = norm(t).replace(/^the /, ''); if (t) out.add(t); };
  for (const part of base.split(/\s*\|\s*/)) {
    add(part); if (loose && /[:\-–]/.test(part)) add(part.split(/\s*[:\-–]\s*/)[0]);
    const two = /^(.{12,}?)\s+(?:&|and)\s+[^&]+$/i.exec(part); if (two && norm(two[1]).split(' ').length >= 4) add(two[1]); // “A Link to the Past & Four Swords” → “A Link to the Past”
  }
  for (const n of [...out]) for (const [a, b] of ALIASES) { if (n.startsWith(a + ' ') || n === a) add(b + n.slice(a.length)); if (n.startsWith(b + ' ') || n === b) add(a + n.slice(b.length)); }
  for (const t of [...out]) {
    add(t.replace(/\b(\d{1,2})\b/g, (m, d) => ROMAN[+d] || m)); // 2 → ii
    add(t.replace(/\b(i{1,3}|iv|v|vi{0,3}|ix|x)\b/g, m => String(ROMAN.indexOf(m)))); // ii → 2
    const e = /^(.*\S)\s+(\d{1,2}|i{1,3}|iv|v|vi{0,3}|ix|x)$/.exec(t); if (e) add(e[1] + ' part ' + (/\d/.test(e[2]) ? e[2] : ROMAN.indexOf(e[2]))); // Dragon Warrior II → Dragon Warrior Part 2
  }
  return [...out].filter(t => t.length >= 2);
}
const ENT2 = { rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"', ndash: '-', mdash: '-', hellip: '...', szlig: 'ss', aelig: 'ae', AElig: 'AE', oelig: 'oe', trade: '™', reg: '®', apos: "'" };
const decode = s => String(s || '').replace(/&([a-zA-Z])(acute|grave|circ|uml|tilde|ring|cedil|slash);/g, '$1').replace(/&(rsquo|lsquo|rdquo|ldquo|ndash|mdash|hellip|szlig|aelig|AElig|oelig|trade|reg|apos);/g, (m, e) => ENT2[e]).replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&copy;/g, '©').replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n));

// RetroAchievements console names → VGMaps atlas folders (used when the atlas index can't be read).
const SHARED_FOLDERS = { 'game boy': 'GB-GBC', 'game boy color': 'GB-GBC', gb: 'GB-GBC', gbc: 'GB-GBC', '32x': 'Genesis', 'sega cd': 'Genesis' }; // VGMaps keeps 32X and Sega CD games on the Genesis page
const FOLDERS = {
  'nes/famicom': 'NES', nes: 'NES', 'snes/super famicom': 'SuperNES', snes: 'SuperNES', 'game boy': 'GB-GBC', 'game boy color': 'GB-GBC', 'game boy advance': 'GBA',
  'genesis/mega drive': 'Genesis', 'master system': 'MasterSystem', 'game gear': 'GameGear', 'nintendo 64': 'N64', playstation: 'PSX', 'playstation 2': 'PS2',
  'pc engine/turbografx-16': 'TG16', 'pc engine cd/turbografx-cd': 'TG16', 'sega cd': 'Genesis', '32x': 'Genesis', saturn: 'Saturn', dreamcast: 'DC', 'nintendo ds': 'DS',
  'atari 2600': 'Atari2600', 'atari 7800': 'Atari7800', 'atari lynx': 'Lynx', 'virtual boy': 'VirtualBoy', gamecube: 'GCN', wonderswan: 'WS-WSC', 'neo geo pocket': 'NeoGeoPocket',
  msx: 'MSX', 'apple ii': 'AppleII', colecovision: 'ColecoVision', intellivision: 'Intellivision', psp: 'PSP', '3do interactive multiplayer': '3DO', 'atari jaguar': null, 'playstation portable': 'PSP', 'nintendo 3ds': '3DS', 'neo geo cd': 'NeoGeoCD'
, wii: 'Wii' };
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
  follow: true, autoShow: true, followHold: true, sources: { own: true, vgmaps: true }, showSec: 0, autoPan: true, panSec: 30,
  position: 'right', width: 42, height: 70, theme: 'dark', anim: 'slide', radius: 16, border: '#8a6bff', showCredit: true, showLabel: true,
  guideCard: true, guideChars: 600, stepsCard: true, pinStyle: 'pulse', maps: {},
  // 📍 You are here. source: OBS source of the game ('' = pick automatically); nativeW/H: the game's screen size (0 = auto);
  // ignoreTop/Bottom: % of the screen that's a status bar (not on the map).
  here: { enabled: false, source: '', every: 3, nativeW: 0, nativeH: 0, minConf: 0.6, marker: 'pin', emoji: '🎮', color: '#ff4f6b', size: 40, label: 'YOU', spotlight: false, trail: true, trailLen: 15,
    follow: true, screens: 4, searching: true, hideLost: true, hideAfter: 10, sprite: true, battle: true, ignoreTop: 0, ignoreBottom: 0, area: 'auto', areaL: 0, areaR: 0, areaT: 0, areaB: 0, scanMaps: true, scanAfter: 3 },
  away: {}, // kept by the app: away[gameId] = stamps of its battle / menu screens (⚔️)
  looks: {}, // kept by the app: looks[gameId] = what your character looks like (🎯 pin on your character)
  herePos: {} // kept by the app: herePos[gameId][mapUrl] = the last spot found (the settings form never overwrites it)
};

class Guide {
  // o: { root, getConfig(), state() → app state, broadcast(e, d), focus() → target achievement, log(msg) }
  constructor(o) {
    this.o = o; this.cacheDir = path.join(o.root, 'map-cache');
    this.pages = new Map(); this.guides = new Map(); this.folderMap = null;
    this.s = { visible: false, map: null, results: [], index: 0, view: { x: 50, y: 50, zoom: Math.max(1, Math.min(12, +((this.o.getConfig().mapGuide || {}).zoom) || 1)) }, pins: [], guide: null, steps: null, at: 0, followed: '' };
    this.lastPresence = ''; this.hideT = null; this.lease = null; this.frameHit = null; this.inputs = null; this.fails = 0; this.posSavedAt = 0;
  }
  get c() {
    const cfg = this.o.getConfig(), a = cfg.mapGuide = cfg.mapGuide || {};
    for (const k of Object.keys(DEFAULTS)) if (a[k] === undefined) a[k] = JSON.parse(JSON.stringify(DEFAULTS[k]));
    a.sources = Object.assign({}, DEFAULTS.sources, a.sources); if (!a.maps || typeof a.maps !== 'object') a.maps = {};
    if (!a.here || typeof a.here !== 'object') a.here = {}; for (const k in DEFAULTS.here) if (a.here[k] === undefined) a.here[k] = DEFAULTS.here[k]; // filled in place: callers keep a reference
    if (!a.herePos || typeof a.herePos !== 'object' || Array.isArray(a.herePos)) a.herePos = {};
    if (!a.looks || typeof a.looks !== 'object' || Array.isArray(a.looks)) a.looks = {};
    if (!a.away || typeof a.away !== 'object' || Array.isArray(a.away)) a.away = {};
    return a;
  }
  save() { this.o.save && this.o.save(); }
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
    if (this.tokC && this.tokC.base === base && this.tokC.html === html) return this.tokC.out; // the same page again (📚 library check)
    const out0 = this.tokens0(html, base); this.tokC = { base, html, out: out0 }; return out0;
  }
  tokens0(html, base) {
    // A quoted address keeps everything up to its own closing quote — VGMaps' “LegendOfZelda-Link'sAwakeningDX-Koholint.png”
    const out = [], re = /<a\b[^>]*?href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>|<img\b[^>]*?src\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>|<[^>]+>|([^<]+)/gi;
    let r;
    while ((r = re.exec(html))) {
      const m = [r[0], r[1] || r[2] || r[3], r[4], r[5] || r[6] || r[7], r[8]];
      if (m[1]) { const href = abs(m[1], base), text = decode(m[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim(); if (/\.(png|gif|jpe?g|webp)(\?|$)/i.test(href)) out.push({ t: 'img', href, text }); else if (text) out.push({ t: 'text', v: text, href }); }
      else if (m[3]) out.push({ t: 'pic', href: abs(m[3], base) });
      else if (m[4]) { const v = decode(m[4]).replace(/\s+/g, ' ').trim(); if (v) out.push({ t: 'text', v }); }
    }
    return out;
  }

  // ---------------------------------------------------------------- VGMaps
  async vgFolder(consoleName) {
    const key = String(consoleName || '').toLowerCase().trim();
    if (SHARED_FOLDERS[key]) return SHARED_FOLDERS[key]; // VGMaps keeps some consoles together (Game Boy + Color: GB-GBC)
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
  async vgMaps(game) { // the game's own names first; without the subtitle only when those find nothing
    const l = await this.vgMapsFor(game, false);
    return l.length || !/[:\-–]/.test(game.title || '') ? l : this.vgMapsFor(game, true);
  }
  async vgMapsFor(game, loose) {
    const folder = await this.vgFolder(game.console || ''); if (!folder) return [];
    const base = `${VGMAPS}/Atlas/${folder}/index.htm`, html = await this.page(base, 24), toks = this.tokens(html, base);
    const names = [].concat(game.names || [], titleVariants(game.title, loose)).map(t => norm(t).replace(/^the /, '')).filter(Boolean);
    const wantSq = [...new Set(names.map(t => t.replace(/\s/g, '')))], first = wantSq[0] || '';
    const wantLoose = new Set(names.map(looseKey).filter(Boolean));
    // Sections start at "<Game> Maps ©"; an image link belongs to the last section heading before it.
    let cur = null; const out = [];
    for (let i = 0; i < toks.length; i++) {
      const k = toks[i];
      if (k.t === 'text') {
        if (/order poster|poster maps|sponsor|donat/i.test(k.v)) continue; // “Order poster maps of this game from NESMaps” is not a heading (“Castlevania: Order Of Ecclesia” is)
        const h = /^(.*?)\s*Maps\s*(©|\(c\)|$)/.exec(k.v);
        if (h && k.v.length < 160) {
          let name = h[1];
          if (!name) for (let j = i - 1; j >= 0 && j > i - 3; j--) if (toks[j].t === 'text') { name = toks[j].v; break; } // “<b>Dragon Warrior</b> Maps ©”
          if (name) { // “Final Fantasy V (J)”, “Lunar: Eternal Blue (Sega CD)”, “Final Fantasy III / Final Fantasy VI”, “Phantasy Star (IV): …”
            const ns = []; for (const n of name.split(/\s+\/\s+/)) ns.push(n.replace(/\s*\([^)]*\)/g, ''), n.replace(/[()]/g, ''));
            cur = { sq: ns.map(n => norm(n).replace(/^the /, '').replace(/\s/g, '')).filter(Boolean), loose: ns.map(looseKey).filter(Boolean) };
          }
        }
        continue;
      }
      if (k.t !== 'img') continue;
      const file = decodeURIComponent(k.href.split('/').pop() || ''), fsq = file.toLowerCase().replace(/[^a-z0-9]/g, '');
      const inSection = cur && (cur.sq.some(c => wantSq.includes(c)) || cur.loose.some(c => wantLoose.has(c)));
      if (!inSection && !(first.length >= 5 && fsq.startsWith(first) && /^[^a-z0-9]/.test(file.toLowerCase().replace(/[^a-z0-9_ -]/g, '').slice(first.length) || '-'))) continue; // “SuperMetroid-…” but not “SuperMetroid2-…”
      let label = k.text && !/^\d+\s*x\s*\d+/.test(k.text) ? k.text : '';
      if (!label) { for (let j = i - 1; j >= 0 && j > i - 4; j--) if (toks[j].t === 'text' && !/^\d|kB|MB|PNG|GIF|ripped/i.test(toks[j].v)) { label = toks[j].v; break; } }
      if (!label) label = file.replace(/\.[a-z]+$/i, '').replace(/^[^-]*-/, '').replace(/[-_]+/g, ' ');
      out.push({ label: label.replace(/\s+\d+\s*x\s*\d+.*$/, '').trim(), url: k.href, source: 'VGMaps', credit: 'map: VGMaps.com' });
    }
    return nameGroups(dedupe(out));
  }
  // Pictures on any web page (a wiki or guide page with maps), biggest-looking first.
  async pageMaps(url) {
    const html = await this.page(url, 6), toks = this.tokens(html, url), out = [];
    for (const k of toks) if ((k.t === 'img' || k.t === 'pic') && /\.(png|gif|jpe?g|webp)(\?|$)/i.test(k.href) && !/(icon|logo|avatar|sprite|button|banner|thumb\/\d+px)/i.test(k.href))
      out.push({ label: k.text || decodeURIComponent(k.href.split('/').pop()).replace(/\.[a-z]+(\?.*)?$/i, '').replace(/[-_]+/g, ' '), url: k.href.replace(/\/revision\/latest\/scale-to-width-down\/\d+/, '/revision/latest'), source: new URL(url).host, credit: 'map: ' + new URL(url).host });
    return dedupe(out).slice(0, 40);
  }
  // The name VGMaps lists this game under, when it isn't RetroAchievements' name (kept per game).
  rememberName(g, name) { this.c.vgName = this.c.vgName || {}; this.c.vgName[g.id] = String(name).trim().slice(0, 80); this.note(`Maps for ${g.title} are listed as “${this.c.vgName[g.id]}” — remembered.`); this.save(); }
  forgetName(g) { if (this.c.vgName && g) { delete this.c.vgName[g.id]; this.save(); } }
  own(game) { const l = (this.c.maps || {})[game.id] || []; return l.filter(m => m && m.url).map(m => ({ label: m.label || 'Map', url: m.url, source: 'Yours', credit: m.credit || '' })); }
  // Maps for the current game, matching the words asked for (all of them when nothing is asked).
  async find(query) {
    const g = this.game(); const q = String(query || '').trim();
    if (/^https?:\/\//i.test(q)) return this.pageMaps(q);
    if (!g) throw new Error('No game is being tracked.');
    const C = this.c, all = [], errors = [];
    if (C.sources.own !== false) all.push(...this.own(g));
    if (C.sources.vgmaps !== false) {
      const vgName = (C.vgName || {})[g.id], tryName = async names => { const l = await this.vgMaps(Object.assign({}, g, { names })); return l; };
      try {
        let l = await tryName(vgName ? [vgName] : []);
        // Nothing under the game's name: the words typed may be the name VGMaps uses (“Dragon Warrior”) — remember it for this game.
        if (!l.length && q && !vgName) { l = await tryName([q]); if (l.length) { this.rememberName(g, q); return rank(l, ''); } }
        if (!l.length && C.sources.ai !== false && this.otherNames) { for (const n of await this.otherNames(g)) { l = await tryName([n]); if (l.length) { this.rememberName(g, n); break; } } }
        all.push(...l);
      } catch (e) { errors.push('VGMaps: ' + e.message); }
    }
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
  // After a restart (an update): the map that was on screen for this game comes back. Kept per game in lastShown.
  restoreShown() {
    const g = this.game(); if (!g || this.restoredFor === g.id) return;
    if (this.restoredFor != null) { // another game: nothing of the last game's maps stays
      Object.assign(this.s, { map: null, results: [], index: 0, followed: '', pins: [], guide: null, visible: false }); this.lastPresence = ''; this.jumpWait = null; this.hereFor();
    }
    this.restoredFor = g.id;
    const L = (this.c.lastShown || {})[g.id];
    if (L && L.url && !this.s.map && this.mapIsFor(L, g)) { this.s.map = { label: L.label || 'Map', url: L.url, source: L.source || '', credit: L.credit || '', src: this.imgUrl(L.url), gameId: g.id }; this.s.visible = !!L.visible; this.s.followed = L.followed != null ? String(L.followed) : 'restored'; this.hereFor(); }
  }
  // A saved map belongs to this game (entries from before 1.53.1 have no game id: their file name has to fit the game).
  mapIsFor(L, g) {
    if (L.gameId != null) return +L.gameId === +g.id;
    if (L.source === 'Yours') return true;
    const file = decodeURIComponent(String(L.url).split('/').pop() || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    return titleVariants(g.title, true).concat((this.c.vgName || {})[g.id] || []).some(t => { const q = norm(t).replace(/\s/g, ''); return q.length >= 4 && file.startsWith(q); });
  }
  rememberShown() {
    const g = this.game(); if (!g) return;
    if (this.s.map && this.s.map.gameId != null && +this.s.map.gameId !== +g.id) return;
    const all = this.c.lastShown = (this.c.lastShown && typeof this.c.lastShown === 'object') ? this.c.lastShown : {};
    const m = this.s.map, cur = all[g.id], next = m ? { label: m.label, url: m.url, source: m.source || '', credit: m.credit || '', visible: !!this.s.visible, followed: this.s.followed || '', gameId: g.id } : null;
    if (JSON.stringify(cur || null) === JSON.stringify(next)) return;
    if (next) { delete all[g.id]; all[g.id] = next; const ks = Object.keys(all); if (ks.length > 50) delete all[ks[0]]; } else delete all[g.id];
    this.save();
  }
  state() { this.restoreShown(); const settings = Object.assign({}, this.c); delete settings.maps; delete settings.herePos; delete settings.looks; delete settings.away; delete settings.vgName; delete settings.lastShown; const g = this.game(); return Object.assign({}, this.s, { here: this.hereState(), settings, maps: undefined, vgName: g && this.c.vgName ? this.c.vgName[g.id] || '' : '' }); } // big per-game lists stay on the server
  emit() { this.s.at = Date.now(); this.o.broadcast('map', this.state()); this.rememberShown(); }
  show(map, opts) {
    opts = opts || {};
    if (map) { this.s.map = Object.assign({}, map, { src: this.imgUrl(map.url), gameId: (this.game() || {}).id }); if (!opts.keepView) this.s.view = this.freshView(); if (!opts.keepPins) this.s.pins = []; this.hereFor(); }
    if (!this.s.map && !this.s.guide && !this.s.steps) throw new Error('Nothing to show yet — find a map first.');
    this.s.visible = true; this.emit(); this.rememberShown();
    clearTimeout(this.hideT); const sec = +this.c.showSec || 0; if (sec > 0 && !opts.stay) this.hideT = setTimeout(() => this.hide(), sec * 1000);
    if (map) this.img(map.url).catch(e => this.note(`couldn’t load “${map.label}”: ${e.message}`)); // warm the cache
    return this.state();
  }
  hide() { clearTimeout(this.hideT); this.s.visible = false; this.emit(); this.rememberShown(); }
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
  view(v) {
    const z0 = this.s.view.zoom; Object.assign(this.s.view, v || {}); this.s.view.zoom = Math.max(1, Math.min(12, +this.s.view.zoom || 1));
    if (v && v.zoom != null && this.s.view.zoom !== z0) { this.c.zoom = this.s.view.zoom; clearTimeout(this.zoomSaveT); this.zoomSaveT = setTimeout(() => this.save(), 1500); } // remembered for the next map (and restarts)
    this.emit(); return this.s.view;
  }
  freshView() { return { x: 50, y: 50, zoom: Math.max(1, Math.min(12, +this.c.zoom || 1)) }; } // a new map keeps your zoom
  pins(list) { this.s.pins = (Array.isArray(list) ? list : []).slice(0, 20).map(p => ({ x: +p.x, y: +p.y, label: String(p.label || '').slice(0, 60), kind: p.kind || 'here' })); this.emit(); return this.s.pins; }

  // ---------------------------------------------------------------- 📍 you are here
  // The pages do the matching (a browser has canvas; this app has no picture libraries): the overlay — or the app page
  // when no overlay is open — asks GET /api/map/frame every few seconds, looks for the frame on the map and sends the
  // spot back (POST /api/map/here). Only one page at a time gets frames: an overlay in OBS before a preview before the app.
  // s.here = { map, x, y (% of the map), rect, conf, lost, at, trail: [{x, y}], hint: { cx, cy, tw, th } } for the map on screen.
  hereFor() { // a new map: the spot remembered for it (faded until it's found again), so the search starts there
    const url = this.s.map && this.s.map.url, g = this.game(), P = url && g ? (this.c.herePos[g.id] || {})[url] : null;
    this.s.here = { map: url || '', x: P ? P.x : null, y: P ? P.y : null, rect: P ? P.rect || null : null, conf: 0, lost: true, at: 0, trail: [], area: '', hint: P ? { cx: P.cx, cy: P.cy, tw: P.tw, th: P.th } : null };
    this.fails = 0;
  }
  hereOn() { return !!(this.c.here.enabled && this.s.map); }
  hereState() { if (!this.s.here || this.s.here.map !== ((this.s.map && this.s.map.url) || '')) this.hereFor(); return Object.assign({}, this.s.here, { avatar: (((this.o.state && this.o.state()) || {}).user || {}).pic || '' }); }
  emitHere() { this.o.broadcast('map-here', this.hereState()); }
  // OBS's sources that show video, and the one picked for the game (the one you chose, or the first game / video capture).
  async hereSources(fresh) {
    const obs = this.o.obs && this.o.obs(); if (!obs) throw new Error('OBS isn’t set up in this app.');
    if (!fresh && this.inputs && Date.now() - this.inputs.at < 60000) return this.inputs;
    const r = await obs.request('GetInputList', {}), list = ((r && r.inputs) || []).map(i => ({ name: i.inputName, kind: i.unversionedInputKind || i.inputKind || '' })).filter(i => i.name && !AUDIO.test(i.kind));
    this.inputs = { at: Date.now(), list, auto: pickSource(list) };
    return this.inputs;
  }
  // A picture of the game, for the page that matches. who: 'overlay' | 'preview' | 'app' | 'test'; id: that page.
  async frame(who, id, force) {
    const L = this.c.here, url = this.s.map && this.s.map.url;
    if (!force && (!L.enabled || !((url && this.s.visible) || (!url && L.scanMaps !== false && this.game())))) return { skip: true, why: 'off' }; // only while the map is on screen
    const R = { overlay: 3, preview: 2, app: 1 }, ttl = Math.max(1, +L.every || 3) * 2000 + 3000, Le = this.lease;
    if (!force) {
      if (Le && Le.id !== id && Date.now() - Le.at < ttl && (R[Le.who] || 0) >= (R[who] || 0)) return { skip: true, why: 'busy' }; // another page is on it
      this.lease = { id, who, at: Date.now() };
    }
    const obs = this.o.obs && this.o.obs(); if (!obs || !obs.sess) throw new Error('OBS isn’t connected — set it up on the OBS card (Setup tab) first.');
    let source = L.source; if (!source) { source = (await this.hereSources()).auto; if (!source) throw new Error('No game or video capture source found in OBS — pick the game’s source.'); }
    const F = this.frameHit; // two overlays at once: the same picture
    if (!force && F && F.source === source && Date.now() - F.at < 400) return F.out;
    const img = await obs.screenshot(source, 320, 'png');
    if (!img) throw new Error('OBS sent no picture of “' + source + '”.');
    const out = { img, source, map: url || '', at: Date.now(), hint: this.s.here && this.s.here.map === url ? this.s.here.hint : null, console: (this.game() || {}).console || '', away: this.awayFor(), battle: /\b(battle|battling|fight(ing)?|combat|vs\.?|boss)\b/i.test(this.presence || ''), look: this.lookFor() };
    this.frameHit = { source, at: Date.now(), out };
    return out;
  }
  // What a page found. r: { map, ok, x, y, rect, conf, cx, cy, size: { tw, th } }
  report(r) {
    r = r || {}; const L = this.c.here, url = this.s.map && this.s.map.url;
    if (!url || r.map !== url) return { ok: false, stale: true }; // the map changed while it was looking
    if (r.awayLearn) this.learnAway(r.awayLearn);
    const H0 = this.hereState();
    if (r.away && !r.ok && this.c.here.battle !== false && H0.x != null && H0.map === url) { // ⚔️ in a battle / a menu: keep your spot
      if (!H0.away) this.note('⚔️ battle / menu screen — keeping your spot');
      H0.away = true; H0.lost = false; H0.at = Date.now(); this.fails = 0; delete H0.avatar; this.s.here = H0; this.emitHere();
      return { ok: false, away: true };
    }
    const H = H0; H.away = false; let ok = !!r.ok && isFinite(+r.x) && isFinite(+r.y) && +r.conf >= (+L.minConf || 0);
    // look-alike rooms (Zelda dungeons): the matcher found several equally good spots and wasn't following you from a known
    // spot — don't jump to one of them; with no spot yet, show the guess faded (“?”)
    if (ok && r.ambiguous && !r.near && !r.manual) { if (H.x == null) { r = Object.assign({}, r, { held: true }); H.x = clamp(r.x); H.y = clamp(r.y); H.lost = true; } else r = Object.assign({}, r, { held: true }); ok = false; }
    // a far jump that isn't very sure has to be seen twice in a row before the pin moves (a look-alike room elsewhere)
    if (ok && !H.lost && H.x != null && +r.conf < 0.85 && !r.via) { // (not when 🚪🧭🎮 map-follow.js picked the room)
      const far = Math.abs(+r.x - H.x) > Math.max(3, (+(r.rect || {}).w || 3) * 2) || Math.abs(+r.y - H.y) > Math.max(3, (+(r.rect || {}).h || 3) * 2);
      if (far) { const P = this.jumpWait; if (!P || Math.abs(P.x - r.x) > 2 || Math.abs(P.y - r.y) > 2) { this.jumpWait = { x: +r.x, y: +r.y }; ok = false; r = Object.assign({}, r, { held: true }); } else this.jumpWait = null; }
      else this.jumpWait = null;
    }
    H.conf = Math.round((+r.conf || 0) * 1000) / 1000; H.at = Date.now();
    if (ok) {
      const x = clamp(r.x), y = clamp(r.y), last = H.trail[H.trail.length - 1];
      if (!last || Math.hypot(last.x - x, last.y - y) > 0.4) { H.trail.push({ x, y }); H.trail = H.trail.slice(-Math.max(1, Math.min(60, +L.trailLen || 15))); }
      Object.assign(H, { x, y, lost: false, rect: r.rect ? { x: clamp(r.rect.x), y: clamp(r.rect.y), w: clamp(r.rect.w), h: clamp(r.rect.h) } : null });
      if (r.size && +r.size.tw > 0) H.hint = { cx: Math.round(+r.cx || 0), cy: Math.round(+r.cy || 0), tw: Math.round(+r.size.tw), th: Math.round(+r.size.th) };
      this.fails = 0; this.rememberHere(H);
    } else if (!r.held) { H.lost = true; this.fails++; }
    if (ok && r.look) this.learnLook(r.look);
    delete H.avatar; this.s.here = H; this.emitHere();
    return { ok, fails: this.fails };
  }
  // 🎨 what your character looks like in this game (colours + width) and where the game keeps you on screen — learned from
  // picks the page trusts, so the pin finds you among enemies next time. Slowly blended, so one wrong pick doesn't stick.
  lookFor() { const g = this.game(), L = g && this.c.looks && this.c.looks[g.id]; return L && L.n >= 2 ? { h: L.h, w: L.w, pos: L.pos } : null; }
  learnLook(k) {
    const g = this.game(); if (!g || !k || !Array.isArray(k.h) || k.h.length !== 64) return;
    const all = this.c.looks = this.c.looks || {}, a = all[g.id], h = k.h.map(v => Math.max(0, Math.min(1, +v || 0)));
    const pos = k.pos && isFinite(+k.pos.x) && isFinite(+k.pos.y) ? { x: Math.max(0, Math.min(1, +k.pos.x)), y: Math.max(0, Math.min(1, +k.pos.y)) } : null;
    if (!a) all[g.id] = { h, w: +k.w || 0, pos, n: 1, at: Date.now() };
    else {
      const t = k.from === 'ai' ? 0.5 : 0.15; a.h = a.h.map((v, i) => Math.round((v * (1 - t) + h[i] * t) * 1e4) / 1e4);
      a.w = Math.round(((a.w || +k.w || 0) * (1 - t) + (+k.w || 0) * t) * 10) / 10;
      if (pos) a.pos = a.pos ? { x: Math.round((a.pos.x * 0.9 + pos.x * 0.1) * 1e3) / 1e3, y: Math.round((a.pos.y * 0.9 + pos.y * 0.1) * 1e3) / 1e3 } : pos;
      a.n = Math.min(999, (a.n || 1) + 1); a.at = Date.now();
    }
    const ks = Object.keys(all); if (ks.length > 300) delete all[ks[0]];
    if (Date.now() - (this.lookSavedAt || 0) > 30000) { this.lookSavedAt = Date.now(); this.save(); }
  }
  // ⚔️ battle / menu screens of each game (small stamps), learned by the page: up to 24 per game, newest kept
  awayFor() { const g = this.game(), A = g && this.c.away && this.c.away[g.id]; return Array.isArray(A) && A.length ? A : null; }
  learnAway(list) {
    const g = this.game(); if (!g || !Array.isArray(list)) return;
    const all = this.c.away = this.c.away || {}, A = all[g.id] = Array.isArray(all[g.id]) ? all[g.id] : [];
    for (const t of list.slice(0, 4)) {
      if (!Array.isArray(t) || t.length !== 192 || !t.every(v => isFinite(+v))) continue;
      const v = t.map(x => Math.round(Math.max(-9, Math.min(9, +x)) * 100) / 100);
      const dup = A.findIndex(b => { let s = 0; for (let i = 0; i < 192; i++) s += b[i] * v[i]; return s / 192 > 0.95; });
      if (dup >= 0) A.splice(dup, 1); A.push(v);
    }
    while (A.length > 24) A.shift();
    const ks = Object.keys(all); if (ks.length > 300) delete all[ks[0]];
    this.save();
  }
  forgetLook() { const g = this.game(); if (g && this.c.looks) delete this.c.looks[g.id]; if (g && this.c.away) delete this.c.away[g.id]; this.save(); return { ok: true }; }
  rememberHere(H) { // per game + map, so it starts where you were next time (written to disk at most every 30 s)
    const g = this.game(); if (!g || !H.map) return;
    const all = this.c.herePos[g.id] = this.c.herePos[g.id] || {};
    delete all[H.map]; all[H.map] = Object.assign({ x: H.x, y: H.y, rect: H.rect }, H.hint || {}); const ks = Object.keys(all); if (ks.length > 100) delete all[ks[0]];
    if (Date.now() - this.posSavedAt > 30000) { this.posSavedAt = Date.now(); this.save(); }
  }
  // 📍 “I'm here”: you clicked your spot on the map preview — the matcher follows you from there (x, y in % of the map)
  setHere(x, y) {
    const url = this.s.map && this.s.map.url; if (!url) throw new Error('Show a map first.');
    const H = this.hereState(), hint = H.hint || {};
    H.x = clamp(x); H.y = clamp(y); H.lost = false; H.conf = 1; H.at = Date.now(); H.ai = false; H.manual = true; H.rect = null;
    H.hint = { tw: hint.tw || 0, th: hint.th || 0, manualX: H.x, manualY: H.y }; // the page turns this into map pixels (it knows the map's size)
    H.trail = (H.trail || []).concat([{ x: H.x, y: H.y }]).slice(-Math.max(1, Math.min(60, +this.c.here.trailLen || 15)));
    this.fails = 0; this.jumpWait = null; this.lastPinnedAt = Date.now();
    delete H.avatar; this.s.here = H; this.emitHere(); this.rememberHere(H);
    return this.hereState();
  }
  forgetHere() { const g = this.game(), url = this.s.map && this.s.map.url; if (g && url && this.c.herePos[g.id]) { delete this.c.herePos[g.id][url]; this.save(); } this.hereFor(); this.emitHere(); }

  // ---------------------------------------------------------------- following Rich Presence
  // Called after every RetroAchievements check. When the presence text names one of this game's maps, it comes up.
  async onPresence(text) {
    this.restoreShown(); // after a restart: the saved map first, then follow
    const C = this.c;
    if (C.follow && typeof C.follow === 'object') { C.track = Object.assign({}, C.track || {}, C.follow); C.follow = true; } // (older settings)
    if (!C.follow) return;
    const t = String(text || ''); if (!t || t === this.lastPresence) return; this.lastPresence = t;
    if (this.s.visible && this.s.followed === '' && this.s.map && C.followHold) return; // you picked a map yourself: leave it
    let res; try { res = await this.find(''); } catch (e) { return; }
    const hit = matchPresence(res, t);
    if (!hit || (this.s.map && this.s.map.url === hit.url && this.s.visible)) return;
    this.s.results = res; this.s.index = res.indexOf(hit); this.s.followed = hit.label;
    this.note(`Rich Presence says “${t}” → ${hit.label}`);
    // up it comes when “📍 You are here” is on (it hides itself again while it can't find you), or when it was already up
    if (this.s.visible || C.follow === 'show' || (C.autoShow !== false && C.here && C.here.enabled)) this.show(hit); else { this.s.map = Object.assign({}, hit, { src: this.imgUrl(hit.url), gameId: (this.game() || {}).id }); this.s.view = this.freshView(); this.s.pins = []; this.hereFor(); this.emit(); }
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

// OBS inputs: audio ones are never the game picture; game capture first, then capture cards / cameras, then windows.
const AUDIO = /audio|wasapi|pulse|alsa|coreaudio|jack|sck_audio/i;
function pickSource(list) {
  const by = re => list.find(i => re.test(i.kind));
  return (by(/^game_capture/) || by(/^(dshow_input|av_capture_input|macos-avcapture|v4l2_input|decklink-input|ndi_source)/) || list.find(i => /game|retroarch|emu|bizhawk|snes|nes\b|capture/i.test(i.name) && !/display|monitor|screen|browser|text|image/i.test(i.kind)) ||
    by(/^(window_capture|xcomposite_input|pipewire-window)/) || { name: '' }).name;
}
const clamp = v => Math.round(Math.max(0, Math.min(100, +v)) * 10) / 10;
function abs(u, base) { try { return new URL(decode(u), base).href; } catch (e) { return u; } }
// Maps with the same name in one game (Zelda's First and Second Quest both have "Level-1"): the part of the file name between
// the game and the map name tells them apart ("LegendOfZelda-SecondQuest-Level-1.png" -> "Level-1 (Second Quest)").
function nameGroups(list) {
  const count = new Map(); for (const m of list) count.set(m.label, (count.get(m.label) || 0) + 1);
  const words = t => t.replace(/([a-z])([A-Z0-9])/g, '$1 $2').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  const squashed = t => String(t).toLowerCase().replace(/\([^)]*\)/g, '').replace(/[^a-z0-9]/g, '');
  const groupOf = m => { const parts = decodeURIComponent(String(m.url).split('/').pop() || '').replace(/\.[a-z]+$/i, '').split('-'); return parts.length > 2 ? parts[1] : ''; };
  const groups = new Set(list.map(groupOf).filter(g => /^(first|second|third|1st|2nd|3rd|master|hero|original|remix|normal|hard|expert)?\s*(quest|mode|loop|playthrough)$/i.test(words(g))));
  for (const m of list) {
    if ((count.get(m.label) || 0) < 2 && !(groups.size >= 2 && groups.has(groupOf(m)))) continue;
    const parts = decodeURIComponent(String(m.url).split('/').pop() || '').replace(/\.[a-z]+$/i, '').split('-');
    const lab = String(m.label).toLowerCase().replace(/[^a-z0-9]/g, ''), labBase = squashed(m.label);
    let end = parts.length; // the last parts that spell the map's name
    for (let k = parts.length - 1; k > 0; k--) { const tail = parts.slice(k).join('').toLowerCase().replace(/[^a-z0-9]/g, ''); if (tail === lab || tail === labBase || (labBase && tail.startsWith(labBase))) { end = k; break; } }
    const group = words(parts.slice(1, end).join('-'));
    if (group && group.length <= 40) m.label = `${m.label} (${group})`;
  }
  return list;
}
function dedupe(l) { const seen = new Set(); return l.filter(m => { if (seen.has(m.url)) return false; seen.add(m.url); return true; }); }
// Best matches first: every asked word in the label, then some words; own maps first on a tie.
function rank(list, q) {
  const words = norm(q).split(' ').filter(w => w && !['map', 'the', 'of', 'show', 'me'].includes(w));
  if (!words.length) return list;
  const score = m => { const l = ' ' + norm(m.label) + ' ' + norm(decodeURIComponent(m.url.split('/').pop() || '')) + ' '; let s = 0; for (const w of words) if (l.includes(' ' + w)) s += 2; else if (l.includes(w)) s += 1; if (/in.?game/i.test(m.label) && !/game/.test(norm(q))) s -= 0.5; if (m.source === 'Yours') s += 0.25; return s; };
  return list.map(m => [score(m), m]).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]).map(x => x[1]);
}

Guide.titleVariants = titleVariants; Guide.matchPresence = matchPresence; Guide.nameGroups = nameGroups; Guide.DEFAULTS = DEFAULTS; Guide.pickSource = pickSource; Guide.rank = rank;
require('./map-heat.js')(Guide); // 💀🏆 deaths & unlocks marked on the map (map-heat.js)
require('./map-target.js')(Guide); // 🎯 target pin · ➰ the way there · ⚠️ missable alarm (map-target.js)
require('./map-stitch.js')(Guide); // 🧩 build your own map while you play (map-stitch.js)
require('./map-follow.js')(Guide);
require('./map-library.js')(Guide); // 📚 which of my games have maps (map-library.js) // 🚪🧭🎮 following you through look-alike rooms (map-follow.js)
module.exports = Guide;
