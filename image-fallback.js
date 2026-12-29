(function () {
  'use strict';

  const FALLBACK_IMAGE = '/news-images/fallback.svg';

  function replaceBrokenImage(image) {
    if (!(image instanceof HTMLImageElement) || image.dataset.fallbackApplied === 'true') return;
    const current = image.getAttribute('src') || '';
    if (!current || current === FALLBACK_IMAGE || current.endsWith('/news-images/fallback.svg')) return;

    image.dataset.fallbackApplied = 'true';
    image.setAttribute('src', FALLBACK_IMAGE);
    image.setAttribute('alt', image.getAttribute('alt') || 'TopStoryDesk news image');
    image.removeAttribute('srcset');
    image.removeAttribute('sizes');
  }

  function inspectImage(image) {
    if (!(image instanceof HTMLImageElement)) return;
    image.addEventListener('error', () => replaceBrokenImage(image), { once: true });
    if (image.complete && image.naturalWidth === 0) replaceBrokenImage(image);
  }

  function inspectTree(root) {
    if (!(root instanceof Element) && !(root instanceof Document)) return;
    if (root instanceof HTMLImageElement) inspectImage(root);
    root.querySelectorAll?.('img').forEach(inspectImage);
  }

  function start() {
    inspectTree(document);
    document.addEventListener('error', event => {
      if (event.target instanceof HTMLImageElement) replaceBrokenImage(event.target);
    }, true);

    const observer = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === 'attributes' && record.target instanceof HTMLImageElement) {
          inspectImage(record.target);
        }
        for (const node of record.addedNodes || []) {
          if (node instanceof Element) inspectTree(node);
        }
      }
    });

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['src', 'srcset']
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();