'use strict';

const { supabaseFetch, dbJson } = require('../lib/api');

function xmlEscape(value) {
  return String(value ?? '').replace(/[\u0000-\u001f]/g, ' ').replace(/&/g, '&amp;')
    .replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function wrapText(value, maximum, linesAllowed) {
  const words = String(value || '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';
  for (const word of words) {
    const next = current ? current + ' ' + word : word;
    if (next.length > maximum && current) {
      lines.push(current);
      current = word;
      if (lines.length >= linesAllowed - 1) break;
    } else {
      current = next;
    }
  }
  if (current && lines.length < linesAllowed) lines.push(current);
  if (words.join(' ').length > lines.join(' ').length && lines.length) {
    lines[lines.length - 1] = lines[lines.length - 1].replace(/[.…]*$/, '') + '…';
  }
  return lines;
}

module.exports = async function socialPreviewImage(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.statusCode = 405;
    return res.end('Method not allowed.');
  }

  const id = String(req.query?.id || '');
  const language = req.query?.lang === 'ur' ? 'ur' : 'en';
  const isValidId = /^[1-9][0-9]{0,18}$/.test(id);
  const fallbackTitle = language === 'ur' ? 'پاکستان کی اہم خبریں' : 'Pakistan News Today';
  let headline = fallbackTitle;

  if (isValidId) {
    try {
      const query = 'news_posts?id=eq.' + encodeURIComponent(id) +
        '&is_published=eq.true&select=id,title_en,title_ur&limit=1';
      const response = await supabaseFetch(query);
      const rows = await dbJson(response);
      if (response.ok && Array.isArray(rows) && rows[0]) {
        headline = String(language === 'ur'
          ? (rows[0].title_ur || rows[0].title_en)
          : (rows[0].title_en || rows[0].title_ur)) || fallbackTitle;
      }
    } catch {
      headline = fallbackTitle;
    }
  }

  const lines = wrapText(headline, language === 'ur' ? 27 : 34, 3);
  const titleMarkup = lines.map((line, index) =>
    '<text x="' + (language === 'ur' ? '1060' : '140') + '" y="' + (345 + index * 76) +
    '" text-anchor="' + (language === 'ur' ? 'end' : 'start') +
    '" direction="' + (language === 'ur' ? 'rtl' : 'ltr') +
    '" fill="#fff" font-family="Arial,sans-serif" font-size="54" font-weight="700">' +
    xmlEscape(line) + '</text>'
  ).join('');

  const strapline = language === 'ur'
    ? 'اردو میں روزانہ کی اہم خبریں'
    : 'DAILY NEWS BRIEFING · ENGLISH & URDU';
  const footer = language === 'ur'
    ? 'تازہ سرخیاں، مستند روابط'
    : 'CLEAR HEADLINES. ORIGINAL SOURCES.';

  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img">' +
    '<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0" stop-color="#0d192a"/><stop offset="1" stop-color="#5b351c"/></linearGradient>' +
    '<linearGradient id="gold" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#f4a62a"/><stop offset="1" stop-color="#ffd17a"/></linearGradient></defs>' +
    '<rect width="1200" height="630" fill="url(#bg)"/>' +
    '<circle cx="1040" cy="100" r="180" fill="#f4a62a" opacity=".12"/>' +
    '<path d="M0 530 360 270l170 135 160-170 510 295v100H0z" fill="#fff" opacity=".055"/>' +
    '<rect x="86" y="72" width="8" height="72" rx="4" fill="url(#gold)"/>' +
    '<text x="120" y="119" fill="#fff" font-family="Arial,sans-serif" font-size="36" font-weight="800" letter-spacing="2">TOPSTORYDESK</text>' +
    '<text x="120" y="170" fill="#f7c66e" font-family="Arial,sans-serif" font-size="19" font-weight="700" letter-spacing="2">' + xmlEscape(strapline) + '</text>' +
    '<rect x="120" y="213" width="960" height="2" fill="#ffffff" opacity=".2"/>' +
    titleMarkup +
    '<rect x="120" y="540" width="960" height="5" rx="2.5" fill="url(#gold)"/>' +
    '<text x="120" y="586" fill="#f8e7cb" font-family="Arial,sans-serif" font-size="17" letter-spacing="2">' + xmlEscape(footer) + '</text>' +
    '<text x="1080" y="586" text-anchor="end" fill="#f8e7cb" font-family="Arial,sans-serif" font-size="16">topstorydesk.tech</text>' +
    '</svg>';

  res.statusCode = 200;
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=600, stale-while-revalidate=3600');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.end(svg);
};
