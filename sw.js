// Increment this revision whenever a release changes any offline asset.
const revision = '2.0.0';
const base = self.registration.scope;
const prefix = 'athena-workbench:offline:' + base + ':';
const cacheName = prefix + revision;
const absolute = file => new URL(file, base).href;
const assets = new Set([
  'index.html', 'favicon.svg',
  'src/app.js', 'src/core.js', 'src/views.js', 'src/workbench.js', 'src/art.js',
  'src/offline.js', 'src/records.js', 'src/images.js', 'src/access.js', 'src/pdfs.js',
  'src/styles.css', 'src/workbench.css', 'src/records.css', 'src/images.css',
  'src/access.css', 'src/pdfs.css', 'src/vendor/pdf-lib.js'
].map(absolute));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    // addAll is atomic. A failed download never replaces a working offline release.
    const cache = await caches.open(cacheName);
    await cache.addAll([...assets].map(url => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(n => n.startsWith(prefix) && n !== cacheName)
      .map(n => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data !== 'check-offline-assets' || !event.ports[0]) return;
  event.waitUntil((async () => {
    try {
      if (!await caches.has(cacheName)) throw Error('Missing cache');
      const requests = await (await caches.open(cacheName)).keys();
      const saved = new Set(requests.map(request => request.url));
      event.ports[0].postMessage([...assets].every(url => saved.has(url)));
    } catch {
      event.ports[0].postMessage(false);
    }
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  url.hash = '';
  if (event.request.mode === 'navigate') url.search = '';
  const key = url.href === base ? absolute('index.html') : url.href;
  // Never cache file inputs, arbitrary URLs, API responses or downloaded documents.
  if (!assets.has(key)) return;
  event.respondWith(caches.match(key, { cacheName })
    .then(result => result || fetch(event.request)));
});
