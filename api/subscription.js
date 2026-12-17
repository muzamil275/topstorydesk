const { json, cors, requireUser, isOwner, supabaseFetch, dbJson } = require('../lib/api');

module.exports = async (req, res) => {
  cors(req, res);
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  const authHeader = req.headers.authorization || '';
  try {
    const user = await requireUser(req, res);
    if (!user) return;

    if (req.method === 'GET') {
      const found = await supabaseFetch(`subscriptions?user_id=eq.${encodeURIComponent(user.id)}&select=id,plan,status,access_ends_at,created_at,updated_at&limit=1`, { authHeader });
      if (!found.ok) return json(res, { error:'Could not load your Premium subscription.' }, 503);
      const rows = await dbJson(found);
      if (!Array.isArray(rows)) return json(res, { error:'Could not load your Premium subscription. Please retry.' }, 503);
      const sub = rows[0] || null;
      const paymentsFound = await supabaseFetch(`payments?user_id=eq.${encodeURIComponent(user.id)}&select=id,method,transaction_id,amount,status,created_at,reviewed_at&order=created_at.desc&limit=20`, { authHeader });
      if (!paymentsFound.ok) return json(res, { error:'Could not load payment history. Please retry.' }, 503);
      const payments = await dbJson(paymentsFound);
      if (!Array.isArray(payments)) return json(res, { error:'Could not load payment history. Please retry.' }, 503);
      if (isOwner(user)) return json(res, { owner:true, subscription:{plan:'premium',status:'active',access_ends_at:null,active:true,owner:true}, payments:Array.isArray(payments)?payments:[] });
      const active = Boolean(sub && ['active','provisional','cancelled'].includes(sub.status) && sub.access_ends_at && new Date(sub.access_ends_at).getTime() > Date.now());
      return json(res, { owner:false, subscription:sub ? {...sub,active}:null, payments:Array.isArray(payments)?payments:[] });
    }

    if (req.method !== 'POST') return json(res, { error:'Method not allowed.' }, 405);
    if (isOwner(user)) return json(res, { error:'Owner accounts are managed separately.' }, 403);
    const found = await supabaseFetch(`subscriptions?user_id=eq.${encodeURIComponent(user.id)}&select=id,plan,status,access_ends_at&limit=1`, { authHeader });
    if (!found.ok) return json(res, { error:'Could not load your Premium subscription.' }, 503);
    const rows = await dbJson(found);
    if (!Array.isArray(rows)) return json(res, { error:'Could not load your Premium subscription. Please retry.' }, 503);
    const sub = rows[0] || null;
    const expiry = sub?.access_ends_at ? Date.parse(sub.access_ends_at) : NaN;
    if (!sub || sub.plan !== 'premium' || !['active','provisional'].includes(sub.status) || !Number.isFinite(expiry) || expiry <= Date.now()) {
      return json(res, { error:'There is no active Premium subscription to cancel.' }, 409);
    }
    // The user-facing RLS policy intentionally prevents direct status changes.
    // Use the existing ownership-checking RPC, which updates only auth.uid()'s
    // eligible Premium row and returns the confirmed cancellation result.
    const cancelled = await supabaseFetch('rpc/cancel_own_subscription', { method:'POST', authHeader });
    if (!cancelled.ok) return json(res, { error:'Could not cancel Premium. Please try again.' }, 503);
    const cancelledRows = await dbJson(cancelled);
    if (!Array.isArray(cancelledRows)) return json(res, { error:'Could not verify the cancellation result. Please retry.' }, 503);
    const cancelledSub = cancelledRows[0];
    if (!cancelledSub || cancelledSub.status !== 'cancelled' || !cancelledSub.access_ends_at) {
      return json(res, { error:'Your Premium subscription could not be cancelled. Please refresh and try again.' }, 409);
    }
    return json(res, { ok:true, status:'cancelled', access_ends_at:cancelledSub.access_ends_at, message:'Premium has been cancelled. Your access remains available until the current expiry date.' });
  } catch (e) { return json(res, { error:e.message || 'Subscription request failed.' }, 500); }
};
