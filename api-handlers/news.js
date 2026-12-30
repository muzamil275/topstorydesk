const { json, cors, supabaseFetch, dbJson, karachiDate, safeUrl } = require('../lib/api');
const { clientIp, rateLimit } = require('../lib/rate-limit');
const { dedupeStoriesByEditionHeadline } = require('../lib/story-dedupe');

const NEWS_RATE_WINDOW_MS = 60 * 1000;
const NEWS_RATE_LIMIT = 300;

function normalizeImages(posts) {
  return (Array.isArray(posts) ? posts : []).map(post => {
    const storedImage = String(post.image_url || '').trim();
    const generatedMatch = /^\/api\/news-image\?id=(\d{1,19})$/.exec(storedImage);
    const generatedId = generatedMatch ? BigInt(generatedMatch[1]) : 0n;
    const isGeneratedImage = generatedId > 0n && generatedId <= 9223372036854775807n && String(generatedMatch?.[1] || '') === String(post.id || '');
    const safeStoredImage = safeUrl(storedImage);
    const { news_post_tags: relatedTags, ...story } = post;
    return {
      ...story,
      image_url: isGeneratedImage ? storedImage : safeStoredImage || (/^\d+$/.test(String(post.id || '')) ? `/api/news-image?id=${encodeURIComponent(post.id)}` : null),
      tags: Array.isArray(relatedTags) ? relatedTags.map(row => Array.isArray(row.news_tags) ? row.news_tags[0] : row.news_tags).filter(tag => tag?.slug).map(tag => ({ slug: tag.slug, label_en: tag.label_en, label_ur: tag.label_ur || null })) : []
    };
  });
}

async function fetchEditionPosts(date) {
  const fields = 'id,category,title_en,title_ur,excerpt_en,excerpt_ur,image_url,source_name,source_url,published_on,daily_rank,updated_at';
  const query = select => `news_posts?published_on=eq.${encodeURIComponent(date)}&is_published=eq.true&daily_rank=gte.1&daily_rank=lte.5&select=${select}&order=daily_rank.asc&limit=5`;
  let response = await supabaseFetch(query(`${fields},news_post_tags(news_tags(slug,label_en,label_ur))`));
  let data = await dbJson(response);
  const error = `${data?.message || ''} ${data?.details || ''}`;
  if (!response.ok && /news_post_tags/i.test(error)) {
    response = await supabaseFetch(query(fields));
    data = await dbJson(response);
  }
  return { response, data: dedupeStoriesByEditionHeadline(data) };
}


function popularShiftDate(date, days) {
  const value = new Date(date + 'T00:00:00Z');
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}
function popularTraffic(value) {
  const text = String(value || '').toUpperCase();
  const number = Number.parseFloat(text.replace(/,/g, ''));
  return Number.isFinite(number) ? number * (text.includes('M') ? 1000000 : text.includes('K') ? 1000 : 1) : 0;
}
function popularNormalize(value) {
  return String(value || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
function dedupeTrendSnapshot(rows) {
  const sorted = [...rows].filter(row =>
    ['Pakistan', 'India'].includes(row.country) &&
    Number.isInteger(Number(row.daily_rank)) &&
    Number(row.daily_rank) >= 1 && Number(row.daily_rank) <= 5
  ).sort((a, b) =>
    String(b.trend_date).localeCompare(String(a.trend_date)) ||
    String(a.country).localeCompare(String(b.country)) ||
    Number(a.daily_rank) - Number(b.daily_rank) ||
    (Date.parse(b.updated_at || b.created_at || '') || 0) -
      (Date.parse(a.updated_at || a.created_at || '') || 0)
  );
  const seen = new Set();
  return sorted.filter(row => {
    const key = [row.trend_date, row.country, row.daily_rank].join('|');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
function aggregatePopularNews(rows) {
  const groups = new Map();
  for (const row of rows) {
    const key = popularNormalize(row.google_query);
    if (!key) continue;
    const item = groups.get(key) || { ...row, countries: new Set(), trend_dates: new Set(), trend_count: 0, rank_score: 0, traffic_score: 0, latest_date: row.trend_date };
    item.countries.add(row.country);
    item.trend_dates.add(row.trend_date);
    item.trend_count = item.trend_dates.size;
    item.rank_score += Math.max(1, 6 - Number(row.daily_rank || 5));
    item.traffic_score += popularTraffic(row.approx_traffic);
    if (row.trend_date > item.latest_date) Object.assign(item, {
      latest_date: row.trend_date, title_en: row.title_en, title_ur: row.title_ur,
      excerpt_en: row.excerpt_en, excerpt_ur: row.excerpt_ur, category: row.category,
      source_name: row.source_name, source_url: row.source_url, image_url: row.image_url, country: row.country
    });
    groups.set(key, item);
  }
  return [...groups.values()].map(item => {
    const { trend_dates: _trendDates, ...story } = item;
    return { ...story, countries: [...item.countries] };
  })
    .sort((a, b) => b.trend_count - a.trend_count || b.rank_score - a.rank_score || b.traffic_score - a.traffic_score)
    .slice(0, 5);
}
async function fetchPopularArchiveRows(start, end) {
  const fields = 'trend_date,country,google_query,approx_traffic,category,title_en,title_ur,excerpt_en,excerpt_ur,source_name,source_url,image_url,daily_rank,created_at,updated_at';
  const pageSize = 1000;
  const collected = [];
  let offset = 0;
  for (let page = 0; page < 100; page += 1) {
    const query = 'popular_news?is_published=eq.true&trend_date=gte.' + encodeURIComponent(start) +
      '&trend_date=lte.' + encodeURIComponent(end) + '&select=' + fields +
      '&order=trend_date.desc,country.asc,daily_rank.asc,updated_at.desc&limit=' + pageSize + '&offset=' + offset;
    const response = await supabaseFetch(query);
    const rows = await dbJson(response);
    if (!response.ok || !Array.isArray(rows)) return { ok: false, rows: [] };
    collected.push(...rows);
    if (rows.length < pageSize) return { ok: true, rows: collected };
    offset += pageSize;
  }
  return { ok: false, rows: [] };
}

async function servePopularNews(req, res) {
  const window = String(req.query?.window || '24h');
  if (!['24h', '7d', 'archive'].includes(window)) return json(res, { error: 'Use window=archive, window=24h or window=7d.' }, 400);
  try {
    const today = karachiDate();
    const yesterday = popularShiftDate(today, -1);

    if (window === 'archive') {
      const requestedPageValue = String(req.query?.page || '1').trim();
      if (!/^[1-9]\d*$/.test(requestedPageValue) || Number(requestedPageValue) > 10000) {
        return json(res, { error: 'Page must be a positive integer no greater than 10000.' }, 400);
      }
      const archiveStart = '2026-09-03';
      const archiveEnd = today;
      const fetched = await fetchPopularArchiveRows(archiveStart, archiveEnd);
      if (!fetched.ok) return json(res, { error: 'Popular news archive is temporarily unavailable.' }, 503);
      const records = dedupeTrendSnapshot(fetched.rows);
      const pageSize = 10;
      const totalStories = records.length;
      const totalPages = Math.max(1, Math.ceil(totalStories / pageSize));
      const page = Math.min(Number(requestedPageValue), totalPages);
      const stories = records.slice((page - 1) * pageSize, page * pageSize)
        .map(row => ({ ...row, countries: [row.country], trend_count: 1 }));
      const savedDates = new Set(records.map(row => String(row.trend_date)));
      const missingDates = [];
      for (let date = archiveStart; date <= archiveEnd; date = popularShiftDate(date, 1)) {
        if (!savedDates.has(date)) missingDates.push(date);
      }
      const timestamp = records.reduce((max, row) =>
        Math.max(max, Date.parse(row.updated_at || row.created_at || '') || 0), 0);
      return json(res, {
        window: 'archive',
        stories,
        date: records[0]?.trend_date || null,
        updated_at: timestamp ? new Date(timestamp).toISOString() : null,
        range_start: archiveStart,
        range_end: archiveEnd,
        page,
        page_size: pageSize,
        total_stories: totalStories,
        total_pages: totalPages,
        missing_dates: missingDates
      });
    }

    const start = popularShiftDate(yesterday, -6);
    const response = await supabaseFetch('popular_news?is_published=eq.true&trend_date=gte.' + encodeURIComponent(start) + '&trend_date=lte.' + encodeURIComponent(yesterday) +
      '&select=trend_date,country,google_query,approx_traffic,category,title_en,title_ur,excerpt_en,excerpt_ur,source_name,source_url,image_url,daily_rank,created_at,updated_at&order=trend_date.desc,daily_rank.asc&limit=100');
    const rows = await dbJson(response);
    if (!response.ok || !Array.isArray(rows)) {
      return json(res, { error: 'Popular news is temporarily unavailable.' }, 503);
    }
    const records = dedupeTrendSnapshot(rows);
    if (!records.length) return json(res, { window, stories: [], updated_at: null, date: null, range_start: window === '7d' ? start : yesterday, range_end: yesterday });
    const latest = records[0].trend_date;
    const yesterdayRecords = records.filter(row => row.trend_date === yesterday);
    if (window === '24h' && !yesterdayRecords.length) {
      return json(res, { window, stories: [], updated_at: null, date: null, range_start: yesterday, range_end: yesterday });
    }
    const relevantRecords = window === '24h' ? yesterdayRecords : records;
    const stories = window === '24h'
      ? yesterdayRecords.map(row => ({ ...row, countries: [row.country], trend_count: 1 }))
      : aggregatePopularNews(records);
    const timestamp = relevantRecords.reduce((max, row) => Math.max(max, Date.parse(row.updated_at || row.created_at || '') || 0), 0);
    return json(res, { window, stories, date: window === '24h' ? yesterday : latest, updated_at: timestamp ? new Date(timestamp).toISOString() : null,
      range_start: window === '7d' ? start : yesterday, range_end: yesterday });
  } catch (error) {
    return json(res, { error: error.message || 'Popular news request failed.' }, 500);
  }
}

async function serveNewsSection(req, res) {
  const section = String(req.query?.section || '').toLowerCase();
  const allowed = new Set(['latest','pakistan','world','business','economy','technology','sports','explainers','factcheck','archive']);
  if (!allowed.has(section)) return json(res, { error: 'Unknown news section.' }, 400);
  const isArchive = section === 'archive';
  const isLatest = section === 'latest';
  const requestedPageValue = String(req.query?.page || '1').trim();
  if (!/^[1-9]\d*$/.test(requestedPageValue)) {
    return json(res, { error: 'Page must be a positive integer.' }, 400);
  }
  const requestedPage = Number(requestedPageValue);
  if (!Number.isSafeInteger(requestedPage) || requestedPage > 10000) {
    return json(res, { error: 'Page must be a positive integer no greater than 10000.' }, 400);
  }

  const requestedEditionDate = String(req.query?.date || '').trim();
  let editionDate = requestedEditionDate;
  if (editionDate) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(editionDate);
    if (!match) return json(res, { error: 'Invalid date. Use YYYY-MM-DD.' }, 400);
    const y = Number(match[1]), m = Number(match[2]), d = Number(match[3]);
    const parsed = new Date(Date.UTC(y, m - 1, d));
    if (parsed.getUTCFullYear() !== y || parsed.getUTCMonth() !== m - 1 || parsed.getUTCDate() !== d || editionDate > karachiDate()) return json(res, { error: 'Invalid or future edition date.' }, 400);
  }

  // Latest is the five-story daily lead edition. Category tabs show every other
  // eligible published story, with the database views excluding the lead stories by identity.
  if (isLatest && !editionDate) {
    const latestResponse = await supabaseFetch('news_latest?select=published_on&order=daily_rank.asc&limit=1');
    const latestRows = await dbJson(latestResponse);
    if (!latestResponse.ok) return json(res, { error: 'Latest edition is temporarily unavailable.' }, 503);
    editionDate = Array.isArray(latestRows) ? String(latestRows[0]?.published_on || '') : '';
  }

  const page = requestedPage;
  const pageSize = isLatest ? 5 : 10;
  const view = isLatest && requestedEditionDate ? 'news_archive' : 'news_' + section;
  const order = 'published_on.desc,daily_rank.asc,id.desc';
  const select = 'id,category,section,title_en,title_ur,excerpt_en,excerpt_ur,image_url,source_name,source_url,published_on,daily_rank,updated_at';
  const limit = pageSize + 1;
  const offset = (page - 1) * pageSize;
  let editionFilter = '';
  if (editionDate) editionFilter += '&published_on=eq.' + encodeURIComponent(editionDate);
  // Category views already exclude the exact daily Top 5 by story identity and headline.
  // Do not apply a rank cutoff here: every other eligible published story must remain visible.
  if (isLatest) editionFilter += '&daily_rank=gte.1&daily_rank=lte.5';

  const response = await supabaseFetch(view + '?select=' + select + editionFilter + '&order=' + order + '&limit=' + limit + '&offset=' + offset, { headers: { Prefer: 'count=exact' } });
  const rows = await dbJson(response);
  if (!response.ok || !Array.isArray(rows)) return json(res, { error: 'This news section is temporarily unavailable.' }, 503);
  const contentRange = response.headers.get('content-range') || '';
  const totalMatch = /\/(\d+)$/.exec(contentRange);
  const totalRows = totalMatch ? Number(totalMatch[1]) : null;
  const totalPages = totalRows === null ? 1 : Math.max(1, Math.ceil(totalRows / pageSize));
  const posts = normalizeImages(rows.slice(0, pageSize));
  return json(res, {
    section, page, pageSize, posts, totalPages,
    hasMore: page < totalPages, hasPrevious: page > 1,
    totalReturned: posts.length, date: editionDate || posts[0]?.published_on || null
  });
}

function storyEscape(value) {
  return String(value ?? '').replace(/[&<>'"]/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', "'":'&#39;', '"':'&quot;' }[char]));
}

function storyStatusPage(language, statusCode, title, message) {
  const rtl = language === 'ur';
  const home = rtl ? '/ur/' : '/';
  const search = rtl ? '/ur/' : '/';
  const pageTitle = storyEscape(title);
  const pageMessage = storyEscape(message);
  return '<!doctype html><html lang="' + (rtl ? 'ur-PK' : 'en-PK') + '" dir="' + (rtl ? 'rtl' : 'ltr') + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,follow"><title>' + pageTitle + ' | TopStoryDesk</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#f7f7f5;color:#171717;font:17px/1.7 Arial,sans-serif}.panel{max-width:620px;text-align:center}.panel form{display:flex;gap:8px;margin:20px 0}.panel input{flex:1;min-width:0;padding:12px;border:1px solid #cfc8bc;border-radius:8px}.panel a,.panel button{color:#81570c}.panel button{padding:12px 18px;border:0;border-radius:8px;cursor:pointer}</style></head><body><main class="panel"><p>TOPSTORYDESK · ' + statusCode + '</p><h1>' + pageTitle + '</h1><p>' + pageMessage + '</p><form action="' + search + '" method="get"><input name="q" type="search" placeholder="' + (rtl ? 'خبریں تلاش کریں' : 'Search news') + '" aria-label="' + (rtl ? 'خبریں تلاش کریں' : 'Search news') + '"><button type="submit">' + (rtl ? 'تلاش' : 'Search') + '</button></form><p><a href="' + home + '">' + (rtl ? 'ہوم پیج پر واپس جائیں' : 'Return to homepage') + '</a></p></main></body></html>';
}

function sendStoryStatusResponse(res, language, statusCode, title, message) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, follow');

  return res.end(storyStatusPage(language, statusCode, title, message));
}

async function serveStory(req, res) {
  const lang = req.query?.lang === 'ur' ? 'ur' : 'en';
  const id = String(req.query?.story || '');
  if (!/^[0-9]{1,19}$/.test(id) || BigInt(id) < 1n || BigInt(id) > 9223372036854775807n) {
    return sendStoryStatusResponse(
      res,
      lang,
      404,
      lang === 'ur' ? 'خبر نہیں ملی' : 'Story not found',
      lang === 'ur' ? 'یہ خبر دستیاب نہیں۔' : 'This story is no longer available.'
    );
  }
  try {
    const storyQuery = 'news_posts?id=eq.' + encodeURIComponent(id) + '&is_published=eq.true&select=id,category,section,title_en,title_ur,excerpt_en,excerpt_ur,image_url,image_alt_en,image_alt_ur,source_name,source_url,published_on,daily_rank,created_at,updated_at,author_id&limit=1';
    let response = await supabaseFetch(storyQuery);
    let rows = await dbJson(response);
    if (!response.ok && /author_id/i.test(String(rows?.message || rows?.details || ''))) {
      response = await supabaseFetch(storyQuery.replace(',author_id', ''));
      rows = await dbJson(response);
    }
    if (!response.ok || !Array.isArray(rows)) {
      return sendStoryStatusResponse(
        res,
        lang,
        503,
        lang === 'ur' ? 'خبر عارضی طور پر دستیاب نہیں' : 'News temporarily unavailable',
        lang === 'ur' ? 'براہِ کرم کچھ دیر بعد دوبارہ کوشش کریں۔' : 'Please try again in a little while.'
      );
    }
    const post = rows[0] || null;
    if (!post) {
      return sendStoryStatusResponse(
        res,
        lang,
        404,
        lang === 'ur' ? 'خبر نہیں ملی' : 'Story not found',
        lang === 'ur' ? 'یہ خبر دستیاب نہیں۔' : 'This story is no longer available.'
      );
    }
    let storyTags = [];
    try {
      const tagResponse = await supabaseFetch(
        'news_post_tags?post_id=eq.' + encodeURIComponent(id) +
        '&select=news_tags(slug,label_en,label_ur)'
      );
      const tagRows = await dbJson(tagResponse);
      if (tagResponse.ok && Array.isArray(tagRows)) {
        storyTags = tagRows
          .map(row => Array.isArray(row.news_tags) ? row.news_tags[0] : row.news_tags)
          .filter(tag => tag && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(tag.slug || '')))
          .map(tag => ({
            slug: String(tag.slug),
            label: String((lang === 'ur' ? tag.label_ur : tag.label_en) || tag.label_en || tag.label_ur || tag.slug)
          }));
      }
    } catch {
      // Topic tags are optional. Keep the story readable if the tag relation is unavailable.
    }
    const title = String((lang === 'ur' ? post.title_ur : post.title_en) || post.title_en || 'TopStoryDesk News');
    const description = String((lang === 'ur' ? post.excerpt_ur : post.excerpt_en) || post.excerpt_en || title);
    let author = null;
    if (post.author_id) {
      try {
        const authorResponse = await supabaseFetch('authors?id=eq.' + encodeURIComponent(post.author_id) + '&is_published=eq.true&select=slug,name_en,name_ur,role_en,role_ur&limit=1');
        const authorRows = await dbJson(authorResponse);
        if (authorResponse.ok && Array.isArray(authorRows) && authorRows.length) author = authorRows[0];
      } catch { author = null; }
    }
    const site = 'https://topstorydesk.tech';
    const canonical = site + (lang === 'ur' ? '/ur/story/' : '/story/') + id;
    const rtl = lang === 'ur';
    const image = safeUrl(post.image_url) || site + '/news-images/fallback.svg';
    const imageAlt = String((rtl ? post.image_alt_ur : post.image_alt_en) || title);
    const socialPreviewImage = 'https://wsrv.nl/?url=' + encodeURIComponent(site + '/api/og-image?id=' + encodeURIComponent(id) + '&lang=' + lang) + '&w=1200&h=630&output=jpg&q=84';
    const sourceUrl = safeUrl(post.source_url) || '';
    const published = post.created_at || post.updated_at || post.published_on || new Date().toISOString();
    const publishedDate = new Date(published);
    const publishedDisplay = Number.isNaN(publishedDate.getTime())
      ? String(post.published_on || '')
      : new Intl.DateTimeFormat(rtl ? 'ur-PK' : 'en-PK', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Asia/Karachi'
      }).format(publishedDate);
    const updatedDate = post.updated_at ? new Date(post.updated_at) : null;
    const hasBeenUpdated = Boolean(updatedDate && !Number.isNaN(updatedDate.getTime()) &&
      (!post.created_at || updatedDate.getTime() - new Date(post.created_at).getTime() > 60000));
    const updatedDisplay = hasBeenUpdated
      ? new Intl.DateTimeFormat(rtl ? 'ur-PK' : 'en-PK', {
        dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Karachi'
      }).format(updatedDate)
      : '';
    const briefWordCount = (title + ' ' + description).trim().split(/\s+/).filter(Boolean).length;
    const readingMinutes = Math.max(1, Math.ceil(briefWordCount / (rtl ? 130 : 180)));
    const readingTimeLabel = rtl ? readingMinutes + ' منٹ کا مطالعہ' : readingMinutes + ' min brief';
    let revisionRows = [];
    try {
      const revisionResponse = await supabaseFetch(
        'news_post_revisions?post_id=eq.' + encodeURIComponent(id) +
        '&select=id,change_note_en,change_note_ur,changed_at&order=changed_at.desc&limit=10'
      );
      const revisionData = await dbJson(revisionResponse);
      if (revisionResponse.ok && Array.isArray(revisionData)) revisionRows = revisionData;
    } catch { revisionRows = []; }
    const formattedRevisions = revisionRows.map(revision => ({
      note: String((rtl ? revision.change_note_ur : revision.change_note_en) || (rtl ? 'خبر میں ترمیم کی گئی۔' : 'Story updated.')),
      changedAt: (() => {
        const changed = new Date(revision.changed_at);
        return Number.isNaN(changed.getTime()) ? '' : new Intl.DateTimeFormat(rtl ? 'ur-PK' : 'en-PK', {
          dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Karachi'
        }).format(changed);
      })()
    }));
    const alternateStoryUrl = site + (rtl ? '/story/' : '/ur/story/') + id;
    const languageSwitch = '<nav class="story-language-switch" aria-label="' +
      (rtl ? 'زبان تبدیل کریں' : 'Change language') + '">' +
      '<span>' + (rtl ? 'یہ خبر دوسری زبان میں پڑھیں:' : 'Read this story in:') + '</span>' +
      '<a href="' + storyEscape(alternateStoryUrl) + '" lang="' + (rtl ? 'en' : 'ur') + '">' +
      (rtl ? 'English' : 'اردو') + '</a></nav>';
    const categorySlug = String(post.section || 'pakistan').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'pakistan';
    const categoryPath = (lang === 'ur' ? '/ur/category/' : '/category/') + categorySlug;
    let editionLinks = '';
    try {
      const editionResponse = await supabaseFetch('news_posts?published_on=eq.' + encodeURIComponent(post.published_on) + '&is_published=eq.true&select=id,daily_rank,title_en,title_ur&order=daily_rank.asc,id.asc&limit=100');
      const editionRows = await dbJson(editionResponse);
      if (editionResponse.ok && Array.isArray(editionRows)) {
        const index = editionRows.findIndex(row => String(row.id) === id);
        const previous = index > 0 ? editionRows[index - 1] : null;
        const following = index >= 0 && index < editionRows.length - 1 ? editionRows[index + 1] : null;
        const storyPath = lang === 'ur' ? '/ur/story/' : '/story/';
        const previousTitle = previous ? (lang === 'ur' ? previous.title_ur : previous.title_en) : '';
        const nextTitle = following ? (lang === 'ur' ? following.title_ur : following.title_en) : '';
        editionLinks = '<nav class="edition-links" aria-label="' + (rtl ? 'اسی شمارے کی خبریں' : 'More stories in this edition') + '">' +
          (previous ? '<a href="' + storyPath + encodeURIComponent(previous.id) + '"><span>' + (rtl ? 'پچھلی خبر' : 'Previous story') + '</span><strong>' + storyEscape(previousTitle) + '</strong></a>' : '') +
          (following ? '<a href="' + storyPath + encodeURIComponent(following.id) + '"><span>' + (rtl ? 'اگلی خبر' : 'Next story') + '</span><strong>' + storyEscape(nextTitle) + '</strong></a>' : '') + '</nav>';
      }
    } catch { editionLinks = ''; }
    const shareText = encodeURIComponent(title + ' ' + canonical);
    const shareLinks = '<section class="story-share" aria-label="' + (rtl ? 'خبر شیئر کریں' : 'Share this story') + '">' +
      '<a target="_blank" rel="noopener noreferrer" href="https://wa.me/?text=' + shareText + '">WhatsApp</a>' +
      '<a target="_blank" rel="noopener noreferrer" href="https://twitter.com/intent/tweet?text=' + encodeURIComponent(title) + '&url=' + encodeURIComponent(canonical) + '">X</a>' +
      '<button type="button" id="copyStoryLink">' + (rtl ? 'لنک کاپی کریں' : 'Copy link') + '</button></section>';
    const topicTags = storyTags.length
      ? '<nav class="story-topic-tags" aria-label="' + (rtl ? 'موضوعاتی ٹیگز' : 'Story topics') + '">' +
        storyTags.map(tag => '<a href="' + (rtl ? '/ur/' : '/') + '?tag=' + encodeURIComponent(tag.slug) + '">' +
          storyEscape(tag.label) + '</a>').join('') + '</nav>'
      : '';
    const readerTools = '<section class="story-reader-tools" aria-label="' + (rtl ? 'مطالعے کے ٹولز' : 'Reading tools') + '">' +
      '<button type="button" data-story-listen>' + (rtl ? 'خبر سنیں' : 'Listen to this story') + '</button>' +
      '<button type="button" data-story-save>' + (rtl ? 'بعد کے لیے محفوظ کریں' : 'Save for later') + '</button>' +
      '<button type="button" data-story-stop>' + (rtl ? 'آواز بند کریں' : 'Stop audio') + '</button>' +
      '</section>';
    const updateHistory = '<section class="ts-story-updated" id="storyUpdateHistory"' + (formattedRevisions.length ? '' : ' hidden') + '><strong>' + (rtl ? 'خبر کی تازہ کاریاں' : 'Correction and update history') + '</strong><ul>' + formattedRevisions.map(item => '<li>' + storyEscape(item.note) + (item.changedAt ? ' · ' + storyEscape(item.changedAt) : '') + '</li>').join('') + '</ul></section>';
    const whatsappCta = '<aside class="ts-story-whatsapp"><strong>' + (rtl ? 'TopStoryDesk کمیونٹی سے جڑیں' : 'Stay connected with the TopStoryDesk community') + '</strong><p>' + (rtl ? 'مزید اپ ڈیٹس اور مفید وسائل کے لیے ہماری واٹس ایپ کمیونٹی میں شامل ہوں۔' : 'Join our WhatsApp community for updates and useful resources.') + '</p><a href="https://chat.whatsapp.com/BVe2FxAgmlB2onijMWabwY" target="_blank" rel="noopener noreferrer">' + (rtl ? 'واٹس ایپ کمیونٹی میں شامل ہوں' : 'Join the WhatsApp community') + '</a></aside>';
    const relatedHeading = rtl ? 'متعلقہ خبریں' : 'Related stories';
    const relatedSection = '<section class="related-stories"><h2>' + relatedHeading + '</h2><div id="relatedStories" aria-live="polite">' + (rtl ? 'متعلقہ خبریں تلاش ہو رہی ہیں…' : 'Finding related stories…') + '</div></section>';
    const premiumSection = '<section id="premiumBrief" class="premium-brief" data-story-id="' + id + '" hidden></section>';
    const authorName = author ? String((lang === 'ur' ? author.name_ur : author.name_en) || author.name_en || 'TopStoryDesk Editorial Desk') : 'TopStoryDesk Editorial Desk';
    const authorPath = author?.slug ? (lang === 'ur' ? '/ur/authors/' : '/authors/') + encodeURIComponent(author.slug) : (lang === 'ur' ? '/ur/authors' : '/authors');
    const authorSchema = author ? { '@type':'Person', name:author.name_en, url:site + '/authors/' + encodeURIComponent(author.slug) } : { '@type':'Organization', name:'TopStoryDesk Editorial Desk', url:site + '/authors' };
    const schema = JSON.stringify({ '@context':'https://schema.org', '@type':'NewsArticle', headline:title, description, image:[image], datePublished:published, dateModified:post.updated_at || published, articleSection:post.category || 'News', inLanguage:lang === 'ur' ? 'ur-PK' : 'en-PK', author:authorSchema, publisher:{ '@type':'Organization', name:'TopStoryDesk', url:site + '/', logo:{ '@type':'ImageObject', url:site + '/logo.svg' } }, mainEntityOfPage:{ '@type':'WebPage', '@id':canonical } }).replace(/</g, '\\u003c');
    const source = sourceUrl ? '<p class="source-link"><a href="' + storyEscape(sourceUrl) + '" target="_blank" rel="noopener noreferrer">' + storyEscape(post.source_name || 'Read original source') + '</a></p>' : '';
    const byline = '<p class="byline">' + (rtl ? 'تحریر: ' : 'By ') + '<a href="' + storyEscape(authorPath) + '">' + storyEscape(authorName) + '</a></p>';
    const dataVisualSection = '<section id="storyDataVisuals" class="story-data-visuals" data-story-id="' + id + '" hidden><h2>' + (rtl ? 'متعلقہ اعداد و شمار' : 'Related data and charts') + '</h2><div data-visuals-grid></div></section>';
    const html = '<!doctype html><html lang="' + (rtl ? 'ur-PK' : 'en-PK') + '" dir="' + (rtl ? 'rtl' : 'ltr') + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + storyEscape(title) + ' | TopStoryDesk</title><meta name="description" content="' + storyEscape(description.slice(0,300)) + '"><link rel="canonical" href="' + storyEscape(canonical) + '"><link rel="alternate" hreflang="en-PK" href="' + storyEscape(site + '/story/' + id) + '"><link rel="alternate" hreflang="ur-PK" href="' + storyEscape(site + '/ur/story/' + id) + '"><link rel="alternate" hreflang="x-default" href="' + storyEscape(site + '/story/' + id) + '"><meta name="robots" content="index,follow,max-image-preview:large"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="' + storyEscape(title) + '"><meta name="twitter:description" content="' + storyEscape(description.slice(0,300)) + '"><meta name="twitter:image" content="' + storyEscape(socialPreviewImage) + '"><meta property="og:type" content="article"><meta property="og:title" content="' + storyEscape(title) + '"><meta property="og:description" content="' + storyEscape(description.slice(0,300)) + '"><meta property="og:image" content="' + storyEscape(socialPreviewImage) + '"><meta name="twitter:image:alt" content="' + storyEscape(title) + '"><meta property="og:image:secure_url" content="' + storyEscape(socialPreviewImage) + '"><meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="' + storyEscape(title) + '"><link rel="alternate" type="application/rss+xml" title="TopStoryDesk RSS" href="' + site + (rtl ? '/ur/rss.xml' : '/rss.xml') + '"><link rel="stylesheet" href="/reader-preferences.css?v=20261229-reader-preferences"><script type="application/ld+json">' + schema + '</script><style>*{box-sizing:border-box}body{margin:0;padding:30px 18px;background:#f7f7f5;color:#171717;font:17px/1.75 Georgia,"Times New Roman",serif}main{max-width:820px;margin:auto}.brand{font:700 18px Arial,sans-serif;color:inherit;text-decoration:none}article{margin-top:36px}h1{font:600 clamp(2rem,6vw,3.7rem)/1.15 Georgia,serif}img{display:block;width:100%;height:auto;max-height:560px;object-fit:cover;border-radius:14px}.excerpt{font-size:1.2rem}a{color:#81570c}.story-language-switch{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:18px 0;padding:12px 14px;border:1px solid #ddd5c8;border-radius:10px;background:#fff;font:14px Arial,sans-serif}.story-language-switch a{font-weight:700}.story-data-visuals{margin:30px 0;padding:20px;border:1px solid #ddd5c8;border-radius:14px;background:#fff}.story-data-visuals h2{margin-top:0}.story-data-visual-card{padding:14px 0;border-top:1px solid #e8e2d8}.story-data-visual-card table{width:100%;border-collapse:collapse;font:14px/1.5 Arial,sans-serif}.story-data-visual-card th,.story-data-visual-card td{padding:8px;border-bottom:1px solid #eee;text-align:start}.story-data-visual-bars{display:grid;gap:10px;margin:14px 0}.story-data-visual-bar{display:grid;grid-template-columns:minmax(90px,1fr) 3fr auto;gap:8px;align-items:center;font:13px Arial,sans-serif}.story-data-visual-bar-track{height:10px;border-radius:99px;background:#eee;overflow:hidden}.story-data-visual-bar-fill{height:100%;background:#98733f}.story-data-visual-bar-value{font-variant-numeric:tabular-nums}.story-data-visual-line-chart{display:block;width:100%;max-height:240px;margin:14px 0}.story-data-visual-pie-layout{display:flex;align-items:center;gap:22px;flex-wrap:wrap;margin:16px 0}.story-data-visual-pie{width:170px;height:170px;flex:0 0 170px;border-radius:50%}.story-data-visual-legend{display:grid;gap:8px;list-style:none;padding:0;margin:0}.story-data-visual-legend li{display:flex;align-items:center;gap:8px}.story-data-visual-legend-marker{width:12px;height:12px;border-radius:50%}.edition-links,.story-share{display:flex;gap:12px;flex-wrap:wrap;margin:28px 0}.edition-links a,.story-share a,.story-share button{display:flex;flex:1 1 180px;flex-direction:column;gap:4px;padding:12px;border:1px solid #ddd5c8;border-radius:10px;background:#fff;color:#81570c;text-decoration:none}.edition-links span{font-size:.75rem;opacity:.7}.edition-links strong{font-size:.95rem}.story-share button{font:inherit;cursor:pointer}.story-reader-tools,.story-topic-tags{display:flex;gap:9px;flex-wrap:wrap;margin:16px 0}.story-reader-tools button,.story-topic-tags a{padding:9px 13px;border:1px solid #ddd5c8;border-radius:999px;background:#fff;color:#81570c;font:600 14px Arial,sans-serif;text-decoration:none;cursor:pointer}.story-reader-tools button:focus-visible,.story-topic-tags a:focus-visible{outline:3px solid #d8a84c;outline-offset:2px}.related-stories{margin:32px 0;padding-top:18px;border-top:1px solid #ddd5c8}.related-stories a{display:block;padding:10px 0;border-bottom:1px solid #e8e2d8}.story-category{display:inline-block;margin:14px 0;padding:4px 10px;border-radius:99px;background:#eee8dc}.premium-brief{margin:32px 0;padding:20px;border:1px solid #d9c18e;border-radius:14px;background:#fffaf0}.premium-brief.priority-layout{border-width:2px;box-shadow:0 8px 28px rgba(80,60,20,.08)}.premium-brief h2{margin:0 0 10px;font-size:1.35rem}.premium-brief p{white-space:pre-line}.premium-retry{padding:10px 16px;border:0;border-radius:8px;background:#81570c;color:#fff}</style></head><body><main><a class="brand" href="' + site + (rtl ? '/ur/' : '/') + '">TOPSTORYDESK</a><article>' + languageSwitch + '<p><a class="story-category" href="' + storyEscape(categoryPath) + '">' + storyEscape(post.category || 'News') + '</a> · <time datetime="' + storyEscape(published) + '">' + storyEscape(publishedDisplay) + '</time></p><h1>' + storyEscape(title) + '</h1>' + byline + '<div class="ts-story-meta"><span class="ts-reading-time">' + storyEscape(readingTimeLabel) + '</span>' + (hasBeenUpdated ? '<span class="ts-story-updated-inline">' + (rtl ? 'تازہ کاری: ' : 'Updated: ') + storyEscape(updatedDisplay) + '</span>' : '') + '</div>' + readerTools + '<img src="' + storyEscape(image) + '" alt="' + storyEscape(imageAlt) + '" loading="lazy" decoding="async" onerror="this.onerror=null;this.src=\'/news-images/fallback.svg\'"><p class="excerpt">' + storyEscape(description) + '</p>' + topicTags + source + '</article>' + updateHistory + dataVisualSection + shareLinks + editionLinks + whatsappCta + '<div class="ts-ad-slot" aria-hidden="true" data-ad-slot="story-bottom"></div>' + relatedSection + premiumSection + '<p><a href="' + site + (rtl ? '/ur/' : '/') + '">' + (rtl ? 'مزید خبریں' : 'More news') + '</a></p></main><script>try{if(localStorage.getItem("ts-analytics-consent")==="accepted"){fetch("/api/reader?action=view",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({storyId:"' + id + '",consent:true,language:"' + lang + '"}),keepalive:true}).catch(()=>{})}}catch{}document.getElementById("copyStoryLink")?.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(location.href);document.getElementById("copyStoryLink").textContent=' + JSON.stringify(rtl ? 'کاپی ہو گیا' : 'Copied') + '}catch{}});const related=document.getElementById("relatedStories");fetch("/api/reader?action=related&id=' + id + '").then(r=>r.ok?r.json():Promise.reject()).then(data=>{related.textContent="";(data.stories||[]).forEach(story=>{const link=document.createElement("a");link.href=' + JSON.stringify((rtl ? '/ur/story/' : '/story/')) + '+encodeURIComponent(story.id);link.textContent=' + (rtl ? 'story.title_ur||story.title_en||""' : 'story.title_en||story.title_ur||""') + ';related.appendChild(link)})}).catch(()=>{related.textContent=' + JSON.stringify(rtl ? 'متعلقہ خبریں فی الحال دستیاب نہیں۔' : 'Related stories are temporarily unavailable.') + '});</script><script src="/story-data-visuals.js" defer></script><script src="/story-page.js" defer></script><script src="/story-reader-tools.js?v=20261229-reader-tools" defer></script><script src="/image-fallback.js?v=20261229-image-fallback" defer></script><script src="/reader-preferences.js?v=20261229-reader-preferences" defer></script></body></html>';
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=86400');
    return res.end(html);
  } catch {
    return sendStoryStatusResponse(
      res,
      lang,
      503,
      lang === 'ur' ? 'خبر عارضی طور پر دستیاب نہیں' : 'News temporarily unavailable',
      lang === 'ur' ? 'براہِ کرم کچھ دیر بعد دوبارہ کوشش کریں۔' : 'Please try again in a little while.'
    );
  }
}

module.exports = async (req, res) => {
  cors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return json(res, { error: 'Method not allowed.' }, 405);
  res.setHeader('Cache-Control', 'public, max-age=20, s-maxage=45, stale-while-revalidate=120');
  const ipLimit = rateLimit(`news:${clientIp(req)}`, NEWS_RATE_LIMIT, NEWS_RATE_WINDOW_MS);
  if (!ipLimit.allowed) { res.setHeader('Retry-After', String(ipLimit.retryAfter)); return json(res, { error:'Too many news requests. Please try again in a minute.' }, 429); }
  if (req.query?.lang && !['en','ur'].includes(String(req.query.lang))) return json(res, { error:'Unsupported language. Use lang=en or lang=ur.' }, 400);
  if (String(req.query?.popular || '') === '1') return servePopularNews(req, res);
  if (req.query?.story) return serveStory(req, res);
  if (req.query?.section) return serveNewsSection(req, res);
  try {
    const today = karachiDate();
    const hasExplicitDate = Boolean(req.query?.date);
    const requestedDate = String(req.query?.date || today);
    const datePattern = /^(\d{4})-(\d{2})-(\d{2})$/;
    const dateMatch = datePattern.exec(requestedDate);
    if (hasExplicitDate) {
      if (!dateMatch) return json(res, { error: 'Invalid date. Use YYYY-MM-DD.' }, 400);
      const year = Number(dateMatch[1]), month = Number(dateMatch[2]), day = Number(dateMatch[3]);
      const parsed = new Date(Date.UTC(year, month - 1, day));
      if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) {
        return json(res, { error: 'Invalid calendar date.' }, 400);
      }
    }
    const targetDate = hasExplicitDate ? requestedDate : today;
    if (targetDate > today) return json(res, { error: 'Future editions are not available.' }, 400);
    const datesOptions = {};
    const includeDates = String(req.query?.includeDates ?? '1') !== '0';
    if (String(req.query?.datesOnly || '') === '1') {
      const datesResponse = await supabaseFetch('rpc/get_available_news_dates');
      const dateRows = await dbJson(datesResponse);
      if (!datesResponse.ok || !Array.isArray(dateRows)) {
        return json(res, { error: 'Available news dates are temporarily unavailable.' }, 503);
      }
      const availableDates = dateRows.map(row => row?.published_on).filter(Boolean).sort((a, b) => b.localeCompare(a));
      return json(res, {posts:[],date:today,requestedDate:today,isLatestAvailable:false,availableDates,language:req.query?.lang==='ur'?'ur':'en'});
    }
    let queryDate = targetDate;
    const latestDatePromise = !hasExplicitDate
      ? supabaseFetch('rpc/get_latest_complete_news_date')
      : Promise.resolve(null);
    const datesPromise = includeDates
      ? supabaseFetch('rpc/get_available_news_dates')
      : Promise.resolve(null);
    const [latestDateResponse, datesResponse] = await Promise.all([latestDatePromise, datesPromise]);
    let availableDates = [];
    if (datesResponse) {
      const dateRows = await dbJson(datesResponse);
      if (!datesResponse.ok || !Array.isArray(dateRows)) {
        return json(res, { error: 'Available news dates are temporarily unavailable.' }, 503);
      }
      availableDates = dateRows.map(row => row?.published_on).filter(Boolean).sort((a, b) => b.localeCompare(a));
    }
    if (latestDateResponse) {
      const latestDateRows = await dbJson(latestDateResponse);
      if (!latestDateResponse.ok || !Array.isArray(latestDateRows)) {
        return json(res, { error: 'Latest news edition is temporarily unavailable.' }, 503);
      }
      const latestCompleteDate = latestDateRows.map(row => row?.published_on).filter(Boolean).sort().at(-1);
      if (latestCompleteDate) queryDate = latestCompleteDate;
    }
    let { response: r, data } = await fetchEditionPosts(queryDate);
    if (!r.ok) return json(res, { error: 'News is temporarily unavailable.' }, 503);
    if (!Array.isArray(data)) {
      return json(res, { error: 'News data is temporarily unavailable.' }, 503);
    }
    let effectiveDate = queryDate;
    if (!hasExplicitDate && data.length !== 5) {
      const latestDateResponse = await supabaseFetch('rpc/get_latest_complete_news_date');
      const latestDateRows = await dbJson(latestDateResponse);
      if (!latestDateResponse.ok || !Array.isArray(latestDateRows)) {
        return json(res, { error: 'Latest news edition is temporarily unavailable.' }, 503);
      }
      const latestCompleteDate = latestDateRows.map(row => row?.published_on).filter(Boolean).sort().at(-1);
      if (latestCompleteDate && latestCompleteDate !== queryDate) {
        const { response: latestResponse, data: latestRows } = await fetchEditionPosts(latestCompleteDate);
        if (latestResponse.ok && Array.isArray(latestRows) && latestRows.length === 5) {
          data = latestRows;
          effectiveDate = latestCompleteDate;
        } else data = [];
      } else data = [];
    }
    return json(res, {posts:normalizeImages(data),date:effectiveDate,requestedDate:targetDate,isLatestAvailable:effectiveDate!==targetDate,availableDates,language:req.query?.lang==='ur'?'ur':'en'});
  } catch (e) {
    return json(res, { error: e.message || 'News request failed.' }, 500);
  }
};