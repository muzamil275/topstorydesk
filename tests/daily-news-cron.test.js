const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const cron = fs.readFileSync(path.join(__dirname, '..', 'api', 'daily-news-cron.mjs'), 'utf8');

test('Gemini uses supported JSON output and a retryable model fallback chain', () => {
  assert.doesNotMatch(cron, /temperature\s*:/);
  assert.match(cron, /responseMimeType:\s*'application\/json'/);
  assert.match(cron, /responseSchema:\s*outputSchema/);
  assert.match(cron, /gemini-3\.8-flash/);
  assert.match(cron, /gemini-3\.5-flash-lite/);
  assert.match(cron, /GEMINI_REQUEST_TIMEOUT_MS = 30000/);
  assert.match(cron, /AbortSignal\.timeout\(timeoutMs\)/);
  assert.match(cron, /GEMINI_RETRYABLE_STATUSES/);
  assert.match(cron, /parseGeminiRetryAfter/);
  assert.match(cron, /calculateGeminiRetryDelay/);
  assert.match(cron, /retry_after_ms/);
});

test('each newsroom feed has its own publisher function and database RPC', () => {
  for (const fn of ['dailyNews', 'categoryNews', 'popularNews']) {
    assert.match(cron, new RegExp('async function ' + fn + '\\('));
  }
  assert.match(cron, /publish\('publish_daily_news', rows\)/);
  assert.match(cron, /publish\('publish_category_news', rows\)/);
  assert.match(cron, /publish\('publish_popular_news', rows\)/);
});

test('Gemini category publisher respects existing eight-section RPC and rank constraints', () => {
  assert.match(cron, /makeGroundedNewsSchema\(8, 20\)/);
  assert.match(cron, /representedSections\.size !== 8/);
  assert.match(cron, /daily_rank: index \+ 6/);
  assert.match(cron, /count >= 5/);
  assert.match(cron, /rank 6-25/);
});

test('failed newsroom tasks return an HTTP error instead of a false-success partial status', () => {
  assert.match(cron, /res\.statusCode = allTasksSucceeded \? 200 : 500/);
  assert.doesNotMatch(cron, /item\.status === 'skipped'.*not published/);
});

test('Most Read remains view-driven and is not written by the daily newsroom publisher', () => {
  assert.doesNotMatch(cron, /publish_most_read|insert.*news_post_views/i);
});

test('category publishing starts only after the lead edition settles and survives lead failure', () => {
  assert.match(cron, /const leadPromise = settlePublisher\(dailyNews\(date\)\)/);
  assert.match(cron, /const leadResult = await leadPromise/);
  assert.match(cron, /const categoryPromise = settlePublisher\(categoryNews\(date\)\)/);
  assert.match(cron, /const \[categoryResult, popularResult\] = await Promise\.all\(\[/);
  assert.doesNotMatch(cron, /Category publishing withheld because the daily Top 5 edition failed/);
});

test('category publishing uses a dedicated database function without changing the site UI', () => {
  const migration = fs.readFileSync(
    path.join(__dirname, '..', 'database', 'migrations', '20261222160255_add_separate_daily_category_news_publisher_20261222.sql'),
    'utf8'
  );
  assert.match(migration, /CREATE OR REPLACE FUNCTION private\.publish_category_news/);
  assert.match(migration, /daily_rank NOT BETWEEN 6 AND 25/);
  assert.match(migration, /Every one of the eight news sections must be represented/);
  assert.match(migration, /Category stories must not duplicate a lead story/);
});

test('Gemini Search replaces RSS for current search-interest topics without inventing traffic metrics', () => {
  assert.match(cron, /google_search:\s*\{\}/);
  assert.match(cron, /makeGroundedNewsSchema\(0, 10, true\)/);
  assert.match(cron, /approx_traffic: null/);
  assert.match(cron, /publish\('publish_popular_news', rows\)/);
  assert.doesNotMatch(cron, /trends\.google\.com\/trending\/rss/);
  assert.doesNotMatch(cron, /parseRssItems|parseTrendItems|CATEGORY_FEEDS|const FEEDS/);
  const migration = fs.readFileSync(
    path.join(__dirname, '..', 'database', 'migrations', '20261222160613_allow_variable_country_specific_daily_google_trends_20261222.sql'),
    'utf8'
  );
  assert.match(migration, /At most ten daily trend stories are allowed/);
  assert.match(migration, /Each country can have at most five trends/);
  assert.match(migration, /country-specific ranks must be unique/);
});

 
test('Gemini applies bounded exponential backoff and respects Retry-After', async () => {
  const { calculateGeminiRetryDelay, parseGeminiRetryAfter } =
    await import('../api/daily-news-cron.mjs');

  assert.equal(calculateGeminiRetryDelay(1, 0, () => 0), 1000);
  assert.equal(calculateGeminiRetryDelay(2, 0, () => 0), 2000);
  assert.equal(calculateGeminiRetryDelay(3, 0, () => 0), 4000);
  assert.equal(calculateGeminiRetryDelay(5, 0, () => 0), 10000);
  assert.equal(calculateGeminiRetryDelay(1, 3000, () => 0), 3000);
  assert.equal(calculateGeminiRetryDelay(1, 9000, () => 0), 9000);
  assert.equal(parseGeminiRetryAfter('1.5'), 1500);
  assert.equal(
    parseGeminiRetryAfter(
      'Wed, 21 Oct 2015 07:28:00 GMT',
      Date.parse('Wed, 21 Oct 2015 07:27:58 GMT')
    ),
    2000
  );
  assert.equal(parseGeminiRetryAfter('not-a-date'), 0);
});

test('Gemini retries transient overload and then uses its configured fallback model', async () => {
  const { gemini } = await import('../api/daily-news-cron.mjs');
  const previousKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-gemini-key';

  const calls = [];
  const delays = [];
  const unavailable = () => new Response(
    JSON.stringify({
      error: {
        status: 'UNAVAILABLE',
        message: 'The model is temporarily overloaded.'
      }
    }),
    {
      status: 503,
      headers: { 'Retry-After': '1' }
    }
  );
  const successful = new Response(
    JSON.stringify({
      candidates: [
        {
          content: {
            parts: [{ text: '{"stories":[]}' }]
          }
        }
      ]
    }),
    { status: 200 }
  );
  const responses = [unavailable(), unavailable(), successful];

  try {
    const result = await gemini('test prompt', undefined, {
      fetchImpl: async url => {
        calls.push(String(url));
        return responses.shift();
      },
      sleepImpl: async milliseconds => {
        delays.push(milliseconds);
      },
      random: () => 0,
      timeoutMs: 1000
    });

    assert.deepEqual(result, { stories: [] });
    assert.equal(calls.length, 3);
    assert.match(calls[0], /gemini-3\.8-flash:generateContent$/);
    assert.match(calls[1], /gemini-3\.8-flash:generateContent$/);
    assert.match(calls[2], /gemini-3\.5-flash-lite:generateContent$/);
    assert.deepEqual(delays, [1000, 2000]);
  } finally {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
  }
});

test('Gemini Search requests include the Google Search tool and require grounding metadata', async () => {
  const { gemini } = await import('../api/daily-news-cron.mjs');
  const previousKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-gemini-key';
  let requestBody = null;
  try {
    const result = await gemini('current news research', undefined, {
      googleSearch: true,
      fetchImpl: async (_url, options) => {
        requestBody = JSON.parse(options.body);
        return new Response(JSON.stringify({
          candidates: [{
            content: { parts: [{ text: '{"stories":[]}' }] },
            groundingMetadata: {
              groundingChunks: [{ web: { uri: 'https://www.dawn.com/news/example' } }]
            }
          }]
        }), { status: 200 });
      },
      timeoutMs: 1000
    });
    assert.deepEqual(requestBody.tools, [{ google_search: {} }]);
    assert.equal(result.__groundingMetadata.groundingChunks.length, 1);
  } finally {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
  }
});

test('Gemini does not retry permanent request errors', async () => {
  const { gemini } = await import('../api/daily-news-cron.mjs');
  const previousKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-gemini-key';

  const calls = [];
  const delays = [];

  try {
    await assert.rejects(
      gemini('test prompt', undefined, {
        fetchImpl: async url => {
          calls.push(String(url));
          return new Response(
            JSON.stringify({
              error: {
                status: 'INVALID_ARGUMENT',
                message: 'The request is invalid.'
              }
            }),
            { status: 400 }
          );
        },
        sleepImpl: async milliseconds => {
          delays.push(milliseconds);
        },
        random: () => 0,
        timeoutMs: 1000
      }),
      error => error.status === 400
    );

    assert.equal(calls.length, 1);
    assert.deepEqual(delays, []);
  } finally {
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
  }
});


test('Urdu news publishing rejects Devanagari characters in titles and excerpts', async () => {
  const { containsDevanagari, validateUrduScript } =
    await import('../api/daily-news-cron.mjs');

  assert.equal(containsDevanagari('پاکستان اور بھارت کی خبریں'), false);
  assert.equal(containsDevanagari('मुंबई इंडियंस'), true);
  assert.equal(containsDevanagari('Matheesha Pathirana'), false);

  assert.doesNotThrow(() => validateUrduScript({
    title_ur: 'فٹنس کی یقین دہانیوں کے بعد ممبئی انڈینز کا داؤ مضبوط ہو گیا',
    excerpt_ur: 'یہ ایک درست پاکستانی اردو خلاصہ ہے۔'
  }, 'test story'));

  assert.throws(
    () => validateUrduScript({
      title_ur: 'ممبئی انڈینز کا داؤ مضبوط',
      excerpt_ur: 'یہ پथिرانا کے بارے میں خبر ہے۔'
    }, 'Popular News test'),
    /Popular News test contains Devanagari script in excerpt_ur/
  );

  assert.equal(
    cron.split('validateUrduScript(').length - 1,
    4,
    'daily, category and Google Trends publishers must all validate Urdu script'
  );
});
