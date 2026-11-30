import { generateServiceWorker } from './generateServiceWorker';
import { dispatchFetch, dispatchInstall, loadWorker, type FakeRequest } from './swHarness.testutil';

const ORIGIN = 'https://game.test';
const MANIFEST = '/precache-manifest.json';
const config = {
  apiCacheName: 'public-api-v1',
  staticCacheName: 'static-assets-v1',
  publicApiPathMatchers: [],
  staticOnly: true,
  buildVersion: 'build-7',
  precacheManifestUrl: MANIFEST,
};

type Fetch = (request: FakeRequest | string) => Promise<Response>;

function urlOf(request: FakeRequest | string): string {
  return typeof request === 'string' ? request : request.url;
}

function buildServer(files: Record<string, string>): { fetchImpl: Fetch; goOffline: () => void } {
  let online = true;
  return {
    fetchImpl: (request) => {
      if (!online) return Promise.reject(new Error('offline'));
      const path = urlOf(request).replace(ORIGIN, '');
      const body = path === MANIFEST ? JSON.stringify(Object.keys(files)) : files[path];
      return Promise.resolve(body === undefined ? new Response('missing', { status: 404 }) : new Response(body));
    },
    goOffline: (): void => {
      online = false;
    },
  };
}

describe('generated worker with precacheManifestUrl', () => {
  it('with every manifest file installed, serves a never-requested wasm file from cache when offline', async () => {
    const server = buildServer({ '/': 'shell', '/canvaskit.wasm': 'wasm' });
    const env = loadWorker(generateServiceWorker(config), server.fetchImpl);
    await dispatchInstall(env);
    server.goOffline();

    const response = await dispatchFetch(env, `${ORIGIN}/canvaskit.wasm`);

    expect(await response?.text()).toBe('wasm');
  });

  it('with the network gone, answers a deep-link navigation with the precached shell', async () => {
    const server = buildServer({ '/': 'shell' });
    const env = loadWorker(generateServiceWorker(config), server.fetchImpl);
    await dispatchInstall(env);
    server.goOffline();

    const response = await dispatchFetch(env, `${ORIGIN}/play/C4`, 'navigate', 'text/html');

    expect(await response?.text()).toBe('shell');
  });

  it('with a listed file missing on the server, fails the install', async () => {
    const server = buildServer({ '/': 'shell' });
    const missing: Fetch = (request) =>
      urlOf(request) === MANIFEST ? Promise.resolve(new Response(JSON.stringify(['/', '/gone.wasm']))) : server.fetchImpl(request);
    const env = loadWorker(generateServiceWorker(config), missing);

    const install = dispatchInstall(env);

    await expect(install).rejects.toThrow('precache failed for /gone.wasm');
  });

  it('without precacheManifestUrl, leaves a non-static request to the network', async () => {
    const server = buildServer({ '/canvaskit.wasm': 'wasm' });
    const env = loadWorker(generateServiceWorker({ ...config, precacheManifestUrl: undefined }), server.fetchImpl);

    const response = await dispatchFetch(env, `${ORIGIN}/canvaskit.wasm`);

    expect(response).toBeUndefined();
  });
});
