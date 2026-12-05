const test = require('node:test');
const assert = require('node:assert/strict');

test('missing news image resolves to the original publisher Open Graph image', async (t) => {
  const previous = { ...process.env };
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_PUBLISHABLE_KEY = 'test-publishable-key';
  process.env.OWNER_EMAIL = 'owner@example.com';
  const originalFetch = global.fetch;
  global.fetch = async (url) => {
    const value = String(url);
    if (value.includes('/rest/v1/news_posts?')) {
      return new Response(JSON.stringify([{
        id: 321, title_en: 'Test story', category: 'Politics', daily_rank: 1,
        published_on: '2026-12-05', source_url: 'https://www.dawn.com/news/321'
      }]), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (value === 'https://www.dawn.com/news/321') {
      return new Response('<html><head><meta property="og:image" content="https://img.dawn.com/test-photo.jpg"></head></html>', {
        status: 200, headers: { 'content-type': 'text/html; charset=utf-8' }
      });
    }
    throw new Error('Unexpected fetch: ' + value);
  };
  t.after(() => {
    global.fetch = originalFetch;
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key];
    Object.assign(process.env, previous);
  });
  const handler = require('../api/news-image.js');
  const headers = {};
  const res = { statusCode: 200, setHeader(k,v) { headers[k.toLowerCase()] = v; }, end(v) { this.body = v; } };
  await handler({ method: 'GET', query: { id: '321' } }, res);
  assert.equal(res.statusCode, 302);
  assert.equal(headers.location, 'https://img.dawn.com/test-photo.jpg');
  assert.match(headers['cache-control'], /s-maxage=86400/);
});

test('popular-news image fallback resolves publisher images too', async (t) => {
  const previous = { ...process.env };
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_PUBLISHABLE_KEY = 'test-publishable-key';
  process.env.OWNER_EMAIL = 'owner@example.com';
  const originalFetch = global.fetch;
  global.fetch = async (url) => {
    const value = String(url);
    if (value.includes('/rest/v1/popular_news?')) {
      return new Response(JSON.stringify([{
        id: 104, title_en: 'Test trend', category: 'Cricket', daily_rank: 1,
        trend_date: '2026-12-05', source_url: 'https://www.dawn.com/news/104'
      }]), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (value === 'https://www.dawn.com/news/104') {
      return new Response('<html><meta property="og:image" content="https://img.dawn.com/trend.jpg"></html>', {
        status: 200, headers: { 'content-type': 'text/html; charset=utf-8' }
      });
    }
    throw new Error('Unexpected fetch: ' + value);
  };
  t.after(() => {
    global.fetch = originalFetch;
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key];
    Object.assign(process.env, previous);
  });
  const handler = require('../api/news-image.js');
  const headers = {};
  const res = { statusCode: 200, setHeader(k,v) { headers[k.toLowerCase()] = v; }, end(v) { this.body = v; } };
  await handler({ method: 'GET', query: { id: '104', type: 'popular' } }, res);
  assert.equal(res.statusCode, 302);
  assert.equal(headers.location, 'https://img.dawn.com/trend.jpg');
});
