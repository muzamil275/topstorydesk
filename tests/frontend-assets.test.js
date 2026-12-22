const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const localPath = value => new URL(value, 'https://topstorydesk.test').pathname.replace(/^\//, '');

test('all local stylesheets and scripts referenced by the homepage exist', () => {
  const html = read('index.html');
  const assets = [
    ...[...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)].map(match => match[1]),
    ...[...html.matchAll(/<link\b[^>]*\brel=["']stylesheet["'][^>]*\bhref=["']([^"']+)["']/gi)].map(match => match[1])
  ];
  assert.ok(assets.length >= 15, 'expected the full homepage asset set');
  for (const asset of assets) {
    if (/^(?:https?:)?\/\//i.test(asset)) continue;
    assert.ok(fs.existsSync(path.join(root, localPath(asset))), 'missing homepage asset: ' + asset);
  }
});

test('every precached service-worker asset exists in the repository', () => {
  const sw = read('sw.js');
  const shell = sw.match(/const APP_SHELL=\[([\s\S]*?)\];/);
  assert.ok(shell, 'service worker app shell declaration missing');
  const assets = [...shell[1].matchAll(/['"]([^'"]+)['"]/g)].map(match => match[1]);
  assert.ok(assets.length >= 25, 'expected the complete offline app shell');
  for (const asset of assets) {
    if (asset === '/') continue;
    assert.ok(fs.existsSync(path.join(root, localPath(asset))), 'missing service-worker asset: ' + asset);
  }
});

test('Vercel serverless function count remains within Hobby plan limit', () => {
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : entry.isFile() && /\.(?:js|mjs)$/.test(entry.name) ? [full] : [];
  });
  const count = walk(path.join(root, 'api')).length;
  assert.equal(count, 12);
  assert.ok(count <= 12);
});

test('legacy app script no longer owns a second news feed loader', () => {
  const app = read('app.js');
  assert.doesNotMatch(app, /function loadNews\s*\(/);
  assert.doesNotMatch(app, /pnw_news_cache_v2/);
  assert.match(read('workspace-fixes.js'), /async function initEditions\s*\(/);
});

test('authentication handles quoted values safely and leaves recovery links for password reset', () => {
  const auth = read('otp-session-upgrade.js');
  assert.match(auth, /replace\(\/\[&<>"'\]\//);
  assert.match(auth, /p\.get\('type'\)==='recovery'\)return false/);
});

test('public publisher and image links are restricted to HTTPS in every card renderer', () => {
  for (const file of ['workspace-fixes.js', 'popular-news.js', 'date-search.js', 'premium-mobile-fixes.js', 'reader-features.js']) {
    const source = read(file);
    assert.match(source, /safeHttps|safeSourceUrl|safeImageUrl/, file + ' should validate external URLs');
  }
});

test('Premium manager escapes apostrophes and never labels an absent subscription active', () => {
  const manager = read('premium-management-v2.js');
  assert.ok(manager.includes(`"'":'&#39;'`));
  assert.match(manager, /Premium access is not active\./);
});

test('changing language preserves the selected archive date in Basic and Premium sections', () => {
  const tabs = read('news-category-tabs.js');
  assert.match(tabs, /const selectedDates=\{basic:'',premium:''\}/);
  assert.match(tabs, /selectedDates\.basic=selectedDate/);
  assert.match(tabs, /selectedDates\.premium=selectedDate/);
  assert.match(tabs, /function loadActive\(\)[\s\S]*?if\(section==='latest'\)loadLatest\(item\);\s*else loadSection\(item,pages\[item\.id\]\|\|1\)/);
  assert.match(tabs, /document\.addEventListener\('pnw:language-changed',[\s\S]*?loadActive\(\)/);
  const workspace = read('workspace-fixes.js');
  assert.match(workspace, /localStorage\.getItem\('pnw_selected_news_date'\)/);
});

test('generated images and archive-selected stories retain reader functionality', () => {
  const news = read('api/news.js');
  const workspace = read('workspace-fixes.js');
  const archive = read('date-search.js');
  assert.match(news, /generatedMatch/);
  assert.match(workspace, /const safeImage=/);
  assert.match(workspace, /src=safeImage\(p\.image_url\)/);
  assert.ok(archive.includes('data-news-post-id="${esc(p.id)}"'));
});

test('initial edition failures clear loading state, show retry, and ignore stale errors', () => {
  const workspace = read('workspace-fixes.js');
  assert.match(workspace, /function showInitialLoadError\(\)/);
  assert.ok(workspace.includes("setAttribute('aria-busy','false')"));
  assert.match(workspace, /retryInitialEdition/);
  assert.match(workspace, /if\(requestId!==editionRequestSeq\|\|requestLang!==lang\(\)\)return/);
});

test('empty reader searches are validated in the UI before making an API request', () => {
  const reader = read('reader-features.js');
  assert.match(reader, /if \(!query && !tag && !filters\.category && !filters\.from && !filters\.to\)/);
  assert.match(reader, /Enter a search term or choose a filter/);
  assert.match(reader, /runSearch\(modal, input\.value\.trim\(\), state\.tag, readSearchFilters\(modal\)\)/);
});

test('Premium access state uses the subscription object returned by /api/me', () => {
  const app = read('app.js');
  assert.match(app, /active:Boolean\(d\.user\?\.isOwner\|\|d\.subscription\?\.active\)/);
  assert.doesNotMatch(app, /d\.sub\?\.active/);
});

test('dynamic sitemap endpoints include published English and Urdu story URLs', () => {
  const sitemap = read('api/sitemap.js');
  assert.ok(sitemap.includes('news_archive'));
  assert.ok(sitemap.includes('/story/'));
  assert.ok(sitemap.includes('/ur/story/'));
  assert.ok(sitemap.includes('hreflang'));
  const news = sitemap;
  assert.ok(news.includes('news:publication'));
  assert.ok(news.includes('news:title'));
  assert.ok(news.includes('published_on'));
});

test('robots and Vercel route both XML sitemaps to generated endpoints', () => {
  const robots = read('robots.txt');
  const config = read('vercel.json');
  assert.ok(robots.includes('https://topstorydesk.tech/sitemap.xml'));
  assert.ok(robots.includes('https://topstorydesk.tech/news-sitemap.xml'));
  assert.ok(config.includes('/api/sitemap'));
  assert.ok(config.includes('/api/sitemap?type=news'));
  assert.match(read('api/sitemap.js'), /setHeader\('X-Robots-Tag', 'index, follow'\)/);
});


test('Basic and Premium category tabs use complete responsive mobile cells in English and Urdu', () => {
  const css = read('news-category-tabs.css');
  assert.match(css, /grid-template-columns:repeat\(2,minmax\(0,1fr\)\)!important/);
  assert.match(css, /#newsCategoryTabsBasic > button/);
  assert.match(css, /#newsCategoryTabsPremium > button/);
  assert.match(css, /min-width:0!important/);
  assert.match(css, /html\[lang="ur"\].*news-category-tabs/);
});


test('homepage uses natural top-five Pakistan news search wording', () => {
  const html = read('index.html');
  assert.ok(html.includes('<title>Top 5 Pakistan News Today'));
  assert.ok(html.includes('Top 5 Pakistan news today.'));
  assert.ok(html.includes('top 5 Pakistan news headlines in English and Urdu'));
});


test('daily newsroom automation route and server-only configuration are present', () => {
  const cron = read('api/daily-news-cron.mjs');
  const env = read('.env.example');
  assert.match(cron, /env\('CRON_SECRET'\)/);
  assert.match(cron, /env\('GEMINI_API_KEY'\)/);
  assert.match(cron, /env\('DAILY_NEWS_PUBLISH_SECRET'\)/);
  for (const key of ['GEMINI_API_KEY', 'CRON_SECRET', 'DAILY_NEWS_PUBLISH_SECRET']) assert.match(env, new RegExp('^' + key + '=', 'm'));
});

test('date search includes the first day in the published archive', () => {
  assert.match(read('date-search.js'), /MIN_EDITION_DATE = '2026-09-01'/);
});

test('service worker precaches the current category tab assets used by the homepage', () => {
  const html = read('index.html');
  const sw = read('sw.js');
  const css = html.match(/news-category-tabs\.css\?v=[^"']+/)?.[0];
  const js = html.match(/news-category-tabs\.js\?v=[^"']+/)?.[0];
  assert.ok(css, 'homepage category stylesheet reference missing');
  assert.ok(js, 'homepage category script reference missing');
  assert.ok(sw.includes('/' + css));
  assert.ok(sw.includes('/' + js));
});

test('daily Top 5 publishing leaves category-ranked stories untouched', () => {
  const sql = read('database/publish-daily-news.sql');
  assert.match(sql, /daily_rank between 1 and 5/i);
  assert.match(sql, /vercel_secret_hash/);
});


test('bilingual dynamic sections keep their own language renderers and refresh on switching', () => {
  const translator = read('urdu-ui.js');
  const reader = read('reader-features.js');
  const popular = read('popular-news.js');
  assert.match(translator, /function isManagedSection/);
  assert.match(translator, /const reverseM=Object\.create\(null\)/);
  assert.match(translator, /reverseM\[trimmed\]/);
  assert.match(translator, /#mostReadSection,#popularNewsSection,.reader-modal/);
  assert.match(reader, /pnw:language-changed/);
  assert.match(reader, /pnw:news-rendered/);
  assert.match(reader, /pnw:premium-news-rendered/);
  assert.match(reader, /#premiumGrid \.news-card/);
  assert.match(popular, /state.window==="7d"/);
  assert.match(popular, /data-popular-window/);
  assert.match(popular, /categoryLabel/);
});

test('current language, workspace, trend and app assets are precached together', () => {
  const html = read('index.html');
  const sw = read('sw.js');
  for (const name of ['urdu-ui.js', 'workspace-fixes.js', 'popular-news.js', 'app.js']) {
    const asset = html.match(new RegExp(name.replace('.', '\\.') + '\\?v=[^"]+'))?.[0];
    assert.ok(asset, 'homepage asset reference missing: ' + name);
    assert.ok(sw.includes('/' + asset), 'service worker does not precache: ' + asset);
  }
  assert.match(sw, /pnw-static-v\d+/);
});


test('category and Premium news cards carry IDs into readership tracking', () => {
  const tabs = read('news-category-tabs.js');
  const reader = read('reader-features.js');
  assert.match(tabs, /data-news-post-id=.*esc\(post\.id\)/);
  assert.match(reader, /function recordView\(storyId\)/);
  assert.match(reader, /if \(event\.target\.closest\('a'\)\) \{\s*recordView\(card\.dataset\.readerStory\)/);
});


test('Premium edition cards participate in Most Read tracking even when loaded before the reader module', () => {
  const premium = read('premium-mobile-fixes.js');
  const reader = read('reader-features.js');
  assert.match(premium, /data-news-post-id=/);
  assert.match(premium, /window\.__PNW_PREMIUM_POSTS = cards/);
  assert.match(premium, /pnw:premium-news-rendered/);
  assert.match(reader, /window\.__PNW_PREMIUM_POSTS/);
  assert.match(reader, /premiumGrid\) new MutationObserver/);
});


test('category navigation uses one full-width responsive layout in Basic and Premium modes', () => {
  const css = read('news-category-tabs.css');
  assert.ok(css.startsWith('@import url('), 'Urdu font import must precede all CSS rules');
  assert.match(css, /grid-template-columns:repeat\(auto-fit,minmax\(min\(100%,160px\),1fr\)\)!important/);
  assert.match(css, /grid-template-columns:repeat\(2,minmax\(0,1fr\)\)!important/);
  assert.match(css, /#newsCategoryTabsBasic > button/);
  assert.match(css, /#newsCategoryTabsPremium > button/);
  assert.match(css, /html\[lang="ur"\].*newsCategoryTabsPremium/);
  assert.doesNotMatch(css.slice(css.indexOf('/* Unified category navigation layout.')), /width:112px|min-width:112px|max-width:112px/);
});

test('language preference is scoped to the current browser session', () => {
 const app=read('app.js'), workspace=read('workspace-fixes.js');
 assert.ok(app.includes("const routeLanguage=location.pathname==='/ur'||location.pathname==='/ur/'||location.pathname.startsWith('/ur/')?'ur':'en'"));
 assert.match(app,/const savedLanguage=routeLanguage/);
 assert.match(app,/sessionStorage\.setItem\(K\.lang,S\.lang\)/);
 assert.match(app,/localStorage\.removeItem\(K\.lang\)/);
 assert.match(workspace,/lang=\(\)=>document\.documentElement\.lang==='ur'\?'ur':'en'/);
});

test('mobile category tabs use two full-width columns', () => {
 const css=read('news-category-tabs.css');
 assert.match(css,/grid-template-columns:repeat\(2,minmax\(0,1fr\)\)!important/);
 assert.match(css,/#newsCategoryTabsBasic > button/);
 assert.match(css,/#newsCategoryTabsPremium > button/);
});

test('category navigation remains visible below its date filter and is the scroll target', () => {
 const tabs=read('news-category-tabs.js');
 assert.match(tabs,/function placeCategoryNav\(item\)/);
 assert.match(tabs,/date\.insertAdjacentElement\('beforebegin',nav\)/);
 assert.match(tabs,/const target=q\('#'\+item\.nav\)/);
 assert.match(tabs,/const visible=activeGrid\(\)\.id===item\.id&&section==='latest'/);
});

test('date search validates empty inputs and uses the actual archive start date', () => {
 const date=read('date-search.js');
 assert.match(date,/Please choose a date first/);
 assert.match(date,/Please select an available edition first/);
 assert.match(date,/1 September 2026 through today/);
 const loader=read('workspace-fixes.js').match(/date-search\.js\?v=[^'"]+/)?.[0];
 assert.ok(loader);
 assert.ok(read('sw.js').includes('/'+loader));
});

test('category date search explains when a date has not been selected', () => {
 const tabs=read('news-category-tabs.js');
 assert.match(tabs,/Please choose a date first/);
 assert.match(tabs,/براہِ کرم تاریخ منتخب کریں/);
});


test('sign-in button uses one direct capture handler instead of competing document delegation', () => {
 const auth = read('otp-session-upgrade.js');
 const html = read('index.html');
 const sw = read('sw.js');
 assert.match(auth, /const accountButton=q\('#accountButton'\)/);
 assert.match(auth, /accountButton\.addEventListener\('click'/);
 assert.match(auth, /accountButton\.dataset\.pnwAuthBound/);
 assert.doesNotMatch(auth, /const a=e\.target\.closest\?\.\('#accountButton'\)/);
 assert.ok(html.includes('otp-session-upgrade.js?v=20261218-account-button-direct'));
 assert.ok(sw.includes('/otp-session-upgrade.js?v=20261218-account-button-direct'));
 assert.ok(sw.includes('pnw-static-v107'));
});

test('header search control opens the search dialog and submits through the search handler', () => {
 const reader = read('reader-features.js');
 assert.match(reader, /button\.id = 'readerSearchToggle'/);
 assert.match(reader, /button\.addEventListener\('click', \(\) => openSearch\(\)\)/);
 assert.match(reader, /form\.addEventListener\('submit'/);
 assert.match(reader, /runSearch\(modal, input\.value\.trim\(\), state\.tag, readSearchFilters\(modal\)\)/);
});


test('bilingual homepage routes and category tabs keep shareable route state', () => {
  const config = read('vercel.json');
  const parsed = JSON.parse(config);
  assert.ok(parsed.rewrites.some(route => route.source === '/ur'));
  assert.ok(parsed.rewrites.some(route => route.source === '/ur/category/:slug'));
  assert.ok(parsed.redirects.some(route => route.has?.some(host => host.type === 'host' && /topstorydesk.*vercel/.test(host.value)) && route.destination === 'https://topstorydesk.tech/:path*'));
  const app = read('app.js');
  assert.match(app, /routeLanguage=location\.pathname/);
  assert.match(app, /history\.replaceState\(\{language:S\.lang\}/);
  const tabs = read('news-category-tabs.js');
  assert.match(tabs, /history\.pushState\(\{newsSection:id\}/);
  assert.match(tabs, /window\.addEventListener\('popstate'/);
});

test('reader search combines category language date range and exact phrase with URL restoration', () => {
  const reader = read('reader-features.js');
  const api = read('api/reader.js');
  for (const id of ['readerSearchCategory', 'readerSearchLanguage', 'readerSearchFrom', 'readerSearchTo', 'readerSearchExact']) assert.ok(reader.includes(id));
  assert.match(reader, /syncSearchUrl\(query, tag, filters\)/);
  assert.match(reader, /const sharedSearch = new URLSearchParams\(location\.search\)/);
  for (const value of ['category', 'lang', 'from', 'to', 'exact']) assert.ok(api.includes("req.query?." + value));
  assert.match(api, /normalizedExactQuery/);
  assert.match(api, /rpc\/search_news_posts_filtered/);
  assert.match(api, /missingFilteredSearch/);
  assert.match(read('database/complete-news-architecture-proposal.sql'), /search_news_posts_filtered/);
});

test('Most Read and search trends use cached fallback and retry controls', () => {
  const reader = read('reader-features.js');
  const popular = read('popular-news.js');
  assert.match(reader, /pnw_most_read_/);
  assert.match(reader, /data-most-read-retry/);
  assert.match(popular, /pnw_popular_news_/);
  assert.match(popular, /data-popular-retry/);
  assert.doesNotMatch(popular, /Popular news could not be loaded/);
});


test('contact and legal pages expose validated submission, owner review and custom 404 routes', () => {
  const contact = read('contact.html');
  const contactScript = read('contact-page.js');
  const contactApi = read('lib/contact.js');
  assert.ok(contact.includes('name="name"') && contact.includes('name="email"') && contact.includes('name="topic"') && contact.includes('name="message"'));
  assert.match(contactScript, /api\/reader\?action=contact/);
  assert.match(contactApi, /rateLimit\('contact:'/);
  assert.match(contactApi, /RESEND_API_KEY/);
  assert.ok(read('terms.html').includes('Owner review required'));
  assert.ok(read('404.html').includes('Page not found'));
  assert.match(read('api/reader.js'), /contact: \{ method: 'POST', handler: contactHandler \}/);
});


test('Premium story details are requested only through the authenticated server endpoint', () => {
  const page = read('story-page.js');
  const api = read('api/reader.js');
  const schema = read('database/complete-news-architecture-proposal.sql');
  assert.match(page, /Authorization: 'Bearer ' \+ token/);
  assert.match(page, /premium-brief/);
  assert.match(api, /async function premiumBrief/);
  assert.match(api, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(schema, /REVOKE ALL ON public\.news_premium_briefs FROM PUBLIC, anon, authenticated/);
});


test('author and data pages are connected to published-record APIs without inventing records', () => {
  const authorsPage = read('authors-page.js');
  const dataPage = read('data-page.js');
  const api = read('api/reader.js');
  const schema = read('database/complete-news-architecture-proposal.sql');
  assert.match(authorsPage, /api\/reader\?action=authors/);
  assert.match(authorsPage, /No individual author profiles/);
  assert.match(dataPage, /api\/reader\?action=data-visuals/);
  assert.match(api, /async function authorsDirectory/);
  assert.match(api, /async function dataVisuals/);
  assert.match(schema, /CREATE TABLE IF NOT EXISTS public\.authors/);
  assert.match(schema, /CREATE TABLE IF NOT EXISTS public\.news_data_visuals/);
});


test('daily newsroom publishing uses the supported Vercel UTC cron at 7 PM Pakistan time', () => {
  const config = JSON.parse(read('vercel.json'));
  const schedule = config.crons?.find(item => item.path === '/api/daily-news-cron');
  assert.ok(schedule, 'daily news cron must be registered');
  assert.equal(schedule.schedule, '0 14 * * *');
  assert.equal(config.schedules, undefined);
  const cron = read('api/daily-news-cron.mjs');
  assert.match(cron, /GEMINI_RETRYABLE_STATUSES = new Set\(\[408, 429, 500, 502, 503, 504\]\)/);
  assert.match(cron, /GEMINI_REQUEST_TIMEOUT_MS = 12000/);
  assert.match(cron, /AbortSignal\.timeout\(timeoutMs\)/);
  assert.match(cron, /const attempts = modelIndex === 0 \? 2 : 1/);
  assert.match(cron, /attempt <= attempts/);
  assert.match(cron, /sendDailyBriefing\(date\)/);
  assert.match(cron, /task: 'daily-newsletter'/);
});

test('daily and popular news publisher RPCs use independent transaction locks', () => {
  const sql = read('database/serialize-news-publishing.sql');
  assert.match(sql, /topstorydesk:daily-news:/);
  assert.match(sql, /topstorydesk:popular-news:/);
  assert.match(sql, /pg_advisory_xact_lock/);
});


test('Premium brief access matches the subscription status and expiry rules used by account APIs', () => {
  const reader = read('api/reader.js');
  assert.match(reader, /status=in\.\(active,provisional,cancelled\)/);
  assert.match(reader, /if \(!subscription\?\.access_ends_at\) return false/);
  assert.match(reader, /Number\.isFinite\(accessEndsAt\) && accessEndsAt > now/);
});


test('daily publisher requires and persists an explicit validated news section', () => {
  const cron = read('api/daily-news-cron.mjs');
  const migration = read('database/classify-daily-news-sections-20261219.sql');
  assert.match(cron, /section: \{ type: 'STRING', enum: \['pakistan','world','business','economy','technology','sports','explainers','factcheck'\] \}/);
  assert.match(cron, /const section = validNewsSection\(s\.section\)/);
  assert.match(cron, /section: s\.section/);
  assert.match(migration, /section text,/);
  assert.match(migration, /coalesce\(x\.section, ''\) NOT IN/);
  assert.match(migration, /INSERT INTO public\.news_posts \([\s\S]*?section,/);
  assert.match(migration, /SET section = CASE/);
  assert.match(migration, /published_on = DATE '2026-12-19'/);
});

test('owner news administration persists section instead of relying on the database default', () => {
  const admin = read('api/admin/news.js');
  assert.match(admin, /sectionForCategory, validNewsSection/);
  assert.match(admin, /section:requestedSection\|\|sectionForCategory\(category\)/);
  assert.match(admin, /section:f\.section,category:f\.category/);
});


test('view recording is server-only and cannot be called by anonymous or authenticated clients', () => {
  const api = read('api/reader.js');
  const migration = read('database/migrations/20261220135546_secure_view_tracking_and_newsletter_delivery_privileges_20261220.sql');
  assert.match(api, /function serviceRoleDatabaseConfig/);
  assert.match(api, /async function recordViewWithServiceRole/);
  assert.match(api, /recordViewWithServiceRole\(storyId, visitorHash\)/);
  assert.match(migration, /REVOKE ALL ON FUNCTION public\.record_news_post_view\(bigint, text\)[\s\S]*FROM PUBLIC, anon, authenticated/);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.record_news_post_view\(bigint, text\)[\s\S]*TO service_role/);
});

test('daily newsletter sends the verified bilingual edition with signed unsubscribe and delivery deduplication', () => {
  const cron = read('api/daily-news-cron.mjs');
  const delivery = read('lib/newsletter-delivery.js');
  const token = read('lib/newsletter-unsubscribe-token.js');
  const newsletter = read('lib/newsletter.js');
  assert.match(cron, /sendDailyBriefing\(date\)/);
  assert.match(delivery, /fetchDailyEdition/);
  assert.match(delivery, /fetchActiveSubscribers/);
  assert.match(delivery, /claimDelivery/);
  assert.match(delivery, /newsletter_delivery_log\?on_conflict=subscriber_id,edition_date/);
  assert.match(delivery, /buildDailyBriefingHtml/);
  assert.match(delivery, /createDailyUnsubscribeToken/);
  assert.match(token, /crypto\.timingSafeEqual/);
  assert.match(newsletter, /verifyDailyUnsubscribeToken/);
  assert.match(newsletter, /You have been unsubscribed\./);
});

test('story pages expose a visible alternate-language link, exact publishing time and linked data visual module', () => {
  const news = read('api/news.js');
  const visualRenderer = read('story-data-visuals.js');
  assert.match(news, /const languageSwitch/);
  assert.match(news, /hreflang="en-PK"/);
  assert.match(news, /hreflang="ur-PK"/);
  assert.match(news, /post\.created_at/);
  assert.match(news, /publishedDisplay/);
  assert.match(news, /story-data-visuals\.js/);
  assert.match(news, /dataVisualSection/);
  assert.match(visualRenderer, /renderBarChart/);
  assert.match(visualRenderer, /renderLineChart/);
  assert.match(visualRenderer, /renderPieChart/);
  assert.match(visualRenderer, /noopener noreferrer/);
});

test('owner-only content publishing has independent author Premium and data-visual handlers', () => {
  const api = read('api/reader.js');
  assert.match(api, /async function saveAuthorProfile/);
  assert.match(api, /async function assignStoryAuthor/);
  assert.match(api, /'story-author-assign': \{ method: 'PUT', handler: assignStoryAuthor \}/);
  assert.match(api, /async function savePremiumBrief/);
  assert.match(api, /async function saveDataVisual/);
  assert.match(api, /'author-save': \{ method: 'PUT', handler: saveAuthorProfile \}/);
  assert.match(api, /'premium-brief-save': \{ method: 'PUT', handler: savePremiumBrief \}/);
  assert.match(api, /'data-visual-save': \{ method: 'PUT', handler: saveDataVisual \}/);
  assert.match(api, /A public author profile requires approved English and Urdu names/);
  assert.match(api, /A published data visual requires English and Urdu descriptions/);
});

test('privacy editorial and newsletter pages have clean bilingual routes and accurate newsletter disclosures', () => {
  const config = JSON.parse(read('vercel.json'));
  const sources = new Set(config.rewrites.map(route => route.source));
  for (const route of ['/privacy', '/editorial-policy', '/newsletter', '/ur/privacy', '/ur/editorial-policy', '/ur/newsletter', '/authors']) {
    assert.ok(sources.has(route), 'missing route: ' + route);
  }
  const redirects = new Set(config.redirects.map(route => route.source));
  for (const route of ['/privacy.html', '/editorial-policy.html', '/newsletter.html', '/authors.html']) {
    assert.ok(redirects.has(route), 'missing clean URL redirect: ' + route);
  }
  assert.match(read('privacy.html'), /Newsletter sign-up is active/);
  assert.match(read('privacy.html'), /Resend processes newsletter addresses/);
  assert.match(read('trust-pages.js'), /function translatePrivacyPage/);
  assert.match(read('trust-pages.js'), /function translateEditorialPolicyPage/);
  assert.match(read('trust-pages.js'), /function translateNewsletterPage/);
  assert.match(read('api/sitemap.js'), /\['\/privacy', '\/ur\/privacy'\]/);
  assert.match(read('api/sitemap.js'), /\['\/editorial-policy', '\/ur\/editorial-policy'\]/);
  assert.match(read('api/sitemap.js'), /\['\/privacy', '\/ur\/privacy'\]/);
});

test('newsletter delivery and owner publishing modules stay within the serverless route limit', () => {
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : entry.isFile() && /\.(?:js|mjs)$/.test(entry.name) ? [full] : [];
  });
  const count = walk(path.join(root, 'api')).length;
  assert.equal(count, 12);
  assert.ok(count <= 12);
});


test('Urdu trust and author pages are served as server-rendered RTL documents', () => {
  const config = JSON.parse(read('vercel.json'));
  const routes = new Map(config.rewrites.map(route => [route.source, route.destination]));
  assert.equal(routes.get('/ur/privacy'), '/ur/privacy.html');
  assert.equal(routes.get('/ur/editorial-policy'), '/ur/editorial-policy.html');
  assert.equal(routes.get('/ur/newsletter'), '/ur/newsletter.html');
  assert.equal(routes.get('/ur/authors'), '/ur/authors.html');
  assert.match(read('ur/privacy.html'), /<html lang="ur-PK" dir="rtl">/);
  assert.match(read('ur/editorial-policy.html'), /<html lang="ur-PK" dir="rtl">/);
  assert.match(read('ur/newsletter.html'), /<html lang="ur-PK" dir="rtl">/);
  assert.match(read('ur/authors.html'), /<html lang="ur-PK" dir="rtl">/);
  assert.match(read('ur/privacy.html'), /روزانہ کی بریفنگ ای میلز/);
  assert.match(read('ur/editorial-policy.html'), /تصحیحات/);
  assert.match(read('ur/newsletter.html'), /رکنیت کی درخواست بھیجیں/);
  assert.match(read('ur/authors.html'), /مصنفین کے پروفائل کی تصدیق جاری ہے/);
});

test('Urdu newsletter confirmation and unsubscribe actions preserve retry behavior', () => {
  const page = read('ur/newsletter.html');
  assert.match(page, /action === 'confirm' \|\| action === 'unsubscribe'/);
  assert.match(page, /async function submitSubscriptionAction/);
  assert.match(page, /if \(!completed\)/);
  assert.match(page, /actionButton\.disabled = false/);
  assert.match(page, /api\/reader\?action=newsletter/);
});

test('author directory has one canonical alternate for each language', () => {
  const page = read('authors.html');
  assert.equal((page.match(/hreflang="en-PK"/g) || []).length, 1);
  assert.equal((page.match(/hreflang="ur-PK"/g) || []).length, 1);
  assert.match(read('authors-page.js'), /مصنفین کے پروفائل کی تصدیق جاری ہے/);
});


test('data contact and terms pages have clean bilingual canonical routes', () => {
  const config = JSON.parse(read('vercel.json'));
  const rewrites = new Map(config.rewrites.map(route => [route.source, route.destination]));
  assert.equal(rewrites.get('/data'), '/data.html');
  assert.equal(rewrites.get('/contact'), '/contact.html');
  assert.equal(rewrites.get('/terms'), '/terms.html');
  assert.equal(rewrites.get('/ur/data'), '/ur/data.html');
  assert.equal(rewrites.get('/ur/contact'), '/ur/contact.html');
  assert.equal(rewrites.get('/ur/terms'), '/ur/terms.html');

  for (const file of ['ur/data.html', 'ur/contact.html', 'ur/terms.html']) {
    assert.match(read(file), /<html lang="ur-PK" dir="rtl">/);
    assert.match(read(file), /rel="canonical"/);
    assert.match(read(file), /hreflang="en-PK"/);
    assert.match(read(file), /hreflang="ur-PK"/);
  }
  assert.match(read('data-page.js'), /TopStoryDesk کی آخری جانچ: 20 دسمبر 2026/);
  assert.match(read('terms-page.js'), /querySelectorAll\('p:not\(\.eyebrow\)'\)/);
});


test('static bilingual pages expose a visible language switch in both directions', () => {
  const pages = [
    ['privacy.html', 'ur/privacy.html', '/ur/privacy', '/privacy'],
    ['editorial-policy.html', 'ur/editorial-policy.html', '/ur/editorial-policy', '/editorial-policy'],
    ['newsletter.html', 'ur/newsletter.html', '/ur/newsletter', '/newsletter'],
    ['authors.html', 'ur/authors.html', '/ur/authors', '/authors'],
    ['data.html', 'ur/data.html', '/ur/data', '/data'],
    ['contact.html', 'ur/contact.html', '/ur/contact', '/contact'],
    ['terms.html', 'ur/terms.html', '/ur/terms', '/terms']
  ];

  pages.forEach(([englishFile, urduFile, urduPath, englishPath]) => {
    assert.match(read(englishFile), new RegExp('aria-label="Language"[\\s\\S]*href="' + urduPath.replaceAll('/', '\\/') + '"'));
    assert.match(read(urduFile), new RegExp('aria-label="زبان"[\\s\\S]*href="' + englishPath.replaceAll('/', '\\/') + '"'));
  });
});

test('reader visitor identity cookies are cryptographically signed and verified', () => {
  const api = read('api/reader.js');
  assert.match(api, /function visitorCookieSecret/);
  assert.match(api, /function createSignedVisitorCookie/);
  assert.match(api, /function verifySignedVisitorCookie/);
  assert.match(api, /crypto\.timingSafeEqual/);
  assert.match(api, /visitorHash = crypto\.createHash\('sha256'\)/);
});


test('homepage support overlay and footer use the official support email while owner identity remains unchanged', () => {
  const config = read('config.js');
  const workspace = read('workspace-fixes.js');
  const contact = read('contact-page.js');

  assert.match(config, /OWNER_EMAIL: 'muzamil\.275pk@gmail\.com'/);
  assert.match(config, /SUPPORT_EMAIL: 'contact@topstorydesk\.tech'/);
  assert.match(workspace, /const SUPPORT_EMAIL=String\(\(window\.PNW_CONFIG\|\|\{\}\)\.SUPPORT_EMAIL\|\|''\)\.trim\(\)/);
  assert.doesNotMatch(workspace, /OWNER_EMAIL|muzamil\.275pk@gmail\.com/);
  assert.match(contact, /config\.SUPPORT_EMAIL/);
  assert.doesNotMatch(contact, /config\.OWNER_EMAIL/);
  const contactHandler = read('lib/contact.js');
  assert.match(contactHandler, /to: process\.env\.CONTACT_TO_EMAIL,/);
  assert.doesNotMatch(contactHandler, /CONTACT_TO_EMAIL \|\| process\.env\.OWNER_EMAIL/);
});


test('Premium mobile cards escape source names when no source URL is available', () => {
  const premium = read('premium-mobile-fixes.js');
  assert.match(premium, /function escapeHtml\(value\)/);
  assert.match(premium, /: escapeHtml\(p\.source_name \|\| ''\)/);
  assert.match(premium, /'&lt;'/);
  assert.match(premium, /'&#39;'/);
});

test('homepage loads reader features once before workspace bootstrap', () => {
  const html = read('index.html');
  const readerScripts = html.match(/<script src="\/reader-features\.js\?v=[^"]+"><\/script>/g) || [];
  assert.equal(readerScripts.length, 1);
  assert.ok(html.indexOf(readerScripts[0]) < html.indexOf('<script src="/workspace-fixes.js'));
});

test('homepage support and Premium preview clicks have one overlay owner', () => {
  const app = read('app.js');
  const workspace = read('workspace-fixes.js');
  assert.match(app, /target\.closest\('\[data-action="open-support"\], #premium-anchor \.primary'\)\)return/);
  assert.match(workspace, /target\.closest\('\[data-action="open-support"\]'\)/);
  assert.match(workspace, /target\.closest\('#premium-anchor \.primary'\)/);
});

test('logged-out Premium management clicks open account sign-in first', () => {
  const premium = read('premium-mobile-fixes.js');
  assert.match(premium, /if \(!localStorage\.getItem\('pnw_token'\)\)\s*\{\s*qs\('#accountButton'\)\?\.click\(\)/);
});

test('category date filters restore from URLs and work in the Latest tab', () => {
  const tabs = read('news-category-tabs.js');
  assert.match(tabs, /function setSelectedCategoryDate\(date\)/);
  assert.match(tabs, /function restoreCategoryDateFromUrl\(\)/);
  assert.match(tabs, /if\(sectionFor\(item\)==='latest'\)loadLatest\(item,date\)/);
  assert.match(tabs, /window\.addEventListener\('popstate'/);
});

test('search filters and results restore on browser back and forward without duplicate history entries', () => {
  const reader = read('reader-features.js');
  assert.match(reader, /function restoreSearchFromUrl\(modal\)/);
  assert.match(reader, /window\.addEventListener\('popstate'/);
  assert.match(reader, /if \(updateUrl\) syncSearchUrl\(query, tag, filters\)/);
  assert.match(reader, /if \(nextUrl !== currentUrl\) history\.pushState/);
});

test('Premium mode selection opens the access flow for readers without active Premium access', () => {
  const app = read('app.js');
  assert.match(app, /function requestReadingMode\(mode\)/);
  assert.match(app, /if\(mode==='premium'&&!hasPremiumAccess\)return subscribe\(\)/);
});

test('the canonical host redirect is declared only once', () => {
  const config = JSON.parse(read('vercel.json'));
  const canonicalRedirects = config.redirects.filter(route =>
    route.source === '/:path*' &&
    route.destination === 'https://topstorydesk.tech/:path*' &&
    route.statusCode === 301
  );
  assert.equal(canonicalRedirects.length, 1);
});


test('account modal Premium action uses the same gated access flow as the main mode switch', () => {
  const app = read('app.js');
  assert.match(app, /q\('\[data-account-premium\]'\)\.onclick=\(\)=>\{closeModal\(\);requestReadingMode\('premium'\)\}/);
  assert.doesNotMatch(app, /q\('\[data-account-premium\]'\)\.onclick=\(\)=>\{closeModal\(\);setMode\('premium'\)\}/);
});


test('Premium access is verified before an unverified signed-in session can enter payment flow', () => {
  const app = read('app.js');
  assert.match(app, /accessReady:false/);
  assert.match(app, /mode==='premium'&&S\.token&&!S\.accessReady/);
  assert.match(app, /Checking your account access/);
  assert.match(app, /S\.accessReady=true/);
});


test('English and Urdu newsletter forms submit the explicit consent checkbox state', () => {
  for (const file of ['newsletter.html', 'ur/newsletter.html']) {
    const page = read(file);
    assert.match(page, /consent: document\.getElementById\('consent'\)\.checked/);
    assert.match(page, /id="consent" required/);
  }
  assert.match(read('lib/newsletter.js'), /if \(body\.consent !== true\)/);
});


test('Premium access code is cache-busted in the homepage and service worker shell', () => {
  const html = read('index.html');
  const worker = read('sw.js');
  assert.match(html, /app\.js\?v=20261220-premium-access-gate/);
  assert.match(worker, /pnw-static-v107/);
  assert.match(worker, /\/app\.js\?v=20261220-premium-access-gate/);
});

test('example environment configuration points to the TopStoryDesk production origin', () => {
  assert.match(read('.env.example'), /^FRONTEND_ORIGIN=https:\/\/topstorydesk\.tech$/m);
  assert.doesNotMatch(read('.env.example'), /punjabi-news-workspace\.vercel\.app/);
});


test('Most Read rejects malformed success payloads and invalid cached snapshots', () => {
  const reader = read('reader-features.js');
  assert.match(reader, /function validMostReadPayload\(data, period = state\.period\)/);
  assert.match(reader, /if \(!validMostReadPayload\(data\)\) throw new Error/);
  assert.match(reader, /data\.stories\.every\(story => story && typeof story === 'object'/);
  assert.match(reader, /if \(validMostReadPayload\(cached\) && cached\.stories\.length\)/);
  assert.match(reader, /Most Read is temporarily unavailable/);
});


test('homepage asset URLs remain root-relative on nested bilingual and category routes', () => {
  const html = read('index.html');
  const assetReferences = [...html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)="([^"]+)"/gi)]
    .map(match => match[1]);
  const localAssets = assetReferences.filter(value => !/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(value));
  assert.ok(localAssets.length > 0);
  assert.ok(localAssets.every(value => value.startsWith('/')));
  assert.ok(localAssets.some(value => value.startsWith('/app.js?')));
  assert.ok(localAssets.some(value => value.startsWith('/styles.css?')));
});


test('direct category routes load their selected section in Basic mode', () => {
  const tabs = read('news-category-tabs.js');
  assert.match(tabs, /function loadInitialGrid\(\)/);
  assert.match(tabs, /if\(document\.body\?\.dataset\.mode==='premium'&&!premiumAccess\(\)\)return loadLatest\(grids\[0\]\)/);
  assert.match(tabs, /function loadActive\(\)/);
  assert.match(tabs, /loadInitialGrid\(\);/);
});


test('browser default favicon requests resolve to the canonical site icon', () => {
  const config = JSON.parse(read('vercel.json'));
  assert.ok(config.redirects.some(route =>
    route.source === '/favicon.ico' &&
    route.destination === '/favicon.svg' &&
    route.statusCode === 301
  ));
});
