const test = require('node:test');
const assert = require('node:assert/strict');
const {
  dedupeStoriesByEditionHeadline,
  normalizeStoryHeadline,
  storyEditionKey
} = require('../lib/story-dedupe');

test('headline normalization is Unicode-aware and ignores punctuation and case', () => {
  assert.equal(normalizeStoryHeadline({ title_en: '  Pakistan: ECONOMY! ' }), 'pakistaneconomy');
  assert.equal(normalizeStoryHeadline({ title_ur: 'پاکستان کی خبریں' }), 'پاکستانکیخبریں');
});

test('duplicate headlines are removed only within the same publication date', () => {
  const rows = [
    { id: 1, published_on: '2026-12-20', title_en: 'Pakistan Economy Update' },
    { id: 2, published_on: '2026-12-20', title_en: 'PAKISTAN - ECONOMY UPDATE!' },
    { id: 3, published_on: '2026-12-19', title_en: 'Pakistan Economy Update' }
  ];
  assert.deepEqual(dedupeStoriesByEditionHeadline(rows).map(row => row.id), [1, 3]);
});

test('stories without a headline use their story ID as the deduplication key', () => {
  const rows = [{ id: 1 }, { id: 1 }, { id: 2 }];
  assert.deepEqual(dedupeStoriesByEditionHeadline(rows).map(row => row.id), [1, 2]);
  assert.equal(storyEditionKey({ id: 9 }), '9');
});

test('non-array database responses are preserved for the API layer to reject', () => {
  const malformed = { message: 'unexpected response' };
  assert.equal(dedupeStoriesByEditionHeadline(malformed), malformed);
});
