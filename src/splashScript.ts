import { FADE_MS, INSTALLED_QUERY, LANDED_FADE_MS, SPLASH_ID, TRAVEL_MARK, type SplashConfig } from './splashConfig';

const SMOOTH_FRAME_MS = 40;
const DEFAULT_MAX_HOLD_MS = 4000;
const DEFAULT_TRAVEL = { durationMs: 450, easing: 'cubic-bezier(0.4,0,0.2,1)', path: 'straight' };

const FIND_LOGO = `
  function logo() {
    return Array.prototype.find.call(document.querySelectorAll(travel.logo), function (one) {
      var box = one.getBoundingClientRect();
      return box.width > 0 && box.height > 0 && box.right > 0 && box.bottom > 0 && box.left < innerWidth && box.top < innerHeight;
    });
  }
  function groundOf(one, colour) {
    var found;
    for (var at = one.parentElement; at; at = at.parentElement) {
      var own = getComputedStyle(at).backgroundColor;
      if (own === colour) found = at;
      else if (own !== 'transparent' && own !== 'rgba(0, 0, 0, 0)') break;
    }
    return found;
  }
  function inset(box, corner) {
    return 'inset(' + [box.top, innerWidth - box.right, innerHeight - box.bottom, box.left].map(function (side) { return Math.max(side, 0) + 'px'; }).join(' ') + ' round ' + corner + 'px)';
  }
`;

const TRAVEL = `
  function go() {
    if (over) return;
    try { fly(); } catch (error) { end(); console.error(error); }
  }
  function fly() {
    var mark = splash.querySelector('.pwa-splash-icon svg'), ground = splash.querySelector('.pwa-splash-ground');
    var full = is('${INSTALLED_QUERY}'), from = mark.getBoundingClientRect(), look = getComputedStyle(ground);
    var start = look.clipPath, colour = look.backgroundColor, aimedAt = '', drawn = 0, moving, closing;
    function aim() {
      var target = logo();
      if (!target) return false;
      var box = target.getBoundingClientRect(), blue = full ? groundOf(target, colour) : target;
      var place = blue && blue.getBoundingClientRect(), key = [box.left, box.top, box.width, place && place.right, place && place.bottom, innerWidth, innerHeight].join();
      if (key === aimedAt) return true;
      aimedAt = key;
      var x = box.left + box.width / 2 - splash.clientWidth / 2, y = box.top + box.height / 2 - splash.clientHeight / 2, steps = [];
      if (!drawn) { drawn = Math.max(from.width, box.width); mark.style.width = drawn + 'px'; mark.style.margin = (from.width - drawn) / 2 + 'px'; }
      var small = from.width / drawn, size = box.width / drawn;
      for (var at = 0; at <= 16; at += 1) {
        var t = at / 16, curve = travel.path === 'curve';
        steps.push({ transform: 'translate(' + x * (curve ? t * t : t) + 'px,' + y * (curve ? t * (2 - t) : t) + 'px) scale(' + (small + (size - small) * t) + ')' });
      }
      var closes = blue ? [{ clipPath: start }, { clipPath: inset(place, full ? 0 : box.width / 2) }] : [{ opacity: 1 }, { opacity: 0 }];
      if (moving) { moving.effect.setKeyframes(steps); closing.effect.setKeyframes(closes); return true; }
      var time = { duration: travel.durationMs, easing: travel.easing, fill: 'both' };
      moving = mark.animate(steps, time);
      closing = ground.animate(closes, time);
      if (blue) ground.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ${LANDED_FADE_MS}, delay: travel.durationMs, fill: 'forwards' });
      return true;
    }
    if (!aim()) { fade(); return; }
    page.setAttribute('${TRAVEL_MARK}', '');
    splash.setAttribute('data-travelling', '');
    setTimeout(end, travel.durationMs + ${LANDED_FADE_MS});
    (function follow() { if (!over) { if (aim()) requestAnimationFrame(follow); else end(); } })();
  }
`;

const OPENING = `
  function open() {
    var icon = splash.querySelector('.pwa-splash-icon'), run = opens = { from: performance.now(), frames: 0, over: false };
    icon.classList.remove(opening.className);
    icon.getBoundingClientRect();
    icon.classList.add(opening.className);
    (function count() { if (run === opens && !run.over) { run.frames += 1; requestAnimationFrame(count); } })();
    setTimeout(function () {
      if (run !== opens) return;
      run.over = true;
      run.seen = run.frames * ${SMOOTH_FRAME_MS} >= opening.ms;
      icon.classList.remove(opening.className);
      if (next) next();
    }, opening.ms);
  }
  function whenOpened(then) {
    var isSeen = opens && (opens.over ? opens.seen : opens.frames * ${SMOOTH_FRAME_MS} >= performance.now() - opens.from);
    if (!opening || (isSeen && opens.over)) { then(); return; }
    next = then;
    if (!isSeen) open();
  }
`;

const LEAVE = `
  function is(query) { return !!window.matchMedia && matchMedia(query).matches; }
  function waits() { return hold !== '' && document.querySelector(hold) !== null; }
  function end() {
    if (over) return;
    over = true;
    splash.style.display = 'none';
    page.removeAttribute('${TRAVEL_MARK}');
  }
  function fade() {
    if (over) return;
    splash.setAttribute('data-leaving', '');
    setTimeout(end, ${FADE_MS});
  }
`;

const toScript = (value: unknown): string => JSON.stringify(value).replace(/</g, '\\u003c');

/** Takes the loading screen away once the app has run and nothing matches `holdWhile`. Put it last in the body; a content policy needs its hash. */
export function splashScript(config: SplashConfig): string {
  const travel = config.travel ? { ...DEFAULT_TRAVEL, ...config.travel } : null;
  const { className = '', durationMs = 0, times = 1 } = config.opening ?? {};
  const opening = durationMs * times > 0 ? { className, ms: durationMs * times } : null;
  return `
(function () {
  var splash = document.getElementById('${SPLASH_ID}'), page = document.documentElement;
  var hold = ${toScript(config.holdWhile ?? '')}, travel = ${toScript(travel)}, opening = ${toScript(opening)};
  var left = false, over = false, watch, opens, next;
  if (!splash) return;
${LEAVE}${FIND_LOGO}${TRAVEL}${OPENING}  function leave() {
    if (left) return;
    left = true;
    if (watch) watch.disconnect();
    if (!moves) fade(); else whenOpened(travel ? go : fade);
  }
  var moves = splash.animate && !is('(prefers-reduced-motion:reduce)');
  if (moves && opening) requestAnimationFrame(open);
  function look() { if (!waits()) requestAnimationFrame(function () { if (!waits()) leave(); }); }
  window.addEventListener('pageshow', function (event) { if (event.persisted) end(); });
  document.addEventListener('DOMContentLoaded', function () {
    look();
    watch = new MutationObserver(look);
    watch.observe(document.body, { childList: true, subtree: true });
    setTimeout(leave, ${config.maxHoldMs ?? DEFAULT_MAX_HOLD_MS});
  });
})();
`;
}
