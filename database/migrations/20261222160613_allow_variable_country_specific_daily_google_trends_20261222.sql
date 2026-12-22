CREATE OR REPLACE FUNCTION private.publish_popular_news(p_secret text, p_rows jsonb)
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
    pg_catalog.hashtext('topstorydesk:popular-news:' || v_today::text)::bigint
  );

  IF p_secret IS NULL OR NOT EXISTS (
    SELECT 1 FROM private.popular_news_auth
    WHERE id = true AND md5(p_secret) IN (secret_hash, vercel_secret_hash)
  ) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF jsonb_typeof(p_rows) <> 'array' THEN
    RAISE EXCEPTION 'Popular news rows must be a JSON array';
  END IF;

  v_count := jsonb_array_length(p_rows);
  IF v_count > 10 THEN
    RAISE EXCEPTION 'At most ten daily trend stories are allowed';
  END IF;

  IF (
    SELECT count(DISTINCT x.trend_key)
    FROM jsonb_to_recordset(p_rows) AS x(trend_key text)
  ) <> v_count
  OR (
    SELECT count(DISTINCT (x.country, x.daily_rank))
    FROM jsonb_to_recordset(p_rows) AS x(country text, daily_rank integer)
  ) <> v_count THEN
    RAISE EXCEPTION 'Trend keys and country-specific ranks must be unique';
  END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_to_recordset(p_rows) AS x(country text)
    GROUP BY x.country HAVING count(*) > 5
  ) THEN
    RAISE EXCEPTION 'Each country can have at most five trends';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_to_recordset(p_rows) AS x(
      trend_date date, trend_key text, country text, google_query text,
      category text, title_en text, title_ur text, excerpt_en text,
      excerpt_ur text, source_name text, source_url text, daily_rank integer,
      image_url text
    )
    WHERE x.trend_date <> v_today
       OR coalesce(x.trend_key, '') = ''
       OR coalesce(x.country, '') NOT IN ('Pakistan', 'India')
       OR coalesce(x.google_query, '') = ''
       OR coalesce(x.title_en, '') = ''
       OR coalesce(x.title_ur, '') = ''
       OR coalesce(x.excerpt_en, '') = ''
       OR coalesce(x.excerpt_ur, '') = ''
       OR coalesce(x.source_name, '') = ''
       OR coalesce(x.source_url, '') NOT LIKE 'https://%'
       OR (x.image_url IS NOT NULL AND x.image_url NOT LIKE 'https://%')
       OR x.daily_rank NOT BETWEEN 1 AND 5
  ) THEN
    RAISE EXCEPTION 'A Google Trends story failed validation';
  END IF;

  INSERT INTO public.popular_news (
    trend_date, trend_key, country, google_query, approx_traffic, category,
    title_en, title_ur, excerpt_en, excerpt_ur, source_name, source_url,
    image_url, daily_rank, is_published, updated_at
  )
  SELECT
    x.trend_date, x.trend_key, x.country, x.google_query, x.approx_traffic,
    x.category, x.title_en, x.title_ur, x.excerpt_en, x.excerpt_ur,
    x.source_name, x.source_url, x.image_url, x.daily_rank, true, now()
  FROM jsonb_to_recordset(p_rows) AS x(
    trend_date date, trend_key text, country text, google_query text,
    approx_traffic text, category text, title_en text, title_ur text,
    excerpt_en text, excerpt_ur text, source_name text, source_url text,
    image_url text, daily_rank integer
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
  SET is_published = false, updated_at = now()
  WHERE trend_date = v_today
    AND is_published = true
    AND trend_key NOT IN (
      SELECT x.trend_key FROM jsonb_to_recordset(p_rows) AS x(trend_key text)
    );

  RETURN v_count;
END;
$function$;

REVOKE ALL ON FUNCTION private.publish_popular_news(text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.publish_popular_news(text, jsonb) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.publish_popular_news(p_secret text, p_rows jsonb)
RETURNS integer
LANGUAGE sql
SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
  SELECT private.publish_popular_news(p_secret, p_rows);
$function$;

GRANT EXECUTE ON FUNCTION public.publish_popular_news(text, jsonb) TO anon, authenticated;
