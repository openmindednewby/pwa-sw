/**
 * Configuration contract for the generated service worker.
 *
 * The package owns the caching *strategies* (network-first for the public API,
 * cache-first for static assets, network-only for admin/auth) and the
 * purge-on-publish behaviour. The consuming app owns this *config* — its cache
 * names/versions, which API paths are public (cacheable), the purge message
 * type, and the static-asset extensions.
 */
import { resolveFreshness, type FreshnessOptions, type ResolvedFreshness } from './freshness';

export interface ServiceWorkerConfig extends FreshnessOptions {
  /**
   * Cache name for cached public-API (network-first) responses, e.g.
   * `public-menu-api-v2`. BUMP the version suffix on a deploy that should evict
   * the old (potentially stale) entries — the activate handler deletes any cache
   * that shares the prefix but is not the current name.
   */
  apiCacheName: string;
  /** Cache name for static assets (cache-first), e.g. `static-assets-v1`. */
  staticCacheName: string;
  /**
   * Path substrings that mark a request as a cacheable *public* API read
   * (network-first). A request matches if its pathname includes ANY entry.
   * e.g. `['/public/menus/']` (katalogos) or `['/public/surveys/', '/public/questioner/']` (erevna).
   */
  publicApiPathMatchers: string[];
  /**
   * Message `type` the app posts to trigger a purge of the public-API cache.
   * Defaults to `PURGE_PUBLIC_CACHE`.
   */
  purgeMessageType?: string;
  /**
   * Static-asset extensions eligible for cache-first. Defaults to a sensible
   * web set (js/css/images/fonts).
   */
  staticExtensions?: string[];
  /**
   * A UNIQUE per-BUILD token stamped into the generated SW (and appended to the
   * effective cache names) so that EVERY deploy produces a byte-different
   * `service-worker.js`. This is what makes auto-update work: the browser only
   * installs a new SW when the SW file's bytes change, so without a per-build
   * token a redeploy leaves an already-open tab running the OLD code. The CLI
   * injects `process.env.PWA_BUILD_VERSION` or a timestamp when this is absent;
   * tests pass an explicit value for determinism. Defaults to `'dev'`.
   */
  buildVersion?: string;
  /**
   * The scope the registration snippet registers the SW under (the app's base
   * path), e.g. `/app/`. Defaults to `/`. Used only by `generateRegistration`.
   */
  scope?: string;
  /** The cached page an uncached navigation falls back to offline. Defaults to `scope`; set it when the scope root is not the app, e.g. a marketing home. */
  shellUrl?: string;
  precacheManifestUrl?: string;
  /**
   * The URL the SW is served from, e.g. `/app/service-worker.js`. Defaults to
   * `<scope>service-worker.js`. Used only by `generateRegistration`.
   */
  swUrl?: string;
  /**
   * How often (ms) the registration polls for a new SW version (in addition to
   * on-load + on-tab-refocus). `0` disables the interval. Defaults to 60000.
   * Used only by `generateRegistration`.
   */
  updateCheckIntervalMs?: number;
  /**
   * Whether the registration reloads the page once when a NEW worker takes
   * control (`controllerchange`). Defaults to `true`.
   *
   * Set `false` for an app that ALSO registers a SECOND service worker at the
   * same scope (e.g. a separate push-notifications worker): the two workers
   * hand control back and forth, and reload-on-controllerchange would turn that
   * silent hand-off into a RELOAD LOOP. With this off, a new build's SW still
   * installs + activates + evicts stale caches (the stale-cache fix still
   * works); only the auto-RELOAD of an already-open tab is skipped — that tab
   * converges on the next navigation instead. Used only by `generateRegistration`.
   */
  reloadOnControllerChange?: boolean;
  /**
   * URLs of service workers this app USED to register, e.g. `['/sw.js']`. For
   * each one the CLI writes a kill-switch worker (see `generateRetireWorker`):
   * a player whose browser still runs the old worker (which may serve a cached
   * page that never loads `sw-register.js`) gets it on the browser's next
   * update check, and it deletes all caches, unregisters itself and reloads
   * the page once. The URL must keep being SERVED (a 404 does not unregister
   * the old worker) with `Cache-Control: no-cache`. Must sit inside `scope`.
   */
  retireWorkerUrls?: string[];
  /** Cache-name prefixes the self-heal and the retire worker never delete, e.g. a model downloaded once. Defaults to none. */
  preservedCachePrefixes?: string[];
}

/** Default static-asset extensions (cache-first). */
export const DEFAULT_STATIC_EXTENSIONS: readonly string[] = [
  '.js',
  '.css',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.svg',
  '.woff',
  '.woff2',
  '.ico',
];

/** Default purge message type. */
export const DEFAULT_PURGE_MESSAGE_TYPE = 'PURGE_PUBLIC_CACHE';

/** Default per-build version when neither config nor CLI supplies one. */
export const DEFAULT_BUILD_VERSION = 'dev';

/** Default SW scope (app base path). */
export const DEFAULT_SCOPE = '/';

/** Default interval (ms) for the registration's update poll. */
export const DEFAULT_UPDATE_CHECK_INTERVAL_MS = 60000;

/** Default: reload the page once when a new worker takes control. */
export const DEFAULT_RELOAD_ON_CONTROLLER_CHANGE = true;

/** Join a scope + a file into a URL, tolerating a scope with or without a trailing slash. */
export function joinScope(scope: string, file: string): string {
  return scope.endsWith('/') ? scope + file : scope + '/' + file;
}

/**
 * A resolved config with all optionals filled in. Used internally by the
 * generator so the emitted SW never depends on undefined values.
 */
export interface ResolvedServiceWorkerConfig extends ResolvedFreshness {
  apiCacheName: string;
  staticCacheName: string;
  publicApiPathMatchers: string[];
  purgeMessageType: string;
  staticExtensions: string[];
  buildVersion: string;
  scope: string;
  shellUrl: string;
  swUrl: string;
  updateCheckIntervalMs: number;
  reloadOnControllerChange: boolean;
  preservedCachePrefixes: string[];
}

/**
 * Validate + fill defaults. Throws on a config that would produce a broken SW
 * (empty cache names or no public-API matcher), so misconfiguration fails at
 * build time instead of silently shipping a no-op SW.
 */
export function resolveConfig(config: ServiceWorkerConfig): ResolvedServiceWorkerConfig {
  if (!config.apiCacheName || config.apiCacheName.trim() === '') {
    throw new Error('pwa-sw: apiCacheName is required');
  }
  if (!config.staticCacheName || config.staticCacheName.trim() === '') {
    throw new Error('pwa-sw: staticCacheName is required');
  }
  const matchers = config.publicApiPathMatchers;
  if (!Array.isArray(matchers) || (matchers.length === 0 && config.staticOnly !== true)) {
    throw new Error('pwa-sw: publicApiPathMatchers must contain at least one path substring (or set staticOnly)');
  }
  // `x?.trim() || fallback` collapses the undefined AND empty-string cases into
  // one expression (keeps the cognitive-complexity of resolveConfig in budget).
  const purgeMessageType = config.purgeMessageType?.trim() || DEFAULT_PURGE_MESSAGE_TYPE;
  const staticExtensions = config.staticExtensions?.length
    ? config.staticExtensions
    : [...DEFAULT_STATIC_EXTENSIONS];
  const buildVersion = config.buildVersion?.trim() || DEFAULT_BUILD_VERSION;
  const scope = config.scope?.trim() || DEFAULT_SCOPE;
  const swUrl = config.swUrl?.trim() || joinScope(scope, 'service-worker.js');
  const updateCheckIntervalMs =
    typeof config.updateCheckIntervalMs === 'number' && config.updateCheckIntervalMs >= 0
      ? config.updateCheckIntervalMs
      : DEFAULT_UPDATE_CHECK_INTERVAL_MS;
  const reloadOnControllerChange =
    typeof config.reloadOnControllerChange === 'boolean'
      ? config.reloadOnControllerChange
      : DEFAULT_RELOAD_ON_CONTROLLER_CHANGE;
  return {
    apiCacheName: config.apiCacheName,
    staticCacheName: config.staticCacheName,
    publicApiPathMatchers: config.publicApiPathMatchers,
    purgeMessageType,
    staticExtensions,
    buildVersion,
    scope,
    shellUrl: config.shellUrl?.trim() || scope,
    swUrl,
    updateCheckIntervalMs,
    reloadOnControllerChange,
    preservedCachePrefixes: config.preservedCachePrefixes ?? [],
    ...resolveFreshness(config, joinScope(scope, 'sw-register.js'), reloadOnControllerChange),
  };
}

/**
 * Derive the cache-name prefix (everything up to and including the last `-`
 * before the version), used by the activate handler to clean up old versions.
 * `public-menu-api-v2` -> `public-menu-api-`. If there is no version suffix the
 * whole name + `-` is used (still safe; only exact-prefix matches are deleted).
 */
export function cachePrefix(cacheName: string): string {
  const lastDash = cacheName.lastIndexOf('-');
  if (lastDash === -1) {
    return cacheName + '-';
  }
  return cacheName.slice(0, lastDash + 1);
}
