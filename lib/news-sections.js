'use strict';

const VALID_NEWS_SECTIONS = new Set([
  'pakistan',
  'world',
  'business',
  'economy',
  'technology',
  'sports',
  'explainers',
  'factcheck'
]);

function normalizeCategory(value) {
  return String(value || '')
    .normalize('NFKC')
    .trim()
    .toLocaleLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[\u2010-\u2015]/g, '-')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function validNewsSection(value) {
  const section = typeof value === 'string' ? value.trim().toLocaleLowerCase() : '';
  return VALID_NEWS_SECTIONS.has(section) ? section : null;
}

function sectionForCategory(value) {
  const category = normalizeCategory(value);
  if (!category) return null;

  if (/\b(fact ?check|misinformation|false claim|verification)\b/.test(category)) return 'factcheck';
  if (/\b(explainer|explainers)\b/.test(category)) return 'explainers';
  if (/\b(cricket|football|tennis|hockey|squash|athletics|sports?|formula one|mixed martial arts)\b/.test(category)) return 'sports';
  if (/\b(technology|tech|science|artificial intelligence|cybersecurity|cybercrime|telecom|telecommunications|digital|internet|5g|fintech)\b/.test(category)) return 'technology';
  if (/\b(economy|economic|inflation|finance|financial|taxation|tax|energy|fuel|petroleum|oil market|currency|monetary policy|power sector)\b/.test(category)) return 'economy';
  if (/\b(business|industry|trade|banking|investment|markets?|corporate|agriculture|shipping|aviation|automotive|employment|insurance|small business|smes?)\b/.test(category)) return 'business';
  if (/\b(world|international|global|middle east|foreign affairs|foreign office|diplomacy|diplomatic|regional|culture|migration|conflict|ukraine|yemen|lebanon|afghanistan)\b/.test(category)) return 'world';

  return 'pakistan';
}

module.exports = {
  VALID_NEWS_SECTIONS,
  normalizeCategory,
  sectionForCategory,
  validNewsSection
};
