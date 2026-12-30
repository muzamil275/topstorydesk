const crypto = require('crypto');
const { json, cors, supabaseFetch, dbJson, requireUser, isOwner, safeUrl } = require('../lib/api');
const {
  normalizeTags, searchTerm, uniqueRelatedStories, validMostReadPeriod,
  validStoryId, isObviousBot, exactPhraseMatches
} = require('../lib/reader-features');
const { clientIp, rateLimit } = require('../lib/rate-limit');
const { dedupeStoriesByEditionHeadline } = require('../lib/story-dedupe');
const newsletterHandler = require('../lib/newsletter');
const contactHandler = require('../lib/contact');

const COOKIE_NAME = 'topstorydesk_reader';
const COOKIE_MAX_AGE = 60 * 60 * 24 * 30;
const STORY_FIELDS = 'id,category,section,title_en,title_ur,excerpt_en,excerpt_ur,image_url,source_name,source_url,published_on,daily_rank,updated_at';
async function databaseRequest(fetcher, path, init = {}) {
  const response = await fetcher(path, init);
  const data = await dbJson(response);
  if (!response.ok) {
    const error = new Error(data?.message || data?.hint || 'Reader data is temporarily unavailable.');
    error.status = response.status;
    throw error;
  }
  return data;
}

async function dbRequest(path, init = {}) {
  return databaseRequest(supabaseFetch, path, init);
}

async function serviceRoleDbRequest(path, init = {}) {
  return databaseRequest(serviceRoleFetch, path, init);
}

function serviceRoleDatabaseConfig() {
  const baseUrl = String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!baseUrl || !serviceKey) {
    throw new Error('Server-side Supabase access is not configured.');
  }
  return { baseUrl, serviceKey };
}

async function serviceRoleFetch(path, init = {}) {
  const { baseUrl, serviceKey } = serviceRoleDatabaseConfig();
  const headers = Object.fromEntries(new Headers(init.headers || {}).entries());
  headers.apikey = serviceKey;
  headers.Authorization = 'Bearer ' + serviceKey;
  if (init.body && !headers['content-type']) headers['Content-Type'] = 'application/json';
  return fetch(baseUrl + '/rest/v1/' + path, { ...init, headers });
}

async function recordViewWithServiceRole(storyId, visitorHash) {
  const response = await serviceRoleFetch('rpc/record_news_post_view', {
    method: 'POST',
    body: JSON.stringify({
      p_post_id: storyId,
      p_visitor_hash: visitorHash
    }),
    signal: AbortSignal.timeout(10000)
  });

  const result = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(result?.message || 'View recording failed.');
    error.status = response.status;
    throw error;
  }

  return result === true;
}


async function recordAnalyticsWithServiceRole(storyId, visitorHash, language) {
  const response = await serviceRoleFetch('rpc/record_news_post_analytics', {
    method: 'POST',
    body: JSON.stringify({
      p_post_id: storyId,
      p_visitor_hash: visitorHash,
      p_language: language
    }),
    signal: AbortSignal.timeout(10000)
  });

  const result = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(result?.message || 'Language analytics could not be recorded.');
    error.status = response.status;
    throw error;
  }

  return result === true;
}

async function writeServiceRoleDatabase(path, method, payload, prefer = 'return=representation') {
  const config = serviceRoleDatabaseConfig();
  const response = await fetch(config.baseUrl + '/rest/v1/' + path, {
    method,
    headers: {
      apikey: config.serviceKey,
      Authorization: 'Bearer ' + config.serviceKey,
      'Content-Type': 'application/json',
      Prefer: prefer
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(12000)
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(data?.message || data?.hint || 'Content could not be saved.');
    error.status = response.status;
    throw error;
  }

  return data;
}

async function requireContentOwner(req, res) {
  let user;
  try {
    user = await requireUser(req, res);
  } catch {
    json(res, { error: 'Owner verification is temporarily unavailable.' }, 503);
    return null;
  }

  if (!user) return null;
  if (!isOwner(user)) {
    json(res, { error: 'Owner access required.' }, 403);
    return null;
  }

  return user;
}

function validHttpsContentUrl(value) {
  return safeUrl(value) || '';
}

function cleanContentText(value, maximumLength) {
  if (typeof value !== 'string') return '';
  return value.replace(/\u0000/g, '').trim().slice(0, maximumLength);
}

function validContentDate(value) {
  if (value === null || value === undefined || value === '') return true;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validVisualData(value) {
  if (!value || typeof value !== 'object') return false;
  if (!Array.isArray(value) && Object.keys(value).length === 0) return false;

  try {
    return JSON.stringify(value).length <= 100000;
  } catch {
    return false;
  }
}

async function saveAuthorProfile(req, res) {
  const user = await requireContentOwner(req, res);
  if (!user) return;

  const body = req.body || {};
  const slug = cleanContentText(body.slug, 80).toLowerCase();
  const nameEn = cleanContentText(body.name_en, 140);
  const nameUr = cleanContentText(body.name_ur, 140);
  const roleEn = cleanContentText(body.role_en, 140);
  const roleUr = cleanContentText(body.role_ur, 140);
  const bioEn = cleanContentText(body.bio_en, 1600);
  const bioUr = cleanContentText(body.bio_ur, 1600);
  const photoUrl = body.photo_url ? validHttpsContentUrl(body.photo_url) : null;
  if (typeof body.is_published !== 'boolean') {
    return json(res, { error: 'Choose whether the author profile should be published or kept as a draft.' }, 422);
  }
  const isPublished = body.is_published;

  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return json(res, { error: 'Provide a valid lowercase author slug.' }, 422);
  }

  if (!nameEn || !roleEn || (body.photo_url && !photoUrl)) {
    return json(res, { error: 'Provide an English name, role and a valid HTTPS photo URL.' }, 422);
  }

  if (isPublished && (!nameUr || !roleUr || !bioEn || !bioUr || !photoUrl)) {
    return json(res, { error: 'A public author profile requires approved English and Urdu names, roles, biographies and a verified HTTPS profile photograph.' }, 422);
  }

  try {
    const rows = await writeServiceRoleDatabase(
      'authors?on_conflict=slug',
      'POST',
      [{
        slug,
        name_en: nameEn,
        name_ur: nameUr || null,
        role_en: roleEn,
        role_ur: roleUr || null,
        bio_en: bioEn || null,
        bio_ur: bioUr || null,
        photo_url: photoUrl,
        is_published: isPublished
      }],
      'resolution=merge-duplicates,return=representation'
    );

    if (!Array.isArray(rows) || rows.length !== 1) {
      throw new Error('The author profile was not returned after saving.');
    }

    return json(res, { ok: true, author: rows[0] });
  } catch {
    return json(res, { error: 'The author profile could not be saved.' }, 503);
  }
}

async function assignStoryAuthor(req, res) {
  const user = await requireContentOwner(req, res);
  if (!user) return;

  const body = req.body || {};
  const storyId = String(body.post_id || '');
  const authorId = body.author_id === null ? null : String(body.author_id || '');

  if (!validStoryId(storyId)) {
    return json(res, { error: 'Provide a valid published story ID.' }, 422);
  }

  if (authorId !== null && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(authorId)) {
    return json(res, { error: 'Provide a valid approved author profile ID.' }, 422);
  }

  try {
    const stories = await dbRequest(
      'news_posts?id=eq.' + encodeURIComponent(storyId) + '&is_published=eq.true&select=id&limit=1'
    );
    if (!Array.isArray(stories) || stories.length !== 1) {
      return json(res, { error: 'The selected published story does not exist.' }, 404);
    }

    if (authorId) {
      const authors = await dbRequest(
        'authors?id=eq.' + encodeURIComponent(authorId) + '&is_published=eq.true&select=id&limit=1'
      );
      if (!Array.isArray(authors) || authors.length !== 1) {
        return json(res, { error: 'Only a published and approved author can be assigned to a story.' }, 422);
      }
    }

    const rows = await writeServiceRoleDatabase(
      'news_posts?id=eq.' + encodeURIComponent(storyId),
      'PATCH',
      {
        author_id: authorId,
        updated_at: new Date().toISOString()
      }
    );

    if (!Array.isArray(rows) || rows.length !== 1) {
      throw new Error('The story-author relationship was not returned after saving.');
    }

    return json(res, { ok: true, story: rows[0] });
  } catch {
    return json(res, { error: 'The story author could not be updated.' }, 503);
  }
}

async function savePremiumBrief(req, res) {
  const user = await requireContentOwner(req, res);
  if (!user) return;

  const body = req.body || {};
  const storyId = String(body.post_id || '');
  const deepBriefEn = cleanContentText(body.deep_brief_en, 12000);
  const deepBriefUr = cleanContentText(body.deep_brief_ur, 12000);
  const sourceContextEn = cleanContentText(body.source_context_en, 8000);
  const sourceContextUr = cleanContentText(body.source_context_ur, 8000);

  if (!validStoryId(storyId) || !deepBriefEn || !deepBriefUr || !sourceContextEn || !sourceContextUr) {
    return json(res, { error: 'A published story ID, bilingual Deep Briefs and bilingual Source Context are required.' }, 422);
  }

  try {
    const published = await dbRequest(
      'news_posts?id=eq.' + encodeURIComponent(storyId) + '&is_published=eq.true&select=id&limit=1'
    );
    if (!Array.isArray(published) || published.length !== 1) {
      return json(res, { error: 'The selected published story does not exist.' }, 404);
    }

    const rows = await writeServiceRoleDatabase(
      'news_premium_briefs?on_conflict=post_id',
      'POST',
      [{
        post_id: storyId,
        deep_brief_en: deepBriefEn,
        deep_brief_ur: deepBriefUr,
        source_context_en: sourceContextEn || null,
        source_context_ur: sourceContextUr || null,
        priority_layout: body.priority_layout === true,
        updated_at: new Date().toISOString()
      }],
      'resolution=merge-duplicates,return=representation'
    );

    if (!Array.isArray(rows) || rows.length !== 1) {
      throw new Error('The Premium brief was not returned after saving.');
    }

    return json(res, { ok: true, brief: rows[0] });
  } catch {
    return json(res, { error: 'The Premium brief could not be saved.' }, 503);
  }
}

async function saveDataVisual(req, res) {
  const user = await requireContentOwner(req, res);
  if (!user) return;

  const body = req.body || {};
  const storyId = String(body.post_id || '');
  const slug = cleanContentText(body.slug, 100).toLowerCase();
  const titleEn = cleanContentText(body.title_en, 180);
  const titleUr = cleanContentText(body.title_ur, 180);
  const descriptionEn = cleanContentText(body.description_en, 1200);
  const descriptionUr = cleanContentText(body.description_ur, 1200);
  const sourceName = cleanContentText(body.source_name, 120);
  const sourceUrl = validHttpsContentUrl(body.source_url);
  const chartType = String(body.chart_type || '');
  const validChartTypes = new Set(['bar', 'line', 'pie', 'table', 'infographic']);
  const hasStructuredData = validVisualData(body.data);
  const releasedAt = body.released_at === undefined || body.released_at === null || body.released_at === ''
    ? null
    : body.released_at;
  if (typeof body.is_published !== 'boolean') {
    return json(res, { error: 'Choose whether the data visual should be published or kept as a draft.' }, 422);
  }

  if (!validStoryId(storyId) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return json(res, { error: 'Provide a valid published story ID and data visual slug.' }, 422);
  }

  if (!titleEn || !titleUr || !sourceName || !sourceUrl || !validChartTypes.has(chartType) || !hasStructuredData || !validContentDate(releasedAt)) {
    return json(res, { error: 'Provide bilingual titles, an HTTPS source, a supported chart type and structured data.' }, 422);
  }

  if (body.is_published === true && (!descriptionEn || !descriptionUr)) {
    return json(res, { error: 'A published data visual requires English and Urdu descriptions.' }, 422);
  }

  try {
    const published = await dbRequest(
      'news_posts?id=eq.' + encodeURIComponent(storyId) + '&is_published=eq.true&select=id&limit=1'
    );
    if (!Array.isArray(published) || published.length !== 1) {
      return json(res, { error: 'The selected published story does not exist.' }, 404);
    }

    const rows = await writeServiceRoleDatabase(
      'news_data_visuals?on_conflict=slug',
      'POST',
      [{
        post_id: storyId,
        slug,
        title_en: titleEn,
        title_ur: titleUr,
        description_en: descriptionEn || null,
        description_ur: descriptionUr || null,
        chart_type: chartType,
        data: body.data,
        source_name: sourceName,
        source_url: sourceUrl,
        reporting_period: cleanContentText(body.reporting_period, 120) || null,
        units: cleanContentText(body.units, 80) || null,
        released_at: releasedAt,
        last_checked_at: new Date().toISOString(),
        is_published: body.is_published === true,
        updated_at: new Date().toISOString()
      }],
      'resolution=merge-duplicates,return=representation'
    );

    if (!Array.isArray(rows) || rows.length !== 1) {
      throw new Error('The data visual was not returned after saving.');
    }

    return json(res, { ok: true, visual: rows[0] });
  } catch {
    return json(res, { error: 'The data visual could not be saved.' }, 503);
  }
}

function mapStory(row) {
  const {
    post_id: postId,
    relevance: _relevance,
    relevance_score: _score,
    news_post_tags: _tagLinks,
    ...rest
  } = row || {};
  return { ...rest, id: row?.id ?? postId };
}

async function attachTags(stories, authHeader) {
  if (!stories.length) return stories;
  const ids = [...new Set(stories.map(story => String(story.id)).filter(validStoryId))];
  if (!ids.length) return stories.map(story => ({ ...story, tags: [] }));
  const rows = await dbRequest(
    'news_post_tags?post_id=in.(' + ids.join(',') + ')&select=post_id,news_tags(slug,label_en,label_ur)',
    authHeader ? { authHeader } : {}
  );
  const byPost = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const nested = row.news_tags;
    const tag = Array.isArray(nested) ? nested[0] : nested;
    if (!tag?.slug) continue;
    const key = String(row.post_id);
    if (!byPost.has(key)) byPost.set(key, []);
    byPost.get(key).push({ slug: tag.slug, label_en: tag.label_en, label_ur: tag.label_ur || null });
  }
  return stories.map(story => ({ ...story, tags: byPost.get(String(story.id)) || [] }));
}

async function enrichStories(rows, authHeader) {
  const mapped = (Array.isArray(rows) ? rows : []).map(mapStory)
    .filter(story => validStoryId(String(story.id || '')));
  if (!mapped.length) return [];
  const ids = [...new Set(mapped.map(story => String(story.id)))];
  const fullRows = await dbRequest(
    'news_posts?id=in.(' + ids.join(',') + ')&is_published=eq.true&select=' + STORY_FIELDS,
    authHeader ? { authHeader } : {}
  );
  const fullById = new Map((Array.isArray(fullRows) ? fullRows : []).map(story => [String(story.id), story]));
  const merged = mapped.map(story => ({ ...(fullById.get(String(story.id)) || {}), ...story }));
  return attachTags(merged, authHeader);
}

function getTagSlug(req) {
  if (req.query?.tag === undefined || req.query?.tag === '') return '';
  if (typeof req.query.tag !== 'string') return null;
  const tag = req.query.tag.trim();
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(tag) && tag.length <= 80 ? tag : null;
}

async function getTagId(slug) {
  const rows = await dbRequest('news_tags?slug=eq.' + encodeURIComponent(slug) + '&select=id&limit=1');
  return Array.isArray(rows) && rows.length ? String(rows[0].id) : null;
}

async function getTagIdsForSearch(query) {
  const words = String(query || '').normalize('NFKC').toLocaleLowerCase()
    .match(/[\p{L}\p{N}]+/gu) || [];
  const slugs = [...new Set([tagSlug(query), ...words.map(tagSlug)]
    .filter(slug => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)))].slice(0, 12);
  if (!slugs.length) return [];
  const filters = [...new Set(slugs.flatMap(slug => [
    'slug.eq.' + slug,
    ...(slug.length >= 3 ? ['slug.ilike.*' + slug + '*'] : [])
  ]))];
  const rows = await dbRequest(
    'news_tags?or=(' + filters.join(',') + ')&select=id&limit=20'
  );
  return [...new Set((Array.isArray(rows) ? rows : [])
    .map(row => String(row.id)).filter(id => /^\d+$/.test(id)))];
}

async function fetchPublishedStoriesForTagIds(tagIds) {
  const ids = [...new Set((tagIds || []).map(String).filter(id => /^\d+$/.test(id)))].slice(0, 20);
  if (!ids.length) return [];
  const rows = await dbRequest(
    'news_posts?is_published=eq.true&select=' + STORY_FIELDS +
    ',news_post_tags!inner(tag_id)&news_post_tags.tag_id=in.(' + ids.join(',') +
    ')&order=published_on.desc,daily_rank.asc,id.desc&limit=50'
  );
  return (Array.isArray(rows) ? rows : []).map(mapStory);
}

async function filterStoriesByTag(stories, tagId) {
  const ids = [...new Set((stories || []).map(story => String(story.id))
    .filter(validStoryId))];
  if (!ids.length) return [];
  const rows = await dbRequest(
    'news_post_tags?post_id=in.(' + ids.join(',') + ')&tag_id=eq.' +
    encodeURIComponent(tagId) + '&select=post_id&limit=' + ids.length
  );
  const matchingIds = new Set((Array.isArray(rows) ? rows : [])
    .map(row => String(row.post_id)));
  return stories.filter(story => matchingIds.has(String(story.id)));
}

async function searchStories(req, res) {
  const limit = rateLimit('reader-search:' + clientIp(req), 40, 60_000);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfter));
    return json(res, { error: 'Too many searches. Please try again in a minute.' }, 429);
  }
  const rawQuery = req.query?.q;
  if (rawQuery !== undefined && typeof rawQuery !== 'string') return json(res, { error: 'Search term must be text.' }, 400);
  const queryText = typeof rawQuery === 'string' ? rawQuery.trim() : '';
  const query = searchTerm(queryText);
  const tag = getTagSlug(req);
  const category = String(req.query?.category || '').trim().toLowerCase();
  const language = String(req.query?.lang || 'all').trim().toLowerCase();
  const fromDate = String(req.query?.from || '').trim();
  const toDate = String(req.query?.to || '').trim();
  const exact = String(req.query?.exact || '') === '1';
  const allowedCategories = new Set(['pakistan', 'world', 'business', 'economy', 'technology', 'sports', 'explainers', 'factcheck']);
  const validDate = value => {
    if (!value) return true;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) return false;
    const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    return date.getUTCFullYear() === Number(match[1]) && date.getUTCMonth() === Number(match[2]) - 1 && date.getUTCDate() === Number(match[3]);
  };
  if (queryText.length > 100) return json(res, { error: 'Search must be 100 characters or fewer.' }, 400);
  if (tag === null) return json(res, { error: 'Choose a valid topic tag.' }, 400);
  if (category && !allowedCategories.has(category)) return json(res, { error: 'Choose a valid news category.' }, 400);
  if (!['all', 'en', 'ur'].includes(language)) return json(res, { error: 'Language must be all, en, or ur.' }, 400);
  if (!validDate(fromDate) || !validDate(toDate) || (fromDate && toDate && fromDate > toDate)) return json(res, { error: 'Choose a valid date range.' }, 400);
  if (!query && !tag && !category && !fromDate && !toDate) return json(res, { error: 'Enter a search term or choose a filter.' }, 400);

  try {
    let stories = [];
    if (query) {
      let rows;
      try {
        rows = await dbRequest('rpc/search_news_posts_filtered', {
          method: 'POST',
          body: JSON.stringify({
            p_query: query,
            p_limit: 100,
            p_category: category || null,
            p_from: fromDate || null,
            p_to: toDate || null,
            p_language: language,
            p_exact: exact
          })
        });
      } catch (error) {
        const missingFilteredSearch = error.status === 404 || (error.status === 400 && /search_news_posts_filtered|schema cache/i.test(error.message));
        if (!missingFilteredSearch) throw error;
        if (language !== 'all') throw new Error('Language-specific search is temporarily unavailable.');
        rows = await dbRequest('rpc/search_news_posts', {
          method: 'POST',
          body: JSON.stringify({ p_query: query, p_limit: 50 })
        });
      }
      stories = (Array.isArray(rows) ? rows : []).map(mapStory);

      // Include stories whose topic tag matches the search text even when the
      // headline, summary, category, and section do not contain that term.
      const matchingTagIds = await getTagIdsForSearch(query);
      if (matchingTagIds.length) {
        const taggedStories = await fetchPublishedStoriesForTagIds(matchingTagIds);
        const seen = new Set(stories.map(story => String(story.id)));
        for (const story of taggedStories) {
          if (!seen.has(String(story.id))) {
            seen.add(String(story.id));
            stories.push(story);
          }
        }
      }
    }
    if (tag) {
      const tagId = await getTagId(tag);
      if (!tagId) stories = [];
      else if (query) stories = await filterStoriesByTag(stories, tagId);
      else stories = await fetchPublishedStoriesForTagIds([tagId]);
    } else if (!query) {
      let filterQuery = 'news_posts?is_published=eq.true&select=' + STORY_FIELDS;
      if (category) filterQuery += '&section=eq.' + encodeURIComponent(category);
      if (fromDate) filterQuery += '&published_on=gte.' + encodeURIComponent(fromDate);
      if (toDate) filterQuery += '&published_on=lte.' + encodeURIComponent(toDate);
      filterQuery += '&order=published_on.desc,daily_rank.asc,id.desc&limit=250';
      const rows = await dbRequest(filterQuery);
      stories = (Array.isArray(rows) ? rows : []).map(mapStory);
    }
    const results = await enrichStories(stories.slice(0, 250));
    const normalizedExactQuery = queryText.normalize('NFKC').toLocaleLowerCase();
    const filtered = results.filter(story => {
      const section = String(story.section || '').toLowerCase();
      const storyCategory = String(story.category || '').toLowerCase();
      if (category && section !== category && storyCategory !== category) return false;
      if (language === 'en' && !String(story.title_en || '').trim()) return false;
      if (language === 'ur' && !String(story.title_ur || '').trim()) return false;
      if (fromDate && String(story.published_on || '') < fromDate) return false;
      if (toDate && String(story.published_on || '') > toDate) return false;
      if (exact && normalizedExactQuery && !exactPhraseMatches(story, normalizedExactQuery, language)) return false;
      return true;
    });
    res.setHeader('Cache-Control', 'public, max-age=15, s-maxage=30, stale-while-revalidate=60');
    const uniqueFiltered = dedupeStoriesByEditionHeadline(filtered);
  return json(res, { query, tag, filters: { category, language, from: fromDate, to: toDate, exact }, total: uniqueFiltered.length, stories: uniqueFiltered.slice(0, 100) });
  } catch {
    return json(res, { error: 'Search is temporarily unavailable.' }, 503);
  }
}

const RELATED_STOP_WORDS = new Set([
  'the','and','for','with','from','that','this','was','are','has','have','will','into','after','before','about','their','they','them','said','also','over','under','than','then','when','where','which','while','what','who','how','why',
  'پاکستان','کے','کی','کا','میں','اور','ہے','نے','کو','سے','پر','ایک','یہ','وہ','تھا','تھی','ہیں','اس','ان','ہم','آپ'
]);

function extractStoryKeywords(story) {
  const tokenize = value => (String(value || '').normalize('NFKC').toLocaleLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []);
  const titleWords = tokenize([story.title_en, story.title_ur].filter(Boolean).join(' '));
  const excerptWords = tokenize([story.excerpt_en, story.excerpt_ur].filter(Boolean).join(' '));
  const words = [];
  const seen = new Set();
  for (const word of [...titleWords, ...excerptWords]) {
    if (RELATED_STOP_WORDS.has(word) || seen.has(word)) continue;
    seen.add(word);
    words.push(word);
    if (words.length >= 8) break;
  }
  return words;
}

function keywordMatchCount(story, keywords) {
  const text = [story.title_en, story.title_ur, story.excerpt_en, story.excerpt_ur]
    .join(' ').normalize('NFKC').toLocaleLowerCase();
  return keywords.reduce((count, word) => count + (text.includes(word) ? 1 : 0), 0);
}

async function relatedStories(req, res) {
  const storyId = String(req.query?.id || '');
  if (!validStoryId(storyId)) return json(res, { error: 'A valid story ID is required.' }, 400);
  const limit = rateLimit('reader-related:' + clientIp(req), 60, 60_000);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfter));
    return json(res, { error: 'Too many requests. Please try again in a minute.' }, 429);
  }
  try {
    const rows = await dbRequest('rpc/get_related_news_posts', {
      method: 'POST',
      body: JSON.stringify({ p_post_id: storyId, p_limit: 4 })
    });
    const ranked = (Array.isArray(rows) ? rows : []).map(row => ({
      ...row, id: row.post_id, relevance_score: row.relevance
    }));
    let unique = uniqueRelatedStories(ranked, storyId, 4);
    if (unique.length < 3) {
      const sourceRows = await dbRequest(
        'news_posts?id=eq.' + storyId + '&is_published=eq.true&select=title_en,title_ur,excerpt_en,excerpt_ur&limit=1'
      );
      const keywords = Array.isArray(sourceRows) && sourceRows.length ? extractStoryKeywords(sourceRows[0]) : [];
      if (keywords.length) {
        const query = keywords.slice(0, 4).map(word => '"' + word.slice(0, 20) + '"').join(' OR ');
        const keywordRows = await dbRequest('rpc/search_news_posts', {
          method: 'POST',
          body: JSON.stringify({ p_query: query, p_limit: 20 })
        });
        const known = new Set([storyId, ...unique.map(story => String(story.id))]);
        const candidates = (Array.isArray(keywordRows) ? keywordRows : [])
          .map(row => {
            const matches = keywordMatchCount(row, keywords);
            return { ...row, id: row.post_id, relevance_score: matches * 10 + Number(row.relevance || 0), keyword_matches: matches };
          })
          .filter(row => !known.has(String(row.id)) && row.keyword_matches >= Math.min(2, keywords.length));
        const additions = uniqueRelatedStories(candidates, storyId, 4 - unique.length);
        unique = unique.concat(additions);
      }
    }
    const stories = await enrichStories(unique);
    return json(res, { stories });
  } catch {
    return json(res, { error: 'Related stories are temporarily unavailable.' }, 503);
  }
}

async function authorsDirectory(req, res) {
  const slug = String(req.query?.slug || '').trim().toLowerCase();
  if (slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return json(res, { error: 'Choose a valid author profile.' }, 400);
  const limit = rateLimit('reader-authors:' + clientIp(req), 30, 60_000);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfter));
    return json(res, { error: 'Too many author requests. Please try again later.' }, 429);
  }
  const fields = 'id,slug,name_en,name_ur,role_en,role_ur,bio_en,bio_ur,photo_url';
  try {
    if (!slug) {
      const rows = await dbRequest('authors?is_published=eq.true&select=' + fields + '&order=name_en.asc&limit=200');
      return json(res, { authors: Array.isArray(rows) ? rows : [] });
    }
    const rows = await dbRequest('authors?slug=eq.' + encodeURIComponent(slug) + '&is_published=eq.true&select=' + fields + '&limit=1');
    const author = Array.isArray(rows) ? rows[0] : null;
    if (!author) return json(res, { error: 'Author profile not found.' }, 404);
    const stories = await dbRequest(
      'news_posts?author_id=eq.' + encodeURIComponent(author.id) + '&is_published=eq.true&select=' + STORY_FIELDS +
      '&order=published_on.desc,daily_rank.asc,id.desc&limit=100'
    );
    const uniqueAuthorStories = dedupeStoriesByEditionHeadline(Array.isArray(stories) ? stories : []);
    return json(res, { author, stories: await enrichStories(uniqueAuthorStories) });
  } catch {
    return json(res, { error: 'Author information is temporarily unavailable.' }, 503);
  }
}

async function dataVisuals(req, res) {
  const storyId = String(req.query?.storyId || '');
  const slug = String(req.query?.slug || '').trim().toLowerCase();
  if (storyId && !validStoryId(storyId)) return json(res, { error: 'A valid story ID is required.' }, 400);
  if (slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return json(res, { error: 'Choose a valid data visual.' }, 400);
  const limit = rateLimit('reader-data-visuals:' + clientIp(req), 30, 60_000);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfter));
    return json(res, { error: 'Too many data requests. Please try again later.' }, 429);
  }
  try {
    let query = 'news_data_visuals?is_published=eq.true&select=id,post_id,slug,title_en,title_ur,description_en,description_ur,chart_type,data,source_name,source_url,reporting_period,units,released_at,last_checked_at,news_posts(id,title_en,title_ur,published_on)&order=created_at.desc&limit=100';
    if (storyId) query += '&post_id=eq.' + encodeURIComponent(storyId);
    if (slug) query += '&slug=eq.' + encodeURIComponent(slug);
    const rows = await dbRequest(query);
    return json(res, { visuals: Array.isArray(rows) ? rows : [] });
  } catch {
    return json(res, { error: 'Story-linked data visuals are temporarily unavailable.' }, 503);
  }
}

async function premiumBrief(req, res) {
  const storyId = String(req.query?.id || '');
  if (!validStoryId(storyId)) return json(res, { error: 'A valid story ID is required.' }, 400);
  const user = await requireUser(req, res);
  if (!user) return;
  const authHeader = req.headers.authorization;
  try {
    const published = await dbRequest('news_posts?id=eq.' + encodeURIComponent(storyId) + '&is_published=eq.true&select=id&limit=1', { authHeader });
    if (!Array.isArray(published) || !published.length) return json(res, { error: 'Story not found.' }, 404);
    if (!isOwner(user)) {
      const subscriptions = await dbRequest(
        'subscriptions?user_id=eq.' + encodeURIComponent(user.id) +
        '&status=in.(active,provisional,cancelled)&select=access_ends_at&order=created_at.desc&limit=5',
        { authHeader }
      );
      const now = Date.now();
      const hasAccess = Array.isArray(subscriptions) && subscriptions.some(subscription => {
        if (!subscription?.access_ends_at) return false;
        const accessEndsAt = Date.parse(subscription.access_ends_at);
        return Number.isFinite(accessEndsAt) && accessEndsAt > now;
      });
      if (!hasAccess) return json(res, { error: 'An active Premium subscription is required.' }, 403);
    }
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const supabaseUrl = String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
    if (!serviceKey || !supabaseUrl) return json(res, { error: 'Premium content is not configured yet.' }, 503);
    const response = await fetch(
      supabaseUrl + '/rest/v1/news_premium_briefs?post_id=eq.' + encodeURIComponent(storyId) +
      '&select=deep_brief_en,deep_brief_ur,source_context_en,source_context_ur,priority_layout,updated_at&limit=1',
      { headers: { apikey: serviceKey, Authorization: 'Bearer ' + serviceKey } }
    );
    const rows = await response.json().catch(() => []);
    if (!response.ok) return json(res, { error: 'Premium content is temporarily unavailable.' }, 503);
    if (!Array.isArray(rows) || !rows.length) return json(res, { error: 'A Premium brief has not been published for this story yet.' }, 404);
    return json(res, rows[0], 200);
  } catch {
    return json(res, { error: 'Premium content is temporarily unavailable.' }, 503);
  }
}

function assertMostReadRows(rows) {
  if (!Array.isArray(rows)) {
    throw new TypeError('Most Read returned an invalid data shape.');
  }
  return rows;
}

async function mostRead(req, res) {
  const period = validMostReadPeriod(String(req.query?.period || '24h'));
  if (!period) return json(res, { error: 'Use period=24h, 7d, or all.' }, 400);
  const limit = rateLimit('most-read:' + clientIp(req), 60, 60_000);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfter));
    return json(res, { error: 'Too many requests. Please try again in a minute.' }, 429);
  }
  try {
    const rows = await serviceRoleDbRequest('rpc/get_most_read_news', {
      method: 'POST',
      body: JSON.stringify({ p_period: period, p_limit: 5 })
    });
    const validRows = assertMostReadRows(rows);
    const uniqueRows = dedupeStoriesByEditionHeadline(validRows.map(mapStory));
    const stories = await enrichStories(uniqueRows);
    res.setHeader('Cache-Control', 'public, max-age=20, s-maxage=45, stale-while-revalidate=120');
    return json(res, { period, stories });
  } catch {
    return json(res, { error: 'Most Read is temporarily unavailable.' }, 503);
  }
}

function visitorCookieSecret() {
  const secret = process.env.VIEW_TRACKING_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret || !String(secret).trim()) {
    throw new Error('Signed reader cookies are not configured.');
  }
  return String(secret).trim();
}

function signVisitorCookie(visitorId) {
  return crypto.createHmac('sha256', visitorCookieSecret()).update(visitorId).digest('hex');
}

function createSignedVisitorCookie() {
  const visitorId = crypto.randomBytes(32).toString('base64url');
  const signature = signVisitorCookie(visitorId);
  return {
    visitorId,
    value: visitorId + '.' + signature
  };
}

function verifySignedVisitorCookie(value) {
  if (typeof value !== 'string') return null;
  const parts = value.split('.');
  if (parts.length !== 2) return null;

  const [visitorId, suppliedSignature] = parts;
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(visitorId) || !/^[a-f0-9]{64}$/.test(suppliedSignature)) {
    return null;
  }

  let expectedSignature;
  try {
    expectedSignature = signVisitorCookie(visitorId);
  } catch {
    return null;
  }

  const supplied = Buffer.from(suppliedSignature, 'hex');
  const expected = Buffer.from(expectedSignature, 'hex');
  if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) {
    return null;
  }

  return visitorId;
}

function cookieValue(req) {
  const cookies = String(req.headers.cookie || '').split(';');
  const item = cookies.find(value => value.trim().startsWith(COOKIE_NAME + '='));
  const value = item?.trim().slice(COOKIE_NAME.length + 1);
  return verifySignedVisitorCookie(value);
}

async function recordView(req, res) {
  if (isObviousBot(req.headers['user-agent'])) return json(res, { recorded: false }, 202);
  if (req.body?.consent !== true) {
    return json(res, { recorded: false, reason: 'analytics_consent_required' }, 202);
  }

  const storyId = String(req.body?.storyId || '');
  if (!validStoryId(storyId)) return json(res, { error: 'A valid story ID is required.' }, 400);
  const language = req.body?.language === 'ur' ? 'ur' : 'en';
  const limit = rateLimit('reader-view:' + clientIp(req), 30, 60_000);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfter));
    return json(res, { error: 'Too many view requests.' }, 429);
  }

  try {
    let visitorId = cookieValue(req);
    if (!visitorId) {
      const signedCookie = createSignedVisitorCookie();
      visitorId = signedCookie.visitorId;
      res.setHeader(
        'Set-Cookie',
        COOKIE_NAME + '=' + signedCookie.value +
        '; Max-Age=' + COOKIE_MAX_AGE +
        '; Path=/api/reader; HttpOnly; Secure; SameSite=Lax'
      );
    }

    const visitorHash = crypto.createHash('sha256').update(visitorId).digest('hex');
    const recorded = await recordViewWithServiceRole(storyId, visitorHash);
    const analyticsRecorded = await recordAnalyticsWithServiceRole(storyId, visitorHash, language);
    return json(res, { recorded, analyticsRecorded, language });
  } catch {
    return json(res, { error: 'View collection is temporarily unavailable.' }, 503);
  }
}

async function storyRevisions(req, res) {
  const storyId = String(req.query?.id || '');
  if (!validStoryId(storyId)) return json(res, { error: 'A valid story ID is required.' }, 400);

  const limit = rateLimit('reader-revisions:' + clientIp(req), 40, 60_000);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfter));
    return json(res, { error: 'Too many update-history requests.' }, 429);
  }

  try {
    const rows = await dbRequest(
      'news_post_revisions?post_id=eq.' + encodeURIComponent(storyId) +
      '&select=id,change_note_en,change_note_ur,changed_at&order=changed_at.desc&limit=10'
    );
    return json(res, { revisions: Array.isArray(rows) ? rows : [] });
  } catch {
    return json(res, { error: 'Story update history is temporarily unavailable.' }, 503);
  }
}

function tagSlug(value) {
  const normalized = value.normalize('NFKC').trim().toLowerCase();
  const ascii = normalized.normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return (ascii || 'tag-' + crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 16)).slice(0, 80);
}

async function saveTags(req, res) {
  let user;
  try {
    user = await requireUser(req, res);
  } catch {
    return json(res, { error: 'Owner verification is temporarily unavailable.' }, 503);
  }
  if (!user) return;
  if (!isOwner(user)) return json(res, { error: 'Owner access required.' }, 403);
  const storyId = String(req.query?.id || '');
  const tags = normalizeTags(req.body?.tags);
  if (!validStoryId(storyId) || !tags) {
    return json(res, { error: 'Provide a valid story ID and up to 10 valid tags.' }, 422);
  }
  const authHeader = req.headers.authorization;
  try {
    const published = await dbRequest(
      'news_posts?id=eq.' + storyId + '&is_published=eq.true&select=id&limit=1',
      { authHeader }
    );
    if (!Array.isArray(published) || !published.length) {
      return json(res, { error: 'Published story not found.' }, 404);
    }
    const existing = await dbRequest(
      'news_post_tags?post_id=eq.' + storyId + '&select=tag_id',
      { authHeader }
    );
    const existingIds = (Array.isArray(existing) ? existing : []).map(row => String(row.tag_id));
    let desiredIds = [];
    if (tags.length) {
      const rowsBySlug = new Map();
      for (const label of tags) {
        const slug = tagSlug(label);
        if (!rowsBySlug.has(slug)) {
          rowsBySlug.set(slug, {
            slug,
            label_en: label,
            label_ur: /[\u0600-\u06ff]/i.test(label) ? label : null
          });
        }
      }
      const rows = [...rowsBySlug.values()];
      const saved = await dbRequest('news_tags?on_conflict=slug', {
        method: 'POST',
        authHeader,
        headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify(rows)
      });
      desiredIds = [...new Set((Array.isArray(saved) ? saved : []).map(row => String(row.id)))];
      if (desiredIds.length !== rows.length) throw new Error('Topic tags could not be saved.');
      // Keep bigint identifiers as decimal strings to avoid Number precision loss.
      const relations = desiredIds.map(tagId => ({ post_id: storyId, tag_id: tagId }));
      await dbRequest('news_post_tags', {
        method: 'POST',
        authHeader,
        headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
        body: JSON.stringify(relations)
      });
    }
    const staleIds = existingIds.filter(id => !desiredIds.includes(id));
    if (staleIds.length) {
      await dbRequest(
        'news_post_tags?post_id=eq.' + storyId + '&tag_id=in.(' + staleIds.join(',') + ')',
        { method: 'DELETE', authHeader }
      );
    }
    const updated = await attachTags([{ id: storyId }], authHeader);
    return json(res, { ok: true, tags: updated[0]?.tags || [] });
  } catch {
    return json(res, { error: 'Story tags could not be updated.' }, 503);
  }
}

async function ownerAnalytics(req, res) {
  const user = await requireContentOwner(req, res);
  if (!user) return;

  const limit = rateLimit('owner-reader-analytics:' + user.id, 30, 60_000);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfter));
    return json(res, {
      error: 'Too many analytics refreshes. Please try again in a minute.'
    }, 429);
  }

  try {
    const data = await serviceRoleDbRequest('rpc/get_owner_reader_analytics', {
      method: 'POST',
      body: JSON.stringify({ p_limit: 200 })
    });

    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new TypeError('Owner analytics returned an invalid data shape.');
    }

    if (!data.totals || typeof data.totals !== 'object' || Array.isArray(data.totals)) {
      throw new TypeError('Owner analytics totals were not returned.');
    }

    if (!Array.isArray(data.stories)) {
      throw new TypeError('Owner analytics story rows were not returned.');
    }

    return json(res, {
      generatedAt: data.generated_at || new Date().toISOString(),
      totals: data.totals,
      stories: data.stories
    });
  } catch {
    return json(res, {
      error: 'Reader analytics are temporarily unavailable.'
    }, 503);
  }
}

module.exports = async (req, res) => {
  cors(req, res);
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  const action = String(req.query?.action || '');
  const routes = {
    search: { method: 'GET', handler: searchStories },
    related: { method: 'GET', handler: relatedStories },
    'premium-brief': { method: 'GET', handler: premiumBrief },
    authors: { method: 'GET', handler: authorsDirectory },
    'data-visuals': { method: 'GET', handler: dataVisuals },
    'most-read': { method: 'GET', handler: mostRead },
    'owner-analytics': { method: 'GET', handler: ownerAnalytics },
    view: { method: 'POST', handler: recordView },
    revisions: { method: 'GET', handler: storyRevisions },
    tags: { method: 'PUT', handler: saveTags },
    'author-save': { method: 'PUT', handler: saveAuthorProfile },
    'story-author-assign': { method: 'PUT', handler: assignStoryAuthor },
    'premium-brief-save': { method: 'PUT', handler: savePremiumBrief },
    'data-visual-save': { method: 'PUT', handler: saveDataVisual },
    newsletter: { method: 'POST', handler: newsletterHandler },
    contact: { method: 'POST', handler: contactHandler }
  };
  const route = routes[action];
  if (!route) return json(res, { error: 'Reader endpoint not found.' }, 404);
  if (req.method !== route.method) {
    res.setHeader('Allow', route.method + ', OPTIONS');
    return json(res, { error: 'Method not allowed.' }, 405);
  }
  return route.handler(req, res);
};
