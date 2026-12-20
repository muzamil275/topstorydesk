-- Require five distinct headlines in a daily lead edition and keep the
-- Latest News view aligned with the latest complete, duplicate-free edition.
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
    WHERE old.published_on=v_today AND old.daily_rank BETWEEN 1 AND 5
      AND old.source_url=x.source_url
      AND lower(regexp_replace(coalesce(nullif(btrim(old.title_en),''),'story-'||old.id::text),'[^[:alnum:]]','','g'))
          = lower(regexp_replace(btrim(x.title_en),'[^[:alnum:]]','','g'))
    ORDER BY old.updated_at DESC NULLS LAST,old.id DESC LIMIT 1
  ) previous_story ON true
  ORDER BY x.daily_rank
  ON CONFLICT (id) DO UPDATE SET section=excluded.section,category=excluded.category,title_en=excluded.title_en,title_ur=excluded.title_ur,
    excerpt_en=excluded.excerpt_en,excerpt_ur=excluded.excerpt_ur,image_url=excluded.image_url,source_name=excluded.source_name,
    source_url=excluded.source_url,published_on=excluded.published_on,daily_rank=excluded.daily_rank,is_published=true,updated_at=now();
  RETURN 5;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_latest_complete_news_date()
RETURNS TABLE(published_on date)
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
  SELECT n.published_on
  FROM public.news_posts AS n
  WHERE n.is_published = true
  GROUP BY n.published_on
  HAVING count(DISTINCT n.daily_rank)
      FILTER (WHERE n.daily_rank BETWEEN 1 AND 5) = 5
     AND count(DISTINCT lower(regexp_replace(
       coalesce(nullif(btrim(n.title_en), ''), 'story-' || n.id::text),
       '[^[:alnum:]]',
       '',
       'g'
     )))
      FILTER (WHERE n.daily_rank BETWEEN 1 AND 5) = 5
  ORDER BY n.published_on DESC
  LIMIT 1;
$function$;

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
     AND count(DISTINCT lower(regexp_replace(
       coalesce(nullif(btrim(n.title_en), ''), 'story-' || n.id::text),
       '[^[:alnum:]]',
       '',
       'g'
     )))
      FILTER (WHERE n.daily_rank BETWEEN 1 AND 5) = 5
)
SELECT
  a.id,a.category,a.title_en,a.title_ur,a.excerpt_en,a.excerpt_ur,
  a.published_on,a.daily_rank,a.is_published,a.published_by,a.created_at,
  a.image_url,a.source_name,a.source_url,a.updated_at,a.section
FROM public.news_archive AS a
WHERE a.published_on = (SELECT max(published_on) FROM complete_editions)
  AND a.daily_rank BETWEEN 1 AND 5
ORDER BY a.daily_rank
LIMIT 5;