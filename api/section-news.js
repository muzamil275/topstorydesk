const { json, cors, supabaseFetch, dbJson } = require('../lib/api');

const SECTIONS = new Set([
  'latest', 'pakistan', 'world', 'business', 'economy',
  'technology', 'sports', 'explainers', 'factcheck', 'archive'
]);
const PAGE_SIZE = 10;
const SELECT = 'id,category,section,title_en,title_ur,excerpt_en,excerpt_ur,image_url,source_name,source_url,published_on,daily_rank,updated_at';

function normalizeImages(posts) {
  return posts.map(post => {
    const stored = String(post.image_url || '').trim();
    const resolver = stored.match(/^(?:https:\/\/topstorydesk\.tech)?(\/api\/news-image(?:\?.*)?)$/i);
    const fallback = /^\d+$/.test(String(post.id || ''))
      ? `/api/news-image?id=${encodeURIComponent(post.id)}`
      : null;
    return {
      ...post,
      image_url: resolver ? resolver[1] : (/^https:\/\//i.test(stored) ? stored : fallback)
    };
  });
}

module.exports = async (req, res) => {
  cors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return json(res, { error: 'Method not allowed.' }, 405);

  const section = String(req.query?.section || 'latest').toLowerCase();
  if (!SECTIONS.has(section)) return json(res, { error: 'Unknown news section.' }, 400);

  const pageValue = Number.parseInt(String(req.query?.page || '1'), 10);
  if (!Number.isInteger(pageValue) || pageValue < 1 || pageValue > 10000) {
    return json(res, { error: 'Page must be a positive integer.' }, 400);
  }

  const page = section === 'latest' ? 1 : pageValue;
  const pageSize = section === 'latest' ? 5 : PAGE_SIZE;
  const view = section === 'latest' ? 'news_latest' : `news_${section}`;
  const order = section === 'latest'
    ? 'daily_rank.asc'
    : 'published_on.desc,daily_rank.asc,id.desc';
  const limit = pageSize + 1;
  const offset = (page - 1) * pageSize;

  res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=60, stale-while-revalidate=300');
  try {
    const response = await supabaseFetch(
      `${view}?select=${SELECT}&order=${order}&limit=${limit}&offset=${offset}`
    );
    const rows = await dbJson(response);
    if (!response.ok || !Array.isArray(rows)) {
      return json(res, { error: 'This news section is temporarily unavailable.' }, 503);
    }
    const contentRange = response.headers.get('content-range') || '';
    const totalMatch = /\\/(\\d+)$/.exec(contentRange);
    const totalRows = totalMatch ? Number(totalMatch[1]) : null;
    const totalPages = section === 'latest' ? 1 : (totalRows === null ? null : Math.max(1, Math.ceil(totalRows / pageSize)));
    const hasMore = section !== 'latest' && (totalPages === null ? rows.length > pageSize : page < totalPages);
    const posts = normalizeImages(rows.slice(0, pageSize));
    return json(res, {
      section,
      page,
      pageSize,
      posts,
      hasMore,
      hasPrevious: page > 1,
      totalReturned: posts.length,
      date: section === 'latest' ? (posts[0]?.published_on || null) : null
    });
  } catch (error) {
    return json(res, { error: error.message || 'News section request failed.' }, 500);
  }
};
