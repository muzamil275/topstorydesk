-- Keep the SECURITY DEFINER Most Read RPC private to trusted server-side requests.
REVOKE EXECUTE ON FUNCTION public.get_most_read_news(text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_most_read_news(text, integer) TO service_role;
