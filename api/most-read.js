const { json, cors, supabaseFetch, dbJson } = require('../lib/api');
const { clientIp, rateLimit } = require('../lib/rate-limit');
const { validMostReadPeriod } = require('../lib/reader-features');

module.exports = async (req, res) => {
  cors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return json(res, { error: 'Method not allowed.' }, 405);
  const period = validMostReadPeriod(String(req.query?.period || '24h'));
  if (!period) return json(res, { error: 'Use period=24h, 7d, or all.' }, 400);
  const limit = rateLimit(`most-read:${clientIp(req)}`, 60, 60_000);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfter));
    return json(res, { error: 'Too many requests. Please try again in a minute.' }, 429);
  }
  try {
    const response = await supabaseFetch('rpc/most_read_news', {
      method: 'POST',
      body: JSON.stringify({ p_period: period, p_limit: 5 })
    });
    const stories = await dbJson(response);
    if (!response.ok) return json(res, { error: 'Most Read is temporarily unavailable.' }, 503);
    res.setHeader('Cache-Control', 'public, max-age=20, s-maxage=45, stale-while-revalidate=120');
    return json(res, { period, stories: Array.isArray(stories) ? stories : [] });
  } catch {
    return json(res, { error: 'Most Read is temporarily unavailable.' }, 503);
  }
};
