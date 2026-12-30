import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { PNG } from 'pngjs';

import type { ManifestConfig } from './buildManifest';
import { iconEdgeColours, splashProblems, writeStartupImages } from './splashImages';

const NAVY = [16, 32, 48, 255];
const GOLD = [230, 190, 100, 255];
const SIZE = 32;

function icon(edge: number[], corner = edge): Buffer {
  const image = new PNG({ width: SIZE, height: SIZE });
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const isMiddle = x > 8 && x < 23 && y > 8 && y < 23;
      image.data.set(isMiddle ? GOLD : x + y === 0 ? corner : edge, (y * SIZE + x) * 4);
    }
  }
  return PNG.sync.write(image);
}

function publicWith(file: Buffer): string {
  const dir = mkdtempSync(join(tmpdir(), 'pwa-splash-'));
  mkdirSync(join(dir, 'icons'));
  writeFileSync(join(dir, 'icons', 'logo.png'), file);
  return dir;
}

const manifest = (backgroundColor?: string): ManifestConfig => ({
  name: 'App', shortName: 'App', description: 'An app', themeColor: '#000000', backgroundColor,
  icons: [{ src: '/icons/logo.png', sizes: '32x32', type: 'image/png' }],
});

describe('splashProblems', () => {
  it('with the background in the icon colour, finds nothing, however the colour is written', () => {
    expect(splashProblems(manifest('#102030'), publicWith(icon(NAVY)))).toEqual([]);
    expect(splashProblems(manifest('#ABC'), publicWith(icon([170, 187, 204, 255])))).toEqual([]);
  });

  it('with a white background behind a dark icon, names the icon and both colours', () => {
    expect(splashProblems(manifest('#ffffff'), publicWith(icon(NAVY)))).toEqual(['/icons/logo.png: its edge is #102030, the splash background is #ffffff']);
  });

  it('with one other pixel on the edge, finds it', () => {
    expect(splashProblems(manifest('#102030'), publicWith(icon(NAVY, GOLD)))).toEqual([expect.stringContaining('#e6be64')]);
  });

  it('with no background, a missing icon or a colour it cannot read, says so', () => {
    const dir = publicWith(icon(NAVY));

    expect(splashProblems(manifest(), dir)).toEqual([expect.stringContaining('no backgroundColor')]);
    expect(splashProblems({ ...manifest('#102030'), icons: [{ src: '/icons/none.png', sizes: '1x1', type: 'image/png' }] }, dir)).toEqual([expect.stringContaining('not found')]);
    expect(() => splashProblems(manifest('navy'), dir)).toThrow('"navy" is not a colour');
  });

  it('with a see-through edge, lets every background pass', () => {
    expect(iconEdgeColours(icon([0, 0, 0, 0]))).toEqual([]);
  });
});

describe('writeStartupImages', () => {
  it('writes a screen at its exact size, the icon in the middle of its own colour', () => {
    const dir = publicWith(icon(NAVY));

    const count = writeStartupImages({ icon: '/icons/logo.png', folder: '/startup', iconSize: 20 }, '#102030', dir, [{ width: 40, height: 60, ratio: 2 }]);

    const image = PNG.sync.read(readFileSync(join(dir, 'startup', 'startup-40x60@2x.png')));
    const middle = (60 * 80 + 40) * 4;
    expect(count).toBe(1);
    expect([image.width, image.height]).toEqual([80, 120]);
    expect([...image.data.subarray(0, 4)]).toEqual(NAVY);
    expect([...image.data.subarray(middle, middle + 4)]).toEqual(GOLD);
  });
});
