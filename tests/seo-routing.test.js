const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

function readRepositoryFile(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), 'utf8');
}

test('the route-aware SEO module loads before the main application bundle', () => {
  const homepage = readRepositoryFile('index.html');
  const seoScriptIndex = homepage.indexOf('/seo-route.js?v=20261225-canonical-route');
  const applicationScriptIndex = homepage.indexOf('/app.js?v=');

  assert.notEqual(seoScriptIndex, -1, 'the SEO module must load from the homepage');
  assert.notEqual(applicationScriptIndex, -1, 'the main application must load');
  assert.ok(
    seoScriptIndex < applicationScriptIndex,
    'route-specific canonical metadata must be set before application initialization'
  );
});

test('English and Urdu category routes receive self-canonical metadata and language alternates', () => {
  const seoModule = readRepositoryFile('seo-route.js');

  assert.match(seoModule, /function resolveSeoRoute\(pathname\)/);
  assert.match(seoModule, /function updateCanonicalAndAlternates\(route\)/);
  assert.match(seoModule, /englishPath: '\/category\/' \+ category/);
  assert.match(seoModule, /urduPath: '\/ur\/category\/' \+ category/);
  assert.match(seoModule, /updateLinkTag\('canonical', canonicalUrl\)/);
  assert.match(seoModule, /updateLinkTag\('alternate', englishUrl, 'en-PK'\)/);
  assert.match(seoModule, /updateLinkTag\('alternate', urduUrl, 'ur-PK'\)/);
  assert.match(seoModule, /updateLinkTag\('alternate', englishUrl, 'x-default'\)/);
});

test('homepage footer links use clean canonical URLs rather than HTML redirect aliases', () => {
  const homepage = readRepositoryFile('index.html');

  for (const route of [
    '/authors',
    '/editorial-policy',
    '/data',
    '/newsletter',
    '/privacy'
  ]) {
    assert.ok(
      homepage.includes('href="' + route + '"'),
      'homepage navigation should use ' + route
    );
    assert.ok(
      !homepage.includes('href="' + route + '.html"'),
      'homepage navigation should not link to ' + route + '.html'
    );
  }
});

test('the general sitemap uses updated_at for lastmod and falls back to published_on', () => {
  const sitemap = readRepositoryFile('api/sitemap.js');

  assert.match(sitemap, /select=id,published_on,updated_at/);
  assert.match(sitemap, /function isValidSitemapDate\(value\)/);
  assert.match(sitemap, /function sitemapLastModified\(post\)/);
  assert.match(sitemap, /isValidSitemapDate\(updatedDate\)/);
  assert.match(sitemap, /isValidSitemapDate\(publishedDate\)/);
  assert.match(sitemap, /const lastmod = sitemapLastModified\(post\)/);
  assert.match(sitemap, /<news:publication_date>/);
  assert.match(sitemap, /xml\(post\.published_on\)/);
});

test('story 404 and temporary error pages cannot be cached or indexed', () => {
  const newsApi = readRepositoryFile('api/news.js');

  assert.match(newsApi, /function sendStoryStatusResponse\(/);
  assert.match(newsApi, /setHeader\('Cache-Control', 'no-store'\)/);
  assert.match(newsApi, /setHeader\('X-Robots-Tag', 'noindex, follow'\)/);
  assert.match(newsApi, /sendStoryStatusResponse\([\s\S]*?404/);
  assert.match(newsApi, /sendStoryStatusResponse\([\s\S]*?503/);
});

test('the service worker precaches the route-aware SEO module and uses a fresh cache name', () => {
  const serviceWorker = readRepositoryFile('sw.js');

  assert.match(serviceWorker, /pnw-static-v109/);
  assert.match(serviceWorker, /\/seo-route\.js\?v=20261225-canonical-route/);
  assert.match(serviceWorker, /function handleInstallEvent\(event\)/);
  assert.match(serviceWorker, /function handleActivateEvent\(event\)/);
  assert.match(serviceWorker, /function handleFetchEvent\(event\)/);
});
