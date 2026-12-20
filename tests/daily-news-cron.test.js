const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const cron = fs.readFileSync(path.join(__dirname, '..', 'api', 'daily-news-cron.mjs'), 'utf8');

test('Gemini Flash-Lite request avoids unsupported temperature overrides', () => {
  assert.doesNotMatch(cron, /temperature\s*:/);
  assert.match(cron, /responseMimeType:\s*'application\/json'/);
  assert.match(cron, /responseSchema:\s*schema/);
});
