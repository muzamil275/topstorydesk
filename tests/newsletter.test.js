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

test('newsletter double opt-in stores only token hashes and confirms after explicit POST', async () => {
  const names = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'RESEND_API_KEY', 'NEWSLETTER_FROM_EMAIL', 'SITE_URL'];
  const previous = Object.fromEntries(names.map(name => [name, process.env[name]]));
  Object.assign(process.env, {
    SUPABASE_URL: 'https://newsletter-test.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'server-only-test-key',
    RESEND_API_KEY: 'resend-test-key',
    NEWSLETTER_FROM_EMAIL: 'TopStoryDesk <news@example.test>',
    SITE_URL: 'https://topstorydesk.tech'
  });
  const originalFetch = global.fetch;
  const requests = [];
  let emailHtml = '';
  global.fetch = async (url, options = {}) => {
    requests.push({ url: String(url), options });
    if (String(url).startsWith('https://api.resend.com/')) {
      emailHtml = JSON.parse(options.body).html;
      return new Response('{}', { status: 200 });
    }
    if (String(url).includes('/rest/v1/newsletter_subscribers')) {
      if ((options.method || 'GET') === 'GET') return new Response('[]', { status: 200 });
      if (options.method === 'PATCH') return new Response(JSON.stringify([{ id: 1 }]), { status: 200 });
      return new Response('', { status: 201 });
    }
    throw new Error('Unexpected URL ' + url);
  };
  try {
    const subscribeRes = responseHarness();
    await newsletter(request({ action: 'subscribe', email: ' Reader@Example.com ', consent: true }), subscribeRes);
    assert.equal(subscribeRes.statusCode, 202);
    assert.match(JSON.parse(subscribeRes.body).message, /if this address can be subscribed/i);
    assert.match(emailHtml, /Confirm subscription/);
    const confirmationUrl = new URL(emailHtml.match(/href="([^"]+)">Confirm subscription/)[1]);
    const token = confirmationUrl.searchParams.get('token');
    assert.ok(token);
    const savedBody = JSON.parse(requests.find(item => item.url.includes('/rest/v1/newsletter_subscribers') && item.options.method === 'POST').options.body);
    assert.equal(savedBody.email, 'reader@example.com');
    assert.notEqual(savedBody.confirmation_token_hash, token);
    assert.equal(savedBody.status, 'pending');

    const confirmRes = responseHarness();
    await newsletter(request({ action: 'confirm', token }), confirmRes);
    assert.equal(confirmRes.statusCode, 200);
    assert.match(JSON.parse(confirmRes.body).message, /email is confirmed/i);
    const patch = requests.find(item => item.options.method === 'PATCH');
    assert.ok(patch.url.includes(newsletter.digest(token)));
    assert.equal(JSON.parse(patch.options.body).status, 'active');
  } finally {
    global.fetch = originalFetch;
    names.forEach(name => {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    });
  }
});

test('newsletter unsubscribe requires the emailed token and changes only the matching record', async () => {
  const names = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'RESEND_API_KEY', 'NEWSLETTER_FROM_EMAIL'];
  const previous = Object.fromEntries(names.map(name => [name, process.env[name]]));
  Object.assign(process.env, {
    SUPABASE_URL: 'https://newsletter-test.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'server-only-test-key',
    RESEND_API_KEY: 'resend-test-key',
    NEWSLETTER_FROM_EMAIL: 'TopStoryDesk <news@example.test>'
  });
  const originalFetch = global.fetch;
  let patchUrl = '';
  let patchBody = {};
  global.fetch = async (url, options = {}) => {
    if (String(url).includes('/rest/v1/newsletter_subscribers')) {
      patchUrl = String(url);
      patchBody = JSON.parse(options.body);
      return new Response(JSON.stringify([{ id: 2 }]), { status: 200 });
    }
    throw new Error('Unexpected URL ' + url);
  };
  try {
    const token = 'u'.repeat(43);
    const res = responseHarness();
    await newsletter(request({ action: 'unsubscribe', token }), res);
    assert.equal(res.statusCode, 200);
    assert.ok(patchUrl.includes(newsletter.digest(token)));
    assert.equal(patchBody.status, 'unsubscribed');
    assert.ok(patchBody.unsubscribed_at);
  } finally {
    global.fetch = originalFetch;
    names.forEach(name => {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    });
  }
});


test('newsletter subscription requires explicit server-verified consent', async () => {
  const names = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'RESEND_API_KEY', 'NEWSLETTER_FROM_EMAIL'];
  const previous = Object.fromEntries(names.map(name => [name, process.env[name]]));
  Object.assign(process.env, {
    SUPABASE_URL: 'https://newsletter-test.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'server-only-test-key',
    RESEND_API_KEY: 'resend-test-key',
    NEWSLETTER_FROM_EMAIL: 'TopStoryDesk <news@example.test>'
  });
  const originalFetch = global.fetch;
  let fetchCalled = false;
  global.fetch = async () => { fetchCalled = true; throw new Error('Consent must be checked before database or email access.'); };
  try {
    for (const body of [
      { action: 'subscribe', email: 'reader@example.com' },
      { action: 'subscribe', email: 'reader@example.com', consent: false }
    ]) {
      const res = responseHarness();
      await newsletter(request(body), res);
      assert.equal(res.statusCode, 400);
      assert.match(JSON.parse(res.body).error, /confirm that you agree/i);
    }
    assert.equal(fetchCalled, false);
  } finally {
    global.fetch = originalFetch;
    names.forEach(name => {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    });
  }
});
