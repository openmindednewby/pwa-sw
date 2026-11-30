/** Emitted build precache: install caches every manifest URL; other requests try that cache first. */
export function precacheBuildSource(manifestUrl: string | null): string {
  return `const PRECACHE_MANIFEST_URL = ${JSON.stringify(manifestUrl)};

function precacheFile(cache, url) {
  return fetch(url, { cache: 'no-cache' }).then(function(response) {
    if (!response || !response.ok) throw new Error('pwa-sw: precache failed for ' + url);
    return cache.put(url, response);
  });
}

function precacheBuild() {
  return fetch(PRECACHE_MANIFEST_URL, { cache: 'no-store' }).then(function(response) {
    if (!response || !response.ok) return undefined;
    return response.json().then(function(urls) {
      return caches.open(STATIC_CACHE).then(function(cache) {
        return Promise.all(urls.map(function(url) { return precacheFile(cache, url); }));
      });
    });
  }, function() {
    return undefined;
  });
}

function cachedOrNetwork(event) {
  event.respondWith(
    caches.open(STATIC_CACHE).then(function(cache) {
      return cache.match(event.request).then(function(cached) {
        return cached || fetch(event.request);
      });
    })
  );
}`;
}
