-- Correct the published Urdu headline that contained a Devanagari word and a misspelling.
UPDATE public.news_posts
SET title_ur = 'بھارتی سرحدی فورسز کے ہاتھوں پاکستانی شہری کی ہلاکت نے کشیدگی بڑھا دی', updated_at = now()
WHERE id = 1541
  AND is_published = true
  AND title_ur = 'भारतीय سرحदी فورسز کے ہاتھوں پاکستانی شہری کی ہلاکگی نے کشیدگی بڑھا دی';
