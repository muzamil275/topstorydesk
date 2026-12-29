-- Publish due Review stories independently of the daily Top 5 cron.
-- This function is SECURITY INVOKER. The pg_cron job is owned by the database
-- migration role, and the function is not executable by public API roles.

BEGIN;

CREATE OR REPLACE FUNCTION public.publish_due_newsroom_stories()
RETURNS jsonb
LANGUAGE plpgsql
SET search_path = ''
AS $function$
DECLARE
  v_story record;
  v_rank integer;
  v_updated integer;
  v_checked integer := 0;
  v_published integer := 0;
  v_failed integer := 0;
  v_now timestamptz := now();
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('topstorydesk-publish-due-newsroom-stories')
  );

  FOR v_story IN
    SELECT post.id, post.published_on, post.daily_rank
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
    'checked_at', v_now
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.publish_due_newsroom_stories() FROM PUBLIC, anon, authenticated, service_role;

DO $schedule$
DECLARE
  existing_job_id bigint;
BEGIN
  SELECT jobid
  INTO existing_job_id
  FROM cron.job
  WHERE jobname = 'topstorydesk-publish-due-newsroom-stories'
  LIMIT 1;

  IF existing_job_id IS NOT NULL THEN
    PERFORM cron.unschedule(existing_job_id);
  END IF;

  PERFORM cron.schedule(
    'topstorydesk-publish-due-newsroom-stories',
    '*/5 * * * *',
    'SELECT public.publish_due_newsroom_stories();'
  );
END;
$schedule$;

COMMIT;
