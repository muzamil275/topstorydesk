const test = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const newsletter = require('../lib/newsletter');

function responseHarness() {
  return {
    headers: {}, statusCode: 200,
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    status(code) { this.statusCode = code; return this; },
    end(value = '') { this.body = value; }
  };
}
function request(body) {
  const req = Readable.from([JSON.stringify(body)]);
  req.method = 'POST';
  req.query = {};
  req.headers = { 'content-type': 'application/json', 'x-real-ip': 'newsletter-test' };
  req.socket = { remoteAddress: '127.0.0.1' };
  return req;
}

test('newsletter email validation rejects malformed and oversized addresses', () => {
  assert.equal(newsletter.validEmail('reader@example.com'), true);
  assert.equal(newsletter.validEmail('reader+news@example.co.uk'), true);
  assert.equal(newsletter.validEmail('not-an-email'), false);
  assert.equal(newsletter.validEmail('reader @example.com'), false);
  assert.equal(newsletter.validEmail('a'.repeat(250) + '@example.com'), false);
  assert.equal(newsletter.validEmail(null), false);
});

test('newsletter token digests are stable SHA-256 hashes, not raw tokens', () => {
  const first = newsletter.digest('a-random-confirmation-token');
  assert.equal(first, newsletter.digest('a-random-confirmation-token'));
  assert.match(first, /^[a-f0-9]{64}$/);
  assert.notEqual(first, 'a-random-confirmation-token');
});

test('newsletter endpoint fails closed until email delivery and service credentials are configured', async () => {
  const names = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'RESEND_API_KEY', 'NEWSLETTER_FROM_EMAIL'];
  const previous = Object.fromEntries(names.map(name => [name, process.env[name]]));
  names.forEach(name => delete process.env[name]);
  const originalFetch = global.fetch;
  let fetchCalled = false;
  global.fetch = async () => { fetchCalled = true; throw new Error('Unexpected network call'); };
  try {
    const res = responseHarness();
    await newsletter(request({ action: 'subscribe', email: 'reader@example.com' }), res);
    assert.equal(res.statusCode, 503);
    assert.match(JSON.parse(res.body).error, /not available yet/i);
    assert.equal(fetchCalled, false);
  } finally {
    global.fetch = originalFetch;
    names.forEach(name => {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    });
  }
});
