// Self-updater: checks the GitHub repository in package.json ("cheevoUpdate") for a newer version, downloads
// the branch as a .tar.gz, checks it, backs up the files it will change and installs it over this folder.
// Never touched: the user's settings, media, stream labels, a git checkout, and the launch scripts
// (Windows reads a running .bat file as it goes, so rewriting it mid-run can break the window that runs it).
'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const vm = require('vm');

const ROOT = __dirname;
const PKG = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
// The start scripts are only replaced when the app runs in the background: then no window is reading them.
const PROTECTED = [/^config\.json/, /^media\//, /^stream-labels\//, /^\.update-/, /^\.tracker-state\.json$/, /^cheevo-studio\.log$/, /^node_modules\//, /^tools\//, /^\.git(\/|$)/]
  .concat(process.env.CHEEVO_BACKGROUND ? [] : [/^start\.(bat|sh)$/]);
const MANIFEST = path.join(ROOT, '.update-manifest.json');

function source() {
  const u = PKG().cheevoUpdate || {};
  const repo = u.repo || 'jayplex/cheevo-studio-only', branch = u.branch || 'main';
  return {
    repo, branch,
    // Overridable so the updater can be tested against a local fake GitHub.
    packageUrl: process.env.CHEEVO_UPDATE_PACKAGE_URL || `https://raw.githubusercontent.com/${repo}/${branch}/package.json`,
    tarballUrl: process.env.CHEEVO_UPDATE_TARBALL_URL || `https://codeload.github.com/${repo}/tar.gz/refs/heads/${branch}`,
    commitUrl: process.env.CHEEVO_UPDATE_COMMIT_URL || `https://api.github.com/repos/${repo}/commits/${branch}`
  };
}

// "1.10.2" > "1.9.9"
function newer(a, b) {
  const pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) { const d = (pa[i] || 0) - (pb[i] || 0); if (d) return d > 0; }
  return false;
}

// A GitHub token (Setup → Updates) lets the app update from a private repository. With one, everything is read
// through api.github.com (which accepts the token); the download link it hands out carries its own short-lived key.
async function get(url, binary, token, raw) {
  const headers = { 'User-Agent': 'CheevoStudio-Updater', 'Cache-Control': 'no-cache' };
  if (token) headers.Authorization = 'Bearer ' + token;
  if (raw) headers.Accept = 'application/vnd.github.raw';
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(60000) });
  if (!res.ok) {
    if (token && (res.status === 401 || res.status === 403)) throw new Error(`GitHub refused the token (${res.status}) — check it in Updates`);
    if (token && res.status === 404) throw new Error('GitHub answered 404 — the token can’t see this repository');
    if (!token && res.status === 404 && /github/.test(new URL(url).host)) throw new Error(`${new URL(url).host} answered 404 — if the repository is private, add a GitHub token below`);
    throw new Error(`${new URL(url).host} answered ${res.status}`);
  }
  return binary ? Buffer.from(await res.arrayBuffer()) : res.text();
}

// Minimal tar reader (ustar + pax + GNU long names): returns [{ name, data }] for regular files.
function untar(buf) {
  const files = []; let i = 0, longName = null, paxPath = null;
  const str = (o, n) => buf.toString('utf8', o, o + n).replace(/\0.*$/s, '');
  while (i + 512 <= buf.length) {
    if (buf.readUInt32BE(i) === 0 && buf.readUInt32BE(i + 124) === 0 && !buf[i]) break; // end-of-archive block
    const size = parseInt(str(i + 124, 12).trim() || '0', 8);
    const type = String.fromCharCode(buf[i + 156] || 48);
    const prefix = str(i + 345, 155);
    let name = (prefix ? prefix + '/' : '') + str(i, 100);
    const body = buf.subarray(i + 512, i + 512 + size);
    i += 512 + Math.ceil(size / 512) * 512;
    if (type === 'x') { const m = /\d+ path=([^\n]*)\n/.exec(body.toString('utf8')); paxPath = m ? m[1] : null; continue; }
    if (type === 'g') continue;
    if (type === 'L') { longName = body.toString('utf8').replace(/\0.*$/s, ''); continue; }
    name = paxPath || longName || name; paxPath = longName = null;
    if (type === '0' || type === '\0' || type === '7') files.push({ name, data: Buffer.from(body) });
  }
  return files;
}

class Updater {
  constructor(opts) {
    this.opts = opts || {};
    this.status = { current: PKG().version, latest: null, message: '', available: false, checking: false, installing: false, error: null, lastCheck: null, restartNeeded: false, managedByGit: fs.existsSync(path.join(ROOT, '.git')) };
  }
  token() { try { return String((this.opts.getToken && this.opts.getToken()) || '').trim(); } catch (e) { return ''; } }
  emit() { if (this.opts.onStatus) this.opts.onStatus(Object.assign({}, this.status)); }

  async check() {
    if (this.status.checking || this.status.installing) return this.status;
    this.status.checking = true; this.status.error = null; this.emit();
    try {
      const src = source();
      // Ask GitHub for the newest commit first and read that exact commit's files: the plain branch file can be
      // cached for several minutes after a release. Falls back to the branch file if the API is unavailable.
      const token = this.token();
      let commit = null;
      try { commit = JSON.parse(await get(src.commitUrl, false, token)); } catch (e) { if (token && /token/.test(e.message)) throw e; /* rate-limited or offline: use the branch file */ }
      const sha = commit && /^[0-9a-f]{40}$/.test(commit.sha || '') ? commit.sha : null;
      const remote = token && !process.env.CHEEVO_UPDATE_PACKAGE_URL
        ? JSON.parse(await get(`https://api.github.com/repos/${src.repo}/contents/package.json?ref=${sha || src.branch}`, false, token, true))
        : JSON.parse(await get(sha && !process.env.CHEEVO_UPDATE_PACKAGE_URL ? `https://raw.githubusercontent.com/${src.repo}/${sha}/package.json` : src.packageUrl));
      this.sha = sha;
      this.status.latest = remote.version;
      this.status.available = newer(remote.version, this.status.current);
      this.status.message = this.status.available && commit ? String((commit.commit && commit.commit.message) || '').split('\n')[0].slice(0, 200) : '';
    } catch (e) {
      this.status.error = `Couldn't check for updates (${e.message})`;
    }
    this.status.checking = false; this.status.lastCheck = new Date().toISOString(); this.emit();
    return this.status;
  }

  // Downloads and installs the latest version. Returns true if files changed (a restart is then needed).
  async apply() {
    if (this.status.installing) return false;
    if (this.status.managedByGit) { this.status.error = 'This folder is a git checkout — update it with git pull.'; this.emit(); return false; }
    this.status.installing = true; this.status.error = null; this.emit();
    let copying = false;
    try {
      const src = source();
      const token = this.token();
      const tarUrl = token && !process.env.CHEEVO_UPDATE_TARBALL_URL ? `https://api.github.com/repos/${src.repo}/tarball/${this.sha || src.branch}`
        : this.sha && !process.env.CHEEVO_UPDATE_TARBALL_URL ? `https://codeload.github.com/${src.repo}/tar.gz/${this.sha}` : src.tarballUrl;
      const files = untar(zlib.gunzipSync(await get(tarUrl, true, token)))
        .map(f => ({ rel: f.name.split('/').slice(1).join('/'), data: f.data }))  // drop "cheevo-studio-only-main/"
        .filter(f => f.rel && !f.rel.includes('..') && !path.isAbsolute(f.rel));
      const byRel = new Map(files.map(f => [f.rel, f]));
      // Sanity checks before touching anything.
      const pkgFile = byRel.get('package.json');
      if (!pkgFile || !byRel.has('server.js') || !byRel.has('public/control.html')) throw new Error('the download is incomplete');
      const version = JSON.parse(pkgFile.data.toString('utf8')).version;
      if (!newer(version, this.status.current) && !this.opts.force) { this.status.available = false; return false; }
      // Every script must at least compile, so a broken download can't replace a working app.
      // Compiled the way Node loads a module (inside a function), so module-level code such as an early return is valid.
      for (const f of files) if (/\.js$/.test(f.rel)) {
        const code = f.data.toString('utf8').replace(/^#!.*/, ''); // a "#!/usr/bin/env node" line is only valid at the very top
        try { new vm.Script(`(function (exports, require, module, __filename, __dirname) {${code}\n})`, { filename: f.rel }); }
        catch (e) { if (/^\s*(import|export)\s/m.test(code) && f.rel.startsWith('public/')) continue; throw new Error(`${f.rel} doesn't compile`); } // browser ES modules are checked by the browser
      }

      const install = files.filter(f => !PROTECTED.some(r => r.test(f.rel)));
      const backupDir = path.join(ROOT, '.update-backup', this.status.current);
      let changed = 0;
      copying = true;
      for (const f of install) {
        const dest = path.join(ROOT, f.rel);
        let old = null; try { old = fs.readFileSync(dest); } catch (e) { /* new file */ }
        if (old && old.equals(f.data)) continue;
        if (old) { const b = path.join(backupDir, f.rel); fs.mkdirSync(path.dirname(b), { recursive: true }); fs.writeFileSync(b, old); }
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        const tmp = dest + '.update-tmp'; fs.writeFileSync(tmp, f.data); fs.renameSync(tmp, dest);
        changed++;
      }
      // Remove files that a previous update installed and the new version no longer has.
      let prev = []; try { prev = JSON.parse(fs.readFileSync(MANIFEST, 'utf8')); } catch (e) { /* first update */ }
      const now = new Set(install.map(f => f.rel));
      for (const rel of prev) {
        if (now.has(rel) || PROTECTED.some(r => r.test(rel))) continue;
        const p = path.join(ROOT, rel);
        try { const b = path.join(backupDir, rel); fs.mkdirSync(path.dirname(b), { recursive: true }); fs.copyFileSync(p, b); fs.unlinkSync(p); changed++; } catch (e) { /* already gone */ }
      }
      fs.writeFileSync(MANIFEST, JSON.stringify([...now], null, 1));
      this.status.previous = this.status.current;
      this.status.current = version; this.status.available = false; this.status.latest = version;
      this.status.restartNeeded = changed > 0;
      this.status.lastUpdated = { from: this.status.previous, to: version, at: new Date().toISOString(), backup: path.relative(ROOT, backupDir) };
      return changed > 0;
    } catch (e) {
      this.status.error = copying
        ? `Update failed part-way (${e.message}). The files it replaced are backed up in .update-backup/${this.status.current}.`
        : `Update failed (${e.message}). Nothing was changed.`;
      return false;
    } finally {
      this.status.installing = false; this.emit();
    }
  }
}

module.exports = { Updater, newer, untar, source };
