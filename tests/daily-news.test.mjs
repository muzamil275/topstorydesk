import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRssItems, parseTrendItems, parseModelJson } from '../netlify/functions/daily-news-worker.mjs';

test('parses RSS publisher, headline and article image', () => {
  const xml = '<rss><channel><item><title>Pakistan headline</title><link>https://www.dawn.com/news/123</link><description><![CDATA[<p>Brief detail</p><img src="https://img.dawn.com/test.jpg">]]></description><pubDate>Sat, 05 Dec 2026 10:00:00 GMT</pubDate></item></channel></rss>';
  const rows = parseRssItems(xml, 'Dawn');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].title, 'Pakistan headline');
  assert.equal(rows[0].source, 'Dawn');
  assert.equal(rows[0].image, 'https://img.dawn.com/test.jpg');
});
test('parses Google Trends with related publisher story', () => {
  const xml = '<rss><channel><item><title>Pakistan economy</title><ht:approx_traffic>5000+</ht:approx_traffic><ht:picture>https://img.example.com/trend.jpg</ht:picture><ht:news_item><ht:news_item_title>Market report</ht:news_item_title><ht:news_item_url>https://www.dawn.com/news/456</ht:news_item_url><ht:news_item_source>Dawn</ht:news_item_source><ht:news_item_snippet>Markets moved today.</ht:news_item_snippet></ht:news_item></item></channel></rss>';
  const rows = parseTrendItems(xml, 'Pakistan');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].query, 'Pakistan economy');
  assert.equal(rows[0].traffic, '5000+');
  assert.equal(rows[0].news.source, 'Dawn');
  assert.equal(rows[0].image, 'https://img.example.com/trend.jpg');
});
test('parses JSON fenced by Markdown backticks', () => {
  const fence = String.fromCharCode(96).repeat(3);
  assert.deepEqual(parseModelJson(fence + 'json\n{"stories":[1]}\n' + fence), { stories: [1] });
});
test('rejects non-HTTPS RSS source URLs', () => {
  const xml = '<rss><channel><item><title>Unsafe</title><link>http://example.com/story</link><description>Text</description></item></channel></rss>';
  assert.equal(parseRssItems(xml, 'Example').length, 0);
});

test('does not mistake a missing image for the article URL', () => {
  const xml = '<rss><channel><item><title>No image</title><link>https://www.dawn.com/news/789</link><description>Only text</description></item></channel></rss>';
  assert.equal(parseRssItems(xml, 'Dawn')[0].image, '');
});
