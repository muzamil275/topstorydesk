ALTER TABLE public.news_posts
  ADD COLUMN IF NOT EXISTS workflow_status text NOT NULL DEFAULT 'published',
  ADD COLUMN IF NOT EXISTS scheduled_publish_at timestamptz,
  ADD COLUMN IF NOT EXISTS image_alt_en text,
  ADD COLUMN IF NOT EXISTS image_alt_ur text;

UPDATE public.news_posts
SET workflow_status = CASE WHEN is_published THEN 'published' ELSE 'draft' END
WHERE workflow_status IS NULL
   OR workflow_status NOT IN ('draft', 'review', 'published')
   OR (is_published = true AND workflow_status <> 'published')
   OR (is_published = false AND workflow_status = 'published');

ALTER TABLE public.news_posts DROP CONSTRAINT IF EXISTS news_posts_workflow_status_check;
ALTER TABLE public.news_posts
  ADD CONSTRAINT news_posts_workflow_status_check
  CHECK (workflow_status IN ('draft', 'review', 'published'));

CREATE INDEX IF NOT EXISTS news_posts_scheduled_release_idx
  ON public.news_posts (scheduled_publish_at, id)
  WHERE workflow_status = 'review' AND scheduled_publish_at IS NOT NULL;

DROP POLICY IF EXISTS "owner reads all news including drafts" ON public.news_posts;
CREATE POLICY "owner reads all news including drafts"
  ON public.news_posts FOR SELECT TO authenticated
  USING (lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'muzamil.275pk@gmail.com');

UPDATE public.news_posts
SET image_alt_en = coalesce(nullif(btrim(image_alt_en), ''), nullif(btrim(title_en), '')),
    image_alt_ur = coalesce(nullif(btrim(image_alt_ur), ''), nullif(btrim(title_ur), ''))
WHERE image_url IS NOT NULL
  AND (nullif(btrim(image_alt_en), '') IS NULL OR nullif(btrim(image_alt_ur), '') IS NULL);

CREATE OR REPLACE FUNCTION public.fill_news_post_image_alt()
RETURNS trigger LANGUAGE plpgsql SET search_path = ''
AS $function$
BEGIN
  IF NEW.image_url IS NOT NULL THEN
    NEW.image_alt_en := coalesce(nullif(btrim(NEW.image_alt_en), ''), nullif(btrim(NEW.title_en), ''));
    NEW.image_alt_ur := coalesce(nullif(btrim(NEW.image_alt_ur), ''), nullif(btrim(NEW.title_ur), ''));
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS news_posts_fill_image_alt ON public.news_posts;
CREATE TRIGGER news_posts_fill_image_alt
BEFORE INSERT OR UPDATE OF image_url, title_en, title_ur, image_alt_en, image_alt_ur
ON public.news_posts FOR EACH ROW EXECUTE FUNCTION public.fill_news_post_image_alt();

CREATE TABLE IF NOT EXISTS public.news_post_revisions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  post_id bigint NOT NULL REFERENCES public.news_posts(id) ON DELETE CASCADE,
  previous_title_en text,
  previous_title_ur text,
  previous_excerpt_en text,
  previous_excerpt_ur text,
  change_note_en text NOT NULL DEFAULT 'Story updated.',
  change_note_ur text NOT NULL DEFAULT 'خبر میں ترمیم کی گئی۔',
  changed_at timestamptz NOT NULL DEFAULT now(),
  changed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);
ALTER TABLE public.news_post_revisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.news_post_revisions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.news_post_revisions TO anon, authenticated;
GRANT INSERT ON public.news_post_revisions TO authenticated;

DROP POLICY IF EXISTS "public reads published story revisions" ON public.news_post_revisions;
CREATE POLICY "public reads published story revisions" ON public.news_post_revisions
  FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.news_posts AS post WHERE post.id = news_post_revisions.post_id AND post.is_published = true));

DROP POLICY IF EXISTS "owner reads all story revisions" ON public.news_post_revisions;
CREATE POLICY "owner reads all story revisions" ON public.news_post_revisions
  FOR SELECT TO authenticated
  USING (lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'muzamil.275pk@gmail.com');

DROP POLICY IF EXISTS "owner inserts story revisions" ON public.news_post_revisions;
CREATE POLICY "owner inserts story revisions" ON public.news_post_revisions
  FOR INSERT TO authenticated
  WITH CHECK (lower(coalesce((select auth.jwt()) ->> 'email', '')) = 'muzamil.275pk@gmail.com'
    AND (changed_by IS NULL OR changed_by = (select auth.uid())));

CREATE INDEX IF NOT EXISTS news_post_revisions_story_changed_idx ON public.news_post_revisions (post_id, changed_at DESC);
GRANT USAGE, SELECT ON SEQUENCE public.news_post_revisions_id_seq TO authenticated;

CREATE TABLE IF NOT EXISTS public.news_reader_analytics (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  post_id bigint NOT NULL REFERENCES public.news_posts(id) ON DELETE CASCADE,
  visitor_hash text NOT NULL CHECK (visitor_hash ~ '^[a-f0-9]{64}$'),
  language text NOT NULL CHECK (language IN ('en', 'ur')),
  section text NOT NULL,
  viewed_at timestamptz NOT NULL DEFAULT now(),
  bucket_start timestamptz NOT NULL DEFAULT date_bin(interval '30 minutes', now(), timestamptz '2000-01-01 00:00:00+00'),
  UNIQUE (post_id, visitor_hash, language, bucket_start)
);
ALTER TABLE public.news_reader_analytics ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.news_reader_analytics FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.news_reader_analytics TO service_role;

CREATE OR REPLACE FUNCTION public.record_news_post_analytics(p_post_id bigint, p_visitor_hash text, p_language text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE selected_section text; inserted_count integer;
BEGIN
  IF p_post_id IS NULL OR p_visitor_hash IS NULL OR p_visitor_hash !~ '^[a-f0-9]{64}$' OR p_language NOT IN ('en', 'ur') THEN
    RAISE EXCEPTION 'Invalid analytics parameters' USING ERRCODE = '22023';
  END IF;
  SELECT section INTO selected_section FROM public.news_posts WHERE id = p_post_id AND is_published = true;
  IF selected_section IS NULL THEN RETURN false; END IF;
  INSERT INTO public.news_reader_analytics(post_id, visitor_hash, language, section, viewed_at)
  VALUES (p_post_id, p_visitor_hash, p_language, selected_section, now())
  ON CONFLICT (post_id, visitor_hash, language, bucket_start) DO NOTHING;
  GET DIAGNOSTICS inserted_count = ROW_COUNT;
  RETURN inserted_count = 1;
END;
$function$;
REVOKE ALL ON FUNCTION public.record_news_post_analytics(bigint, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_news_post_analytics(bigint, text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.get_reader_analytics(p_days integer DEFAULT 7)
RETURNS TABLE(language text, section text, total_views bigint, unique_readers bigint)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $function$
  SELECT analytics.language, analytics.section, count(*)::bigint, count(DISTINCT analytics.visitor_hash)::bigint
  FROM public.news_reader_analytics AS analytics
  WHERE analytics.viewed_at >= now() - make_interval(days => greatest(1, least(coalesce(p_days, 7), 90)))
  GROUP BY analytics.language, analytics.section
  ORDER BY analytics.language, count(*) DESC, analytics.section;
$function$;
REVOKE ALL ON FUNCTION public.get_reader_analytics(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_reader_analytics(integer) TO service_role;

CREATE TABLE IF NOT EXISTS public.news_source_checks (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  post_id bigint REFERENCES public.news_posts(id) ON DELETE SET NULL,
  source_url text NOT NULL,
  status_code integer,
  is_reachable boolean NOT NULL,
  checked_at timestamptz NOT NULL DEFAULT now(),
  error_summary text
);
ALTER TABLE public.news_source_checks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.news_source_checks FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.news_source_checks TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.news_source_checks_id_seq TO service_role;
CREATE INDEX IF NOT EXISTS news_source_checks_checked_idx ON public.news_source_checks (checked_at DESC);
CREATE INDEX IF NOT EXISTS news_source_checks_post_checked_idx ON public.news_source_checks (post_id, checked_at DESC);

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA private TO service_role;

CREATE TABLE IF NOT EXISTS private.form_rate_limit_buckets (
  bucket_key text PRIMARY KEY,
  window_started_at timestamptz NOT NULL,
  request_count integer NOT NULL CHECK (request_count > 0),
  expires_at timestamptz NOT NULL
);
REVOKE ALL ON private.form_rate_limit_buckets FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON private.form_rate_limit_buckets TO service_role;

CREATE OR REPLACE FUNCTION public.consume_form_rate_limit(p_bucket_key text, p_limit integer, p_window_seconds integer)
RETURNS TABLE(allowed boolean, retry_after integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  current_time timestamptz := clock_timestamp();
  window_length interval;
  saved_count integer;
  saved_expiry timestamptz;
BEGIN
  IF p_bucket_key IS NULL OR length(p_bucket_key) < 8 OR length(p_bucket_key) > 180
    OR p_limit < 1 OR p_limit > 1000 OR p_window_seconds < 1 OR p_window_seconds > 604800 THEN
    RAISE EXCEPTION 'Invalid rate limit parameters' USING ERRCODE = '22023';
  END IF;
  window_length := make_interval(secs => p_window_seconds);
  INSERT INTO private.form_rate_limit_buckets AS current_bucket(bucket_key, window_started_at, request_count, expires_at)
  VALUES (p_bucket_key, current_time, 1, current_time + window_length)
  ON CONFLICT (bucket_key) DO UPDATE SET
    window_started_at = CASE WHEN current_bucket.window_started_at <= current_time - window_length THEN current_time ELSE current_bucket.window_started_at END,
    request_count = CASE WHEN current_bucket.window_started_at <= current_time - window_length THEN 1 ELSE current_bucket.request_count + 1 END,
    expires_at = CASE WHEN current_bucket.window_started_at <= current_time - window_length THEN current_time + window_length ELSE current_bucket.expires_at END
  RETURNING request_count, expires_at INTO saved_count, saved_expiry;
  IF random() < 0.02 THEN
    DELETE FROM private.form_rate_limit_buckets WHERE expires_at < current_time;
  END IF;
  RETURN QUERY SELECT saved_count <= p_limit, greatest(1, ceil(extract(epoch FROM (saved_expiry - current_time)))::integer);
END;
$function$;
REVOKE ALL ON FUNCTION public.consume_form_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_form_rate_limit(text, integer, integer) TO service_role;
