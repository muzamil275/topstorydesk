const test = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const { addCalendarMonths, parseRequestBody, karachiDate } = require('../lib/api');
const { clientIp, rateLimit } = require('../lib/rate-limit');

function responseHarness() {
  return {
    headers: {}, statusCode: 200,
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    end(value = '') { this.body = value; }
  };
}
function request(query = {}, headers = {}) {
  return { method: 'GET', query, headers: { 'x-real-ip': 'site-api-test', ...headers }, socket: { remoteAddress: '127.0.0.1' } };
}
function withEnv(callback) {
  const names = ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'OWNER_EMAIL'];
  const previous = Object.fromEntries(names.map(name => [name, process.env[name]]));
  Object.assign(process.env, {
    SUPABASE_URL: 'https://site-audit.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key',
    OWNER_EMAIL: 'owner@example.test'
  });
  return Promise.resolve().then(callback).finally(() => names.forEach(name => {
    if (previous[name] === undefined) delete process.env[name];
    else process.env[name] = previous[name];
  }));
}
const ok = data => new Response(JSON.stringify(data), { status: 200 });
function shiftDate(date, days) {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

test('month arithmetic clamps month-end dates instead of overflowing', () => {
  assert.equal(addCalendarMonths(new Date('2026-01-31T12:30:00.000Z'), 1).toISOString(), '2026-02-28T12:30:00.000Z');
  assert.equal(addCalendarMonths(new Date('2028-01-31T12:30:00.000Z'), 1).toISOString(), '2028-02-29T12:30:00.000Z');
  assert.equal(addCalendarMonths(new Date('2026-08-31T12:30:00.000Z'), 1).toISOString(), '2026-09-30T12:30:00.000Z');
});

test('payment request parser rejects malformed JSON with 400', async () => {
  const req = Readable.from(['{']);
  req.headers = { 'content-type': 'application/json' };
  await assert.rejects(parseRequestBody(req), error => error.statusCode === 400);
});

test('payment request parser stops oversized uploads before buffering the whole body', async () => {
  const req = Readable.from([Buffer.alloc(5 * 1024 * 1024 + 256 * 1024 + 1)]);
  req.headers = { 'content-type': 'application/octet-stream' };
  await assert.rejects(parseRequestBody(req), error => error.statusCode === 413);
});

test('rate limiter prefers Vercel real client IP over forwarded spoof values', () => {
  assert.equal(clientIp({ headers: { 'x-real-ip': '203.0.113.7', 'x-forwarded-for': '198.51.100.9, 10.0.0.1' } }), '203.0.113.7');
});

test('rate limiter bounds the number of in-memory client buckets', () => {
  const buckets = global.__PNW_RATE_LIMIT_BUCKETS || (global.__PNW_RATE_LIMIT_BUCKETS = new Map());
  buckets.clear();
  global.__PNW_RATE_LIMIT_LAST_PRUNE = Date.now();
  for (let i = 0; i < 5200; i += 1) rateLimit('audit-' + i, 10, 60_000);
  assert.ok(buckets.size <= 5000);
  buckets.clear();
  global.__PNW_RATE_LIMIT_LAST_PRUNE = 0;
});

test('historical news archive is not served to anonymous users', async () => withEnv(async () => {
  const handler = require('../api/news'), original = global.fetch;
  const today = karachiDate(), latest = shiftDate(today, -1), requested = shiftDate(today, -2);
  let newsQueried = false;
  global.fetch = async url => {
    const value = String(url);
    if (value.includes('/rpc/get_latest_complete_news_date')) return ok([{ published_on: latest }]);
    if (value.includes('/news_posts?')) { newsQueried = true; return ok([]); }
    throw new Error('Unexpected request ' + value);
  };
  try {
    const res = responseHarness();
    await handler(request({ date: requested, lang: 'en', includeDates: '0' }), res);
    assert.equal(res.statusCode, 401);
    assert.equal(JSON.parse(res.body).error, 'Please sign in first.');
    assert.equal(res.headers['cache-control'], 'private, no-store');
    assert.equal(newsQueried, false);
  } finally { global.fetch = original; }
}));

test('historical news archive rejects signed-in users without active Premium', async () => withEnv(async () => {
  const handler = require('../api/news'), original = global.fetch;
  const today = karachiDate(), latest = shiftDate(today, -1), requested = shiftDate(today, -2);
  global.fetch = async (url, init = {}) => {
    const value = String(url);
    if (value.includes('/rpc/get_latest_complete_news_date')) return ok([{ published_on: latest }]);
    if (value.endsWith('/auth/v1/user')) return ok({ id: 'reader-id', email: 'reader@example.test' });
    if (value.includes('/rest/v1/subscriptions?')) return ok([{ status: 'expired', access_ends_at: shiftDate(today, -1) + 'T00:00:00Z' }]);
    throw new Error('Unexpected request ' + value);
  };
  try {
    const res = responseHarness();
    await handler(request({ date: requested, lang: 'en', includeDates: '0' }, { authorization: 'Bearer reader-token' }), res);
    assert.equal(res.statusCode, 403);
    assert.equal(JSON.parse(res.body).error, 'Premium access is required.');
    assert.equal(res.headers['cache-control'], 'private, no-store');
  } finally { global.fetch = original; }
}));

test('active Premium users can read historical editions without shared caching', async () => withEnv(async () => {
  const handler = require('../api/news'), original = global.fetch;
  const today = karachiDate(), latest = shiftDate(today, -1), requested = shiftDate(today, -2);
  global.fetch = async (url, init = {}) => {
    const value = String(url);
    if (value.includes('/rpc/get_latest_complete_news_date')) return ok([{ published_on: latest }]);
    if (value.endsWith('/auth/v1/user')) return ok({ id: 'reader-id', email: 'reader@example.test' });
    if (value.includes('/rest/v1/subscriptions?')) return ok([{ status: 'active', access_ends_at: shiftDate(today, 2) + 'T00:00:00Z' }]);
    if (value.includes('/rest/v1/news_posts?')) return ok([{ id: 101, category: 'Pakistan', title_en: 'Archive story', title_ur: 'پرانی خبر', excerpt_en: 'Summary', excerpt_ur: 'خلاصہ', source_name: 'Dawn', source_url: 'https://dawn.com/story', published_on: requested, daily_rank: 1 }]);
    throw new Error('Unexpected request ' + value);
  };
  try {
    const res = responseHarness();
    await handler(request({ date: requested, lang: 'en', includeDates: '0' }, { authorization: 'Bearer premium-token' }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(JSON.parse(res.body).posts[0].id, 101);
    assert.equal(res.headers['cache-control'], 'private, no-store');
  } finally { global.fetch = original; }
}));

test('latest complete edition remains publicly readable', async () => withEnv(async () => {
  const handler = require('../api/news'), original = global.fetch;
  const today = karachiDate(), latest = shiftDate(today, -1);
  global.fetch = async url => {
    const value = String(url);
    if (value.includes('/rpc/get_latest_complete_news_date')) return ok([{ published_on: latest }]);
    if (value.includes('/rest/v1/news_posts?')) return ok([{ id: 102, category: 'Pakistan', title_en: 'Latest story', title_ur: 'تازہ خبر', excerpt_en: 'Summary', excerpt_ur: 'خلاصہ', published_on: latest, daily_rank: 1 }]);
    throw new Error('Unexpected request ' + value);
  };
  try {
    const res = responseHarness();
    await handler(request({ date: latest, lang: 'en', includeDates: '0' }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(JSON.parse(res.body).posts[0].id, 102);
    assert.equal(res.headers['cache-control'], 'public, max-age=20, s-maxage=45, stale-while-revalidate=120');
  } finally { global.fetch = original; }
}));
