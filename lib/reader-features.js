function searchTerm(value) {
  if (typeof value !== 'string') return null;
  const term = value.trim();
  return term.length > 0 && term.length <= 100 ? term : null;
}


function storySearchText(story, language = 'all') {
  const fields = language === 'en'
    ? [story?.title_en, story?.excerpt_en]
    : language === 'ur'
      ? [story?.title_ur, story?.excerpt_ur]
      : [story?.title_en, story?.title_ur, story?.excerpt_en, story?.excerpt_ur];
  return fields.filter(value => typeof value === 'string' && value.trim())
    .join(' ')
    .normalize('NFKC')
    .toLocaleLowerCase();
}

function exactPhraseMatches(story, query, language = 'all') {
  const phrase = String(query || '').normalize('NFKC').toLocaleLowerCase().trim();
  return !phrase || storySearchText(story, language).includes(phrase);
}

function tagFilter(value) {
  if (typeof value !== 'string') return null;
  const tag = value.trim();
  return tag.length > 0 && tag.length <= 40 && !/[\u0000-\u001f\u007f]/.test(tag) ? tag : null;
}

function validStoryId(value) {
  if (typeof value !== 'string' || !/^\d{1,19}$/.test(value)) return false;
  const id = BigInt(value);
  return id > 0n && id <= 9223372036854775807n;
}

function normalizeTags(value) {
  if (!Array.isArray(value) || value.length > 10) return null;
  const tags = [];
  const seen = new Set();
  for (const item of value) {
    if (typeof item !== 'string') return null;
    const tag = item.trim();
    if (!tag || tag.length > 40 || /[\u0000-\u001f\u007f]/.test(tag)) return null;
    const key = tag.toLocaleLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      tags.push(tag);
    }
  }
  return tags;
}

function uniqueRelatedStories(rows, storyId, limit = 4) {
  if (!Array.isArray(rows)) return [];
  const seen = new Set([String(storyId)]);
  const seenHeadlines = new Set();
  const stories = [];
  for (const story of rows) {
    const id = String(story?.id ?? story?.post_id ?? '');
    const score = Number(story?.relevance_score ?? story?.relevance);
    const headline = String(story?.title_en || story?.title_ur || '')
      .normalize('NFKC')
      .toLocaleLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '');
    const headlineKey = headline
      ? String(story?.published_on || '') + '|' + headline
      : '';
    if (!id || seen.has(id) || !Number.isFinite(score) || score <= 0) continue;
    if (headlineKey && seenHeadlines.has(headlineKey)) continue;
    seen.add(id);
    if (headlineKey) seenHeadlines.add(headlineKey);
    const { relevance_score: _score, relevance: _relevance, post_id: _postId, keyword_matches: _matches, ...result } = story;
    stories.push({ ...result, id });
    if (stories.length >= limit) break;
  }
  return stories;
}

function validMostReadPeriod(value) {
  return ['24h', '7d', 'all'].includes(value) ? value : null;
}

function isObviousBot(userAgent) {
  return /bot|crawler|spider|slurp|headless|preview/i.test(String(userAgent || ''));
}

module.exports = {
  isObviousBot,
  normalizeTags,
  searchTerm,
  storySearchText,
  exactPhraseMatches,
  tagFilter,
  uniqueRelatedStories,
  validMostReadPeriod,
  validStoryId
};
