import { splashCss, splashInner, splashScript, startupLinks, type SplashConfig } from './splash';
import { STARTUP_DEVICES } from './startupDevices';

const config: SplashConfig = {
  background: '#102030',
  page: '#fafafa',
  markSvg: '<svg id="mark"></svg>',
  ring: { onBackground: '#ffffff', onPage: '#102030' },
};
const INSTALLED = '(display-mode:standalone)';
const mediaRule = (css: string, start: string): string => css.split('\n').find((line) => line.startsWith(`@media ${start}`)) ?? '';

describe('splashCss', () => {
  it('with an installed app, fills the screen in the icon colour, and in a browser tab a tile on the page colour', () => {
    const css = splashCss(config);

    expect(css).toContain('.pwa-splash-page,.pwa-splash-ground{position:absolute;inset:0;background:#fafafa}');
    expect(css).toContain('.pwa-splash-ground{background:#102030;clip-path:inset(calc(50% - 48px)');
    expect(mediaRule(css, `${INSTALLED},`)).toContain('.pwa-splash-ground{clip-path:inset(0px round 0px)}');
  });

  it('with reduced motion, keeps a short fade under a page rule that turns all motion off', () => {
    expect(mediaRule(splashCss(config), '(prefers-reduced-motion:reduce)')).toContain('transition:opacity 120ms ease-out!important');
  });

  it('with a logo to travel to, hides only that one while the mark is on its way', () => {
    expect(splashCss({ ...config, travel: { logo: '.logo' } })).toContain('[data-splash-travels] :is(.logo){opacity:0!important}');
  });
});

describe('splashInner', () => {
  it('puts the mark in the page itself, without a request', () => {
    expect(splashInner(config)).toContain('<svg id="mark"></svg>');
    expect(splashInner(config)).not.toContain('src=');
    expect(splashInner(config)).toContain('<noscript><style>#pwa-splash{display:none}</style></noscript>');
  });
});

describe('splashScript', () => {
  it('with a selector that holds a tag, cannot close the script element', () => {
    expect(splashScript({ ...config, holdWhile: '</script>' })).not.toContain('</script>');
  });
});

describe('startupLinks', () => {
  it('names one image for each screen, each with its own media query', () => {
    const links = startupLinks('/icons');

    expect(new Set(links.map(({ media }) => media)).size).toBe(STARTUP_DEVICES.length);
    expect(links[2]).toEqual({
      href: '/icons/startup-390x844@3x.png',
      media: '(device-width:390px) and (device-height:844px) and (-webkit-device-pixel-ratio:3) and (orientation:portrait)',
    });
  });
});
