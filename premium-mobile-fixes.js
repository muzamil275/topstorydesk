(() => {
'use strict';

const qs = s => document.querySelector(s);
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
    body[data-mode="premium"] .premium-mode{width:100%;max-width:100%;box-sizing:border-box;}
    body[data-mode="premium"] .premium-mode .premium-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));width:100%;max-width:100%;margin-left:auto;margin-right:auto;}body[data-mode="premium"] .premium-mode .premium-card{grid-column:span 1;box-sizing:border-box;}
    #premiumMode .premium-grid{grid-template-columns:repeat(3,minmax(0,1fr))!important;}
    body[data-mode="premium"] .premium-mode .premium-card{min-width:0;max-width:100%;}
    body[data-mode="premium"] .premium-mode .premium-card h3{overflow-wrap:anywhere;}
    body[data-mode="premium"] .premium-mode .premium-card p{overflow-wrap:anywhere;}
    body[data-mode="premium"] .premium-mode .premium-card .card-meta{overflow-wrap:anywhere;}
    body[data-mode="premium"] .premium-mode .premium-card img{max-width:100%;object-position:center center;display:block;}
    body[data-mode="premium"] .premium-mode .premium-toolbar{justify-content:center;align-items:center;}
    body[data-mode="premium"] .premium-mode{overflow:visible!important;overflow-x:clip!important;touch-action:pan-y;overscroll-behavior-x:none;-webkit-overflow-scrolling:touch;}
    @media (max-width:980px){
      #premiumMode .premium-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important;}
    }
    @media (max-width:700px){
      body[data-mode="premium"] .premium-mode{width:auto;max-width:none;box-sizing:border-box;margin-inline:-16px;padding:40px max(16px,env(safe-area-inset-left)) 70px max(16px,env(safe-area-inset-right));min-height:calc(100dvh - 64px);}
      body[data-mode="premium"] .premium-mode .premium-hero{align-items:flex-start;flex-direction:column;gap:18px;padding-bottom:24px;}
      body[data-mode="premium"] .premium-mode .premium-hero h2{max-width:100%;overflow-wrap:anywhere;}
      body[data-mode="premium"] .premium-mode .premium-hero .muted{max-width:100%;}
      body[data-mode="premium"] .premium-mode .premium-toolbar{margin:18px auto 16px;gap:7px;width:100%;justify-content:center;}
      #premiumMode .premium-grid{grid-template-columns:minmax(0,1fr)!important;}
      body[data-mode="premium"] .premium-mode .premium-grid{gap:12px;width:100%;max-width:none;margin-left:auto;margin-right:auto;justify-items:stretch;}
      body[data-mode="premium"] .premium-mode .premium-card{grid-column:1 / -1;min-height:0;width:100%;padding:18px;border-radius:12px;overflow:hidden;}
      body[data-mode="premium"] .premium-mode .premium-card .news-image-wrap{width:100%;max-width:100%;margin:0 0 16px;overflow:hidden;}
      body[data-mode="premium"] .premium-mode .premium-card img{display:block;width:100%!important;max-width:100%!important;height:auto!important;aspect-ratio:16/9;object-fit:cover!important;object-position:center center!important;margin:0!important;}
      body[data-mode="premium"] .premium-mode .premium-card h3{overflow-wrap:anywhere;}
      body[data-mode="premium"] .premium-mode .premium-card p{overflow-wrap:anywhere;}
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


  function channelPromo(language) {
    const ur = language === 'ur';
    return `<aside class="news-channel-promo"><strong>${ur ? '🎁 مفت پریمیم سافٹ ویئر، ایپس، گیمز اور کورسز حاصل کریں' : '🎁 Looking for free premium software, apps, games, courses and more?'}</strong><p>${ur ? 'ہمارے WhatsApp چینل' : 'Join our WhatsApp channel'} <b>All Premium Softwares for Free</b> ${ur ? 'کو جوائن کریں اور مفت ڈیجیٹل وسائل اور اپڈیٹس حاصل کریں!' : 'and explore exciting free resources and updates!'}</p><a href="https://chat.whatsapp.com/BVe2FxAgmlB2onijMWabwY" target="_blank" rel="noopener noreferrer">${ur ? 'WhatsApp چینل جوائن کریں' : 'Join the WhatsApp channel'}</a></aside>`;
  }

function renderPremiumCards(posts, lang) {
  const grid = qs('#premiumGrid');
  if (!grid) return;
  const cards = Array.isArray(posts) ? posts : [];
  if (!cards.length) {
    grid.innerHTML = '<div class="premium-gate"><span class="premium-gate-kicker">Edition unavailable</span><h3>No stories for this edition.</h3><p>Please choose another date from the editions below.</p></div>';
    window.dispatchEvent(new CustomEvent('pnw:premium-news-rendered',{detail:{posts:[]}}));
    return;
  }
  grid.innerHTML = cards.slice(0,25).map((p, index) => {
    const title = lang === 'ur' ? p.title_ur : p.title_en;
    const text = lang === 'ur' ? p.excerpt_ur : p.excerpt_en;
    const source = p.source_url && p.source_name
      ? `<a href="${String(p.source_url).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\"/g,'&quot;').replace(/'/g,'&#39;')}" target="_blank" rel="noopener noreferrer">${String(p.source_name).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\"/g,'&quot;').replace(/'/g,'&#39;')}</a>`
      : (p.source_name ? String(p.source_name) : '');
    const loading = index < 2 ? 'eager' : 'lazy';
    const priority = index < 2 ? ' fetchpriority="high"' : '';
    const safeTitle = String(title ?? '').replace(/[&<>\"']/g, x => ({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[x]));
    const safeText = String(text ?? '').replace(/[&<>\"']/g, x => ({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[x]));
    const safeCategory = String(p.category ?? '').replace(/[&<>\"']/g, x => ({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[x]));
    const image = p.image_url ? `<img src="${String(p.image_url).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\"/g,'&quot;').replace(/'/g,'&#39;')}" alt="${safeTitle}" loading="${loading}" decoding="async"${priority} onerror="this.onerror=null;this.src='/api/news-image?id=${encodeURIComponent(p.id)}'">` : '';
    return `<article class="news-card premium-card">${image}<div class="card-top"><span class="rank">0${Number(p.daily_rank)||0}</span><span class="category">${safeCategory}</span></div><h3><a href="${lang==='ur'?'/ur/story/':'/story/'}${encodeURIComponent(p.id)}">${safeTitle}</a></h3><p>${safeText}</p>${channelPromo(lang)}<div class="card-meta"><time>${formatDate(p.published_on || p.updated_at, lang)}</time>${source ? `<span class="meta-dot">·</span><span>${source}</span>` : ''}</div><span class="premium-tag">Premium mode</span></article>`;
  }).join('');
  window.dispatchEvent(new CustomEvent('pnw:premium-news-rendered',{detail:{posts:cards}}));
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
  grid.querySelector('[data-premium-preview-action]')?.addEventListener('click', loadManagementAndOpen);
}

async function ensurePremiumAccess() {
  const known = window.__PNW_PREMIUM_ACCESS;
  if (known?.checked === true) {
    if (known.active !== true) renderPremiumPreview();
    return known.active === true;
  }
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
    if (requestId !== editionLoadSeq) return;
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
  script.src = '/premium-management-v2.js?v=20260920d';
  script.dataset.pnwPremiumManagement = 'true';
  script.onload = () => window.PNW_PREMIUM_MANAGE?.();
  script.onerror = () => {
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
    if (window.__PNW_PREMIUM_ACCESS?.active !== true) return;
    const date = localStorage.getItem('pnw_selected_news_date') || new Date().toISOString().slice(0,10);
    window.__PNW_PREMIUM_PRELOADING = true;
    loadPremiumEdition(date).finally(() => { window.__PNW_PREMIUM_PRELOADING = false; });
  });
  if (window.__PNW_PREMIUM_ACCESS?.active === true) {
    const date = localStorage.getItem('pnw_selected_news_date') || new Date().toISOString().slice(0,10);
    window.__PNW_PREMIUM_PRELOADING = true;
    loadPremiumEdition(date).finally(() => { window.__PNW_PREMIUM_PRELOADING = false; });
  }
  const modeObserver = new MutationObserver(() => {
    if (document.body?.dataset.mode !== 'premium') return;
    if (window.__PNW_PREMIUM_PRELOADING) return;
    const date = localStorage.getItem('pnw_selected_news_date') || new Date().toISOString().slice(0,10);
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
