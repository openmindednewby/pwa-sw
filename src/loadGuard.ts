import { loadGuardSource } from './loadGuardSource';

export interface LoadGuardColors {
  page: string;
  text: string;
  button: string;
  buttonText: string;
}

export interface LoadGuardLook {
  colors: LoadGuardColors;
  logoUrl?: string;
}

export interface LoadGuardConfig {
  message: string;
  reloadLabel: string;
  productName: string;
  look: LoadGuardLook;
  darkLook?: LoadGuardLook;
  darkSelector?: string;
  fontFamily?: string;
  appRootSelector?: string;
  chunkPath?: string;
}

const DEFAULTS = {
  fontFamily: 'system-ui, sans-serif',
  appRootSelector: '#root',
  chunkPath: '/_expo/static/js/',
};

/** The inline script that reloads once when a script of the page fails to load, then shows a message with a Reload button. */
export function generateLoadGuard(config: LoadGuardConfig): string {
  if (config.message.trim() === '' || config.reloadLabel.trim() === '') {
    throw new Error('pwa-sw load guard: message and reloadLabel must not be empty');
  }
  const json = JSON.stringify({ ...DEFAULTS, ...config }).replace(/</g, '\\u003c');
  return loadGuardSource(json);
}
