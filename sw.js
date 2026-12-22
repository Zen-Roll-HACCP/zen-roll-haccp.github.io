// Le cache de l’interface est isolé par chemin GitHub Pages.
// Il exclut explicitement les échanges avec Google et les photos du restaurant.
const scope = self.registration.scope;
const prefix = 'zen-roll:' + scope + ':';
const cacheName = prefix + '2.0.0';
const assets = [
  './', './index.html', './styles.css', './app.js', './records.js', './dialogs.js',
  './config.js', './google.js', './icons.js', './manifest.webmanifest',
  './media/zen.svg', './media/zen-roll.webp', './media/zen-192.png', './media/zen-512.png',
  './media/DMSans_400Regular.ttf', './media/DMSans_700Bold.ttf',
  ...Array.from({length: 9}, (_, i) => './media/label-' + i + '.webp')
].map(path => new URL(path, scope).href);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll(assets.map(url => new Request(url, {cache: 'reload', redirect: 'error'})))));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith(prefix) && k !== cacheName).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !assets.includes(request.url)) return;
  event.respondWith(caches.open(cacheName).then(async cache => {
    try {
      const fresh = await fetch(request);
      if (fresh.ok && !fresh.redirected) await cache.put(request, fresh.clone());
      return fresh;
    } catch {
      return await cache.match(request) || Response.error();
    }
  }));
});
