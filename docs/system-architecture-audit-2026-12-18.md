# TopStoryDesk - Complete system architecture audit

**Audit date:** 18 December 2026  
**Repository:** `muzamil275/topstorydesk`  
**Development branch:** `feature/complete-bilingual-news-architecture-dec18`  
**Production deployment:** unchanged. No production deployment was triggered.

This document separates features that are already implemented from features that only have a page, a partial implementation, or an external dependency. A visible button or static page is not considered a completed workflow unless its data source and end-to-end behavior are connected.

## 1. Current data and backend facts

The connected Supabase project is active and healthy. Read-only inspection found:

- `public.news_posts`: 1,348 rows, with English/Urdu headlines and excerpts, source fields, dates, categories/sections, publication state and daily rank.
- The eight requested sections exist in the database: Pakistan, World, Business, Economy, Technology, Sports, Explainers and Fact Check.
- The last ten published dates inspected each had five ranked lead stories. Category-only records are stored separately using ranks above five.
- `public.news_post_views` exists and contained 83 view records across 83 stories at audit time.
- `public.popular_news` exists and contained 140 trend snapshots. This is Google search-trend content, not the reader-view-based Most Read list.
- `public.editorial_articles` exists but contained zero published rows at audit time.
- No `public.authors`, `public.news_authors` or `public.newsletter_subscribers` table exists in the connected database.
- `news_posts` has no `author_id`, Deep Brief or Source Context fields.
- The existing newsletter SQL file has not been applied to this database.

## 2. Module-by-module status

| Module | Existing implementation | Gap / dependency |
|---|---|---|
| Daily Top 5 | `api/news.js` fetches the latest complete edition; Supabase stores ranked daily records; `api/daily-news-cron.mjs` selects five RSS stories and publishes bilingual headlines and excerpts. | The cron handler exists, but `vercel.json` has no scheduled `crons` entry. It needs configured Gemini and publishing secrets plus a verified scheduler. |
| English / Urdu homepage | The homepage already switches text and RTL/LTR direction. This branch adds route-driven `/` and `/ur/` behavior, canonical updates and hreflang updates. | Browser and crawler verification is pending. |
| Basic / Premium | Separate reading modes and Premium access checks exist. | The database has no per-story Deep Brief or Source Context content. This branch adds an authenticated Premium brief endpoint and story-page loader, but the protected table proposal is not applied and the server-only service-role key must be configured before content can be served. |
| Edition navigation | Available edition dates and date-specific fetching already exist. This branch adds the selected date to the URL and restores it on reload. | Back/forward behavior and real-browser verification remain pending. |
| Search | Full-text RPC search and topic-tag matching exist. This branch adds category, language, exact-phrase and date-range filters, URL query synchronization and restoration. | The live database's current search RPC caps results at 50. This branch calls a proposed filter-aware RPC first and falls back to the existing function until the schema proposal is applied; full-range filtering therefore remains capped by the old RPC until migration. |
| Category feeds | Eight section feeds, category tabs and pagination already exist. This branch adds shareable English/Urdu category routes and browser-history handling. | Category pages are client-rendered from the homepage shell, not separate server-rendered category documents. |
| Story pages | Story HTML, source attribution, canonical, hreflang, Open Graph, Twitter metadata, NewsArticle JSON-LD and view recording already exist. This branch adds category links, same-edition previous/next links, related-story loading and WhatsApp/X/copy sharing. | Real author bylines and Premium Deep Brief/Source Context remain blocked by missing database structures and approved editorial content. |
| Most Read | A view-recording RPC, a Most Read RPC and 24-hour / 7-day / all-time tabs exist. | It is client-rendered. This branch adds last-good browser cache and a retry action. Server-rendered crawler content is not yet implemented. |
| Search trends | Google Trends ingestion and 24-hour / 7-day trend cards exist separately from Most Read. | The trends panel remains a separate feed and is not a substitute for reader-view ranking. This branch adds cache and retry fallback. |
| Authors | This branch adds an author-directory API, dynamic list/profile renderer and story byline lookup when a verified author is linked. | No author table or story-to-author relationship exists in the live database. The schema proposal is unapplied; real names, roles, bios and photographs must be supplied and approved. |
| Editorial policy | A draft editorial policy page exists. | It is explicitly awaiting publisher review and approval. |
| Data / infographics | A static, source-attributed Pakistan CPI snapshot exists. This branch adds a story-linked visual API and a chart/table renderer. | The visual-data table is only in the unapplied schema proposal, and no approved story-linked datasets are present. |
| Newsletter | The page and double-opt-in handler code exist. | Subscriber table is absent from Supabase, the SQL setup file is unapplied, and Resend/service-role configuration is required. Daily Top 5 email distribution is not connected to the publishing cron. |
| Privacy / Terms | A privacy draft exists. This branch adds a Terms of Use draft and marks it for owner review. | Publisher/legal approval and a confirmed effective date are required. |
| Contact / Support | A Support modal with email/WhatsApp links exists. This branch adds a validated contact/news-tip/correction form and server-side Resend handler. | It will return a configuration error until `RESEND_API_KEY` and `CONTACT_FROM_EMAIL` are configured. `CONTACT_TO_EMAIL` falls back to `OWNER_EMAIL`. |
| SEO / routing | Story canonicals, story hreflang, NewsArticle schema, robots.txt, dynamic sitemap and permanent redirects for known Vercel aliases exist. | This branch adds homepage/category/contact/terms alternate routes and sitemap pairs. Unknown aliases must be added only when their domains are confirmed. |
| Performance / errors | Static caching, service worker, lazy-loaded images, responsive styles and Urdu typography exist. | This branch adds a custom 404 page and bilingual story error pages. Visual testing on real mobile/desktop browsers remains pending. |

## 3. Changes made on this branch

- The language switch now reads the language from the route and synchronizes the homepage/category path, canonical URL, Open Graph URL and hreflang targets.
- Added permanent redirects for the known Netlify alias and the `www` host, plus rewrites for Urdu homepage, category, contact and terms routes.
- Category tabs now hydrate from the current URL, update the URL when selected and respond to browser back/forward.
- Search now accepts category, language, date range and exact phrase filters. Filter state is reflected in URL parameters and restored when the page is reloaded.
- Date-specific editions now synchronize their selected date to the URL and restore it on reload.
- Most Read and search trends now use last-successful local snapshots and retry controls instead of displaying the raw “Popular news could not be loaded” message.
- Story pages now include category links, previous/next stories from the same publication date, related stories, WhatsApp/X sharing and copy-link behavior.
- Invalid or unavailable story routes now render a bilingual, noindex error page with homepage and search links.
- Added Contact & Support page, validated server-side contact handler, Terms of Use draft and custom bilingual 404 page.
- Updated the dynamic sitemap for category, contact and terms language pairs.
- Added regression assertions for route state, search filters, fallbacks, contact form integration and story navigation.

## 4. Required next implementation layer

The following are not safe to fake or mark complete:

1. **Authors:** create an author schema and story relationship, then add only owner-approved author identities, biographies, roles and photographs.
2. **Premium briefs:** create a protected Premium content store for Deep Brief and Source Context. Do not place those fields in a public-readable table or return them to Basic users.
3. **Data visualizations:** create a story-linked data table and API, then add verified datasets with source, period, units and last-checked metadata.
4. **Newsletter:** apply the existing subscriber-table SQL, configure server-only service-role and Resend credentials, verify double opt-in/unsubscribe, and connect daily delivery to the confirmed publishing schedule.
5. **Daily publishing schedule:** configure a real scheduler and verify its authorization, retries, idempotency and alerting. The current handler alone does not establish a schedule. Vercel now labels Cron Jobs as legacy and Schedules as public beta; use a timezone-aware `Asia/Karachi` schedule if exact local-time delivery is required. See [Vercel Schedules public beta](https://vercel.com/changelog/vercel-schedules-is-now-in-public-beta).
6. **Editorial and legal approval:** approve editorial policy, privacy and terms wording before presenting them as final policy.
7. **Contact delivery:** configure a verified Resend sender and test successful delivery, validation failures, rate limiting and provider outages.

A proposed additive database design is in `database/complete-news-architecture-proposal.sql`. It includes authors, service-role-only Premium briefs, story-linked visuals and a filter-aware full-text search RPC. It is a review artifact only and has **not** been applied to production.

## 5. Security and verification notes

- Supabase lint reported that the public Most Read and view-recording RPCs are callable by `anon` as SECURITY DEFINER functions. The existing hardening SQL deliberately sets an empty search path and revokes PUBLIC/authenticated execution while granting the required anonymous reader access. Keep this intentional exposure under review.
- Supabase Auth leaked-password protection is currently disabled and needs an owner-level Auth setting change.
- Static source checks and JavaScript/JSON syntax checks are not a substitute for the full Node test suite or real-browser checks.
- No production database migration, production data change or production deployment was performed as part of this branch work.
