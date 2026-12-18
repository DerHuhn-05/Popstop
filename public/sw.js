// Popstop service worker. Gehashte Dateien (assets/, data/) kommen sofort aus dem Cache und werden nie neu geladen,
// die Seite selbst kommt frisch aus dem Netz (Cache nur offline). So lädt ein Start nur index.html neu.
const CACHE = 'popstop-v2';
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './index.html']))); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
const put = (req, res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; };
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (/\/(assets|data|icons)\//.test(url.pathname)) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => put(req, res))));
    return;
  }
  e.respondWith(fetch(req).then((res) => put(req, res)).catch(() => caches.match(req).then((r) => r || caches.match('./index.html'))));
});

// Mitteilungen (Web Push): Der Server schickt { title, body, tag }. Ein Tipp öffnet Popstop.
self.addEventListener('push', (e) => {
  let data = {};
  try { data = e.data ? e.data.json() : {}; } catch { /* ohne Inhalt */ }
  e.waitUntil(self.registration.showNotification(data.title || 'Popstop', {
    body: data.body || '',
    tag: data.tag || 'popstop',
    icon: './icons/app-icon.svg',
    badge: './icons/app-icon.svg',
    data: { url: data.url || './' },
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const open = list.find((c) => 'focus' in c);
    return open ? open.focus() : self.clients.openWindow(url);
  }));
});
