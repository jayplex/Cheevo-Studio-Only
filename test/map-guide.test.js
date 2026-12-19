// 🗺️ Map & guide: finding VGMaps maps (folders, names, page parsing).
const test = require('node:test');
const assert = require('node:assert');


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

test('VGMaps names written differently still find the game (audit of a real library)', async () => {
  const Guide = require('../guide.js'), fs = require('fs'), os = require('os'), path = require('path');
  const g = new Guide({ root: fs.mkdtempSync(path.join(os.tmpdir(), 'vg-')), getConfig: () => ({}), state: () => ({}), broadcast() {} });
  const sec = (head, file) => `<TABLE><TR><TD><P ALIGN="CENTER">${head} Maps</TD><TD>&copy; 1990</TD></TR><tr><TD><a href="${file}.png">Map</a></TD></tr></TABLE>`;
  const html = [
    sec('Castlevania: Order Of Ecclesia', 'Castlevania-OrderOfEcclesia-Ecclesia'), // “order” isn’t the “Order poster maps” line
    `<p>Order poster maps of this game from</p>`,
    sec('Pok&eacute;mon: Emerald Version', 'Pokemon-EmeraldVersion-Route101'), // accented names
    sec('Lunar: Eternal Blue (Sega CD)', 'Lunar-EternalBlue-World'), // a console tag in the name
    sec('Ninja Gaiden - Episode III: The Ancient Ship Of Doom', 'NinjaGaiden3-Act1'),
    sec('Wizards &amp; Warriors - Chapter X: The Fortress Of Fear', 'WizardsAndWarriorsX-Map'),
    sec('Mega Man: Battle Network 3 - Blue', 'MegaManBattleNetwork3Blue-ACDC'),
    sec('Sonic The Hedgehog 3 &amp; Knuckles', 'SonicTheHedgehog3AndKnuckles-AngelIsland'),
    sec('Klonoa: Moonlight Museum (J)', 'Klonoa-MoonlightMuseum-Vision1'),
    sec('The Legend Of Zelda: A Link To The Past', 'LegendOfZelda-ALinkToThePast-LightWorld'),
    sec('Road Rash II', 'RoadRash2-Hawaii') // a different game: not Road Rash
  ].join('');
  g.page = async u => /Atlas\/index/.test(u) ? '' : html; g.vgFolder = async () => 'X';
  const has = async t => (await g.vgMaps({ title: t, console: 'X' })).length;
  for (const t of ['Castlevania: Order of Ecclesia', 'Pokémon Emerald Version', 'Lunar: Eternal Blue', 'Ninja Gaiden III: The Ancient Ship of Doom', 'Wizards & Warriors X: The Fortress of Fear',
    'Mega Man Battle Network 3: Blue Version', 'Sonic 3 & Knuckles', 'Kaze no Klonoa: Moonlight Museum', 'The Legend of Zelda: A Link to the Past & Four Swords'])
    assert.strictEqual(await has(t), 1, t);
  assert.strictEqual(await has('Road Rash'), 0, 'Road Rash II is another game');
  assert.strictEqual(await has('Castlevania: Dawn of Sorrow'), 0);
});
