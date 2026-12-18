// 📚 Which of my games have maps: LaunchBox games → RetroAchievements titles → the VGMaps search (map-library.js).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const Guide = require('../guide.js');

const RA_GBC = [
  { ID: 5371, Title: "Legend of Zelda, The: Link's Awakening DX", ConsoleName: 'Game Boy Color' },
  { ID: 9001, Title: "~Hack~ Legend of Zelda, The: Link's Awakening DX Redux", ConsoleName: 'Game Boy Color' },
  { ID: 2502, Title: 'Lufia: The Legend Returns', ConsoleName: 'Game Boy Color' },
  { ID: 777, Title: 'Dragon Warrior Monsters | Dragon Quest Monsters', ConsoleName: 'Game Boy Color' }
];

test('LaunchBox titles find their RetroAchievements game (“…, The:”, “A | B”, not hacks)', () => {
  assert.strictEqual(Guide.pickRa(RA_GBC, "The Legend of Zelda: Link's Awakening DX").game.ID, 5371);
  assert.strictEqual(Guide.pickRa(RA_GBC, 'Dragon Quest Monsters').game.ID, 777);
  assert.strictEqual(Guide.pickRa(RA_GBC, 'Lufia - The Legend Returns').game.ID, 2502);
  assert.strictEqual(Guide.pickRa(RA_GBC, 'Totally Different Game'), null);
  assert.strictEqual(Guide.pickRa(RA_GBC, 'Some Name', ['Lufia: The Legend Returns']).game.ID, 2502, 'an alternate name / ROM name');
});

test('📚 library check: every LaunchBox game, its RetroAchievements name and its VGMaps maps, saved to library-maps.json', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lib-'));
  const lbGames = [
    { title: "The Legend of Zelda: Link's Awakening DX", platform: 'Nintendo Game Boy Color', alts: [], rom: 'F:\\ROMS\\Legend of Zelda, The - Link\'s Awakening DX (USA).gbc' },
    { title: 'Lufia: The Legend Returns', platform: 'Nintendo Game Boy Color', alts: [], rom: '' },
    { title: 'Mystery Homebrew', platform: 'Nintendo Game Boy Color', alts: [], rom: '' },
    { title: 'Half-Life', platform: 'Windows', alts: [], rom: '' }
  ];
  const calls = [];
  const g = new Guide({ root, getConfig: () => ({}), state: () => ({}), broadcast() {}, lb: () => ({ ready: true, games: lbGames }), ra: async (e, q) => { calls.push([e, q]); return RA_GBC; } });
  const row = (f, t) => `<tr><td><a href="${f}.png">${t}</a></td></tr>`;
  const html = `<p>The Legend Of Zelda: Link's Awakening DX Maps</p><p>© 1998 Nintendo</p>${row("LegendOfZelda-Link'sAwakeningDX-Koholint", 'Koholint')}${row("LegendOfZelda-Link'sAwakeningDX-TailCave", 'Tail Cave')}` +
    `<p>Lufia: The Legend Returns Maps</p><p>© 2001 Natsume</p>${row('Lufia-TheLegendReturns-World', 'World')}`;
  let pages = 0; g.page = async u => { if (/GB-GBC/.test(u)) pages++; return /Atlas\/index/.test(u) ? '' : html; };
  await g.libCheck();
  for (let i = 0; i < 50 && g.libState().running; i++) await new Promise(r => setTimeout(r, 20));
  const st = g.libState(), by = t => st.rows.find(r => r.title === t);
  assert.strictEqual(st.running, false); assert.strictEqual(st.rows.length, 4); assert.strictEqual(st.withMaps, 2);
  assert.deepStrictEqual(by("The Legend of Zelda: Link's Awakening DX").labels, ['Koholint', 'Tail Cave']);
  assert.strictEqual(by("The Legend of Zelda: Link's Awakening DX").ra, "Legend of Zelda, The: Link's Awakening DX");
  assert.strictEqual(by('Lufia: The Legend Returns').maps, 1);
  assert.strictEqual(by('Mystery Homebrew').maps, 0);
  assert.match(by('Half-Life').note, /not a RetroAchievements console/);
  assert.deepStrictEqual(calls, [['API_GetGameList', { i: 6 }]], 'one RetroAchievements call for the console');
  assert.strictEqual(pages, 3, 'the VGMaps page is fetched once and then cached');
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(root, 'library-maps.json'), 'utf8')).rows.length, 4);
  fs.rmSync(root, { recursive: true, force: true });
});

test('📚 library check reads the LaunchBox folder itself when the LaunchBox link (artwork) is off', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lib2-')), lbDir = path.join(root, 'LaunchBox');
  fs.mkdirSync(path.join(lbDir, 'Data', 'Platforms'), { recursive: true });
  fs.writeFileSync(path.join(lbDir, 'Data', 'Platforms', 'Nintendo Game Boy Color.xml'), `<?xml version="1.0"?><LaunchBox><Game><ID>a1</ID><Title>Lufia: The Legend Returns</Title><Platform>Nintendo Game Boy Color</Platform><ApplicationPath>x.gbc</ApplicationPath></Game></LaunchBox>`);
  const g = new Guide({ root, getConfig: () => ({ launchbox: { enabled: false, dir: lbDir } }), state: () => ({}), broadcast() {}, lb: () => ({ ready: false, games: [] }), ra: async () => RA_GBC });
  g.page = async u => /Atlas\/index/.test(u) ? '' : `<p>Lufia: The Legend Returns Maps</p><p>© 2001</p><a href="Lufia-TheLegendReturns-World.png">World</a>`;
  await g.libCheck();
  for (let i = 0; i < 50 && g.libState().running; i++) await new Promise(r => setTimeout(r, 20));
  assert.deepStrictEqual(g.libState().rows.map(r => [r.title, r.maps]), [['Lufia: The Legend Returns', 1]]);
  fs.rmSync(root, { recursive: true, force: true });
});
