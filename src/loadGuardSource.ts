const RELOAD_RECORD_KEY = 'ui.chunkReload.attemptedAt';
const RELOAD_COOLDOWN_MS = 60_000;
const BLANK_CHECK_MS = 1_000;
const BLANK_CHECKS_BEFORE_RECOVERY = 3;

const RECOVERY_SOURCE = `
  const reloadOnce = function () {
    try {
      const last = Number(sessionStorage.getItem(RECORD_KEY));
      const now = Date.now();
      if (last > 0 && now - last < COOLDOWN_MS) return false;
      sessionStorage.setItem(RECORD_KEY, String(now));
      if (sessionStorage.getItem(RECORD_KEY) !== String(now)) return false;
    } catch (_e) {
      return false;
    }
    location.reload();
    return true;
  };
  const recover = function () {
    if (recovering) return;
    recovering = true;
    if (reloadOnce()) return;
    if (document.body) showMessage();
    else document.addEventListener('DOMContentLoaded', showMessage);
  };
`;

const MESSAGE_SOURCE = `
  const styled = function (tag, css, text) {
    const node = document.createElement(tag);
    node.style.cssText = css;
    if (text) node.textContent = text;
    return node;
  };
  const currentLook = function () {
    const dark = C.darkLook && C.darkSelector && document.documentElement.matches(C.darkSelector);
    return dark ? C.darkLook : C.look;
  };
  const productMark = function (look) {
    const name = styled('div', 'font-weight:600;font-size:20px;line-height:28px', C.productName);
    if (!look.logoUrl) return name;
    const logo = styled('img', 'display:block;max-width:200px;max-height:64px');
    logo.alt = C.productName;
    logo.onerror = function () { logo.replaceWith(name); };
    logo.src = look.logoUrl;
    return logo;
  };
  const showMessage = function () {
    const look = currentLook();
    const colors = look.colors;
    const page = styled('div', 'position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;'
      + 'justify-content:center;box-sizing:border-box;padding:24px;overflow:auto');
    page.style.background = colors.page;
    page.style.color = colors.text;
    page.style.fontFamily = C.fontFamily;
    page.id = 'load-guard';
    const content = styled('div', 'display:flex;flex-direction:column;align-items:center;gap:24px;'
      + 'width:100%;max-width:440px;text-align:center');
    const message = styled('p', 'margin:0;font-size:18px;line-height:28px', C.message);
    message.setAttribute('role', 'alert');
    const button = styled('button', 'min-height:48px;min-width:160px;padding:12px 24px;border:0;'
      + 'border-radius:8px;font:inherit;font-weight:600;cursor:pointer', C.reloadLabel);
    button.type = 'button';
    button.style.background = colors.button;
    button.style.color = colors.buttonText;
    button.onclick = function () {
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      location.reload();
    };
    content.append(productMark(look), message, button);
    page.append(content);
    const root = document.querySelector(C.appRootSelector);
    if (root) root.inert = true;
    document.body.append(page);
    button.focus();
  };
`;

const DETECTION_SOURCE = `
  const isChunk = function (script) { return script.src.indexOf(location.origin + C.chunkPath) === 0; };
  const appIsBlank = function () {
    const root = document.querySelector(C.appRootSelector);
    return !root || root.innerText.trim() === '';
  };
  const chunksAreLoading = function () {
    return Array.from(document.scripts).some(function (script) { return script.async && isChunk(script); });
  };
  const recoverIfBlank = function () {
    if (watching) return;
    watching = true;
    let blankChecks = 0;
    const timer = setInterval(function () {
      if (chunksAreLoading()) { blankChecks = 0; return; }
      blankChecks = appIsBlank() ? blankChecks + 1 : 0;
      if (blankChecks > 0 && blankChecks < BLANK_CHECKS) return;
      clearInterval(timer);
      watching = false;
      if (blankChecks > 0) recover();
    }, BLANK_CHECK_MS);
  };
  addEventListener('error', function (event) {
    const script = event.target;
    if (!script || script.tagName !== 'SCRIPT' || !isChunk(script)) return;
    if (script.async) recoverIfBlank();
    else recover();
  }, true);
`;

/** The guard as plain browser code around an already escaped JSON config. */
export function loadGuardSource(configJson: string): string {
  return `(function () {
  const C = ${configJson};
  const RECORD_KEY = '${RELOAD_RECORD_KEY}';
  const COOLDOWN_MS = ${RELOAD_COOLDOWN_MS};
  const BLANK_CHECK_MS = ${BLANK_CHECK_MS};
  const BLANK_CHECKS = ${BLANK_CHECKS_BEFORE_RECOVERY};
  let recovering = false;
  let watching = false;
${MESSAGE_SOURCE}${RECOVERY_SOURCE}${DETECTION_SOURCE}})();`;
}
