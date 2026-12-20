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
    body[data-mode="premium"] .premium-mode{width:100%;max-width:100%;box-sizing:border-box;}body[data-mode="premium"] .premium-mode .premium-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));width:100%;max-width:100%;margin-left:auto;margin-right:auto;}body[data-mode="premium"] .premium-mode .premium-card{grid-column:span 1;box-sizing:border-box;}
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
