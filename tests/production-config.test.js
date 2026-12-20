const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

function readRepositoryFile(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), 'utf8');
}

function readVercelConfiguration() {
  return JSON.parse(readRepositoryFile('vercel.json'));
}

function findHeaderRule(configuration, source) {
  return configuration.headers.find(rule => rule.source === source);
}

function findHeader(rule, name) {
  return rule?.headers?.find(header => header.key.toLowerCase() === name.toLowerCase());
}

test('mutable first-party assets must revalidate instead of remaining immutable for one year', () => {
  const configuration = readVercelConfiguration();
  const rule = findHeaderRule(
    configuration,
    '/(styles.css|enhancements.css|app.js|config.js|manifest.webmanifest|favicon.svg)'
  );

  assert.ok(rule, 'mutable first-party asset cache rule must exist');

  const cacheControl = findHeader(rule, 'Cache-Control');
  assert.ok(cacheControl, 'mutable first-party assets must declare Cache-Control');

  assert.equal(
    cacheControl.value,
    'public, max-age=0, must-revalidate',
    'deployments must not leave browser clients pinned to stale, unversioned JS/CSS'
  );

  assert.doesNotMatch(cacheControl.value, /immutable/i);
  assert.doesNotMatch(cacheControl.value, /max-age=31536000/);
});

test('API responses remain non-cacheable by shared browser and CDN caches', () => {
  const configuration = readVercelConfiguration();
  const rule = findHeaderRule(configuration, '/api/(.*)');

  assert.ok(rule, 'API cache-control rule must exist');
  assert.equal(findHeader(rule, 'Cache-Control')?.value, 'no-store');
  assert.equal(findHeader(rule, 'X-Robots-Tag')?.value, 'noindex, nofollow, noarchive');
});

test('the daily TopStoryDesk cron remains scheduled for 7 PM Pakistan time', () => {
  const configuration = readVercelConfiguration();

  assert.deepEqual(configuration.crons, [
    {
      path: '/api/daily-news-cron',
      schedule: '0 14 * * *'
    }
  ]);
});

test('the service worker is explicitly excluded from long-lived browser caching', () => {
  const configuration = readVercelConfiguration();
  const rule = findHeaderRule(configuration, '/sw.js');

  assert.ok(rule, 'service worker cache-control rule must exist');
  assert.equal(findHeader(rule, 'Cache-Control')?.value, 'no-cache');
});

test('the canonical About route resolves to the tracked About page', () => {
  const configuration = readVercelConfiguration();
  assert.deepEqual(
    configuration.redirects.find(rule => rule.source === '/about.html'),
    { source: '/about.html', destination: '/about', statusCode: 301 }
  );
  assert.deepEqual(
    configuration.rewrites.find(rule => rule.source === '/about'),
    { source: '/about', destination: '/about.html' }
  );
  assert.match(readRepositoryFile('about.html'), /rel="canonical" href="https:\/\/topstorydesk\.tech\/about"/);
});
