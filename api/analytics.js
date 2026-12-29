'use strict';

const { json, cors, requireUser, isOwner } = require('../lib/api');

module.exports = async function analytics(req, res) {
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

  const days = Math.max(1, Math.min(90, Number.parseInt(req.query?.days || '7', 10) || 7));
  const baseUrl = String(process.env.SUPABASE_URL || '').replace(/\\/+$/, '');
  const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!baseUrl || !serviceKey) return json(res, { error: 'Analytics service is not configured.' }, 503);

  try {
    const response = await fetch(baseUrl + '/rest/v1/rpc/get_reader_analytics', {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: 'Bearer ' + serviceKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ p_days: days }),
      signal: AbortSignal.timeout(10000)
    });
    const rows = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(rows)) return json(res, { error: 'Reader analytics are temporarily unavailable.' }, 503);
    const totals = rows.reduce((result, row) => {
      result.totalViews += Number(row.total_views || 0);
      result.uniqueReaders += Number(row.unique_readers || 0);
      result.byLanguage[row.language] = (result.byLanguage[row.language] || 0) + Number(row.total_views || 0);
      result.bySection[row.section] = (result.bySection[row.section] || 0) + Number(row.total_views || 0);
      return result;
    }, { totalViews: 0, uniqueReaders: 0, byLanguage: {}, bySection: {} });
    return json(res, { days, totals, breakdown: rows });
  } catch {
    return json(res, { error: 'Reader analytics are temporarily unavailable.' }, 503);
  }
};
