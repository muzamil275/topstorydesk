# Task 2 - Publishing and trust foundation

This change adds owner-reviewable publishing pages and a privacy-first newsletter foundation. It does not invent staff identities, credentials, photographs, statistics, editorial approvals, or email-provider configuration.

## Included
- `authors.html`: explains that author profiles are withheld until names, roles, biographies, and photos are owner-verified and approved.
- `editorial-policy.html`: proposed editorial standards. It is explicitly marked as requiring owner review and approval.
- `privacy.html`: privacy notice draft covering reader preferences, accounts, payment proofs, and the planned newsletter workflow; it requires publisher approval and configuration verification.
- `data.html`: includes a static Pakistan CPI infographic sourced to the Pakistan Bureau of Statistics November 2026 release, plus chart-disclosure standards. The page shows the source, reporting period, units, release date and last-checked date.
- `newsletter.html` and `lib/newsletter.js`: consent capture, rate limiting, random single-use tokens, SHA-256 token hashes, double opt-in, and unsubscribe handling.
- `database/newsletter-20261214.sql`: additive subscriber table with RLS enabled and no anon/authenticated table privileges.

## Newsletter deployment requirements
The endpoint intentionally returns HTTP 503 and does not store an email until all server-side settings exist:
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (Vercel server-only environment variable; never expose it to the browser)
- `RESEND_API_KEY`
- `NEWSLETTER_FROM_EMAIL` (verified sender in Resend)
- `SITE_URL` (HTTPS site origin; defaults to https://topstorydesk.tech)

Before enabling newsletter sign-up:
1. Review and apply `database/newsletter-20261214.sql` to the intended Supabase project.
2. Configure the server-only environment variables above in Vercel.
3. Verify the sender domain in Resend and test delivery, confirmation expiry, duplicate submissions, and unsubscribe.
4. Confirm the privacy notice covers newsletter consent, retention, and provider processing.

The API stores only a lowercase email address, consent metadata, subscription state, and SHA-256 hashes of random tokens. Raw tokens are sent only in email links and are not stored. Subscriber rows are not readable by anon or authenticated roles. Confirmation and unsubscribe require an explicit POST from the newsletter page, so link-preview crawlers do not automatically activate or cancel subscriptions.

## Not performed
- No production database migration was run.
- No production data was changed.
- No newsletter email was sent from this development change.
- No author identities, bios, credentials, or photos were added.
- No data values or charts were fabricated.
- No production deployment was triggered.

## Review status
The editorial policy is draft wording and needs owner approval. Newsletter activation is blocked until the migration and provider settings are configured and tested.