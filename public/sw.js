const CACHE_NAME = 'video-stabilizer-shell-v3';

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const response = await fetch('./', { cache: 'reload' });
    if (!response.ok) throw new Error('Unable to cache app shell');
    await cache.put('./', response.clone());
    const html = await response.text();
    const assets = [...html.matchAll(/(?:src|href)="([^"]+\\.(?:js|css))"/g)]
      .map(match => new URL(match[1], self.registration.scope).href);
    await Promise.all(assets.map(async url => {
      const asset = await fetch(url, { cache: 'reload' });
      if (!asset.ok) throw new Error('Unable to cache app asset: ' + url);
      await cache.put(url, asset);
    }));
    const engineUrl = new URL('vendor/opencv.js', self.registration.scope).href;
    const engine = await fetch(engineUrl, { cache: 'reload' });
    if (!engine.ok) throw new Error('Unable to cache OpenCV runtime');
    await cache.put(engineUrl, engine);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('video-stabilizer-') && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.ok && (request.destination === 'script' || request.destination === 'style' || request.mode === 'navigate')) {
        await cache.put(request, response.clone());
      }
      return response;
    } catch {
      if (request.mode === 'navigate') {
        return (await cache.match('./')) || Response.error();
      }
      return Response.error();
    }
  })());
});
