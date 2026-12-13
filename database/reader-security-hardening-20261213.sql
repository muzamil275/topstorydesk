-- Applied to the active TopStoryDesk Supabase project as migration
-- 20261213151059_task1_reader_security_invoker_and_rpc_grants_20261213.
-- Keep the public news views readable under the caller's permissions and RLS.
BEGIN;

ALTER VIEW public.news_archive SET (security_invoker = true);
ALTER VIEW public.news_latest SET (security_invoker = true);

-- These public reader RPCs need SECURITY DEFINER to read/write the protected
-- view table, but they do not need an ambient search path.
ALTER FUNCTION public.get_most_read_news(text, integer) SET search_path = '';
ALTER FUNCTION public.record_news_post_view(bigint, text) SET search_path = '';

-- Reader clients are anonymous; authenticated clients should use the same
-- public read surface and must not gain access to these definer functions.
REVOKE EXECUTE ON FUNCTION public.get_most_read_news(text, integer) FROM PUBLIC, authenticated;
GRANT EXECUTE ON FUNCTION public.get_most_read_news(text, integer) TO anon, service_role;

REVOKE EXECUTE ON FUNCTION public.record_news_post_view(bigint, text) FROM PUBLIC, authenticated;
GRANT EXECUTE ON FUNCTION public.record_news_post_view(bigint, text) TO anon, service_role;

COMMIT;
