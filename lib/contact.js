'use strict';

const { json, cors, parseJsonBody } = require('./api');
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
    to: process.env.CONTACT_TO_EMAIL,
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


async function sendContactEmail(config, data) {
  const html = '<h2>TopStoryDesk contact message</h2>' +
    '<p><strong>Name:</strong> ' + escapeHtml(data.name) + '</p>' +
    '<p><strong>Email:</strong> ' + escapeHtml(data.email) + '</p>' +
    '<p><strong>Topic:</strong> ' + escapeHtml(data.topic) + '</p>' +
    '<p><strong>Message:</strong></p><p>' + escapeHtml(data.message).replace(/\n/g, '<br>') + '</p>' +
    '<p>Submitted through <a href="' + escapeHtml(config.siteUrl) + '/contact.html">TopStoryDesk Contact</a>.</p>';
 ¶»§q«^