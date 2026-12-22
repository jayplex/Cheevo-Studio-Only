#!/usr/bin/env node
// Starts Cheevo Studio as a hidden background process, waits until it answers, then exits, so no window has
// to stay open (start.bat / start.sh run this). If it is already running, it just says so.
'use strict';
const fs = require('fs');
const net = require('net');
const path = require('path');
const { spawn } = require('child_process');

const port = Number(process.env.PORT) || 4747;
// --open: then open Cheevo Studio's window — the installed app if you installed it (Setup → 🖥️ App window), else a tab.
const OPEN = process.argv.includes('--open');
function openUp() {
  if (!OPEN) return;
  // Never twice within 20 s: whatever opens the window can't end up starting this again and again.
  const stamp = path.join(__dirname, '.last-open'); try { if (Date.now() - fs.statSync(stamp).mtimeMs < 20000) return; } catch (e) { /* first time */ }
  try { fs.writeFileSync(stamp, String(Date.now())); } catch (e) { /* read-only folder */ }
  let mode = 'auto', seen = ''; try { const a = (JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8')) || {}).app || {}; mode = a.open || 'auto'; seen = a.seen || ''; } catch (e) { /* no settings yet */ }
  try { require('./app-window.js').openWindow(`http://localhost:${port}`, mode, seen); } catch (e) { console.error('Couldn’t open the window: ' + e.message); }
}
const LOG_FILE = path.join(__dirname, 'cheevo-studio.log');
const answering = () => new Promise(res => {
  const s = net.connect(port, '127.0.0.1', () => { s.end(); res(true); });
  s.on('error', () => res(false));
});

(async () => {
  if (await answering()) { console.log(`Cheevo Studio is already running → http://localhost:${port}`); openUp(); return; }
  const out = fs.openSync(LOG_FILE, 'w');
  const child = spawn(process.execPath, [path.join(__dirname, 'server.js')], {
    cwd: __dirname, detached: true, windowsHide: true, stdio: ['ignore', out, out],
    env: Object.assign({}, process.env, { CHEEVO_BACKGROUND: '1' })
  });
  child.unref();
  let exited = false; child.on('exit', () => { exited = true; });
  for (let i = 0; i < 40 && !exited; i++) {
    await new Promise(r => setTimeout(r, 250));
    if (await answering()) {
      console.log(`Cheevo Studio is running in the background → http://localhost:${port}`);
      console.log('Stop it from the Setup tab (Stop Cheevo Studio).');
      openUp(); setTimeout(() => process.exit(0), 300);
    }
  }
  let log = ''; try { log = fs.readFileSync(LOG_FILE, 'utf8').slice(-1500); } catch (e) { /* no log */ }
  console.error('Cheevo Studio did not start.\n' + log);
  process.exit(1);
})();
