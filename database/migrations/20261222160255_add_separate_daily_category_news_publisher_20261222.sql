CREATE OR REPLACE FUNCTION private.publish_category_news(p_secret text, p_rows jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Karachi')::date;
  v_count integer;
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('topstorydesk:category-news:' || v_today::text)::bigint
  );

  IF p_secret IS NULL OR NOT EXISTS (
    SELECT 1
    FROM private.popular_news_auth
    WHERE id = true
      AND md5(p_secret) IN (secret_hash, vercel_secret_hash)
  ) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF jsonb_typeof(p_rows) <> 'array' THEN
    RAISE EXCEPTION 'Category stories must be a JSON array';
  END IF;

  v_count := jsonb_array_length(p_rows);
  IF v_count < 8 OR v_count > 20 THEN
    RAISE EXCEPTION 'Between eight and twenty category stories are required';
  END IF;

  IF (
    SELECT count(DISTINCT x.daily_rank)
    FROM jsonb_to_recordset(p_rows) AS x(daily_rank integer)
  ) <> v_count THEN
    RAISE EXCEPTION 'Category ranks must be unique';
  END IF;

  IF (
    SELECT count(DISTINCT x.source_url)
    FROM jsonb_to_recordset(p_rows) AS x(source_url text)
  ) <> v_count THEN
    RAISE EXCEPTION 'Category source URLs must be unique';
  END IF;

  IF (
    SELECT count(DISTINCT x.section)
    FROM jsonb_to_recordset(p_rows) AS x(section text)
  ) <> 8 THEN
    RAISE EXCEPTION 'Every one of the eight news sections must be represented';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_to_recordset(p_rows) AS x(
      section text, category text, title_en text, title_ur text,
      excerpt_en text, excerpt_ur text, image_url text,
      source_name text, source_url text, daily_rank integer
    )
    WHERE coalesce(x.section, '') NOT IN (
        'pakistan','world','business','economy','technology','sports','explainers','factcheck'
      )
      OR coalesce(x.category, '') = ''
      OR coalesce(x.title_en, '') = ''
      OR coalesce(x.title_ur, '') = ''
      OR coalesce(x.excerpt_en, '') = ''
      OR coalesce(x.excerpt_ur, '') = ''
      OR coalesce(x.source_name, '') = ''
      OR coalesce(x.source_url, '') NOT LIKE 'https://%'
      OR coalesce(x.image_url, '') NOT LIKE 'https://%'
      OR x.daily_rank NOT BETWEEN 6 AND 25
  ) THEN
    RAISE EXCEPTION 'A category story failed validation';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_to_recordset(p_rows) AS x(section text, title_en text)
    GROUP BY x.section, lower(regexp_replace(btrim(x.title_en), '[^[:alnum:]]', '', 'g'))
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Duplicate category headlines are not allowed';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_to_recordset(p_rows) AS x(source_url text, title_en text)
    JOIN public.news_posts AS lead
      ON lead.published_on = v_today
     AND lead.is_published = true
     AND lead.daily_rank BETWEEN 1 AND 5
     AND (
       lead.source_url = x.source_url
       OR lower(regexp_replace(btrim(lead.title_en), '[^[:alnum:]]', '', 'g'))
          = lower(regexp_replace(btrim(x.title_en), '[^[:alnum:]]', '', 'g'))
     )
  ) THEN
    RAISE EXCEPTION 'Category stories must not duplicate a lead story';
  END IF;

  UPDATE public.news_posts
  SET is_published = false, updated_at = now()
  WHERE published_on = v_today
    AND daily_rank BETWEEN 6 AND 25
    AND is_published = true;

  INSERT INTO public.news_posts (
    id, section, category, title_en, title_ur, excerpt_en, excerpt_ur,
    image_url, source_name, source_url, published_on, daily_rank,
    is_published, created_at, updated_at
  )
  SELECT
    coalesce(previous_story.id, nextval('public.news_posts_id_seq')),
    x.section, x.category, x.title_en, x.title_ur, x.excerpt_en, x.excerpt_ur,
    x.image_url, x.source_name, x.source_url, v_today, x.daily_rank,
    true, coalesce(previous_story.created_at, now()), now()
  FROM jsonb_to_recordset(p_rows) AS x(
    section text, category text, title_en text, title_ur text,
    excerpt_en text, excerpt_ur text, image_url text, source_name text,
    source_url text, daily_rank integer
  )
  LEFT JOIN LATERAL (
    SELECT old.id, old.created_at
    FROM public.news_posts AS old
    WHERE old.published_on = v_today
      AND old.daily_rank BETWEEN 6 AND 25
      AND old.source_url = x.source_url
      AND lower(regexp_replace(btrim(old.title_en), '[^[:alnum:]]', '', 'g'))
          = lower(regexp_replace(btrim(x.title_en), '[^[:alnum:]]', '', 'g'))
    ORDER BY old.updated_at DESC NULLS LAST, old.id DESC
    LIMIT 1
  ) AS previous_story ON true
  ORDER BY x.daily_rank
  ON CONFLICT (id) DO UPDATE SET
    section = excluded.section,
    category = excluded.category,
    title_en = excluded.title_en,
    title_ur = excluded.title_ur,
    excerpt_en = excluded.excerpt_en,
    excerpt_ur = excluded.excerpt_ur,
    image_url = excluded.image_url,
    source_name = excluded.source_name,
    source_url = excluded.source_url,
    published_on = excluded.published_on,
    daily_rank = excluded.daily_rank,
    is_published = true,
    updated_at = now();

  RETURN v_count;
END;
$function$;

REVOKE ALL ON FUNCTION private.publish_category_news(text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.publish_category_news(text, jsonb) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.publish_category_news(p_secret text, p_rows jsonb)
RETURNS integer
LANGUAGE sql
SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
  SELECT private.publish_category_news(p_secret, p_rows);
$function$;

GRANT EXECUTE ON FUNCTION public.publish_category_news(text, jsonb) TO anon, authenticated;
