(() => {
  'use strict';

  const q = s => document.querySelector(s);
  const esc = v => String(v ?? '').replace(/[&<>\"']/g, x => ({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[x]));
  const safeHttps = value => { try { const url = new URL(String(value || '')); return url.protocol === 'https:' && !url.username && !url.password ? url.href : ''; } catch { return ''; } };
  const safeImageUrl = value => {
    const image = String(value || '').trim();
    if (/^\/api\/news-image\?id=[1-9]\d{0,18}$/.test(image)) return image;
    return safeHttps(image);
  };
  const lang = () => document.documentElement.lang === 'ur' ? 'ur' : 'en';
  const categoryLabel = value => lang()==='ur' ? ({Pakistan:'پاکستان',World:'دنیا',Business:'کاروبار',Economy:'معیشت',Technology:'ٹیکنالوجی',Sports:'کھیل',Explainers:'وضاحتی مضامین','Fact Check':'حقائق کی جانچ','Punjab & Industry':'پنجاب اور صنعت',Environment:'ماحولیات',Education:'تعلیم','Energy & Economy':'توانائی اور معیشت','Energy & Investment':'توانائی اور سرمایہ کاری',Climate:'موسمیات',Diplomacy:'سفارت کاری','Public Safety':'عوامی تحفظ',Aviation:'ہوابازی',Competition:'مسابقت','5G Connectivity':'پانچویں نسل کی رابطہ کاری','Climate Explainer':'موسمیاتی وضاحت'}[value]||value||''):(value||'');
  const sourceLabel = value => lang()==='ur' ? ({Dawn:'ڈان','The News':'دی نیوز',Reuters:'رائٹرز','Associated Press':'ایسوسی ایٹڈ پریس','Dunya News':'دنیا نیوز',HEC:'اعلیٰ تعلیمی کمیشن','Google Trends':'گوگل کے مقبول تلاش کے رجحانات'}[value]||value||''):(value||'');
  const formatDate = d => new Date(`${d}T12:00:00`).toLocaleDateString(lang() === 'ur' ? 'ur-PK' : 'en-PK', { dateStyle: 'medium' });
  const validCalendarDate = value => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
    if (!m) return false;
    const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]);
  };

  function styles() {
    if (q('#dateSearchStyles')) return;
    const s = document.createElement('style');
    s.id = 'dateSearchStyles';
    s.textContent = `.date-search-controls{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:start;gap:8px 10px;width:100%;margin:0 0 16px}.date-search-controls .date-search-custom,.date-search-controls .date-search-available{display:contents}.date-search-controls label{display:flex;flex-direction:column;gap:4px;font-size:.72rem;font-weight:800;opacity:.75;grid-row:1;min-width:0}.date-search-controls .date-search-custom label{grid-column:1}.date-search-controls .date-search-available label{grid-column:2}.date-search-controls input,.date-search-controls select{height:40px;display:block;width:100%;min-width:0;border:1px solid rgba(127,120,109,.22);border-radius:10px;padding:0 10px;background:transparent;color:inherit;font:inherit}.date-search-controls button{height:40px;min-height:40px;padding:0 15px;display:inline-flex;align-items:center;justify-content:center;white-space:nowrap;width:100%;grid-row:2}.date-search-controls [data-date-custom-search]{grid-column:1}.date-search-controls [data-date-available-search]{grid-column:2}.main-nav .text-button{transform:translateY(-1px)}#newsGrid .news-card{user-select:text;-webkit-user-select:text}@media(max-width:600px){.date-search-controls{align-items:stretch;gap:8px}.date-search-controls label{min-width:0}.date-search-controls input,.date-search-controls select{width:100%;min-width:0}.date-search-controls button{width:100%;padding:0 8px}}`;
    document.head.appendChild(s);
  }

  let editionRequestSeq = 0;
  let pendingEditionDate = '';

  document.addEventListener('pnw:basic-date-search-cancel', () => {
    editionRequestSeq += 1;
    pendingEditionDate = '';
  });

  async function fetchEdition(date) {
    const grid = q('#newsGrid');
    const requestLang = lang();
    const requestSeq = ++editionRequestSeq;
    const isCurrentRequest = () => requestSeq === editionRequestSeq && requestLang === lang() &&
      document.body?.dataset.mode !== 'premium' &&
      (!document.body?.dataset.newsSection || document.body.dataset.newsSection === 'latest');
    if (!grid || !validCalendarDate(date)) return;
    pendingEditionDate = date;
    grid.setAttribute('aria-busy', 'true');
    grid.innerHTML = '<article class="loading-card skeleton-card"><span></span><span></span><span></span></article>';
    try {
      const token = localStorage.getItem('pnw_token') || '';
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const r = await fetch(`/api/news?lang=${encodeURIComponent(requestLang)}&date=${encodeURIComponent(date)}`, { headers, cache: 'no-store' });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'News request failed.');
      if (!isCurrentRequest()) return;
      pendingEditionDate = '';
      const posts = Array.isArray(d.posts) ? d.posts : [];
      const actualDate = d.date || date;
      const dateEl = q('#newsDate');
      if (dateEl) dateEl.textContent = actualDate ? formatDate(actualDate) : formatDate(date);
      if (!posts.length && !d.isLatestAvailable) {
        grid.innerHTML = '<div class="loading-card" role="status"><p>'+(lang()==='ur'?'یہ شمارہ دستیاب نہیں، کوئی دوسری تاریخ منتخب کریں۔':'Edition unavailable — pick another date.')+'</p></div>';
      } else if (!posts.length) {
        grid.innerHTML = '<div class="loading-card">'+(lang()==='ur'?'اس تاریخ کے لیے کوئی خبر شائع نہیں ہوئی۔':'No stories were published for this date.')+'</div>';
      } else {
        grid.innerHTML = posts.map(p => {
          const title = requestLang === 'ur' ? p.title_ur : p.title_en;
          const text = requestLang === 'ur' ? p.excerpt_ur : p.excerpt_en;
          const sourceUrl = safeHttps(p.source_url);
          const source = sourceUrl && p.source_name ? `<a href="${esc(sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(p.source_name)}</a>` : esc(sourceLabel(p.source_name || ''));
          const imageUrl = safeImageUrl(p.image_url);
          const image = imageUrl ? `<img src="${esc(imageUrl)}" alt="${esc(title)}" loading="eager" decoding="async" fetchpriority="high" referrerpolicy="no-referrer">` : '';
          return `<article class="news-card" data-news-post-id="${esc(p.id)}" data-history-title="${esc(title)}"><div class="news-image-wrap">${image}</div><div class="card-top"><span class="rank">0${esc(p.daily_rank)}</span><span class="category">${esc(categoryLabel(p.category))}</span></div><h3>${esc(title)}</h3><p>${esc(text)}</p><div class="card-meta"><time>${esc(formatDate(p.published_on))}</time>${source ? `<span class="meta-dot">·</span><span>${source}</span>` : ''}</div></article>`;
        }).join('');
      }
      window.__PNW_USER_SELECTED_DATE = actualDate;
      localStorage.setItem('pnw_selected_news_date', actualDate);
      window.dispatchEvent(new CustomEvent('pnw:news-edition',{detail:{date:actualDate,posts}}));
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    } catch (error) {
      if (!isCurrentRequest()) return;
      const message = lang() === 'ur'
        ? 'یہ ایڈیشن لوڈ نہیں ہو سکا۔ دوبارہ کوشش کریں۔'
        : 'Couldn’t load this edition. Please try again.';
      grid.innerHTML = `<div class="loading-card error" role="alert"><div><p>${esc(message)}</p></div></div>`;
    } finally {
      if (isCurrentRequest()) grid.setAttribute('aria-busy', 'false');
    }
  }

  function protectSelectedEdition() {
    const grid = q('#newsGrid');
    if (!grid || grid.__pnwEditionGuard) return;
    grid.__pnwEditionGuard = true;
    let lastGoodHTML = '';
    let lastGoodDate = '';
    let restoring = false;
    const capture = () => {
      const cards = grid.querySelectorAll('.news-card');
      if (cards.length) {
        lastGoodHTML = grid.innerHTML;
        lastGoodDate = localStorage.getItem('pnw_selected_news_date') || '';
      }
    };
    capture();
    const observer = new MutationObserver(() => {
      if (restoring) return;
      capture();
      if (!lastGoodHTML || !lastGoodDate) return;
      if (grid.querySelector('.news-card')) return;
      const selected = localStorage.getItem('pnw_selected_news_date') || '';
      if (!selected || selected !== lastGoodDate) return;
      const text = (grid.textContent || '').trim().toLowerCase();
      if (!text.includes('no stories') && !text.includes('today')) return;
      restoring = true;
      queueMicrotask(() => {
        if (localStorage.getItem('pnw_selected_news_date') === lastGoodDate && !grid.querySelector('.news-card')) grid.innerHTML = lastGoodHTML;
        restoring = false;
      });
    });
    observer.observe(grid,{childList:true,subtree:true});
  }

  function setupGuardWhenReady() {
    const run = () => protectSelectedEdition();
    if (q('#newsGrid')) run();
    else setTimeout(run, 500);
  }

  let availableDatesPromise = null;
  let availableDatesLoadedAt = 0;
  const AVAILABLE_DATES_CACHE_MS = 60 * 1000;
  function getDates() {
    if (availableDatesPromise && Date.now() - availableDatesLoadedAt < AVAILABLE_DATES_CACHE_MS) return availableDatesPromise;
    availableDatesPromise = null;
    availableDatesLoadedAt = Date.now();
    availableDatesPromise = (async () => {
      try {
        const r = await fetch(`/api/news?lang=${encodeURIComponent(lang())}&includeDates=1&datesOnly=1`, { cache: 'no-store' });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || !Array.isArray(d.availableDates)) throw new Error('Available editions could not be loaded.');
        return d.availableDates;
      } catch {
        availableDatesPromise = null;
        return [];
      }
    })();
    return availableDatesPromise;
  }

  async function refreshAvailableDateSelects() {
    const dates = await getDates();
    document.querySelectorAll('.date-search-controls select').forEach(select => {
      const prompt = select.dataset.prompt || (lang() === 'ur' ? 'ایڈیشن منتخب کریں' : 'Select an edition');
      const usableDates = dates.filter(date => validCalendarDate(date) && date >= MIN_EDITION_DATE && date <= pakistanToday());
      const previousValue = select.value;
      select.innerHTML = `<option value="">${esc(prompt)}</option>${usableDates.map(date => `<option value="${esc(date)}">${esc(formatDate(date))}</option>`).join('')}`;
      if (usableDates.includes(previousValue)) select.value = previousValue;
    });
  }

  window.addEventListener('online', () => {
    availableDatesPromise = null;
    availableDatesLoadedAt = 0;
    refreshAvailableDateSelects();
    if (pendingEditionDate && document.body?.dataset.mode !== 'premium' &&
        (!document.body?.dataset.newsSection || document.body.dataset.newsSection === 'latest')) {
      document.dispatchEvent(new CustomEvent('pnw:basic-date-search-start', { detail: { date: pendingEditionDate } }));
      fetchEdition(pendingEditionDate);
    }
  });

  function pakistanToday() {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Karachi',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date());
  }

  const MIN_EDITION_DATE = '2026-09-01';

  function makeControls(id, premium = false) {
    if (q(id)) return;
    const target = premium ? q('#premiumGrid') : q('#newsGrid');
    if (!target) return;
    const wrap = document.createElement('div');
    wrap.id = id.slice(1);
    wrap.className = 'date-search-controls';
    const dateLabel = lang() === 'ur' ? 'حسبِ منشا تاریخ' : 'Custom date';
    const editionsLabel = lang() === 'ur' ? 'دستیاب ایڈیشنز' : 'Available editions';
    const selectPrompt = lang() === 'ur' ? 'ایڈیشن منتخب کریں' : 'Select an edition';
    const searchLabel = lang() === 'ur' ? 'تلاش' : 'Search';
    wrap.innerHTML =
      `<div class="date-search-custom"><label>${dateLabel}<input type="date" min="${MIN_EDITION_DATE}" max="${pakistanToday()}" aria-label="${dateLabel}"></label><button class="secondary" type="button" data-date-custom-search>${searchLabel}</button></div>` +
      `<div class="date-search-available"><label>${editionsLabel}<select aria-label="${editionsLabel}"><option value="">${selectPrompt}</option></select></label><button class="secondary" type="button" data-date-available-search>${searchLabel}</button></div>`;
    target.insertAdjacentElement('beforebegin', wrap);
    const input = wrap.querySelector('input'), select = wrap.querySelector('select');
    const customButton = wrap.querySelector('[data-date-custom-search]');
    const availableButton = wrap.querySelector('[data-date-available-search]');
    input.min = MIN_EDITION_DATE;
    input.max = pakistanToday();
    input.addEventListener('focus', () => { input.max = pakistanToday(); });
    select.dataset.prompt = selectPrompt;
    refreshAvailableDateSelects();
    if (premium) window.addEventListener('pnw:premium-access-ready', refreshAvailableDateSelects);

    const searchDate = date => {
      if (!date) {
        input.setCustomValidity(lang() === 'ur' ? 'براہِ کرم پہلے تاریخ منتخب کریں۔' : 'Please choose a date first.');
        input.reportValidity();
        return;
      }
      const maxDate = pakistanToday();
      input.max = maxDate;
      if (!validCalendarDate(date) || date < MIN_EDITION_DATE || date > maxDate) {
        input.setCustomValidity(lang() === 'ur'
          ? 'صرف 1 ستمبر 2026 سے آج تک کی تاریخ منتخب کریں۔'
          : 'Please select a date from 1 September 2026 through today.');
        input.reportValidity();
        return;
      }
      input.setCustomValidity('');
      const editionUrl = new URL(location.href);
      if (editionUrl.searchParams.get('date') !== date) {
        editionUrl.searchParams.set('date', date);
        history.pushState({ editionDate: date }, '', editionUrl.pathname + editionUrl.search + editionUrl.hash);
      }
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      if (premium) {
        window.dispatchEvent(new CustomEvent('pnw:premium-date-search', { detail: { date } }));
      } else {
        document.dispatchEvent(new CustomEvent('pnw:basic-date-search-start', { detail: { date } }));
        fetchEdition(date);
      }
      setTimeout(() => window.scrollTo({ top: 0, left: 0, behavior: 'instant' }), 350);
    };

    customButton.addEventListener('click', () => searchDate(input.value));
    availableButton.addEventListener('click', () => {
      const date = select.value;
      if (!date) {
        select.setCustomValidity(lang() === 'ur' ? 'براہِ کرم پہلے دستیاب ایڈیشن منتخب کریں۔' : 'Please select an available edition first.');
        select.reportValidity();
        return;
      }
      select.setCustomValidity('');
      searchDate(date);
    });
  }

  function setup() {
    styles();
    setupGuardWhenReady();
    makeControls('#pnwDateSearch', false);
    makeControls('#pnwPremiumDateSearch', true);
    document.dispatchEvent(new CustomEvent('pnw:date-search-controls-ready'));
  }

  document.addEventListener('pnw:language-changed', () => {
    ['#pnwDateSearch', '#pnwPremiumDateSearch'].forEach(id => {
      const existing = q(id);
      if (!existing) return;
      const dateValue = existing.querySelector('input')?.value || '';
      const editionValue = existing.querySelector('select')?.value || '';
      existing.remove();
      makeControls(id, id === '#pnwPremiumDateSearch');
      const replacement = q(id);
      if (!replacement) return;
      replacement.querySelector('input').value = dateValue;
      replacement.querySelector('select').value = editionValue;
    });
    document.dispatchEvent(new CustomEvent('pnw:date-search-controls-ready'));
  });

  function categoryTabsOwnEditionRouting() {
    return window.__PNW_CATEGORY_TABS_INITIALIZED === true;
  }

  function init() {
    const run = () => setTimeout(() => {
      setup();
      const requestedDate = new URLSearchParams(location.search).get('date') || '';
      if (!validCalendarDate(requestedDate) || requestedDate < MIN_EDITION_DATE || requestedDate > pakistanToday()) return;
      const basicInput = q('#pnwDateSearch input');
      const premiumInput = q('#pnwPremiumDateSearch input');
      if (basicInput) basicInput.value = requestedDate;
      if (premiumInput) premiumInput.value = requestedDate;
      localStorage.setItem('pnw_selected_news_date', requestedDate);
      if (categoryTabsOwnEditionRouting()) return;
      if (document.body?.dataset.mode === 'premium') {
        window.dispatchEvent(new CustomEvent('pnw:premium-date-search', { detail: { date: requestedDate } }));
      } else {
        document.dispatchEvent(new CustomEvent('pnw:basic-date-search-start', { detail: { date: requestedDate } }));
        fetchEdition(requestedDate);
      }
    }, 250);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run, { once: true });
    else run();
    window.addEventListener('popstate', () => {
      if (categoryTabsOwnEditionRouting()) return;
      const requestedDate = new URLSearchParams(location.search).get('date') || '';
      if (validCalendarDate(requestedDate) && requestedDate >= MIN_EDITION_DATE && requestedDate <= pakistanToday()) {
        localStorage.setItem('pnw_selected_news_date', requestedDate);
        if (document.body?.dataset.mode === 'premium') window.dispatchEvent(new CustomEvent('pnw:premium-date-search', { detail: { date: requestedDate } }));
        else fetchEdition(requestedDate);
      }
    });
  }
  init();
})();
