# README First Before Doing Any Work

> **MANDATORY: Read this entire file before doing any work in this repository.**
>
> This is the primary project instruction and handover document for TopStoryDesk. Read it before inspecting, editing, testing, configuring, or deploying the project. The root `README.md` is only a pointer to this file.

## 1. User permission and existing visual style

These rules are mandatory for every contributor, coding agent, assistant, and automated tool working on TopStoryDesk.

1. **Do not change the existing website style or visual design without the user's explicit permission.** A bug report, a request to fix functionality, or a general request to update the website is not permission to redesign it.
2. Preserve the established visual appearance across Basic and Premium modes, English and Urdu, desktop, laptop, tablet, and mobile. This includes layout, spacing, typography, font sizes, line heights, colours, backgrounds, borders, shadows, cards, navigation, buttons, animations, transitions, responsive breakpoints, RTL/LTR alignment, and component appearance.
3. When the user explicitly requests a visual change, change only the exact component, screen, mode, language, or viewport they identify. Do not apply unrelated visual adjustments elsewhere.
4. Do not introduce a new theme, design system, style guide, CSS framework, visual convention, or general styling preference without the user's explicit permission.
5. Do not delete, replace, simplify, or override existing CSS or presentation rules merely because another style seems cleaner or more modern. Preserve existing styling code and comments unless the user specifically authorizes a change to them.
6. If another project instruction document contains a conflicting general instruction to change or redesign TopStoryDesk's visual style, remove that conflicting instruction and follow this section. This file is the single source of truth for project-wide visual-style permissions. Do not duplicate visual-style policies in other files.
7. Technical CSS rules, component styles, and implementation comments are part of the working product. They are not permission to redesign the site and must not be deleted as a substitute for following this policy.

## 2. Development rules

1. Never deliberately shorten, minify, condense, or rewrite existing code just to reduce its length.
2. Preserve every existing function and feature. Do not delete, merge, combine, or silently replace functions. Keep functions separately defined and independently readable.
3. Make only targeted changes required by a verified issue. Preserve existing behavior, APIs, authentication, database contracts, Basic/Premium modes, and English/Urdu support.
4. Inspect the affected source and its dependencies before editing. Check whether dynamically loaded scripts, injected styles, responsive breakpoints, or shared components can override the intended change.
5. Test each affected function or flow individually, then run the complete available test suite.
6. Verify Basic and Premium, English and Urdu, mobile and desktop, and signed-in and signed-out states where applicable. Do not claim a visual/browser test unless it was actually performed.
7. Keep all website changes on the existing `main` branch unless the user explicitly asks otherwise. Do not create another branch without permission.
8. Never deploy to production without the user's explicit instruction. Prepare and verify changes first; deployment requires the user's approval.
9. Report incomplete tests, unavailable browser checks, and runtime uncertainty honestly. Never claim success that has not been verified.

## 3. Project overview

TopStoryDesk is a production bilingual English/Urdu Pakistan news website with two deliberately separate reading modes: **Basic** (public) and **Premium** (verified subscribers).

Current feature coverage, verified Supabase state, remaining dependencies and implementation notes: [System architecture audit](docs/system-architecture-audit-2026-12-18.md). The architecture reference SQL records the additive schema applied in production migration `20261218083957`; do not re-apply it: [Architecture schema reference](database/complete-news-architecture-proposal.sql).

## 4. Actual production architecture

- Frontend: lightweight static HTML/CSS/JavaScript at the repository root.
- Backend: Vercel serverless functions under `api/` with shared helpers in `lib/api.js`.
- Database/Auth/Storage: Supabase.
- Deployment: Vercel production project `topstorydesk`.
- The nested `Punjabi News Workspace/` directory is a separate project and is not the production TopStoryDesk frontend.
- The Cloudflare Worker project under `Punjabi News Workspace/worker/` is retained separately and is not used by the production frontend.

## 5. Reading modes

### Basic mode

Public reading mode for the daily Top 5. No Premium subscription is required.

### Premium mode

Separate reading mode for active Premium subscribers and the owner. Access is checked server-side through authenticated subscription state. Premium mode is selected independently from Basic mode and must not be silently mixed into the public mode.

## 6. Core features

- Top 5 daily news with English and Urdu content.
- Route-synchronized English/Urdu switching with `/` and `/ur/` paths, canonical URLs and hreflang metadata.
- Owner-only news publishing, editing, deletion, and rank management.
- Premium subscription with manual Easypaisa/UBL proof verification.
- Private payment-proof storage.
- Owner-only payment review and subscription activation.
- Bilingual story search with category/date/language/exact-phrase filters and shareable URL state.
- Related stories, same-edition navigation, source attribution, WhatsApp/X/copy sharing, and readership-based Most Read.
- Dynamic author and story-linked data APIs, protected Premium brief delivery, contact/support form, terms and custom 404 pages.

## 7. Production configuration

Public browser configuration lives in `config.js`. Server-only environment variables belong in the Vercel project environment and must not be committed to Git.

The reader schema is applied through migrations `20261213095639` and `20261213095706`. The bilingual architecture schema, including authors, Premium briefs, data visuals, newsletter subscribers/delivery log, and filtered search RPC, is applied through migration `20261218083957`. The reader API uses a first-party HttpOnly reader cookie and SHA-256 visitor hash. Owner-only topic management uses the signed-in owner session and existing Supabase RLS policies. Existing stories remain untagged until the owner assigns topics. Premium briefs and newsletter subscriber data remain server-only; the service-role key must never be exposed to browser code. Raw `news_post_views` table access is revoked for public/authenticated clients; public view recording and Most Read use the validated RPCs only.

## 8. Production migration-history coverage

The live Supabase migration ledger currently contains 59 applied migration versions. This repository tracks 13 SQL migration files under `database/migrations/` and three Supabase CLI migration files under `supabase/migrations/` (16 files total). The tracked version prefixes are aligned with their corresponding production ledger versions. The production ledger also contains 43 applied historical migration versions whose SQL bodies are not tracked here, including the intermediate Google Trends publishing migration 20261222160548. Therefore, this repository is not a complete from-zero database bootstrap archive; the authoritative production migration ledger and historical SQL archive are still required when reconstructing a separate Supabase project.
