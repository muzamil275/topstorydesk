const test = require('node:test');
const assert = require('node:assert/strict');

function makeEdition(date) {
  return Array.from({ length: 5 }, (_, index) => ({
    id: String(index + 1),
    category: 'Pakistan',
    section: 'pakistan',
    title_en: 'Verified headline ' + (index + 1),
    title_ur: 'تصدیق شدہ سرخی ' + (index + 1),
    excerpt_en: 'A concise factual summary for story ' + (index + 1) + '.',
    excerpt_ur: 'خبر ' + (index + 1) + ' کا مختصر خلاصہ۔',
    source_name: 'Dawn',
    source_url: 'https://www.dawn.com/news/' + (index + 1),
    published_on: date,
    daily_rank: index + 1
  }));
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

function withEnvironment(callback) {
  const names = [
    'SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY',
    'RESEND_API_KEY',
    'NEWSLETTER_FROM_EMAIL',
    'NEWSLETTER_UNSUBSCRIBE_SECRET',
    'SITE_URL'
  ];
  const previous = Object.fromEntries(names.map(name => [name, process.env[name]]));

  Object.assign(process.env, {
    SUPABASE_URL: 'https://newsletter-test.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'test-service-role-key',
    RESEND_API_KEY: 'test-resend-key',
    NEWSLETTER_FROM_EMAIL: 'briefing@topstorydesk.tech',
    NEWSLETTER_UNSUBSCRIBE_SECRET: 'test-newsletter-unsubscribe-secret',
    SITE_URL: 'https://topstorydesk.tech'
  });

  return Promise.resolve()
    .then(callback)
    .finally(() => {
      names.forEach(name => {
        if (previous[name] === undefined) {
          delete process.env[name];
        } else {
          process.env[name] = previous[name];
        }
      });
    });
}

test('daily newsletter sends exactly one bilingual Top 5 and records provider delivery', async () => withEnvironment(async () => {
  const { sendDailyBriefing } = require('../lib/newsletter-delivery');
  const originalFetch = global.fetch;
  const requests = [];
  let emailPayload = null;

  global.fetch = async (url, init = {}) => {
    const target = String(url);
    requests.push({ url: target, init });

    if (target.includes('/news_posts?')) {
      return jsonResponse(makeEdition('2026-12-20'));
    }

    if (target.includes('/newsletter_subscribers?')) {
      return jsonResponse([{
        id: '9',
        email: 'reader@example.com',
        status: 'active'
      }]);
    }

    if (target.includes('/newsletter_delivery_log?on_conflict=')) {
      return jsonResponse([{
        id: '1',
        subscriber_id: 9,
        edition_date: '2026-12-20',
        status: 'queued'
      }]);
    }

    if (target.includes('/newsletter_delivery_log?') && init.method === 'PATCH') {
      const update = JSON.parse(init.body);
      if (update.status === 'sending') {
        return jsonResponse([{ id: '1', status: 'sending' }]);
      }
      if (update.status === 'sent') {
        assert.equal(update.provider_message_id, 'resend-message-123');
        return jsonResponse([{ id: '1', status: 'sent' }]);
      }
      throw new Error('Unexpected delivery-log update: ' + JSON.stringify(update));
    }

    if (target === 'https://api.resend.com/emails') {
      emailPayload = JSON.parse(init.body);
      assert.equal(init.headers.Authorization, 'Bearer test-resend-key');
      return jsonResponse({ id: 'resend-message-123' });
    }

    throw new Error('Unexpected request: ' + target);
  };

  try {
    const result = await sendDailyBriefing('2026-12-20');

    assert.deepEqual(result, {
      editionDate: '2026-12-20',
      subscribers: 1,
      sent: 1,
      failed: 0,
      skipped: 0
    });

    assert.equal(emailPayload.to[0], 'reader@example.com');
    assert.match(emailPayload.subject, /2026-12-20/);
    assert.match(emailPayload.html, /Verified headline 1/);
    assert.match(emailPayload.html, /تصدیق شدہ سرخی 1/);
    assert.match(emailPayload.html, /Unsubscribe from daily briefings/);
    assert.match(emailPayload.html, /https:\/\/www\.dawn\.com\/news\/1/);

    const databaseCalls = requests.filter(request =>
      request.url.includes('newsletter_delivery_log')
    );
    assert.equal(databaseCalls.length, 3);
    for (const request of requests.filter(item => item.url.includes('supabase.co'))) {
      assert.equal(request.init.headers.apikey, 'test-service-role-key');
      assert.equal(request.init.headers.Authorization, 'Bearer test-service-role-key');
    }
  } finally {
    global.fetch = originalFetch;
  }
}));

test('daily newsletter refuses incomplete editions before loading subscribers', async () => withEnvironment(async () => {
  const { sendDailyBriefing } = require('../lib/newsletter-delivery');
  const originalFetch = global.fetch;
  let subscriberLookupCalled = false;

  global.fetch = async url => {
    const target = String(url);
    if (target.includes('/news_posts?')) {
      return jsonResponse(makeEdition('2026-12-20').slice(0, 4));
    }
    if (target.includes('/newsletter_subscribers?')) {
      subscriberLookupCalled = true;
      return jsonResponse([]);
    }
    throw new Error('Unexpected request: ' + target);
  };

  try {
    await assert.rejects(
      sendDailyBriefing('2026-12-20'),
      /does not contain exactly five published stories/
    );
    assert.equal(subscriberLookupCalled, false);
  } finally {
    global.fetch = originalFetch;
  }
}));

test('daily newsletter rejects invalid edition dates before making requests', async () => withEnvironment(async () => {
  const { sendDailyBriefing } = require('../lib/newsletter-delivery');
  const originalFetch = global.fetch;
  let requestCount = 0;

  global.fetch = async () => {
    requestCount += 1;
    throw new Error('No request should be made for an invalid date.');
  };

  try {
    await assert.rejects(sendDailyBriefing('2026-02-30'), /valid Pakistan edition date/);
    assert.equal(requestCount, 0);
  } finally {
    global.fetch = originalFetch;
  }
}));

test('daily unsubscribe tokens are signed and cannot be modified', async () => withEnvironment(async () => {
  const {
    createDailyUnsubscribeToken,
    verifyDailyUnsubscribeToken
  } = require('../lib/newsletter-unsubscribe-token');

  const token = createDailyUnsubscribeToken('Reader@Example.com');
  assert.equal(verifyDailyUnsubscribeToken(token), 'reader@example.com');
  assert.equal(verifyDailyUnsubscribeToken(token + 'x'), null);

  const [payload, signature] = token.split('.');
  const alteredToken = payload + '.' + '0'.repeat(signature.length);
  assert.equal(verifyDailyUnsubscribeToken(alteredToken), null);
}));
