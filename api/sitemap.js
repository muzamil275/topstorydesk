'use strict';
const { supabaseFetch, dbJson, karachiDate } = require('../lib/api');
const SITE = 'https://topstorydesk.tech';
const PAGE_SIZE = 1000;
const CATEGORY_SLUGS = ['pakistan', 'world', 'business', 'economy', 'technology', 'sports', 'explainers', 'factcheck'];
const BILINGUAL_PATH_PAIRS = [['/', '/ur/'], ...CATEGORY_SLUGS.map(slug => ['/category/' + slug, '/ur/category/' + slug]), ['/authors', '/ur/authors'], ['/data', '/ur/data'], ['/contact', '/ur/contact'], ['/terms', '/ur/terms'], ['/privacy', '/ur/privacy'], ['/editorial-policy', '/ur/editorial-policy']];
const STATIC_PATHS = ['/about'];
function xml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[char]));
}

function isValidSitemapDate(value) {
  const date = String(value || '').slice(0, 10);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return false;
  }

  const parsed = new Date(date + 'T00:00:00.000Z');

  return Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === date;
}

function sitemapLastModified(post) {
  const updatedDate = String(post.updated_at || '').slice(0, 10);
  const publishedDate = String(post.published_on || '').slice(0, 10);

  const lastModifiedDate = isValidSitemapDate(updatedDate)
    ? updatedDate
    : isValidSitemapDate(publishedDate)
      ? publishedDate
      : '';

  if (!lastModifiedDate) {
    return '';
  }

  return '<lastmod>' + xml(lastModifiedDate) + '</lastmod>';
}

function storyUrl(id, language) {
  return SITE + (language === 'ur' ? '/ur/story/' : '/story/') + encodeURIComponent(String(id));
}
async function publishedStories() {
  const all = [];
  for (let offset = 0; offset < 50000; offset += PAGE_SIZE) {
    const query = 'news_archive?select=id,published_on,updated_at&order=published_on.desc,id.desc&limit=' + PAGE_SIZE + '&offset=' + offset;
    const response = await supabaseFetch(query);
    const rows = await dbJson(response);
    if (!response.ok || !Array.isArray(rows)) throw new Error('Published news could not be loaded.');
    all.push(...rows);
    if (rows.length < PAGE_SIZE) return all;
  }
  throw new Error('The sitemap exceeded the supported URL count.');
}
async function publishedAuthors() {
  try {
    const response = await supabaseFetch('authors?is_published=eq.true&select=slug,updated_at&order=updated_at.desc&limit=1000');
    const rows = await dbJson(response);
    if (!response.ok || !Array.isArray(rows)) return [];
    return rows.filter(author => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(author.slug || '')));
  } catch {
    return [];
  }
}
async function recentStories() {
  const today = karachiDate();
  const yesterday = new Date(today + 'T00:00:00Z');
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const start = yesterday.toISOString().slice(0, 10);
  const query = 'news_archive?published_on=gte.' + start +
    '&published_on=lte.' + today + '&select=id,published_on,title_en,title_ur&order=published_on.desc,id.desc&limit=1000';
  const response = await supabaseFetch(query);
  const rows = await dbJson(response);
  if (!response.ok || !Array.isArray(rows)) throw new Error('Recent news could not be loaded.');
  return rows;
}
function generalXml(stories, authors = []) {
  const entries = STATIC_PATHS.map(path => '<url><loc>' + xml(SITE + path) + '</loc></url>');
  for (const [englishPath, urduPath] of BILINGUAL_PATH_PAIRS) {
    entries.push('<url><loc>' + xml(SITE + englishPath) + '</loc>' +
      '<xhtml:link rel="alternate" hreflang="en-PK" href="' + xml(SITE + englishPath) + '"/>' +
      '<xhtml:link rel="alternate" hreflang="ur-PK" href="' + xml(SITE + urduPath) + '"/>' +
      '<xhtml:link rel="alternate" hreflang="x-default" href="' + xml(SITE + englishPath) + '"/></url>');
    entries.push('<url><loc>' + xml(SITE + urduPath) + '</loc>' +
      '<xhtml:link rel="alternate" hreflang="en-PK" href="' + xml(SITE + englishPath) + '"/>' +
      '<xhtml:link rel="alternate" hreflang="ur-PK" href="' + xml(SITE + urduPath) + '"/>' +
      '<xhtml:link rel="alternate" hreflang="x-default" href="' + xml(SITE + englishPath) + '"/></url>');
  }
  for (const author of authors) {
    const en = SITE + '/authors/' + encodeURIComponent(author.slug);
    const ur = SITE + '/ur/authors/' + encodeURIComponent(author.slug);
    entries.push('<url><loc>' + xml(en) + '</loc><xhtml:link rel="alternate" hreflang="en-PK" href="' + xml(en) + '"/><xhtml:link rel="alternate" hreflang="ur-PK" href="' + xml(ur) + '"/><xhtml:link rel="alternate" hreflang="x-default" href="' + xml(en) + '"/></url>');
    entries.push('<url><loc>' + xml(ur) + '</loc><xhtml:link rel="alternate" hreflang="en-PK" href="' + xml(en) + '"/><xhtml:link rel="alternate" hreflang="ur-PK" href="' + xml(ur) + '"/><xhtml:link rel="alternate" hreflang="x-default" href="' + xml(en) + '"/></url>');
  }
  for (const post of stories) {
    const en = storyUrl(post.id, 'en'), ur = storyUrl(post.id, 'ur');
    const lastmod = sitemapLastModified(post);
    entries.push('<url><loc>' + xml(en) + '</loc>' + lastmod +
      '<xhtml:link rel="alternate" hreflang="en-PK" href="' + xml(en) + '"/>' +
      '<xhtml:link rel="alternate" hreflang="ur-PK" href="' + xml(ur) + '"/>' +
      '<xhtml:link rel="alternate" hreflang="x-default" href="' + xml(en) + '"/></url>');
    entries.push('<url><loc>' + xml(ur) + '</loc>' + lastmod +
      '<xhtml:link rel="alternate" hreflang="en-PK" href="' + xml(en) + '"/>' +
      '<xhtml:link rel="alternate" hreflang="ur-PK" href="' + xml(ur) + '"/>' +
      '<xhtml:link rel="alternate" hreflang="x-default" href="' + xml(en) + '"/></url>');
  }
  return '<?xml version="1.0" encoding="UTF-8"?>' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">' + entries.join('') + '</urlset>';
}
function newsXml(stories) {
  const entries = [];
  for (const post of stories) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(post.published_on || ''))) continue;
    for (const language of ['en', 'ur']) {
      const title = language === 'ur' ? post.title_ur : post.title_en;
      const url = storyUrl(post.id, language);
      entries.push('<url><loc>' + xml(url) + '</loc><news:news><news:publication><news:name>TopStoryDesk</news:name><news:language>' +
        language + '</news:language></news:publication><news:publication_date>' + xml(post.published_on) +
        '</news:publication_date><news:title>' + xml(title) + '</news:title></news:news></url>');
    }
  }
  return '<?xml version="1.0" encoding="UTF-8"?>' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">' + entries.join('') + '</urlset>';
}
module.exports = async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405; res.setHeader('Allow', 'GET, HEAD');
    return res.end('Method not allowed.');
  }
  const isNews = String(req.query?.type || '') === 'news';
  try {
    const body = isNews ? newsXml(await recentStories()) : generalXml(await publishedStories(), await publishedAuthors());
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('X-Robots-Tag', 'index, follow');
    res.setHeader('Cache-Control', isNews
      ? 'public, max-age=180, s-maxage=600, stale-while-revalidate=1800'
      : 'public, max-age=300, s-maxage=900, stale-while-revalidate=3600');
    return res.end(req.method === 'HEAD' ? undefined : body);
  } catch {
    res.statusCode = 503; res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    return res.end(isNews ? 'News sitemap temporarily unavailable.' : 'Sitemap temporarily unavailable.');
  }
};
