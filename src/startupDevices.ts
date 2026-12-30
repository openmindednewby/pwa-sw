/** One iPhone screen in portrait: its size in points and its pixels per point. */
export interface StartupDevice {
  width: number;
  height: number;
  ratio: number;
}

/** Every iPhone screen since the second SE. iOS shows a startup image only when its size is exactly right. */
export const STARTUP_DEVICES: readonly StartupDevice[] = [
  { width: 375, height: 667, ratio: 2 },
  { width: 375, height: 812, ratio: 3 },
  { width: 390, height: 844, ratio: 3 },
  { width: 393, height: 852, ratio: 3 },
  { width: 402, height: 874, ratio: 3 },
  { width: 414, height: 736, ratio: 3 },
  { width: 414, height: 896, ratio: 2 },
  { width: 414, height: 896, ratio: 3 },
  { width: 420, height: 912, ratio: 3 },
  { width: 428, height: 926, ratio: 3 },
  { width: 430, height: 932, ratio: 3 },
  { width: 440, height: 956, ratio: 3 },
];

/** The file a device's startup image is written to. */
export function startupFile({ width, height, ratio }: StartupDevice): string {
  return `startup-${width}x${height}@${ratio}x.png`;
}

/** True for a startup image, which only iOS reads and only while the app is being installed. */
export function isStartupFile(name: string): boolean {
  return /^startup-\d+x\d+@\dx\.png$/.test(name);
}
