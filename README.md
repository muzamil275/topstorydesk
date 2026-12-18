# TopStoryDesk

> **MANDATORY DEVELOPMENT RULES - READ BEFORE CHANGING ANY CODE**
>
> 1. Never deliberately shorten, minify, condense, or rewrite existing code just to reduce its length.
> 2. Preserve every existing function and feature. Do not delete, merge, combine, or silently replace functions. Keep functions separately defined and independently readable.
> 3. Make only targeted changes required by a verified issue. Preserve existing behavior, APIs, authentication, database contracts, Basic/Premium modes, and English/Urdu support.
> 4. Test each affected function or flow individually, then run the complete available test suite.
> 5. Verify Basic and Premium, English and Urdu, mobile and desktop, and signed-in and signed-out states where applicable.
> 6. Never deploy to production without the user's explicit instruction. Prepare and verify all changes together, then perform one production deployment only after approval.
> 7. Report test failures honestly. Never claim browser, visual, or production behavior was verified unless it was actually tested.
>

Production bilingual English/Urdu Pakistan news website with two deliberately separate reading modes: **Basic** (public) and **Premium** (verified subscribers).

Current feature coverage, verified Supabase state, remaining dependencies and implementation notes: [System architecture audit](docs/system-architecture-audit-2026-12-18.md). The proposed missing-table schema is a review artifact only: [Architecture schema proposal](database/complete-news-architecture-proposal.sql).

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
- Route-synchronized English/Urdu switching with `/` and `/ur/` paths, canonical URLs and hreflang metadata.
- Owner-only news publishing, editing, deletion, and rank management.
- Premium subscription with manual Easypaisa/UBL proof verification.
- Private payment-proof storage.
- Owner-only payment review and subscription activation.
- Responsive editorial UI with accessibility-focused keyboard/focus behavior.
- Bilingual story search with category/date/language/exact-phrase filters and shareable URL state.
- Related stories, same-edition navigation, source attribution, WhatsApp/X/copy sharing, and readership-based Most Read.
- Dynamic author and story-linked data APIs, protected Premium brief delivery, contact/support form, terms and custom 404 pages.

## Production configuration

Public browser configuration lives in `config.js`. Server-only environment variables belong in the Vercel project environment and must not be committed to Git.

The additive reader schema is already applied to the active TopStoryDesk Supabase project through migrations `20261213095639` and `20261213095706`. The reader API now targets those exact deployed tables and RPCs. It uses a first-party HttpOnly reader cookie and SHA-256 visitor hash, and does not require a service-role key. Owner-only topic management uses the signed-in owner session and existing Supabase RLS policies. Existing stories remain untagged until the owner assigns topics. No additional Supabase migration is run as part of this code fix.
