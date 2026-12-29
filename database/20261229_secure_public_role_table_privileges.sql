-- Restrict public API roles to the operations allowed by the existing RLS policies.
-- The service_role retains its existing backend privileges.

BEGIN;

REVOKE ALL PRIVILEGES ON TABLE
  public.editorial_articles,
  public.news_post_tags,
  public.news_tags,
  public.popular_news,
  public.site_links
FROM anon;

GRANT SELECT ON TABLE
  public.editorial_articles,
  public.news_post_tags,
  public.news_tags,
  public.popular_news,
  public.site_links
TO anon;

REVOKE TRUNCATE, TRIGGER, REFERENCES ON TABLE
  public.editorial_articles,
  public.news_post_tags,
  public.news_tags,
  public.popular_news,
  public.site_links
FROM authenticated;

REVOKE INSERT, UPDATE, DELETE ON TABLE
  public.popular_news,
  public.site_links
FROM authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.editorial_articles,
  public.news_post_tags,
  public.news_tags
TO authenticated;

GRANT SELECT ON TABLE
  public.popular_news,
  public.site_links
TO authenticated;

COMMIT;
