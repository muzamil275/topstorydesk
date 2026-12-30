'use strict';

const crypto = require('node:crypto');
const {
  json, cors, requireUser, isOwner, supabaseFetch, dbJson,
  karachiDate, safeText, safeUrl
} = require('../../lib/api');
const { sectionForCategory, validNewsSection } = require('../../lib/news-sections');
const { validateNewsImage } = require('../../lib/image-validation');

const NEWS_FIELDS = [
  'id', 'section', 'category', 'title_en', 'title_ur', 'excerpt_en', 'excerpt_ur',
  'image_url', 'image_alt_en', 'image_alt_ur', 'source_name', 'source_url',
  'published_on', 'daily_rank', 'is_published', 'workflow_status',
  'scheduled_publish_at', 'created_at', 'updated_at'
].join(',');

const VALID_STATUS = new Set(['draft', 'review', 'published']);

function normalizedHeadline(value) {
  return String(value || '')
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function headlineTokens(value) {
  return new Set(normalizedHeadline(value).split(' ').filter(word => word.length > 1));
}

function headlineSimilarity(left, right) {
  const a = headlineTokens(left);
  const b = headlineTokens(right);
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const token of a) if (b.has(token)) shared += 1;
  return (2 * shared) / (a.size + b.size);
}

function canonicalSource(value) {
  try {
    const url = new URL(String(value || ''));
    url.hash = '';
    url.search = '';
    return url.toString().replace(/\/$/, '').toLowerCase();
  } catch {
    return '';
  }
}

function validDate(value) {
  const text = String(value || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(text + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

function safeHttpsUrl(value) {
  const safe = safeUrl(value);
  if (!safe) return null;
  try { return new URL(safe).protocol === 'https:' ? safe : null; } catch { return null; }
}

function parseFields(body) {
  const imageRaw = String(body.imageUrl || '').trim();
  const sourceRaw = String(body.sourceUrl || '').trim();
  const category = safeText(body.category, 60);
  const requestedSection = validNewsSection(body.section);
  const rank = Number(body.dailyRank);
  const publishedOn = String(body.publishedOn || karachiDate());
  const imageUrl = imageRaw ? safeHttpsUrl(imageRaw) : null;
  const sourceUrl = sourceRaw ? safeHttpsUrl(sourceRaw) : null;
  const status = String(body.workflowStatus || body.status || 'draft').toLowerCase();

  return {
    section: requestedSection || sectionForCategory(category),
    category,
    titleEn: safeText(body.titleEn, 220),
    titleUr: safeText(body.titleUr, 220),
    excerptEn: safeText(body.excerptEn, 1200),
    excerptUr: safeText(body.excerptUr, 1200),
    imageUrl,
    imageAltEn: safeText(body.imageAltEn || body.titleEn, 240),
    imageAltUr: safeText(body.imageAltUr || body.titleUr, 240),
    imageAltEnProvided: Boolean(String(body.imageAltEn || '').trim()),
    imageAltUrProvided: Boolean(String(body.imageAltUr || '').trim()),
    sourceName: safeText(body.sourceName, 120),
    sourceUrl,
    rank,
    publishedOn,
    status,
    scheduledAt: body.scheduledPublishAt ? new Date(body.scheduledPublishAt) : null,
    changeNoteEn: safeText(body.changeNoteEn || 'Story updated.', 500),
    changeNoteUr: safeText(body.changeNoteUr || 'خبر میں ترمیم کی گئی۔', 500),
    invalidImage: Boolean(imageRaw && !imageUrl),
    invalidSource: Boolean(sourceRaw && !sourceUrl)
  };
}

function validateFields(fields) {
  if (!fields.section || !fields.category || !fields.titleEn || !fields.titleUr ||
      !fields.excerptEn || !fields.excerptUr || !fields.sourceName || !fields.sourceUrl) {
    return 'Complete all bilingual headline, summary, category and source fields.';
  }
  if (!VALID_STATUS.has(fields.status)) {
    return 'Choose Draft, Review or Published.';
  }
  if (fields.invalidImage || fields.invalidSource) {
    return 'Use valid HTTPS links for the image and source.';
  }
  if ((fields.status === 'published' || fields.scheduledAt) && fields.imageUrl &&
      (!fields.imageAltEnProvided || !fields.imageAltUrProvided)) {
    return 'Add relevant English and Urdu image alt text before publishing or scheduling an image.';
  }
  if (!Number.isInteger(fields.rank) || fields.rank < 6 || fields.rank > 26) {
    return 'Manual newsroom stories must use a rank from 6 to 26. Ranks 1 to 5 are reserved for the daily Top 5.';
  }
  if (!validDate(fields.publishedOn)) return 'Choose a valid publication date.';
  if (fields.scheduledAt && Number.isNaN(fields.scheduledAt.getTime())) {
    return 'Scheduled publication time is invalid.';
  }
  if (fields.scheduledAt && fields.scheduledAt.getTime() <= Date.now()) {
    return 'Scheduled publication time must be in the future.';
  }
  if (fields.status !== 'review' && fields.scheduledAt) {
    return 'Only stories in Review can have a scheduled publication time.';
  }
  return '';
}

async function queryRows(path, authHeader) {
  const response = await supabaseFetch(path, { authHeader });
  const data = await dbJson(response);
  if (!response.ok || !Array.isArray(data)) {
    const error = new Error('Newsroom database request failed.');
    error.status = response.status || 503;
    throw error;
  }
  return data;
}

async function duplicateStory(fields, excludeId, authHeader) {
  const now = new Date(fields.publishedOn + 'T00:00:00Z');
  now.setUTCDate(now.getUTCDate() - 7);
  const fromDate = now.toISOString().slice(0, 10);
  const rows = await queryRows(
    'news_posts?is_published=eq.true&published_on=gte.' + encodeURIComponent(fromDate) +
    '&select=id,title_en,title_ur,source_url,published_on&order=published_on.desc&limit=300',
    authHeader
  );

  const incomingSource = canonicalSource(fields.sourceUrl);
  for (const row of rows) {
    if (excludeId && String(row.id) === String(excludeId)) continue;
    const englishScore = headlineSimilarity(fields.titleEn, row.title_en);
    const urduScore = headlineSimilarity(fields.titleUr, row.title_ur);
    const sameSource = incomingSource && incomingSource === canonicalSource(row.source_url);
    if (englishScore >= 0.84 || urduScore >= 0.84 ||
        (sameSource && Math.max(englishScore, urduScore) >= 0.45)) {
      return {
        id: row.id,
        publishedOn: row.published_on,
        titleEn: row.title_en,
        titleUr: row.title_ur,
        similarity: Number(Math.max(englishScore, urduScore).toFixed(3))
      };
    }
  }
  return null;
}

async function validateImageForApproval(fields) {
  if (!fields.imageUrl) return { valid: true, dimensions: null };
  const result = await validateNewsImage(fields.imageUrl);
  return result.valid ? { valid: true, dimensions: result } : { valid: false, error: result.error };
}

async function saveRevision(existing, fields, user, authHeader) {
  const changed = existing.is_published && (
    String(existing.title_en || '') !== fields.titleEn ||
    String(existing.title_ur || '') !== fields.titleUr ||
    String(existing.excerpt_en || '') !== fields.excerptEn ||
    String(existing.excerpt_ur || '') !== fields.excerptUr
  );
  if (!changed) return;

  const response = await supabaseFetch('news_post_revisions', {
    method: 'POST',
    authHeader,
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      post_id: existing.id,
      previous_title_en: existing.title_en,
      previous_title_ur: existing.title_ur,
      previous_excerpt_en: existing.excerpt_en,
      previous_excerpt_ur: existing.excerpt_ur,
      change_note_en: fields.changeNoteEn,
      change_note_ur: fields.changeNoteUr,
      changed_by: user.id
    })
  });
  if (!response.ok) {
    const data = await dbJson(response);
    throw new Error(data?.message || 'Correction history could not be saved.');
  }
}

function databasePayload(fields, user) {
  const isPublished = fields.status === 'published';
  return {
    section: fields.section,
    category: fields.category,
    title_en: fields.titleEn,
    title_ur: fields.titleUr,
    excerpt_en: fields.excerptEn,
    excerpt_ur: fields.excerptUr,
    image_url: fields.imageUrl,
    image_alt_en: fields.imageAltEn,
    image_alt_ur: fields.imageAltUr,
    source_name: fields.sourceName,
    source_url: fields.sourceUrl,
    daily_rank: fields.rank,
    published_on: fields.publishedOn,
    is_published: isPublished,
    workflow_status: fields.status,
    scheduled_publish_at: fields.scheduledAt ? fields.scheduledAt.toISOString() : null,
    published_by: user.id
  };
}

async function listStories(req, res, authHeader) {
  const status = String(req.query?.status || 'all');
  const from = String(req.query?.from || '');
  if (status !== 'all' && !VALID_STATUS.has(status)) {
    return json(res, { error: 'Status filter must be draft, review, published or all.' }, 400);
  }
  if (from && !validDate(from)) return json(res, { error: 'Date filter must use YYYY-MM-DD.' }, 400);

  let query = 'news_posts?select=' + NEWS_FIELDS + '&order=updated_at.desc,id.desc&limit=200';
  if (status !== 'all') query += '&workflow_status=eq.' + encodeURIComponent(status);
  if (from) query += '&published_on=gte.' + encodeURIComponent(from);
  const posts = await queryRows(query, authHeader);
  return json(res, { posts, total: posts.length });
}

module.exports = async function newsroomNews(req, res) {
  cors(req, res);
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();

  try {
    const user = await requireUser(req, res);
    if (!user) return;
    if (!isOwner(user)) return json(res, { error: 'Owner access required.' }, 403);
    const authHeader = req.headers.authorization || '';

    if (req.method === 'GET') return await listStories(req, res, authHeader);

    const id = String(req.query?.id || '');
    if (req.method === 'POST') {
      const fields = parseFields(req.body || {});
      const validationError = validateFields(fields);
      if (validationError) return json(res, { error: validationError }, 422);

      const duplicate = await duplicateStory(fields, null, authHeader);
      if (duplicate && fields.status !== 'draft') {
        return json(res, { error: 'A similar story is already published.', duplicate }, 409);
      }

      if (fields.status === 'published' || fields.scheduledAt) {
        const imageCheck = await validateImageForApproval(fields);
        if (!imageCheck.valid) return json(res, { error: imageCheck.error }, 422);
      }

      const response = await supabaseFetch('news_posts', {
        method: 'POST',
        authHeader,
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify(databasePayload(fields, user))
      });
      const data = await dbJson(response);
      if (!response.ok) {
        if (response.status === 409 || data?.code === '23505') {
          return json(res, { error: 'Another story already uses that publication date and rank.' }, 409);
        }
        return json(res, { error: 'Story could not be saved. Please try again.' }, 503);
      }
      if (!Array.isArray(data) || !data[0]?.id) {
        return json(res, { error: 'Story save could not be confirmed. Refresh the newsroom and check again.' }, 503);
      }
      return json(res, { ok: true, id: data[0].id, status: fields.status }, 201);
    }

    if (!/^\d+$/.test(id)) return json(res, { error: 'A valid story ID is required.' }, 422);

    if (req.method === 'PATCH') {
      const fields = parseFields(req.body || {});
      const validationError = validateFields(fields);
      if (validationError) return json(res, { error: validationError }, 422);

      const existingRows = await queryRows(
        'news_posts?id=eq.' + encodeURIComponent(id) + '&select=' + NEWS_FIELDS + '&limit=1',
        authHeader
      );
      const existing = existingRows[0];
      if (!existing) return json(res, { error: 'Story not found.' }, 404);

      const duplicate = await duplicateStory(fields, id, authHeader);
      if (duplicate && fields.status !== 'draft') {
        return json(res, { error: 'A similar story is already published.', duplicate }, 409);
      }

      if (fields.status === 'published' || fields.scheduledAt) {
        const imageCheck = await validateImageForApproval(fields);
        if (!imageCheck.valid) return json(res, { error: imageCheck.error }, 422);
      }

      await saveRevision(existing, fields, user, authHeader);

      const response = await supabaseFetch(
        'news_posts?id=eq.' + encodeURIComponent(id),
        {
          method: 'PATCH',
          authHeader,
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify({
            ...databasePayload(fields, user),
            updated_at: new Date().toISOString()
          })
        }
      );
      const data = await dbJson(response);
      if (!response.ok) {
        if (response.status === 409 || data?.code === '23505') {
          return json(res, { error: 'Another story already uses that publication date and rank.' }, 409);
        }
        return json(res, { error: 'Story could not be updated. Please retry.' }, 503);
      }
      if (!Array.isArray(data) || !data.length) return json(res, { error: 'Story not found.' }, 404);
      return json(res, { ok: true, status: fields.status });
    }

    if (req.method === 'DELETE') {
      const response = await supabaseFetch('news_posts?id=eq.' + encodeURIComponent(id), {
        method: 'DELETE',
        authHeader,
        headers: { Prefer: 'return=representation' }
      });
      const data = await dbJson(response);
      if (!response.ok || !Array.isArray(data)) return json(res, { error: 'Story could not be deleted.' }, 503);
      if (!data.length) return json(res, { error: 'Story not found.' }, 404);
      return json(res, { ok: true });
    }

    res.setHeader('Allow', 'GET, POST, PATCH, DELETE, OPTIONS');
    return json(res, { error: 'Method not allowed.' }, 405);
  } catch (error) {
    console.error('[TopStoryDesk newsroom] ' + String(error?.message || 'Newsroom request failed').slice(0, 180));
    return json(res, { error: 'Newsroom operation failed. Please try again.' }, 500);
  }
};
