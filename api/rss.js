'use strict';

const { cors, supabaseFetch, dbJson } = require('../lib/api');

function xmlEscape(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function storyDate(post) {
  const candidate = post.created_at || post.updated_at || post.published_on;
  const date = new Date(candidate);
  if (!Number.isNaN(date.getTime())) return date.toUTCString();
  return new Date(String(post.published_on || '') + 'T03:00:00Z').toUTCString();
}

module.exports = async function rssFeed(req, res) {
  cors(req, res);
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET, OPTIONS');
    res.statusCode = 405;
    return res.end('Method not allowed.');
  }

  const language = req.query?.lang === 'ur' ? 'ur' : 'en';
  const site = 'https://topstorydesk.tech';
  const feedUrl = site + (language === 'ur' ? '/ur/rss.xml' : '/rss.xml');
  const homeUrl = site + (language === 'ur' ? '/ur/' : '/');

  try {
    const query = 'news_posts?is_published=eq.true&workflow_status=eq.published&select=id,section,category,title_en,title_ur,excerpt_en,excerpt_ur,source_name,source_url,published_on,created_at,updated_at&order=published_on.desc,daily_rank.asc,id.desc&limit=60';
    const response = await supabaseFetch(query);
    const posts = await dbJson(response);

    if (!response.ok || !Array.isArray(posts)) {
      res.statusCode = 503;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      return res.end('RSS feed is temporarily unavailable.');
    }

    const items = posts.map(post => {
      const id = String(post.id);
      const title = language === 'ur'
        ? (post.title_ur || post.title_en || 'TopStoryDesk')
        : (post.title_en || post.title_ur || 'TopStoryDesk');
      const description = language === 'ur'
        ? (post.excerpt_ur || post.excerpt_en || '')
        : (post.excerpt_en || post.excerpt_ur || '');
      const link = site + (language === 'ur' ? '/ur/story/' : '/story/') + encodeURIComponent(id);
      const sourceUrl = /^https:\/\//i.test(String(post.source_url || '')) ? String(post.source_url) : '';
      const category = post.category || post.section || 'News';
      const source = sourceUrl
        ? '<source url="' + xmlEscape(sourceUrl) + '">' + xmlEscape(post.source_name || 'Original source') + '</source>'
        : '';

      return '<item>' +
        '<title>' + xmlEscape(title) + '</title>' +
        '<link>' + xmlEscape(link) + '</link>' +
        '<guid isPermaLink="true">' + xmlEscape(link) + '</guid>' +
        '<description>' + xmlEscape(description) + '</description>' +
        '<category>' + xmlEscape(category) + '</category>' +
        '<pubDate>' + xmlEscape(storyDate(post)) + '</pubDate>' +
        source +
        '</item>';
    }).join('');

    const languageLabel = language === 'ur' ? 'ur-PK' : 'en-PK';
    const title = language === 'ur'
      ? 'TopStoryDesk Urdu News Feed'
      : 'TopStoryDesk English News Feed';
    const description = language === 'ur'
      ? 'پاکستان کی تازہ خبریں، اردو میں، اصل ذرائع کے روابط کے ساتھ۔'
      : 'Daily Pakistan news in English, with links to original sources.';

    const xml = '<?xml version="1.0" encoding="UTF-8"?>' +
      '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">' +
      '<channel>' +
      '<title>' + xmlEscape(title) + '</title>' +
      '<link>' + xmlEscape(homeUrl) + '</link>' +
      '<description>' + xmlEscape(description) + '</description>' +
      '<language>' + languageLabel + '</language>' +
      '<generator>TopStoryDesk</generator>' +
      '<lastBuildDate>' + new Date().toUTCString() + '</lastBuildDate>' +
      '<atom:link href="' + xmlEscape(feedUrl) + '" rel="self" type="application/rss+xml"/>' +
      items +
      '</channel></rss>';

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=180, s-maxage=300, stale-while-revalidate=600');
    return res.end(xml);
  } catch {
    res.statusCode = 503;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.end('RSS feed is temporarily unavailable.');
  }
};
