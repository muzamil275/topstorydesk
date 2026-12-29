'use strict';

(() => {
  const SITE_ORIGIN = 'https://topstorydesk.tech';
  const SOCIAL_IMAGE_URL = 'https://wsrv.nl/?url=https%3A%2F%2Ftopstorydesk.tech%2Fog-image.svg%3Fv%3D20261228-jpeg&w=1200&h=630&output=jpg&q=82';

  const CATEGORY_LABELS = Object.freeze({
    pakistan: { en: 'Pakistan', ur: 'پاکستان' },
    world: { en: 'World', ur: 'دنیا' },
    business: { en: 'Business', ur: 'کاروبار' },
    economy: { en: 'Economy', ur: 'معیشت' },
    technology: { en: 'Technology', ur: 'ٹیکنالوجی' },
    sports: { en: 'Sports', ur: 'کھیل' },
    explainers: { en: 'Explainers', ur: 'وضاحتی مضامین' },
    factcheck: { en: 'Fact Check', ur: 'حقائق کی جانچ' },
    archive: { en: 'News Archive', ur: 'خبروں کا مکمل ریکارڈ' }
  });

  function normalizePathname(pathname) {
    const path = String(pathname || '/');

    if (path === '/ur' || path === '/ur/') {
      return '/ur/';
    }

    if (path.length > 1) {
      return path.replace(/\/+$/, '');
    }

    return '/';
  }

  function resolveSeoRoute(pathname) {
    const normalizedPath = normalizePathname(pathname);
    const isUrdu = normalizedPath === '/ur/' || normalizedPath.startsWith('/ur/');

    if (normalizedPath === '/' || normalizedPath === '/ur/') {
      return {
        language: isUrdu ? 'ur' : 'en',
        category: null,
        englishPath: '/',
        urduPath: '/ur/'
      };
    }

    const categoryMatch = normalizedPath.match(
      /^\/(?:ur\/)?category\/([a-z-]+)$/
    );

    if (!categoryMatch) {
      return null;
    }

    const category = categoryMatch[1];

    if (!Object.prototype.hasOwnProperty.call(CATEGORY_LABELS, category)) {
      return null;
    }

    return {
      language: isUrdu ? 'ur' : 'en',
      category,
      englishPath: '/category/' + category,
      urduPath: '/ur/category/' + category
    };
  }

  function getRouteMetadata(route) {
    if (route.category === 'archive') {
      if (route.language === 'ur') {
        return {
          title: 'خبروں کا مکمل ریکارڈ',
          description: 'TopStoryDesk کے محفوظ شدہ روزانہ نیوز ایڈیشنز اور ان کی خبریں اردو میں دیکھیں۔',
          locale: 'ur_PK'
        };
      }

      return {
        title: 'TopStoryDesk News Archive',
        description: 'Browse saved daily TopStoryDesk news editions and their published stories.',
        locale: 'en_PK'
      };
    }

    if (route.category) {
      const label = CATEGORY_LABELS[route.category];

      if (route.language === 'ur') {
        return {
          title: label.ur + ' کی تازہ خبریں',
          description: label.ur + ' سے متعلق اہم اور تازہ خبریں اردو میں پڑھیں، اصل خبر رساں اداروں کے روابط کے ساتھ۔',
          locale: 'ur_PK'
        };
      }

      return {
        title: label.en + ' News Today',
        description: 'Read the latest ' + label.en.toLowerCase() +
          ' news with concise summaries and links to original reporting.',
        locale: 'en_PK'
      };
    }

    if (route.language === 'ur') {
      return {
        title: 'پاکستان کی آج کی 5 اہم خبریں',
        description: 'پاکستان اور دنیا کی پانچ اہم خبریں اردو میں پڑھیں۔ سیاست، معیشت، تعلیم، ٹیکنالوجی، ماحولیات اور کرکٹ کی تازہ خبروں کے ساتھ اصل ذرائع کے روابط بھی دیکھیں۔',
        locale: 'ur_PK'
      };
    }

    return {
      title: 'Top 5 Pakistan News Today',
      description: 'Pakistan’s top five daily headlines in English and Urdu.',
      locale: 'en_PK'
    };
  }

  function updateMetaTag(attributeName, attributeValue, content) {
    const selector = 'meta[' + attributeName + '="' + attributeValue + '"]';
    let element = document.head.querySelector(selector);

    if (!element) {
      element = document.createElement('meta');
      element.setAttribute(attributeName, attributeValue);
      document.head.appendChild(element);
    }

    element.setAttribute('content', content);
  }

  function updateLinkTag(rel, href, language) {
    let selector = 'link[rel="' + rel + '"]';

    if (language) {
      selector += '[hreflang="' + language + '"]';
    }

    let element = document.head.querySelector(selector);

    if (!element) {
      element = document.createElement('link');
      element.setAttribute('rel', rel);

      if (language) {
        element.setAttribute('hreflang', language);
      }

      document.head.appendChild(element);
    }

    element.setAttribute('href', href);
  }

  function updateDocumentLanguage(language) {
    const isUrdu = language === 'ur';

        // Keep this exact language value aligned with app.js and the UI modules.
    // Those modules check for "ur" directly; a region suffix breaks Urdu updates.
    document.documentElement.setAttribute('lang', isUrdu ? 'ur' : 'en');
    document.documentElement.setAttribute('dir', isUrdu ? 'rtl' : 'ltr');
  }

  function updateCanonicalAndAlternates(route) {
    const canonicalPath = route.language === 'ur'
      ? route.urduPath
      : route.englishPath;

    const canonicalUrl = SITE_ORIGIN + canonicalPath;
    const englishUrl = SITE_ORIGIN + route.englishPath;
    const urduUrl = SITE_ORIGIN + route.urduPath;

    updateLinkTag('canonical', canonicalUrl);
    updateLinkTag('alternate', englishUrl, 'en-PK');
    updateLinkTag('alternate', urduUrl, 'ur-PK');
    updateLinkTag('alternate', englishUrl, 'x-default');

    updateMetaTag('property', 'og:url', canonicalUrl);
  }

  function updateSocialMetadata(metadata) {
    updateMetaTag('property', 'og:title', metadata.title);
    updateMetaTag('property', 'og:description', metadata.description);
    updateMetaTag('property', 'og:locale', metadata.locale);
    updateMetaTag('property', 'og:type', 'website');
    updateMetaTag('property', 'og:image', SOCIAL_IMAGE_URL);
    updateMetaTag('property', 'og:image:secure_url', SOCIAL_IMAGE_URL);
    updateMetaTag('property', 'og:image:type', 'image/jpeg');
    updateMetaTag('property', 'og:image:width', '1200');
    updateMetaTag('property', 'og:image:height', '630');
    updateMetaTag(
      'property',
      'og:image:alt',
      'TopStoryDesk Pakistan news preview in English and Urdu'
    );

    updateMetaTag('name', 'twitter:card', 'summary_large_image');
    updateMetaTag('name', 'twitter:title', metadata.title);
    updateMetaTag('name', 'twitter:description', metadata.description);
    updateMetaTag('name', 'twitter:image', SOCIAL_IMAGE_URL);
    updateMetaTag(
      'name',
      'twitter:image:alt',
      'TopStoryDesk Pakistan news preview in English and Urdu'
    );
  }

  function updateRouteMetadata() {
    const route = resolveSeoRoute(window.location.pathname);

    if (!route) {
      return;
    }

    const metadata = getRouteMetadata(route);

    updateDocumentLanguage(route.language);
    document.title = metadata.title;

    updateMetaTag('name', 'description', metadata.description);
    updateCanonicalAndAlternates(route);
    updateSocialMetadata(metadata);
  }

  updateRouteMetadata();

  document.addEventListener('pnw:language-changed', updateRouteMetadata);
  document.addEventListener('pnw:route-changed', updateRouteMetadata);
  window.addEventListener('popstate', updateRouteMetadata);
})();
