CREATE OR REPLACE FUNCTION public.get_most_read_news(
  p_period text DEFAULT '7d',
  p_limit integer DEFAULT 5
)
RETURNS TABLE(
  post_id bigint,
  category text,
  section text,
  title_en text,
  title_ur text,
  excerpt_en text,
  excerpt_ur text,
  image_url text,
  published_on date,
  view_count bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF p_period NOT IN ('24h', '7d', 'all') THEN
    RAISE EXCEPTION 'Invalid period. Use 24h, 7d, or all.' USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  WITH ranked_stories AS (
    SELECT
      np.id,
      np.category,
      np.section,
      np.title_en,
      np.title_ur,
      np.excerpt_en,
      np.excerpt_ur,
      np.image_url,
      np.published_on,
      np.daily_rank,
      count(v.id)::bigint AS story_views,
      row_number() OVER (
        PARTITION BY
          np.published_on,
          lower(regexp_replace(
            coalesce(nullif(btrim(np.title_en), ''), 'story-' || np.id::text),
            '[^[:alnum:]]',
            '',
            'g'
          ))
        ORDER BY count(v.id) DESC, np.daily_rank ASC NULLS LAST, np.id DESC
      ) AS headline_copy_rank
    FROM public.news_posts AS np
    JOIN public.news_post_views AS v ON v.post_id = np.id
    WHERE np.is_published = true
      AND (
        p_period = 'all'
        OR (p_period = '24h' AND v.viewed_at >= now() - interval '24 hours')
        OR (p_period = '7d' AND v.viewed_at >= now() - interval '7 days')
      )
    GROUP BY
      np.id, np.category, np.section, np.title_en, np.title_ur,
      np.excerpt_en, np.excerpt_ur, np.image_url, np.published_on, np.daily_rank
    HAVING count(v.id) >= 2
  )
  SELECT
    ranked_stories.id,
    ranked_stories.category,
    ranked_stories.section,
    ranked_stories.title_en,
    ranked_stories.title_ur,
    ranked_stories.excerpt_en,
    ranked_stories.excerpt_ur,
    ranked_stories.image_url,
    ranked_stories.published_on,
    ranked_stories.story_views
  FROM ranked_stories
  WHERE ranked_stories.headline_copy_rank = 1
  ORDER BY ranked_stories.story_views DESC, ranked_stories.published_on DESC, ranked_stories.id DESC
  LIMIT greatest(1, least(coalesce(p_limit, 5), 20));
END;
$function$;
