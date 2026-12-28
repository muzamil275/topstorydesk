const test = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const { addCalendarMonths, parseRequestBody, parseJsonBody, karachiDate, safeUrl, getUser, requireUser } = require('../lib/api');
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
function story(id, date) {
  return { id, category: 'Pakistan', title_en: 'Archive story', title_ur: 'پرانی خبر', excerpt_en: 'Summary', excerpt_ur: 'خلاصہ', source_name: 'Dawn', source_url: 'https://dawn.com/story', published_on: date, daily_rank: 1 };
}

test('temporary Supabase Auth failures do not masquerade as expired sessions', async () => withEnv(async () => {
  const original = global.fetch;
  global.fetch = async () => new Response('temporary upstream error', { status: 503 });
  const req = request({}, { authorization: 'Bearer saved-session-token' });
  try {
    await assert.rejects(getUser(req), error => error.status === 503);
    const res = responseHarness();
    await requireUser(req, res);
    assert.equal(res.statusCode, 503);
    assert.match(JSON.parse(res.body).error, /temporarily unavailable/i);
  } finally { global.fetch = original; }
}));

test('an actual invalid Supabase access token still returns 401', async () => withEnv(async () => {
  const original = global.fetch;
  global.fetch = async () => new Response('invalid token', { status: 401 });
  try {
    const res = responseHarness();
    await requireUser(request({}, { authorization: 'Bearer invalid-token' }), res);
    assert.equal(res.statusCode, 401);
  } finally { global.fetch = original; }
}));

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

test('published historical editions remain publicly readable in Basic mode', async () => withEnv(async () => {
  const handler = require('../api/news'), original = global.fetch;
  const requested = shiftDate(karachiDate(), -20);
  global.fetch = async url => {
    const value = String(url);
    if (value.includes('/rest/v1/news_posts?')) return ok([story(101, requested)]);
    throw new Error('Unexpected request ' + value);
  };
  try {
    const res = responseHarness();
    await handler(request({ date: requested, lang: 'en', includeDates: '0' }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(JSON.parse(res.body).posts[0].id, 101);
    assert.equal(res.headers['cache-control'], 'public, max-age=20, s-maxage=45, stale-while-revalidate=120');
  } finally { global.fetch = original; }
}));

test('date-list endpoint reports an upstream failure instead of a successful empty list', async () => withEnv(async () => {
  const handler = require('../api/news'), original = global.fetch;
  global.fetch = async () => new Response('database unavailable', { status: 503 });
  try {
    const res = responseHarness();
    await handler(request({ datesOnly: '1', lang: 'en' }), res);
    assert.equal(res.statusCode, 503);
    assert.match(JSON.parse(res.body).error, /dates are temporarily unavailable/i);
  } finally { global.fetch = original; }
}));

test('latest edition lookup failures do not masquerade as an empty news day', async () => withEnv(async () => {
  const handler = require('../api/news'), original = global.fetch;
  global.fetch = async url => {
    if (String(url).includes('/rpc/get_latest_complete_news_date')) return new Response('database unavailable', { status: 503 });
    if (String(url).includes('/rpc/get_available_news_dates')) return ok([]);
    throw new Error('news posts should not be queried after latest-date lookup fails');
  };
  try {
    const res = responseHarness();
    await handler(request({ lang: 'en', includeDates: '0' }), res);
    assert.equal(res.statusCode, 503);
    assert.match(JSON.parse(res.body).error, /latest news edition is temporarily unavailable/i);
  } finally { global.fetch = original; }
}));

test('latest complete edition remains publicly readable', async () => withEnv(async () => {
  const handler = require('../api/news'), original = global.fetch;
  const today = karachiDate(), latest = shiftDate(today, -1);
  global.fetch = async url => {
    const value = String(url);
    if (value.includes('/rpc/get_latest_complete_news_date')) return ok([{ published_on: latest }]);
    if (value.includes('/rest/v1/news_posts?')) return ok(Array.from({ length: 5 }, (_, index) => ({ ...story(102 + index, latest), title_en: 'Latest story ' + index, title_ur: 'تازہ خبر ' + index })));
    throw new Error('Unexpected request ' + value);
  };
  try {
    const res = responseHarness();
    await handler(request({ lang: 'en', includeDates: '0' }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(JSON.parse(res.body).posts[0].id, 102);
  } finally { global.fetch = original; }
}));

test('external URL validation rejects non-HTTPS and credential-bearing URLs', () => {
  assert.equal(safeUrl('https://dawn.com/news'), 'https://dawn.com/news');
  assert.equal(safeUrl('http://dawn.com/news'), null);
  assert.equal(safeUrl('https://trusted.example@evil.example/news'), null);
  assert.equal(safeUrl('https://user:password@dawn.com/news'), null);
});

test('subscription GET fails closed when Supabase returns a non-array row payload', async () => withEnv(async () => {
  const handler = require('../api/subscription'), original = global.fetch;
  global.fetch = async url => String(url).endsWith('/auth/v1/user')
    ? ok({ id: 'user-id', email: 'customer@example.test' })
    : ok({ error: 'unexpected object response' });
  try {
    const res = responseHarness();
    await handler({ method: 'GET', query: {}, headers: { authorization: 'Bearer user-token' } }, res);
    assert.equal(res.statusCode, 503);
  } finally { global.fetch = original; }
}));

test('subscription POST fails closed when Supabase returns a non-array row payload', async () => withEnv(async () => {
  const handler = require('../api/subscription'), original = global.fetch;
  global.fetch = async url => String(url).endsWith('/auth/v1/user')
    ? ok({ id: 'user-id', email: 'customer@example.test' })
    : ok({ error: 'unexpected object response' });
  try {
    const res = responseHarness();
    await handler({ method: 'POST', query: {}, headers: { authorization: 'Bearer user-token' } }, res);
    assert.equal(res.statusCode, 503);
  } finally { global.fetch = original; }
}));

test('news endpoint preserves only valid same-origin generated image paths', async () => withEnv(async () => {
  const handler = require('../api/news'), original = global.fetch;
  const requested = shiftDate(karachiDate(), -20);
  global.fetch = async url => {
    if (String(url).includes('/rest/v1/news_posts?')) return ok([{ ...story(220, requested), image_url: '/api/news-image?id=220' }]);
    throw new Error('Unexpected request ' + url);
  };
  try {
    const res = responseHarness();
    await handler(request({ date: requested, lang: 'en', includeDates: '0' }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(JSON.parse(res.body).posts[0].image_url, '/api/news-image?id=220');
  } finally { global.fetch = original; }
}));

test('owner Premium dashboard uses the deployed schema without a nonexistent profiles table', async () => withEnv(async () => {
  const handler = require('../api/admin/subscriptions'), original = global.fetch, requests = [];
  global.fetch = async url => {
    const value = String(url);
    requests.push(value);
    if (value.endsWith('/auth/v1/user')) return ok({ id: 'owner-id', email: 'owner@example.test' });
    if (value.includes('/rest/v1/subscriptions?select=id,user_id')) {
      return ok([{ id: 7, user_id: 'customer-id', plan: 'premium', status: 'active', access_ends_at: '2027-01-01T00:00:00Z', created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' }]);
    }
    throw new Error('Unexpected request ' + value);
  };
  try {
    const res = responseHarness();
    await handler({ method: 'GET', query: {}, headers: { authorization: 'Bearer owner-token', 'x-real-ip': 'owner-test' } }, res);
    const data = JSON.parse(res.body);
    assert.equal(res.statusCode, 200);
    assert.equal(data.customers[0].display_name, 'User customer');
    assert.equal(data.counts.active, 1);
    assert.equal(requests.some(url => url.includes('/profiles?')), false);
  } finally { global.fetch = original; }
}));


test('normal news requests fail closed when available archive dates cannot be loaded', async () => withEnv(async () => {
  const handler = require('../api/news'), original = global.fetch;
  const latest = shiftDate(karachiDate(), -1);
  global.fetch = async url => {
    const value = String(url);
    if (value.includes('/rpc/get_latest_complete_news_date')) return ok([{ published_on: latest }]);
    if (value.includes('/rpc/get_available_news_dates')) return new Response('database unavailable', { status: 503 });
    throw new Error('News posts should not be queried after archive date lookup fails');
  };
  try {
    const res = responseHarness();
    await handler(request({ lang: 'en' }), res);
    assert.equal(res.statusCode, 503);
    assert.match(JSON.parse(res.body).error, /available news dates are temporarily unavailable/i);
  } finally { global.fetch = original; }
}));

test('Latest date search explicitly excludes category stories ranked above five', async () => withEnv(async () => {
  const handler = require('../api/news'), original = global.fetch;
  const selectedDate = '2026-12-19';
  let postsUrl = '';
  global.fetch = async url => {
    const value = String(url);
    if (value.includes('/rpc/get_available_news_dates')) return ok([{ published_on: selectedDate }]);
    if (value.includes('/rest/v1/news_posts?')) {
      postsUrl = value;
      const allRows = [
        { ...story(720, selectedDate), daily_rank: 1 },
        { ...story(721, selectedDate), daily_rank: 6 },
        { ...story(722, selectedDate), daily_rank: 12 }
      ];
      const rows = allRows.filter(row => row.daily_rank >= 1 && row.daily_rank <= 5);
      return new Response(JSON.stringify(rows), { status: 200, headers: { 'content-range': '0-0/1' } });
    }
    throw new Error('Unexpected request ' + value);
  };
  try {
    const res = responseHarness();
    await handler(request({ date: selectedDate, lang: 'en' }), res);
    const data = JSON.parse(res.body);
    assert.equal(res.statusCode, 200);
    assert.equal(data.posts.length, 1);
    assert.equal(data.posts[0].daily_rank, 1);
    assert.ok(postsUrl.includes('daily_rank=gte.1'));
    assert.ok(postsUrl.includes('daily_rank=lte.5'));
  } finally { global.fetch = original; }
}));

test('Popular News rejects a malformed successful database payload instead of returning an empty feed', async () => withEnv(async () => {
  const handler = require('../api/news'), original = global.fetch;
  global.fetch = async url => {
    if (String(url).includes('/rest/v1/popular_news?')) return ok({ message: 'unexpected object response' });
    throw new Error('Unexpected request ' + url);
  };
  try {
    const res = responseHarness();
    await handler(request({ popular: '1', window: '24h' }), res);
    assert.equal(res.statusCode, 503);
    assert.match(JSON.parse(res.body).error, /popular news is temporarily unavailable/i);
  } finally { global.fetch = original; }
}));


test('user Premium cancellation calls the secured ownership-checking RPC', async () => withEnv(async () => {
  const handler = require('../api/subscription'), original = global.fetch, requests = [];
  const expiry = '2027-01-15T00:00:00.000Z';
  global.fetch = async (url, init = {}) => {
    const value = String(url);
    requests.push({ url: value, method: init.method || 'GET', authorization: new Headers(init.headers || {}).get('Authorization') });
    if (value.endsWith('/auth/v1/user')) return ok({ id: 'customer-id', email: 'customer@example.test' });
    if (value.includes('/rest/v1/subscriptions?')) return ok([{ id: 9, plan: 'premium', status: 'active', access_ends_at: expiry }]);
    if (value.endsWith('/rest/v1/rpc/cancel_own_subscription')) return ok([{ status: 'cancelled', access_ends_at: expiry }]);
    throw new Error('Unexpected request ' + value);
  };
  try {
    const res = responseHarness();
    await handler({ method: 'POST', query: {}, headers: { authorization: 'Bearer customer-token' } }, res);
    const data = JSON.parse(res.body);
    assert.equal(res.statusCode, 200);
    assert.equal(data.status, 'cancelled');
    assert.equal(data.access_ends_at, expiry);
    assert.ok(requests.some(item => item.url.endsWith('/rest/v1/rpc/cancel_own_subscription') && item.method === 'POST' && item.authorization === 'Bearer customer-token'));
    assert.equal(requests.some(item => item.url.includes('/rest/v1/subscriptions?id=eq.') && item.method === 'PATCH'), false);
  } finally { global.fetch = original; }
}));

test('user Premium cancellation does not report success when the cancellation RPC returns no row', async () => withEnv(async () => {
  const handler = require('../api/subscription'), original = global.fetch;
  global.fetch = async (url) => {
    const value = String(url);
    if (value.endsWith('/auth/v1/user')) return ok({ id: 'customer-id', email: 'customer@example.test' });
    if (value.includes('/rest/v1/subscriptions?')) return ok([{ id: 9, plan: 'premium', status: 'active', access_ends_at: '2027-01-15T00:00:00.000Z' }]);
    if (value.endsWith('/rest/v1/rpc/cancel_own_subscription')) return ok([]);
    throw new Error('Unexpected request ' + value);
  };
  try {
    const res = responseHarness();
    await handler({ method: 'POST', query: {}, headers: { authorization: 'Bearer customer-token' } }, res);
    assert.equal(res.statusCode, 409);
    assert.match(JSON.parse(res.body).error, /could not be cancelled/i);
  } finally { global.fetch = original; }
}));


test('generated news image reports database outages as temporary service errors', async () => withEnv(async () => {
  const handler = require('../api/news-image'), original = global.fetch;
  global.fetch = async () => new Response('database unavailable', { status: 503 });
  try {
    const res = responseHarness();
    await handler({ method: 'GET', query: { id: '123' }, headers: {} }, res);
    assert.equal(res.statusCode, 503);
    assert.match(JSON.parse(res.body).error, /temporarily unavailable/i);
  } finally { global.fetch = original; }
}));

test('generated news image still reports a genuinely missing story as 404', async () => withEnv(async () => {
  const handler = require('../api/news-image'), original = global.fetch;
  global.fetch = async () => ok([]);
  try {
    const res = responseHarness();
    await handler({ method: 'GET', query: { id: '123' }, headers: {} }, res);
    assert.equal(res.statusCode, 404);
  } finally { global.fetch = original; }
}));

test('owner payment proof distinguishes missing files from storage outages', async () => withEnv(async () => {
  const handler = require('../api/admin/payment'), original = global.fetch;
  global.fetch = async (url) => {
    const value = String(url);
    if (value.endsWith('/auth/v1/user')) return ok({ id: 'owner-id', email: 'owner@example.test' });
    if (value.includes('/rest/v1/payments?id=eq.55')) return ok([{ proof_path: 'customer-id/proof.pdf' }]);
    if (value.includes('/storage/v1/object/payment-proofs/')) return new Response('storage unavailable', { status: 503 });
    throw new Error('Unexpected request ' + value);
  };
  try {
    const res = responseHarness();
    await handler({ method: 'GET', query: { id: '55' }, headers: { authorization: 'Bearer owner-token' } }, res);
    assert.equal(res.statusCode, 503);
    assert.match(JSON.parse(res.body).error, /storage is temporarily unavailable/i);
  } finally { global.fetch = original; }
}));


test('owner news update returns 404 when the requested story was not updated', async () => withEnv(async () => {
  const handler = require('../api/admin/news'), original = global.fetch;
  global.fetch = async (url, init = {}) => {
    const value = String(url);
    if (value.endsWith('/auth/v1/user')) return ok({ id: 'owner-id', email: 'owner@example.test' });
    if (value.includes('/rest/v1/news_posts?id=eq.77')) {
      assert.equal(init.method, 'PATCH');
      assert.equal(new Headers(init.headers || {}).get('Prefer'), 'return=representation');
      assert.equal(JSON.parse(init.body).section, 'world');
      return ok([]);
    }
    throw new Error('Unexpected request ' + value);
  };
  try {
    const res = responseHarness();
    await handler({
      method: 'PATCH', query: { id: '77' },
      headers: { authorization: 'Bearer owner-token' },
      body: { category: 'World', titleEn: 'Title', titleUr: 'عنوان', excerptEn: 'Summary', excerptUr: 'خلاصہ', imageUrl: '', sourceName: 'Dawn', sourceUrl: 'https://www.dawn.com/news/1', dailyRank: 1 }
    }, res);
    assert.equal(res.statusCode, 404);
  } finally { global.fetch = original; }
}));

test('owner news deletion returns 404 when no current-edition story was deleted', async () => withEnv(async () => {
  const handler = require('../api/admin/news'), original = global.fetch;
  global.fetch = async (url, init = {}) => {
    const value = String(url);
    if (value.endsWith('/auth/v1/user')) return ok({ id: 'owner-id', email: 'owner@example.test' });
    if (value.includes('/rest/v1/news_posts?id=eq.77')) {
      assert.equal(init.method, 'DELETE');
      assert.equal(new Headers(init.headers || {}).get('Prefer'), 'return=representation');
      return ok([]);
    }
    throw new Error('Unexpected request ' + value);
  };
  try {
    const res = responseHarness();
    await handler({ method: 'DELETE', query: { id: '77' }, headers: { authorization: 'Bearer owner-token' } }, res);
    assert.equal(res.statusCode, 404);
  } finally { global.fetch = original; }
}));

test('owner news list rejects malformed successful database payloads', async () => withEnv(async () => {
  const handler = require('../api/admin/news'), original = global.fetch;
  global.fetch = async url => String(url).endsWith('/auth/v1/user')
    ? ok({ id: 'owner-id', email: 'owner@example.test' })
    : ok({ message: 'unexpected object response' });
  try {
    const res = responseHarness();
    await handler({ method: 'GET', query: {}, headers: { authorization: 'Bearer owner-token' } }, res);
    assert.equal(res.statusCode, 503);
  } finally { global.fetch = original; }
}));

test('24-hour Popular News does not present an older weekly snapshot as current', async () => withEnv(async () => {
  const handler = require('../api/news'), original = global.fetch;
  const staleDate = shiftDate(karachiDate(), -2);
  global.fetch = async url => {
    if (String(url).includes('/rest/v1/popular_news?')) return ok([{
      trend_date: staleDate, country: 'Pakistan', google_query: 'stale trend',
      category: 'Pakistan', title_en: 'Old trend', title_ur: 'پرانا رجحان',
      excerpt_en: 'Old summary', excerpt_ur: 'پرانا خلاصہ',
      source_name: 'Dawn', source_url: 'https://dawn.com/story',
      image_url: null, daily_rank: 1, created_at: staleDate + 'T08:00:00Z',
      updated_at: staleDate + 'T08:00:00Z', approx_traffic: '10K'
    }]);
    throw new Error('Unexpected request ' + url);
  };
  try {
    const res = responseHarness();
    await handler(request({ popular: '1', window: '24h' }), res);
    const data = JSON.parse(res.body);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(data.stories, []);
    assert.equal(data.date, null);
    assert.equal(data.updated_at, null);
  } finally { global.fetch = original; }
}));


test('category pagination rejects malformed, fractional, zero, and out-of-range page values', async () => withEnv(async () => {
  const handler = require('../api/news');
  const invalidPages = ['0', '-1', '1abc', '1.5', '10001', '999999999999999999999999'];
  for (const page of invalidPages) {
    const res = responseHarness();
    await handler(request({ section: 'pakistan', page, lang: 'en' }), res);
    assert.equal(res.statusCode, 400, 'Expected page=' + page + ' to be rejected.');
  }
}));

test('category section API returns a paginated published feed with generated image fallback', async () => withEnv(async () => {
  const handler = require('../api/news'), original = global.fetch;
  const posts = Array.from({ length: 10 }, (_, index) => ({ ...story(500 + index, '2026-12-13'), section: 'pakistan', daily_rank: 6 + index, image_url: null }));
  let requestedUrl = '';
  global.fetch = async url => {
    requestedUrl = String(url);
    return new Response(JSON.stringify(posts), { status: 200, headers: { 'content-range': '0-9/21' } });
  };
  try {
    const res = responseHarness();
    await handler(request({ section: 'pakistan', page: '1', lang: 'en' }), res);
    const data = JSON.parse(res.body);
    assert.equal(res.statusCode, 200);
    assert.equal(data.section, 'pakistan');
    assert.equal(data.posts.length, 10);
    assert.equal(data.totalPages, 3);
    assert.equal(data.posts[0].image_url, '/api/news-image?id=500');
    assert.ok(requestedUrl.includes('/rest/v1/news_pakistan?'));
    assert.ok(!requestedUrl.includes('daily_rank=gt.5'));
    assert.ok(data.posts.every(post => post.daily_rank > 5));
    assert.ok(requestedUrl.includes('limit=11&offset=0'));
  } finally { global.fetch = original; }
}));

test('historical category date search keeps all eligible stories without a daily-rank cutoff', async () => withEnv(async () => {
  const handler = require('../api/news'), original = global.fetch;
  const selectedDate = '2026-12-19';
  let requestedUrl = '';
  global.fetch = async url => {
    requestedUrl = String(url);
    return new Response(JSON.stringify([{ ...story(650, selectedDate), section: 'sports', daily_rank: 10 }]), {
      status: 200,
      headers: { 'content-range': '0-0/1' }
    });
  };
  try {
    const res = responseHarness();
    await handler(request({ section: 'sports', date: selectedDate, page: '1', lang: 'en' }), res);
    const data = JSON.parse(res.body);
    assert.equal(res.statusCode, 200);
    assert.equal(data.date, selectedDate);
    assert.equal(data.posts.length, 1);
    assert.equal(data.posts[0].daily_rank, 10);
    assert.ok(requestedUrl.includes('/rest/v1/news_sports?'));
    assert.ok(requestedUrl.includes('published_on=eq.' + selectedDate));
    assert.ok(!requestedUrl.includes('daily_rank='));
  } finally { global.fetch = original; }
}));

test('archive date search returns all published stories for the selected date', async () => withEnv(async () => {
  const handler = require('../api/news'), original = global.fetch;
  const selectedDate = '2026-12-13';
  let requestedUrl = '';
  global.fetch = async url => {
    requestedUrl = String(url);
    return new Response(JSON.stringify([
      { ...story(710, selectedDate), daily_rank: 1 },
      { ...story(711, selectedDate), daily_rank: 8 },
      { ...story(712, selectedDate), daily_rank: 13 }
    ]), { status: 200, headers: { 'content-range': '0-2/3' } });
  };
  try {
    const res = responseHarness();
    await handler(request({ section: 'archive', date: selectedDate, page: '1', lang: 'en' }), res);
    const data = JSON.parse(res.body);
    assert.equal(res.statusCode, 200);
    assert.equal(data.date, selectedDate);
    assert.equal(data.posts.length, 3);
    assert.ok(requestedUrl.includes('/rest/v1/news_archive?'));
    assert.ok(requestedUrl.includes('published_on=eq.' + selectedDate));
    assert.ok(!requestedUrl.includes('daily_rank='));
  } finally { global.fetch = original; }
}));

test('news archive section uses the full historical view and numbered pagination', async () => withEnv(async () => {
  const handler = require('../api/news'), original = global.fetch;
  let requestedUrl = '';
  global.fetch = async url => {
    requestedUrl = String(url);
    return new Response(JSON.stringify([story(700, '2026-09-01')]), { status: 200, headers: { 'content-range': '10-19/520' } });
  };
  try {
    const res = responseHarness();
    await handler(request({ section: 'archive', page: '2', lang: 'ur' }), res);
    const data = JSON.parse(res.body);
    assert.equal(res.statusCode, 200);
    assert.equal(data.section, 'archive');
    assert.equal(data.page, 2);
    assert.equal(data.totalPages, 52);
    assert.ok(requestedUrl.includes('/rest/v1/news_archive?'));
    assert.ok(requestedUrl.includes('limit=11&offset=10'));
    assert.ok(!requestedUrl.includes('daily_rank='));
  } finally { global.fetch = original; }
}));

test('latest category endpoint reads the five-story latest view', async () => withEnv(async () => {
  const handler = require('../api/news'), original = global.fetch;
  const latest = Array.from({ length: 5 }, (_, index) => ({ ...story(800 + index, '2026-12-13'), section: 'pakistan', daily_rank: index + 1 }));
  const requests = [];
  global.fetch = async url => {
    const value = String(url);
    requests.push(value);
    if (value.includes('/rest/v1/news_latest?select=published_on')) return ok([{ published_on: '2026-12-13' }]);
    if (value.includes('/rest/v1/news_latest?select=id')) return new Response(JSON.stringify(latest), { status: 200, headers: { 'content-range': '0-4/5' } });
    throw new Error('Unexpected request ' + value);
  };
  try {
    const res = responseHarness();
    await handler(request({ section: 'latest', lang: 'en' }), res);
    const data = JSON.parse(res.body);
    assert.equal(res.statusCode, 200);
    assert.equal(data.posts.length, 5);
    assert.equal(data.totalPages, 1);
    assert.ok(requests.some(value => value.includes('daily_rank=gte.1&daily_rank=lte.5')));
  } finally { global.fetch = original; }
}));

test('story route returns bilingual HTML metadata from the existing news function', async () => withEnv(async () => {
  const handler = require('../api/news'), original = global.fetch;
  global.fetch = async url => {
    if (String(url).includes('/rest/v1/news_posts?id=eq.902')) {
      return ok([{ id: 902, category: 'Pakistan', title_en: 'Story title', title_ur: 'خبر کا عنوان', excerpt_en: 'Summary', excerpt_ur: 'خلاصہ', source_name: 'Dawn', source_url: 'https://dawn.com/story', published_on: '2026-12-13' }]);
    }
    throw new Error('Unexpected request ' + url);
  };
  try {
    const res = responseHarness();
    await handler(request({ story: '902', lang: 'ur' }), res);
    assert.equal(res.statusCode, 200);
    assert.match(res.headers['content-type'], /text\/html/i);
    assert.match(res.body, /lang="ur-PK" dir="rtl"/);
    assert.match(res.body, /خبر کا عنوان/);
    assert.match(res.body, /https:\/\/dawn.com\/story/);
    assert.match(res.body, /fetch\("\/api\/reader\?action=view"/);
    assert.match(res.body, /JSON\.stringify\(\{storyId:"902"\}\)/);
  } finally { global.fetch = original; }
}));


test('story HTML includes source attribution, edition navigation, related stories and social sharing', async () => withEnv(async () => {
  const handler = require('../api/news'), original = global.fetch;
  const date = '2026-12-17';
  global.fetch = async url => {
    const value = String(url);
    if (value.includes('/rest/v1/news_posts?id=eq.101')) {
      return ok([{ ...story(101, date), section: 'pakistan', daily_rank: 2, image_url: 'https://images.example.test/story.jpg', source_url: 'https://www.dawn.com/news/example', source_name: 'Dawn' }]);
    }
    if (value.includes('/rest/v1/news_posts?published_on=eq.' + date)) {
      return ok([
        { id: 100, daily_rank: 1, title_en: 'Previous story', title_ur: 'پچھلی خبر' },
        { id: 101, daily_rank: 2, title_en: 'Archive story', title_ur: 'پرانی خبر' },
        { id: 102, daily_rank: 3, title_en: 'Next story', title_ur: 'اگلی خبر' }
      ]);
    }
    throw new Error('Unexpected request ' + value);
  };
  try {
    const res = responseHarness();
    await handler(request({ story: '101', lang: 'en' }, { 'x-real-ip': 'story-page-feature-test' }), res);
    assert.equal(res.statusCode, 200);
    assert.match(res.body, /rel="noopener noreferrer"/);
    assert.match(res.body, /WhatsApp/);
    assert.match(res.body, />X</);
    assert.match(res.body, /Copy link/);
    assert.match(res.body, /Previous story/);
    assert.match(res.body, /Next story/);
    assert.match(res.body, /Related stories/);
    assert.match(res.body, /record_news_post_view|action=view/);
  } finally { global.fetch = original; }
}));


test('owner news publishing stores the explicit section derived from its category', async () => withEnv(async () => {
  const handler = require('../api/admin/news'), original = global.fetch;
  let inserted = null;
  global.fetch = async (url, init = {}) => {
    const value = String(url);
    if (value.endsWith('/auth/v1/user')) return ok({ id: 'owner-id', email: 'owner@example.test' });
    if (value.endsWith('/rest/v1/news_posts') && init.method === 'POST') {
      inserted = JSON.parse(init.body);
      return ok([{ id: 78 }]);
    }
    throw new Error('Unexpected request ' + value);
  };
  try {
    const res = responseHarness();
    await handler({
      method: 'POST',
      query: {},
      headers: { authorization: 'Bearer owner-token' },
      body: {
        category: 'World',
        titleEn: 'World headline',
        titleUr: 'عالمی خبر',
        excerptEn: 'World summary',
        excerptUr: 'عالمی خلاصہ',
        imageUrl: 'https://images.example.test/story.jpg',
        sourceName: 'Dawn',
        sourceUrl: 'https://dawn.com/story',
        dailyRank: 1
      }
    }, res);
    assert.equal(res.statusCode, 201);
    assert.equal(inserted.section, 'world');
    assert.equal(inserted.category, 'World');
  } finally { global.fetch = original; }
}));

test('latest section uses the archive view when a historical date is selected', async () => withEnv(async () => {
  const handler = require('../api/news'), original = global.fetch;
  const selectedDate = '2026-12-12';
  const selectedEdition = Array.from({ length: 5 }, (_, index) => ({
    ...story(900 + index, selectedDate),
    section: 'pakistan',
    daily_rank: index + 1
  }));
  let requestedUrl = '';
  global.fetch = async url => {
    requestedUrl = String(url);
    if (requestedUrl.includes('/rest/v1/news_archive?')) {
      return new Response(JSON.stringify(selectedEdition), {
        status: 200,
        headers: { 'content-range': '0-4/5' }
      });
    }
    throw new Error('Unexpected request ' + requestedUrl);
  };
  try {
    const res = responseHarness();
    await handler(request({ section: 'latest', date: selectedDate, lang: 'en' }), res);
    const data = JSON.parse(res.body);
    assert.equal(res.statusCode, 200);
    assert.equal(data.date, selectedDate);
    assert.equal(data.posts.length, 5);
    assert.ok(requestedUrl.includes('/rest/v1/news_archive?'));
    assert.ok(requestedUrl.includes('published_on=eq.' + selectedDate));
    assert.ok(requestedUrl.includes('daily_rank=gte.1&daily_rank=lte.5'));
  } finally { global.fetch = original; }
}));

test('story route treats malformed successful database responses as temporary failures', async () => withEnv(async () => {
  const handler = require('../api/news');
  const original = global.fetch;
  global.fetch = async () => ok({ unexpected: 'object instead of rows' });
  try {
    const res = responseHarness();
    await handler(request({ story: '123', lang: 'en' }), res);
    assert.equal(res.statusCode, 503);
    assert.match(res.body, /News temporarily unavailable/);
  } finally {
    global.fetch = original;
  }
}));


test('shared JSON body parser handles framework objects, JSON strings and malformed input', async () => {
  assert.deepEqual(await parseJsonBody({ body: { action: 'contact' } }), { action: 'contact' });
  assert.deepEqual(await parseJsonBody({ body: '{"action":"newsletter"}' }), { action: 'newsletter' });
  await assert.rejects(
    parseJsonBody({ body: '{invalid json' }, 'Invalid form data.'),
    error => error.statusCode === 400 && error.message === 'Invalid form data.'
  );

  const stream = Readable.from(['{"email":"reader@example.com"}']);
  stream.headers = { 'content-type': 'application/json' };
  const parsed = await parseJsonBody(stream);
  assert.deepEqual(parsed, { email: 'reader@example.com' });
});


test('Popular News serves the previous Karachi calendar day and keeps five unique ranks per country', async () => withEnv(async () => {
  const handler = require('../api/news'), original = global.fetch;
  const yesterday = shiftDate(karachiDate(), -1);
  const today = karachiDate();
  const stamp = yesterday + 'T14:00:00.000Z';
  const rows = [
    { trend_date: yesterday, country: 'Pakistan', daily_rank: 1, google_query: 'Pakistan query 1', title_en: 'Pakistan one', title_ur: 'پاکستان ایک', excerpt_en: 'Summary', excerpt_ur: 'خلاصہ', source_name: 'Dawn', source_url: 'https://dawn.com/1', image_url: 'https://images.example.test/1.jpg', created_at: stamp, updated_at: stamp },
    { trend_date: yesterday, country: 'Pakistan', daily_rank: 1, google_query: 'Pakistan query 1 duplicate', title_en: 'Older duplicate', title_ur: 'پرانا نقل', excerpt_en: 'Summary', excerpt_ur: 'خلاصہ', source_name: 'Dawn', source_url: 'https://dawn.com/old', image_url: 'https://images.example.test/old.jpg', created_at: stamp, updated_at: yesterday + 'T13:00:00.000Z' },
    { trend_date: yesterday, country: 'Pakistan', daily_rank: 2, google_query: 'Pakistan query 2', title_en: 'Pakistan two', title_ur: 'پاکستان دو', excerpt_en: 'Summary', excerpt_ur: 'خلاصہ', source_name: 'Dawn', source_url: 'https://dawn.com/2', image_url: 'https://images.example.test/2.jpg', created_at: stamp, updated_at: stamp },
    { trend_date: yesterday, country: 'Pakistan', daily_rank: 3, google_query: 'Pakistan query 3', title_en: 'Pakistan three', title_ur: 'پاکستان تین', excerpt_en: 'Summary', excerpt_ur: 'خلاصہ', source_name: 'Dawn', source_url: 'https://dawn.com/3', image_url: 'https://images.example.test/3.jpg', created_at: stamp, updated_at: stamp },
    { trend_date: yesterday, country: 'India', daily_rank: 1, google_query: 'India query 1', title_en: 'India one', title_ur: 'بھارت ایک', excerpt_en: 'Summary', excerpt_ur: 'خلاصہ', source_name: 'Dawn', source_url: 'https://dawn.com/4', image_url: 'https://images.example.test/4.jpg', created_at: stamp, updated_at: stamp },
    { trend_date: yesterday, country: 'India', daily_rank: 2, google_query: 'India query 2', title_en: 'India two', title_ur: 'بھارت دو', excerpt_en: 'Summary', excerpt_ur: 'خلاصہ', source_name: 'Dawn', source_url: 'https://dawn.com/5', image_url: 'https://images.example.test/5.jpg', created_at: stamp, updated_at: stamp },
    { trend_date: today, country: 'Pakistan', daily_rank: 1, google_query: 'Today query', title_en: 'Today only', title_ur: 'آج کی خبر', excerpt_en: 'Summary', excerpt_ur: 'خلاصہ', source_name: 'Dawn', source_url: 'https://dawn.com/today', image_url: 'https://images.example.test/today.jpg', created_at: today + 'T14:00:00.000Z', updated_at: today + 'T14:00:00.000Z' }
  ];
  let requestedUrl = '';
  global.fetch = async url => {
    requestedUrl = String(url);
    return ok(rows);
  };
  try {
    const res = responseHarness();
    await handler(request({ popular: '1', window: '24h' }), res);
    const data = JSON.parse(res.body);
    assert.equal(res.statusCode, 200);
    assert.ok(requestedUrl.includes('trend_date=lte.' + today));
    assert.ok(requestedUrl.includes('trend_date=gte.' + shiftDate(yesterday, -6)));
    assert.equal(data.date, yesterday);
    assert.equal(data.stories.length, 5);
    assert.ok(data.stories.every(row => row.trend_date === yesterday));
    assert.equal(data.stories.some(row => row.title_en === 'Older duplicate' || row.title_en === 'Today only'), false);
    for (const country of ['Pakistan', 'India']) {
      const ranks = data.stories.filter(row => row.country === country).map(row => row.daily_rank);
      assert.equal(new Set(ranks).size, ranks.length);
      assert.ok(ranks.every(rank => rank >= 1 && rank <= 5));
    }
  } finally { global.fetch = original; }
}));


test('Popular News archive returns saved snapshots from September 3 through today with pagination', async () => withEnv(async () => {
  const handler = require('../api/news'), original = global.fetch;
  const today = karachiDate();
  const yesterday = shiftDate(today, -1);
  const olderDate = shiftDate(yesterday, -1);
  const rows = [];
  rows.push({
    trend_date: today, country: 'Pakistan', daily_rank: 1,
    google_query: 'Pakistan current-day archive query',
    title_en: 'Today Pakistan snapshot', title_ur: 'آج پاکستان کا محفوظ شدہ رجحان',
    excerpt_en: 'Today summary', excerpt_ur: 'آج کا خلاصہ',
    source_name: 'Dawn', source_url: 'https://dawn.com/today-archive',
    image_url: 'https://images.example.test/today-archive.jpg'
  });
  for (const country of ['India', 'Pakistan']) {
    for (let rank = 1; rank <= 5; rank += 1) {
      rows.push({
        trend_date: yesterday, country, daily_rank: rank,
        google_query: country + ' yesterday query ' + rank,
        title_en: country + ' yesterday ' + rank, title_ur: 'گزشتہ روز ' + rank,
        excerpt_en: 'Yesterday summary', excerpt_ur: 'گزشتہ روز کا خلاصہ',
        source_name: 'Dawn', source_url: 'https://dawn.com/yesterday-' + country + '-' + rank,
        image_url: 'https://images.example.test/yesterday-' + country + '-' + rank + '.jpg'
      });
    }
  }
  rows.push({
    trend_date: olderDate, country: 'Pakistan', daily_rank: 1,
    google_query: 'Pakistan older query', title_en: 'Older Pakistan story',
    title_ur: 'پاکستان کی پرانی خبر', excerpt_en: 'Older summary', excerpt_ur: 'پرانا خلاصہ',
    source_name: 'Dawn', source_url: 'https://dawn.com/older', image_url: 'https://images.example.test/older.jpg'
  });
  let requestedUrl = '';
  global.fetch = async url => {
    requestedUrl = String(url);
    return ok(rows);
  };
  try {
    const res = responseHarness();
    await handler(request({ popular: '1', window: 'archive', page: '2' }), res);
    const data = JSON.parse(res.body);
    assert.equal(res.statusCode, 200);
    assert.ok(requestedUrl.includes('trend_date=gte.2026-09-03'));
    assert.ok(requestedUrl.includes('trend_date=lte.' + yesterday));
    assert.equal(data.window, 'archive');
    assert.equal(data.range_start, '2026-09-03');
    assert.equal(data.range_end, today);
    assert.equal(data.date, today);
    assert.equal(data.page, 2);
    assert.equal(data.page_size, 10);
    assert.equal(data.total_stories, 12);
    assert.equal(data.total_pages, 2);
    assert.equal(data.stories.length, 2);
    assert.equal(data.stories[0].trend_date, yesterday);
    assert.equal(data.stories.at(-1).trend_date, olderDate);
    assert.equal(data.stories.at(-1).title_en, 'Older Pakistan story');
    assert.ok(data.missing_dates.includes('2026-09-03'));
  } finally { global.fetch = original; }
}));
