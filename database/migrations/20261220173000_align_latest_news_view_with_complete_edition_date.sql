CREATE OR REPLACE VIEW public.news_latest
WITH (security_invoker = true)
AS
WITH complete_editions AS (
  SELECT n.published_on
  FROM public.news_posts AS n
  WHERE n.is_published = true
  GROUP BY n.published_on
  HAVING count(DISTINCT n.daily_rank)
    FILTER (WHERE n.daily_rank BETWEEN 1 AND 5) = 5
)
SELECT
  n.id,
  n.category,
  n.title_en,
  n.title_ur,
  n.excerpt_en,
  n.excerpt_ur,
  n.published_on,
  n.daily_rank,
  n.is_published,
  n.published_by,
  n.created_at,
  n.image_url,
  n.source_name,
  n.source_url,
  n.updated_at,
  n.section
FROM public.news_posts AS n
WHERE n.is_published = true
  AND n.published_on = (SELECT max(published_on) FROM complete_editions)
  AND n.daily_rank BETWEEN 1 AND 5
ORDER BY n.daily_rank
LIMIT 5;
