// 🖥️ Cheevo Studio in its own window, with its own icon on the taskbar / Dock — and, if you like, started when you log in.
//
// The window is the browser's “installed app” (Chrome / Edge: Install; Safari on a Mac: Add to Dock), so nothing needs
// signing or installing and updates keep working as before. This file:
//  • finds that installed app and opens it (start.bat / start.sh → launcher.js --open), else an app-style window
//    (Edge / Chrome --app=…), else a normal browser tab;
//  • adds / removes the “start when I log in” item: Windows Startup folder, macOS LaunchAgent, Linux autostart.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const NAME = 'Cheevo Studio';
const ID = 'cheevo-studio', MAC_LABEL = 'com.jayplex.cheevo-studio';
const ROOT = __dirname;
const LAUNCHER = path.join(ROOT, 'launcher.js');
const SCHEME = 'cheevostudio'; // cheevostudio: links start the app (Windows; see “the icon starts the app too”)
const MODES = ['auto', 'window', 'browser', 'none'];

const home = () => os.homedir();
const exists = f => { try { return fs.existsSync(f); } catch (e) { return false; } };
function q(s) { return '"' + String(s).replace(/"/g, '""') + '"'; } // (VBScript)
function x(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); } // (plist)

// ---------------------------------------------------------------- start when I log in
function loginFile(platform = process.platform) {
  if (platform === 'win32') return path.join(process.env.APPDATA || path.join(home(), 'AppData', 'Roaming'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', `${NAME}.vbs`);
  if (platform === 'darwin') return path.join(home(), 'Library', 'LaunchAgents', `${MAC_LABEL}.plist`);
  return path.join(process.env.XDG_CONFIG_HOME || path.join(home(), '.config'), 'autostart', `${ID}.desktop`);
}
function loginContent(open, platform = process.platform, node = process.execPath) {
  const args = [LAUNCHER].concat(open ? ['--open'] : []);
  if (platform === 'win32') return [
    `' ${NAME}: starts when you log in. Made by Setup > App window - turn it off there.`,
    'Set sh = CreateObject("WScript.Shell")',
    `sh.CurrentDirectory = ${q(ROOT)}`,
    `sh.Run ${q([node].concat(args).map(a => /^--/.test(a) ? a : '"' + a + '"').join(' '))}, 0, False`, ''].join('\r\n');
  if (platform === 'darwin') return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>${MAC_LABEL}</string>
  <key>ProgramArguments</key><array>${[node].concat(args).map(a => `<string>${x(a)}</string>`).join('')}</array>
  <key>WorkingDirectory</key><string>${x(ROOT)}</string>
  <key>RunAtLoad</key><true/>
  <key>AbandonProcessGroup</key><true/>
</dict></plist>
`;
  return `[Desktop Entry]\nType=Application\nName=${NAME}\nComment=Starts ${NAME} when you log in\nExec=${[node].concat(args).map(a => '"' + a + '"').join(' ')}\nPath=${ROOT}\nIcon=${path.join(ROOT, 'public', 'icons', 'app-512.png')}\nX-GNOME-Autostart-enabled=true\nTerminal=false\n`;
}
function loginStatus(platform = process.platform) {
  const f = loginFile(platform); let text = '';
  try { text = fs.readFileSync(f, 'utf8'); } catch (e) { return { on: false, open: false, file: f }; }
  return { on: true, open: /--open/.test(text), here: text.includes(ROOT), file: f }; // here: false = made by a copy in another folder
}
function setLogin(on, open, platform = process.platform) {
  const f = loginFile(platform);
  if (!on) { try { fs.unlinkSync(f); } catch (e) { if (e.code !== 'ENOENT') throw e; } return loginStatus(platform); }
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, loginContent(!!open, platform));
  return loginStatus(platform);
}

// ---------------------------------------------------------------- the icon starts the app too (Windows)
// The installed window is only a browser window: opened while the app isn't running, it shows public/offline.html.
// That page opens a “cheevostudio:” link, and Windows runs the small script below for it, which starts the app
// hidden (what start.bat does, without its window). Nothing from the link is used, so all it can do is start the app.
const START_SCRIPT = path.join(ROOT, '.app-start.vbs'), CLASS = `HKCU\\Software\\Classes\\${SCHEME}`;
function schemeEntries(script = START_SCRIPT, root = process.env.SystemRoot || 'C:\\Windows') {
  return [[CLASS, null, `URL:${NAME}`], [CLASS, 'URL Protocol', ''], [CLASS + '\\Application', 'ApplicationName', NAME],
    [CLASS + '\\shell\\open', 'FriendlyAppName', NAME], [CLASS + '\\shell\\open\\command', null, `"${root}\\System32\\wscript.exe" "${script}"`]];
}
const reg = args => { const r = spawnSync('reg.exe', args, { windowsHide: true, stdio: 'ignore', timeout: 8000 }); return !r.error && r.status === 0; };
// Wanted once the app window is installed, unless turned off in Setup.
function iconStarts(cfg, platform = process.platform) {
  const a = (cfg && cfg.app) || {};
  return platform === 'win32' && a.iconStart !== false && (a.iconStart === true || !!a.seen || !!installedApp(platform));
}
// Done at every start, so it also follows the folder when that's renamed or moved.
function setupIconStart(cfg) {
  if (process.platform !== 'win32') return false;
  try {
    if (!iconStarts(cfg)) { if (exists(START_SCRIPT)) { reg(['delete', CLASS, '/f']); fs.unlinkSync(START_SCRIPT); } return false; }
    fs.writeFileSync(START_SCRIPT, '\ufeff' + loginContent(false).replace(/^'.*/, `' ${NAME}: started by its app window. Made by Setup > App window.`), 'utf16le');
    return schemeEntries().every(([k, n, v]) => reg(['add', k].concat(n ? ['/v', n] : ['/ve'], ['/t', 'REG_SZ', '/d', v, '/f'])));
  } catch (e) { return false; }
}

// ---------------------------------------------------------------- the window
// Is this shortcut / .app really the browser's installed app? (Not, say, your own “Cheevo Studio” shortcut to
// start.bat — opening that would start the app again, which opens it again… a stream of terminal windows.)
function isBrowserApp(file) {
  try {
    if (/\.lnk$/i.test(file)) {
      const b = fs.readFileSync(file), t = b.toString('latin1') + '\n' + b.toString('utf16le');
      if (/start\.bat|start\.sh|launcher\.js|server\.js|node\.exe|cmd\.exe|powershell|wscript|\.vbs/i.test(t)) return false;
      return /--app-id=|chrome_proxy\.exe|msedge_proxy\.exe|brave_proxy\.exe|chrome\.exe|msedge\.exe|brave\.exe/i.test(t);
    }
    if (/\.app$/i.test(file)) {
      const t = fs.readFileSync(path.join(file, 'Contents', 'Info.plist')).toString('latin1');
      return /app_mode_loader|CrAppModeShortcutID|com\.google\.Chrome\.app\.|com\.microsoft\.edgemac\.app\.|com\.brave\.Browser\.app\.|org\.chromium\.Chromium\.app\.|com\.apple\.Safari\.WebApp|WebApp/i.test(t);
    }
  } catch (e) { return false; }
  return true;
}
// The browser's installed app (its shortcut / .app), if you installed Cheevo Studio.
function installedApp(platform = process.platform) {
  const names = [NAME, `${NAME} (localhost)`];
  if (platform === 'win32') {
    const ad = process.env.APPDATA || '', roots = [path.join(ad, 'Microsoft', 'Windows', 'Start Menu', 'Programs'), path.join(home(), 'Desktop'), process.env.OneDrive && path.join(process.env.OneDrive, 'Desktop'),
      path.join(ad, 'Microsoft', 'Internet Explorer', 'Quick Launch', 'User Pinned', 'TaskBar')].filter(Boolean);
    const named = f => /\.lnk$/i.test(f) && names.some(n => f.toLowerCase().replace(/( \(\d+\))?\.lnk$/, '') === n.toLowerCase());
    for (const r of roots) {
      const found = (function walk(d, depth) {
        let list = []; try { list = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return null; }
        for (const e of list) if (e.isFile() && named(e.name) && isBrowserApp(path.join(d, e.name))) return path.join(d, e.name);
        if (depth < 2) for (const e of list) if (e.isDirectory() && !/^startup$/i.test(e.name)) { const f = walk(path.join(d, e.name), depth + 1); if (f) return f; }
        return null;
      })(r, 0);
      if (found) return found;
    }
    return null;
  }
  if (platform === 'darwin') {
    const dirs = ['Chrome Apps.localized', 'Edge Apps.localized', 'Brave Apps.localized', 'Chromium Apps.localized', ''].map(d => path.join(home(), 'Applications', d));
    for (const d of dirs) for (const n of names) { const f = path.join(d, n + '.app'); if (exists(f) && isBrowserApp(f)) return f; }
    return null;
  }
  const d = path.join(home(), '.local', 'share', 'applications');
  try { for (const f of fs.readdirSync(d)) if (f.endsWith('.desktop') && /^Name=Cheevo Studio\s*$/m.test(fs.readFileSync(path.join(d, f), 'utf8')) && /--app-id=/.test(fs.readFileSync(path.join(d, f), 'utf8'))) return path.join(d, f); } catch (e) { /* none */ }
  return null;
}
// Edge or Chrome, for an app-style window (--app=…) when the app isn't installed.
function appBrowser(platform = process.platform, first = '') { // first: 'chrome' or 'edge', the one the app was installed with
  if (platform === 'win32') {
    const pf = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean);
    const rels = ['Microsoft\\Edge\\Application\\msedge.exe', 'Google\\Chrome\\Application\\chrome.exe', 'BraveSoftware\\Brave-Browser\\Application\\brave.exe']; if (first === 'chrome') rels.unshift(rels.splice(1, 1)[0]);
    for (const rel of rels) for (const b of pf) { const f = path.join(b, rel); if (exists(f)) return f; }
    return null;
  }
  if (platform === 'darwin') { for (const a of ['Google Chrome', 'Microsoft Edge', 'Brave Browser', 'Chromium']) if (exists(`/Applications/${a}.app`) || exists(path.join(home(), 'Applications', a + '.app'))) return a; return null; }
  for (const b of ['google-chrome', 'microsoft-edge', 'chromium', 'chromium-browser', 'brave-browser']) for (const d of (process.env.PATH || '').split(':')) if (d && exists(path.join(d, b))) return path.join(d, b);
  return null;
}
// (No windowsHide here: on Windows that asks the program to start hidden — and the browser obeys, so no window
// appeared. A browser is a windowed program, so no console window opens either.)
function run(cmd, args) { try { const c = spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: false }); c.on('error', () => {}); c.unref(); return true; } catch (e) { return false; } }
// How a window gets opened, for mode: auto (the installed app, else a browser tab) / window (app-style) / browser / none.
// seen: the installed window has been used before ('chrome' / 'edge'), so never a browser tab, even if its shortcut can't be found.
function plan(url, mode, platform = process.platform, seen = '') {
  mode = MODES.includes(mode) ? mode : 'auto';
  if (mode === 'none') return null;
  const app = mode !== 'browser' ? installedApp(platform) : null;
  if (app) {
    if (platform === 'win32') return { how: 'app', cmd: 'explorer.exe', args: [app] }; // (opens the shortcut the browser made)
    if (platform === 'darwin') return { how: 'app', cmd: 'open', args: [app] };
    const t = fs.readFileSync(app, 'utf8'), ex = (t.match(/^Exec=(.*)$/m) || [])[1];
    if (ex) { const parts = ex.replace(/%[a-zA-Z]/g, '').trim().match(/"[^"]*"|\S+/g).map(s => s.replace(/^"|"$/g, '')); return { how: 'app', cmd: parts[0], args: parts.slice(1) }; }
  }
  if (mode === 'window' || (mode === 'auto' && seen)) {
    const b = appBrowser(platform, seen);
    if (b) return platform === 'darwin' ? { how: 'window', cmd: 'open', args: ['-na', b, '--args', `--app=${url}`] } : { how: 'window', cmd: b, args: [`--app=${url}`] };
  }
  if (platform === 'win32') return { how: 'browser', cmd: 'rundll32', args: ['url.dll,FileProtocolHandler', url] }; // (your default browser)
  if (platform === 'darwin') return { how: 'browser', cmd: 'open', args: [url] };
  return { how: 'browser', cmd: 'xdg-open', args: [url] };
}
function openWindow(url, mode, seen) { const p = plan(url, mode, process.platform, seen); if (!p) return 'none'; return run(p.cmd, p.args) ? p.how : 'failed'; }

function status(cfg) {
  const a = (cfg && cfg.app) || {};
  return { name: NAME, platform: process.platform, open: MODES.includes(a.open) ? a.open : 'auto', login: loginStatus(), installed: !!a.seen || !!installedApp(), iconStart: { can: process.platform === 'win32', on: iconStarts(cfg), scheme: SCHEME }, appBrowser: !!appBrowser() };
}

module.exports = { SCHEME, schemeEntries, iconStarts, setupIconStart, isBrowserApp, NAME, MODES, loginFile, loginContent, loginStatus, setLogin, installedApp, appBrowser, plan, openWindow, status };
