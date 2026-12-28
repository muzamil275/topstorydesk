'use strict';

(() => {
  const adjustedElements = new Map();
  let scheduled = false;

  function isUrduDocument() {
    const language = String(document.documentElement.lang || '').toLowerCase();
    return language === 'ur' || language.startsWith('ur-') ||
      document.documentElement.dir === 'rtl';
  }

  function hasDirectText(element) {
    return Array.from(element.childNodes).some((node) =>
      node.nodeType === Node.TEXT_NODE && node.nodeValue.trim().length > 0
    );
  }

  function rememberAndAdjust(element, cssValue) {
    if (adjustedElements.has(element)) {
      return;
    }

    adjustedElements.set(element, {
      value: element.style.getPropertyValue('font-size'),
      priority: element.style.getPropertyPriority('font-size')
    });

    element.style.setProperty('font-size', cssValue, 'important');
  }

  function restoreOriginalFontSizes() {
    adjustedElements.forEach((original, element) => {
      if (!element || !element.style) {
        return;
      }

      if (original.value) {
        element.style.setProperty('font-size', original.value, original.priority);
      } else {
        element.style.removeProperty('font-size');
      }
    });

    adjustedElements.clear();
  }

  function applyUrduFontReduction() {
    if (!document.body) {
      return;
    }

    if (!isUrduDocument()) {
      restoreOriginalFontSizes();
      return;
    }

    const rootSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
    const candidates = [];

    document.body.querySelectorAll('*').forEach((element) => {
      if (!hasDirectText(element)) {
        return;
      }

      if (element.closest('script,style,noscript,code,pre')) {
        return;
      }

      const ownSize = Number.parseFloat(getComputedStyle(element).fontSize);
      const parentSize = element.parentElement
        ? Number.parseFloat(getComputedStyle(element.parentElement).fontSize)
        : rootSize;

      if (Number.isFinite(ownSize) && Number.isFinite(parentSize) &&
          Math.abs(ownSize - parentSize) > 0.5) {
        const offset = ownSize - parentSize - 2;
        candidates.push({ element, offset });
      }
    });

    rememberAndAdjust(document.body, 'calc(1rem - 2px)');

    const candidateElements = new Set(candidates.map(({ element }) => element));

    candidates.forEach(({ element, offset }) => {
      const parent = element.parentElement;
      const grandparent = parent && parent.parentElement;
      const parentSize = parent
        ? Number.parseFloat(getComputedStyle(parent).fontSize)
        : rootSize;
      const grandparentSize = grandparent
        ? Number.parseFloat(getComputedStyle(grandparent).fontSize)
        : rootSize;
      const parentWillReduce = parent === document.body ||
        candidateElements.has(parent) ||
        (Number.isFinite(parentSize) && Number.isFinite(grandparentSize) &&
          Math.abs(parentSize - grandparentSize) <= 0.5);
      const adjustedOffset = offset - (parentWillReduce ? 0 : 2);

      rememberAndAdjust(
        element,
        'calc(1em + ' + adjustedOffset.toFixed(2) + 'px)'
      );
    });
  }

  function scheduleAdjustment() {
    if (scheduled) {
      return;
    }

    scheduled = true;
    window.requestAnimationFrame(() => {
      scheduled = false;
      applyUrduFontReduction();
    });
  }

  const observer = new MutationObserver((records) => {
    const languageChanged = records.some((record) =>
      record.type === 'attributes' &&
      record.target === document.documentElement &&
      (record.attributeName === 'lang' || record.attributeName === 'dir')
    );

    if (languageChanged || records.some((record) => record.type === 'childList')) {
      scheduleAdjustment();
    }
  });

  function start() {
    scheduleAdjustment();

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['lang', 'dir'],
      childList: true,
      subtree: true
    });

    window.addEventListener('resize', () => {
      restoreOriginalFontSizes();
      scheduleAdjustment();
    }, { passive: true });

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(scheduleAdjustment);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();
