import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { precacheUrls, writePrecacheManifest } from './precacheManifest';

describe('precacheUrls', () => {
  it('with a build that has an index.html, lists the scope root first and every file under scope', () => {
    const files = ['index.html', 'canvaskit.wasm', 'assets/font.ttf'];

    const urls = precacheUrls(files, '/');

    expect(urls).toEqual(['/', '/index.html', '/canvaskit.wasm', '/assets/font.ttf']);
  });

  it('with worker files, source maps and dotfiles, leaves them out', () => {
    const files = ['service-worker.js', 'sw-register.js', 'precache-manifest.json', 'entry.js.map', 'assets/.DS_Store', 'entry.js'];

    const urls = precacheUrls(files, '/app/');

    expect(urls).toEqual(['/app/entry.js']);
  });

  it('with iPhone startup images, leaves them out, as only an install reads them', () => {
    const urls = precacheUrls(['icons/startup-390x844@3x.png', 'icons/logo-192.png'], '/');

    expect(urls).toEqual(['/icons/logo-192.png']);
  });

  it('with a dynamic-route file name, keeps brackets and @ as the browser requests them and encodes spaces', () => {
    const files = ['play/[level].html', 'assets/@scope/font.ttf', 'img/a b.png'];

    const urls = precacheUrls(files, '/');

    expect(urls).toEqual(['/play/[level].html', '/assets/@scope/font.ttf', '/img/a%20b.png']);
  });
});

describe('writePrecacheManifest', () => {
  it('with a nested build directory, writes the sorted URL list and returns its length', () => {
    const dist = mkdtempSync(join(tmpdir(), 'pwa-sw-precache-'));
    mkdirSync(join(dist, 'assets'));
    writeFileSync(join(dist, 'index.html'), '<html></html>');
    writeFileSync(join(dist, 'assets', 'font.ttf'), 'font');

    const count = writePrecacheManifest(dist, '/');

    expect(JSON.parse(readFileSync(join(dist, 'precache-manifest.json'), 'utf8'))).toEqual(['/', '/assets/font.ttf', '/index.html']);
    expect(count).toBe(3);
  });
});
