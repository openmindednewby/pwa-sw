export const FADE_MS = 200;
export const LANDED_FADE_MS = 120;
export const TRAVEL_MARK = 'data-splash-travels';
export const INSTALLED_QUERY = ['standalone', 'fullscreen', 'minimal-ui'].map((mode) => `(display-mode:${mode})`).join(',');
export const SPLASH_ID = 'pwa-splash';

export interface SplashTravel {
  logo: string;
  durationMs?: number;
  easing?: string;
  path?: 'straight' | 'curve';
}

export interface SplashOpening {
  css: string;
  className: string;
  durationMs: number;
  times?: number;
}

export interface SplashConfig {
  background: string;
  page: string;
  markSvg: string;
  ring: { onBackground: string; onPage: string };
  iconSize?: number;
  tabIconSize?: number;
  markShare?: number;
  travel?: SplashTravel;
  opening?: SplashOpening;
  holdWhile?: string;
  maxHoldMs?: number;
}
