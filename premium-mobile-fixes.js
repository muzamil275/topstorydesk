(() => {
'use strict';

const qs = s => document.querySelector(s);
const safeHttps = value => { try { const url = new URL(String(value || '')); return url.protocol === 'https:' && !url.username && !url.password ? url.href : ''; } catch { return ''; } };
const safeImage = value => { const image = String(value || '').trim(); if (/^\/api\/news-image\?id=[1-9]\d{0,18}$/.test(image)) return image; return safeHttps(image); };
function escapeHtml(value) { return String(value ?? '').replace(/[&<>"']/g, char => { if (char === '&') return '&amp;'; if (char === '<') return '&lt;'; if (char === '>') return '&gt;'; if (char === '"') return '&quot;'; return '&#39;'; }); }
function karachiToday() { return new Intl.DateTimeFormat('en-CA', { timeZone:'Asia/Karachi', year:'numeric', month:'2-digit', day:'2-digit' }).format(new Date()); }
const editionCache = new Map();
let editionLoadSeq = 0;
let premiumPagerInitialized = false;

function installPremiumFixes() {
  if (qs('#pnw-premium-mobile-fixes')) return;
  const style = document.createElement('style');
  style.id = 'pnw-premium-mobile-fixes';
  style.textContent = `
    #premiumMode .premium-news-pager{position:relative;z-index:4;width:100%;max-width:100%;margin:0 0 18px;}
    #premiumMode .premium-news-pager .news-page{display:inline-flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;min-width:52px;min-height:42px;white-space:normal;}
    #premiumMode .premium-news-pager .news-page span{display:block;line-height:1;font-weight:900;}
    #premiumMode .premium-news-pager .news-page small{display:block;line-height:1.05;font-size:.62rem;white-space:nowrap;}
    body[data-mode="premium"] .premium-mode .premium-hero .secondary{white-space:nowrap;min-width:max-content;}
    body[data-mode="premium"] .premium-mode .premium-hero .muted{color:#d9e2ef!important;font-weight:500;line-height:1.45;letter-spacing:.005em;text-shadow:0 1px 10px rgba(0,0,0,.25);}
    body[data-mode="premium"] .premium-mode .premium-hero .muted::selection{background:rgba(255,181,46,.35);color:#fff;}
    body[data-mode="premium"] .premium-mode .premium-card h3,
    body[data-mode="premium"] .premium-mode .premium-card p,
    body[data-mode="premium"] .premium-mode .premium-card .card-meta,
    body[data-mode="premium"] .premium-mode .premium-card .premium-tag,
    body[data-mode="premium"] .premium-mode .primary,
    body[data-mode="premium"] .premium-mode .secondary,
    body[data-mode="premium"] .premium-mode{width:100%;max-width:100%;box-sizing:border-box;}body[data-mode="premium"] .premium-mode .premium-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));width:100%;max-width:100%;margin-left:auto;margin-right:auto;}body[data-mode="premium"] .premium-mode .premium-card{grid-column:span 1;box-sizing:border-box;}
    body[data-mode="premium"] .premium-mode .premium-card{min-width:0;max-width:100%;}
    body[data-mode="premium"] .premium-mode .premium-card h3{overflow-wrap:anywhere;}
    body[data-mode="premium"] .premium-mode .premium-card p{overflow-wrap:anywhere;}
    body[data-mode="premium"] .premium-mode .premium-card .card-meta{overflow-wrap:anywhere;}
    body[data-mode="premium"] .premium-mode .premium-card img{max-width:100%;object-position:center center;display:block;}
    body[data-mode="premium"] .premium-mode .premium-toolbar{justify-content:center;align-items:center;}
    body[data-mode="premium"] .premium-mode{overflow:visible!important;overflow-x:clip!important;touch-action:pan-y;overscroll-behavior-x:none;-webkit-overflow-scrolling:touch;}
    @media (max-width:700px){
      body[data-mode="premium"] .premium-mode{width:100vw;max-width:100vw;box-sizing:border-box;margin-left:calc(50% - 50vw);margin-right:0;padding:40px max(10px,env(safe-area-inset-left)) 70px max(10px,env(safe-area-inset-right));min-height:calc(100dvh - 64px);}
      body[data-mode="premium"] .premium-mode .premium-hero{align-items:flex-start;flex-direction:column;gap:18px;padding-bottom:24px;}
      body[data-mode="premium"] .premium-mode .premium-hero h2{max-width:100%;overflow-wrap:anywhere;}
      body[data-mode="premium"] .premium-mode .premium-hero .muted{max-width:100%;}
      body[data-mode="premium"] .premium-mode .premium-toolbar{margin:18px auto 16px;gap:7px;width:100%;justify-content:center;}
      body[data-mode="premium"] .premium-mode .premium-grid{grid-template-columns:minmax(0,1fr);gap:12px;width:100%;max-width:none;margin-left:auto;margin-right:auto;justify-items:stretch;}
      body[data-mode="premium"] .premium-mode .premium-card{grid-column:1 / -1;min-height:0;width:100%;padding:18px;border-radius:12px;overflow:hidden;}
      body[data-mode="premium"] .premium-mode .premium-card .news-image-wrap{width:100%;max-width:100%;margin:0 0 16px;overflow:hidden;}
      body[data-mode="premium"] .premium-mode .premium-card img{display:block;width:100%!important;max-width:100%!important;height:auto!important;aspect-ratio:16/9;object-fit:cover!important;object-position:center center!important;margin:0!important;}
      body[data-mode="premium"] .premium-mode .premium-card h3{font-size:1.3rem;line-height:1.12;margin:12px 0 8px;overflow-wrap:anywhere;}
      body[data-mode="premium"] .premium-mode .premium-card p{font-size:1rem;line-height:1.4;overflow-wrap:anywhere;}
      body[data-mode="premium"] .premium-mode .premium-news-pager{width:100%;max-width:100%;margin:22px auto 12px;gap:6px;justify-content:center;box-sizing:border-box;}
      body[data-mode="premium"] .premium-mode .premium-news-pager .news-page{min-width:50px;min-height:40px;padding:5px 7px;}
    }
    @supports not (height:100dvh){@media (max-width:700px){body[data-mode="premium"] .premium-mode{min-height:calc(100vh - 64px);}}}
    @media (prefers-reduced-motion:reduce){#premiumMode .premium-news-pager .news-page{transition:none;}}

    /* =====================================================================
       PREMIUM MODE - RESPONSIVE PARITY WITH THE CORRECTED BASIC EDITION
       Everything in this block is restricted to Premium mode. Basic mode
       keeps its existing typography, spacing, cards and breakpoints intact.
       ===================================================================== */

    body[data-mode="premium"] #premiumMode.premium-mode {
      width: 100vw !important;
      max-width: 100vw !important;
      min-width: 0 !important;
      margin-left: calc(50% - 50vw) !important;
      margin-right: calc(50% - 50vw) !important;
      box-sizing: border-box !important;
      overflow-x: clip !important;
    }

    body[data-mode="premium"] #premiumMode .premium-hero {
      display: grid !important;
      grid-template-columns: minmax(0, 1fr) max-content;
      grid-template-rows: auto;
      align-items: center;
      justify-content: stretch;
      gap: clamp(20px, 3vw, 42px);
      width: 100% !important;
      max-width: 1320px !important;
      min-width: 0 !important;
      margin: 0 auto;
      padding: 0 0 clamp(24px, 3vw, 36px);
      overflow: visible !important;
      box-sizing: border-box;
    }

    body[data-mode="premium"] #premiumMode .premium-hero > div {
      display: block !important;
      grid-column: 1;
      grid-row: 1;
      width: 100% !important;
      max-width: none !important;
      min-width: 0 !important;
      flex: none !important;
      align-self: center;
      box-sizing: border-box;
    }

    body[data-mode="premium"] #premiumMode .premium-hero > div > .eyebrow {
      display: block;
      width: 100%;
      margin: 0 0 12px;
      font-size: .76rem;
      line-height: 1.45;
      letter-spacing: .15em;
      white-space: normal;
    }

    body[data-mode="premium"] #premiumMode .premium-hero h2 {
      display: block !important;
      width: 100% !important;
      max-width: min(100%, 1080px) !important;
      min-width: 0 !important;
      margin: 0 !important;
      padding: .08em 0 .16em;
      font-size: clamp(3rem, 5.3vw, 5.5rem) !important;
      line-height: 1.08 !important;
      font-weight: 820 !important;
      letter-spacing: -.052em !important;
      text-align: left;
      white-space: normal !important;
      overflow-wrap: normal !important;
      word-break: normal !important;
      hyphens: manual;
      text-wrap: balance;
      box-sizing: border-box;
    }

    body[data-mode="premium"] #premiumMode .premium-hero .muted {
      display: block !important;
      width: 100% !important;
      max-width: min(100%, 820px) !important;
      min-width: 0 !important;
      margin: 14px 0 0 !important;
      font-size: clamp(1rem, 1.2vw, 1.14rem) !important;
      line-height: 1.62 !important;
      font-weight: 500;
      letter-spacing: 0 !important;
      text-align: left;
      white-space: normal !important;
      overflow-wrap: break-word !important;
      word-break: normal !important;
      box-sizing: border-box;
    }

    body[data-mode="premium"] #premiumMode .premium-hero > .secondary,
    body[data-mode="premium"] #premiumMode .premium-hero > button {
      grid-column: 2;
      grid-row: 1;
      justify-self: end;
      align-self: center;
      width: auto !important;
      min-width: 150px;
      max-width: 100%;
      min-height: 46px;
      padding: 11px 18px;
      white-space: normal;
      line-height: 1.35;
      text-align: center;
      box-sizing: border-box;
    }

    body[data-mode="premium"] #premiumMode .premium-toolbar {
      display: flex !important;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-start;
      gap: 10px;
      width: 100%;
      max-width: 1320px;
      margin: 24px auto 22px;
      padding: 0;
      box-sizing: border-box;
    }

    body[data-mode="premium"] #premiumMode .premium-toolbar span {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: 38px;
      padding: 8px 13px;
      font-size: .78rem;
      line-height: 1.35;
      white-space: normal;
      text-align: center;
      box-sizing: border-box;
    }

    body[data-mode="premium"] #premiumMode .premium-grid {
      display: grid !important;
      grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
      align-items: stretch;
      justify-items: stretch;
      gap: clamp(16px, 1.65vw, 24px);
      width: 100%;
      max-width: 1320px;
      min-width: 0;
      margin: 0 auto;
      box-sizing: border-box;
    }

    body[data-mode="premium"] #premiumMode .premium-card {
      display: flex !important;
      flex-direction: column;
      grid-column: span 1 !important;
      width: 100% !important;
      max-width: 100% !important;
      min-width: 0 !important;
      min-height: 0;
      height: 100%;
      padding: clamp(18px, 2vw, 26px);
      border-radius: 16px;
      box-sizing: border-box;
    }

    body[data-mode="premium"] #premiumMode .premium-card .news-image-wrap {
      display: block;
      width: 100%;
      max-width: 100%;
      min-width: 0;
      margin: 0 0 17px;
      overflow: hidden;
      border-radius: 13px;
    }

    body[data-mode="premium"] #premiumMode .premium-card img,
    body[data-mode="premium"] #premiumMode .premium-card .news-image-wrap img {
      display: block !important;
      width: 100% !important;
      max-width: 100% !important;
      height: auto !important;
      aspect-ratio: 16 / 9;
      margin: 0 !important;
      object-fit: cover !important;
      object-position: center center !important;
    }

    body[data-mode="premium"] #premiumMode .premium-card h3 {
      display: block;
      width: 100%;
      max-width: 100%;
      min-width: 0;
      margin: 14px 0 10px;
      font-size: clamp(1.35rem, 1.75vw, 1.85rem) !important;
      line-height: 1.2 !important;
      font-weight: 760;
      letter-spacing: -.025em;
      white-space: normal;
      overflow-wrap: break-word;
      word-break: normal;
      text-wrap: pretty;
    }

    body[data-mode="premium"] #premiumMode .premium-card p {
      display: block;
      width: 100%;
      max-width: 100%;
      margin: 0;
      font-size: 1rem !important;
      line-height: 1.58 !important;
      overflow-wrap: break-word;
      word-break: normal;
    }

    body[data-mode="premium"] #premiumMode .premium-card .card-top,
    body[data-mode="premium"] #premiumMode .premium-card .card-meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      min-width: 0;
      width: 100%;
      line-height: 1.5;
    }

    body[data-mode="premium"] #premiumMode .premium-card .card-meta {
      margin-top: auto;
      padding-top: 16px;
    }

    body[data-mode="premium"] #premiumMode .premium-card .premium-tag {
      display: inline-flex;
      align-self: flex-start;
      width: auto;
      max-width: 100%;
      min-height: 30px;
      margin-top: 13px;
      padding: 6px 10px;
      line-height: 1.35;
      white-space: normal;
    }

    body[data-mode="premium"] #premiumMode .news-pager,
    body[data-mode="premium"] #premiumMode .section-news-pager,
    body[data-mode="premium"] #premiumMode .premium-news-pager {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: 8px;
      width: 100%;
      max-width: 1320px;
      margin: 18px auto 22px;
      padding: 0;
      box-sizing: border-box;
    }

    body[data-mode="premium"] #premiumMode .news-pager button,
    body[data-mode="premium"] #premiumMode .section-news-pager button,
    body[data-mode="premium"] #premiumMode .premium-news-pager button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 42px;
      min-height: 40px;
      padding: 8px 12px;
      white-space: nowrap;
    }

    body[data-mode="premium"] #premiumMode .news-category-tabs,
    body[data-mode="premium"] #premiumMode #newsCategoryTabsPremium {
      width: 100%;
      max-width: 1320px;
      margin-inline: auto;
      box-sizing: border-box;
    }

    body[data-mode="premium"] #premiumMode .category-date-search,
    body[data-mode="premium"] #premiumMode .date-search-controls {
      width: 100%;
      max-width: 1320px;
      margin: 0 auto 18px;
      box-sizing: border-box;
    }

    body[data-mode="premium"] #premiumMode .premium-gate {
      grid-column: 1 / -1;
      width: 100%;
      max-width: 100%;
      min-width: 0;
      padding: clamp(22px, 4vw, 52px);
      box-sizing: border-box;
    }

    /* English and Urdu use the same Premium layout. Only the type metrics
       change for Nastaliq, preserving natural line wrapping and line height. */
    html[lang="ur"] body[data-mode="premium"] #premiumMode .premium-hero {
      direction: rtl;
      text-align: right;
    }

    html[lang="ur"] body[data-mode="premium"] #premiumMode .premium-hero > div {
      direction: rtl;
      text-align: right;
    }

    html[lang="ur"] body[data-mode="premium"] #premiumMode .premium-hero > div > .eyebrow {
      text-align: right;
      letter-spacing: 0 !important;
      font-family: "Noto Nastaliq Urdu", "Segoe UI", Tahoma, sans-serif !important;
      font-size: .84rem;
      line-height: 1.9;
    }

    html[lang="ur"] body[data-mode="premium"] #premiumMode .premium-hero h2 {
      max-width: 100% !important;
      font-family: "Noto Nastaliq Urdu", "Segoe UI", Tahoma, sans-serif !important;
      font-size: clamp(2.25rem, 4.1vw, 4rem) !important;
      line-height: 1.88 !important;
      letter-spacing: 0 !important;
      text-align: right !important;
      overflow-wrap: normal !important;
      word-break: normal !important;
      padding-block: .12em .24em;
    }

    html[lang="ur"] body[data-mode="premium"] #premiumMode .premium-hero .muted {
      max-width: 100% !important;
      font-family: "Noto Nastaliq Urdu", "Segoe UI", Tahoma, sans-serif !important;
      font-size: 1rem !important;
      line-height: 1.95 !important;
      letter-spacing: 0 !important;
      text-align: right !important;
      overflow-wrap: normal !important;
      word-break: normal !important;
    }

    html[lang="ur"] body[data-mode="premium"] #premiumMode .premium-hero button,
    html[lang="ur"] body[data-mode="premium"] #premiumMode .premium-toolbar span,
    html[lang="ur"] body[data-mode="premium"] #premiumMode .premium-card .category,
    html[lang="ur"] body[data-mode="premium"] #premiumMode .premium-card .card-meta,
    html[lang="ur"] body[data-mode="premium"] #premiumMode .premium-card .premium-tag,
    html[lang="ur"] body[data-mode="premium"] #premiumMode .news-pager button,
    html[lang="ur"] body[data-mode="premium"] #premiumMode .section-news-pager button {
      font-family: "Noto Nastaliq Urdu", "Segoe UI", Tahoma, sans-serif !important;
      font-size: .84rem !important;
      line-height: 1.9 !important;
      letter-spacing: 0 !important;
    }

    html[lang="ur"] body[data-mode="premium"] #premiumMode .premium-toolbar {
      direction: rtl;
      justify-content: flex-start;
    }

    html[lang="ur"] body[data-mode="premium"] #premiumMode .premium-grid {
      direction: rtl;
    }

    html[lang="ur"] body[data-mode="premium"] #premiumMode .premium-card {
      direction: rtl;
      text-align: right;
    }

    html[lang="ur"] body[data-mode="premium"] #premiumMode .premium-card h3 {
      width: 100%;
      max-width: 100%;
      font-family: "Noto Nastaliq Urdu", "Segoe UI", Tahoma, sans-serif !important;
      font-size: 1.2rem !important;
      line-height: 2 !important;
      font-weight: 600;
      letter-spacing: 0 !important;
      text-align: right !important;
      padding-block: .1em .2em;
      overflow-wrap: normal !important;
      word-break: normal !important;
    }

    html[lang="ur"] body[data-mode="premium"] #premiumMode .premium-card p {
      font-family: "Noto Nastaliq Urdu", "Segoe UI", Tahoma, sans-serif !important;
      font-size: .98rem !important;
      line-height: 1.92 !important;
      letter-spacing: 0 !important;
      text-align: right !important;
      overflow-wrap: normal !important;
      word-break: normal !important;
    }

    html[lang="ur"] body[data-mode="premium"] #premiumMode .premium-card .card-top,
    html[lang="ur"] body[data-mode="premium"] #premiumMode .premium-card .card-meta {
      direction: rtl;
      justify-content: flex-start;
      text-align: right;
    }

    /* The shared Popular News panel already has a dark editorial palette.
       Keep the Premium reader panel matched to the same dark colour family. */
    body[data-mode="premium"] #mostReadSection {
      border-color: #334255;
      background: linear-gradient(145deg, #10161f, #172333);
      color: #f6f8fc;
    }

    body[data-mode="premium"] #mostReadSection .most-read-heading h2 {
      color: #f6f8fc;
    }

    body[data-mode="premium"] #mostReadSection .most-read-heading p,
    body[data-mode="premium"] #mostReadSection .most-read-status,
    body[data-mode="premium"] #mostReadSection .most-read-category,
    body[data-mode="premium"] #mostReadSection .most-read-card-copy > span:last-child {
      color: #b2bdcc;
    }

    body[data-mode="premium"] #mostReadSection .most-read-periods button {
      min-height: 36px;
      line-height: 1.4;
    }

    body[data-mode="premium"] #mostReadSection .most-read-card strong {
      font-size: .96rem;
      line-height: 1.45;
    }

    html[lang="ur"] body[data-mode="premium"] #mostReadSection,
    html[lang="ur"] body[data-mode="premium"] #mostReadSection .most-read-heading,
    html[lang="ur"] body[data-mode="premium"] #mostReadSection .most-read-card {
      direction: rtl;
      text-align: right;
    }

    html[lang="ur"] body[data-mode="premium"] #mostReadSection .most-read-card strong {
      font-family: "Noto Nastaliq Urdu", "Segoe UI", Tahoma, sans-serif !important;
      font-size: .98rem !important;
      line-height: 1.95 !important;
    }

    html[lang="ur"] body[data-mode="premium"] #mostReadSection .most-read-periods button {
      font-family: "Noto Nastaliq Urdu", "Segoe UI", Tahoma, sans-serif !important;
      font-size: .78rem;
      line-height: 1.9;
    }

    @media (min-width: 1600px) {
      body[data-mode="premium"] #premiumMode .premium-grid {
        grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
      }
    }

    @media (min-width: 761px) and (max-width: 1100px) {
      body[data-mode="premium"] #premiumMode .premium-hero {
        grid-template-columns: minmax(0, 1fr);
        grid-template-rows: auto auto;
        gap: 14px;
        padding-bottom: 24px;
      }

      body[data-mode="premium"] #premiumMode .premium-hero > div {
        grid-column: 1;
        grid-row: 1;
      }

      body[data-mode="premium"] #premiumMode .premium-hero > button,
      body[data-mode="premium"] #premiumMode .premium-hero > .secondary {
        grid-column: 1;
        grid-row: 2;
        justify-self: start;
      }

      body[data-mode="premium"] #premiumMode .premium-hero h2 {
        font-size: clamp(2.55rem, 5vw, 4.3rem) !important;
        line-height: 1.1 !important;
      }

      body[data-mode="premium"] #premiumMode .premium-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
      }
    }

    @media (max-width: 760px) {
      body[data-mode="premium"] #premiumMode.premium-mode {
        width: 100vw !important;
        max-width: 100vw !important;
        margin-left: calc(50% - 50vw) !important;
        margin-right: 0 !important;
        padding: clamp(28px, 7vw, 42px) max(14px, env(safe-area-inset-left)) 64px max(14px, env(safe-area-inset-right)) !important;
        min-height: calc(100dvh - 60px);
      }

      body[data-mode="premium"] #premiumMode .premium-hero {
        grid-template-columns: minmax(0, 1fr);
        grid-template-rows: auto auto;
        align-items: start;
        gap: 12px;
        padding-bottom: 22px;
      }

      body[data-mode="premium"] #premiumMode .premium-hero > div {
        grid-column: 1;
        grid-row: 1;
      }

      body[data-mode="premium"] #premiumMode .premium-hero h2 {
        max-width: 100% !important;
        font-size: clamp(2.05rem, 8.2vw, 3.25rem) !important;
        line-height: 1.14 !important;
      }

      body[data-mode="premium"] #premiumMode .premium-hero .muted {
        max-width: 100% !important;
        font-size: .98rem !important;
        line-height: 1.55 !important;
      }

      body[data-mode="premium"] #premiumMode .premium-hero > button,
      body[data-mode="premium"] #premiumMode .premium-hero > .secondary {
        grid-column: 1;
        grid-row: 2;
        justify-self: start;
        min-width: min(100%, 160px);
        min-height: 44px;
        padding: 9px 14px;
      }

      body[data-mode="premium"] #premiumMode .premium-toolbar {
        justify-content: flex-start;
        gap: 8px;
        margin: 18px auto 18px;
      }

      body[data-mode="premium"] #premiumMode .premium-toolbar span {
        min-height: 36px;
        padding: 7px 10px;
        font-size: .72rem;
      }

      body[data-mode="premium"] #premiumMode .premium-grid {
        grid-template-columns: minmax(0, 1fr) !important;
        gap: 14px;
        width: 100%;
      }

      body[data-mode="premium"] #premiumMode .premium-card {
        grid-column: 1 / -1 !important;
        padding: 18px 16px;
      }

      body[data-mode="premium"] #premiumMode .premium-card h3 {
        font-size: 1.32rem !important;
        line-height: 1.2 !important;
      }

      body[data-mode="premium"] #premiumMode .premium-card p {
        font-size: .98rem !important;
        line-height: 1.58 !important;
      }

      body[data-mode="premium"] #premiumMode .premium-news-pager,
      body[data-mode="premium"] #premiumMode .section-news-pager {
        gap: 6px;
      }
    }

    @media (max-width: 760px) {
      html[lang="ur"] body[data-mode="premium"] #premiumMode .premium-hero h2 {
        font-size: clamp(1.9rem, 7.8vw, 2.65rem) !important;
        line-height: 1.82 !important;
      }

      html[lang="ur"] body[data-mode="premium"] #premiumMode .premium-hero .muted {
        font-size: .94rem !important;
        line-height: 1.92 !important;
      }

      html[lang="ur"] body[data-mode="premium"] #premiumMode .premium-card h3 {
        font-size: 1.13rem !important;
        line-height: 2 !important;
      }

      html[lang="ur"] body[data-mode="premium"] #premiumMode .premium-card p {
        font-size: .94rem !important;
        line-height: 1.9 !important;
      }
    }

    @media (max-width: 380px) {
      body[data-mode="premium"] #premiumMode .premium-hero h2 {
        font-size: 2rem !important;
      }

      body[data-mode="premium"] #premiumMode .premium-card {
        padding: 16px 14px;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      body[data-mode="premium"] #premiumMode .premium-card,
      body[data-mode="premium"] #premiumMode .premium-toolbar span {
        animation: none !important;
        transition: none !important;
      }
    }
  `;
  document.head.appendChild(style);
}

function formatDate(date, lang) {
  return new Date(`${date}T12:00:00`).toLocaleDateString(lang === 'ur' ? 'ur-PK' : 'en-PK', { dateStyle:'medium' });
}

function renderPremiumCards(posts, lang) {
  const grid = qs('#premiumGrid');
  if (!grid) return;
  const cards = Array.isArray(posts) ? posts : [];
  if (!cards.length) {
    grid.innerHTML = '<div class="premium-gate"><span class="premium-gate-kicker">Edition unavailable</span><h3>No stories for this edition.</h3><p>Please choose another date from the editions below.</p></div>';
    return;
  }
  grid.innerHTML = cards.slice(0,5).map((p, index) => {
    const title = lang === 'ur' ? p.title_ur : p.title_en;
    const text = lang === 'ur' ? p.excerpt_ur : p.excerpt_en;
    const sourceUrl = safeHttps(p.source_url);
    const source = sourceUrl && p.source_name
      ? `<a href="${sourceUrl.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\"/g,'&quot;').replace(/'/g,'&#39;')}" target="_blank" rel="noopener noreferrer">${String(p.source_name).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\"/g,'&quot;').replace(/'/g,'&#39;')}</a>`
      : escapeHtml(p.source_name || '');
    const loading = index < 2 ? 'eager' : 'lazy';
    const priority = index < 2 ? ' fetchpriority="high"' : '';
    const safeTitle = String(title ?? '').replace(/[&<>\"']/g, x => ({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[x]));
    const safeText = String(text ?? '').replace(/[&<>\"']/g, x => ({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[x]));
    const safeCategory = String(p.category ?? '').replace(/[&<>\"']/g, x => ({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[x]));
    const imageUrl = safeImage(p.image_url);
    const image = imageUrl ? `<img src="${imageUrl.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\"/g,'&quot;').replace(/'/g,'&#39;')}" alt="${safeTitle}" loading="${loading}" decoding="async"${priority}>` : '';
    return `<article class="news-card premium-card" data-news-post-id="${String(p.id)}">${image}<div class="card-top"><span class="rank">0${Number(p.daily_rank)||0}</span><span class="category">${safeCategory}</span></div><h3>${safeTitle}</h3><p>${safeText}</p><div class="card-meta"><time>${formatDate(p.published_on || p.updated_at, lang)}</time>${source ? `<span class="meta-dot">·</span><span>${source}</span>` : ''}</div><span class="premium-tag">Premium mode</span></article>`;
  }).join('');
  window.__PNW_PREMIUM_POSTS = cards;
  window.dispatchEvent(new CustomEvent('pnw:premium-news-rendered', {
    detail: { posts: cards, section: 'latest', fromPremium: true }
  }));
}

function showEditionLoading(grid) {
  grid.innerHTML = '<div class="premium-gate edition-loading" aria-live="polite"><span class="premium-gate-kicker">Loading edition</span><h3>Switching news date…</h3><p>The selected edition is loading.</p></div>';
}

function renderPremiumPreview() {
  const grid = qs('#premiumGrid');
  if (!grid) return;
  grid.innerHTML = '<div class="premium-gate premium-preview-gate">' +
    '<span class="premium-gate-kicker">PREMIUM PREVIEW</span>' +
    '<h3>See what Premium adds.</h3>' +
    '<p>Premium news is available here only while your Premium access is active.</p>' +
    '<div class="preview-feature-grid">' +
    '<div><b>Deep brief</b><span>More context around each daily story.</span></div>' +
    '<div><b>Source context</b><span>Cleaner source details and easier reading.</span></div>' +
    '<div><b>Priority layout</b><span>A focused Premium workspace for deeper reading.</span></div>' +
    '</div>' +
    '<button class="primary" type="button" data-premium-preview-action>Manage Premium</button>' +
    '</div>';
  grid.querySelector('[data-premium-preview-action]')?.addEventListener('click', () => {
    if (!localStorage.getItem('pnw_token')) {
      qs('#accountButton')?.click();
      return;
    }
    loadManagementAndOpen();
  });
}

async function ensurePremiumAccess() {
  const token = localStorage.getItem('pnw_token') || '';
  if (!token) {
    window.__PNW_PREMIUM_ACCESS = { checked:true, active:false, owner:false };
    renderPremiumPreview();
    return false;
  }
  try {
    const r = await fetch('/api/me', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
    const data = await r.json().catch(() => ({}));
    const owner = Boolean(data.user?.isOwner);
    const active = owner || Boolean(data.subscription?.active);
    window.__PNW_PREMIUM_ACCESS = { checked:true, active, owner };
    if (!active) renderPremiumPreview();
    return active;
  } catch {
    window.__PNW_PREMIUM_ACCESS = { checked:true, active:false, owner:false };
    renderPremiumPreview();
    return false;
  }
}

async function loadPremiumEdition(date) {
  if (window.__PNW_CATEGORY_TABS_INITIALIZED) {
    if (window.__PNW_PREMIUM_ACCESS?.active !== true) renderPremiumPreview();
    return;
  }
  if (!(await ensurePremiumAccess())) return;
  const lang = document.documentElement.lang === 'ur' ? 'ur' : 'en';
  const grid = qs('#premiumGrid');
  if (!grid) return;
  const requestId = ++editionLoadSeq;
  const scrollY = window.scrollY;
  grid.setAttribute('aria-busy','true');
  const cached = editionCache.get(`${lang}:${date}`);
  if (cached) {
    renderPremiumCards(cached.posts || [], lang);
    const newsDate = qs('#newsDate');
    if (newsDate) newsDate.textContent = formatDate(cached.date || date, lang);
    syncPremiumPager();
    window.scrollTo({ top: scrollY, behavior:'auto' });
  } else {
    showEditionLoading(grid);
  }
  try {
    const token = localStorage.getItem('pnw_token') || '';
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const r = await fetch(`/api/news?lang=${encodeURIComponent(lang)}&date=${encodeURIComponent(date)}&includeDates=0`, { headers, cache:'no-store' });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || 'News request failed.');
    editionCache.set(`${lang}:${date}`, data);
    if (requestId !== editionLoadSeq || window.__PNW_CATEGORY_TABS_INITIALIZED) return;
    renderPremiumCards(data.posts || [], lang);
    const newsDate = qs('#newsDate');
    if (newsDate) newsDate.textContent = formatDate(data.date || date, lang);
    const currentPager = qs('#premiumNewsPager');
    const existingDates = currentPager ? [...currentPager.querySelectorAll('[data-premium-date]')].map(b => b.dataset.premiumDate) : [];
    syncPremiumPager();
    window.scrollTo({ top: scrollY, behavior:'auto' });
  } catch {
    if (requestId === editionLoadSeq) {
      grid.innerHTML = '<div class="premium-gate"><span class="premium-gate-kicker">Edition unavailable</span><h3>Could not load this edition.</h3><p>Please try another date.</p></div>';
      window.scrollTo({ top: scrollY, behavior:'auto' });
    }
  } finally {
    if (requestId === editionLoadSeq) grid.setAttribute('aria-busy','false');
  }
}

function syncPremiumPager(){const old=document.querySelector('#premiumNewsPager,.premium-news-pager');if(old)old.remove();}

async function initialPremiumPager() {
  premiumPagerInitialized = true;
  syncPremiumPager();
}

function loadManagementAndOpen() {
  if (typeof window.PNW_PREMIUM_MANAGE === 'function') return window.PNW_PREMIUM_MANAGE();
  const existing = document.querySelector('script[data-pnw-premium-management]');
  if (existing) return;
  const script = document.createElement('script');
  script.src = '/premium-management-v2.js?v=20261217-payment-review';
  script.dataset.pnwPremiumManagement = 'true';
  script.onload = () => window.PNW_PREMIUM_MANAGE?.();
  script.onerror = () => {
    script.remove();
    const toast = qs('#toast');
    if (toast) { toast.textContent='Premium management could not be loaded. Please try again.'; toast.className='toast error'; toast.classList.remove('hidden'); }
  };
  document.head.appendChild(script);
}

function installPremiumInteractionGuard() {
  if (window.__pnwPremiumInteractionGuard) return;
  window.__pnwPremiumInteractionGuard = true;
  document.addEventListener('click', e => {
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;
    const manage = target.closest('#premiumMode .premium-hero [data-action="subscribe"]');
    if (manage) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!localStorage.getItem('pnw_token')) {
        qs('#accountButton')?.click();
        return;
      }
      loadManagementAndOpen();
      return;
    }
  }, true);
}

function start() {
  installPremiumFixes();
  installPremiumInteractionGuard();
  // Preload only after verified Premium access so the mode switch can reuse the ready edition without waiting.
  window.addEventListener('pnw:premium-access-ready', () => {
    if (window.__PNW_CATEGORY_TABS_INITIALIZED) {
      if (window.__PNW_PREMIUM_ACCESS?.active !== true) renderPremiumPreview();
      return;
    }
    if (window.__PNW_PREMIUM_ACCESS?.active !== true) return;
    const date = localStorage.getItem('pnw_selected_news_date') || karachiToday();
    window.__PNW_PREMIUM_PRELOADING = true;
    loadPremiumEdition(date).finally(() => { window.__PNW_PREMIUM_PRELOADING = false; });
  });
  if (window.__PNW_PREMIUM_ACCESS?.active === true) {
    const date = localStorage.getItem('pnw_selected_news_date') || karachiToday();
    window.__PNW_PREMIUM_PRELOADING = true;
    loadPremiumEdition(date).finally(() => { window.__PNW_PREMIUM_PRELOADING = false; });
  } else if (window.__PNW_PREMIUM_ACCESS?.checked === true || !localStorage.getItem('pnw_token')) {
    renderPremiumPreview();
  }
  const modeObserver = new MutationObserver(() => {
    if (document.body?.dataset.mode !== 'premium') return;
    if (window.__PNW_CATEGORY_TABS_INITIALIZED) {
      if (window.__PNW_PREMIUM_ACCESS?.active !== true) renderPremiumPreview();
      return;
    }
    if (window.__PNW_PREMIUM_PRELOADING) return;
    const date = localStorage.getItem('pnw_selected_news_date') || karachiToday();
    if (window.__PNW_PREMIUM_ACCESS?.active !== true) loadPremiumEdition(date);
    else if (!qs('#premiumGrid .premium-card')) loadPremiumEdition(date);
  });
  modeObserver.observe(document.body, { attributes:true, attributeFilter:['data-mode'] });
  window.addEventListener('pnw:premium-date-search', event => {
    const date = event.detail?.date;
    if (date) loadPremiumEdition(date);
  });
  initialPremiumPager();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once:true });
else start();
})();
