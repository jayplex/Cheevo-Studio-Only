#!/usr/bin/env node
// Starts Cheevo Studio as a hidden background process, waits until it answers, then exits, so no window has
// to stay open (start.bat / start.sh run this). If it is already running, it just says so.
'use strict';
const fs = require('fs');
const net = require('net');
const path = require('path');
const { spawn } = require('child_process');

const port = Number(process.env.PORT) || 4747;
const LOG_FILE = path.join(__dirname, 'cheevo-studio.log');
const answering = () => new Promise(res => {
  const s = net.connect(port, '127.0.0.1', () => { s.end(); res(true); });
  s.on('error', () => res(false));
});

(async () => {
  if (await answering()) { console.log(`Cheevo Studio is already running → http://localhost:${port}`); return; }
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
      process.exit(0);
    }
  }
  let log = ''; try { log = fs.readFileSync(LOG_FILE, 'utf8').slice(-1500); } catch (e) { /* no log */ }
  console.error('Cheevo Studio did not start.\n' + log);
  process.exit(1);
})();
