// 👁 The eye in the key boxes: which keys can be shown, and to whom.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const K = require('../key-reveal.js');
test('only known key boxes can be read, one at a time', () => {
  const c = { apiKey: 'ra', updates: { token: 'gh' }, twitch: { auth: { accessToken: 'no' } }, extras: { discord: { webhook: 'w1', hooks: [{ id: 'a', webhook: 'w2' }] } } };
  assert.equal(K.value(c, 'apiKey'), 'ra'); assert.equal(K.value(c, 'updates.token'), 'gh'); assert.equal(K.value(c, 'extras.discord.webhook'), 'w1');
  assert.equal(K.value(c, 'extras.discord.hooks', 'a'), 'w2'); assert.equal(K.value(c, 'extras.discord.hooks', 'b'), ''); assert.equal(K.value(c, 'extras.discord.hooks'), '');
  assert.equal(K.value(c, 'obs.password'), '');
  for (const bad of ['twitch.auth', 'twitch.auth.accessToken', '', undefined, '__proto__', 'updates', ['apiKey']]) assert.equal(K.value(c, bad), null);
});
test("only this computer's own page may ask", () => {
  const r = (h, ip) => ({ headers: { host: 'localhost:4747', origin: 'http://localhost:4747', ...h }, socket: { remoteAddress: ip || '127.0.0.1' } });
  assert.ok(K.allowed(r()) && K.allowed(r({}, '::ffff:127.0.0.1')) && K.allowed(r({}, '::1')));
  assert.ok(!K.allowed(r({}, '192.168.1.9')), 'another device');
  assert.ok(!K.allowed(r({ origin: 'https://evil.example' })) && !K.allowed(r({ origin: undefined })), 'another website');
  assert.ok(!K.allowed(r({ host: 'evil.example:4747', origin: 'http://evil.example:4747' })), 'a name pointed at this computer');
  assert.ok(!K.allowed(r({ 'x-forwarded-for': '1.2.3.4' })), 'a tunnel');
});
test('every key named in the pages is one that can be shown', () => {
  const dir = path.join(__dirname, '..', 'public', 'js'); let n = 0;
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.js'))) for (const m of fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/(?:\bkey: |KeyEye\.attach\([^\n]*?, )['`]([\w.${}]+\.[\w.]+|apiKey)['`]/g)) {
    for (const k of m[1].includes('${k}') ? ['youtube', 'kick'].map(x => m[1].replace('${k}', x)) : [m[1]]) { n++; assert.ok(K.PATHS.includes(k), f + ': ' + k); }
  }
  assert.ok(n >= 4);
});
