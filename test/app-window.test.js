// 🖥️ Cheevo Studio in its own window (the browser's installed app) and “start when I log in”.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');

const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-')), keep = { HOME: process.env.HOME, APPDATA: process.env.APPDATA, XDG: process.env.XDG_CONFIG_HOME, USERPROFILE: process.env.USERPROFILE };
process.env.HOME = HOME; process.env.USERPROFILE = HOME; process.env.APPDATA = path.join(HOME, 'AppData', 'Roaming'); delete process.env.XDG_CONFIG_HOME;
const A = require('../app-window.js');
test.after(() => { for (const [k, v] of Object.entries({ HOME: keep.HOME, APPDATA: keep.APPDATA, XDG_CONFIG_HOME: keep.XDG, USERPROFILE: keep.USERPROFILE })) if (v === undefined) delete process.env[k]; else process.env[k] = v; });

test('the log-in item for each system starts launcher.js (with --open when asked)', () => {
  const w = A.loginContent(true, 'win32', 'C:\\Program Files\\nodejs\\node.exe');
  assert.match(w, /sh\.Run """C:\\Program Files\\nodejs\\node\.exe"" "".*launcher\.js"" --open", 0, False/); assert.ok(/^[\x00-\x7f]*$/.test(w), 'plain text for Windows Script Host');
  const m = A.loginContent(false, 'darwin', '/usr/local/bin/node');
  assert.match(m, /<string>\/usr\/local\/bin\/node<\/string><string>[^<]*launcher\.js<\/string><\/array>/); assert.match(m, /RunAtLoad<\/key><true\/>/); assert.match(m, /AbandonProcessGroup/);
  assert.match(A.loginContent(true, 'linux', '/usr/bin/node'), /^Exec="\/usr\/bin\/node" ".*launcher\.js" "--open"$/m);
  assert.ok(A.loginFile('win32').endsWith(path.join('Startup', 'Cheevo Studio.vbs')) && A.loginFile('darwin').endsWith('.plist'));
});
test('turning “start when I log in” on and off (on this system)', () => {
  assert.equal(A.loginStatus().on, false);
  const on = A.setLogin(true, true); assert.equal(on.on, true); assert.equal(on.open, true); assert.equal(on.here, true);
  assert.equal(A.setLogin(true, false).open, false);
  assert.equal(A.setLogin(false).on, false); assert.equal(fs.existsSync(A.loginFile()), false);
  assert.equal(A.setLogin(false).on, false, 'already off: fine');
});
test('opening: the installed app when there is one, else a tab — or nothing', () => {
  assert.equal(A.plan('http://localhost:4747', 'none'), null);
  assert.equal(A.plan('http://localhost:4747', 'auto', 'win32').how, 'browser');
  const lnk = path.join(process.env.APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Chrome Apps', 'Cheevo Studio.lnk');
  fs.mkdirSync(path.dirname(lnk), { recursive: true });
  // your own shortcut to start.bat with the same name isn't the app window (it would just start the app again and again)
  const mine = path.join(HOME, 'Desktop', 'Cheevo Studio.lnk'); fs.mkdirSync(path.dirname(mine), { recursive: true }); fs.writeFileSync(mine, Buffer.from('L\0\0\0 E:\\Stream\\start.bat', 'utf16le'));
  assert.equal(A.installedApp('win32'), null);
  fs.writeFileSync(lnk, Buffer.concat([Buffer.from('L\0\0\0'), Buffer.from('C:\\Program Files\\Google\\Chrome\\Application\\chrome_proxy.exe --profile-directory=Default --app-id=abcdef', 'utf16le')]));
  assert.equal(A.installedApp('win32'), lnk);
  assert.deepEqual(A.plan('http://localhost:4747', 'auto', 'win32'), { how: 'app', cmd: 'explorer.exe', args: [lnk] });
  assert.equal(A.plan('http://localhost:4747', 'browser', 'win32').how, 'browser', 'a tab when asked, even when installed');
  const app = path.join(HOME, 'Applications', 'Edge Apps.localized', 'Cheevo Studio.app'); fs.mkdirSync(path.join(app, 'Contents'), { recursive: true });
  assert.equal(A.installedApp('darwin'), null, 'no Info.plist: not the browser’s app');
  fs.writeFileSync(path.join(app, 'Contents', 'Info.plist'), '<plist><dict><key>CrAppModeShortcutID</key><string>abc</string></dict></plist>');
  assert.deepEqual(A.plan('http://localhost:4747', 'auto', 'darwin'), { how: 'app', cmd: 'open', args: [app] });
  assert.equal(A.status({ app: { open: 'nope' } }).open, 'auto');
});
