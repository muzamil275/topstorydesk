const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const migration = fs.readFileSync(path.join(__dirname, '../database/migrations/20261220144158_preserve_daily_news_story_ids_and_related_data_20261220.sql'), 'utf8');
const productionSql = fs.readFileSync(path.join(__dirname, '../database/serialize-news-publishing.sql'), 'utf8');
const classificationSql = fs.readFileSync(path.join(__dirname, '../database/classify-daily-news-sections-20261219.sql'), 'utf8');

test('daily news republishing never deletes news rows or cascades reader data', () => {
  for (const source of [migration, productionSql, classificationSql]) {
    assert.doesNotMatch(source, /DELETE\s+FROM\s+public\.news_posts/i);
    assert.match(source, /SET\s+is_published\s*=\s*false/i);
    assert.match(source, /ON\s+CONFLICT\s*\(id\)\s+DO\s+UPDATE/i);
    assert.match(source, /old\.source_url\s*=\s*x\.source_url/i);
    assert.match(source, /pg_advisory_xact_lock/i);
  }
});

test('the publishing SQL keeps the five-story ranking and bilingual validation', () => {
  assert.match(migration, /jsonb_array_length\(p_rows\)\s*<>\s*5/i);
  assert.match(migration, /x\.daily_rank\s+NOT\s+BETWEEN\s+1\s+AND\s+5/i);
  assert.match(migration, /title_en/);
  assert.match(migration, /title_ur/);
  assert.match(migration, /source_url/);
  assert.match(migration, /image_url/);
  assert.match(classificationSql, /Daily Top 5 headlines must be unique/);
  assert.match(classificationSql, /coalesce\(previous_story\.id,\s*nextval/i);
});
