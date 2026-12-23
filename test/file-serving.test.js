// Pages, videos and sounds: sent once, re-checked cheaply, and never left open.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path'), net = require('net'), { spawn } = require('child_process');
const SRC = path.join(__dirname, '..'), DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'station-')), PORT = 21000 + Math.floor(Math.random() * 20000), U = `http://127.0.0.1:${PORT}`;
let srv;
test.before(async () => {
  for (const f of fs.readdirSync(SRC)) if (/\.m?js$|^package\.json$|^(docs|scripts|tools)$/.test(f)) fs.cpSync(path.join(SRC, f), path.join(DIR, f), { recursive: true });
  fs.mkdirSync(path.join(DIR, 'media')); fs.mkdirSync(path.join(DIR, 'public'));
  for (const f of fs.readdirSync(path.join(SRC, 'public'))) if (f === 'js' || /\.(json|html)$/.test(f)) fs.cpSync(path.join(SRC, 'public', f), path.join(DIR, 'public', f), { recursive: true });
  fs.writeFileSync(path.join(DIR, 'config.json'), JSON.stringify({ autoStart: false, updates: { auto: false } })); fs.writeFileSync(path.join(DIR, 'media', 'v.webm'), Buffer.alloc(12e6, 'abcdefghij'));
  srv = spawn(process.execPath, ['server.js'], { cwd: DIR, env: { ...process.env, PORT: String(PORT), CHEEVO_UPDATE_DELAY_MS: '99999999' }, stdio: ['ignore', 'ignore', 'pipe'] }); let err = ''; srv.stderr.on('data', d => { err += d; });
  for (let i = 0; i < 100; i++) { try { await fetch(U + '/api/update'); return; } catch (e) { await new Promise(r => setTimeout(r, 100)); } }
  throw new Error('the server did not start: ' + err.slice(0, 600));
});
test.after(() => { srv.kill(); srv.stderr.destroy(); fs.rmSync(DIR, { recursive: true, force: true }); });
test('a file the browser already has is not sent again, until it changes', async () => {
  const a = await fetch(U + '/js/defaults.js'), tag = a.headers.get('etag'); assert.ok(tag); await a.text();
  const b = await fetch(U + '/js/defaults.js', { headers: { 'If-None-Match': tag } }); assert.equal(b.status, 304); assert.equal(await b.text(), '');
  fs.appendFileSync(path.join(DIR, 'public', 'js', 'defaults.js'), '\n// changed');
  const c = await fetch(U + '/js/defaults.js', { headers: { 'If-None-Match': tag } }); assert.equal(c.status, 200); assert.match(await c.text(), /changed$/);
});
test('parts of a video', async () => {
  const get = async (range, h) => { const r = await fetch(U + '/media/v.webm', { headers: { Range: range, ...h } }); return [r.status, r.headers.get('content-range'), (await r.arrayBuffer()).byteLength, r.headers.get('etag')]; };
  const [s, cr, n, tag] = await get('bytes=10-19'); assert.deepEqual([s, cr, n], [206, 'bytes 10-19/12000000', 10]);
  assert.deepEqual((await get('bytes=-5')).slice(0, 3), [206, 'bytes 11999995-11999999/12000000', 5]);
  assert.deepEqual((await get('bytes=11999990-99999999')).slice(0, 3), [206, 'bytes 11999990-11999999/12000000', 10]);
  assert.equal((await get('bytes=12000000-'))[0], 416);
  assert.equal((await get('bytes=0-9', { 'If-Range': tag }))[0], 206); assert.equal((await get('bytes=0-9', { 'If-Range': '"old"' }))[0], 200, 'changed since: the whole new file');
});
test('a stopped download closes its file', { skip: !fs.existsSync('/proc/self/fd') }, async () => {
  for (let i = 0; i < 15; i++) await new Promise(r => { const s = net.connect(PORT, '127.0.0.1', () => s.write('GET /media/v.webm HTTP/1.1\r\nHost: localhost\r\n\r\n')); s.once('data', () => { s.destroy(); r(); }); });
  const open = () => fs.readdirSync(`/proc/${srv.pid}/fd`).filter(f => { try { return fs.readlinkSync(`/proc/${srv.pid}/fd/${f}`).endsWith('v.webm'); } catch (e) { return false; } }).length;
  for (let i = 0; i < 30 && open(); i++) await new Promise(r => setTimeout(r, 100));
  assert.equal(open(), 0);
});
