'use strict';

const crypto = require('node:crypto');

function unsubscribeSigningSecret() {
  const secret = process.env.NEWSLETTER_UNSUBSCRIBE_SECRET || process.env.RESEND_API_KEY;
  if (!secret || !String(secret).trim()) {
    throw new Error('Newsletter unsubscribe signing is not configured.');
  }
  return String(secret).trim();
}

function encodeEmail(email) {
  return Buffer.from(String(email).trim().toLowerCase(), 'utf8').toString('base64url');
}

function decodeEmail(payload) {
  try {
    const email = Buffer.from(payload, 'base64url').toString('utf8');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return null;
    }
    return email.toLowerCase();
  } catch {
    return null;
  }
}

function signPayload(payload, secret) {
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

function createDailyUnsubscribeToken(email) {
  const payload = encodeEmail(email);
  const signature = signPayload(payload, unsubscribeSigningSecret());
  return payload + '.' + signature;
}

function verifyDailyUnsubscribeToken(token) {
  if (typeof token !== 'string' || token.length > 500) {
    return null;
  }

  const parts = token.split('.');
  if (parts.length !== 2) {
    return null;
  }

  const [payload, suppliedSignature] = parts;
  if (!/^[A-Za-z0-9_-]{10,400}$/.test(payload) || !/^[a-f0-9]{64}$/.test(suppliedSignature)) {
    return null;
  }

  let expectedSignature;
  try {
    expectedSignature = signPayload(payload, unsubscribeSigningSecret());
  } catch {
    return null;
  }

  const supplied = Buffer.from(suppliedSignature, 'hex');
  const expected = Buffer.from(expectedSignature, 'hex');
  if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) {
    return null;
  }

  return decodeEmail(payload);
}

module.exports = {
  createDailyUnsubscribeToken,
  verifyDailyUnsubscribeToken
};
