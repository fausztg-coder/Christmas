// Offline support: network first, cache as a fallback. Nothing is ever sent anywhere.
const CACHE = 'ajandekhuzo-v3';
const FILES = [
  './', 'index.html', 'css/style.css',
  'js/app.js', 'js/draw.js', 'js/link.js', 'js/model.js', 'js/storage.js', 'js/share.js', 'js/texts.js', 'js/ui.js', 'js/art.js',
  'assets/favicon.svg', 'assets/garland-tile.svg', 'assets/star.svg',
  'fonts/nunito-latin-400.woff2', 'fonts/nunito-latin-700.woff2', 'fonts/playfair-display-latin-700.woff2',
  'fonts/nunito-latin-ext-400.woff2', 'fonts/nunito-latin-ext-700.woff2', 'fonts/playfair-display-latin-ext-700.woff2',
  'fonts/great-vibes-latin-400.woff2', 'fonts/great-vibes-latin-ext-400.woff2',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('index.html')))
  );
});
