# @dloizides/pwa-sw

Config-driven PWA **service worker generator** + **manifest builder**. Ships the
*fixed* network-first caching strategy (versioned cache + purge-on-publish), so
an edit/activation is reflected on the next public load instead of serving a
day-old payload.

## Why

Two app service workers drifted: one was network-first (correct), one was still
stale-while-revalidate with a 24h max-age (served stale content). This package is
the single source of truth — each app supplies *config*, the package owns the
*strategy*.

| Package owns | App owns (config) |
|---|---|
| network-first / cache-first / network-only strategies | cache names + version strings |
| versioned-cache cleanup on `activate` | which API paths are public (cacheable) |
| `skipWaiting` + `clients.claim` | purge message type |
| purge-on-publish message handler | static-asset extensions |
| manifest assembly | manifest name / colors / icons |

## Install

```jsonc
// dev (before publish): local file reference
"@dloizides/pwa-sw": "file:../NpmPackages/packages/pwa-sw"
// after publish:
"@dloizides/pwa-sw": "^1.0.0"
```

## Usage — generate at build time (recommended)

`pwa-sw.config.js` (CommonJS, lives in the app root):

```js
module.exports = {
  serviceWorker: {
    apiCacheName: 'public-survey-api-v2',     // bump the version to evict stale entries on deploy
    staticCacheName: 'static-assets-v1',
    publicApiPathMatchers: ['/public/surveys/', '/public/questioner/'],
    purgeMessageType: 'PURGE_PUBLIC_CACHE',   // optional
  },
  manifest: {
    name: 'Erevna',
    shortName: 'Erevna',
    description: 'Surveys and forms',
    themeColor: '#008d5c',
    icons: [{ src: '/icons/logo-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' }],
  },
};
```

```jsonc
// package.json
"scripts": {
  "generate:sw": "pwa-sw-gen ./pwa-sw.config.js ./public"
}
```

Run `npm run generate:sw` → writes `public/service-worker.js` (and `public/manifest.json`
if `manifest` is present). Commit the output or regenerate in a prebuild step.

## Usage — programmatic

```ts
import { generateServiceWorker, buildManifest } from '@dloizides/pwa-sw';

const swSource = generateServiceWorker({
  apiCacheName: 'public-menu-api-v2',
  staticCacheName: 'static-assets-v1',
  publicApiPathMatchers: ['/public/menus/'],
});

const manifest = buildManifest({ name: 'Katalogos', shortName: 'Katalogos', description: '…', themeColor: '#008d5c', icons: [...] });
```

## Splash screen that blends with the icon

Android draws the app icon on the manifest's `background_color`. When that differs from the icon's edge, the icon is a square on another colour.

```js
// pwa-sw.config.js
manifest: { /* … */ backgroundColor: '#102030' },
splash: { icon: '/icons/logo-512.png', folder: '/icons', iconSize: 152 },
```

`splash` needs `manifest`. `icon` is the picture drawn on the startup images; `icon` and `folder` are paths inside the output folder. `iconSize` is the icon square in points (152), the same as `iconSize` of the loading screen.

`pwa-sw-gen` then stops with both colours when an icon's edge is not `backgroundColor`, and writes a startup image for every iPhone screen. Without `splash` nothing is checked or written.

The page goes on where the phone stops. `@dloizides/pwa-sw/splash` has no Node code, so a page template can import it:

| Part | Where |
|---|---|
| `splashCss(config)` | a `<style>` in the head, before anything that loads |
| `startupLinks('/icons')` | one `<link rel="apple-touch-startup-image">` each |
| `splashInner(config)` | inside `<div id="pwa-splash" aria-hidden="true">`, first in the body |
| `splashScript(config)` | an inline `<script>`, last in the body; a content policy needs its hash |

Settings of the loading screen, `SplashConfig`:

| Setting | Meaning |
|---|---|
| `background` | the colour at the edge of the app icon, the same as the manifest's `backgroundColor` |
| `page` | the colour of the first page, behind the icon in a browser tab |
| `markSvg` | the mark as inline SVG without its background, so that it is there with the first paint |
| `ring` | the colour of the waiting ring: `onBackground` in an installed app, `onPage` in a browser tab |
| `iconSize`, `tabIconSize` | the icon square in points, in an installed app (152) and in a browser tab (96) |
| `markShare` | the width of `markSvg` as a part of the icon square (0.74) |

- `travel: { logo: '[data-app-logo]' }`: the mark flies to the first element on screen that matches, at its measured place and size, and that logo takes over in the same frame. The ground closes on the bar around the logo when it has the same colour, and fades otherwise. `durationMs` (450), `easing`, `path` (`straight`, or `curve`: up first, to the side at the end). The logo must be the same drawing as `markSvg`. The target is measured again in every frame, so a resize or a rotation still ends on the logo.
- `opening: { css, className, durationMs, times }`: the mark's own small movement before it travels, for example `idleRecipe('faces-part', …)` of `@dloizides/logo-kit`. It plays while the app loads, so it costs no time on a slow start. When the start was too busy to show it, it plays once more when the page is ready. `durationMs` is one run, `times` how often it runs (1). Leave it out to switch it off; with `durationMs: 0`, as for a mark of one part, nothing plays.
- Back and forward in the browser during any of this: the page shows at once. An error while the travel starts shows the page too and goes to the console.
- No logo on screen, no `travel` or no Web Animations: a fade of 200 ms. Reduced motion: 120 ms. No script: the page shows at once. A page whose script never runs shows after 15 s.
- `holdWhile`: a selector of the app's own waiting page. The loading screen stays while it matches, at most `maxHoldMs` (4 s).
- Switching it on in another app: 1. `backgroundColor` = the icon's edge, and `splash` in `pwa-sw.config.js`; 2. the four parts above in the page template; 3. `data-app-logo` on the logo of the page; 4. `holdWhile` = the app's waiting page; 5. the hash of `splashScript` in the content policy.
- A ring appears after 1.2 s, so that a slow start does not look stuck.

## Freshness: every deploy reaches every player (1.4.0)

The generated worker never serves a previous build:

| Request | Strategy |
|---|---|
| HTML (navigation, or `Accept: text/html`) | network-first; offline: cached copy, else the cached shell at `scope` |
| Static asset WITHOUT a content hash in its filename (`hero.png`, `Build/game.wasm`) | network-first with `cache: 'no-cache'` (a 304 when unchanged); cache = offline fallback |
| Content-hashed asset (`entry-5f3c9a1b.js`) | cache-first; its URL changes when its bytes do |
| `service-worker.js`, `sw-register.js` | never intercepted |

Caches are keyed by the per-build `BUILD_VERSION`; `activate` deletes every other build's
caches, then `skipWaiting` + `clients.claim` + the snippet's `controllerchange` reload hand an
open tab to the new build. Options: `freshUnhashedAssets` (default `true`), `hashedAssetPattern`
(RegExp source, default `DEFAULT_HASHED_ASSET_PATTERN`), `unhashedPathMatchers`, `staticOnly`.

**Zombie self-heal** (`selfHeal`, default = `reloadOnControllerChange`): after registering, the
snippet asks the controlling worker for its build (`PWA_SW_GET_VERSION`). If it still differs from
the page's build after `selfHealGraceMs` (default 10 s, which covers the normal hand-off), or the
worker does not answer (a legacy hand-written SW), the snippet unregisters the workers whose scope
covers the page, deletes all caches and reloads ONCE. A `sessionStorage` key per page build
prevents a loop. The page build is the stamped version, or `<meta name="pwa-build-version">`.

**Deferred reloads** (1.6.0): both reloads (the `controllerchange` hand-off and the self-heal)
call `(window.__gsWhenIdle || run)(reload)`. If the page defines `window.__gsWhenIdle(fn)` —
`@dloizides/game-shell`'s `initGameShell` does — that function decides when `fn` runs, so an
update never reloads a game mid-play. The snippet has no idle logic of its own; with no global it
reloads immediately, exactly as before.

**Retiring an old worker URL** (`retireWorkerUrls`, 1.5.0): moving from a hand-written worker at
`/sw.js` to `/service-worker.js` strands returning players. The old worker keeps answering
navigations from its cache with the OLD page, which never loads `sw-register.js`, and a 404 on the
browser's update check of `/sw.js` does NOT unregister it. Set
`retireWorkerUrls: ['/sw.js']` and `pwa-sw-gen` writes a kill-switch worker to that path: on the
next update check it installs, skips waiting, deletes every cache, unregisters itself and navigates
each window it controlled once, so the page reloads from the network and registers the new worker.

- **The old URL must keep being served (200, never 404)** — deploy the generated file there for as
  long as any player might still run the old worker (months, not days).
- **Serve it with `Cache-Control: no-cache`**, like `service-worker.js`.
- Each URL must be an absolute `.js` path inside `scope`, and not the live worker or
  `sw-register.js` (the generator throws otherwise).

## Adopting it in a game

1. `npm i -D @dloizides/pwa-sw`, then `pwa-sw.config.js`:
   ```js
   const { unityWebGLPreset } = require('@dloizides/pwa-sw');
   module.exports = { serviceWorker: unityWebGLPreset({ name: 'ghosty' }), manifest: { /* … */ } };
   ```
   Unity preset: `Build/*.wasm`, `*.data`, `*.framework.js`, `*.loader.js` (and `.br`/`.gz`/
   `.unityweb` variants) and `TemplateData/*` are always revalidated. A non-Unity game passes
   `staticOnly: true, publicApiPathMatchers: []` plus its own cache names.
2. Build step: `PWA_BUILD_VERSION=$(git rev-parse --short HEAD) pwa-sw-gen ./pwa-sw.config.js <out-dir>`
   (without it a timestamp is used; either way every build ships a byte-different worker).
3. In the game's HTML: `<script src="/sw-register.js" defer></script>`. Delete the old hand-written
   worker file and its registration code. If the old worker lived at a DIFFERENT URL (e.g.
   `/sw.js`), list it in `retireWorkerUrls` (see below) — self-heal alone cannot reach a player
   whose old worker serves a cached page that never loads `sw-register.js`.
4. nginx: `Cache-Control: no-cache` on `index.html`, `service-worker.js` and `sw-register.js`.
5. **Do NOT also run `@dloizides/game-shell`'s `versionPoll`.** pwa-sw already detects the new
   build and reloads the tab; two update mechanisms race each other and reload twice (or loop).

## Registering the worker (app side)

`pwa-sw-gen` also writes `sw-register.js` (registration + auto-update + self-heal); load it
with a `<script src>`. To evict the public cache mid-session (e.g. after a save),
post the purge message to the controller:

```ts
navigator.serviceWorker.controller?.postMessage({ type: 'PURGE_PUBLIC_CACHE', externalId });
```

## API

- `generateServiceWorker(config: ServiceWorkerConfig): string`
- `buildManifest(config: ManifestConfig): BuiltManifest`
- `generateRegistration(config: ServiceWorkerConfig): string`
- `unityWebGLPreset({ name, ...overrides }): ServiceWorkerConfig`
- `resolveConfig`, `cachePrefix`, `DEFAULT_STATIC_EXTENSIONS`, `DEFAULT_PURGE_MESSAGE_TYPE`, `DEFAULT_HASHED_ASSET_PATTERN`

## License

MIT
