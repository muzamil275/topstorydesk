'use strict';

const { createDailyUnsubscribeToken } = require('./newsletter-unsubscribe-token');

const PAGE_SIZE = 500;
const REQUEST_TIMEOUT_MS = 12000;
const STALE_DELIVERY_MINUTES = 20;

function newsletterDeliveryConfig() {
  const config = {
    supabaseUrl: String(process.env.SUPABASE_URL || '').replace(/\/+$/, ''),
    serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
    resendKey: process.env.RESEND_API_KEY,
    fromEmail: process.env.NEWSLETTER_FROM_EMAIL,
    siteUrl: process.env.SITE_URL || 'https://topstorydesk.tech'
  };

  if (!config.supabaseUrl || !config.serviceKey || !config.resendKey || !config.fromEmail) {
    throw new Error('Daily newsletter delivery is not configured.');
  }

  const site = new URL(config.siteUrl);
  if (site.protocol !== 'https:' || site.hostname !== 'topstorydesk.tech') {
    throw new Error('Daily newsletter SITE_URL must use the verified TopStoryDesk HTTPS domain.');
  }

  return config;
}

function databaseUrl(config, path) {
  return config.supabaseUrl + '/rest/v1/' + path;
}

async function databaseRequest(config, path, init = {}) {
  const response = await fetch(databaseUrl(config, path), {
    ...init,
    signal: init.signal || AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    headers: {
      apikey: config.serviceKey,
      Authorization: 'Bearer ' + config.serviceKey,
      'Content-Type': 'application/json',
      ...(init.headers || {})
    }
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(payload?.message || payload?.hint || 'Newsletter database request failed.');
    error.status = response.status;
    throw error;
  }

  return payload;
}

function escapeEmailHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[character]));
}

function validEditionDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

async function fetchDailyEdition(config, editionDate) {
  const query = new URLSearchParams({
    select: 'id,category,section,title_en,title_ur,excerpt_en,excerpt_ur,source_name,source_url,published_on,daily_rank',
    is_published: 'eq.true',
    published_on: 'eq.' + editionDate,
    daily_rank: 'gte.1',
    order: 'daily_rank.asc',
    limit: '5'
  });

  query.append('daily_rank', 'lte.5');

  const rows = await databaseRequest(config, 'news_posts?' + query.toString());
  if (!Array.isArray(rows) || rows.length !== 5) {
    throw new Error('The selected daily edition does not contain exactly five published stories.');
  }

  const ranks = rows.map(row => Number(row.daily_rank));
  if (new Set(ranks).size !== 5 || ranks.some(rank => rank < 1 || rank > 5)) {
    throw new Error('The selected daily edition has invalid story ranks.');
  }

  for (const story of rows) {
    if (!story.source_url || !/^https:\/\//i.test(story.source_url)) {
      throw new Error('A daily edition story is missing its original HTTPS source link.');
    }
  }

  return rows;
}

async function fetchActiveSubscribers(config) {
  const subscribers = [];

  for (let offset = 0; offset < 50000; offset += PAGE_SIZE) {
    const query = new URLSearchParams({
      select: 'id,email,status',
      status: 'eq.active',
      order: 'id.asc',
      limit: String(PAGE_SIZE),
      offset: String(offset)
    });

    const rows = await databaseRequest(config, 'newsletter_subscribers?' + query.toString());
    if (!Array.isArray(rows)) {
      throw new Error('Newsletter subscriber list returned an invalid response.');
    }

    subscribers.push(...rows);
    if (rows.length < PAGE_SIZE) {
      return subscribers;
    }
  }

  throw new Error('Newsletter subscriber pagination exceeded its safety limit.');
}

function validSubscriber(subscriber) {
  return Boolean(
    subscriber &&
    /^[1-9]\d{0,18}$/.test(String(subscriber.id || '')) &&
    typeof subscriber.email === 'string' &&
    subscriber.email.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(subscriber.email) &&
    subscriber.status === 'active'
  );
}

function buildStoryEmailBlock(story, language) {
  const title = language === 'ur' ? story.title_ur : story.title_en;
  const excerpt = language === 'ur' ? story.excerpt_ur : story.excerpt_en;
  const storyUrl = 'https://topstorydesk.tech/' +
    (language === 'ur' ? 'ur/story/' : 'story/') +
    encodeURIComponent(String(story.id));
  const sourceUrl = new URL(story.source_url);
  if (sourceUrl.protocol !== 'https:' || sourceUrl.username || sourceUrl.password) {
    throw new Error('A newsletter story contains an unsafe source URL.');
  }

  return '<article style="padding:18px 0;border-bottom:1px solid #e5e1da">' +
    '<p style="margin:0 0 7px;color:#8a6b38;font-size:12px;font-weight:700">' +
    escapeEmailHtml(story.category || story.section || 'News') +
    ' · ' + escapeEmailHtml(story.published_on) +
    '</p><h2 style="margin:0 0 9px;font-size:20px;line-height:1.4">' +
    '<a href="' + escapeEmailHtml(storyUrl) + '" style="color:#241d18;text-decoration:none">' +
    escapeEmailHtml(title || (language === 'ur' ? story.title_en : story.title_ur)) +
    '</a></h2><p style="margin:0 0 12px;line-height:1.7">' +
    escapeEmailHtml(excerpt || '') +
    '</p><p style="margin:0;font-size:13px"><a href="' + escapeEmailHtml(sourceUrl.href) +
    '" target="_blank" rel="noopener noreferrer">' +
    escapeEmailHtml(story.source_name || 'Original source') +
    '</a> · <a href="' + escapeEmailHtml(storyUrl) + '">Read full briefing</a></p></article>';
}

function buildDailyBriefingHtml(stories, editionDate, unsubscribeUrl) {
  const englishStories = stories.map(story => buildStoryEmailBlock(story, 'en')).join('');
  const urduStories = stories.map(story => buildStoryEmailBlock(story, 'ur')).join('');

  return '<!doctype html><html><body style="margin:0;padding:24px;background:#f7f5f0;color:#211c18;font-family:Arial,sans-serif">' +
    '<main style="max-width:720px;margin:0 auto;padding:28px;background:#fff;border:1px solid #e7e1d8;border-radius:16px">' +
    '<p style="margin:0;color:#8a6b38;font-size:12px;font-weight:700;letter-spacing:1px">TOPSTORYDESK DAILY BRIEFING</p>' +
    '<h1 style="font-size:28px;margin:8px 0">Your daily Top 5</h1>' +
    '<p style="color:#6d655d">Edition date: ' + escapeEmailHtml(editionDate) + '</p>' +
    '<p style="line-height:1.7">Five concise stories, with links to their original publishers.</p>' +
    englishStories +
    '<hr style="margin:32px 0;border:0;border-top:2px solid #e7e1d8">' +
    '<div dir="rtl" lang="ur" style="font-family:Arial,sans-serif;text-align:right">' +
    '<p style="color:#8a6b38;font-size:12px;font-weight:700">ٹاپ اسٹوری ڈیسک - روزانہ بریفنگ</p>' +
    '<h1 style="font-size:25px;margin:8px 0">آج کی پانچ اہم خبریں</h1>' +
    '<p style="color:#6d655d">ایڈیشن کی تاریخ: ' + escapeEmailHtml(editionDate) + '</p>' +
    urduStories +
    '</div><footer style="margin-top:28px;padding-top:18px;border-top:1px solid #e7e1d8;color:#6d655d;font-size:12px">' +
    '<p>You receive this email because you confirmed a TopStoryDesk newsletter subscription.</p>' +
    '<p><a href="' + escapeEmailHtml(unsubscribeUrl) + '">Unsubscribe from daily briefings</a></p>' +
    '<p><a href="https://topstorydesk.tech/privacy.html">Privacy information</a></p>' +
    '</footer></main></body></html>';
}

function createUnsubscribeUrl(config, email) {
  const token = createDailyUnsubscribeToken(email);
  const url = new URL('/newsletter.html', config.siteUrl);
  url.searchParams.set('action', 'unsubscribe');
  url.searchParams.set('token', token);
  return url.toString();
}

async function claimDelivery(config, subscriberId, editionDate) {
  const baseQuery = 'subscriber_id=eq.' + encodeURIComponent(subscriberId) +
    '&edition_date=eq.' + encodeURIComponent(editionDate);

  const inserted = await databaseRequest(
    config,
    'newsletter_delivery_log?on_conflict=subscriber_id,edition_date',
    {
      method: 'POST',
      headers: { Prefer: 'resolution=ignore-duplicates,return=representation' },
      body: JSON.stringify([{
        subscriber_id: subscriberId,
        edition_date: editionDate,
        status: 'queued'
      }])
    }
  );

  if (Array.isArray(inserted) && inserted.length === 1) {
    const claimed = await databaseRequest(
      config,
      'newsletter_delivery_log?' + baseQuery + '&status=eq.queued',
      {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ status: 'sending', error_code: null })
      }
    );
    return Array.isArray(claimed) && claimed.length === 1;
  }

  const retryFailed = await databaseRequest(
    config,
    'newsletter_delivery_log?' + baseQuery + '&status=eq.failed',
    {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        status: 'sending',
        error_code: null,
        sent_at: null,
        created_at: new Date().toISOString()
      })
    }
  );
  if (Array.isArray(retryFailed) && retryFailed.length === 1) {
    return true;
  }

  const staleBefore = new Date(Date.now() - STALE_DELIVERY_MINUTES * 60 * 1000).toISOString();
  const retryStale = await databaseRequest(
    config,
    'newsletter_delivery_log?' + baseQuery +
      '&status=in.(queued,sending)&created_at=lt.' + encodeURIComponent(staleBefore),
    {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        status: 'sending',
        error_code: null,
        created_at: new Date().toISOString()
      })
    }
  );

  return Array.isArray(retryStale) && retryStale.length === 1;
}

async function sendProviderEmail(config, recipient, subject, html) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + config.resendKey,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: config.fromEmail,
      to: [recipient],
      subject,
      html
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  });

  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.id) {
    const error = new Error('Resend did not confirm newsletter delivery.');
    error.status = response.status;
    throw error;
  }

  return result.id;
}

async function markDeliverySent(config, subscriberId, editionDate, providerMessageId) {
  const query = 'newsletter_delivery_log?subscriber_id=eq.' +
    encodeURIComponent(subscriberId) + '&edition_date=eq.' +
    encodeURIComponent(editionDate) + '&status=eq.sending';

  const rows = await databaseRequest(config, query, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({
      status: 'sent',
      provider_message_id: providerMessageId,
      error_code: null,
      sent_at: new Date().toISOString()
    })
  });

  if (!Array.isArray(rows) || rows.length !== 1) {
    throw new Error('Newsletter provider accepted the email, but delivery status could not be recorded.');
  }
}

async function markDeliveryFailed(config, subscriberId, editionDate, error) {
  const query = 'newsletter_delivery_log?subscriber_id=eq.' +
    encodeURIComponent(subscriberId) + '&edition_date=eq.' +
    encodeURIComponent(editionDate) + '&status=eq.sending';

  await databaseRequest(config, query, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      status: 'failed',
      error_code: String(error?.status || error?.name || 'delivery_failed').slice(0, 80)
    })
  });
}

async function sendSubscriberBriefing(config, subscriber, stories, editionDate) {
  const unsubscribeUrl = createUnsubscribeUrl(config, subscriber.email);
  const html = buildDailyBriefingHtml(stories, editionDate, unsubscribeUrl);
  const subject = 'TopStoryDesk Daily Top 5 - ' + editionDate;

  const providerMessageId = await sendProviderEmail(
    config,
    subscriber.email,
    subject,
    html
  );

  await markDeliverySent(config, subscriber.id, editionDate, providerMessageId);
  return providerMessageId;
}

async function deliverToSubscriber(config, subscriber, stories, editionDate) {
  if (!validSubscriber(subscriber)) {
    return { status: 'skipped', reason: 'invalid_or_inactive_subscriber' };
  }

  const claimed = await claimDelivery(config, subscriber.id, editionDate);
  if (!claimed) {
    return { status: 'skipped', reason: 'already_claimed_or_sent' };
  }

  try {
    const messageId = await sendSubscriberBriefing(config, subscriber, stories, editionDate);
    return { status: 'sent', messageId };
  } catch (error) {
    try {
      await markDeliveryFailed(config, subscriber.id, editionDate, error);
    } catch (loggingError) {
      console.error('[newsletter] failed to record delivery failure:', loggingError.message);
    }

    return {
      status: 'failed',
      reason: String(error?.message || 'delivery_failed').slice(0, 160)
    };
  }
}

async function sendDailyBriefing(editionDate) {
  if (!validEditionDate(editionDate)) {
    throw new Error('A valid Pakistan edition date is required for newsletter delivery.');
  }

  const config = newsletterDeliveryConfig();
  const stories = await fetchDailyEdition(config, editionDate);
  const subscribers = await fetchActiveSubscribers(config);
  const results = [];

  for (const subscriber of subscribers) {
    results.push(await deliverToSubscriber(config, subscriber, stories, editionDate));
  }

  const sent = results.filter(result => result.status === 'sent').length;
  const failed = results.filter(result => result.status === 'failed').length;
  const skipped = results.filter(result => result.status === 'skipped').length;

  return {
    editionDate,
    subscribers: subscribers.length,
    sent,
    failed,
    skipped
  };
}

module.exports = {
  sendDailyBriefing,
  validEditionDate,
  buildDailyBriefingHtml,
  createUnsubscribeUrl
};
