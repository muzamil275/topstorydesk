(function () {
  'use strict';

  const STORAGE_THEME = 'topstorydesk-theme';
  const STORAGE_SIZE = 'topstorydesk-reader-size';
  const STORAGE_CONSENT = 'ts-analytics-consent';
  const MIN_SIZE = 16;
  const MAX_SIZE = 24;
  const STEP = 2;

  function readStorage(key, fallback) {
    try {
      return localStorage.getItem(key) || fallback;
    } catch {
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }

  function isUrdu() {
    return String(document.documentElement.lang || '').toLowerCase().startsWith('ur') ||
      location.pathname.startsWith('/ur/');
  }

  function word(en, ur) {
    return isUrdu() ? ur : en;
  }

  function applyTheme(theme) {
    const dark = theme === 'dark';
    document.documentElement.classList.toggle('ts-dark-mode', dark);
    document.body?.classList.toggle('ts-dark-mode', dark);
    const button = document.querySelector('[data-ts-theme-toggle]');
    if (button) {
      button.textContent = dark ? word('Light mode', 'لائٹ موڈ') : word('Dark mode', 'ڈارک موڈ');
      button.setAttribute('aria-pressed', String(dark));
    }
  }

  function applyFontSize(size) {
    const next = Math.max(MIN_SIZE, Math.min(MAX_SIZE, Number(size) || 18));\n    document.documentElement.classList.add('ts-reader-font-adjust');
    document.documentElement.style.setProperty('--ts-reader-font-size', next + 'px');
    document.documentElement.dataset.tsReaderFontSize = String(next);
    const decrease = document.querySelector('[data-ts-font-down]');
    const increase = document.querySelector('[data-ts-font-up]');
    if (decrease) decrease.disabled = next <= MIN_SIZE;
    if (increase) increase.disabled = next >= MAX_SIZE;
  }

  function makeButton(label, attribute, title) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ts-reader-preference-button';
    button.textContent = label;
    button.setAttribute(attribute, 'true');
    button.setAttribute('aria-label', title);
    return button;
  }

  function installControls() {
    let mount = document.querySelector('[data-ts-reader-preferences]');
    if (!mount) {
      mount = document.createElement('div');
      mount.className = 'ts-reader-preferences';
      mount.dataset.tsReaderPreferences = 'true';
      const headerTools = document.querySelector('.header-tools');
      const siteHeader = document.querySelector('.site-header');
      const brand = document.querySelector('main > .brand');
      if (headerTools) headerTools.prepend(mount);
      else if (brand) brand.insertAdjacentElement('afterend', mount);
      else if (siteHeader) siteHeader.appendChild(mount);
      else return;
    }

    if (mount.dataset.initialized === 'true') return;
    mount.dataset.initialized = 'true';
    mount.setAttribute('aria-label', word('Reading preferences', 'مطالعے کی ترتیبات'));

    const decrease = makeButton('A−', 'data-ts-font-down', word('Decrease reading font size', 'مطالعے کا فونٹ چھوٹا کریں'));
    const increase = makeButton('A+', 'data-ts-font-up', word('Increase reading font size', 'مطالعے کا فونٹ بڑا کریں'));
    const theme = makeButton('', 'data-ts-theme-toggle', word('Switch colour theme', 'تھیم تبدیل کریں'));

    decrease.addEventListener('click', () => {
      const current = Number(document.documentElement.dataset.tsReaderFontSize) || 18;
      const next = Math.max(MIN_SIZE, current - STEP);
      applyFontSize(next);
      writeStorage(STORAGE_SIZE, String(next));
    });

    increase.addEventListener('click', () => {
      const current = Number(document.documentElement.dataset.tsReaderFontSize) || 18;
      const next = Math.min(MAX_SIZE, current + STEP);
      applyFontSize(next);
      writeStorage(STORAGE_SIZE, String(next));
    });

    theme.addEventListener('click', () => {
      const next = document.documentElement.classList.contains('ts-dark-mode') ? 'light' : 'dark';
      writeStorage(STORAGE_THEME, next);
      applyTheme(next);
    });

    mount.append(decrease, increase, theme);
    applyFontSize(readStorage(STORAGE_SIZE, '18'));
    applyTheme(readStorage(STORAGE_THEME, 'light'));
  }

  function createConsentNotice() {
    if (readStorage(STORAGE_CONSENT, '') === 'accepted' ||
        readStorage(STORAGE_CONSENT, '') === 'declined' ||
        document.querySelector('[data-ts-consent-banner]')) return;

    const banner = document.createElement('section');
    banner.className = 'ts-consent-banner';
    banner.dataset.tsConsentBanner = 'true';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-label', word('Privacy preferences', 'رازداری کی ترتیبات'));

    const message = document.createElement('p');
    message.textContent = word(
      'TopStoryDesk uses privacy-conscious, aggregated reading analytics to understand language and category readership. Choose whether to allow this measurement.',
      'TopStoryDesk زبان اور خبروں کے شعبوں کی مجموعی کارکردگی سمجھنے کے لیے محدود مطالعہ جاتی اعداد و شمار استعمال کرتا ہے۔ آپ اس کی اجازت دینے یا نہ دینے کا انتخاب کر سکتے ہیں۔'
    );

    const actions = document.createElement('div');
    actions.className = 'ts-consent-actions';

    const accept = document.createElement('button');
    accept.type = 'button';
    accept.className = 'ts-consent-accept';
    accept.textContent = word('Allow analytics', 'اعداد و شمار کی اجازت دیں');

    const decline = document.createElement('button');
    decline.type = 'button';
    decline.className = 'ts-consent-decline';
    decline.textContent = word('Decline', 'اجازت نہ دیں');

    function close(value) {
      writeStorage(STORAGE_CONSENT, value);
      banner.remove();
    }

    accept.addEventListener('click', () => close('accepted'));
    decline.addEventListener('click', () => close('declined'));
    actions.append(accept, decline);
    banner.append(message, actions);
    document.body.appendChild(banner);
  }

  function initialize() {
    installControls();
    createConsentNotice();

    document.addEventListener('pnw:language-changed', () => {
      const controls = document.querySelector('[data-ts-reader-preferences]');
      if (controls) {
        controls.dataset.initialized = 'false';
        controls.replaceChildren();
        installControls();
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize, { once: true });
  } else {
    initialize();
  }
})();