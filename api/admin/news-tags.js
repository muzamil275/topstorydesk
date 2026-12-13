const { json, cors, requireUser, isOwner, supabaseServiceFetch } = require('../../lib/api');
const { normalizeTags, validStoryId } = require('../../lib/reader-features');

module.exports = async (req, res) => {
  cors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'PUT') return json(res, { error: 'Method not allowed.' }, 405);
  try {
    const user = await requireUser(req, res);
    if (!user) return;
    if (!isOwner(user)) return json(res, { error: 'Owner access required.' }, 403);
    const storyId = String(req.query?.id || '');
    const tags = normalizeTags(req.body?.tags);
    if (!validStoryId(storyId) || !tags) {
      return json(res, { error: 'Provide a valid story ID and up to 10 valid tags.' }, 422);
    }
    const response = await supabaseServiceFetch('rpc/replace_news_post_tags', {
      method: 'POST',
      body: JSON.stringify({ p_post_id: storyId, p_tags: tags })
    });
    if (!response.ok) return json(res, { error: 'Story tags could not be updated.' }, 409);
    return json(res, { ok: true, tags });
  } catch (error) {
    return json(res, { error: error.message || 'Story tags could not be updated.' }, 503);
  }
};
