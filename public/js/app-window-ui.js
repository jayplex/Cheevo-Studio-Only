// 🖥️ Setup → App window: Cheevo Studio in its own window with its own taskbar / Dock icon (the browser's “install as
// an app”), how start.bat / start.sh opens it, and “start when I log in”. The app side is app-window.js.
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const UI = () => window.CheevoUI || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const standalone = () => matchMedia('(display-mode: standalone), (display-mode: window-controls-overlay)').matches || navigator.standalone === true;
  let prompt = null; // Chrome / Edge hand this over when the page can be installed

  // The offline page for the installed window (shows “start Cheevo Studio” when it isn't running).
  if ('serviceWorker' in navigator && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) navigator.serviceWorker.register('/sw.js').catch(() => {});
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; draw(); });
  addEventListener('appinstalled', () => { prompt = null; UI().toast && UI().toast('Installed — Cheevo Studio now has its own window and icon. Pin it to your taskbar / Dock.'); hello() || refresh(); });

  // The installed window tells the app it's there (so start.bat opens it, not a browser tab), and remembers whether it can start the app.
  try { sessionStorage.removeItem('cs-stopped'); } catch (e) { /* storage unavailable */ }
  const remember = () => { try { const i = S && S.iconStart; if (i && i.on) localStorage.setItem('cs-icon-start', i.scheme); else if (S) localStorage.removeItem('cs-icon-start'); } catch (e) { /* storage unavailable */ } };
  const hello = () => { if (/Chrome\//.test(navigator.userAgent)) return set({ seen: /Edg\//.test(navigator.userAgent) ? 'edge' : 'chrome' }); };
  let S = null;
  async function refresh() { try { S = await fetch('/api/app').then(r => r.json()); } catch (e) { S = null; } remember(); draw(); }
  async function set(body) { try { const r = await fetch('/api/app', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json(); if (!r.ok || j.error) throw new Error(j.error || r.statusText); S = j; remember(); draw(); return true; } catch (e) { UI().toast && UI().toast(e.message); return false; } }

  function how() {
    const ua = navigator.userAgent, mac = /Macintosh/.test(ua), edge = /Edg\//.test(ua), chrome = /Chrome\//.test(ua) && !edge, safari = /Safari\//.test(ua) && !/Chrome|Chromium|Edg\//.test(ua), firefox = /Firefox\//.test(ua);
    if (edge) return 'In Edge: <b>⋯ menu → Apps → Install this site as an app</b> (or the <b>⊞</b> icon at the right of the address bar).';
    if (chrome) return 'In Chrome: the <b>install icon</b> at the right of the address bar, or <b>⋮ menu → Cast, save and share → Install page as app</b>.';
    if (safari && mac) return 'In Safari: <b>File → Add to Dock</b>.';
    if (firefox) return 'Firefox can’t install sites as apps — open <b>http://localhost:4747</b> in <b>Edge</b> or <b>Chrome</b> (or Safari on a Mac) and install it from there.';
    return 'Open <b>http://localhost:4747</b> in <b>Edge</b> or <b>Chrome</b> (or Safari on a Mac) and use its <b>Install</b> / <b>Add to Dock</b>.';
  }
  function draw() {
    const c = $('#appwin-card'); if (!c) return;
    const inApp = standalone(), L = S && S.login || {}, mac = S ? S.platform === 'darwin' : /Macintosh/.test(navigator.userAgent);
    const bar = mac ? 'Dock' : 'taskbar';
    c.innerHTML = `<h2>🖥️ App window</h2>
      <p class="hint">Run Cheevo Studio in <b>its own window, with its own icon on your ${bar}</b> — no browser tabs. Your browser installs it as an app (nothing to download, no security warnings), and updates keep arriving by themselves as before.</p>
      <div class="aw-state">${inApp ? '✅ <b>You’re in the app window.</b> Right-click its icon on the ' + bar + ' → <b>' + (mac ? 'Options → Keep in Dock' : 'Pin to taskbar') + '</b> to keep it there.'
        : S && S.installed ? '✅ <b>Installed.</b> Open it from the Start menu / Applications or its ' + bar + ' icon — start.bat / start.sh opens it too.'
        : prompt ? '<button class="primary aw-install">🖥️ Install Cheevo Studio as an app</button>'
        : '<span class="hint">' + how() + '</span>'}</div>
      ${S ? `<div class="grid2 aw-grid">
        <label>When I start Cheevo Studio (start.${S.platform === 'win32' ? 'bat' : 'sh'}), open
          <select class="aw-open">
            <option value="auto"${S.open === 'auto' ? ' selected' : ''}>the app window if it’s installed, else a browser tab</option>
            <option value="window"${S.open === 'window' ? ' selected' : ''}>an app-style window (Edge / Chrome), installed or not</option>
            <option value="browser"${S.open === 'browser' ? ' selected' : ''}>a browser tab</option>
            <option value="none"${S.open === 'none' ? ' selected' : ''}>nothing (it just runs)</option>
          </select></label>
        <div>
          ${S.iconStart && S.iconStart.can && S.installed ? `<label class="check"><input type="checkbox" class="aw-icon" ${S.iconStart.on ? 'checked' : ''}> <b>Start Cheevo Studio when I open the app window</b></label><p class="hint" style="margin:0 0 8px">No start.bat needed. The first time, the browser asks whether to open it: tick <b>Always allow</b>, then <b>Open</b>.</p>` : ''}
          <label class="check"><input type="checkbox" class="aw-login" ${L.on ? 'checked' : ''}> <b>Start Cheevo Studio when I log in</b></label>
          <label class="check aw-sub"${L.on ? '' : ' style="display:none"'}><input type="checkbox" class="aw-loginopen" ${L.open ? 'checked' : ''}> …and open its window too</label>
          ${L.on && L.here === false ? '<p class="tw-warn">That log-in item starts a copy of Cheevo Studio in another folder — tick the box off and on to point it here.</p>' : ''}
        </div>
      </div>
      <div class="row wrap"><button class="sm aw-try">↗ Open the app window now</button><span class="hint">Cheevo Studio runs in the background; <b>Stop Cheevo Studio</b> on this tab closes it — the app window then waits for it to start again.</span></div>` : ''}`;
    const i = $('.aw-install', c); if (i) i.onclick = async () => { if (!prompt) return; prompt.prompt(); const r = await prompt.userChoice.catch(() => null); prompt = null; if (r && r.outcome === 'accepted') refresh(); else draw(); };
    const o = $('.aw-open', c); if (o) o.onchange = () => set({ open: o.value });
    const lg = $('.aw-login', c), lo = $('.aw-loginopen', c);
    if (lg) lg.onchange = async () => { if (await set({ login: { on: lg.checked, open: lo && lo.checked } })) UI().toast && UI().toast(lg.checked ? 'Cheevo Studio will start when you log in' : 'Cheevo Studio won’t start by itself any more'); };
    if (lo) lo.onchange = () => set({ login: { on: true, open: lo.checked } });
    const ic = $('.aw-icon', c); if (ic) ic.onchange = () => set({ iconStart: ic.checked });
    const t = $('.aw-try', c); if (t) t.onclick = () => set({ openNow: S && S.installed ? 'auto' : 'window' });
  }
  (function wait() { if (!document.getElementById('appwin-card')) return setTimeout(wait, 200); draw(); refresh().then(() => { if (standalone()) hello(); }); })();
})();
