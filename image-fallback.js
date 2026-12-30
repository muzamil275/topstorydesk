(function () {
  'use strict';

  const FALLBACK_IMAGE = '/news-images/fallback.svg';
  const ERROR_LISTENER = 'data-topstorydesk-image-error-listener';
  const FALLBACK_MARKER = 'data-fallback-applied';

  function isFallbackUrl(value) {
    const url = String(value || '').trim();
    return url === FALLBACK_IMAGE || url.endsWith('/news-images/fallback.svg');
  }

  function hasPendingLazySource(image) {
    return image.hasAttribute('data-src') ||
      image.hasAttribute('data-lazy-src') ||
      image.hasAttribute('data-original');
  }

  function removeResponsiveSources(image) {
    image.removeAttribute('srcset');
    image.removeAttribute('sizes');

    const picture = image.closest('picture');
    if (!picture) return;

    picture.querySelectorAll('source').forEach(source => {
      source.removeAttribute('srcset');
      source.removeAttribute('sizes');
    });
  }

  function replaceBrokenImage(image) {
    if (!(image instanceof HTMLImageElement)) return;
    if (image.dataset.fallbackApplied === 'true') return;

    const current = image.getAttribute('src') || '';
    if (isFallbackUrl(current)) {
      image.dataset.fallbackApplied = 'true';
      return;
    }

    image.dataset.fallbackApplied = 'true';
    removeResponsiveSources(image);

    // Prevent a lazy-loading helper from restoring the same broken URL.
    image.removeAttribute('data-src');
    image.removeAttribute('data-lazy-src');
    image.removeAttribute('data-original');

    if (!String(image.getAttribute('alt') || '').trim()) {
      image.setAttribute('alt', 'TopStoryDesk news image');
    }

    image.setAttribute('src', FALLBACK_IMAGE);
  }

  function imageHasResponsiveSource(image) {
    if (String(image.getAttribute('srcset') || '').trim()) return true;
    const picture = image.closest('picture');
    return Boolean(picture && picture.querySelector('source[srcset]'));
  }

  function inspectImage(image) {
    if (!(image instanceof HTMLImageElement)) return;

    const current = image.getAttribute('src') || '';
    if (image.dataset.fallbackApplied === 'true' && !isFallbackUrl(current)) {
      delete image.dataset.fallbackApplied;
    }

    if (image.dataset[ERROR_LISTENER] !== 'true') {
      image.dataset[ERROR_LISTENER] = 'true';
      image.addEventListener('error', () => replaceBrokenImage(image));
    }

    if (isFallbackUrl(current)) return;

    // A missing src should not leave an empty image box. Preserve images that
    // are intentionally waiting for a lazy loader or a <picture> source.
    if (!current.trim() && !hasPendingLazySource(image) && !imageHasResponsiveSource(image)) {
      replaceBrokenImage(image);
      return;
    }

    if (image.complete && image.naturalWidth === 0 && current.trim()) {
      replaceBrokenImage(image);
    }
  }

  function inspectTree(root) {
    if (!(root instanceof Element) && !(root instanceof Document)) return;

    if (root instanceof HTMLImageElement) inspectImage(root);
    root.querySelectorAll?.('img').forEach(inspectImage);

    if (root instanceof HTMLSourceElement && root.parentElement?.tagName === 'PICTURE') {
      const image = root.parentElement.querySelector('img');
      if (image) inspectImage(image);
    }
  }

  function start() {
    inspectTree(document);

    document.addEventListener('error', event => {
      if (event.target instanceof HTMLImageElement) {
        replaceBrokenImage(event.target);
      }
    }, true);

    const observer = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === 'attributes') {
          if (record.target instanceof HTMLImageElement) {
            inspectImage(record.target);
          } else if (record.target instanceof HTMLSourceElement) {
            const image = record.target.parentElement?.querySelector('img');
            if (image) inspectImage(image);
          }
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
      attributeFilter: ['src', 'srcset', 'data-src', 'data-lazy-src', 'data-original']
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();
