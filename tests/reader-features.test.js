const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  normalizeTags,
  searchTerm,
  uniqueRelatedStories,
  validMostReadPeriod,
  validStoryId
} = require('../lib/reader-features');

const migration = fs.readFileSync(path.join(__dirname, '../database/reader-features.sql'), 'utf8');
const app = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8');
const readerUi = fs.readFileSync(path.join(__dirname, '../reader-features.js'), 'utf8');

function responseHarness() {
  return {
    headers: {},
    statusCode: 200,
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    end(value = '') { this.body = value; }
  };
}

function apiRequest(query = {}, body = {}, headers = {}) {
  return { method: 'GET', query, body, headers: { 'x-real-ip': `test-${Math.random()}`, ...headers } };
}

function withEnv(values, callback) {
  const previous = {};
  for (const [name, value] of Object.entries(values)) {
    previous[name] = process.env[name];
    process.env[name] = value;
  }
  return Promise.resolve().then(callback).finally(() => {
    for (const name of Object.keys(values)) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
  });
}

test('bilingual search forwards Urdu text as a parameter and searches Urdu fields', async () => {
  const handler = require('../api/search');
  await withEnv({
    SUPABASE_URL: 'https://reader-test.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key',
    OWNER_EMAIL: 'owner@example.test'
  }, async () => {
    const originalFetch = global.fetch;
    let requestBody;
    global.fetch = async (url, init) => {
      assert.match(url, /\/rpc\/search_news$/);
      requestBody = JSON.parse(init.body);
      return new Response(JSON.stringify([{ id: 8, title_ur: 'پاکستان کی خبر' }]), { status: 200 });
    };
    try {
      const res = responseHarness();
      await handler(apiRequest({ q: 'پاکستان کی خبر' }), res);
      assert.equal(res.statusCode, 200);
      assert.deepEqual(requestBody, { p_query: 'پاکستان کی خبر', p_tag: null, p_limit: 30 });
      assert.equal(JSON.parse(res.body).stories[0].title_ur, 'پاکستان کی خبر');
      assert.match(migration, /p\.title_en, p\.title_ur,[\s\S]*p\.excerpt_en, p\.excerpt_ur/);
      assert.match(migration, /plainto_tsquery\('simple', btrim\(p_query\)\)/);
    } finally {
      global.fetch = originalFetch;
    }
  });
});

test('search returns an empty result set without treating it as an error', async () => {
  const handler = require('../api/search');
  await withEnv({
    SUPABASE_URL: 'https://reader-test.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key',
    OWNER_EMAIL: 'owner@example.test'
  }, async () => {
    const originalFetch = global.fetch;
    global.fetch = async () => new Response('[]', { status: 200 });
    try {
      const res = responseHarness();
      await handler(apiRequest({ q: 'no matching story' }), res);
      assert.equal(res.statusCode, 200);
      assert.deepEqual(JSON.parse(res.body).stories, []);
    } finally {
      global.fetch = originalFetch;
    }
  });
});

test('topic filters are passed separately from free-text search', async () => {
  const handler = require('../api/search');
  await withEnv({
    SUPABASE_URL: 'https://reader-test.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key',
    OWNER_EMAIL: 'owner@example.test'
  }, async () => {
    const originalFetch = global.fetch;
    let requestBody;
    global.fetch = async (_url, init) => {
      requestBody = JSON.parse(init.body);
      return new Response('[]', { status: 200 });
    };
    try {
      const res = responseHarness();
      await handler(apiRequest({ tag: 'IMF' }), res);
      assert.equal(res.statusCode, 200);
      assert.deepEqual(requestBody, { p_query: null, p_tag: 'IMF', p_limit: 30 });
    } finally {
      global.fetch = originalFetch;
    }
  });
});

test('daily news adds tags when available and falls back when the additive table is not applied yet', async () => {
  const handler = require('../api/news');
  await withEnv({
    SUPABASE_URL: 'https://reader-test.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key',
    OWNER_EMAIL: 'owner@example.test'
  }, async () => {
    const originalFetch = global.fetch;
    let requestCount = 0;
    global.fetch = async url => {
      requestCount += 1;
      if (requestCount === 1) {
        assert.match(url, /news_post_tags\(tag\)/);
        return new Response(JSON.stringify({ message: 'Could not find a relationship to news_post_tags' }), { status: 400 });
      }
      assert.doesNotMatch(url, /news_post_tags/);
      return new Response(JSON.stringify([{
        id: 64, category: 'Economy', title_en: 'Story', title_ur: 'خبر',
        excerpt_en: 'Summary', excerpt_ur: 'خلاصہ', published_on: '2026-12-13',
        image_url: 'https://example.test/image.jpg'
      }]), { status: 200 });
    };
    try {
      const res = responseHarness();
      await handler({
        method: 'GET',
        query: { date: '2026-12-13', includeDates: '0' },
        headers: {}
      }, res);
      assert.equal(res.statusCode, 200);
      assert.equal(requestCount, 2);
      assert.deepEqual(JSON.parse(res.body).posts[0].tags, []);
    } finally {
      global.fetch = originalFetch;
    }
  });
});

test('related stories exclude the source, duplicates, and zero-relevance rows', async () => {
  const handler = require('../api/related');
  await withEnv({
    SUPABASE_URL: 'https://reader-test.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key',
    OWNER_EMAIL: 'owner@example.test'
  }, async () => {
    const originalFetch = global.fetch;
    global.fetch = async () => new Response(JSON.stringify([
      { id: 3, relevance_score: 4, title_en: 'Related' },
      { id: 4, relevance_score: 0, title_en: 'Unrelated' },
      { id: 3, relevance_score: 2, title_en: 'Duplicate' },
      { id: 2, relevance_score: 8, title_en: 'Current story' },
      { id: 5, relevance_score: 1, title_en: 'Also related' }
    ]), { status: 200 });
    try {
      const res = responseHarness();
      await handler(apiRequest({ id: '2' }), res);
      assert.equal(res.statusCode, 200);
      assert.deepEqual(JSON.parse(res.body).stories.map(story => story.id), [3, 5]);
      assert.equal('relevance_score' in JSON.parse(res.body).stories[0], false);
    } finally {
      global.fetch = originalFetch;
    }
  });
});

test('view periods and story ID validation accept only supported values', () => {
  assert.deepEqual(['24h', '7d', 'all'].map(validMostReadPeriod), ['24h', '7d', 'all']);
  assert.equal(validMostReadPeriod('30d'), null);
  assert.equal(validStoryId('12345'), true);
  assert.equal(validStoryId('1,2'), false);
  assert.equal(validStoryId('9223372036854775808'), false);
  assert.match(migration, /unique \(post_id, viewer_hash, viewed_on\)/);
  assert.match(migration, /v\.viewed_at > now\(\) - interval '30 minutes'/);
});

test('tag normalization supports multiple bilingual tags and removes duplicates', () => {
  assert.deepEqual(normalizeTags(['IMF', 'تعلیم', 'imf']), ['IMF', 'تعلیم']);
  assert.equal(normalizeTags(Array(11).fill('tag')), null);
  assert.equal(normalizeTags(['bad\u0000tag']), null);
  assert.equal(searchTerm('  کرکٹ  '), 'کرکٹ');
  assert.equal(searchTerm('x'.repeat(101)), null);
});

test('reader story actions survive app and workspace renderers replacing news cards', () => {
  assert.match(app, /pnw:news-edition[\s\S]*posts:S\.posts/);
  assert.match(readerUi, /storiesByTitle\.set\(storyKey\(story\.title_en\), story\)/);
  assert.match(readerUi, /new MutationObserver\(attachRenderedCards\)\.observe\(newsGrid,[\s\S]*childList: true, subtree: true/);
});

test('view recording uses an HttpOnly cookie and stores only a keyed hash', async () => {
  const handler = require('../api/reader-view');
  await withEnv({
    SUPABASE_URL: 'https://reader-test.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key',
    SUPABASE_SERVICE_ROLE_KEY: 'test-server-only-key',
    OWNER_EMAIL: 'owner@example.test'
  }, async () => {
    const originalFetch = global.fetch;
    const payloads = [];
    global.fetch = async (_url, init) => {
      payloads.push(JSON.parse(init.body));
      return new Response(payloads.length === 1 ? 'true' : 'false', { status: 200 });
    };
    try {
      const first = responseHarness();
      await handler({ method: 'POST', query: {}, body: { storyId: '44' }, headers: { 'user-agent': 'Mozilla/5.0', 'x-real-ip': 'reader-test-1' } }, first);
      assert.equal(first.statusCode, 200);
      assert.match(first.headers['set-cookie'], /HttpOnly/);
      assert.match(first.headers['set-cookie'], /SameSite=Lax/);
      const cookie = first.headers['set-cookie'].split(';')[0];
      const second = responseHarness();
      await handler({ method: 'POST', query: {}, body: { storyId: '44' }, headers: { cookie, 'user-agent': 'Mozilla/5.0', 'x-real-ip': 'reader-test-2' } }, second);
      assert.deepEqual(payloads[0], payloads[1]);
      assert.match(payloads[0].p_viewer_hash, /^[0-9a-f]{64}$/);
      assert.equal(JSON.stringify(payloads[0]).includes(cookie.split('=')[1]), false);
      assert.equal(JSON.parse(second.body).recorded, false);
    } finally {
      global.fetch = originalFetch;
    }
  });
});

test('obvious bots do not create view records', async () => {
  const handler = require('../api/reader-view');
  const originalFetch = global.fetch;
  global.fetch = async () => { throw new Error('view should not be sent'); };
  try {
    const res = responseHarness();
    await handler({ method: 'POST', query: {}, body: { storyId: '44' }, headers: { 'user-agent': 'ExampleBot/1.0' } }, res);
    assert.equal(res.statusCode, 202);
    assert.deepEqual(JSON.parse(res.body), { recorded: false });
  } finally {
    global.fetch = originalFetch;
  }
});
