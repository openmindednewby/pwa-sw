import { readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { joinScope } from './config';
import { isStartupFile } from './startupDevices';

export const PRECACHE_MANIFEST_FILE = 'precache-manifest.json';

const URL_BASE = 'http://localhost';

const WORKER_FILES = ['service-worker.js', 'sw-register.js', PRECACHE_MANIFEST_FILE];

function isPrecached(file: string): boolean {
  const name = file.slice(file.lastIndexOf('/') + 1);
  return !WORKER_FILES.includes(file) && !file.endsWith('.map') && !name.startsWith('.') && !isStartupFile(name);
}

/** The URLs a build precaches: its files under scope, minus maps, dotfiles, worker files and iPhone startup images. */
export function precacheUrls(files: readonly string[], scope: string): string[] {
  const urls = files.filter(isPrecached).map((file) => new URL(joinScope(scope, file), URL_BASE).pathname);
  return files.includes('index.html') ? [scope, ...urls] : urls;
}

function listFiles(dir: string, prefix = ''): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? listFiles(join(dir, entry.name), `${prefix}${entry.name}/`) : [`${prefix}${entry.name}`],
  );
}

/** Write `precache-manifest.json` into a built output directory and return how many URLs it lists. */
export function writePrecacheManifest(distDir: string, scope: string): number {
  const urls = precacheUrls(listFiles(distDir).sort((a, b) => a.localeCompare(b)), scope);
  writeFileSync(join(distDir, PRECACHE_MANIFEST_FILE), JSON.stringify(urls, null, 2) + '\n', 'utf8');
  return urls.length;
}
