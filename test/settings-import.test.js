// Importing settings into the tracker edition.
const test = require('node:test'), assert = require('node:assert');
test('import: the All overlays look comes in on a new PC, this PC’s app window settings stay, missing media is named', () => {
  const S = require('../settings-backup.js'), b = { app: 'cheevo-studio', config: { overlayAll: { font: 'Bangers' }, app: { seen: 'edge' }, weird: 1, alerts: { a: '/media/my%20clip.mp4', b: '/media/here.mp3', c: '/media/my%20clip.mp4' } } };
  const o = { keepLocal: true, defaults: { alerts: {} } }, cur = { app: { seen: 'chrome' } };
  const p = S.preview(cur, b, o); assert.deepEqual(p.skipped, ['weird']); assert.ok(p.groups.some(g => g.id === 'overlays' && g.changes));
  S.restore(cur, b, null, o); assert.equal(cur.overlayAll.font, 'Bangers'); assert.equal(cur.app.seen, 'chrome');
  assert.deepEqual(S.missingMedia(b.config, n => n === 'here.mp3'), ['my clip.mp4']);
});
