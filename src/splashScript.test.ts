/** @jest-environment jsdom */
import { splashScript, type SplashConfig } from './splash';

const config: SplashConfig = { background: '#102030', page: '#fafafa', markSvg: '', ring: { onBackground: '#ffffff', onPage: '#102030' } };
const splash = (): HTMLElement => document.getElementById('pwa-splash') as HTMLElement;
const isLeaving = (): boolean => splash().hasAttribute('data-leaving');

function start(over: Partial<SplashConfig>, body = ''): void {
  document.body.innerHTML = `<div id="pwa-splash"></div><main>${body}</main>`;
  const listen = jest.spyOn(document, 'addEventListener').mockImplementation(() => undefined);
  window.eval(splashScript({ ...config, ...over }));
  const [name, ready] = listen.mock.calls[0] as [string, () => void];
  listen.mockRestore();
  expect(name).toBe('DOMContentLoaded');
  ready();
}

describe('splashScript in a page', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.advanceTimersByTime(5000);
    jest.useRealTimers();
  });

  it('with nothing to wait for, leaves in the next frame and is gone after its fade', () => {
    start({});

    jest.advanceTimersByTime(16);
    expect(isLeaving()).toBe(true);
    jest.advanceTimersByTime(200);
    expect(splash().style.display).toBe('none');
  });

  it('with the app still waiting, stays until the waiting part is gone', async () => {
    start({ holdWhile: '.waits' }, '<i class="waits"></i>');

    jest.advanceTimersByTime(1000);
    expect(isLeaving()).toBe(false);
    document.querySelector('.waits')?.remove();
    await Promise.resolve();
    jest.advanceTimersByTime(80);
    expect(isLeaving()).toBe(true);
  });

  it('with one waiting part replaced by another, stays', async () => {
    start({ holdWhile: '.waits' }, '<i class="waits"></i>');

    document.querySelector('.waits')?.remove();
    await Promise.resolve();
    document.querySelector('main')?.insertAdjacentHTML('beforeend', '<i class="waits"></i>');
    jest.advanceTimersByTime(500);

    expect(isLeaving()).toBe(false);
  });

  it('with an app that waits for ever, leaves after the longest time', () => {
    start({ holdWhile: '.waits', maxHoldMs: 3000 }, '<i class="waits"></i>');

    jest.advanceTimersByTime(3020);

    expect(isLeaving()).toBe(true);
  });
});
