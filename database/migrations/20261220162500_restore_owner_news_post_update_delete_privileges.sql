-- The owner news API uses the authenticated user's JWT for PATCH and DELETE.
-- RLS owner policies enforce the configured owner email; restore the table
-- privileges those policies require. No anon write access is granted.
GRANT UPDATE, DELETE ON TABLE public.news_posts TO authenticated;
