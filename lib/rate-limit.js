// Best-effort in-process rate limiting for Vercel API handlers.
// This reduces bursts on a warm function instance; it is not a distributed limiter.
const buckets = global.__PNW_RATE_LIMIT_BUCKETS || (global.__PNW_RATE_LIMIT_BUCKETS = new Map());
let lastPruneAt = global.__PNW_RATE_LIMIT_LAST_PRUNE || 0;

function clientIp(req) {
  // Vercel supplies x-real-ip from the connection. Prefer it over the
  // client-controlled leading x-forwarded-for value to reduce spoofed buckets.
  const trusted = String(req.headers['x-real-ip'] || '').trim();
  if (trusted) return trusted.slice(0, 64);
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',').at(-1).trim();
  return forwarded.slice(0, 64) || String(req.socket?.remoteAddress || 'unknown').slice(0, 64);
}

function rateLimit(key, maxRequests, windowMs) {
  const now = Date.now();
  if (now - lastPruneAt >= 60_000) {
    for (const [bucketKey, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(bucketKey);
    }
    // Keep memory bounded if a large number of distinct keys arrive.
    while (buckets.size >= 5000) buckets.delete(buckets.keys().next().value);
    lastPruneAt = now;
    global.__PNW_RATE_LIMIT_LAST_PRUNE = now;
  }
  let bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    // Bound memory even when a burst creates many unique client keys inside
    // the one-minute pruning interval.
    while (buckets.size >= 5000) buckets.delete(buckets.keys().next().value);
    bucket = { count: 0, resetAt: now + windowMs };
    buckets.set(key, bucket);
  }
  bucket.count += 1;
  return {
    allowed: bucket.count <= maxRequests,
    retryAfter: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))
  };
}


async function persistentRateLimit(key, maxRequests, windowMs) {
  const baseUrl = String(process.env.SUPABASE_URL || '').replace(/\\/+$/, '');
  const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!baseUrl || !serviceKey) return rateLimit(key, maxRequests, windowMs);
  const crypto = require('node:crypto');
  const bucketKey = crypto.createHash('sha256').update(String(key)).digest('hex');
  try {
    const response = await fetch(baseUrl + '/rest/v1/rpc/consume_form_rate_limit', {
      method: 'POST',
      headers: { apikey: serviceKey, Authorization: 'Bearer ' + serviceKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_bucket_key: bucketKey, p_limit: maxRequests, p_window_seconds: Math.max(1, Math.ceil(windowMs / 1000)) }),
      signal: AbortSignal.timeout(5000)
    });
    if (!response.ok) throw new Error('Persistent rate limiting is unavailable.');
    const result = await response.json();
    const row = Array.isArray(result) ? result[0] : result;
    if (typeof row?.allowed !== 'boolean') throw new Error('Rate limiter returned an invalid response.');
    return { allowed: row.allowed, retryAfter: Math.max(1, Number(row.retry_after) || 1) };
  } catch {
    return rateLimit(key, maxRequests, windowMs);
  }
}
module.exports = { clientIp, rateLimit, persistentRateLimit };
