BEGIN;

-- The archive is the complete published history, not a second copy of only the daily lead five.
-- Keep one canonical row for repeated same-day headlines without deleting stored news.
CREATE OR REPLACE VIEW public.news_archive WITH (security_invoker = true) AS
WITH ranked_archive AS (
  SELECT
    n.id,
    n.category,
    n.title_en,
    n.title_ur,
    n.excerpt_en,
    n.excerpt_ur,
    n.published_on,
    n.daily_rank,
    n.is_published,
    n.published_by,
    n.created_at,
    n.image_url,
    n.source_name,
    n.source_url,
    n.updated_at,
    n.section,
    row_number() OVER (
      PARTITION BY n.published_on,
        lower(regexp_replace(coalesce(nullif(btrim(n.title_en), ''), 'story-' || n.id::text), '[^[:alnum:]]', '', 'g'))
      ORDER BY
        CASE WHEN n.daily_rank BETWEEN 1 AND 5 THEN 0 ELSE 1 END,
        n.daily_rank ASC NULLS LAST,
        n.id ASC
    ) AS story_copy_rank
  FROM public.news_posts AS n
  WHERE n.is_published = true
)
SELECT id, category, title_en, title_ur, excerpt_en, excerpt_ur, published_on, daily_rank, is_published, published_by, created_at, image_url, source_name, source_url, updated_at, section
FROM ranked_archive
WHERE story_copy_rank = 1
ORDER BY published_on DESC, daily_rank ASC NULLS LAST, id DESC;

-- pakistan includes every published story except the exact daily lead five
-- and exact same-day headline duplicates of those lead stories.
CREATE OR REPLACE VIEW public.news_pakistan WITH (security_invoker = true) AS
WITH latest_top_five AS (
  SELECT
    lead.id,
    lead.published_on,
    lower(regexp_replace(coalesce(nullif(btrim(lead.title_en), ''), 'story-' || lead.id::text), '[^[:alnum:]]', '', 'g')) AS normalized_title
  FROM public.news_posts AS lead
  WHERE lead.is_published = true
    AND lead.daily_rank BETWEEN 1 AND 5
    AND lead.id IN (
      SELECT selected.id
      FROM public.news_posts AS selected
      WHERE selected.is_published = true
        AND selected.published_on = lead.published_on
        AND selected.daily_rank BETWEEN 1 AND 5
      ORDER BY selected.daily_rank ASC, selected.id ASC
      LIMIT 5
    )
),
eligible_stories AS (
  SELECT
    n.id,
    n.category,
    n.title_en,
    n.title_ur,
    n.excerpt_en,
    n.excerpt_ur,
    n.published_on,
    n.daily_rank,
    n.is_published,
    n.published_by,
    n.created_at,
    n.image_url,
    n.source_name,
    n.source_url,
    n.updated_at,
    n.section,
    lower(regexp_replace(coalesce(nullif(btrim(n.title_en), ''), 'story-' || n.id::text), '[^[:alnum:]]', '', 'g')) AS normalized_title
  FROM public.news_posts AS n
  WHERE n.is_published = true
    AND NOT EXISTS (
      SELECT 1
      FROM latest_top_five AS lead
      WHERE lead.published_on = n.published_on
        AND (
          lead.id = n.id
          OR lead.normalized_title = lower(regexp_replace(coalesce(nullif(btrim(n.title_en), ''), 'story-' || n.id::text), '[^[:alnum:]]', '', 'g'))
        )
    )
),
deduplicated_stories AS (
  SELECT
    eligible_stories.*,
    row_number() OVER (
      PARTITION BY published_on, normalized_title
      ORDER BY daily_rank ASC NULLS LAST, id ASC
    ) AS story_copy_rank
  FROM eligible_stories
)
SELECT id, category, title_en, title_ur, excerpt_en, excerpt_ur, published_on, daily_rank, is_published, published_by, created_at, image_url, source_name, source_url, updated_at, section
FROM deduplicated_stories
WHERE section = 'pakistan'
  AND story_copy_rank = 1
ORDER BY published_on DESC, daily_rank ASC NULLS LAST, id DESC;

-- world includes every published story except the exact daily lead five
-- and exact same-day headline duplicates of those lead stories.
CREATE OR REPLACE VIEW public.news_world WITH (security_invoker = true) AS
WITH latest_top_five AS (
  SELECT
    lead.id,
    lead.published_on,
    lower(regexp_replace(coalesce(nullif(btrim(lead.title_en), ''), 'story-' || lead.id::text), '[^[:alnum:]]', '', 'g')) AS normalized_title
  FROM public.news_posts AS lead
  WHERE lead.is_published = true
    AND lead.daily_rank BETWEEN 1 AND 5
    AND lead.id IN (
      SELECT selected.id
      FROM public.news_posts AS selected
      WHERE selected.is_published = true
        AND selected.published_on = lead.published_on
        AND selected.daily_rank BETWEEN 1 AND 5
      ORDER BY selected.daily_rank ASC, selected.id ASC
      LIMIT 5
    )
),
eligible_stories AS (
  SELECT
    n.id,
    n.category,
    n.title_en,
    n.title_ur,
    n.excerpt_en,
    n.excerpt_ur,
    n.published_on,
    n.daily_rank,
    n.is_published,
    n.published_by,
    n.created_at,
    n.image_url,
    n.source_name,
    n.source_url,
    n.updated_at,
    n.section,
    lower(regexp_replace(coalesce(nullif(btrim(n.title_en), ''), 'story-' || n.id::text), '[^[:alnum:]]', '', 'g')) AS normalized_title
  FROM public.news_posts AS n
  WHERE n.is_published = true
    AND NOT EXISTS (
      SELECT 1
      FROM latest_top_five AS lead
      WHERE lead.published_on = n.published_on
        AND (
          lead.id = n.id
          OR lead.normalized_title = lower(regexp_replace(coalesce(nullif(btrim(n.title_en), ''), 'story-' || n.id::text), '[^[:alnum:]]', '', 'g'))
        )
    )
),
deduplicated_stories AS (
  SELECT
    eligible_stories.*,
    row_number() OVER (
      PARTITION BY published_on, normalized_title
      ORDER BY daily_rank ASC NULLS LAST, id ASC
    ) AS story_copy_rank
  FROM eligible_stories
)
SELECT id, category, title_en, title_ur, excerpt_en, excerpt_ur, published_on, daily_rank, is_published, published_by, created_at, image_url, source_name, source_url, updated_at, section
FROM deduplicated_stories
WHERE section = 'world'
  AND story_copy_rank = 1
ORDER BY published_on DESC, daily_rank ASC NULLS LAST, id DESC;

-- business includes every published story except the exact daily lead five
-- and exact same-day headline duplicates of those lead stories.
CREATE OR REPLACE VIEW public.news_business WITH (security_invoker = true) AS
WITH latest_top_five AS (
  SELECT
    lead.id,
    lead.published_on,
    lower(regexp_replace(coalesce(nullif(btrim(lead.title_en), ''), 'story-' || lead.id::text), '[^[:alnum:]]', '', 'g')) AS normalized_title
  FROM public.news_posts AS lead
  WHERE lead.is_published = true
    AND lead.daily_rank BETWEEN 1 AND 5
    AND lead.id IN (
      SELECT selected.id
      FROM public.news_posts AS selected
      WHERE selected.is_published = true
        AND selected.published_on = lead.published_on
        AND selected.daily_rank BETWEEN 1 AND 5
      ORDER BY selected.daily_rank ASC, selected.id ASC
      LIMIT 5
    )
),
eligible_stories AS (
  SELECT
    n.id,
    n.category,
    n.title_en,
    n.title_ur,
    n.excerpt_en,
    n.excerpt_ur,
    n.published_on,
    n.daily_rank,
    n.is_published,
    n.published_by,
    n.created_at,
    n.image_url,
    n.source_name,
    n.source_url,
    n.updated_at,
    n.section,
    lower(regexp_replace(coalesce(nullif(btrim(n.title_en), ''), 'story-' || n.id::text), '[^[:alnum:]]', '', 'g')) AS normalized_title
  FROM public.news_posts AS n
  WHERE n.is_published = true
    AND NOT EXISTS (
      SELECT 1
      FROM latest_top_five AS lead
      WHERE lead.published_on = n.published_on
        AND (
          lead.id = n.id
          OR lead.normalized_title = lower(regexp_replace(coalesce(nullif(btrim(n.title_en), ''), 'story-' || n.id::text), '[^[:alnum:]]', '', 'g'))
        )
    )
),
deduplicated_stories AS (
  SELECT
    eligible_stories.*,
    row_number() OVER (
      PARTITION BY published_on, normalized_title
      ORDER BY daily_rank ASC NULLS LAST, id ASC
    ) AS story_copy_rank
  FROM eligible_stories
)
SELECT id, category, title_en, title_ur, excerpt_en, excerpt_ur, published_on, daily_rank, is_published, published_by, created_at, image_url, source_name, source_url, updated_at, section
FROM deduplicated_stories
WHERE section = 'business'
  AND story_copy_rank = 1
ORDER BY published_on DESC, daily_rank ASC NULLS LAST, id DESC;

-- economy includes every published story except the exact daily lead five
-- and exact same-day headline duplicates of those lead stories.
CREATE OR REPLACE VIEW public.news_economy WITH (security_invoker = true) AS
WITH latest_top_five AS (
  SELECT
    lead.id,
    lead.published_on,
    lower(regexp_replace(coalesce(nullif(btrim(lead.title_en), ''), 'story-' || lead.id::text), '[^[:alnum:]]', '', 'g')) AS normalized_title
  FROM public.news_posts AS lead
  WHERE lead.is_published = true
    AND lead.daily_rank BETWEEN 1 AND 5
    AND lead.id IN (
      SELECT selected.id
      FROM public.news_posts AS selected
      WHERE selected.is_published = true
        AND selected.published_on = lead.published_on
        AND selected.daily_rank BETWEEN 1 AND 5
      ORDER BY selected.daily_rank ASC, selected.id ASC
      LIMIT 5
    )
),
eligible_stories AS (
  SELECT
    n.id,
    n.category,
    n.title_en,
    n.title_ur,
    n.excerpt_en,
    n.excerpt_ur,
    n.published_on,
    n.daily_rank,
    n.is_published,
    n.published_by,
    n.created_at,
    n.image_url,
    n.source_name,
    n.source_url,
    n.updated_at,
    n.section,
    lower(regexp_replace(coalesce(nullif(btrim(n.title_en), ''), 'story-' || n.id::text), '[^[:alnum:]]', '', 'g')) AS normalized_title
  FROM public.news_posts AS n
  WHERE n.is_published = true
    AND NOT EXISTS (
      SELECT 1
      FROM latest_top_five AS lead
      WHERE lead.published_on = n.published_on
        AND (
          lead.id = n.id
          OR lead.normalized_title = lower(regexp_replace(coalesce(nullif(btrim(n.title_en), ''), 'story-' || n.id::text), '[^[:alnum:]]', '', 'g'))
        )
    )
),
deduplicated_stories AS (
  SELECT
    eligible_stories.*,
    row_number() OVER (
      PARTITION BY published_on, normalized_title
      ORDER BY daily_rank ASC NULLS LAST, id ASC
    ) AS story_copy_rank
  FROM eligible_stories
)
SELECT id, category, title_en, title_ur, excerpt_en, excerpt_ur, published_on, daily_rank, is_published, published_by, created_at, image_url, source_name, source_url, updated_at, section
FROM deduplicated_stories
WHERE section = 'economy'
  AND story_copy_rank = 1
ORDER BY published_on DESC, daily_rank ASC NULLS LAST, id DESC;

-- technology includes every published story except the exact daily lead five
-- and exact same-day headline duplicates of those lead stories.
CREATE OR REPLACE VIEW public.news_technology WITH (security_invoker = true) AS
WITH latest_top_five AS (
  SELECT
    lead.id,
    lead.published_on,
    lower(regexp_replace(coalesce(nullif(btrim(lead.title_en), ''), 'story-' || lead.id::text), '[^[:alnum:]]', '', 'g')) AS normalized_title
  FROM public.news_posts AS lead
  WHERE lead.is_published = true
    AND lead.daily_rank BETWEEN 1 AND 5
    AND lead.id IN (
      SELECT selected.id
      FROM public.news_posts AS selected
      WHERE selected.is_published = true
        AND selected.published_on = lead.published_on
        AND selected.daily_rank BETWEEN 1 AND 5
      ORDER BY selected.daily_rank ASC, selected.id ASC
      LIMIT 5
    )
),
eligible_stories AS (
  SELECT
    n.id,
    n.category,
    n.title_en,
    n.title_ur,
    n.excerpt_en,
    n.excerpt_ur,
    n.published_on,
    n.daily_rank,
    n.is_published,
    n.published_by,
    n.created_at,
    n.image_url,
    n.source_name,
    n.source_url,
    n.updated_at,
    n.section,
    lower(regexp_replace(coalesce(nullif(btrim(n.title_en), ''), 'story-' || n.id::text), '[^[:alnum:]]', '', 'g')) AS normalized_title
  FROM public.news_posts AS n
  WHERE n.is_published = true
    AND NOT EXISTS (
      SELECT 1
      FROM latest_top_five AS lead
      WHERE lead.published_on = n.published_on
        AND (
          lead.id = n.id
          OR lead.normalized_title = lower(regexp_replace(coalesce(nullif(btrim(n.title_en), ''), 'story-' || n.id::text), '[^[:alnum:]]', '', 'g'))
        )
    )
),
deduplicated_stories AS (
  SELECT
    eligible_stories.*,
    row_number() OVER (
      PARTITION BY published_on, normalized_title
      ORDER BY daily_rank ASC NULLS LAST, id ASC
    ) AS story_copy_rank
  FROM eligible_stories
)
SELECT id, category, title_en, title_ur, excerpt_en, excerpt_ur, published_on, daily_rank, is_published, published_by, created_at, image_url, source_name, source_url, updated_at, section
FROM deduplicated_stories
WHERE section = 'technology'
  AND story_copy_rank = 1
ORDER BY published_on DESC, daily_rank ASC NULLS LAST, id DESC;

-- sports includes every published story except the exact daily lead five
-- and exact same-day headline duplicates of those lead stories.
CREATE OR REPLACE VIEW public.news_sports WITH (security_invoker = true) AS
WITH latest_top_five AS (
  SELECT
    lead.id,
    lead.published_on,
    lower(regexp_replace(coalesce(nullif(btrim(lead.title_en), ''), 'story-' || lead.id::text), '[^[:alnum:]]', '', 'g')) AS normalized_title
  FROM public.news_posts AS lead
  WHERE lead.is_published = true
    AND lead.daily_rank BETWEEN 1 AND 5
    AND lead.id IN (
      SELECT selected.id
      FROM public.news_posts AS selected
      WHERE selected.is_published = true
        AND selected.published_on = lead.published_on
        AND selected.daily_rank BETWEEN 1 AND 5
      ORDER BY selected.daily_rank ASC, selected.id ASC
      LIMIT 5
    )
),
eligible_stories AS (
  SELECT
    n.id,
    n.category,
    n.title_en,
    n.title_ur,
    n.excerpt_en,
    n.excerpt_ur,
    n.published_on,
    n.daily_rank,
    n.is_published,
    n.published_by,
    n.created_at,
    n.image_url,
    n.source_name,
    n.source_url,
    n.updated_at,
    n.section,
    lower(regexp_replace(coalesce(nullif(btrim(n.title_en), ''), 'story-' || n.id::text), '[^[:alnum:]]', '', 'g')) AS normalized_title
  FROM public.news_posts AS n
  WHERE n.is_published = true
    AND NOT EXISTS (
      SELECT 1
      FROM latest_top_five AS lead
      WHERE lead.published_on = n.published_on
        AND (
          lead.id = n.id
          OR lead.normalized_title = lower(regexp_replace(coalesce(nullif(btrim(n.title_en), ''), 'story-' || n.id::text), '[^[:alnum:]]', '', 'g'))
        )
    )
),
deduplicated_stories AS (
  SELECT
    eligible_stories.*,
    row_number() OVER (
      PARTITION BY published_on, normalized_title
      ORDER BY daily_rank ASC NULLS LAST, id ASC
    ) AS story_copy_rank
  FROM eligible_stories
)
SELECT id, category, title_en, title_ur, excerpt_en, excerpt_ur, published_on, daily_rank, is_published, published_by, created_at, image_url, source_name, source_url, updated_at, section
FROM deduplicated_stories
WHERE section = 'sports'
  AND story_copy_rank = 1
ORDER BY published_on DESC, daily_rank ASC NULLS LAST, id DESC;

-- explainers includes every published story except the exact daily lead five
-- and exact same-day headline duplicates of those lead stories.
CREATE OR REPLACE VIEW public.news_explainers WITH (security_invoker = true) AS
WITH latest_top_five AS (
  SELECT
    lead.id,
    lead.published_on,
    lower(regexp_replace(coalesce(nullif(btrim(lead.title_en), ''), 'story-' || lead.id::text), '[^[:alnum:]]', '', 'g')) AS normalized_title
  FROM public.news_posts AS lead
  WHERE lead.is_published = true
    AND lead.daily_rank BETWEEN 1 AND 5
    AND lead.id IN (
      SELECT selected.id
      FROM public.news_posts AS selected
      WHERE selected.is_published = true
        AND selected.published_on = lead.published_on
        AND selected.daily_rank BETWEEN 1 AND 5
      ORDER BY selected.daily_rank ASC, selected.id ASC
      LIMIT 5
    )
),
eligible_stories AS (
  SELECT
    n.id,
    n.category,
    n.title_en,
    n.title_ur,
    n.excerpt_en,
    n.excerpt_ur,
    n.published_on,
    n.daily_rank,
    n.is_published,
    n.published_by,
    n.created_at,
    n.image_url,
    n.source_name,
    n.source_url,
    n.updated_at,
    n.section,
    lower(regexp_replace(coalesce(nullif(btrim(n.title_en), ''), 'story-' || n.id::text), '[^[:alnum:]]', '', 'g')) AS normalized_title
  FROM public.news_posts AS n
  WHERE n.is_published = true
    AND NOT EXISTS (
      SELECT 1
      FROM latest_top_five AS lead
      WHERE lead.published_on = n.published_on
        AND (
          lead.id = n.id
          OR lead.normalized_title = lower(regexp_replace(coalesce(nullif(btrim(n.title_en), ''), 'story-' || n.id::text), '[^[:alnum:]]', '', 'g'))
        )
    )
),
deduplicated_stories AS (
  SELECT
    eligible_stories.*,
    row_number() OVER (
      PARTITION BY published_on, normalized_title
      ORDER BY daily_rank ASC NULLS LAST, id ASC
    ) AS story_copy_rank
  FROM eligible_stories
)
SELECT id, category, title_en, title_ur, excerpt_en, excerpt_ur, published_on, daily_rank, is_published, published_by, created_at, image_url, source_name, source_url, updated_at, section
FROM deduplicated_stories
WHERE section = 'explainers'
  AND story_copy_rank = 1
ORDER BY published_on DESC, daily_rank ASC NULLS LAST, id DESC;

-- factcheck includes every published story except the exact daily lead five
-- and exact same-day headline duplicates of those lead stories.
CREATE OR REPLACE VIEW public.news_factcheck WITH (security_invoker = true) AS
WITH latest_top_five AS (
  SELECT
    lead.id,
    lead.published_on,
    lower(regexp_replace(coalesce(nullif(btrim(lead.title_en), ''), 'story-' || lead.id::text), '[^[:alnum:]]', '', 'g')) AS normalized_title
  FROM public.news_posts AS lead
  WHERE lead.is_published = true
    AND lead.daily_rank BETWEEN 1 AND 5
    AND lead.id IN (
      SELECT selected.id
      FROM public.news_posts AS selected
      WHERE selected.is_published = true
        AND selected.published_on = lead.published_on
        AND selected.daily_rank BETWEEN 1 AND 5
      ORDER BY selected.daily_rank ASC, selected.id ASC
      LIMIT 5
    )
),
eligible_stories AS (
  SELECT
    n.id,
    n.category,
    n.title_en,
    n.title_ur,
    n.excerpt_en,
    n.excerpt_ur,
    n.published_on,
    n.daily_rank,
    n.is_published,
    n.published_by,
    n.created_at,
    n.image_url,
    n.source_name,
    n.source_url,
    n.updated_at,
    n.section,
    lower(regexp_replace(coalesce(nullif(btrim(n.title_en), ''), 'story-' || n.id::text), '[^[:alnum:]]', '', 'g')) AS normalized_title
  FROM public.news_posts AS n
  WHERE n.is_published = true
    AND NOT EXISTS (
      SELECT 1
      FROM latest_top_five AS lead
      WHERE lead.published_on = n.published_on
        AND (
          lead.id = n.id
          OR lead.normalized_title = lower(regexp_replace(coalesce(nullif(btrim(n.title_en), ''), 'story-' || n.id::text), '[^[:alnum:]]', '', 'g'))
        )
    )
),
deduplicated_stories AS (
  SELECT
    eligible_stories.*,
    row_number() OVER (
      PARTITION BY published_on, normalized_title
      ORDER BY daily_rank ASC NULLS LAST, id ASC
    ) AS story_copy_rank
  FROM eligible_stories
)
SELECT id, category, title_en, title_ur, excerpt_en, excerpt_ur, published_on, daily_rank, is_published, published_by, created_at, image_url, source_name, source_url, updated_at, section
FROM deduplicated_stories
WHERE section = 'factcheck'
  AND story_copy_rank = 1
ORDER BY published_on DESC, daily_rank ASC NULLS LAST, id DESC;

COMMIT;
