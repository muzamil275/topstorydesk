const crypto = require('crypto');
const { json, cors, supabaseServiceFetch, dbJson } = require('../lib/api');
const { clientIp, rateLimit } = require('../lib/rate-limit');
const { isObviousBot, validStoryId } = require('../lib/reader-features');

const COOKIE_NAME = 'pnw_reader';
const COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

function cookieValue(req) {
  const cookies = String(req.headers.cookie || '').split(';');
  const item = cookies.find(value => value.trim().startsWith(`${COOKIE_NAME}=`));
  const value = item?.trim().slice(COOKIE_NAME.length + 1);
  return value && /^[A-Za-z0-9_-]{40,60}$/.test(value) ? value : null;
}

module.exports = async (req, res) => {
  cors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return json(res, { error: 'Method not allowed.' }, 405);
  if (isObviousBot(req.headers['user-agent'])) return json(res, { recorded: false }, 202);
  const storyId = String(req.body?.storyId || '');
  if (!validStoryId(storyId)) return json(res, { error: 'A valid story ID is required.' }, 400);
  const limit = rateLimit(`reader-view:${clientIp(req)}`, 30, 60_000);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfter));
    return json(res, { error: 'Too many view requests.' }, 429);
  }
  let visitorId = cookieValue(req);
  if (!visitorId) {
    visitorId = crypto.randomBytes(32).toString('base64url');
    res.setHeader('Set-Cookie', `${COOKIE_NAME}=${visitorId}; Max-Age=${COOKIE_MAX_AGE}; Path=/api/reader-view; HttpOnly; Secure; SameSite=Lax`);
  }
  try {
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!key) return json(res, { error: 'Reader view collection is not configured.' }, 503);
    const viewerHash = crypto.createHmac('sha256', key).update(visitorId).digest('hex');
    const response = await supabaseServiceFetch('rpc/record_reader_story_view', {
      method: 'POST',
      body: JSON.stringify({ p_story_id: storyId, p_viewer_hash: viewerHash })
    });
    const recorded = await dbJson(response);
    if (!response.ok) return json(res, { error: 'Could not record this view.' }, 503);
    return json(res, { recorded: recorded === true });
  } catch {
    return json(res, { error: 'Reader view collection is not configured.' }, 503);
  }
};
