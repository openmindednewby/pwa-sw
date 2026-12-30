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

/** A small movement of the mark itself before it travels: CSS that plays while a class is on, such as an idle recipe of `@dloizides/logo-kit`. */
export interface SplashOpening {
  css: string;
  className: string;
  /** One run. With 0, as for a mark of one part, nothing plays. */
  durationMs: number;
  times?: number;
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
  /** Plays once the loading screen is drawn, and again before the travel when the start was too busy to show it. */
  opening?: SplashOpening;
  /** Keep the loading screen while this selector matches, at most `maxHoldMs`. */
  holdWhile?: string;
  maxHoldMs?: number;
}
