'use strict';

const { json, cors, parseRequestBody } = require('./api');
const { clientIp, rateLimit } = require('./rate-limit');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TOPICS = new Set(['general', 'news-tip', 'correction', 'support']);

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
}

function contactConfig() {
  const values = {
    apiKey: process.env.RESEND_API_KEY,
    to: process.env.CONTACT_TO_EMAIL || process.env.OWNER_EMAIL,
    from: process.env.CONTACT_FROM_EMAIL,
    siteUrl: process.env.SITE_URL || 'https://topstorydesk.tech'
  };
  if (!values.apiKey || !values.to || !values.from) return null;
  if (!EMAIL_RE.test(values.to) || !EMAIL_RE.test(values.from.replace(/^.*<([^>]+)>$/, '$1'))) return null;
  try {
    if (new URL(values.siteUrl).protocol !== 'https:') return null;
  } catch {
    return null;
  }
  return values;
}

async function parseContactBody(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === 'string' && req.body.trim()) {
    try { return JSON.parse(req.body); } catch { throw Object.assign(new Error('Invalid form data.'), { statusCode: 400 }); }
  }
  return (await parseRequestBody(req)).fields;
}

async function sendContactEmail(config, data) {
  const html = '<h2>TopStoryDesk contact message</h2>' +
    '<p><strong>Name:</strong> ' + escapeHtml(data.name) + '</p>' +
    '<p><strong>Email:</strong> ' + escapeHtml(data.email) + '</p>' +
    '<p><strong>Topic:</strong> ' + escapeHtml(data.topic) + '</p>' +
    '<p><strong>Message:</strong></p><p>' + escapeHtml(data.message).replace(/\n/g, '<br>') + '</p>' +
    '<p>Submitted through <a href="' + escapeHtml(config.siteUrl) + '/contact.html">TopStoryDesk Contact</a>.</p>';
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + config.apiKey,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: config.from,
      to: [config.to],
      reply_to: data.email,
      subject: '[TopStoryDesk] ' + data.topicLabel,
      html
    }),
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error('Contact message delivery failed.');
}

module.exports = async function contactHandler(req, res) {
  cors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return json(res, { error: 'Method not allowed.' }, 405);
  }
  const limit = rateLimit('contact:' + clientIp(req), 4, 60 * 60 * 1000);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfter));
    return json(res, { error: 'Too many messages. Please try again later.' }, 429);
  }
  const config = contactConfig();
  if (!config) return json(res, { error: 'Contact form delivery is not configured yet. Please use the official support email.' }, 503);
  let body;
  try {
    body = await parseContactBody(req);
  } catch (error) {
    return json(res, { error: error.message || 'Invalid form data.' }, error.statusCode || 400);
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return json(res, { error: 'Invalid form data.' }, 400);
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const topic = typeof body.topic === 'string' ? body.topic.trim().toLowerCase() : '';
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (name.length < 2 || name.length > 80) return json(res, { error: 'Enter a name between 2 and 80 characters.' }, 400);
  if (!EMAIL_RE.test(email) || email.length > 254) return json(res, { error: 'Enter a valid email address.' }, 400);
  if (!TOPICS.has(topic)) return json(res, { error: 'Choose a valid contact topic.' }, 400);
  if (message.length < 10 || message.length > 5000) return json(res, { error: 'Your message must be between 10 and 5,000 characters.' }, 400);
  const topicLabels = {
    general: 'General inquiry',
    'news-tip': 'News tip',
    correction: 'Correction request',
    support: 'Technical support'
  };
  try {
    await sendContactEmail(config, { name, email, topic, message, topicLabel: topicLabels[topic] });
    return json(res, { ok: true, message: 'Your message has been sent. Thank you for contacting TopStoryDesk.' }, 200);
  } catch {
    return json(res, { error: 'Your message could not be delivered right now. Please try again later.' }, 502);
  }
};
