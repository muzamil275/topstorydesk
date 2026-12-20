const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const migrationPath = path.join(__dirname, '../database/migrations/20261220143221_restore_full_news_archive_and_dedupe_section_feeds_20261220.sql');
const migration = fs.readFileSync(migrationPath, 'utf8');
const categoryTabs = fs.readFileSync(path.join(__dirname, '../news-category-tabs.js'), 'utf8');

test('news archive includes the full published history and keeps one same-day copy per headline', () => {
  assert.match(migration, /CREATE OR REPLACE VIEW public\.news_archive/i);
  assert.match(migration, /row_number\(\) OVER/i);
  assert.match(migration, /PARTITION BY n\.published_on/i);
  assert.match(migration, /story_copy_rank = 1/i);
  assert.match(migration, /WHERE n\.is_published = true/i);
});

test('all category views exclude the daily Top 5 by story identity and normalized headline', () => {
  for (const section of ['pakistan', 'world', 'business', 'economy', 'technology', 'sports', 'explainers', 'factcheck']) {
    assert.match(migration, new RegExp('CREATE OR REPLACE VIEW public\\.news_' + section + '\\b', 'i'));
  }
  assert.match(migration, /NOT EXISTS/i);
  assert.match(migration, /lead\.id = n\.id/i);
  assert.match(migration, /lead\.normalized_title = lower\(regexp_replace/i);
  assert.match(migration, /PARTITION BY published_on, normalized_title/i);
  assert.doesNotMatch(migration, /daily_rank\s*>\s*5/i);
});

test('the news distribution migration preserves stored rows and changes only views', () => {
  assert.doesNotMatch(migration, /\b(?:DELETE FROM|TRUNCATE|INSERT INTO|UPDATE public\.news_posts)\b/i);
  assert.match(migration, /security_invoker = true/i);
});

test('date search is available on the archive tab and the API applies the selected date', () => {
  assert.match(categoryTabs, /section!=='latest'\?''\s*:\s*'none'/);
  assert.match(categoryTabs, /Search this section by date/);
  const api = fs.readFileSync(path.join(__dirname, '../api/news.js'), 'utf8');
  assert.match(api, /if \(editionDate\) editionFilter \+= '&published_on=eq\.'/);
});
