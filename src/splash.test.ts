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
  it('with an installed app, takes the icon colour, and in a browser tab the page colour', () => {
    const css = splashCss(config);

    expect(css.split('\n')[0]).toContain('background:#fafafa');
    expect(mediaRule(css, `${INSTALLED},`)).toContain('#pwa-splash{background:#102030}');
  });

  it('with reduced motion, moves nothing for any way to leave', () => {
    for (const leave of ['fade', 'grow', 'slide'] as const) {
      const css = splashCss({ ...config, leave, slide: { top: '96px' } });

      expect(mediaRule(css, '(prefers-reduced-motion:reduce)')).toContain('transition:opacity 120ms ease-out!important');
      expect(mediaRule(css, '(prefers-reduced-motion:reduce)')).not.toContain('transform');
      expect(css.split('\n').filter((line) => /data-leaving\][^}]*transform/.test(line)).every((line) => line.includes('prefers-reduced-motion:no-preference'))).toBe(true);
    }
  });

  it('with grow, scales the icon while the ground fades', () => {
    expect(splashCss({ ...config, leave: 'grow' })).toContain('.pwa-splash-icon{transform:scale(1.18)');
  });

  it('with slide, keeps the bar at the top and the side on a wide window', () => {
    const css = splashCss({ ...config, leave: 'slide', slide: { top: '96px', wide: { minWidth: 900, left: '50%' } } });

    expect(css).toContain('translateY(calc(-100% + 96px))');
    expect(css).toContain('@media (min-width:900px){#pwa-splash[data-leaving]{transform:translateX(calc(-100% + 50%))}}');
  });

  it('with slide and no place to slide to, slides away as a whole', () => {
    expect(splashCss({ ...config, leave: 'slide' })).toContain('translateY(calc(-100% + 0px))');
  });
});

describe('splashInner', () => {
  it('puts the mark in the page itself, without a request', () => {
    expect(splashInner(config)).toContain('<svg id="mark"></svg>');
    expect(splashInner(config)).not.toContain('src=');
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
