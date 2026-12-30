export const FADE_MS = 200;
export const LANDED_FADE_MS = 120;
export const TRAVEL_MARK = 'data-splash-travels';
export const INSTALLED_QUERY = ['standalone', 'fullscreen', 'minimal-ui'].map((mode) => `(display-mode:${mode})`).join(',');
export const SPLASH_ID = 'pwa-splash';

/** How the mark travels to the logo of the page. */
export interface SplashTravel {
  /** Selector of the page's own logo. The first one on screen is the target; it must be the same drawing as `markSvg`. */
  logo: string;
  durationMs?: number;
  easing?: string;
  /** `curve` goes up first and to the side at the end. */
  path?: 'straight' | 'curve';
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
  /** With it the mark becomes the logo of the page. Without it, without a logo on screen or with reduced motion, all fades. */
  travel?: SplashTravel;
  /** Keep the loading screen while this selector matches, at most `maxHoldMs`. */
  holdWhile?: string;
  maxHoldMs?: number;
}
