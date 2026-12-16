/* Pikado – service worker: aplikacija deluje brez interneta */
const CACHE = 'pikado-v1.1.0';
const FILES = ['./', 'index.html', 'manifest.json', 'css/app.css',
  'js/core.js', 'js/icons.js', 'js/games.js', 'js/bot.js', 'js/db.js', 'js/stats.js', 'js/charts.js', 'js/app.js', 'js/play.js', 'js/views.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
  'fonts/barlow-condensed-latin-500-normal.woff2', 'fonts/barlow-condensed-latin-700-normal.woff2', 'fonts/barlow-condensed-latin-ext-500-normal.woff2', 'fonts/barlow-condensed-latin-ext-700-normal.woff2', 'fonts/barlow-latin-400-normal.woff2', 'fonts/barlow-latin-500-normal.woff2', 'fonts/barlow-latin-600-normal.woff2', 'fonts/barlow-latin-ext-400-normal.woff2', 'fonts/barlow-latin-ext-500-normal.woff2', 'fonts/barlow-latin-ext-600-normal.woff2'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', (e) => { if (e.data === 'skipWaiting') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request).then((resp) => {
    if (resp && resp.ok && new URL(e.request.url).origin === location.origin) {
      const cp = resp.clone(); caches.open(CACHE).then((c) => c.put(e.request, cp));
    }
    return resp;
  }).catch(() => caches.match('index.html'))));
});
