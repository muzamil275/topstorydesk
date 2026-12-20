'use strict';

const crypto = require('node:crypto');
const { json, cors, parseRequestBody } = require('./api');
const { clientIp, rateLimit } = require('./rate-limit');
const { verifyDailyUnsubscribeToken } = require('./newsletter-unsubscribe-token');

const WINDOW_MS = 60 * 60 * 1000;
const SUBSCRIBE_LIMIT = 5;
const CONFIRM_LIMIT = 10;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function digest(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}
function validEmail(value) {
  return typeof value === 'string' && value.length <= 254 && EMAIL_RE.test(value.trim());
}
function config() {
  const values = {
    url: process.env.SUPABASE_URL,
    serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
    resendKey: process.env.RESEND_API_KEY,
    from: process.env.NEWSLETTER_FROM_EMAIL,
    siteUrl: process.env.SITE_URL || 'https://topstorydesk.tech'
  };
  if (!values.url || !values.serviceKey || !values.resendKey || !values.from) return null;
  try {
    const from = new URL(values.siteUrl);
    if (from.protocol !== 'https:') return null;
  } catch { return null; }
  return values;
}
async function database(cfg, path, init = {}) {
  return fetch(`${cfg.url}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: cfg.serviceKey,
      Authorization: `Bearer ${cfg.serviceKey}`,
      'Content-Type': 'application/json',
      ...(init.headers || {})
    }
  });
}
async function sendEmail(cfg, to, subject, html) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.resendKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: cfg.from, to: [to], subject, html })
  });
  if (!response.ok) throw new Error('Newsletter email delivery is unavailable.');
}
function pageLink(cfg, params) {
  return new URL(`/newsletter?${new URLSearchParams(params)}`, cfg.siteUrl).toString();
}

module.exports = async (req, res) => {
  cors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return json(res, { error: 'Method not allowed.' }, 405);

  const cfg = config();
  if (!cfg) return json(res, { error: 'Newsletter sign-up is not available yet. Email verification is not configured.' }, 503);

  let body;
  try {
    if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
      body = req.body;
    } else if (typeof req.body === 'string' && req.body.trim()) {
      body = JSON.parse(req.body);
    } else {
      body = (await parseRequestBody(req)).fields;
    }
  } catch (error) {
    return json(res, { error: error.message || 'Invalid request.' }, error.statusCode || 400);
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return json(res, { error: 'Invalid newsletter request.' }, 400);
  }

  const action = String(body.action || '');
  if (!['subscribe', 'confirm', 'unsubscribe'].includes(action)) {
    return json(res, { error: 'Unsupported newsletter action.' }, 400);
  }
  // Keep confirmation clicks separate from signup requests. A few signup
  // attempts must not consume the confirmation link's rate-limit allowance.
  const maxRequests = action === 'subscribe' ? SUBSCRIBE_LIMIT : CONFIRM_LIMIT;
  const limit = rateLimit(`newsletter:${action}:${clientIp(req)}`, maxRequests, WINDOW_MS);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfter));
    return json(res, { error: 'Too many requests. Please wait before trying again.' }, 429);
  }

  if (action === 'subscribe') {
    if (body.consent !== true) return json(res, { error: 'Please confirm that you agree to receive the TopStoryDesk newsletter.' }, 400);
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!validEmail(email)) return json(res, { error: 'Enter a valid email address.' }, 400);
    let existing;
    try {
      const lookup = await database(cfg, `newsletter_subscribers?email=eq.${encodeURIComponent(email)}&select=id,status&limit=1`);
      if (!lookup.ok) return json(res, { error: 'We could not verify your newsletter status. Please try again later.' }, 503);
      existing = await lookup.json().catch(() => null);
      if (!Array.isArray(existing)) return json(res, { error: 'We could not verify your newsletter status. Please try again later.' }, 503);
    } catch {
      return json(res, { error: 'We could not verify your newsletter status. Please try again later.' }, 503);
    }
    if (existing[0]?.status === 'active') {
      return json(res, { message: 'If this address can be subscribed, check your email for confirmation. Active subscriptions remain unchanged.' }, 202);
    }
    const token = crypto.randomBytes(32).toString('base64url');
    const unsubscribeToken = crypto.randomBytes(32).toString('base64url');
    const expires = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const saved = await database(cfg, 'newsletter_subscribers?on_conflict=email', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        email,
        status: 'pending',
        confirmation_token_hash: digest(token),
        confirmation_expires_at: expires,
        unsubscribe_token_hash: digest(unsubscribeToken),
        consent_text: 'I agree to receive the TopStoryDesk newsletter by email.',
        consented_at: new Date().toISOString(),
        confirmed_at: null,
        unsubscribed_at: null
      })
    });
    if (!saved.ok) return json(res, { error: 'We could not save your request. Please try again later.' }, 503);
    const confirmUrl = pageLink(cfg, { action: 'confirm', token });
    const unsubscribeUrl = pageLink(cfg, { action: 'unsubscribe', token: unsubscribeToken });
    try {
      await sendEmail(cfg, email, 'Confirm your TopStoryDesk newsletter subscription',
        `<p>Please confirm that you want to receive the TopStoryDesk newsletter.</p><p><a href="${confirmUrl}">Confirm subscription</a></p><p>If you did not request this, ignore this email. You will not be subscribed.</p><p><a href="${unsubscribeUrl}">Unsubscribe</a></p>`);
    } catch {
      return json(res, { error: 'Your request is saved as pending, but the confirmation email could not be sent. You are not subscribed.' }, 502);
    }
    return json(res, { message: 'If this address can be subscribed, check your email for confirmation. Active subscriptions remain unchanged.' }, 202);
  }

  if (action === 'confirm' || action === 'unsubscribe') {
    const token = typeof body.token === 'string' ? body.token : '';
    const isConfirm = action === 'confirm';
    const validToken = isConfirm
      ? /^[A-Za-z0-9_-]{40,60}$/.test(token)
      : /^[A-Za-z0-9_.-]{40,500}$/.test(token);
    if (!validToken) return json(res, { error: 'This link is invalid or expired.' }, 400);

    const now = new Date().toISOString();
    const filter = isConfirm
      ? `confirmation_token_hash=eq.${digest(token)}&status=eq.pending&confirmation_expires_at=gt.${encodeURIComponent(now)}`
      : `unsubscribe_token_hash=eq.${digest(token)}&status=neq.unsubscribed`;
    const updated = await database(cfg, `newsletter_subscribers?${filter}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(isConfirm
        ? { status: 'active', confirmed_at: now, confirmation_token_hash: null, confirmation_expires_at: null }
        : { status: 'unsubscribed', unsubscribed_at: now, confirmation_token_hash: null, confirmation_expires_at: null })
    });
    if (!updated.ok) return json(res, { error: 'We could not update your subscription. Please try again later.' }, 503);

    const rows = await updated.json().catch(() => []);
    if (Array.isArray(rows) && rows.length === 1) {
      return json(res, { message: isConfirm ? 'Your email is confirmed. You are subscribed.' : 'You have been unsubscribed.' });
    }

    if (!isConfirm) {
      const signedEmail = verifyDailyUnsubscribeToken(token);
      if (signedEmail) {
        const signedUpdate = await database(
          cfg,
          'newsletter_subscribers?email=eq.' + encodeURIComponent(signedEmail) + '&status=neq.unsubscribed',
          {
            method: 'PATCH',
            headers: { Prefer: 'return=representation' },
            body: JSON.stringify({
              status: 'unsubscribed',
              unsubscribed_at: now,
              confirmation_token_hash: null,
              confirmation_expires_at: null
            })
          }
        );
        if (!signedUpdate.ok) {
          return json(res, { error: 'We could not update your subscription. Please try again later.' }, 503);
        }
        const signedRows = await signedUpdate.json().catch(() => []);
        if (Array.isArray(signedRows) && signedRows.length === 1) {
          return json(res, { message: 'You have been unsubscribed.' });
        }
      }
    }

    return json(res, { error: 'This link is invalid, expired, or already used.' }, 400);
  }

  return json(res, { error: 'Unsupported newsletter action.' }, 400);
};

module.exports.validEmail = validEmail;
module.exports.digest = digest;
