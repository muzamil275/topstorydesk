const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const migrationPath = path.join(
  root,
  'database/migrations/20261220135546_secure_view_tracking_and_newsletter_delivery_privileges_20261220.sql'
);

function readSecurityMigration() {
  return fs.readFileSync(migrationPath, 'utf8');
}

test('server-only view recording revokes execution from public browser roles', () => {
  const sql = readSecurityMigration();

  assert.match(
    sql,
    /REVOKE\s+ALL\s+ON\s+FUNCTION\s+public\.record_news_post_view\(bigint,\s*text\)\s+FROM\s+PUBLIC,\s*anon,\s*authenticated/i
  );

  assert.match(
    sql,
    /GRANT\s+EXECUTE\s+ON\s+FUNCTION\s+public\.record_news_post_view\(bigint,\s*text\)\s+TO\s+service_role/i
  );
});

test('newsletter subscriber and delivery tables remain server-role only', () => {
  const sql = readSecurityMigration();

  for (const table of ['newsletter_delivery_log', 'newsletter_subscribers']) {
    assert.match(
      sql,
      new RegExp('REVOKE\\s+ALL\\s+ON\\s+TABLE\\s+public\\.' + table + '\\s+FROM\\s+PUBLIC,\\s*anon,\\s*authenticated', 'i')
    );

    assert.match(
      sql,
      new RegExp('GRANT\\s+SELECT,\\s*INSERT,\\s*UPDATE,\\s*DELETE\\s+ON\\s+TABLE\\s+public\\.' + table + '\\s+TO\\s+service_role', 'i')
    );
  }
});

test('the public Most Read endpoint is explicitly documented as read-only aggregate data', () => {
  const sql = readSecurityMigration();

  assert.match(sql, /public\.get_most_read_news\(text,\s*integer\)/i);
  assert.match(sql, /read-only aggregate/i);
  assert.match(sql, /never visitor identifiers/i);
});


test('language-aware search migration is stored under its applied production version', () => {
  const migrationPath = path.join(
    root,
    'database/migrations/20261220164725_search_news_posts_by_selected_language_20261220.sql'
  );
  const sql = fs.readFileSync(migrationPath, 'utf8');
  assert.match(sql, /WHEN p_language = 'en' THEN to_tsvector/i);
  assert.match(sql, /WHEN p_language = 'ur' THEN to_tsvector/i);
  assert.match(sql, /p_language IN \('all', 'en', 'ur'\)/i);
  assert.match(sql, /p_exact/i);
});


test('Most Read SECURITY DEFINER RPC is executable only by the server role', () => {
  const migrationPath = path.join(
    root,
    'supabase/migrations/20261221174348_restrict_public_most_read_rpc.sql'
  );
  const sql = fs.readFileSync(migrationPath, 'utf8');
  assert.match(sql, /REVOKE EXECUTE ON FUNCTION public\.get_most_read_news\(text, integer\) FROM PUBLIC, anon, authenticated/i);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.get_most_read_news\(text, integer\) TO service_role/i);
});


test('published Urdu headline correction is reproducible and narrowly scoped', () => {
  const migrationPath = path.join(
    root,
    'supabase/migrations/20261221174843_correct_urdu_headline_1541.sql'
  );
  const sql = fs.readFileSync(migrationPath, 'utf8');
  assert.match(sql, /UPDATE public\.news_posts/i);
  assert.match(sql, /WHERE id = 1541/i);
  assert.match(sql, /is_published = true/i);
  assert.match(sql, /भारतीय/);
  assert.match(sql, /بھارتی سرحدی فورسز کے ہاتھوں پاکستانی شہری کی ہلاکت نے کشیدگی بڑھا دی/);
});


test('the historical Google Trends Urdu headline correction is tracked and narrowly scoped', () => {
  const migration = fs.readFileSync(
    path.join(
      __dirname,
      '..',
      'supabase',
      'migrations',
      '20261222170400_correct_popular_news_urdu_headline_20261222.sql'
    ),
    'utf8'
  );

  assert.match(migration, /UPDATE public\.popular_news/);
  assert.match(migration, /trend_date = DATE '2026-12-17'/);
  assert.match(migration, /country = 'India'/);
  assert.match(migration, /google_query = 'ipl 2027 auction 2027'/);
  assert.match(migration, /MI''s Pathirana bet backed/);
  assert.match(migration, /ممبئی انڈینز کا متھیشا پتھیرانا پر داؤ مضبوط ہو گیا/);
  assert.match(migration, /ممبئی انڈینز کی پथिرانا پر شرط کی حمایت/);
});
