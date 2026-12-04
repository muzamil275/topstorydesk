# TopStoryDesk

Production bilingual English/Urdu Pakistan news website.

## Production architecture

- Frontend: static HTML, CSS and JavaScript served by Netlify.
- Backend: Netlify Functions in `netlify/functions/`, adapting the shared API handlers in `api/`.
- Database, authentication and private payment-proof storage: Supabase.
- Production website: https://topstorydesk.tech
- Netlify fallback URL: https://topstorydesk.netlify.app
- Production branch: `netlify-hosting-migration`.

## Features

- Daily Top 5 news in English and Urdu.
- Public Basic mode and separate Premium mode.
- Historical editions from the date selector.
- News images, publisher attribution and source links.
- Owner-only news publishing, editing, deletion and rank management.
- Premium subscription with manual Easypaisa/UBL proof verification.
- Owner-only payment review and subscription management.
- WhatsApp channel promotion on current and historical news cards.
- Responsive layout and SEO metadata.

## Netlify configuration

Set these server-side environment variables in Netlify Site configuration:

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`
- `OWNER_EMAIL`
- `PREMIUM_PRICE`
- `FRONTEND_ORIGIN` (use `https://topstorydesk.tech`)

The public browser configuration is in `config.js`. It contains only browser-safe values, including the Supabase publishable key. Never place a Supabase secret or service-role key in frontend files.

The Netlify build publishes the repository root and deploys functions from `netlify/functions`. Node.js 20 or newer is required.

## Local checks

Run the adapter unit tests with:

```bash
node --test
```

## Search indexing

- Sitemap: https://topstorydesk.tech/sitemap.xml
- Robots: https://topstorydesk.tech/robots.txt

Submit the sitemap URL in Google Search Console. Search indexing and production workflows must be checked in the live site after deployment.
