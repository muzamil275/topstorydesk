-- Keep public news views read-only. The underlying news_posts table enforces
-- published-only public reads and owner-only authenticated writes.

BEGIN;

REVOKE ALL PRIVILEGES ON TABLE
  public.news_archive,
  public.news_business,
  public.news_economy,
  public.news_explainers,
  public.news_factcheck,
  public.news_latest,
  public.news_pakistan,
  public.news_sports,
  public.news_technology,
  public.news_world
FROM anon, authenticated;

GRANT SELECT ON TABLE
  public.news_archive,
  public.news_business,
  public.news_economy,
  public.news_explainers,
  public.news_factcheck,
  public.news_latest,
  public.news_pakistan,
  public.news_sports,
  public.news_technology,
  public.news_world
TO anon, authenticated;

COMMIT;
