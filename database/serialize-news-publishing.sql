-- Production definitions for serialized daily and popular-news publishing.
-- These definitions match the Supabase migration serialize_news_publishing.

CREATE OR REPLACE FUNCTION private.publish_daily_news(p_secret text, p_rows jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
DECLARE v_today date := (now() AT TIME ZONE 'Asia/Karachi')::date;
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('topstorydesk:daily-news:' || v_today::text)::bigint);
  IF p_secret IS NULL OR NOT EXISTS (SELECT 1 FROM private.popular_news_auth WHERE id=true AND md5(p_secret) IN (secret_hash,vercel_secret_hash)) THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  IF jsonb_typeof(p_rows)<>'array' OR jsonb_array_length(p_rows)<>5 THEN RAISE EXCEPTION 'Exactly five news stories are required'; END IF;
  IF (SELECT count(DISTINCT x.daily_rank) FROM jsonb_to_recordset(p_rows) AS x(daily_rank integer))<>5 THEN RAISE EXCEPTION 'Daily ranks must be unique'; END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_to_recordset(p_rows) AS x(section text,category text,title_en text,title_ur text,excerpt_en text,excerpt_ur text,source_name text,source_url text,image_url text,daily_rank integer)
    WHERE coalesce(x.section,'') NOT IN ('pakistan','world','business','economy','technology','sports','explainers','factcheck')
      OR coalesce(x.category,'')='' OR coalesce(x.title_en,'')='' OR coalesce(x.title_ur,'')=''
      OR coalesce(x.excerpt_en,'')='' OR coalesce(x.excerpt_ur,'')='' OR coalesce(x.source_name,'')=''
      OR coalesce(x.source_url,'') NOT LIKE 'https://%' OR coalesce(x.image_url,'') NOT LIKE 'https://%'
      OR x.daily_rank NOT BETWEEN 1 AND 5
  ) THEN RAISE EXCEPTION 'A daily news story failed validation'; END IF;
  IF (SELECT count(DISTINCT x.source_url) FROM jsonb_to_recordset(p_rows) AS x(source_url text))<>5 THEN RAISE EXCEPTION 'Source URLs must be unique'; END IF;
  IF (
    SELECT count(DISTINCT lower(regexp_replace(btrim(x.title_en),'[^[:alnum:]]','','g')))
    FROM jsonb_to_recordset(p_rows) AS x(title_en text)
  ) <> 5 THEN
    RAISE EXCEPTION 'Daily Top 5 headlines must be unique';
  END IF;

  UPDATE public.news_posts SET is_published=false,updated_at=now()
  WHERE published_on=v_today AND daily_rank BETWEEN 1 AND 5 AND is_published=true;

  INSERT INTO public.news_posts (id,section,category,title_en,title_ur,excerpt_en,excerpt_ur,image_url,source_name,source_url,published_on,daily_rank,is_published,created_at,updated_at)
  SELECT coalesce(previous_story.id,nextval('public.news_posts_id_seq')),x.section,x.category,x.title_en,x.title_ur,x.excerpt_en,x.excerpt_ur,x.image_url,x.source_name,x.source_url,v_today,x.daily_rank,true,coalesce(previous_story.created_at,now()),now()
  FROM jsonb_to_recordset(p_rows) AS x(section text,category text,title_en text,title_ur text,excerpt_en text,excerpt_ur text,image_url text,source_name text,source_url text,daily_rank integer)
  LEFT JOIN LATERAL (
    SELECT old.id,old.created_at FROM public.news_posts AS old
    WHERE old.published_on=v_today AND old.daily_rank BETWEEN 1 AND 5 AND old.source_url=x.source_url
      AND lower(regexp_replace(coalesce(nullif(btrim(old.title_en),''),'story-'||old.id::text),'[^[:alnum:]]','','g'))
          = lower(regexp_replace(btrim(x.title_en),'[^[:alnum:]]','','g'))
    ORDER BY old.updated_at DESC NULLS LAST,old.id DESC LIMIT 1
  ) AS previous_story ON true
  ORDER BY x.daily_rank
  ON CONFLICT (id) DO UPDATE SET
    section=excluded.section,category=excluded.category,title_en=excluded.title_en,title_ur=excluded.title_ur,
    excerpt_en=excluded.excerpt_en,excerpt_ur=excluded.excerpt_ur,image_url=excluded.image_url,
    source_name=excluded.source_name,source_url=excluded.source_url,published_on=excluded.published_on,
    daily_rank=excluded.daily_rank,is_published=true,updated_at=now();
  RETURN 5;
END;
$function$;


CREATE OR REPLACE FUNCTION private.publish_popular_news(p_secret text, p_rows jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Karachi')::date;
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('topstorydesk:popular-news:' || v_today::text)::bigint
  );

  IF p_secret IS NULL OR NOT EXISTS (
    SELECT 1
    FROM private.popular_news_auth
    WHERE id = true
      AND md5(p_secret) IN (secret_hash, vercel_secret_hash)
  ) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF jsonb_typeof(p_rows) <> 'array' OR jsonb_array_length(p_rows) <> 5 THEN
    RAISE EXCEPTION 'Exactly five stories are required';
  END IF;

  IF (
    SELECT count(DISTINCT x.trend_key)
    FROM jsonb_to_recordset(p_rows) AS x(trend_key text)
  ) <> 5
  OR (
    SELECT count(DISTINCT x.daily_rank)
    FROM jsonb_to_recordset(p_rows) AS x(daily_rank integer)
  ) <> 5 THEN
    RAISE EXCEPTION 'Trend keys and ranks must be unique';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_to_recordset(p_rows) AS x(
      trend_date date,
      trend_key text,
      country text,
      google_query text,
      category text,
      title_en text,
      title_ur text,
      excerpt_en text,
      excerpt_ur text,
      source_name text,
      source_url text,
      daily_rank integer
    )
    WHERE x.trend_date <> v_today
       OR x.trend_key IS NULL
       OR x.trend_key = ''
       OR x.country NOT IN ('Pakistan', 'India')
       OR x.google_query IS NULL
       OR x.google_query = ''
       OR x.title_en IS NULL
       OR x.title_en = ''
       OR x.title_ur IS NULL
       OR x.title_ur = ''
       OR x.excerpt_en IS NULL
       OR x.excerpt_en = ''
       OR x.excerpt_ur IS NULL
       OR x.excerpt_ur = ''
       OR x.source_name IS NULL
       OR x.source_name = ''
       OR x.source_url IS NULL
       OR x.source_url NOT LIKE 'https://%'
       OR x.daily_rank NOT BETWEEN 1 AND 5
  ) THEN
    RAISE EXCEPTION 'A story failed validation';
  END IF;

  INSERT INTO public.popular_news (
    trend_date,
    trend_key,
    country,
    google_query,
    approx_traffic,
    category,
    title_en,
    title_ur,
    excerpt_en,
    excerpt_ur,
    source_name,
    source_url,
    image_url,
    daily_rank,
    is_published,
    updated_at
  )
  SELECT
    x.trend_date,
    x.trend_key,
    x.country,
    x.google_query,
    x.approx_traffic,
    x.category,
    x.title_en,
    x.title_ur,
    x.excerpt_en,
    x.excerpt_ur,
    x.source_name,
    x.source_url,
    x.image_url,
    x.daily_rank,
    true,
    now()
  FROM jsonb_to_recordset(p_rows) AS x(
    trend_date date,
    trend_key text,
    country text,
    google_query text,
    approx_traffic text,
    category text,
    title_en text,
    title_ur text,
    excerpt_en text,
    excerpt_ur text,
    source_name text,
    source_url text,
    image_url text,
    daily_rank integer
  )
  ON CONFLICT (trend_date, trend_key) DO UPDATE SET
    country = excluded.country,
    google_query = excluded.google_query,
    approx_traffic = excluded.approx_traffic,
    category = excluded.category,
    title_en = excluded.title_en,
    title_ur = excluded.title_ur,
    excerpt_en = excluded.excerpt_en,
    excerpt_ur = excluded.excerpt_ur,
    source_name = excluded.source_name,
    source_url = excluded.source_url,
    image_url = excluded.image_url,
    daily_rank = excluded.daily_rank,
    is_published = true,
    updated_at = now();

  UPDATE public.popular_news
  SET is_published = false,
      updated_at = now()
  WHERE trend_date = v_today
    AND is_published = true
    AND trend_key NOT IN (
      SELECT x.trend_key
      FROM jsonb_to_recordset(p_rows) AS x(trend_key text)
    );

  RETURN 5;
END;
$function$

