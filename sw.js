const CACHE_NAME = 'pnw-static-v117';
const APP_SHELL=[
  "/",
  "/index.html",
  "/styles.css?v=20261218-urdu-rtl",
  "/enhancements.css",
  "/mobile-fixes.css?v=20260914a",
  "/premium-motion.css?v=20260919a",
  "/workspace-fixes.css?v=20260920a",
  "/ux-polish.css?v=20260918a",
  "/visual-refinement.css?v=20260915a",
  "/header-compact.css?v=20261217-css-repair",
  "/free-editorial.css?v=20261106d",
  "/popular-news.css?v=20261228-history-pagination",
  "/news-category-tabs.css?v=20261218-category-layout",
  "/urdu-font-adjustments.css?v=20261228-line-spacing",
  "/layout-tune.css?v=20261124c",
  "/config.js?v=20261222-support-email",
  "/otp-session-upgrade.js?v=20261218-account-button-direct",
  "/app.js?v=20261229-support-and-premium-cta",
  "/seo-route.js?v=20261229-language-consistency",
  "/premium-motion.js?v=20260919a",
  "/urdu-ui.js?v=20261218-urdu-interface",
  "/workspace-fixes.js?v=20261229-premium-cta-routing",
  "/premium-management-v2.js?v=20261217-payment-review",
  "/premium-mobile-fixes.js?v=20261217-premium-preview-bootstrap",
  "/popular-news.js?v=20261228-history-pagination",
  "/news-category-tabs.js?v=20261228-route-metadata-sync",
  "/urdu-font-size.js?v=20261228-2px",
  "/reader-features.js?v=20261220-most-read-record-validation",
  "/story-reader-tools.js?v=20261229-reader-tools",\n  "/image-fallback.js?v=20261229-image-fallback",\n  "/reader-preferences.js?v=20261229-reader-preferences",\n  "/reader-preferences.css?v=20261229-reader-preferences",
  "/manifest.webmanifest?v=20261124-topstorydesk",
  "/favicon.svg?v=20261124-topstorydesk",
  "/logo.svg?v=20261124-logo2",
  "/header-logo.svg?v=20261124-logo3",
  "/reader-features.css?v=20261213-reader",
  "/date-search.js?v=20261217-date-reconnect-race",
  "/news-images/fallback.svg"
];

const STATIC_EXT = /\.(?:css|js|svg|png|jpg|jpeg|webp|ico|webmanifest)$/i;

const SENSITIVE_QUERY_PARAMETERS = [
  'token',
  'token_hash',
  'access_token',
  'refresh_token',
  'code',
  'confirmation_token',
  'reset_token'
];

function isSensitiveRequest(url) {
  return SENSITIVE_QUERY_PARAMETERS.some(parameter =>
    url.searchParams.has(parameter)
  );
}

const APP_SHELL_CATEGORY_ROUTES = /^\/(?:ur\/)?category\/(?:pakistan|world|business|economy|technology|sports|explainers|factcheck|archive)\/?$/;

function isAppShellRoute(url) {
  return url.pathname === '/' ||
    url.pathname === '/ur' ||
    url.pathname === '/ur/' ||
    APP_SHELL_CATEGORY_ROUTES.test(url.pathname);
}

function shouldHandleRequest(request, url) {
  if (request.method !== 'GET') {
    return false;
  }

  if (url.origin !== self.location.origin) {
    return false;
  }

  if (url.pathname.startsWith('/api/') || url.pathname === '/sw.js') {
    return false;
  }

  if (isSensitiveRequest(url)) {
    return false;
  }

  return isAppShellRoute(url) ||
    url.pathname.endsWith('.html') ||
    STATIC_EXT.test(url.pathname);
}

async function fetchWithCacheFallback(request) {
  const cachedResponse = await caches.match(request);
  const requestUrl = new URL(request.url);

  try {
    const networkResponse = await fetch(request);

    if (networkResponse.ok) {
      try {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, networkResponse.clone());
      } catch {
        // Keep the successful network response usable if cache storage is unavailable.
      }

      return networkResponse;
    }

    return cachedResponse || networkResponse;
  } catch (error) {
    if (cachedResponse) {
      return cachedResponse;
    }

    if (isAppShellRoute(requestUrl)) {
      const appShellResponse = await caches.match(
        new URL('/', self.location.origin).toString()
      );

      if (appShellResponse) {
        return appShellResponse;
      }
    }

    throw error;
  }
}

function handleInstallEvent(event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
}

function handleActivateEvent(event) {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(key => key !== CACHE_NAME)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
}

function handleFetchEvent(event) {
  const request = event.request;
  const url = new URL(request.url);

  if (!shouldHandleRequest(request, url)) {
    return;
  }

  event.respondWith(fetchWithCacheFallback(request));
}

self.addEventListener('install', handleInstallEvent);
self.addEventListener('activate', handleActivateEvent);
self.addEventListener('fetch', handleFetchEvent);
