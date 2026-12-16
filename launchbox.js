// LaunchBox link: finds the current RetroAchievements game in a local LaunchBox library and serves its artwork
// (box, clear logo, 3D box, cart, fanart, screenshots...) straight from the LaunchBox Images folder.
// Read-only: nothing in the LaunchBox folder is ever changed.
'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');

// Art kinds offered in the app → LaunchBox image folders to try, best first.
const TYPES = {
  box: ['Box - Front', 'Box - Front - Reconstructed', 'Fanart - Box - Front'],
  box3d: ['Box - 3D'],
  back: ['Box - Back', 'Box - Back - Reconstructed', 'Fanart - Box - Back'],
  logo: ['Clear Logo'],
  cart: ['Cart - Front', 'Cart - 3D', 'Disc', 'Fanart - Cart - Front'],
  disc: ['Disc', 'Fanart - Disc'],
  fanart: ['Fanart - Background', 'Amazon Background', 'Epic Games Background', 'Origin Background', 'Uplay Background', 'Screenshot - Gameplay'],
  screenshot: ['Screenshot - Gameplay', 'Screenshot', 'Screenshot - Game Title'],
  title: ['Screenshot - Game Title', 'Screenshot - Game Select'],
  banner: ['Banner', 'Steam Banner'],
  marquee: ['Arcade - Marquee', 'Banner'],
  square: ['Square', 'Icon', 'Box - Front']
};
const TYPE_LABELS = { box: 'Box front', box3d: '3D box', back: 'Box back', logo: 'Clear logo', cart: 'Cart / disc', disc: 'Disc', fanart: 'Fanart background', screenshot: 'Gameplay screenshot', title: 'Title screen', banner: 'Banner', marquee: 'Marquee', square: 'Square icon' };
const IMAGE_EXT = /\.(png|jpe?g|gif|webp|bmp)$/i;
const REGION_ORDER = ['', 'North America', 'United States', 'World', 'Europe', 'United Kingdom', 'Australia', 'Japan'];

// RetroAchievements console ID → LaunchBox's standard platform names.
const CONSOLES = {
  1: ['Sega Genesis', 'Sega Mega Drive'], 2: ['Nintendo 64'], 3: ['Super Nintendo Entertainment System', 'Nintendo Super Famicom', 'Super Famicom'],
  4: ['Nintendo Game Boy'], 5: ['Nintendo Game Boy Advance'], 6: ['Nintendo Game Boy Color'],
  7: ['Nintendo Entertainment System', 'Nintendo Famicom', 'Nintendo Famicom Disk System'], 8: ['NEC TurboGrafx-16', 'NEC PC Engine', 'PC Engine'],
  9: ['Sega CD', 'Sega Mega-CD'], 10: ['Sega 32X'], 11: ['Sega Master System'], 12: ['Sony Playstation'], 13: ['Atari Lynx'],
  14: ['SNK Neo Geo Pocket', 'SNK Neo Geo Pocket Color'], 15: ['Sega Game Gear'], 16: ['Nintendo GameCube'], 17: ['Atari Jaguar'], 18: ['Nintendo DS'],
  19: ['Nintendo Wii'], 21: ['Sony Playstation 2'], 23: ['Magnavox Odyssey 2'], 24: ['Nintendo Pokemon Mini'], 25: ['Atari 2600'], 27: ['Arcade', 'MAME'],
  28: ['Nintendo Virtual Boy'], 29: ['Microsoft MSX', 'Microsoft MSX2'], 33: ['Sega SG-1000'], 37: ['Amstrad CPC'], 38: ['Apple II'], 39: ['Sega Saturn'],
  40: ['Sega Dreamcast'], 41: ['Sony PSP'], 43: ['3DO Interactive Multiplayer'], 44: ['ColecoVision'], 45: ['Mattel Intellivision'], 46: ['GCE Vectrex'],
  47: ['NEC PC-8801'], 49: ['NEC PC-FX'], 51: ['Atari 7800'], 53: ['WonderSwan', 'WonderSwan Color'], 56: ['SNK Neo Geo CD'], 57: ['Fairchild Channel F'],
  63: ['Watara Supervision'], 76: ['NEC TurboGrafx-CD', 'NEC PC Engine CD'], 77: ['Atari Jaguar CD'], 78: ['Nintendo DSi'], 80: ['Uzebox']
};

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = s => String(s || '').replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e] ?? m));
const tag = (xml, name) => { const m = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(xml); return m ? decode(m[1]) : ''; };

// Loose key for comparing names: case, accents, punctuation and spacing don't matter.
const key = s => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '');
const ROMAN = { ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', x: '10', xi: '11', xii: '12', xiii: '13' };
function normTitle(s) {
  let t = String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
  t = t.replace(/~[^~]*~/g, ' ').replace(/\[[^\]]*\]/g, ' ').replace(/\([^)]*\)/g, ' ').replace(/&/g, ' and ');
  t = t.replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/).map(w => ROMAN[w] || w).filter(w => w !== 'the').join(' ');
  return t;
}
const tokens = s => new Set(normTitle(s).split(' ').filter(Boolean));
function dice(a, b) { const A = tokens(a), B = tokens(b); if (!A.size || !B.size) return 0; let n = 0; for (const x of A) if (B.has(x)) n++; return 2 * n / (A.size + B.size); }
const mainTitle = s => normTitle(String(s || '').split(/:| - /)[0]);
const romBase = p => key(path.basename(String(p || '').replace(/\\/g, '/')).replace(/\.[^.]+$/, ''));

class LaunchBox {
  constructor() { this.reset(); }
  reset() { this.dir = ''; this.games = []; this.byId = new Map(); this.platformDirs = new Map(); this.imageIndex = new Map(); this.scannedAt = 0; this.error = null; this.platforms = []; }

  static candidates() {
    const home = os.homedir(), list = [path.join(home, 'LaunchBox'), path.join(home, 'Documents', 'LaunchBox'), path.join(home, 'Desktop', 'LaunchBox')];
    if (process.platform === 'win32') for (const d of 'CDEFGHIJ') for (const sub of ['LaunchBox', 'Games\\LaunchBox', 'Emulation\\LaunchBox', 'Emulators\\LaunchBox', 'Retro\\LaunchBox']) list.push(`${d}:\\${sub}`);
    return list;
  }
  static isLaunchBox(dir) { try { return !!dir && fs.statSync(path.join(dir, 'Data', 'Platforms')).isDirectory(); } catch (e) { return false; } }
  static detect() { return LaunchBox.candidates().find(d => LaunchBox.isLaunchBox(d)) || ''; }

  // Reads every Data/Platforms/*.xml (games + alternate names). Takes well under a second for normal libraries.
  scan(dir) {
    this.reset();
    dir = dir || LaunchBox.detect();
    if (!dir) { this.error = 'No LaunchBox folder found. Enter its location (the folder that contains LaunchBox.exe).'; return this; }
    if (!LaunchBox.isLaunchBox(dir)) { this.error = `“${dir}” doesn’t look like a LaunchBox folder (no Data\\Platforms inside).`; return this; }
    this.dir = dir;
    const pdir = path.join(dir, 'Data', 'Platforms');
    for (const f of fs.readdirSync(pdir).filter(f => /\.xml$/i.test(f))) {
      let xml; try { xml = fs.readFileSync(path.join(pdir, f), 'utf8'); } catch (e) { continue; }
      const alts = new Map();
      for (const m of xml.matchAll(/<AlternateName>([\s\S]*?)<\/AlternateName>/g)) {
        const gid = tag(m[1], 'GameId'), name = tag(m[1], 'Name');
        if (gid && name) { if (!alts.has(gid)) alts.set(gid, []); alts.get(gid).push(name); }
      }
      let count = 0;
      for (const m of xml.matchAll(/<Game>([\s\S]*?)<\/Game>/g)) {
        const x = m[1], id = tag(x, 'ID'), title = tag(x, 'Title');
        if (!id || !title) continue;
        const g = { id, title, platform: tag(x, 'Platform') || f.replace(/\.xml$/i, ''), region: tag(x, 'Region'), rom: tag(x, 'ApplicationPath'), alts: alts.get(id) || [], hidden: tag(x, 'Hide') === 'true' };
        g.nt = normTitle(g.title); g.mt = mainTitle(g.title); g.rb = romBase(g.rom); g.nalts = g.alts.map(normTitle);
        this.games.push(g); this.byId.set(id, g); count++;
      }
      this.platforms.push({ name: f.replace(/\.xml$/i, ''), games: count });
    }
    try { for (const d of fs.readdirSync(path.join(dir, 'Images'))) this.platformDirs.set(d.toLowerCase(), path.join(dir, 'Images', d)); } catch (e) { /* no images */ }
    this.scannedAt = Date.now();
    return this;
  }
  get ready() { return !!this.dir && this.games.length > 0; }

  // Best LaunchBox game for a RetroAchievements game. hashNames: RA's hash/ROM names (e.g. "Gradius III (USA)").
  match(ra, hashNames) {
    if (!this.ready || !ra) return null;
    const wanted = (CONSOLES[ra.consoleId] || []).map(s => s.toLowerCase());
    const inPlatform = g => wanted.includes(String(g.platform).toLowerCase());
    let pool = wanted.length ? this.games.filter(inPlatform) : [];
    const titles = String(ra.title || '').split('|').map(s => s.trim()).filter(Boolean);
    const nts = titles.map(normTitle), mts = titles.map(mainTitle);
    const roms = (hashNames || []).map(key).filter(Boolean);
    const score = g => {
      let s = 0;
      if (g.rb && roms.includes(g.rb)) s = 100;
      else if (nts.includes(g.nt)) s = 92;
      else if (g.nalts.some(a => nts.includes(a))) s = 88;
      else if (g.nt.replace(/ /g, '') && nts.some(t => t.replace(/ /g, '') === g.nt.replace(/ /g, ''))) s = 86;
      else if ((g.mt.length >= 5 && nts.includes(g.mt)) || mts.some(m => m.length >= 5 && m === g.nt)) s = 70;
      else { const d = Math.max(...titles.map(t => dice(t, g.title)), ...g.alts.map(a => Math.max(...titles.map(t => dice(t, a))))); if (d >= .8) s = Math.round(40 + d * 25); }
      if (s && g.hidden) s -= 1;
      return s;
    };
    const best = list => { let b = null, bs = 0; for (const g of list) { const s = score(g); if (s > bs) { b = g; bs = s; } } return b ? { game: b, score: bs } : null; };
    let r = pool.length ? best(pool) : null;
    if (!r || r.score < 60) { // other platforms (custom platform names), only for confident matches
      const any = best(this.games.filter(g => !pool.includes(g)));
      if (any && any.score >= 86 && (!r || any.score - 10 > r.score)) r = { game: any.game, score: any.score - 10 };
    }
    return r && r.score >= 55 ? r : null;
  }

  // Index of one platform/folder: loose name key → files (in region subfolders too).
  folderIndex(platform, folder) {
    const id = platform.toLowerCase() + '|' + folder;
    if (this.imageIndex.has(id)) return this.imageIndex.get(id);
    const idx = new Map(), base = this.platformDirs.get(platform.toLowerCase());
    const walk = (dir, region, depth) => {
      let ents; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
      for (const e of ents) {
        if (e.isDirectory()) { if (depth < 2) walk(path.join(dir, e.name), region || e.name, depth + 1); continue; }
        if (!IMAGE_EXT.test(e.name)) continue;
        const stem = e.name.replace(IMAGE_EXT, ''), m = /^(.*)-(\d{2,3})$/.exec(stem), k = key(m ? m[1] : stem);
        if (!idx.has(k)) idx.set(k, []);
        idx.get(k).push({ file: path.join(dir, e.name), region, n: m ? +m[2] : 0 });
      }
    };
    if (base) walk(path.join(base, folder), '', 0);
    this.imageIndex.set(id, idx);
    return idx;
  }
  // Path of the best image of a kind for a LaunchBox game, or ''.
  art(game, type) {
    if (!game || !this.dir) return '';
    const names = [game.title].concat(game.alts || []).map(key);
    for (const folder of TYPES[type] || [type]) {
      const idx = this.folderIndex(game.platform, folder);
      for (const k of names) {
        const files = idx.get(k); if (!files || !files.length) continue;
        const rank = f => { const i = f.region === game.region ? -1 : REGION_ORDER.indexOf(f.region); return (i < -1 ? 99 : i === -1 && f.region !== game.region ? 50 : i) * 1000 + f.n; };
        return files.slice().sort((a, b) => rank(a) - rank(b))[0].file;
      }
    }
    return '';
  }
  artAll(game) { const out = {}; for (const t of Object.keys(TYPES)) { const f = this.art(game, t); if (f) out[t] = f; } return out; }
  search(q, limit) {
    const nq = normTitle(q);
    const list = this.games.map(g => ({ g, s: !nq ? 0 : g.nt === nq ? 3 : g.nt.startsWith(nq) ? 2 : g.nt.includes(nq) || g.nalts.some(a => a.includes(nq)) ? 1 : 0 }))
      .filter(x => !nq || x.s > 0).sort((a, b) => b.s - a.s || a.g.title.localeCompare(b.g.title));
    return list.slice(0, limit || 40).map(x => x.g);
  }
  // A file may only be served if it is inside this library's Images folder.
  owns(file) { if (!this.dir) return false; const rel = path.relative(path.join(this.dir, 'Images'), path.resolve(file)); return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel); }
}

module.exports = { LaunchBox, TYPES, TYPE_LABELS, CONSOLES, normTitle, key };
