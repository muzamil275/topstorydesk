const CACHE_NAME = "topstorydesk-static-v30";
const APP_SHELL = [
  "/", "/index.html",
  "/styles.css?v=20261204-auth-compact",
  "/design-system-refresh.css?v=20261205-design1",
  "/enhancements.css",
  "/mobile-fixes.css?v=20260914a",
  "/premium-motion.css?v=20260919a",
  "/workspace-fixes.css?v=20260920a",
  "/ux-polish.css?v=20260918a",
  "/visual-refinement.css?v=20260915a",
  "/header-compact.css?v=20261028a",
  "/free-editorial.css?v=20261106d",
  "/popular-news.css?v=20261111b",
  "/layout-tune.css?v=20261124c",
  "/config.js?v=20260923a",
  "/otp-session-upgrade.js?v=20261204-auth-fast1",
  "/app.js?v=20261205-seo-images3",
  "/premium-motion.js?v=20260919a",
  "/urdu-ui.js?v=20261030-urdu",
  "/workspace-fixes.js?v=20261014-fix4",
  "/premium-management-v2.js?v=20261205-admin-api-route1",
  "/premium-mobile-fixes.js?v=20261205-seo-images3",
  "/popular-news.js?v=20261111c",
  "/news-category-tabs.js?v=20261213-latest-pagination-fix1",
  "/manifest.webmanifest?v=20261124-topstorydesk",
  "/favicon.svg?v=20261124-topstorydesk",
  "/news-images/fallback.svg"
];
const STATIC_EXT = /\.(?:css|js|svg|png|jpg|jpeg|webp|ico|webmanifest)$/i;

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin ||
      url.pathname.startsWith("/api/") || url.pathname === "/sw.js") return;

  if (url.pathname === "/" || url.pathname.endsWith(".html") || STATIC_EXT.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then(cached =>
        fetch(req)
          .then(res => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then(cache => cache.put(req, copy));
            }
            return res;
          })
          .catch(() => cached || caches.match(url.pathname))
      )
    );
  }
});
