-- Applied to production Supabase as migration 20261220121617.
-- Browser clients must record views and read Most Read through the narrowly
-- validated SECURITY DEFINER RPCs, not by accessing the raw view table.
-- Keep service_role access for trusted backend administration.

REVOKE ALL ON TABLE public.news_post_views FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.news_post_views TO service_role;
