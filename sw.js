// Service worker — cache dell'app shell per installazione PWA e uso offline.
const CACHE = 'mezzi-cri-v1';
const SHELL = [
  './',
  './index.html',
  './css/styles.css',
  './manifest.webmanifest',
  './js/app.js',
  './js/config.js',
  './js/data/store.js',
  './js/data/seed.js',
  './js/data/fields.js',
  './js/lib/ui.js',
  './js/lib/ai.js',
  './js/lib/supabase.js',
  './js/views/auth.js',
  './js/views/dashboard.js',
  './js/views/mezzi.js',
  './js/views/manutenzioni.js',
  './js/views/analisi.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Non mettere in cache le chiamate a Supabase / API
  if (url.pathname.startsWith('/api/') || /supabase|esm\.sh/.test(url.host)) return;
  // stale-while-revalidate per l'app shell
  e.respondWith(
    caches.match(req).then(cached => {
      const fetched = fetch(req).then(res => {
        if (res && res.status === 200 && url.origin === location.origin) {
          const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy));
        }
        return res;
      }).catch(() => cached);
      return cached || fetched;
    })
  );
});
