// Built files carry a hash in their name, so cached ones never go stale. The page itself is fetched first
const CACHE = 'biscuit-1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;
  const fromNetwork = async () => {
    const response = await fetch(e.request);
    if (response.ok) (await caches.open(CACHE)).put(e.request, response.clone());
    return response;
  };
  const isPage = e.request.mode === 'navigate';
  e.respondWith(isPage
    ? fromNetwork().catch(() => caches.match(e.request, { ignoreSearch: true }))
    : caches.match(e.request).then((hit) => hit ?? fromNetwork()));
});
