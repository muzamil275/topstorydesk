const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const localPath = value => new URL(value, 'https://topstorydesk.test').pathname.replace(/^\//, '');

test('all local stylesheets and scripts referenced by the homepage exist', () => {
  const html = read('index.html');
  const assets = [
    ...[...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)].map(match => match[1]),
    ...[...html.matchAll(/<link\b[^>]*\brel=["']stylesheet["'][^>]*\bhref=["']([^"']+)["']/gi)].map(match => match[1])
  ];
  assert.ok(assets.length >= 15, 'expected the full homepage asset set');
  for (const asset of assets) {
    if (/^(?:https?:)?\/\//i.test(asset)) continue;
    assert.ok(fs.existsSync(path.join(root, localPath(asset))), 'missing homepage asset: ' + asset);
  }
});

test('every precached service-worker asset exists in the repository', () => {
  const sw = read('sw.js');
  const shell = sw.match(/const APP_SHELL=\[([\s\S]*?)\];/);
  assert.ok(shell, 'service worker app shell declaration missing');
  const assets = [...shell[1].matchAll(/['"]([^'"]+)['"]/g)].map(match => match[1]);
  assert.ok(assets.length >= 25, 'expected the complete offline app shell');
  for (const asset of assets) {
    if (asset === '/') continue;
    assert.ok(fs.existsSync(path.join(root, localPath(asset))), 'missing service-worker asset: ' + asset);
  }
});

test('Vercel serverless function count remains within Hobby plan limit', () => {
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : entry.isFile() && entry.name.endsWith('.js') ? [full] : [];
  });
  const count = walk(path.join(root, 'api')).length;
  assert.equal(count, 10);
  assert.ok(count <= 12);
});

test('legacy app script no longer owns a second news feed loader', () => {
  const app = read('app.js');
  assert.doesNotMatch(app, /function loadNews\s*\(/);
  assert.doesNotMatch(app, /pnw_news_cache_v2/);
  assert.match(read('workspace-fixes.js'), /async function initEditions\s*\(/);
});

test('authentication handles quoted values safely and leaves recovery links for password reset', () => {
  const auth = read('otp-session-upgrade.js');
  assert.match(auth, /replace\(\/\[&<>"'\]\//);
  assert.match(auth, /p\.get\('type'\)==='recovery'\)return false/);
});

test('public publisher and image links are restricted to HTTPS in every card renderer', () => {
  for (const file of ['workspace-fixes.js', 'popular-news.js', 'date-search.js', 'premium-mobile-fixes.js', 'reader-features.js']) {
    const source = read(file);
    assert.match(source, /safeHttps|safeSourceUrl|safeImageUrl/, file + ' should validate external URLs');
  }
});

test('Premium manager escapes apostrophes and never labels an absent subscription active', () => {
  const manager = read('premium-management-v2.js');
  assert.ok(manager.includes(`"'":'&#39;'`));
  assert.match(manager, /Premium access is not active\./);
});

test('changing language preserves the selected archive date', () => {
  const workspace = read('workspace-fixes.js');
  assert.match(workspace, /pnw:language-changed[^;]*pnw_selected_news_date/);
  assert.match(workspace, /selectedDate\?loadEdition\(selectedDate\):initEditions\(\)/);
});

test('generated images and archive-selected stories retain reader functionality', () => {
  const news = read('api/news.js');
  const workspace = read('workspace-fixes.js');
  const archive = read('date-search.js');
  assert.match(news, /generatedMatch/);
  assert.match(workspace, /const safeImage=/);
  assert.match(workspace, /src=safeImage\(p\.image_url\)/);
  assert.ok(archive.includes('data-news-post-id="${esc(p.id)}"'));
});

test('initial edition failures clear loading state, show retry, and ignore stale errors', () => {
  const workspace = read('workspace-fixes.js');
  assert.match(workspace, /function showInitialLoadError\(\)/);
  assert.ok(workspace.includes("setAttribute('aria-busy','false')"));
  assert.match(workspace, /retryInitialEdition/);
  assert.match(workspace, /if\(requestId!==editionRequestSeq\|\|requestLang!==lang\(\)\)return/);
});

test('empty reader searches are validated in the UI before making an API request', () => {
  const reader = read('reader-features.js');
  assert.match(reader, /if \(!query && !tag\)/);
  assert.match(reader, /Enter a search term or choose a topic/);
});

test('Premium access state uses the subscription object returned by /api/me', () => {
  const app = read('app.js');
  assert.match(app, /active:Boolean\(d\.user\?\.isOwner\|\|d\.subscription\?\.active\)/);
  assert.doesNotMatch(app, /d\.sub\?\.active/);
});

test('sitemap last-modified dates are never in the future', () => {
  const sitemap = read('sitemap.xml');
  const today = new Date().toISOString().slice(0, 10);
  const dates = [...sitemap.matchAll(/<lastmod>(\d{4}-\d{2}-\d{2})<\/lastmod>/g)].map(match => match[1]);
  assert.ok(dates.length > 0, 'sitemap should contain last-modified dates');
  for (const date of dates) assert.ok(date <= today, 'future sitemap date: ' + date);
});


test('Basic and Premium category tabs share consistent dimensions in English and Urdu', () => {
  const css = read('news-category-tabs.css');
  assert.match(css, /height:\s*44px/);
  assert.match(css, /min-height:\s*44px/);
  assert.match(css, /width:\s*112px/);
  assert.match(css, /min-width:\s*112px/);
  assert.match(css, /max-width:\s*112px/);
  assert.match(css, /box-sizing:\s*border-box/);
  assert.match(css, /#newsCategoryTabsPremium button/);
  assert.match(css, /html\[lang="ur"\].*news-category-tabs button/);
});
