const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const readSqlFiles = directory => fs.readdirSync(path.join(root, directory))
  .filter(file => file.endsWith('.sql'))
  .sort();

test('tracked migration inventory matches the documented production counts', () => {
  const databaseMigrations = readSqlFiles('database/migrations');
  const cliMigrations = readSqlFiles('supabase/migrations');
  const readme = fs.readFileSync(path.join(root, 'README FIRST BEFORE DOING ANY WORK.md'), 'utf8');

  assert.equal(databaseMigrations.length, 13);
  assert.equal(cliMigrations.length, 6);
  assert.equal(databaseMigrations.length + cliMigrations.length, 19);
  assert.ok(databaseMigrations.some(file => file.startsWith('20261222160255_')));
  assert.ok(databaseMigrations.some(file => file.startsWith('20261222160613_')));
  assert.ok(cliMigrations.some(file => file.startsWith('20261221174348_')));
  assert.ok(cliMigrations.some(file => file.startsWith('20261221174843_')));
  assert.ok(cliMigrations.some(file => file.startsWith('20261222170400_')));

  assert.match(readme, /59 applied migration versions/);
  assert.match(readme, /13 SQL migration files/);
  assert.match(readme, /six Supabase CLI migration files/);
  assert.match(readme, /19 files total/);
  assert.match(readme, /Some historical migration SQL bodies are not tracked here/);
  assert.match(readme, /20261222160548/);
});

test('tracked migration files use unique fourteen-digit version prefixes', () => {
  const files = [
    ...readSqlFiles('database/migrations'),
    ...readSqlFiles('supabase/migrations')
  ];
  const versions = files.map(file => file.slice(0, 14));

  assert.ok(versions.every(version => /^\d{14}$/.test(version)));
  assert.equal(new Set(versions).size, versions.length);
});
