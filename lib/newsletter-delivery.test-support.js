'use strict';

function makeEdition(date) {
  return Array.from({ length: 5 }, (_, index) => ({
    id: String(index + 1),
    category: 'Pakistan',
    section: 'pakistan',
    title_en: 'Verified headline ' + (index + 1),
    title_ur: 'تصدیق شدہ سرخی ' + (index + 1),
    excerpt_en: 'A concise factual summary for story ' + (index + 1) + '.',
    excerpt_ur: 'خبر ' + (index + 1) + ' کا مختصر خلاصہ۔',
    source_name: 'Dawn',
    source_url: 'https://www.dawn.com/news/' + (index + 1),
    published_on: date,
    daily_rank: index + 1
  }));
}

module.exports = { makeEdition };
