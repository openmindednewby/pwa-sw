import { generateLoadGuard, type LoadGuardConfig } from './loadGuard';
import { loadGuardedPage } from './loadGuardHarness.testutil';

const MESSAGE = 'The page did not load completely';
const ENTRY = '/_expo/static/js/web/entry-abc.js';
const LATER_CHUNK = '/_expo/static/js/web/_layout-def.js';
const LONG_ENOUGH_TO_BE_SURE_MS = 10_000;
const COOLDOWN_MS = 60_000;

const config: LoadGuardConfig = {
  message: MESSAGE,
  reloadLabel: 'Reload',
  productName: 'Example',
  look: {
    logoUrl: '/logo.png',
    colors: { page: 'white', text: 'black', button: 'navy', buttonText: 'white' },
  },
  darkLook: { colors: { page: 'black', text: 'white', button: 'teal', buttonText: 'black' } },
  darkSelector: '[data-dark]',
};
const source = generateLoadGuard(config);

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('a script of the page that fails to load', () => {
  it('the first time, reloads once and shows nothing', () => {
    const page = loadGuardedPage(source);

    page.failScript(ENTRY, false);
    page.failScript(ENTRY, false);

    expect(page.reload).toHaveBeenCalledTimes(1);
    expect(page.body.children).toHaveLength(0);
  });

  it('again after the reload, shows the message instead of a second reload', () => {
    const storage = new Map<string, string>();
    loadGuardedPage(source, { storage }).failScript(ENTRY, false);
    const reloaded = loadGuardedPage(source, { storage });

    reloaded.failScript(ENTRY, false);

    expect(reloaded.reload).not.toHaveBeenCalled();
    expect(reloaded.body.find('p')?.textContent).toBe(MESSAGE);
    expect(reloaded.body.find('button')?.textContent).toBe('Reload');
  });

  it('more than a minute after the last reload, reloads once again', () => {
    const storage = new Map<string, string>();
    loadGuardedPage(source, { storage }).failScript(ENTRY, false);
    jest.advanceTimersByTime(COOLDOWN_MS);
    const later = loadGuardedPage(source, { storage });

    later.failScript(ENTRY, false);

    expect(later.reload).toHaveBeenCalledTimes(1);
  });

  it.each(['blocked', 'keeps nothing'] as const)('with storage that is %s, never reloads by itself', (storage) => {
    const page = loadGuardedPage(source, { storage });

    page.failScript(ENTRY, false);

    expect(page.reload).not.toHaveBeenCalled();
    expect(page.body.find('p')?.textContent).toBe(MESSAGE);
  });

  it('before the body is parsed, shows the message once it is', () => {
    const page = loadGuardedPage(source, { storage: 'blocked', bodyParsed: false });
    page.failScript(ENTRY, false);

    page.finishParsing();

    expect(page.body.find('p')?.textContent).toBe(MESSAGE);
  });
});

describe('a later chunk that fails to load', () => {
  it('with the page still blank, reloads once', () => {
    const page = loadGuardedPage(source);

    page.failScript(LATER_CHUNK, true);
    jest.advanceTimersByTime(LONG_ENOUGH_TO_BE_SURE_MS);

    expect(page.reload).toHaveBeenCalledTimes(1);
  });

  it('with the app on screen, leaves the failure to the app', () => {
    const page = loadGuardedPage(source, { rootText: 'Sign in' });

    page.failScript(LATER_CHUNK, true);
    jest.advanceTimersByTime(LONG_ENOUGH_TO_BE_SURE_MS);

    expect(page.reload).not.toHaveBeenCalled();
    expect(page.body.children).toHaveLength(0);
  });

  it('with another chunk still loading, waits for it', () => {
    const page = loadGuardedPage(source);
    page.scripts.push({ tagName: 'SCRIPT', src: 'https://app.test' + LATER_CHUNK, async: true });

    page.failScript(LATER_CHUNK, true);
    jest.advanceTimersByTime(LONG_ENOUGH_TO_BE_SURE_MS);

    expect(page.reload).not.toHaveBeenCalled();
  });
});

describe('a failure that is not a script of the app', () => {
  it.each(['/sw-register.js', '/analytics/script.js'])('%s, does nothing', (src) => {
    const page = loadGuardedPage(source);

    page.failScript(src, false);
    page.failImage();

    expect(page.reload).not.toHaveBeenCalled();
    expect(page.body.children).toHaveLength(0);
  });
});

describe('the message', () => {
  const shownMessage = (darkMode: boolean): ReturnType<typeof loadGuardedPage> => {
    const page = loadGuardedPage(source, { storage: 'blocked', darkMode });
    page.failScript(ENTRY, false);
    return page;
  };

  it('takes the screen behind it out of reach of the keyboard', () => {
    const page = shownMessage(false);

    expect(page.root.inert).toBe(true);
  });

  it('with the Reload button pressed, reloads the page', () => {
    const page = shownMessage(false);

    page.body.find('button')?.onclick?.();

    expect(page.reload).toHaveBeenCalledTimes(1);
    expect(page.body.find('button')?.disabled).toBe(true);
  });

  it('with a logo that does not load either, shows the product name', () => {
    const page = shownMessage(false);
    const logo = page.body.find('img');

    logo?.onerror?.();

    expect(logo?.replacedWith?.textContent).toBe('Example');
  });

  it.each([
    [false, 'white'],
    [true, 'black'],
  ])('with dark mode %s, uses the %s page colour', (darkMode, colour) => {
    const page = shownMessage(darkMode);

    expect(page.body.children[0]?.style.background).toBe(colour);
  });
});

describe('generateLoadGuard', () => {
  it('with a closing script tag in a text, keeps it out of the HTML', () => {
    const guarded = generateLoadGuard({ ...config, message: '</script><b>' });

    expect(guarded).not.toContain('</script>');
  });

  it.each(['message', 'reloadLabel'] as const)('with an empty %s, throws', (field) => {
    expect(() => generateLoadGuard({ ...config, [field]: ' ' })).toThrow('must not be empty');
  });
});
