// Offline support. On install the whole game (page, scripts, styles, icons) is stored, so it works
// offline after the first visit. While online, every request still goes to the network first so
// updates arrive; the stored copy is only used when the network fails.
const CACHE = 'citadels-legions-v3';
const FILES = self.__PRECACHE || [];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', ...FILES])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('citadels-legions-v') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  // the version file must always come fresh, never from the stored copy
  if (new URL(e.request.url).pathname.endsWith('/version.json')) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true, ignoreVary: true }).then((hit) => hit || (e.request.mode === 'navigate' ? caches.match('./', { ignoreVary: true }) : undefined))),
  );
});
