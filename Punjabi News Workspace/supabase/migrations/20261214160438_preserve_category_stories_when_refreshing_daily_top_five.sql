-- Keep the Vercel daily Top 5 publisher from deleting same-day category stories.
-- The daily Top 5 occupies ranks 1-5; category feeds use ranks above 5.
CREATE OR REPLACE FUNCTION private.publish_daily_news(p_secret text, p_rows jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Karachi')::date;
BEGIN
  IF p_secret IS NULL OR NOT EXISTS (
    SELECT 1 FROM private.popular_news_auth
    WHERE id = true AND md5(p_secret) IN (secret_hash, vercel_secret_hash)
  ) THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  IF jsonb_typeof(p_rows) <> 'array' OR jsonb_array_length(p_rows) <> 5 THEN
    RAISE EXCEPTION 'Exactly five news stories are required';
  END IF;
  IF (SELECT count(DISTINCT x.daily_rank)
      FROM jsonb_to_recordset(p_rows) AS x(daily_rank integer)) <> 5 THEN
    RAISE EXCEPTION 'Daily ranks must be unique';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_to_recordset(p_rows) AS x(
      category text, title_en text, title_ur text, excerpt_en text,
      excerpt_ur text, source_name text, source_url text,
      image_url text, daily_rank integer
    )
    WHERE x.daily_rank NOT BETWEEN 1 AND 5
       OR coalesce(x.category, '') = '' OR coalesce(x.title_en, '') = ''
       OR coalesce(x.title_ur, '') = '' OR coalesce(x.excerpt_en, '') = ''
       OR coalesce(x.excerpt_ur, '') = '' OR coalesce(x.source_name, '') = ''
       OR coalesce(x.source_url, '') NOT LIKE 'https://%'
       OR coalesce(x.image_url, '') NOT LIKE 'https://%'
  ) THEN RAISE EXCEPTION 'A daily news story failed validation'; END IF;
  IF (SELECT count(DISTINCT x.source_url)
      FROM jsonb_to_recordset(p_rows) AS x(source_url text)) <> 5 THEN
    RAISE EXCEPTION 'Source URLs must be unique';
  END IF;
  DELETE FROM public.news_posts
  WHERE published_on = v_today AND daily_rank BETWEEN 1 AND 5;
  INSERT INTO public.news_posts (
    id, category, title_en, title_ur, excerpt_en, excerpt_ur,
    image_url, source_name, source_url, published_on, daily_rank,
    is_published, created_at, updated_at
  )
  SELECT nextval('public.news_posts_id_seq'), x.category, x.title_en, x.title_ur,
    x.excerpt_en, x.excerpt_ur, x.image_url, x.source_name, x.source_url,
    v_today, x.daily_rank, true, now(), now()
  FROM jsonb_to_recordset(p_rows) AS x(
    category text, title_en text, title_ur text, excerpt_en text,
    excerpt_ur text, image_url text, source_name text,
    source_url text, daily_rank integer
  ) ORDER BY x.daily_rank;
  RETURN 5;
END;
$function$;
REVOKE ALL ON FUNCTION private.publish_daily_news(text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.publish_daily_news(text, jsonb) TO anon, authenticated;
CREATE OR REPLACE FUNCTION public.publish_daily_news(p_secret text, p_rows jsonb)
RETURNS integer LANGUAGE sql SECURITY INVOKER
SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$ SELECT private.publish_daily_news(p_secret, p_rows); $function$;
GRANT EXECUTE ON FUNCTION public.publish_daily_news(text, jsonb) TO anon, authenticated;
