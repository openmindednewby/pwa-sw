import { STARTUP_DEVICES, startupFile } from './startupDevices';

const ROOT_ID = 'pwa-splash';
const SELF = `#${ROOT_ID}`;
const LEAVING = `${SELF}[data-leaving]`;
const DEFAULT_ICON_SIZE = 152;
const DEFAULT_TAB_ICON_SIZE = 96;
const DEFAULT_MARK_SHARE = 0.74;
const DEFAULT_MAX_HOLD_MS = 4000;
const RING_GAP = 16;
const PERCENT = 100;
const INSTALLED = ['standalone', 'fullscreen', 'minimal-ui'];
const LEAVE_MS = { fade: 200, grow: 260, slide: 320 };

export const SPLASH_ID = ROOT_ID;

/** How the loading screen leaves an installed app. A browser tab and reduced motion always get the plain fade. */
export type SplashLeave = keyof typeof LEAVE_MS;

/** What stays of the loading screen's colour when it slides away: a bar at the top, or a side on a wide window. */
export interface SplashSlide {
  top: string;
  wide?: { minWidth: number; left: string };
}

/** Config for the loading screen that continues the phone's own splash screen. */
export interface SplashConfig {
  /** The colour at the edge of the app icon; also the manifest's `backgroundColor`. */
  background: string;
  /** The colour of the first page, used behind the icon in a browser tab. */
  page: string;
  /** The mark as inline SVG without its background, so that it is there with the first paint. */
  markSvg: string;
  /** The colour of the waiting ring, seen on a slow start, on `background` and on `page`. */
  ring: { onBackground: string; onPage: string };
  /** Size of the icon square in an installed app, in points. The startup images use the same. */
  iconSize?: number;
  tabIconSize?: number;
  /** Width of `markSvg` as a part of the icon square. */
  markShare?: number;
  leave?: SplashLeave;
  /** For `leave: 'slide'`. Without it the whole loading screen slides away. */
  slide?: SplashSlide;
  /** Keep the loading screen while this selector matches, at most `maxHoldMs`. */
  holdWhile?: string;
  maxHoldMs?: number;
}

/** One `<link rel="apple-touch-startup-image">`. */
export interface StartupLink {
  href: string;
  media: string;
}

function installedAnd(rest = ''): string {
  return INSTALLED.map((mode) => `(display-mode:${mode})${rest}`).join(',');
}

function slideCss({ top, wide }: SplashSlide): string {
  const toTheSide = wide ? `@media (min-width:${wide.minWidth}px){${LEAVING}{transform:translateX(calc(-100% + ${wide.left}))}}` : '';
  return (
    `${LEAVING}{transform:translateY(calc(-100% + ${top}));transition:transform 260ms cubic-bezier(.32,.72,0,1),opacity 60ms linear 260ms}` +
    `${LEAVING} *{opacity:0;transition:opacity 100ms ease-out}${toTheSide}`
  );
}

function leaveCss({ leave = 'fade', slide = { top: '0px' } }: SplashConfig): string {
  const rules: Record<SplashLeave, string> = {
    fade: '',
    grow:
      `${LEAVING}{transition:opacity 200ms ease-in 60ms}` +
      `${LEAVING} .pwa-splash-icon{transform:scale(1.18);transition:transform 260ms cubic-bezier(.2,0,0,1)}`,
    slide: slideCss(slide),
  };
  return rules[leave];
}

/** The styles of the loading screen. They belong in the page itself, before anything that loads. */
export function splashCss(config: SplashConfig): string {
  const { background, page, ring } = config;
  const iconSize = config.iconSize ?? DEFAULT_ICON_SIZE;
  const tabIconSize = config.tabIconSize ?? DEFAULT_TAB_ICON_SIZE;
  const share = (config.markShare ?? DEFAULT_MARK_SHARE) * PERCENT;
  return [
    `${SELF}{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;background:${page};transition:opacity ${LEAVE_MS.fade}ms ease-out}`,
    `${LEAVING}{opacity:0;pointer-events:none}`,
    `.pwa-splash-icon{display:grid;place-items:center;width:${tabIconSize}px;height:${tabIconSize}px;border-radius:22%;background:${background}}`,
    `.pwa-splash-icon svg{display:block;width:${share}%;height:auto}`,
    `.pwa-splash-ring{position:absolute;top:calc(50% + ${iconSize / 2 + RING_GAP}px);width:24px;height:24px;border:2px solid ${ring.onPage};border-top-color:transparent;border-radius:50%;opacity:0;animation:pwa-splash-turn 1s linear infinite,pwa-splash-show 200ms ease-out 1200ms forwards}`,
    '@keyframes pwa-splash-turn{to{transform:rotate(360deg)}}',
    '@keyframes pwa-splash-show{to{opacity:1}}',
    `@media ${installedAnd()}{${SELF}{background:${background}}.pwa-splash-icon{width:${iconSize}px;height:${iconSize}px;border-radius:0}.pwa-splash-ring{border-color:${ring.onBackground};border-top-color:transparent}}`,
    `@media ${installedAnd(' and (prefers-reduced-motion:no-preference)')}{${leaveCss(config)}}`,
    `@media (prefers-reduced-motion:reduce){${SELF}{transition:opacity 120ms ease-out!important}.pwa-splash-ring{border-color:currentColor;border-style:dotted;color:${ring.onPage};animation:pwa-splash-show 200ms ease-out 1200ms forwards!important}}`,
    `@media ${installedAnd(' and (prefers-reduced-motion:reduce)')}{.pwa-splash-ring{color:${ring.onBackground}}}`,
  ].join('\n');
}

/** What goes inside the element with the id `SPLASH_ID`, the first one of the body. Mark that element `aria-hidden`. */
export function splashInner(config: SplashConfig): string {
  return `<div class="pwa-splash-icon">${config.markSvg}</div><div class="pwa-splash-ring"></div>`;
}

/** Takes the loading screen away once the app has run and nothing matches `holdWhile`. Put it last in the body; a content policy needs its hash. */
export function splashScript(config: SplashConfig): string {
  const hold = JSON.stringify(config.holdWhile ?? '').replace(/</g, '\\u003c');
  return `
(function () {
  var splash = document.getElementById('${SPLASH_ID}'), hold = ${hold}, left = false, watch;
  if (!splash) return;
  function waits() { return hold !== '' && document.querySelector(hold) !== null; }
  function leave() {
    if (left) return;
    left = true;
    if (watch) watch.disconnect();
    requestAnimationFrame(function () {
      splash.setAttribute('data-leaving', '');
      setTimeout(function () { splash.style.display = 'none'; }, ${LEAVE_MS[config.leave ?? 'fade']});
    });
  }
  function look() { if (!waits()) setTimeout(function () { if (!waits()) leave(); }, 50); }
  document.addEventListener('DOMContentLoaded', function () {
    if (!waits()) { leave(); return; }
    watch = new MutationObserver(look);
    watch.observe(document.body, { childList: true, subtree: true });
    setTimeout(leave, ${config.maxHoldMs ?? DEFAULT_MAX_HOLD_MS});
  });
})();
`;
}

/** The startup images of an installed iPhone app, for files written to `folder`, for example `/icons`. */
export function startupLinks(folder: string): StartupLink[] {
  return STARTUP_DEVICES.map((device) => ({
    href: `${folder}/${startupFile(device)}`,
    media: `(device-width:${device.width}px) and (device-height:${device.height}px) and (-webkit-device-pixel-ratio:${device.ratio}) and (orientation:portrait)`,
  }));
}
