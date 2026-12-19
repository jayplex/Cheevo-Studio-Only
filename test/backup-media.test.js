// Backups can carry the media folder: a .zip with the settings file and media/…; importing it adds the media
// only once you confirm, and keeps any of your files it would replace.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib'), { Writable } = require('stream');
const { BackupMedia, writeZip, readZip, safeRel } = require('../backup-media');

const sink = () => { const parts = []; const w = new Writable({ write(c, e, cb) { parts.push(c); cb(); } }); w.buf = () => Buffer.concat(parts); return w; };

test('zip round trip, and unsafe paths are refused', async () => {
  const out = sink(); const big = Buffer.alloc(300000, 7);
  await writeZip(out, [{ name: 'a.json', data: Buffer.from('{"x":1}') }, { name: 'media/sub/b.mp4', data: big }]);
  const files = readZip(out.buf());
  assert.deepEqual(files.map(f => f.name), ['a.json', 'media/sub/b.mp4']);
  assert.ok(files[1].data.equals(big));
  for (const bad of ['../x.mp4', 'a/../../x', 'C:/x.mp4', '.hidden', '']) assert.equal(safeRel(bad), '', bad);
  assert.equal(safeRel('sub\\clip.mp4'), 'sub/clip.mp4');
});

test('reads deflated zips made by other tools', () => {
  // one deflated entry built by hand
  const data = Buffer.from('hello hello hello'), comp = zlib.deflateRawSync(data), name = Buffer.from('x.txt');
  const { crc32 } = require('../backup-media');
  const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(8, 8); h.writeUInt32LE(crc32(data), 14); h.writeUInt32LE(comp.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(name.length, 26);
  const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(crc32(data), 16); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(name.length, 28);
  const local = Buffer.concat([h, name, comp]), cd = Buffer.concat([c, name]);
  const e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(1, 8); e.writeUInt16LE(1, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(local.length, 16);
  assert.equal(readZip(Buffer.concat([local, cd, e]))[0].data.toString(), 'hello hello hello');
});

test('export → import brings the media, keeping files it replaces', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bkm-')); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const A = path.join(root, 'a'), B = path.join(root, 'b');
  for (const d of [A, B]) fs.mkdirSync(path.join(d, 'media'), { recursive: true });
  fs.writeFileSync(path.join(A, 'media', 'alert.mp4'), 'AAA'); fs.mkdirSync(path.join(A, 'media', 'sfx')); fs.writeFileSync(path.join(A, 'media', 'sfx', 'ding.mp3'), 'DING');
  fs.writeFileSync(path.join(A, 'media', '.hidden'), 'x');
  fs.writeFileSync(path.join(B, 'media', 'alert.mp4'), 'OLD'); fs.writeFileSync(path.join(B, 'media', 'mine.png'), 'MINE');
  const out = sink(); out.writeHead = () => {}; out.end = () => {};
  await new BackupMedia({ mediaDir: path.join(A, 'media'), backupsDir: path.join(A, 'backups') }).send(out, { app: 'cheevo-studio', config: { a: 1 } }, 'stream-station-backup');
  const bm = new BackupMedia({ mediaDir: path.join(B, 'media'), backupsDir: path.join(B, 'backups') });
  const st = bm.stage(out.buf());
  assert.deepEqual(st.backup, { app: 'cheevo-studio', config: { a: 1 } });
  assert.deepEqual(st.media, { count: 2, bytes: 7, added: 1, replaced: 1, same: 0 });
  assert.equal(fs.readFileSync(path.join(B, 'media', 'alert.mp4'), 'utf8'), 'OLD'); // nothing written before you confirm
  const r = bm.apply(st.mediaToken);
  assert.equal(r.added, 1); assert.equal(r.replaced, 1);
  assert.equal(fs.readFileSync(path.join(B, 'media', 'alert.mp4'), 'utf8'), 'AAA');
  assert.equal(fs.readFileSync(path.join(B, 'media', 'sfx', 'ding.mp3'), 'utf8'), 'DING');
  assert.equal(fs.readFileSync(path.join(B, 'media', 'mine.png'), 'utf8'), 'MINE');
  assert.equal(fs.readFileSync(path.join(B, 'backups', r.keptIn, 'alert.mp4'), 'utf8'), 'OLD');
  assert.equal(fs.existsSync(path.join(B, 'media', '.hidden')), false);
  assert.throws(() => bm.apply(st.mediaToken), /expired/);
});

test('extra files (the library map list) travel with the backup', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bkx-')); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const d of ['a', 'b']) fs.mkdirSync(path.join(root, d, 'media'), { recursive: true });
  fs.writeFileSync(path.join(root, 'a', 'library-maps.json'), '{"games":1}');
  const mk = d => new BackupMedia({ mediaDir: path.join(root, d, 'media'), backupsDir: path.join(root, d, 'backups'), extraFiles: [path.join(root, d, 'library-maps.json')] });
  const out = sink(); out.writeHead = () => {}; out.end = () => {};
  await mk('a').send(out, { app: 'cheevo-studio', config: {} }, 'full');
  const b = mk('b'), st = b.stage(out.buf());
  assert.ok(st.mediaToken); assert.equal(st.media.count, 0);
  b.apply(st.mediaToken);
  assert.equal(fs.readFileSync(path.join(root, 'b', 'library-maps.json'), 'utf8'), '{"games":1}');
});
