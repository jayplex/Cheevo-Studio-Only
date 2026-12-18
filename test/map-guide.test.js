
test('Game Boy and Game Boy Color maps come from VGMaps’ shared GB-GBC folder', async () => {
  const Guide = require('../guide.js'), fs = require('fs'), os = require('os'), path = require('path');
  const g = new Guide({ root: fs.mkdtempSync(path.join(os.tmpdir(), 'gbc-')), getConfig: () => ({}), state: () => ({}), broadcast() {} });
  g.page = async () => '';
  assert.strictEqual(await g.vgFolder('Game Boy Color'), 'GB-GBC');
  assert.strictEqual(await g.vgFolder('Game Boy'), 'GB-GBC');
});
