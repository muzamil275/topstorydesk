'use strict';

function normalizeStoryHeadline(story) {
  return String(story?.title_en || story?.title_ur || '')
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

function storyEditionKey(story) {
  const headline = normalizeStoryHeadline(story);
  if (!headline) return String(story?.id || '');
  return String(story?.published_on || '') + '|' + headline;
}

function dedupeStoriesByEditionHeadline(stories) {
  if (!Array.isArray(stories)) return stories;
  const seen = new Set();
  return stories.filter(story => {
    const key = storyEditionKey(story);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

module.exports = {
  dedupeStoriesByEditionHeadline,
  normalizeStoryHeadline,
  storyEditionKey
};
