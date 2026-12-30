-- Restore single-view stories to the rolling 24-hour Most Read list.
CREATE OR REPLACE FUNCTION public.get_most_read_news(
  p_period text DEFAULT '7d'::text,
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
    RAISE EXCEPTION 'Invalid period. Use 24h, 7d, or all.'
      USING ERRCODE = '22023';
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
      np.id,
      np.category,
      np.section,
      np.title_en,
      np.title_ur,
      np.excerpt_en,
      np.excerpt_ur,
      np.image_url,
      np.published_on,
      np.daily_rank
    HAVING count(v.id) >= 1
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
  ORDER BY
    ranked_stories.story_views DESC,
    ranked_stories.published_on DESC,
    ranked_stories.id DESC
  LIMIT greatest(1, least(coalesce(p_limit, 5), 20));
END;
$function$;

-- This SECURITY INVOKER function is called only by the authenticated owner API
-- through the server-side service_role key. It does not expose reader records
-- to anon or authenticated clients.
CREATE OR REPLACE FUNCTION public.get_owner_reader_analytics(
  p_limit integer DEFAULT 200
)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
  WITH overall AS (
    SELECT
      count(*)::bigint AS total_views,
      count(DISTINCT visitor_hash)::bigint AS unique_visitors,
      count(*) FILTER (
        WHERE viewed_at >= now() - interval '24 hours'
      )::bigint AS views_24h,
      count(DISTINCT visitor_hash) FILTER (
        WHERE viewed_at >= now() - interval '24 hours'
      )::bigint AS visitors_24h,
      count(*) FILTER (
        WHERE viewed_at >= now() - interval '7 days'
      )::bigint AS views_7d,
      count(DISTINCT visitor_hash) FILTER (
        WHERE viewed_at >= now() - interval '7 days'
      )::bigint AS visitors_7d,
      count(DISTINCT post_id)::bigint AS stories_with_views,
      max(viewed_at) AS latest_view_at
    FROM public.news_post_views
  ),
  per_story AS (
    SELECT
      np.id,
      np.title_en,
      np.title_ur,
      np.category,
      np.section,
      np.published_on,
      count(v.id)::bigint AS total_views,
      count(DISTINCT v.visitor_hash)::bigint AS unique_visitors,
      count(v.id) FILTER (
        WHERE v.viewed_at >= now() - interval '24 hours'
      )::bigint AS views_24h,
      count(DISTINCT v.visitor_hash) FILTER (
        WHERE v.viewed_at >= now() - interval '24 hours'
      )::bigint AS visitors_24h,
      count(v.id) FILTER (
        WHERE v.viewed_at >= now() - interval '7 days'
      )::bigint AS views_7d,
      count(DISTINCT v.visitor_hash) FILTER (
        WHERE v.viewed_at >= now() - interval '7 days'
      )::bigint AS visitors_7d,
      max(v.viewed_at) AS last_viewed_at
    FROM public.news_posts AS np
    LEFT JOIN public.news_post_views AS v ON v.post_id = np.id
    WHERE np.is_published = true
    GROUP BY
      np.id,
      np.title_en,
      np.title_ur,
      np.category,
      np.section,
      np.published_on
  ),
  ranked_stories AS (
    SELECT *
    FROM per_story
    WHERE total_views > 0
    ORDER BY
      total_views DESC,
      views_24h DESC,
      published_on DESC,
      id DESC
    LIMIT greatest(1, least(coalesce(p_limit, 200), 500))
  ),
  story_payload AS (
    SELECT
      coalesce(
        jsonb_agg(
          jsonb_build_object(
            'id', id,
            'title_en', title_en,
            'title_ur', title_ur,
            'category', category,
            'section', section,
            'published_on', published_on,
            'total_views', total_views,
            'unique_visitors', unique_visitors,
            'views_24h', views_24h,
            'visitors_24h', visitors_24h,
            'views_7d', views_7d,
            'visitors_7d', visitors_7d,
            'last_viewed_at', last_viewed_at
          )
          ORDER BY
            total_views DESC,
            views_24h DESC,
            published_on DESC,
            id DESC
        ),
        '[]'::jsonb
      ) AS stories
    FROM ranked_stories
  )
  SELECT jsonb_build_object(
    'generated_at', now(),
    'totals', jsonb_build_object(
      'total_views', overall.total_views,
      'unique_visitors', overall.unique_visitors,
      'views_24h', overall.views_24h,
      'visitors_24h', overall.visitors_24h,
      'views_7d', overall.views_7d,
      'visitors_7d', overall.visitors_7d,
      'stories_with_views', overall.stories_with_views,
      'latest_view_at', overall.latest_view_at
    ),
    'stories', story_payload.stories
  )
  FROM overall
  CROSS JOIN story_payload;
$function$;

REVOKE ALL ON FUNCTION public.get_owner_reader_analytics(integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_owner_reader_analytics(integer)
  TO service_role;
