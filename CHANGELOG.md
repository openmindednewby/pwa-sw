# Changelog

## Unreleased
- A loading screen that continues the phone's splash screen, from `@dloizides/pwa-sw/splash`: the mark on the icon's own colour in an installed app, the page's colour in a browser tab, `travel` to let the mark fly to the app's own logo and become it while the ground closes on that logo's own bar, `opening` for a small movement of the mark itself before that, a plain fade without a logo, a short one for reduced motion, and `holdWhile` to keep it over a page that is still waiting.
- `splash` in `pwa-sw.config.js` (opt-in): writes the iPhone startup images, and stops the build when `backgroundColor` differs from the edge of an icon. With the option unset nothing changes; `backgroundColor` still defaults to `#ffffff`.
- `pwa-sw-gen precache` leaves out `startup-*.png`.

## 1.10.0
- With `shellUrl` set, the worker precaches it into the static cache during install, so an unvisited page opens offline after the first visit to any page. A failed fetch, an error status or a redirected response caches nothing and never fails the install. With `shellUrl` unset the install is unchanged.

## 1.9.0
- `shellUrl` (optional, default `scope`): the cached page an uncached navigation falls back to offline. For an app whose scope root is a marketing home rather than the app. With the option unset the fallback stays the scope root.

## 1.8.0
- `preservedCachePrefixes` (optional, default none): cache names starting with one of these prefixes survive the zombie self-heal in `sw-register.js` and the `retireWorkerUrls` kill-switch. A large file a user downloads once (the `dloizides-bg-removal-` model cache, about 54 MB) no longer downloads again after a heal. With the option unset both still delete every cache.

## 1.7.1
- Fix: an open tab loaded WITHOUT a controller while a worker was already active (a hard reload, Ctrl+Shift+R, or DevTools bypass) never reloaded onto a new deploy: the `controllerchange` from the new build was swallowed as if it were the first install. `sw-register.js` now treats a worker that is active when registration resolves as "already controlled", so that hand-off reloads once. The first-visit install still does not reload.

## 1.7.0
- `serveRegistrationOffline` (opt-in, default `false`): the worker fetches `sw-register.js` (`registrationUrl`) with `cache: 'no-store'`, so online it is always fresh as before, and serves the per-build cached copy only when the network fails. This removes the failed `sw-register.js` fetch on an offline load. The worker script itself is still never intercepted. The cached copy lives in the build's static cache, which activate purges, so a later build never gets an old snippet. With the option unset the snippet is bypassed exactly as in 1.6.0.

## 1.6.0
- Both reloads in `sw-register.js` (the `controllerchange` hand-off and the zombie self-heal) now run through `(window.__gsWhenIdle || run)(reload)`. A page that installs `window.__gsWhenIdle(fn)` (`@dloizides/game-shell`) decides when the reload happens, so an update never reloads a game mid-play. With no global the reload runs immediately, as before. The `refreshing` guard still limits the `controllerchange` path to one hand-off per page load.

## 1.5.0
- `retireWorkerUrls` (e.g. `['/sw.js']`): `pwa-sw-gen` writes a kill-switch worker at each retired worker URL. It skips waiting on install; on activate it deletes every cache, unregisters itself and navigates each controlled window once. Fixes players stuck on an old worker at a URL that now 404s (a 404 on the update check does not unregister a worker, and its cached page never loads `sw-register.js`). The old URL must keep being served with `Cache-Control: no-cache`. Also exported: `generateRetireWorker()`, `retireWorkerFiles(config)`.

## 1.4.0
- Unhashed static assets (no content hash in the filename) are now network-first with `cache: 'no-cache'` by default (`freshUnhashedAssets`, `hashedAssetPattern`, `unhashedPathMatchers`); only content-hashed assets stay cache-first. Before, a cache-first `Build/game.wasm` could be paired with a newer loader after a deploy.
- HTML is network-first with an offline fallback to the cached copy, then the cached shell at `scope` (behaviour taken from `event-landing-kit` `swCore.ts`: navigate-or-`Accept: text/html` detection and the shell fallback).
- The worker never intercepts its own script or `sw-register.js` (`registrationUrl`).
- Zombie self-heal in `sw-register.js` (`selfHeal`, `selfHealGraceMs`): a controlling worker that still reports another build after the grace period, or does not answer, is unregistered, caches are cleared and the page reloads once (sessionStorage loop guard). The worker answers `PWA_SW_GET_VERSION`.
- `unityWebGLPreset({ name })` and `staticOnly` (a worker with no public API).

## 1.3.0
- Emitted code is now `const`/`let`, never `var`. The generated `service-worker.js` and
  `sw-register.js` are linted by every consuming app (they live in `public/`), and `no-var`
  failed 27 times in `kefi-web` alone. Each declaration was decided by measuring whether it is
  actually reassigned -- `hadController` and `refreshing` are `let`, everything else `const` --
  because a service worker that throws `TypeError: Assignment to constant variable` never
  installs, and a worker that never installs silently stops delivering updates to every user
  of every portal.
- `BUILD_VERSION` is now genuinely referenced by the worker: `API_CACHE` / `STATIC_CACHE` are
  derived from it in-worker rather than being pre-interpolated by the generator. Same emitted
  cache names, but the constant is no longer dead code that lint flags as unused.
  The bare-prefix constants are deliberately kept for the activate handler -- `cachePrefix()`
  strips the `-vN` schema segment, so `PREFIX + BUILD_VERSION` is NOT the cache name.
- `catch (e) {}` -> `catch (_e) {}` and the stale `no-console` disable directive removed
  (`reportUnusedDisableDirectives`).
- Dev deps: `npm audit` taken from 5 vulnerabilities (4 high) to 1 low, via
  `eslint-plugin-sonarjs` ^2 -> ^4.2.0. The package ships zero runtime dependencies
  (`dependencies` and `peerDependencies` are both `{}`), so none of these ever reached a
  consumer -- but the audit gate was red and now is not.
- Registered 5 Tilt resources (`npm-pwa-sw-{lint,typecheck,unit-tests,build,security-audit}`).
  The package previously had NO Tilt resource at all, so nothing scheduled ever ran its tests
  -- and its OUTPUT is what delivers updates to users of all 7 portals.

## 1.2.0
- Config: added `reloadOnControllerChange` (default `true`). Set `false` for an app that ALSO registers a SECOND service worker at the same scope (e.g. a separate push-notifications worker) — the two workers hand control back and forth and reload-on-`controllerchange` would turn that silent hand-off into a RELOAD LOOP. With it off, `generateRegistration` omits the reload listener entirely; a new build's SW still installs, activates, and evicts stale caches (the stale-cache fix is unaffected) — only the auto-reload of an already-open tab is skipped, so the tab converges on the next navigation.

## 1.1.0
- Auto-update: `generateServiceWorker` now stamps a per-build `BUILD_VERSION` into the worker (and the effective cache names), so every deploy ships a byte-different SW — the trigger the browser needs to install the update; the activate handler evicts every other build's caches.
- New `generateRegistration` + `sw-register.js` emitted by the CLI: registers with `updateViaCache:'none'`, polls for a new worker on load / interval / refocus, and reloads once on `controllerchange` (guarded against first-install + loops) so an already-open tab picks up a redeploy automatically.
- Config: added `buildVersion`, `scope`, `swUrl`, `updateCheckIntervalMs`. CLI injects `PWA_BUILD_VERSION` (or a timestamp) when unset and writes `sw-register.js` alongside `service-worker.js`.


## 1.0.2

- Fix: the generated service worker now bails out of the `fetch` handler for any
  non-http(s) scheme (`chrome-extension:`, `safari-extension:`, `data:`, …) before
  routing to `cacheFirst`/`networkFirst`. The Cache API rejects `cache.put` for those
  schemes, which surfaced as an uncaught `TypeError: Request scheme 'chrome-extension'
  is unsupported` whenever a browser extension issued an extension-scheme GET that
  matched a static-asset extension. Adds an `isHttpRequest(url)` guard + test.

## 1.0.0 (unreleased)

- Initial extraction (task #186). Converges the diverged app service workers onto
  a single, config-driven generator shipping the FIXED network-first (v2) strategy.
- `generateServiceWorker(config)` — emits a parameterized `service-worker.js`:
  network-first for the public API matcher(s), cache-first for static assets,
  network-only for admin/auth, versioned caches with prefix cleanup on activate,
  `skipWaiting` + `clients.claim`, and a configurable purge-on-publish message
  handler. Deliberately does NOT ship the old stale-while-revalidate (the bug).
- `buildManifest(config)` — builds a `manifest.json` with theme color / branding
  as config (previously hardcoded `#008d5c`).
- `pwa-sw-gen` CLI — writes `service-worker.js` (+ optional `manifest.json`) from
  a `pwa-sw.config.js` into an app's `public/` directory as a build output.
