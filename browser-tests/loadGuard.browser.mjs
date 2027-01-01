import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join, resolve } from 'node:path';

const [distArg, playwrightArg, shotsArg, guardArg = 'on', lookArg] = process.argv.slice(2);
const dist = resolve(distArg);
const shots = resolve(shotsArg);
const guardIsOn = guardArg === 'on';
const require = createRequire(import.meta.url);
const { chromium } = require(resolve(playwrightArg));
const { generateLoadGuard } = require('../dist/loadGuard.js');

const MESSAGE = 'The page did not load completely';
const CHUNKS = '/_expo/static/js/web/';
const SETTLE_MS = 9000;
const LIMIT_MS = 30000;
const SIZES = [
  { width: 360, height: 640 },
  { width: 1280, height: 800 },
];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.json': 'application/json' };
const plainLook = { colors: { page: '#fff', text: '#111', button: '#111', buttonText: '#fff' } };
const config = {
  message: MESSAGE,
  reloadLabel: 'Reload',
  productName: 'Example',
  look: plainLook,
  ...(lookArg ? JSON.parse(readFileSync(resolve(lookArg), 'utf8')) : {}),
};
const shell = readFileSync(join(dist, 'index.html'), 'utf8');
const guardTag = '<script>' + generateLoadGuard(config) + '</script>';
const page200 = guardIsOn ? shell.replace('<head>', () => '<head>' + guardTag) : shell;
const entry = shell.match(/src="([^"]*\/entry-[^"]+)"/)[1];
const startScripts = [...shell.matchAll(/<script src="([^"]+)"/g)].map((match) => match[1]).filter((src) => src.startsWith(CHUNKS));
let html = page200;
let current = { fails: () => false, seen: { loads: 0 } };

const server = createServer((request, response) => {
  const path = new URL(request.url, 'http://local').pathname;
  const file = join(dist, path);
  if (path.startsWith(CHUNKS) && current.fails(path, current.seen)) {
    request.socket.resetAndDestroy();
    return;
  }
  if (existsSync(file) && statSync(file).isFile() && extname(file) !== '.html') {
    response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    response.end(readFileSync(file));
    return;
  }
  const isPage = (request.headers.accept ?? '').includes('text/html');
  response.writeHead(isPage ? 200 : 404, { 'content-type': isPage ? 'text/html' : 'text/plain' });
  response.end(isPage ? html : 'not found');
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const origin = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch();
mkdirSync(shots, { recursive: true });

const isStartScript = (path) => shell.includes(path);

async function open(size, { fails, prepare, path = '/' }) {
  html = page200;
  const context = await browser.newContext({ viewport: size, serviceWorkers: 'block' });
  const page = await context.newPage();
  const seen = { loads: 0 };
  current = { fails, seen };
  page.on('request', (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) seen.loads += 1;
  });
  await prepare?.(page);
  await page.goto(origin + path, { waitUntil: 'commit', timeout: SETTLE_MS }).catch(() => undefined);
  await page.waitForTimeout(SETTLE_MS);
  return { page, seen };
}

const waitForMessage = (page) => page.getByText(MESSAGE).last().waitFor({ timeout: LIMIT_MS });

const waitForApp = (page) =>
  page.waitForFunction(
    (message) => {
      const text = document.body?.innerText.trim() ?? '';
      return text !== '' && !text.includes(message);
    },
    MESSAGE,
    { timeout: LIMIT_MS },
  );

const textOf = (page) => page.evaluate(() => document.body.innerText.trim());

const scenarios = {
  'start script fails every time: message after one silent retry, then Reload brings the app': async (size) => {
    let online = false;
    const { page, seen } = await open(size, { fails: (url) => !online && url.includes('/entry-') });
    if (guardIsOn) await waitForMessage(page);
    await page.screenshot({ path: join(shots, `start-${guardArg}-${size.width}.png`) });
    assert.equal(seen.loads, 2);
    assert.ok((await textOf(page)).includes(MESSAGE));
    const button = page.getByRole('button', { name: config.reloadLabel });
    const box = await button.boundingBox();
    assert.ok(box.height >= 44 && box.width >= 44);
    assert.ok(await button.evaluate((node) => node === document.activeElement));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    online = true;
    await button.click();
    await waitForApp(page);
    assert.equal(seen.loads, 3);
    assert.ok(!(await textOf(page)).includes(MESSAGE) && (await textOf(page)) !== '');
  },
  'start script fails once: the app opens after one silent retry': async (size) => {
    const { page, seen } = await open(size, {
      fails: (url, { loads }) => loads === 1 && url.includes('/entry-'),
    });
    if (guardIsOn) await waitForApp(page);
    assert.equal(seen.loads, 2);
    assert.ok(!(await textOf(page)).includes(MESSAGE) && (await textOf(page)) !== '');
  },
  'start script is gone after a deploy: the retry takes the new page': async (size) => {
    const { page, seen } = await open(size, {
      fails: () => false,
      prepare: (target) => {
        html = page200.replaceAll(entry, entry.replace('/entry-', '/entry-old-'));
        target.on('response', (response) => {
          if (response.status() === 404 && response.url().includes('/entry-old-')) html = page200;
        });
      },
    });
    if (guardIsOn) await waitForApp(page);
    assert.equal(seen.loads, 2);
    assert.ok(!(await textOf(page)).includes(MESSAGE) && (await textOf(page)) !== '');
  },
  'later chunk fails every time: the message after one silent retry': async (size) => {
    const { page, seen } = await open(size, { fails: (url) => !isStartScript(url) });
    if (guardIsOn) await waitForMessage(page);
    await page.screenshot({ path: join(shots, `later-${guardArg}-${size.width}.png`) });
    assert.equal(seen.loads, 2);
    assert.ok((await textOf(page)).includes(MESSAGE));
  },
  'later chunk fails once: the app opens after one silent retry': async (size) => {
    const { page, seen } = await open(size, { fails: (url, { loads }) => loads === 1 && !isStartScript(url) });
    if (guardIsOn) await waitForApp(page);
    assert.equal(seen.loads, 2);
    assert.equal(await page.getByRole('button', { name: config.reloadLabel }).count(), 0);
    assert.ok(!(await textOf(page)).includes('went wrong') && (await textOf(page)) !== '');
  },
  'nothing fails: one load, no message': async (size) => {
    const { page, seen } = await open(size, { fails: () => false });
    await page.screenshot({ path: join(shots, `normal-${guardArg}-${size.width}.png`) });
    assert.equal(seen.loads, 1);
    assert.ok(!(await textOf(page)).includes(MESSAGE) && (await textOf(page)) !== '');
  },
};

for (const src of startScripts) {
  const name = src.slice(CHUNKS.length).replace(/-[0-9a-f]+\.js.*/, '');
  scenarios[`start script ${name} fails every time: the message after one silent retry`] = async (size) => {
    const { page, seen } = await open(size, { fails: (url) => url.includes(src) });
    if (guardIsOn) await waitForMessage(page);
    await page.screenshot({ path: join(shots, `start-${name}-${guardArg}-${size.width}.png`) });
    assert.equal(seen.loads, 2);
    assert.ok((await textOf(page)).includes(MESSAGE));
  };
}

let failures = 0;
for (const size of SIZES) {
  for (const [name, scenario] of Object.entries(scenarios)) {
    try {
      await scenario(size);
      console.log(`ok   ${size.width} ${name}`);
    } catch (error) {
      failures += 1;
      console.log(`FAIL ${size.width} ${name}: ${String(error.message).replace(/\s+/g, ' ').slice(0, 200)}`);
    }
  }
}
await browser.close();
server.close();
process.exitCode = failures === 0 ? 0 : 1;
