'use strict';

const { json, cors, requireUser, isOwner } = require('../lib/api');

module.exports = async function monitoring(req, res) {
  cors(req, res);
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return json(res, { error: 'Method not allowed.' }, 405);

  let user;
  try {
    user = await requireUser(req, res);
  } catch {
    return json(res, { error: 'Owner verification is temporarily unavailable.' }, 503);
  }
  if (!user) return;
  if (!isOwner(user)) return json(res, { error: 'Owner access required.' }, 403);

  const baseUrl = String(process.env.SUPABASE_URL || '').replace(/\\/+$/, '');
  const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!baseUrl || !serviceKey) return json(res, { error: 'Monitoring is not configured.' }, 503);

  try {
    const response = await fetch(
      baseUrl + '/rest/v1/news_source_checks?select=post_id,source_url,status_code,is_reachable,checked_at,error_summary&order=checked_at.desc&limit=80',
      { headers: { apikey: serviceKey, Authorization: 'Bearer ' + serviceKey }, signal: AbortSignal.timeout(10000) }
    );
    const checks = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(checks)) return json(res, { error: 'Monitoring results are unavailable.' }, 503);
    const latestByUrl = new Map();
    for (const check of checks) {
      if (!latestByUrl.has(check.source_url)) latestByUrl.set(check.source_url, check);
    }
    const latest = [...latestByUrl.values()];
    return json(res, {
      checked: latest.length,
      reachable: latest.filter(item => item.is_reachable).length,
      broken: latest.filter(item => !item.is_reachable).length,
      checks: latest
    });
  } catch {
    return json(res, { error: 'Monitoring results are unavailable.' }, 503);
  }
};
