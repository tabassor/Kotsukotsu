// Service worker Kotsukotsu : appli disponible hors ligne. Ne touche qu'à ses propres caches (Tabi et Hondana partagent la même origine).
const SHELL = 'kotsukotsu-shell-v1';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'calcul.js', 'taux.js', 'drive.js', 'config.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(SHELL).then(c => Promise.allSettled(FILES.map(f => c.add(new Request(f, { cache: 'reload' }))))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('kotsukotsu-') && k !== SHELL).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || !(u.origin === location.origin || /^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname))) return;
  e.respondWith(caches.open(SHELL).then(async c => {
    if (u.origin !== location.origin){ const hit = await c.match(e.request); if (hit) return hit; }
    try { const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; }
    catch (x){ const hit = await c.match(e.request); if (hit) return hit; throw x; }
  }));
});
