// ffmpeg helper: finds ffmpeg (app's own copy, PATH, or a winget install) and, on Windows, installs a private copy
// into <app>/tools/ffmpeg/ with one click — no admin rights, no PATH changes. Used to convert MP4 → WebM (OBS
// can't play H.264) and to bake keyed animations.
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const ROOT = __dirname;
const LOCAL_DIR = path.join(ROOT, 'tools', 'ffmpeg');
const LOCAL_EXE = path.join(LOCAL_DIR, process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
// Official static Windows builds (LGPL — includes the VP8/VP9 and Vorbis encoders we use).
const DOWNLOAD_URL = process.env.CHEEVO_FFMPEG_URL || 'https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-lgpl.zip';

let found = null, checkedAt = 0;
const state = { installing: false, progress: 0, mb: 0, totalMb: 0, step: '', error: null };
let onStatus = () => {};

function candidates() {
  const list = [];
  if (process.env.FFMPEG) list.push(process.env.FFMPEG);
  list.push(LOCAL_EXE);
  list.push(process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'); // on PATH
  if (process.platform === 'win32' && process.env.LOCALAPPDATA) {
    list.push(path.join(process.env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Links', 'ffmpeg.exe'));
    try {
      const pk = path.join(process.env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Packages');
      for (const d of fs.readdirSync(pk).filter(n => /ffmpeg/i.test(n))) {
        for (const sub of fs.readdirSync(path.join(pk, d))) list.push(path.join(pk, d, sub, 'bin', 'ffmpeg.exe'));
      }
    } catch (e) { /* no winget packages */ }
  }
  if (process.platform === 'darwin') list.push('/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg');
  return list;
}
function works(bin) {
  return new Promise(res => {
    let p; try { p = spawn(bin, ['-hide_banner', '-version'], { windowsHide: true }); } catch (e) { return res(false); }
    const t = setTimeout(() => { try { p.kill(); } catch (e) { /* gone */ } res(false); }, 8000);
    p.on('error', () => { clearTimeout(t); res(false); });
    p.on('close', code => { clearTimeout(t); res(code === 0); });
  });
}
// Path of a working ffmpeg, or null. Cached for a minute.
async function find(force) {
  if (!force && Date.now() - checkedAt < 60000) return found;
  found = null;
  for (const c of candidates()) { if ((path.isAbsolute(c) && !fs.existsSync(c))) continue; if (await works(c)) { found = c; break; } }
  checkedAt = Date.now();
  return found;
}
async function status() {
  const p = await find();
  return Object.assign({ installed: !!p, path: p, own: p === LOCAL_EXE, canInstall: process.platform === 'win32' || !!process.env.CHEEVO_FFMPEG_URL, platform: process.platform }, state);
}
function set(o) { Object.assign(state, o); onStatus(Object.assign({}, state)); }

async function download(url, file) {
  const r = await fetch(url, { redirect: 'follow' });
  if (!r.ok || !r.body) throw new Error('Download failed (' + r.status + ')');
  const total = +r.headers.get('content-length') || 0;
  set({ totalMb: Math.round(total / 1048576) });
  const out = fs.createWriteStream(file);
  let got = 0, last = 0;
  const reader = r.body.getReader();
  for (;;) {
    const { value, done } = await reader.read(); if (done) break;
    got += value.length;
    if (!out.write(Buffer.from(value))) await new Promise(res => out.once('drain', res));
    if (Date.now() - last > 400) { last = Date.now(); set({ mb: Math.round(got / 1048576), progress: total ? got / total : 0 }); }
  }
  await new Promise((res, rej) => out.end(err => err ? rej(err) : res()));
  set({ mb: Math.round(got / 1048576), progress: 1 });
}
function run(cmd, args) {
  return new Promise((res, rej) => {
    let p; try { p = spawn(cmd, args, { windowsHide: true }); } catch (e) { return rej(e); }
    let err = ''; p.stderr.on('data', d => { err = (err + d).slice(-1500); });
    p.on('error', rej); p.on('close', code => code === 0 ? res() : rej(new Error(err.trim().split('\n').pop() || cmd + ' failed')));
  });
}
// Pulls just ffmpeg.exe out of the zip.
async function extract(zip) {
  fs.mkdirSync(LOCAL_DIR, { recursive: true });
  if (process.platform === 'win32') {
    const ps = `$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.IO.Compression.FileSystem; $z=[IO.Compression.ZipFile]::OpenRead('${zip.replace(/'/g, "''")}'); try { $e=$z.Entries | Where-Object { $_.Name -eq 'ffmpeg.exe' } | Select-Object -First 1; if (-not $e) { throw 'ffmpeg.exe not found in the download' }; [IO.Compression.ZipFileExtensions]::ExtractToFile($e, '${LOCAL_EXE.replace(/'/g, "''")}', $true) } finally { $z.Dispose() }`;
    await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', ps]);
  } else {
    // (development / tests) use unzip
    await run('sh', ['-c', `unzip -p "${zip}" "$(unzip -Z1 "${zip}" | grep -E '(^|/)ffmpeg(\\.exe)?$' | head -1)" > "${LOCAL_EXE}" && chmod +x "${LOCAL_EXE}"`]);
  }
}
async function install() {
  if (state.installing) return status();
  if (!(process.platform === 'win32' || process.env.CHEEVO_FFMPEG_URL)) {
    set({ error: process.platform === 'darwin' ? 'On a Mac, install it with Homebrew: brew install ffmpeg' : 'Install ffmpeg with your package manager, e.g. sudo apt install ffmpeg' });
    return status();
  }
  set({ installing: true, progress: 0, mb: 0, totalMb: 0, step: 'Downloading ffmpeg…', error: null });
  const zip = path.join(os.tmpdir(), 'cheevo-ffmpeg-' + Date.now() + '.zip');
  (async () => {
    try {
      await download(DOWNLOAD_URL, zip);
      set({ step: 'Unpacking…' });
      await extract(zip);
      set({ step: 'Checking…' });
      if (!(await works(LOCAL_EXE))) throw new Error('The downloaded ffmpeg did not start');
      checkedAt = 0; await find(true);
      set({ installing: false, step: 'Installed', progress: 1 });
      console.log('  ffmpeg installed → ' + LOCAL_EXE);
    } catch (e) {
      set({ installing: false, step: '', error: 'Couldn’t install ffmpeg: ' + e.message });
      console.log('  ffmpeg install failed: ' + e.message);
    } finally { fs.unlink(zip, () => {}); }
  })();
  return status();
}

module.exports = { find, status, install, LOCAL_EXE, setListener: fn => { onStatus = fn; } };
