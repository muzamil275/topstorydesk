const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeTags, searchTerm, uniqueRelatedStories, validMostReadPeriod, validStoryId, isObviousBot } = require('../lib/reader-features');

function responseHarness() {
  return { headers: {}, statusCode: 200, setHeader(name, value) { this.headers[name.toLowerCase()] = value; }, end(value = '') { this.body = value; } };
}
function request(method, query = {}, body = {}, headers = {}) {
  return { method, query, body, headers: { 'x-real-ip': 'reader-test-' + Math.random(), 'user-agent': 'Mozilla/5.0', ...headers } };
}
function withEnv(callback) {
  const names = ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'OWNER_EMAIL'];
  const previous = Object.fromEntries(names.map(name => [name, process.env[name]]));
  Object.assign(process.env, { SUPABASE_URL: 'https://reader-test.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key', SUPABASE_SERVICE_ROLE_KEY: 'test-service-role-key', OWNER_EMAIL: 'owner@example.test' });
  return Promise.resolve().then(callback).finally(() => names.forEach(name => previous[name] === undefined ? delete process.env[name] : process.env[name] = previous[name]));
}
const ok = data => new Response(JSON.stringify(data), { status: 200 });

test('validation supports Urdu, safe tags, periods and bounded story IDs', () => {
  assert.equal(searchTerm(' پاکستان کی خبر '), 'پاکستان کی خبر');
  assert.equal(searchTerm('x'.repeat(101)), null);
  assert.deepEqual(normalizeTags(['IMF', 'تعلیم', 'imf']), ['IMF', 'تعلیم']);
  assert.equal(normalizeTags(Array(11).fill('x')), null);
  assert.equal(normalizeTags(['bad\u0000tag']), null);
  assert.deepEqual(['24h', '7d', 'all'].map(validMostReadPeriod), ['24h', '7d', 'all']);
  assert.equal(validMostReadPeriod('30d'), null);
  assert.equal(validStoryId('9223372036854775808'), false);
  assert.equal(isObviousBot('ExampleBot/1.0'), true);
});

test('related story helper removes current story, duplicates and irrelevant rows', () => {
  const rows = [{ post_id: 3, relevance: 4 }, { post_id: 4, relevance: 0 }, { post_id: 3, relevance: 2 }, { post_id: 2, relevance: 8 }];
  assert.deepEqual(uniqueRelatedStories(rows, '2').map(story => story.id), ['3']);
});

test('whitespace-only search is rejected as empty input without contacting Supabase', async () => withEnv(async () => {
  const handler = require('../api/reader'), original = global.fetch;
  global.fetch = async () => { throw new Error('empty search must not reach Supabase'); };
  try {
    const res = responseHarness();
    await handler(request('GET', { action: 'search', q: '   ' }), res);
    assert.equal(res.statusCode, 400);
    assert.equal(JSON.parse(res.body).error, 'Enter a search term or choose a filter.');
  } finally { global.fetch = original; }
}));

test('bilingual search calls deployed RPC and returns source details plus tag labels', async () => withEnv(async () => {
  const handler = require('../api/reader'), original = global.fetch, calls = [];
  global.fetch = async (url, init = {}) => {
    calls.push(String(url));
    if (String(url).includes('/rpc/search_news_posts_filtered')) {
      assert.deepEqual(JSON.parse(init.body), {
        p_query: 'پاکستان کی خبر',
        p_limit: 100,
        p_category: null,
        p_from: null,
        p_to: null,
        p_language: 'all',
        p_exact: false
      });
      return ok([{ post_id: 8, title_ur: 'پاکستان کی خبر', relevance: 0.8 }]);
    }
    if (String(url).includes('/news_tags?or=')) return ok([]);
    if (String(url).includes('/news_posts?')) return ok([{ id: 8, title_en: 'Pakistan story', title_ur: 'پاکستان کی خبر', source_name: 'Dawn', source_url: 'https://dawn.com/story', published_on: '2026-12-13' }]);
    if (String(url).includes('/news_post_tags?')) return ok([{ post_id: 8, news_tags: { slug: 'pakistan', label_en: 'Pakistan', label_ur: 'پاکستان' } }]);
    throw new Error('Unexpected request ' + url);
  };
  try {
    const res = responseHarness();
    await handler(request('GET', { action: 'search', q: 'پاکستان کی خبر' }), res);
    const data = JSON.parse(res.body);
    assert.equal(res.statusCode, 200);
    assert.equal(data.stories[0].id, 8);
    assert.equal(data.stories[0].source_name, 'Dawn');
    assert.equal(data.stories[0].tags[0].slug, 'pakistan');
    assert.equal(calls.length, 4);
  } finally { global.fetch = original; }
}));

test('topic search filters against the existing tag relation', async () => withEnv(async () => {
  const handler = require('../api/reader'), original = global.fetch;
  global.fetch = async url => {
    const value = String(url);
    if (value.includes('/rpc/search_news_posts_filtered')) return ok([{ post_id: 8 }, { post_id: 9 }]);
    if (value.includes('/news_tags?or=')) return ok([]);
    if (value.includes('/news_tags?slug=')) return ok([{ id: 4 }]);
    if (value.includes('/news_post_tags?post_id=in.(8,9)&tag_id=')) return ok([{ post_id: 9 }]);
    if (value.includes('/news_posts?')) return ok([{ id: 9, title_en: 'Cricket story', published_on: '2026-12-13' }]);
    if (value.includes('/news_post_tags?post_id=')) return ok([]);
    throw new Error('Unexpected request ' + value);
  };
  try {
    const res = responseHarness();
    await handler(request('GET', { action: 'search', q: 'story', tag: 'cricket' }), res);
    assert.deepEqual(JSON.parse(res.body).stories.map(story => story.id), [9]);
  } finally { global.fetch = original; }
}));

test('related and Most Read use the exact deployed RPC contracts', async () => withEnv(async () => {
  const handler = require('../api/reader'), original = global.fetch;
  global.fetch = async (url, init = {}) => {
    const value = String(url);
    if (value.includes('/rpc/get_related_news_posts')) {
      assert.deepEqual(JSON.parse(init.body), { p_post_id: '2', p_limit: 4 });
      return ok([{ post_id: 3, relevance: 5 }, { post_id: 5, relevance: 4 }, { post_id: 6, relevance: 3 }, { post_id: 2, relevance: 9 }, { post_id: 4, relevance: 0 }]);
    }
    if (value.includes('/rpc/get_most_read_news')) {
      assert.deepEqual(JSON.parse(init.body), { p_period: '7d', p_limit: 5 });
      assert.equal(init.headers.apikey, 'test-service-role-key');
      assert.equal(init.headers.Authorization, 'Bearer test-service-role-key');
      return ok([{ post_id: 7, view_count: 12 }]);
    }
    if (value.includes('/news_posts?')) return ok(value.includes('in.(3,5,6)') ? [{ id: 3, title_en: 'Story' }, { id: 5, title_en: 'Story' }, { id: 6, title_en: 'Story' }] : [{ id: 7, title_en: 'Story', published_on: '2026-12-13' }]);
    if (value.includes('/news_post_tags?')) return ok([]);
    throw new Error('Unexpected request ' + url);
  };
  try {
    const related = responseHarness();
    await handler(request('GET', { action: 'related', id: '2' }), related);
    assert.deepEqual(JSON.parse(related.body).stories.map(story => story.id), ['3', '5', '6']);
    const most = responseHarness();
    await handler(request('GET', { action: 'most-read', period: '7d' }), most);
    assert.equal(JSON.parse(most.body).stories[0].view_count, 12);
  } finally { global.fetch = original; }
}));

test('view tracking uses HttpOnly cookie, SHA-256 hash and existing RPC parameter names', async () => withEnv(async () => {
  const handler = require('../api/reader'), original = global.fetch, payloads = [];
  global.fetch = async (url, init = {}) => {
    assert.match(String(url), /rpc\/record_news_post_view$/);
    assert.equal(init.headers.apikey, 'test-service-role-key');
    assert.equal(init.headers.Authorization, 'Bearer test-service-role-key');
    payloads.push(JSON.parse(init.body));
    return ok(payloads.length === 1);
  };
  try {
    const first = responseHarness();
    await handler(request('POST', { action: 'view' }, { storyId: '44' }), first);
    assert.match(first.headers['set-cookie'], /HttpOnly/);
    assert.match(first.headers['set-cookie'], /SameSite=Lax/);
    const cookie = first.headers['set-cookie'].split(';')[0];
    assert.match(cookie.split('=')[1], /^[A-Za-z0-9_-]{40,60}\.[a-f0-9]{64}$/);

    const second = responseHarness();
    await handler(request('POST', { action: 'view' }, { storyId: '44' }, { cookie }), second);
    assert.deepEqual(payloads[0], payloads[1]);
    assert.equal(payloads[0].p_post_id, '44');
    assert.match(payloads[0].p_visitor_hash, /^[a-f0-9]{64}$/);
    assert.equal(JSON.stringify(payloads[0]).includes(cookie.split('=')[1]), false);
    assert.equal(JSON.parse(second.body).recorded, false);

    const signedValue = cookie.split('=')[1];
    const tamperedValue = signedValue.replace(/[a-f0-9]$/, last => last === '0' ? '1' : '0');
    const third = responseHarness();
    await handler(
      request('POST', { action: 'view' }, { storyId: '44' }, { cookie: 'topstorydesk_reader=' + tamperedValue }),
      third
    );
    assert.notDeepEqual(payloads[0], payloads[2]);
    assert.match(third.headers['set-cookie'], /HttpOnly/);
  } finally { global.fetch = original; }
}));

test('obvious bots never reach the view RPC', async () => {
  const handler = require('../api/reader'), original = global.fetch;
  global.fetch = async () => { throw new Error('bot request should not reach Supabase'); };
  try {
    const res = responseHarness();
    await handler(request('POST', { action: 'view' }, { storyId: '44' }, { 'user-agent': 'ExampleBot/1.0' }), res);
    assert.equal(res.statusCode, 202);
    assert.deepEqual(JSON.parse(res.body), { recorded: false });
  } finally { global.fetch = original; }
});


test('free-text search also finds stories through topic tags', async () => withEnv(async () => {
  const handler = require('../api/reader'), original = global.fetch;
  const requests = [];
  global.fetch = async (url, init = {}) => {
    const value = String(url);
    requests.push(value);
    if (value.includes('/rpc/search_news_posts_filtered')) return ok([]);
    if (value.includes('/news_tags?or=')) {
      assert.equal((value.match(/slug\.eq\./g) || []).length, 3);
      return ok([{ id: '4' }]);
    }
    if (value.includes('news_post_tags!inner(tag_id)')) {
      assert.match(value, /news_post_tags\.tag_id=in\.\(4\)/);
      return ok([{ id: '22', title_en: 'Pakistan cricket update', title_ur: 'پاکستان کرکٹ اپ ڈیٹ', category: 'Sports', published_on: '2026-12-13', news_post_tags: [{ tag_id: '4' }] }]);
    }
    if (value.includes('/news_posts?id=in.(22)')) {
      return ok([{ id: '22', title_en: 'Pakistan cricket update', title_ur: 'پاکستان کرکٹ اپ ڈیٹ', category: 'Sports', published_on: '2026-12-13' }]);
    }
    if (value.includes('/news_post_tags?post_id=in.(22)')) {
      return ok([{ post_id: '22', news_tags: { slug: 'cricket', label_en: 'Cricket', label_ur: 'کرکٹ' } }]);
    }
    throw new Error('Unexpected request ' + value);
  };
  try {
    const res = responseHarness();
    await handler(request('GET', { action: 'search', q: 'پاکستان کرکٹ' }), res);
    const data = JSON.parse(res.body);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(data.stories.map(story => String(story.id)), ['22'], requests.join('\n'));
    assert.equal(data.stories[0].tags[0].slug, 'cricket');
  } finally { global.fetch = original; }
}));

test('tag-only discovery queries all matching published stories without a fixed 500-link cutoff', async () => withEnv(async () => {
  const handler = require('../api/reader'), original = global.fetch;
  let relationQuery = '';
  global.fetch = async (url) => {
    const value = String(url);
    if (value.includes('/news_tags?slug=')) return ok([{ id: '4' }]);
    if (value.includes('news_post_tags!inner(tag_id)')) {
      relationQuery = value;
      return ok([{ id: '15', title_en: 'Cricket', category: 'Sports', published_on: '2026-12-13' }]);
    }
    if (value.includes('/news_posts?id=in.(15)')) return ok([{ id: '15', title_en: 'Cricket', category: 'Sports', published_on: '2026-12-13' }]);
    if (value.includes('/news_post_tags?post_id=in.(15)')) return ok([]);
    throw new Error('Unexpected request ' + value);
  };
  try {
    const res = responseHarness();
    await handler(request('GET', { action: 'search', tag: 'cricket' }), res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(JSON.parse(res.body).stories.map(story => String(story.id)), ['15'], relationQuery);
    assert.match(relationQuery, /news_post_tags!inner/);
    assert.match(relationQuery, /limit=50/);
    assert.doesNotMatch(relationQuery, /limit=500/);
  } finally { global.fetch = original; }
}));

test('owner tag saving preserves bigint IDs without JavaScript Number coercion', async () => withEnv(async () => {
  const handler = require('../api/reader'), original = global.fetch;
  const postId = '9223372036854775807', tagId = '9007199254740993';
  let insertedRelations = null;
  global.fetch = async (url, init = {}) => {
    const value = String(url);
    if (value.endsWith('/auth/v1/user')) return ok({ id: 'owner-id', email: 'owner@example.test' });
    if (value.includes('/news_posts?id=eq.' + postId)) return ok([{ id: postId }]);
    if (value.includes('/news_post_tags?post_id=eq.' + postId)) return ok([]);
    if (value.includes('/news_tags?on_conflict=slug')) {
      const input = JSON.parse(init.body);
      return ok(input.map(row => ({ id: tagId, ...row })));
    }
    if (value.endsWith('/news_post_tags') && init.method === 'POST') {
      insertedRelations = JSON.parse(init.body);
      return new Response(null, { status: 204 });
    }
    if (value.includes('/news_post_tags?post_id=in.(' + postId + ')')) {
      return ok([{ post_id: postId, news_tags: { slug: 'mathematics', label_en: 'Mathematics' } }]);
    }
    throw new Error('Unexpected request ' + value);
  };
  try {
    const res = responseHarness();
    await handler(request('PUT', { action: 'tags', id: postId }, { tags: ['Mathematics'] }, { authorization: 'Bearer owner-token' }), res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(insertedRelations, [{ post_id: postId, tag_id: tagId }]);
    assert.deepEqual(JSON.parse(res.body).tags.map(tag => tag.slug), ['mathematics']);
  } finally { global.fetch = original; }
}));

test('known reader actions return 405 for the wrong HTTP method', async () => {
  const handler = require('../api/reader');
  const res = responseHarness();
  await handler(request('POST', { action: 'search' }), res);
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.allow, 'GET, OPTIONS');
});

test('empty reader search returns a real empty result set', async () => withEnv(async () => {
  const handler = require('../api/reader'), original = global.fetch;
  global.fetch = async (url) => {
    const value = String(url);
    if (value.includes('/rpc/search_news_posts')) return ok([]);
    if (value.includes('/news_tags?or=')) return ok([]);
    throw new Error('Unexpected request ' + value);
  };
  try {
    const res = responseHarness();
    await handler(request('GET', { action: 'search', q: 'nonexistentterm' }), res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(JSON.parse(res.body).stories, []);
  } finally { global.fetch = original; }
}));


test('search returns all results within the bounded 100-story result window', async () => withEnv(async () => {
  const handler = require('../api/reader'), original = global.fetch;
  const matches = Array.from({ length: 60 }, (_, index) => ({
    post_id: index + 1,
    relevance: 1
  }));
  const fullStories = matches.map(row => ({
    id: row.post_id,
    category: 'Pakistan',
    section: 'pakistan',
    title_en: 'Pakistan story ' + row.post_id,
    title_ur: 'پاکستان کی خبر ' + row.post_id,
    excerpt_en: 'A searchable Pakistan news summary.',
    excerpt_ur: 'پاکستان کی خبر کا خلاصہ۔',
    image_url: null,
    source_name: 'Dawn',
    source_url: 'https://dawn.com/story/' + row.post_id,
    published_on: '2026-12-19',
    daily_rank: 1
  }));
  global.fetch = async url => {
    const value = String(url);
    if (value.includes('/rpc/search_news_posts_filtered')) return ok(matches);
    if (value.includes('/news_tags?or=')) return ok([]);
    if (value.includes('/news_posts?id=in.(')) return ok(fullStories);
    if (value.includes('/news_post_tags?post_id=in.(')) return ok([]);
    throw new Error('Unexpected request ' + value);
  };
  try {
    const res = responseHarness();
    await handler(request('GET', { action: 'search', q: 'Pakistan' }), res);
    const data = JSON.parse(res.body);
    assert.equal(res.statusCode, 200);
    assert.equal(data.total, 60);
    assert.equal(data.stories.length, 60);
  } finally { global.fetch = original; }
}));


test('owner author publishing requires bilingual approved content and a verified photo', async () => withEnv(async () => {
  const handler = require('../api/reader');
  const original = global.fetch;
  const writes = [];

  global.fetch = async (url, init = {}) => {
    const target = String(url);
    if (target.endsWith('/auth/v1/user')) {
      return ok({ id: 'owner-id', email: 'owner@example.test' });
    }
    if (target.includes('/authors?on_conflict=slug')) {
      assert.equal(init.headers.apikey, 'test-service-role-key');
      writes.push(JSON.parse(init.body));
      return ok([{
        id: 'author-id',
        slug: 'verified-editor',
        name_en: 'Verified Editor',
        name_ur: 'تصدیق شدہ مدیر',
        is_published: true
      }]);
    }
    throw new Error('Unexpected request ' + target);
  };

  try {
    const invalid = responseHarness();
    await handler(request('PUT', { action: 'author-save' }, {
      slug: 'verified-editor',
      name_en: 'Verified Editor',
      role_en: 'Editor',
      is_published: true
    }, { authorization: 'Bearer owner-token' }), invalid);
    assert.equal(invalid.statusCode, 422);
    assert.equal(writes.length, 0);

    const insecurePhoto = responseHarness();
    await handler(request('PUT', { action: 'author-save' }, {
      slug: 'verified-editor',
      name_en: 'Verified Editor',
      name_ur: 'تصدیق شدہ مدیر',
      role_en: 'Editor',
      role_ur: 'مدیر',
      bio_en: 'An approved editorial biography.',
      bio_ur: 'منظور شدہ ادارتی تعارف۔',
      photo_url: 'http://topstorydesk.tech/assets/editor.webp',
      is_published: true
    }, { authorization: 'Bearer owner-token' }), insecurePhoto);
    assert.equal(insecurePhoto.statusCode, 422);
    assert.equal(writes.length, 0);

    const valid = responseHarness();
    await handler(request('PUT', { action: 'author-save' }, {
      slug: 'verified-editor',
      name_en: 'Verified Editor',
      name_ur: 'تصدیق شدہ مدیر',
      role_en: 'Editor',
      role_ur: 'مدیر',
      bio_en: 'An approved editorial biography.',
      bio_ur: 'منظور شدہ ادارتی تعارف۔',
      photo_url: 'https://topstorydesk.tech/assets/editor.webp',
      is_published: true
    }, { authorization: 'Bearer owner-token' }), valid);

    assert.equal(valid.statusCode, 200);
    assert.equal(writes.length, 1);
    assert.equal(writes[0][0].is_published, true);
    assert.equal(writes[0][0].photo_url, 'https://topstorydesk.tech/assets/editor.webp');
  } finally {
    global.fetch = original;
  }
}));

test('owner Premium brief publishing checks the published story and writes bilingual content server-side', async () => withEnv(async () => {
  const handler = require('../api/reader');
  const original = global.fetch;
  let savedBrief = null;

  global.fetch = async (url, init = {}) => {
    const target = String(url);
    if (target.endsWith('/auth/v1/user')) {
      return ok({ id: 'owner-id', email: 'owner@example.test' });
    }
    if (target.includes('/news_posts?id=eq.44')) {
      return ok([{ id: '44' }]);
    }
    if (target.includes('/news_premium_briefs?on_conflict=post_id')) {
      assert.equal(init.headers.apikey, 'test-service-role-key');
      savedBrief = JSON.parse(init.body)[0];
      return ok([{ ...savedBrief }]);
    }
    throw new Error('Unexpected request ' + target);
  };

  try {
    const res = responseHarness();
    await handler(request('PUT', { action: 'premium-brief-save' }, {
      post_id: '44',
      deep_brief_en: 'The complete English deep brief.',
      deep_brief_ur: 'مکمل اردو ڈیپ بریف۔',
      source_context_en: 'English source context.',
      source_context_ur: 'اردو ماخذ کا پس منظر۔',
      priority_layout: true
    }, { authorization: 'Bearer owner-token' }), res);

    assert.equal(res.statusCode, 200);
    assert.equal(savedBrief.post_id, '44');
    assert.equal(savedBrief.priority_layout, true);
    assert.equal(savedBrief.source_context_ur, 'اردو ماخذ کا پس منظر۔');
  } finally {
    global.fetch = original;
  }
}));

test('owner data visual publishing validates source, bilingual descriptions and structured data', async () => withEnv(async () => {
  const handler = require('../api/reader');
  const original = global.fetch;
  let savedVisual = null;

  global.fetch = async (url, init = {}) => {
    const target = String(url);
    if (target.endsWith('/auth/v1/user')) {
      return ok({ id: 'owner-id', email: 'owner@example.test' });
    }
    if (target.includes('/news_posts?id=eq.44')) {
      return ok([{ id: '44' }]);
    }
    if (target.includes('/news_data_visuals?on_conflict=slug')) {
      assert.equal(init.headers.apikey, 'test-service-role-key');
      savedVisual = JSON.parse(init.body)[0];
      return ok([{ ...savedVisual }]);
    }
    throw new Error('Unexpected request ' + target);
  };

  try {
    const res = responseHarness();
    await handler(request('PUT', { action: 'data-visual-save' }, {
      post_id: '44',
      slug: 'cpi-trend-november-2026',
      title_en: 'CPI trend',
      title_ur: 'مہنگائی کا رجحان',
      description_en: 'Official monthly CPI values.',
      description_ur: 'سرکاری ماہانہ سی پی آئی کی شرحیں۔',
      chart_type: 'line',
      data: { labels: ['October', 'November'], values: [8.2, 9.74] },
      source_name: 'Pakistan Bureau of Statistics',
      source_url: 'https://www.pbs.gov.pk/example',
      reporting_period: 'October-November 2026',
      units: 'Percent',
      released_at: '2026-12-01',
      is_published: true
    }, { authorization: 'Bearer owner-token' }), res);

    assert.equal(res.statusCode, 200);
    assert.equal(savedVisual.chart_type, 'line');
    assert.deepEqual(savedVisual.data.values, [8.2, 9.74]);
    assert.equal(savedVisual.is_published, true);
  } finally {
    global.fetch = original;
  }
}));


test('owner can assign a story only to a published author profile', async () => withEnv(async () => {
  const handler = require('../api/reader');
  const original = global.fetch;
  let updatePayload = null;

  global.fetch = async (url, init = {}) => {
    const target = String(url);
    if (target.endsWith('/auth/v1/user')) {
      return ok({ id: 'owner-id', email: 'owner@example.test' });
    }
    if (target.includes('/news_posts?id=eq.44') && init.method === 'PATCH') {
      assert.equal(init.headers.apikey, 'test-service-role-key');
      updatePayload = JSON.parse(init.body);
      return ok([{ id: '44', author_id: updatePayload.author_id }]);
    }
    if (target.includes('/news_posts?id=eq.44')) {
      return ok([{ id: '44' }]);
    }
    if (target.includes('/authors?id=eq.11111111-1111-4111-8111-111111111111')) {
      return ok([{ id: '11111111-1111-4111-8111-111111111111' }]);
    }
    throw new Error('Unexpected request ' + target);
  };

  try {
    const res = responseHarness();
    await handler(request('PUT', { action: 'story-author-assign' }, {
      post_id: '44',
      author_id: '11111111-1111-4111-8111-111111111111'
    }, { authorization: 'Bearer owner-token' }), res);

    assert.equal(res.statusCode, 200);
    assert.equal(updatePayload.author_id, '11111111-1111-4111-8111-111111111111');
  } finally {
    global.fetch = original;
  }
}));


test('exact phrase matching respects the selected story language', () => {
  const { exactPhraseMatches, storySearchText } = require('../lib/reader-features');
  const story = {
    title_en: 'Pakistan economy update',
    excerpt_en: 'A report on the national economy.',
    title_ur: 'پاکستان کی معیشت کی تازہ خبر',
    excerpt_ur: 'قومی معیشت پر ایک رپورٹ۔'
  };

  assert.equal(exactPhraseMatches(story, 'Pakistan economy', 'en'), true);
  assert.equal(exactPhraseMatches(story, 'پاکستان کی معیشت', 'ur'), true);
  assert.equal(exactPhraseMatches(story, 'Pakistan economy', 'ur'), false);
  assert.equal(exactPhraseMatches(story, 'پاکستان کی معیشت', 'en'), false);
  assert.equal(exactPhraseMatches(story, 'Pakistan economy', 'all'), true);
  assert.match(storySearchText(story, 'ur'), /پاکستان/);
  assert.doesNotMatch(storySearchText(story, 'ur'), /Pakistan/);
});


test('reader search passes the selected language to Supabase and rejects cross-language exact matches', async () => withEnv(async () => {
  const handler = require('../api/reader');
  const original = global.fetch;
  let rpcPayload = null;
  global.fetch = async (url, init = {}) => {
    const target = String(url);
    if (target.includes('/rpc/search_news_posts_filtered')) {
      rpcPayload = JSON.parse(init.body);
      return ok([{ post_id: 8, relevance: 1 }]);
    }
    if (target.includes('/news_tags?or=')) return ok([]);
    if (target.includes('/news_posts?id=in.(8)')) {
      return ok([{
        id: 8,
        title_en: 'Pakistan economy update',
        excerpt_en: 'A report on the national economy.',
        title_ur: 'پاکستان کی معیشت کی تازہ خبر',
        excerpt_ur: 'قومی معیشت پر ایک رپورٹ۔',
        published_on: '2026-12-20'
      }]);
    }
    if (target.includes('/news_post_tags?post_id=in.(8)')) return ok([]);
    throw new Error('Unexpected request ' + target);
  };
  try {
    const res = responseHarness();
    await handler(request('GET', { action: 'search', q: 'Pakistan economy', lang: 'ur', exact: '1' }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(rpcPayload.p_language, 'ur');
    assert.equal(rpcPayload.p_exact, true);
    assert.deepEqual(JSON.parse(res.body).stories, []);
  } finally {
    global.fetch = original;
  }
}));


test('language-filtered search fails closed when the language-aware RPC is missing', async () => withEnv(async () => {
  const handler = require('../api/reader');
  const original = global.fetch;
  let legacyFallbackCalled = false;
  global.fetch = async url => {
    const target = String(url);
    if (target.includes('/rpc/search_news_posts_filtered')) {
      return new Response(JSON.stringify({
        code: 'PGRST202',
        message: 'Could not find the function public.search_news_posts_filtered'
      }), { status: 404 });
    }
    if (target.includes('/rpc/search_news_posts')) {
      legacyFallbackCalled = true;
      return ok([]);
    }
    throw new Error('Unexpected request ' + target);
  };
  try {
    const res = responseHarness();
    await handler(request('GET', { action: 'search', q: 'Pakistan', lang: 'ur' }), res);
    assert.equal(res.statusCode, 503);
    assert.equal(legacyFallbackCalled, false);
  } finally {
    global.fetch = original;
  }
}));
