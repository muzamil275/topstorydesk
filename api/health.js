'use strict';

const { cors, json, supabaseFetch, dbJson } = require('../lib/api');

module.exports = async function health(req, res) {
  cors(req, res);
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET, OPTIONS');
    return json(res, { status: 'method_not_allowed' }, 405);
  }

  try {
    const response = await supabaseFetch('news_posts?is_published=eq.true&select=id&limit=1');
    const rows = await dbJson(response);
    if (!response.ok || !Array.isArray(rows)) {
      return json(res, { status: 'degraded', database: 'unavailable' }, 503);
    }
    return json(res, { status: 'ok', database: 'ok', timestamp: new Date().toISOString() });
  } catch {
    return json(res, { status: 'degraded', database: 'unavailable' }, 503);
  }
};
