function shellSource(precacheUrl: string): string {
  return `const SHELL_PRECACHE_URL = ${JSON.stringify(precacheUrl)};

function precacheShell() {
  return caches.open(STATIC_CACHE).then(function(cache) {
    return fetch(SHELL_PRECACHE_URL, { cache: 'no-cache' }).then(function(response) {
      if (response && response.ok && !response.redirected) {
        return cache.put(SHELL_PRECACHE_URL, response);
      }
      return undefined;
    });
  }).catch(function() {
    return undefined;
  });
}`;
}

/** Emitted install handler: skips waiting and precaches the shell and, when set, the whole build. */
export function installListenerSource(precacheUrl: string | null, precacheBuild = false): string {
  const steps = [precacheUrl === null ? '' : 'precacheShell()', precacheBuild ? 'precacheBuild()' : ''].filter((step) => step !== '');
  if (steps.length === 0) {
    return `self.addEventListener('install', function() {
  self.skipWaiting();
});`;
  }
  const wait = steps.length === 1 ? steps[0] : `Promise.all([${steps.join(', ')}])`;
  const shell = precacheUrl === null ? '' : shellSource(precacheUrl) + '\n\n';
  return `${shell}self.addEventListener('install', function(event) {
  self.skipWaiting();
  event.waitUntil(${wait});
});`;
}
