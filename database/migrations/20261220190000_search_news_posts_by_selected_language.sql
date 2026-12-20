CREATE OR REPLACE FUNCTION public.search_news_posts_filtered(
  p_query text,
  p_limit integer DEFAULT 50,
  p_category text DEFAULT NULL::text,
  p_from date DEFAULT NULL::date,
  p_to date DEFAULT NULL::date,
  p_language text DEFAULT 'all'::text,
  p_exact boolean DEFAULT false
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
  daily_rank integer,
  relevance real
)
LANGUAGE sql
STABLE
SET search_path TO 'pg_catalog', 'public'
AS $function$
  WITH search_input AS (
    SELECT websearch_to_tsquery('simple', btrim(p_query)) AS terms
  )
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
    ts_rank(language_search.document, search_input.terms)::real
  FROM public.news_posts AS np
  CROSS JOIN search_input
  CROSS JOIN LATERAL (
    SELECT CASE
      WHEN p_language = 'en' THEN to_tsvector(
        'simple',
        concat_ws(' ', np.title_en, np.excerpt_en, np.category, np.section)
      )
      WHEN p_language = 'ur' THEN to_tsvector(
        'simple',
        concat_ws(' ', np.title_ur, np.excerpt_ur)
      )
      ELSE np.search_vector
    END AS document
  ) AS language_search
  WHERE np.is_published = true
    AND p_query IS NOT NULL
    AND length(btrim(p_query)) BETWEEN 1 AND 120
    AND p_language IN ('all', 'en', 'ur')
    AND language_search.document @@ search_input.terms
    AND (p_category IS NULL OR lower(np.section) = lower(p_category) OR lower(np.category) = lower(p_category))
    AND (p_from IS NULL OR np.published_on >= p_from)
    AND (p_to IS NULL OR np.published_on <= p_to)
    AND (
      p_language = 'all'
      OR (p_language = 'en' AND nullif(btrim(np.title_en), '') IS NOT NULL)
      OR (p_language = 'ur' AND nullif(btrim(np.title_ur), '') IS NOT NULL)
    )
    AND (
      NOT coalesce(p_exact, false)
      OR strpos(
        lower(
          CASE
            WHEN p_language = 'en' THEN concat_ws(' ', np.title_en, np.excerpt_en)
            WHEN p_language = 'ur' THEN concat_ws(' ', np.title_ur, np.excerpt_ur)
            ELSE concat_ws(' ', np.title_en, np.title_ur, np.excerpt_en, np.excerpt_ur)
          END
        ),
        lower(btrim(p_query))
      ) > 0
    )
  ORDER BY ts_rank(language_search.document, search_input.terms) DESC,
           np.published_on DESC, np.daily_rank ASC, np.id DESC
  LIMIT greatest(1, least(coalesce(p_limit, 50), 100));
$function$;
