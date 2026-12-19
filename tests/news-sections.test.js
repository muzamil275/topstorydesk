const test = require('node:test');
const assert = require('node:assert/strict');
const { VALID_NEWS_SECTIONS, normalizeCategory, sectionForCategory, validNewsSection } = require('../lib/news-sections');

test('news section validation accepts only the eight deployed feed sections', () => {
  assert.deepEqual([...VALID_NEWS_SECTIONS], [
    'pakistan', 'world', 'business', 'economy', 'technology', 'sports', 'explainers', 'factcheck'
  ]);
  assert.equal(validNewsSection('WORLD'), 'world');
  assert.equal(validNewsSection('factcheck'), 'factcheck');
  assert.equal(validNewsSection('local'), null);
  assert.equal(validNewsSection(null), null);
});

test('category mapping routes clear international and topical categories away from the Pakistan feed', () => {
  assert.equal(sectionForCategory('World'), 'world');
  assert.equal(sectionForCategory('Middle East'), 'world');
  assert.equal(sectionForCategory('Culture'), 'world');
  assert.equal(sectionForCategory('Foreign Affairs'), 'world');
  assert.equal(sectionForCategory('Sports'), 'sports');
  assert.equal(sectionForCategory('Cricket'), 'sports');
  assert.equal(sectionForCategory('Business'), 'business');
  assert.equal(sectionForCategory('Economy'), 'economy');
  assert.equal(sectionForCategory('Technology'), 'technology');
  assert.equal(sectionForCategory('Explainer'), 'explainers');
  assert.equal(sectionForCategory('Fact Check'), 'factcheck');
  assert.equal(sectionForCategory('National'), 'pakistan');
});

test('category normalization handles punctuation, ampersands and Urdu text safely', () => {
  assert.equal(normalizeCategory('  Science & Technology  '), 'science and technology');
  assert.equal(normalizeCategory('Middle-East'), 'middle east');
  assert.equal(normalizeCategory('پاکستان'), 'پاکستان');
  assert.equal(sectionForCategory(''), null);
});
