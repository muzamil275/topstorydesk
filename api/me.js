const { json, cors, requireUser, isOwner, supabaseFetch, dbJson } = require('../lib/api');
module.exports = async (req, res) => {
  cors(req, res); res.setHeader('Cache-Control', 'private, no-store'); if (req.method === 'OPTIONS') return res.status(204).end(); if (req.method !== 'GET') return json(res, { error: 'Method not allowed.' }, 405);
  try {
    const user = await requireUser(req, res); if (!user) return; const owner = isOwner(user);
    const r = await supabaseFetch(`subscriptions?user_id=eq.${encodeURIComponent(user.id)}&select=plan,status,access_ends_at&limit=1`, { authHeader: req.headers.authorization || '' });
    if (!r.ok) return json(res, { error: 'Could not verify your Premium subscription. Please retry.' }, 503);
    const rows = await dbJson(r); if (!Array.isArray(rows)) return json(res, { error: 'Could not verify your Premium subscription. Please retry.' }, 503); const sub = rows[0] || null;
    const pendingRes = await supabaseFetch(`payments?user_id=eq.${encodeURIComponent(user.id)}&status=eq.pending&select=id&limit=1`, { authHeader: req.headers.authorization || '' });
    if (!pendingRes.ok) return json(res, { error: 'Could not verify pending payment status. Please retry.' }, 503);
    const pendingRows = await dbJson(pendingRes); if (!Array.isArray(pendingRows)) return json(res, { error: 'Could not verify pending payment status. Please retry.' }, 503);
    const pendingPayment = pendingRows.length > 0;
    const accessStatuses = ['provisional','active','cancelled'];
    const active = owner || Boolean(sub && accessStatuses.includes(sub.status) && sub.access_ends_at && new Date(sub.access_ends_at).getTime() > Date.now());
    return json(res, { user: { id:user.id, email:user.email||null, phone:user.phone||null, isAdmin:owner, isOwner:owner }, pendingPayment, subscription: owner ? { plan:'premium', status:'active', access_ends_at:null, active:true, owner:true } : (sub ? { ...sub, active } : null) });
  } catch (e) { return json(res, { error:e.message || 'Account request failed.' }, 500); }
};
