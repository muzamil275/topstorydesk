# TopStoryDesk

Production bilingual English/Urdu Pakistan news website with two deliberately separate reading modes: **Basic** (public) and **Premium** (verified subscribers).

## Actual production architecture

- Frontend: lightweight static HTML/CSS/JavaScript at the repository root.
- Backend: Vercel serverless functions under `api/` with shared helpers in `lib/api.js`.
- Database/Auth/Storage: Supabase.
- Deployment: Vercel production project `topstorydesk`.
- The nested `TopStoryDesk/punjabi/` directory is a separate Next.js template and is not the production frontend.
- The legacy Cloudflare Worker directory is retained as historical code and is not used by the production frontend.

## Modes

### Basic mode
Public reading mode for the daily Top 5. No Premium subscription is required.

### Premium mode
Separate reading mode for active Premium subscribers and the owner. Access is checked server-side through authenticated subscription state. Premium mode can be selected independently from Basic mode and is never silently mixed into the public mode.

## Core features

- Top 5 daily news with English and Urdu content.
- Persistent language preference and RTL/LTR switching.
- Owner-only news publishing, editing, deletion, and rank management.
- Premium subscription with manual Easypaisa/UBL proof verification.
- Private payment-proof storage.
- Owner-only payment review and subscription activation.
- Responsive editorial UI with accessibility-focused keyboard/focus behavior.

## Production configuration

Public browser configuration lives in `config.js`. Runtime-only values belong in the Vercel project environment for the live fallback or Supabase Edge Function secrets for the migration; never commit them to Git.

## Prepared GitHub Pages and Supabase migration

The migration is prepared without changing the current Vercel deployment, DNS, Supabase schema/data, auth policies, storage policies, or daily news automation. The root `api/*.js` handlers remain the live Vercel fallback. GitHub Pages is a manual deployment (`Actions → Deploy static site to GitHub Pages → Run workflow`); its artifact rewrites the API base to the Supabase Edge Function and changes the published canonical/SEO host to `https://topstorydesk.tech`. The checked-in `config.js` remains pointed at `/api`, so existing Vercel requests continue using Vercel unless its configuration is deliberately changed later.

### Supabase Edge Function deployment

1. Confirm the existing project schema and policies used by the live Vercel routes. The function expects `news_posts`, `popular_news`, `subscriptions`, `payments`, and `profiles`, plus `get_available_news_dates` and `get_latest_complete_news_date`. Verify that the deployed ID formats match the current route contract before cutover; some historical workspace SQL differs from the production route assumptions. This migration adds no tables, policies, RPCs, or data.
2. Install/authenticate the Supabase CLI and link only the existing project:

   ```sh
   supabase login
   supabase link --project-ref mqxoegglwznspxsjydjo
   ```

3. Configure the Edge Function environment through the CLI or Supabase Dashboard. Use the existing project URL, publishable key, and owner email from the current deployment; set the frontend origins for the Pages project, custom domain, and still-live Vercel site. Do not use or set a service-role key.

   ```sh
   supabase secrets set \
     SUPABASE_URL='https://mqxoegglwznspxsjydjo.supabase.co' \
     SUPABASE_PUBLISHABLE_KEY='<existing publishable key>' \
     OWNER_EMAIL='<existing owner email>' \
     PREMIUM_PRICE='500' \
     FRONTEND_ORIGINS='https://muzamil275.github.io,https://topstorydesk.tech,https://topstorydesk.vercel.app'
   ```

4. Deploy only the function; this does not run database migrations:

   ```sh
   supabase functions deploy api --project-ref mqxoegglwznspxsjydjo
   ```

   `supabase/config.toml` disables gateway JWT verification so public news and image routes work without a session. Protected routes independently validate the bearer token against Supabase Auth and forward that user token to REST and Storage, retaining RLS. The private `payment-proofs` bucket is not made public.

### GitHub Pages staging and cutover safety

1. In repository settings, configure Pages to use **GitHub Actions**. The workflow only runs when manually dispatched and excludes backend source, local environment files, and unrelated workspaces from the static artifact.
2. Deploy the Edge Function first, then manually run the Pages workflow. The artifact receives the configured Edge URL while the tracked Vercel config remains `/api`. The `CNAME` file prepares the Pages custom-domain setting; it does not change registrar, DNS records, Vercel project settings, or production routing.
3. Verify the Pages deployment and all checks below while the current Vercel deployment and DNS remain intact. Do not change DNS, remove Vercel, or change production traffic as part of this preparation. A later cutover requires a separate explicit decision after the checks pass.
4. To roll back the frontend before any future cutover, stop using the Pages deployment and continue serving the unchanged Vercel deployment. Do not point the Pages artifact at `/api`, since GitHub Pages does not run the Vercel functions; the checked-in Vercel config remains on `/api` throughout staging.

### Readiness audit limits

The local audit compares all nine Vercel route handlers with their Edge Function paths and exercises route routing, anonymous and authenticated REST headers, owner-route denial, CORS origin selection, generated images, and payment upload cleanup/size limits with mocked requests. These tests establish source-level behavior only; they do not prove that the migration is ready to cut over.

The repository does not establish the live schema, column types, grants, RLS policies, RPC definitions/return shapes, or `payment-proofs` bucket policies for project `mqxoegglwznspxsjydjo`. Historical SQL has different assumptions from the live API, so inspect the existing project read-only before deploying and compare those contracts explicitly. No production query, schema, policy, storage, or data changes were made for this audit.

Before any authorized staging, verify the deployed Edge Function secrets and allowlists in the Supabase Dashboard: CORS must include `https://muzamil275.github.io`, `https://topstorydesk.tech`, and the active Vercel origin; Supabase Auth's site URL and redirect allowlist must also support the intended Pages/custom-domain sign-in and email-confirmation flows. The repository cannot verify these project settings, the private-bucket behavior under the live policies, actual Pages custom-domain/HTTPS activation, or the daily automation's runtime. The Pages workflow was not run and no deployment or production configuration was changed.

GitHub Pages does not apply Vercel's `vercel.json` response-header rules or interpret the copied `_headers` file as configuration. The Pages artifact therefore does not establish parity for the current `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`, or cache-control headers. Before cutover, choose a hosting/edge layer that can provide required headers or explicitly accept that difference, then verify actual deployed response headers.

### End-to-end verification checklist

- [ ] Confirm Edge Function logs show successful startup and that `GET /news`, `GET /news?datesOnly=1`, and both `popular=1&window=24h` and `window=7d` return expected public data.
- [ ] Confirm invalid language/date, impossible calendar date, future edition, unsupported popular-news window, and unknown routes return errors without leaking database credentials.
- [ ] Check current and historical editions, latest-complete-edition fallback, bilingual content, ranking, HTTPS story images, and generated SVG image responses.
- [ ] Sign in, refresh a session, sign out, and verify authenticated `/me` and subscription responses. Confirm an unauthenticated request is rejected and an ordinary account cannot call owner routes.
- [ ] Verify owner-only current-day news list, create, update, delete, rank conflict, bilingual field validation, HTTPS URL validation, and rejection of non-owner writes.
- [ ] Verify subscription history, active access status, user cancellation, owner customer listing/counts, owner cancel, and owner extension.
- [ ] Submit a valid multipart JPG, PNG, and PDF proof under 5 MB using a test account; verify MIME/signature/size rejection, transaction ID checks, active/pending duplicate rejection, rate limiting, upload cleanup on database failure, and that no public proof URL exists.
- [ ] As the owner, load the pending queue, view proof through the authenticated route, reject a test payment, and approve a separate test payment. Verify the first-approved-payment duration behavior, subsequent duration, and compensation when payment review cannot be finalized.
- [ ] Confirm Storage and REST calls use the caller's bearer token and that existing RLS still denies cross-user reads/writes. Do not alter the private bucket or policies to make a test pass.
- [ ] Check Pages mobile/desktop rendering, static assets, `/about`, robots, sitemap, canonical/Open Graph/schema.org URLs, service-worker behavior, HTTPS, and CORS from both Pages and the configured custom domain.
- [ ] Confirm the existing daily news automation still runs and publishes as before; no automation or database configuration is changed by this migration.

## Validation status

The automated Edge API suite uses mocked Supabase requests and does not need production credentials or modify production data:

```sh
node --experimental-strip-types --test tests/edge-api.test.mjs
```

Live end-to-end checks have not been run. The Edge Function and GitHub Pages workflow have not been deployed; the deployment checklist above remains unverified.
