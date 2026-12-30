-- Prevent scheduled newsroom releases from republishing near-duplicate headlines.
-- The matching thresholds mirror the owner newsroom's bilingual duplicate check.

CREATE OR REPLACE FUNCTION private.news_headline_similarity(
  p_left_headline text,
  p_right_headline text
)
RETURNS numeric
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path TO ''
AS $function$
  WITH left_tokens AS (
    SELECT DISTINCT words.token
    FROM pg_catalog.regexp_split_to_table(
      pg_catalog.lower(pg_catalog.normalize(COALESCE(p_left_headline, ''), 'NFKC')),
      '[^[:alnum:]]+'
    ) AS words(token)
    WHERE pg_catalog.char_length(words.token) > 1
  ),
  right_tokens AS (
    SELECT DISTINCT words.token
    FROM pg_catalog.regexp_split_to_table(
      pg_catalog.lower(pg_catalog.normalize(COALESCE(p_right_headline, ''), 'NFKC')),
      '[^[:alnum:]]+'
    ) AS words(token)
    WHERE pg_catalog.char_length(words.token) > 1
  ),
  token_counts AS (
    SELECT
      (SELECT count(*)::numeric FROM left_tokens) AS left_count,
      (SELECT count(*)::numeric FROM right_tokens) AS right_count,
      (
        SELECT count(*)::numeric
        FROM left_tokens AS left_word
        INNER JOIN right_tokens AS right_word USING (token)
      ) AS shared_count
  )
  SELECT CASE
    WHEN left_count + right_count = 0 THEN 0::numeric
    ELSE (2::numeric * shared_count) / (left_count + right_count)
  END
  FROM token_counts;
$function$;

REVOKE ALL ON FUNCTION private.news_headline_similarity(text, text)
  FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.publish_due_newsroom_stories()
RETURNS jsonb
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
DECLARE
  v_story record;
  v_rank integer;
  v_updated integer;
  v_checked integer := 0;
  v_published integer := 0;
  v_failed integer := 0;
  v_duplicate_blocked integer := 0;
  v_duplicate boolean := false;
  v_now timestamptz := now();
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('topstorydesk-publish-due-newsroom-stories')
  );

  FOR v_story IN
    SELECT
      post.id,
      post.published_on,
      post.daily_rank,
      post.title_en,
      post.title_ur,
      post.source_url
    FROM public.news_posts AS post
    WHERE post.workflow_status = 'review'
      AND post.is_published = false
      AND post.scheduled_publish_at IS NOT NULL
      AND post.scheduled_publish_at <= v_now
    ORDER BY post.scheduled_publish_at ASC, post.id ASC
    LIMIT 100
    FOR UPDATE SKIP LOCKED
  LOOP
    v_checked := v_checked + 1;
    v_rank := NULL;
    v_duplicate := false;

    SELECT EXISTS (
      SELECT 1
      FROM public.news_posts AS existing
      WHERE existing.is_published = true
        AND existing.id <> v_story.id
        AND existing.published_on >= v_story.published_on - 7
        AND (
          private.news_headline_similarity(v_story.title_en, existing.title_en) >= 0.84
          OR private.news_headline_similarity(v_story.title_ur, existing.title_ur) >= 0.84
          OR (
            NULLIF(
              pg_catalog.lower(
                pg_catalog.regexp_replace(
                  pg_catalog.regexp_replace(COALESCE(v_story.source_url, ''), '[?#].*$', ''),
                  '/+$',
                  ''
                )
              ),
              ''
            ) IS NOT NULL
            AND
            pg_catalog.lower(
              pg_catalog.regexp_replace(
                pg_catalog.regexp_replace(COALESCE(v_story.source_url, ''), '[?#].*$', ''),
                '/+$',
                ''
              )
            ) =
            pg_catalog.lower(
              pg_catalog.regexp_replace(
                pg_catalog.regexp_replace(COALESCE(existing.source_url, ''), '[?#].*$', ''),
                '/+$',
                ''
              )
            )
            AND GREATEST(
              private.news_headline_similarity(v_story.title_en, existing.title_en),
              private.news_headline_similarity(v_story.title_ur, existing.title_ur)
            ) >= 0.45
          )
        )
    )
    INTO v_duplicate;

    IF v_duplicate THEN
      UPDATE public.news_posts
      SET
        scheduled_publish_at = NULL,
        updated_at = v_now
      WHERE id = v_story.id
        AND workflow_status = 'review'
        AND is_published = false
        AND scheduled_publish_at <= v_now;

      GET DIAGNOSTICS v_updated = ROW_COUNT;

      IF v_updated = 1 THEN
        v_failed := v_failed + 1;
        v_duplicate_blocked := v_duplicate_blocked + 1;
      END IF;

      CONTINUE;
    END IF;

    SELECT available_rank
    INTO v_rank
    FROM pg_catalog.generate_series(6, 26) AS available_rank
    WHERE NOT EXISTS (
      SELECT 1
      FROM public.news_posts AS existing
      WHERE existing.is_published = true
        AND existing.published_on = v_story.published_on
        AND existing.daily_rank = available_rank
        AND existing.id <> v_story.id
    )
    ORDER BY
      (available_rank = v_story.daily_rank) DESC,
      available_rank DESC
    LIMIT 1;

    IF v_rank IS NULL THEN
      v_failed := v_failed + 1;
      CONTINUE;
    END IF;

    UPDATE public.news_posts
    SET
      is_published = true,
      workflow_status = 'published',
      scheduled_publish_at = NULL,
      daily_rank = v_rank,
      updated_at = v_now
    WHERE id = v_story.id
      AND workflow_status = 'review'
      AND is_published = false
      AND scheduled_publish_at <= v_now;

    GET DIAGNOSTICS v_updated = ROW_COUNT;

    IF v_updated = 1 THEN
      v_published := v_published + 1;
    END IF;
  END LOOP;

  RETURN pg_catalog.jsonb_build_object(
    'checked', v_checked,
    'published', v_published,
    'failed', v_failed,
    'duplicate_blocked', v_duplicate_blocked,
    'checked_at', v_now
  );
END;
$function$;
