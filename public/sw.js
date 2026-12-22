// 🖥️ Cheevo Studio as an installed app: this only steps in when the app window opens while Cheevo Studio isn't
// running — then it shows a “start Cheevo Studio” page (kept here) that reloads by itself once the app answers.
// Everything else goes straight to the app as usual (nothing is cached, so updates show at once).
const OFFLINE = '/offline.html', KEEP = 'cs-offline-v2', PICS = ['/icons/app-192.png', '/icons/app-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(KEEP).then(c => c.addAll([OFFLINE, ...PICS])).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== KEEP).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (u.origin !== location.origin) return;
  if (r.mode === 'navigate' && (u.pathname === '/' || u.pathname === '/control')) e.respondWith(fetch(r).catch(() => caches.match(OFFLINE)));
  else if (PICS.includes(u.pathname)) e.respondWith(fetch(r).catch(() => caches.match(r)));
});
