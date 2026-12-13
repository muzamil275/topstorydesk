const { json, cors, supabaseFetch, dbJson } = require('../lib/api');
const { searchTerm, tagFilter } = require('../lib/reader-features');
const { clientIp, rateLimit } = require('../lib/rate-limit');

module.exports = async (req, res) => {
  cors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return json(res, { error: 'Method not allowed.' }, 405);
  const limit = rateLimit(`reader-search:${clientIp(req)}`, 40, 60_000);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfter));
    return json(res, { error: 'Too many searches. Please try again in a minute.' }, 429);
  }
  const query = searchTerm(req.query?.q || '');
  const tag = tagFilter(req.query?.tag || '');
  if (req.query?.q && !query) return json(res, { error: 'Search must be 100 characters or fewer.' }, 400);
  if (req.query?.tag && !tag) return json(res, { error: 'Tag must be 40 characters or fewer.' }, 400);
  if (!query && !tag) return json(res, { error: 'Enter a search term or choose a tag.' }, 400);
  try {
    const response = await supabaseFetch('rpc/search_news', {
      method: 'POST',
      body: JSON.stringify({ p_query: query, p_tag: tag, p_limit: 30 })
    });
    const stories = await dbJson(response);
    if (!response.ok) return json(res, { error: 'Search is temporarily unavailable.' }, 503);
    res.setHeader('Cache-Control', 'public, max-age=15, s-maxage=30, stale-while-revalidate=60');
    return json(res, { query, tag, stories: Array.isArray(stories) ? stories : [] });
  } catch {
    return json(res, { error: 'Search is temporarily unavailable.' }, 503);
  }
};
