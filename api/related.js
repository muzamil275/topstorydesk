const { json, cors, supabaseFetch, dbJson } = require('../lib/api');
const { clientIp, rateLimit } = require('../lib/rate-limit');
const { uniqueRelatedStories, validStoryId } = require('../lib/reader-features');

module.exports = async (req, res) => {
  cors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return json(res, { error: 'Method not allowed.' }, 405);
  const storyId = String(req.query?.id || '');
  if (!validStoryId(storyId)) return json(res, { error: 'A valid story ID is required.' }, 400);
  const limit = rateLimit(`reader-related:${clientIp(req)}`, 60, 60_000);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfter));
    return json(res, { error: 'Too many requests. Please try again in a minute.' }, 429);
  }
  try {
    const response = await supabaseFetch('rpc/related_news', {
      method: 'POST',
      body: JSON.stringify({ p_story_id: storyId, p_limit: 4 })
    });
    const stories = await dbJson(response);
    if (!response.ok) return json(res, { error: 'Related stories are temporarily unavailable.' }, 503);
    return json(res, { stories: uniqueRelatedStories(stories, storyId) });
  } catch {
    return json(res, { error: 'Related stories are temporarily unavailable.' }, 503);
  }
};
