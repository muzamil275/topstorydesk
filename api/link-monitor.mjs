const SITE = 'https://topstorydesk.tech';
const DEFAULT_LIMIT = 35;

function env(name) {
  return String(process.env[name] || '').trim();
}

function headersFor(key) {
  return {
    apikey: key,
    Authorization: 'Bearer ' + key,
    'Content-Type': 'application/json'
  };
}

function safeExternalUrl(value) {
  try {
    const url = new URL(String(value || ''));
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    if (url.username || url.password) return null;
    if (url.hostname === 'localhost' || url.hostname.endsWith('.localhost')) return null;
    if (/^(127\.|10\.|192\.168\.|169\.254\.)/.test(url.hostname)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

async function checkUrl(url, forceGet = false) {
  try {
    let response = await fetch(url, {
      method: forceGet ? 'GET' : 'HEAD',
      redirect: 'follow',
      signal: AbortSignal.timeout(7000),
      headers: { 'User-Agent': 'TopStoryDesk-LinkMonitor/1.0' }
    });

    if (!forceGet && [403, 405, 501].includes(response.status)) {
      response = await fetch(url, {
        method: 'GET',
        redirect: 'follow',
        signal: AbortSignal.timeout(7000),
        headers: { Range: 'bytes=0-0', 'User-Agent': 'TopStoryDesk-LinkMonitor/1.0' }
      });
      if (response.body) await response.body.cancel().catch(() => {});
    }

    return {
      status_code: response.status,
      is_reachable: response.ok,
      error_summary: response.ok ? null : 'HTTP ' + response.status
    };
  } catch (error) {
    return {
      status_code: null,
      is_reachable: false,
      error_summary: String(error?.name === 'TimeoutError' ? 'Request timed out' : error?.message || 'Network error').slice(0, 180)
    };
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  const secret = env('CRON_SECRET');
  if (req.method !== 'GET' || !secret || req.headers.authorization !== 'Bearer ' + secret) {
    res.statusCode = 401;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.end('Unauthorized');
  }

  const baseUrl = env('SUPABASE_URL').replace(/\\/+$/, '');
  const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY');
  if (!baseUrl || !serviceKey) {
    res.statusCode = 503;
    return res.end('Monitoring credentials are unavailable.');
  }

  const apiHeaders = headersFor(serviceKey);
  const query = baseUrl + '/rest/v1/news_posts?is_published=eq.true&source_url=not.is.null&select=id,source_url&order=published_on.desc,daily_rank.asc,id.desc&limit=' + DEFAULT_LIMIT;
  try {
    const storiesResponse = await fetch(query, {
      headers: apiHeaders,
      signal: AbortSignal.timeout(10000)
    });
    const stories = await storiesResponse.json().catch(() => null);
    if (!storiesResponse.ok || !Array.isArray(stories)) throw new Error('Published source URLs could not be retrieved.');

    const unique = new Map();
    for (const story of stories) {
      const url = safeExternalUrl(story.source_url);
      if (url && !unique.has(url)) unique.set(url, story);
    }

    const rows = [];
    const checks = await Promise.all([...unique.entries()].map(async ([url, story]) => ({
      post_id: story.id,
      source_url: url,
      ...(await checkUrl(url)),
      checked_at: new Date().toISOString()
    })));
    rows.push(...checks);

    const siteHealth = await checkUrl(SITE + '/api/health', true);
    rows.push({
      post_id: null,
      source_url: SITE + '/api/health',
      ...siteHealth,
      checked_at: new Date().toISOString()
    });

    if (rows.length) {
      const save = await fetch(baseUrl + '/rest/v1/news_source_checks', {
        method: 'POST',
        headers: { ...apiHeaders, Prefer: 'return=minimal' },
        body: JSON.stringify(rows),
        signal: AbortSignal.timeout(12000)
      });
      if (!save.ok) throw new Error('Monitoring results could not be stored.');
    }

    const broken = rows.filter(row => !row.is_reachable).length;
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.end(JSON.stringify({
      ok: broken === 0,
      checked: rows.length,
      reachable: rows.length - broken,
      broken,
      checkedAt: new Date().toISOString()
    }));
  } catch (error) {
    console.error('[TopStoryDesk link monitor] ' + String(error?.message || 'Monitoring failed').slice(0, 180));
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.end(JSON.stringify({ error: 'Link monitoring failed.' }));
  }
}

export const config = { maxDuration: 60 };
