'use strict';

/*
 * TopStoryDesk API dispatcher.
 *
 * The production Hobby plan allows a maximum of twelve Serverless Functions.
 * Keeping each API endpoint as a separate file exceeded that limit. The
 * existing handlers are kept intact under /api-handlers and are dispatched
 * here by their exact public route. This preserves every existing endpoint,
 * request query, method, header, body and response.
 */

const routeLoaders = Object.freeze({
  analytics: () => require('../api-handlers/analytics.js'),
  'daily-news-cron': async () => (await import('../api-handlers/daily-news-cron.mjs')).default,
  health: () => require('../api-handlers/health.js'),
  'link-monitor': async () => (await import('../api-handlers/link-monitor.mjs')).default,
  me: () => require('../api-handlers/me.js'),
  monitoring: () => require('../api-handlers/monitoring.js'),
  'news-image': () => require('../api-handlers/news-image.js'),
  news: () => require('../api-handlers/news.js'),
  'og-image': () => require('../api-handlers/og-image.js'),
  payments: () => require('../api-handlers/payments.js'),
  reader: () => require('../api-handlers/reader.js'),
  rss: () => require('../api-handlers/rss.js'),
  sitemap: () => require('../api-handlers/sitemap.js'),
  subscription: () => require('../api-handlers/subscription.js'),
  'admin/news': () => require('../api-handlers/admin/news.js'),
  'admin/payment': () => require('../api-handlers/admin/payment.js'),
  'admin/payments': () => require('../api-handlers/admin/payments.js'),
  'admin/subscriptions': () => require('../api-handlers/admin/subscriptions.js')
});

function routeNameFromRequest(req) {
  const value = req.query && req.query.path;
  const segments = Array.isArray(value) ? value : [value];
  return segments
    .filter(segment => segment !== undefined && segment !== null)
    .map(segment => String(segment).trim())
    .filter(Boolean)
    .join('/');
}

function sendNotFound(res) {
  res.statusCode = 404;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  return res.end(JSON.stringify({ error: 'API route not found.' }));
}

function sendServerError(res) {
  if (res.headersSent) {
    if (!res.writableEnded) res.end();
    return;
  }
  res.statusCode = 500;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  return res.end(JSON.stringify({ error: 'The API request could not be completed.' }));
}

module.exports = async function topStoryDeskApiRouter(req, res) {
  const routeName = routeNameFromRequest(req);
  const loadHandler = routeLoaders[routeName];

  if (!loadHandler) return sendNotFound(res);

  try {
    const handler = await loadHandler();
    if (typeof handler !== 'function') {
      console.error('[TopStoryDesk API router] Invalid handler for ' + routeName);
      return sendServerError(res);
    }
    return await handler(req, res);
  } catch (error) {
    console.error(
      '[TopStoryDesk API router] ' + routeName + ': ' +
      String(error?.message || 'API handler failed').slice(0, 180)
    );
    return sendServerError(res);
  }
};

// The daily publisher performs bounded source, model and newsletter work.
// The router therefore keeps the highest existing endpoint duration limit.
module.exports.config = { maxDuration: 300 };
