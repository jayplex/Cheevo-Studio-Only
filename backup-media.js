// 💾 Backups with media: a .zip holding the settings file plus everything in the media folder (videos, sounds,
// images, animations), so moving to a new PC brings your alert media along. No dependencies: the zip is written
// "stored" (media is already compressed) and the reader also takes deflated zips made by other tools.
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');

const CRC = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
function crc32(buf) { let c = -1; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ -1) >>> 0; }
function dosTime(d) {
  return { time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date: ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() };
}

// Every file in the media folder (sub-folders too), as paths relative to it. Hidden files are left out.
function mediaFiles(dir) {
  const out = [];
  const walk = rel => {
    let list = []; try { list = fs.readdirSync(path.join(dir, rel), { withFileTypes: true }); } catch (e) { return; }
    for (const e of list) {
      if (e.name.startsWith('.')) continue;
      const r = rel ? rel + '/' + e.name : e.name;
      if (e.isDirectory()) walk(r); else if (e.isFile()) out.push(r);
    }
  };
  walk(''); return out.sort();
}
function mediaSize(dir) { return mediaFiles(dir).reduce((n, f) => { try { return n + fs.statSync(path.join(dir, f)).size; } catch (e) { return n; } }, 0); }

// Writes the zip to a stream (an HTTP response), one file at a time so big videos never sit in memory together.
// entries: [{ name, data }] or [{ name, file }]
async function writeZip(out, entries) {
  const central = []; let offset = 0;
  const put = b => new Promise(r => { offset += b.length; if (out.write(b)) r(); else out.once('drain', r); });
  for (const e of entries) {
    let data; try { data = e.data || fs.readFileSync(e.file); } catch (er) { continue; } // vanished meanwhile
    const name = Buffer.from(e.name, 'utf8'), crc = crc32(data), t = dosTime(e.mtime || new Date()), at = offset;
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(0, 8);
    h.writeUInt16LE(t.time, 10); h.writeUInt16LE(t.date, 12); h.writeUInt32LE(crc, 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(name.length, 26); h.writeUInt16LE(0, 28);
    await put(h); await put(name); await put(data);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(0, 10);
    c.writeUInt16LE(t.time, 12); c.writeUInt16LE(t.date, 14); c.writeUInt32LE(crc, 16); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(name.length, 28);
    c.writeUInt32LE(at, 42); central.push(Buffer.concat([c, name]));
  }
  const cd = Buffer.concat(central), start = offset;
  await put(cd);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(central.length, 8); end.writeUInt16LE(central.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(start, 16);
  await put(end);
}

// Reads a zip: [{ name, data }] for its files (stored or deflated).
function readZip(buf) {
  let e = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('That isn’t a zip file.');
  const n = buf.readUInt16LE(e + 10); let p = buf.readUInt32LE(e + 16); const files = [];
  for (let k = 0; k < n; k++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('The zip file is damaged.');
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), lo = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nl).toString('utf8'); p += 46 + nl + xl + cl;
    if (name.endsWith('/')) continue;
    const ds = lo + 30 + buf.readUInt16LE(lo + 26) + buf.readUInt16LE(lo + 28), raw = buf.slice(ds, ds + size);
    if (method !== 0 && method !== 8) throw new Error(`${name} is packed in a way this app can’t read.`);
    files.push({ name, data: method === 8 ? zlib.inflateRawSync(raw) : raw });
  }
  return files;
}

// A media path from a zip, made safe: inside the media folder, no ".." or drive letters.
function safeRel(rel) {
  const parts = String(rel).replace(/\\/g, '/').split('/').filter(x => x && x !== '.');
  if (!parts.length || parts.some(x => x === '..' || /[:*?"<>|]/.test(x) || x.startsWith('.'))) return '';
  return parts.join('/');
}

class BackupMedia {
  // opts: mediaDir, backupsDir, extraFiles: [absolute paths of other files to carry along, e.g. library-maps.json]
  constructor(opts) { this.o = opts; this.pending = new Map(); }
  fileName(base) { return `${base}-${new Date().toISOString().slice(0, 10)}.zip`; }
  // GET …?media=1: the settings file and the media folder in one zip.
  async send(res, backup, base) {
    res.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${this.fileName(base)}"`, 'Cache-Control': 'no-store' });
    const dir = this.o.mediaDir;
    const entries = [{ name: base + '.json', data: Buffer.from(JSON.stringify(backup, null, 1)) }]
      .concat(mediaFiles(dir).map(f => { const file = path.join(dir, f); let mtime; try { mtime = fs.statSync(file).mtime; } catch (e) { /* gone */ } return { name: 'media/' + f, file, mtime }; }))
      .concat((this.o.extraFiles || []).filter(f => fs.existsSync(f)).map(f => ({ name: 'files/' + path.basename(f), file: f })));
    await writeZip(res, entries); res.end();
  }
  // An uploaded zip: keeps its media aside until the import is confirmed, and hands back the settings inside it.
  stage(buf) {
    const files = readZip(buf);
    const json = files.find(f => /\.json$/i.test(f.name) && !f.name.includes('/'));
    if (!json) throw new Error('There’s no settings file in that zip.');
    let backup; try { backup = JSON.parse(json.data.toString('utf8')); } catch (e) { throw new Error('The settings file in that zip is damaged.'); }
    const media = files.filter(f => /^media\//i.test(f.name)).map(f => ({ rel: safeRel(f.name.slice(6)), data: f.data })).filter(f => f.rel);
    const dir = this.o.mediaDir; let added = 0, replaced = 0, same = 0, bytes = 0;
    for (const f of media) {
      bytes += f.data.length; let old = null; try { old = fs.readFileSync(path.join(dir, f.rel)); } catch (e) { /* new */ }
      if (!old) added++; else if (old.equals(f.data)) same++; else replaced++;
    }
    const known = new Map((this.o.extraFiles || []).map(f => [path.basename(f), f]));
    const extra = files.filter(f => /^files\//.test(f.name) && known.has(f.name.slice(6))).map(f => ({ dest: known.get(f.name.slice(6)), data: f.data }));
    for (const [k, v] of this.pending) if (Date.now() - v.at > 3600e3) this.pending.delete(k); // forget abandoned imports
    const token = media.length || extra.length ? crypto.randomBytes(9).toString('hex') : '';
    if (token) this.pending.set(token, { at: Date.now(), media, extra });
    return { backup, mediaToken: token, media: { count: media.length, bytes, added, replaced, same } };
  }
  // Writes the staged media into the media folder. A file that would be replaced is copied to backups first.
  apply(token) {
    const p = this.pending.get(token); if (!p) throw new Error('That import expired — pick the zip file again.');
    this.pending.delete(token);
    const dir = this.o.mediaDir, keep = path.join(this.o.backupsDir, 'media-before-import-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-'));
    let added = 0, replaced = 0;
    for (const f of p.media) {
      const dest = path.join(dir, f.rel); let old = null; try { old = fs.readFileSync(dest); } catch (e) { /* new */ }
      if (old && old.equals(f.data)) continue;
      if (old) { const b = path.join(keep, f.rel); fs.mkdirSync(path.dirname(b), { recursive: true }); fs.writeFileSync(b, old); replaced++; } else added++;
      fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.writeFileSync(dest, f.data);
    }
    for (const f of p.extra || []) { try { fs.writeFileSync(f.dest, f.data); } catch (e) { /* a cache: it rebuilds itself */ } }
    return { added, replaced, keptIn: replaced ? path.basename(keep) : '' };
  }
}

module.exports = { BackupMedia, writeZip, readZip, mediaFiles, mediaSize, crc32, safeRel };
