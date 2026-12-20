-- Keep public story-view recording behind the rate-limited Vercel API.
-- The server calls this function with the server-only service role key.
REVOKE ALL ON FUNCTION public.record_news_post_view(bigint, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_news_post_view(bigint, text)
  TO service_role;

-- Delivery logs contain subscriber identifiers and must remain server-only.
REVOKE ALL ON TABLE public.newsletter_delivery_log
  FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.newsletter_delivery_log
  TO service_role;

-- Ensure the unique delivery claim remains backed by a database constraint.
CREATE UNIQUE INDEX IF NOT EXISTS newsletter_delivery_log_subscriber_edition_uidx
  ON public.newsletter_delivery_log (subscriber_id, edition_date);

-- Keep newsletter subscriber rows private. The server-only newsletter handler
-- uses the service role for double opt-in, unsubscribe, and daily delivery.
REVOKE ALL ON TABLE public.newsletter_subscribers
  FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.newsletter_subscribers
  TO service_role;
