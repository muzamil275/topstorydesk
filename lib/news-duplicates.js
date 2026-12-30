'use strict';

/*
 * Shared duplicate-headline matching for scheduled newsroom publication.
 * The thresholds and token normalization mirror the owner newsroom checks.
 */

function normalizedHeadline(value) {
  return String(value || '')
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function headlineTokens(value) {
  return new Set(normalizedHeadline(value).split(' ').filter(word => word.length > 1));
}

function headlineSimilarity(left, right) {
  const leftTokens = headlineTokens(left);
  const rightTokens = headlineTokens(right);
  if (!leftTokens.size || !rightTokens.size) return 0;

  let shared = 0;
  for (const token of leftTokens) {
    if (rightTokens.has(token)) shared += 1;
  }

  return (2 * shared) / (leftTokens.size + rightTokens.size);
}

function canonicalSource(value) {
  try {
    const url = new URL(String(value || ''));
    url.hash = '';
    url.search = '';
    return url.toString().replace(/\/$/, '').toLowerCase();
  } catch {
    return '';
  }
}

function findDuplicateStory(candidate, existingRows) {
  const candidateSource = canonicalSource(candidate.source_url);

  for (const row of existingRows || []) {
    if (candidate.id && String(row.id) === String(candidate.id)) continue;

    const englishScore = headlineSimilarity(candidate.title_en, row.title_en);
    const urduScore = headlineSimilarity(candidate.title_ur, row.title_ur);
    const sameSource = candidateSource && candidateSource === canonicalSource(row.source_url);

    if (
      englishScore >= 0.84 ||
      urduScore >= 0.84 ||
      (sameSource && Math.max(englishScore, urduScore) >= 0.45)
    ) {
      return {
        id: row.id,
        publishedOn: row.published_on,
        titleEn: row.title_en,
        titleUr: row.title_ur,
        similarity: Number(Math.max(englishScore, urduScore).toFixed(3))
      };
    }
  }

  return null;
}

module.exports = {
  normalizedHeadline,
  headlineTokens,
  headlineSimilarity,
  canonicalSource,
  findDuplicateStory
};
