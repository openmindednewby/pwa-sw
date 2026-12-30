import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { PNG } from 'pngjs';

import type { ManifestConfig } from './buildManifest';
import { STARTUP_DEVICES, startupFile, type StartupDevice } from './startupDevices';

const CHANNELS = 4;
const ALPHA = 3;
const OPAQUE = 255;
const BEST_COMPRESSION = 9;
const RGB_WITHOUT_ALPHA = 2;
const DEFAULT_ICON_SIZE = 152;

/** Config for `pwa-sw-gen`: with it the build stops when the splash background differs from the icon, and writes the iPhone startup images. */
export interface SplashImagesConfig {
  /** The icon drawn on the startup images, as a path inside the output folder. */
  icon: string;
  /** Folder for the startup images inside the output folder. */
  folder: string;
  /** Size of the icon square in points, the same as `iconSize` of the loading screen. */
  iconSize?: number;
}

type Colour = readonly [number, number, number];

function parseHex(colour: string): Colour {
  const short = /^#([\da-f])([\da-f])([\da-f])$/i.exec(colour);
  const full = short === null ? colour : `#${short.slice(1).map((digit) => digit + digit).join('')}`;
  const parts = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(full);
  if (parts === null) {
    throw new Error(`pwa-sw: "${colour}" is not a colour like #0a1b2c`);
  }
  const [red = 0, green = 0, blue = 0] = parts.slice(1).map((part) => parseInt(part, 16));
  return [red, green, blue];
}

function toHex(colour: Colour): string {
  return `#${colour.map((part) => part.toString(16).padStart(2, '0')).join('')}`;
}

function edgeOffsets({ width, height }: PNG): number[] {
  const across = Array.from({ length: width }, (_, x) => [x, (height - 1) * width + x]);
  const down = Array.from({ length: height }, (_, y) => [y * width, y * width + width - 1]);
  return [...across, ...down].flat().map((pixel) => pixel * CHANNELS);
}

/** The colours along the edge of an icon. See-through pixels take the colour behind them and are left out. */
export function iconEdgeColours(icon: Buffer): string[] {
  const image = PNG.sync.read(icon);
  const seen = edgeOffsets(image)
    .filter((offset) => image.data[offset + ALPHA] === OPAQUE)
    .map((offset) => toHex([image.data.readUInt8(offset), image.data.readUInt8(offset + 1), image.data.readUInt8(offset + 2)]));
  return [...new Set(seen)];
}

/** Why the phone's splash screen would show the icon as a square on another colour; empty when it blends. */
export function splashProblems(manifest: ManifestConfig, publicDir: string): string[] {
  if (manifest.backgroundColor === undefined) {
    return ['the manifest has no backgroundColor, so the splash screen is white'];
  }
  const background = toHex(parseHex(manifest.backgroundColor));
  return [...new Set(manifest.icons.map(({ src }) => src))].flatMap((src) => {
    const file = join(publicDir, src);
    if (!existsSync(file)) {
      return [`${src}: not found in ${publicDir}`];
    }
    const others = iconEdgeColours(readFileSync(file)).filter((colour) => colour !== background);
    return others.length === 0 ? [] : [`${src}: its edge is ${others.join(', ')}, the splash background is ${background}`];
  });
}

function sample(icon: PNG, x: number, y: number, channel: number, behind: number): number {
  const left = Math.min(Math.max(Math.floor(x), 0), icon.width - 1);
  const top = Math.min(Math.max(Math.floor(y), 0), icon.height - 1);
  const right = Math.min(left + 1, icon.width - 1);
  const bottom = Math.min(top + 1, icon.height - 1);
  const at = (column: number, row: number): number => {
    const offset = (row * icon.width + column) * CHANNELS;
    const alpha = icon.data.readUInt8(offset + ALPHA) / OPAQUE;
    return icon.data.readUInt8(offset + channel) * alpha + behind * (1 - alpha);
  };
  const across = Math.max(x - left, 0);
  const down = Math.max(y - top, 0);
  const upper = at(left, top) * (1 - across) + at(right, top) * across;
  const lower = at(left, bottom) * (1 - across) + at(right, bottom) * across;
  return Math.round(upper * (1 - down) + lower * down);
}

/** One startup image: the icon in the middle of its own edge colour. */
export function drawStartupImage(icon: PNG, background: string, device: StartupDevice, iconSize: number): Buffer {
  const behind = parseHex(background);
  const image = new PNG({ width: device.width * device.ratio, height: device.height * device.ratio });
  image.data.fill(Buffer.from([...behind, OPAQUE]));
  const size = Math.round(iconSize * device.ratio);
  const left = Math.round((image.width - size) / 2);
  const top = Math.round((image.height - size) / 2);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const from = [((x + 0.5) * icon.width) / size - 0.5, ((y + 0.5) * icon.height) / size - 0.5] as const;
      const offset = ((top + y) * image.width + left + x) * CHANNELS;
      behind.forEach((part, channel) => image.data.writeUInt8(sample(icon, ...from, channel, part), offset + channel));
    }
  }
  return PNG.sync.write(image, { colorType: RGB_WITHOUT_ALPHA, deflateLevel: BEST_COMPRESSION });
}

/** Writes a startup image for every screen in `devices`, by default every iPhone, and returns how many. */
export function writeStartupImages(
  config: SplashImagesConfig,
  background: string,
  outDir: string,
  devices: readonly StartupDevice[] = STARTUP_DEVICES,
): number {
  const icon = PNG.sync.read(readFileSync(join(outDir, config.icon)));
  const folder = join(outDir, config.folder);
  mkdirSync(folder, { recursive: true });
  for (const device of devices) {
    writeFileSync(join(folder, startupFile(device)), drawStartupImage(icon, background, device, config.iconSize ?? DEFAULT_ICON_SIZE));
  }
  return devices.length;
}
