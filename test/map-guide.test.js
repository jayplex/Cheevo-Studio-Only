
test('Game Boy and Game Boy Color maps come from VGMaps’ shared GB-GBC folder', async () => {
  const Guide = require('../guide.js'), fs = require('fs'), os = require('os'), path = require('path');
  const g = new Guide({ root: fs.mkdtempSync(path.join(os.tmpdir(), 'gbc-')), getConfig: () => ({}), state: () => ({}), broadcast() {} });
  g.page = async () => '';
  assert.strictEqual(await g.vgFolder('Game Boy Color'), 'GB-GBC');
  assert.strictEqual(await g.vgFolder('Game Boy'), 'GB-GBC');
});

test(`VGMaps map files with an apostrophe in the name are found (Link's Awakening DX)`, async () => {
  const Guide = require('../guide.js'), fs = require('fs'), os = require('os'), path = require('path');
  const g = new Guide({ root: fs.mkdtempSync(path.join(os.tmpdir(), 'la-')), getConfig: () => ({}), state: () => ({}), broadcast() {} });
  const row = (f, t) => `<tr><td width="19%" align="center"><a href="LegendOfZelda-${f}.png">${t}</a></td><td>${t}</td></tr>`;
  const html = `<table><tr><td><p align="center">The Legend Of Zelda: Link's Awakening Maps</p></td><td><p>© 1993 Nintendo</p></td></tr>${row("Link'sAwakening-Koholint", 'Koholint')}</table>` +
    `<table><tr><td><a name="LegendOfZeldaLinksAwakeningDX"><img src="../../System/Titles/LegendOfZelda-Link'sAwakeningDX(GBC).png"></a></td></tr><tr><td><p align="center">The Legend Of Zelda: Link's Awakening DX Maps</p></td><td><p align="center">© 1993, 1998 Nintendo</p></td></tr>` +
    row("Link'sAwakeningDX-Koholint", 'Koholint') + row("Link'sAwakeningDX-ColorDungeon", 'Color Dungeon') + row("Link'sAwakeningDX-Angler'sTunnel", "Angler's Tunnel") + '</table>';
  g.page = async u => /Atlas\/index/.test(u) ? '' : html;
  const maps = await g.vgMapsFor({ title: "The Legend of Zelda: Link's Awakening DX", console: 'Game Boy Color' });
  assert.deepStrictEqual(maps.map(m => m.label), ['Koholint', 'Color Dungeon', "Angler's Tunnel"]);
  assert.ok(maps[0].url.endsWith("LegendOfZelda-Link'sAwakeningDX-Koholint.png"), maps[0].url);
});
