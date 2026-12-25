// Built files carry a hash in their name, so cached ones never go stale. The page itself is fetched first
const CACHE = 'bescuit';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name);
  await self.clients.claim();
})()));

// When a new version of a file arrives, the old one only takes up room
async function keep(request, response) {
  const cache = await caches.open(CACHE);
  await cache.put(request, response);
  const parts = (url) => new URL(url).pathname.match(/^(.*)-[\w-]{8}(\.\w+)$/);
  const mine = parts(request.url);
  if (!mine) return;
  for (const other of await cache.keys()) {
    const theirs = other.url !== request.url && parts(other.url);
    if (theirs && theirs[1] === mine[1] && theirs[2] === mine[2]) await cache.delete(other);
  }
}

self.addEventListener('fetch', (e) => {
  // The music comes in pieces, and the browser already knows how to deal with them
  if (e.request.method !== 'GET' || e.request.headers.has('range') || !e.request.url.startsWith(self.location.origin)) return;
  const fromNetwork = async () => {
    const response = await fetch(e.request);
    if (response.status === 200) e.waitUntil(keep(e.request, response.clone()));
    return response;
  };
  const isPage = e.request.mode === 'navigate';
  e.respondWith(isPage
    ? fromNetwork().catch(() => caches.match(e.request, { ignoreSearch: true }))
    : caches.match(e.request).then((hit) => hit ?? fromNetwork()));
});
