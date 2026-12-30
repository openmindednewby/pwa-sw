import { FADE_MS, INSTALLED_QUERY, SPLASH_ID, TRAVEL_MARK, type SplashConfig } from './splashConfig';
import { STARTUP_DEVICES, startupFile } from './startupDevices';

const SELF = `#${SPLASH_ID}`;
const LEAVING = `${SELF}[data-leaving]`;
const TRAVELLING = `${SELF}[data-travelling]`;
const DEFAULT_ICON_SIZE = 152;
const DEFAULT_TAB_ICON_SIZE = 96;
const DEFAULT_MARK_SHARE = 0.74;
const RING_GAP = 16;
const CORNER = 0.22;
const PERCENT = 100;
const REDUCED_FADE_MS = 120;
const GIVE_UP_MS = 15000;

export { SPLASH_ID } from './splashConfig';
export type { SplashConfig, SplashOpening, SplashTravel } from './splashConfig';
export { splashScript } from './splashScript';

/** One `<link rel="apple-touch-startup-image">`. */
export interface StartupLink {
  href: string;
  media: string;
}

/** The styles of the loading screen. They belong in the page itself, before anything that loads. */
export function splashCss(config: SplashConfig): string {
  const { background, page, ring } = config;
  const iconSize = config.iconSize ?? DEFAULT_ICON_SIZE;
  const tabIconSize = config.tabIconSize ?? DEFAULT_TAB_ICON_SIZE;
  const share = (config.markShare ?? DEFAULT_MARK_SHARE) * PERCENT;
  return [
    `${SELF}{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;overflow:hidden;transition:opacity ${FADE_MS}ms ease-out;animation:pwa-splash-end 1ms linear ${GIVE_UP_MS}ms forwards}`,
    `${LEAVING}{opacity:0;pointer-events:none}`,
    `${TRAVELLING}{pointer-events:none}`,
    `.pwa-splash-page,.pwa-splash-ground{position:absolute;inset:0;background:${page}}`,
    `${TRAVELLING} .pwa-splash-page{opacity:0;transition:opacity ${REDUCED_FADE_MS}ms ease-out}`,
    `.pwa-splash-ground{background:${background};clip-path:inset(calc(50% - ${tabIconSize / 2}px) round ${tabIconSize * CORNER}px)}`,
    `.pwa-splash-icon{position:relative;display:grid;place-items:center;width:${tabIconSize}px;height:${tabIconSize}px}`,
    `.pwa-splash-icon svg{display:block;width:${share}%;height:auto}`,
    `.pwa-splash-ring{position:absolute;top:calc(50% + ${iconSize / 2 + RING_GAP}px);width:24px;height:24px;border:2px solid ${ring.onPage};border-top-color:transparent;border-radius:50%;opacity:0;animation:pwa-splash-turn 1s linear infinite,pwa-splash-show 200ms ease-out 1200ms forwards}`,
    `${TRAVELLING} .pwa-splash-ring{display:none}`,
    `[${TRAVEL_MARK}] :is(${config.travel?.logo ?? SELF}){opacity:0!important}`,
    config.opening?.css ?? '',
    `.pwa-splash-icon *{animation-iteration-count:${config.opening?.times ?? 1}!important}`,
    '@keyframes pwa-splash-turn{to{transform:rotate(360deg)}}',
    '@keyframes pwa-splash-show{to{opacity:1}}',
    '@keyframes pwa-splash-end{to{visibility:hidden}}',
    `@media ${INSTALLED_QUERY}{.pwa-splash-page{display:none}.pwa-splash-ground{clip-path:inset(0px round 0px)}.pwa-splash-icon{width:${iconSize}px;height:${iconSize}px}.pwa-splash-ring{border-color:${ring.onBackground};border-top-color:transparent}}`,
    `@media (prefers-reduced-motion:reduce){${SELF}{transition:opacity ${REDUCED_FADE_MS}ms ease-out!important;animation:pwa-splash-end 1ms linear ${GIVE_UP_MS}ms forwards!important}.pwa-splash-ring{border-style:dotted;border-top-color:inherit;animation:pwa-splash-show 200ms ease-out 1200ms forwards!important}}`,
  ].join('\n');
}

/** What goes inside the element with the id `SPLASH_ID`, the first one of the body. Mark that element `aria-hidden`. */
export function splashInner(config: SplashConfig): string {
  return `<noscript><style>${SELF}{display:none}</style></noscript><div class="pwa-splash-page"></div><div class="pwa-splash-ground"></div><div class="pwa-splash-icon">${config.markSvg}</div><div class="pwa-splash-ring"></div>`;
}

/** The startup images of an installed iPhone app, for files written to `folder`, for example `/icons`. */
export function startupLinks(folder: string): StartupLink[] {
  return STARTUP_DEVICES.map((device) => ({
    href: `${folder}/${startupFile(device)}`,
    media: `(device-width:${device.width}px) and (device-height:${device.height}px) and (-webkit-device-pixel-ratio:${device.ratio}) and (orientation:portrait)`,
  }));
}
