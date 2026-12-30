/** @jest-environment jsdom */
import { splashScript, type SplashConfig } from './splash';

const config: SplashConfig = { background: '#102030', page: '#fafafa', markSvg: '', ring: { onBackground: '#ffffff', onPage: '#102030' } };
const splash = (): HTMLElement => document.getElementById('pwa-splash') as HTMLElement;
const isLeaving = (): boolean => splash().hasAttribute('data-leaving');

function start(over: Partial<SplashConfig>, body = '', prepare = (): void => undefined): void {
  document.body.innerHTML = `<div id="pwa-splash"></div><main>${body}</main>`;
  prepare();
  const listen = jest.spyOn(document, 'addEventListener').mockImplementation(() => undefined);
  window.eval(splashScript({ ...config, ...over }));
  const [name, ready] = listen.mock.calls.find(([event]) => event === 'DOMContentLoaded') as [string, () => void];
  listen.mockRestore();
  expect(name).toBe('DOMContentLoaded');
  ready();
}

type Frames = Array<Record<string, string | number>>;
interface Moved { on: string; frames: Frames[]; }

/** Gives elements a place and records what is animated, as jsdom draws nothing. */
function draw(places: Record<string, [number, number, number, number]>): Moved[] {
  const moved: Moved[] = [];
  jest.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function box(this: Element) {
    const [left, top, width, height] = places[this.getAttribute('class') ?? this.tagName.toLowerCase()] ?? [0, 0, 0, 0];
    return { left, top, width, height, right: left + width, bottom: top + height } as DOMRect;
  });
  Element.prototype.animate = function animate(this: Element, frames: Frames) {
    const one: Moved = { on: this.getAttribute('class') ?? this.tagName, frames: [frames] };
    moved.push(one);
    return { effect: { setKeyframes: (next: Frames) => one.frames.push(next) } } as unknown as Animation;
  } as unknown as typeof Element.prototype.animate;
  return moved;
}
const LOGO = '<header class="bar" style="background-color:rgb(16, 32, 48)"><i class="logo"></i></header>';
const withMark = (reduced = false): void => {
  splash().innerHTML = '<div class="pwa-splash-ground" style="background-color:rgb(16, 32, 48)"></div><div class="pwa-splash-icon"><svg class="mark"></svg></div>';
  Object.defineProperty(splash(), 'clientWidth', { value: 360 });
  Object.defineProperty(splash(), 'clientHeight', { value: 640 });
  window.matchMedia = ((query: string) => ({ matches: query.includes('reduced') ? reduced : true })) as unknown as typeof window.matchMedia;
};
const isGone = (): boolean => splash().style.display === 'none';

describe('splashScript with a logo to travel to', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.advanceTimersByTime(5000);
    jest.useRealTimers();
    jest.restoreAllMocks();
    Reflect.deleteProperty(Element.prototype, 'animate');
  });
  const PLACES: Record<string, [number, number, number, number]> = { mark: [124, 264, 112, 112], logo: [24, 20, 28, 28], bar: [0, 0, 360, 91] };

  it('ends at the centre and the size of the logo, the ground at the bar around it', () => {
    const moved = draw(PLACES);
    start({ travel: { logo: '.logo' } }, LOGO, withMark);

    jest.advanceTimersByTime(16);

    expect(moved[0]?.frames[0]?.at(-1)).toEqual({ transform: 'translate(-142px,-286px) scale(0.25)' });
    expect(moved[1]?.frames[0]?.at(-1)).toEqual({ clipPath: `inset(0px ${innerWidth - 360}px ${innerHeight - 91}px 0px round 0px)` });
    expect(document.documentElement.hasAttribute('data-splash-travels')).toBe(true);
    jest.advanceTimersByTime(570);
    expect(isGone()).toBe(true);
    expect(document.documentElement.hasAttribute('data-splash-travels')).toBe(false);
  });

  it('with a logo larger than the mark, draws the mark at that size from the start, so that it stays sharp', () => {
    const moved = draw({ ...PLACES, logo: [24, 20, 224, 224] });
    start({ travel: { logo: '.logo' } }, LOGO, withMark);

    jest.advanceTimersByTime(16);

    expect(document.querySelector<SVGElement>('.mark')?.style.width).toBe('224px');
    expect(document.querySelector<SVGElement>('.mark')?.style.margin).toBe('-56px');
    expect(moved[0]?.frames[0]?.[0]).toEqual({ transform: 'translate(0px,0px) scale(0.5)' });
    expect(moved[0]?.frames[0]?.at(-1)).toEqual({ transform: 'translate(-44px,-188px) scale(1)' });
  });

  it('with an opening not seen yet, plays it to its end and then travels', () => {
    const moved = draw(PLACES);
    start({ travel: { logo: '.logo' }, opening: { css: '', className: 'opens', durationMs: 420 } }, LOGO, withMark);
    const isOpen = (): boolean => document.querySelector('.pwa-splash-icon')?.classList.contains('opens') === true;

    jest.advanceTimersByTime(300);
    expect([isOpen(), moved.length]).toEqual([true, 0]);
    jest.advanceTimersByTime(200);
    expect(isOpen()).toBe(false);
    expect(moved.length).toBeGreaterThan(0);
  });

  it('with an opening seen while the page was waiting, travels at once', async () => {
    const moved = draw(PLACES);
    start({ holdWhile: '.waits', travel: { logo: '.logo' }, opening: { css: '', className: 'opens', durationMs: 420 } }, `${LOGO}<b class="waits"></b>`, withMark);
    jest.advanceTimersByTime(1000);
    expect(moved).toEqual([]);

    document.querySelector('.waits')?.remove();
    await Promise.resolve();
    jest.advanceTimersByTime(20);

    expect(moved.length).toBeGreaterThan(0);
  });

  it('with a mark of one part, whose opening takes no time, travels at once', () => {
    const moved = draw(PLACES);
    start({ travel: { logo: '.logo' }, opening: { css: '', className: 'opens', durationMs: 0 } }, LOGO, withMark);

    jest.advanceTimersByTime(20);

    expect(moved.length).toBeGreaterThan(0);
  });

  it('with the logo in another place on the way, aims again', () => {
    const places = { ...PLACES };
    const moved = draw(places);
    start({ travel: { logo: '.logo' } }, LOGO, withMark);
    jest.advanceTimersByTime(32);

    places.logo = [300, 20, 28, 28];
    jest.advanceTimersByTime(32);

    expect(moved[0]?.frames.at(-1)?.at(-1)).toEqual({ transform: 'translate(134px,-286px) scale(0.25)' });
  });

  it('with the logo gone on the way, shows the page', () => {
    draw(PLACES);
    start({ travel: { logo: '.logo' } }, LOGO, withMark);
    jest.advanceTimersByTime(32);

    document.querySelector('.logo')?.remove();
    jest.advanceTimersByTime(32);

    expect(isGone()).toBe(true);
  });

  it('with the page back from the browser history during the opening, keeps the logo in sight', () => {
    const moved = draw(PLACES);
    start({ travel: { logo: '.logo' }, opening: { css: '', className: 'opens', durationMs: 420 } }, LOGO, withMark);
    jest.advanceTimersByTime(100);

    window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
    jest.advanceTimersByTime(1500);

    expect(isGone()).toBe(true);
    expect(moved).toEqual([]);
    expect(document.documentElement.hasAttribute('data-splash-travels')).toBe(false);
  });

  it('with the page back from the browser history during the opening and no logo, starts no fade', () => {
    draw(PLACES);
    start({ opening: { css: '', className: 'opens', durationMs: 420 } }, '', withMark);
    jest.advanceTimersByTime(100);

    window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
    jest.advanceTimersByTime(1500);

    expect(isLeaving()).toBe(false);
  });

  it('with a browser that fails to start the travel, shows the page and reports why', () => {
    draw(PLACES);
    const failure = new Error('no such effect');
    const report = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    Element.prototype.animate = () => { throw failure; };
    start({ travel: { logo: '.logo' } }, LOGO, withMark);

    jest.advanceTimersByTime(16);

    expect(isGone()).toBe(true);
    expect(document.documentElement.hasAttribute('data-splash-travels')).toBe(false);
    expect(report).toHaveBeenCalledWith(failure);
  });

  it.each([
    ['no logo on screen', '', false],
    ['reduced motion', LOGO, true],
  ])('with %s, fades and moves nothing', (_name, body, reduced) => {
    const moved = draw(PLACES);
    start({ travel: { logo: '.logo' } }, body, () => withMark(reduced));

    jest.advanceTimersByTime(16);
    expect(isLeaving()).toBe(true);
    expect(moved).toEqual([]);
    jest.advanceTimersByTime(200);
    expect(isGone()).toBe(true);
  });
});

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
