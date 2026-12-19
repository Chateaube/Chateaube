// ENT Chateaubriand — disponible hors ligne (version 20261219035509)
const CACHE = 'ent-20261219035509';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Réseau d'abord (dernière version quand on est en ligne), sinon la copie gardée sur le téléphone.
// Réseau lent (téléphone) : au bout de 4 secondes, la copie du téléphone s'ouvre ; la nouvelle version
// continue de se télécharger et servira à l'ouverture suivante.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  // « no-cache » : toujours redemander la dernière version à GitHub (qui fait garder les pages 10 minutes)
  const net = fetch(e.request, { cache: 'no-cache' })
    .then((res) => { if (res.ok) { const copy = res.clone(); return caches.open(CACHE).then((c) => c.put(e.request, copy)).then(() => res, () => res); } return res; });
  e.waitUntil(net.catch(() => {}));
  const cached = () => caches.match(e.request).then((r) => r || caches.match('index.html'));
  const slow = new Promise((ok) => { setTimeout(() => cached().then((r) => { if (r) ok(r); }), 4000); });
  e.respondWith(Promise.race([net.catch(() => cached()), slow]));
});
// Notifications envoyées par le serveur de l'école (Web Push, sans SMS) : { title, body, tag, urgent }
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'ENT Chateaubriand', { body: d.body || '', tag: d.tag, icon: 'icon-192.png', badge: 'icon-192.png', requireInteraction: !!d.urgent }));
});
// Toucher la notification ouvre (ou remet devant) l'application
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((list) => (list[0] ? list[0].focus() : self.clients.openWindow('./'))));
});
