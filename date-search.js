(() => {
  'use strict';

  const q = s => document.querySelector(s);
  const esc = v => String(v ?? '').replace(/[&<>\"']/g, x => ({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[x]));
  const lang = () => document.documentElement.lang === 'ur' ? 'ur' : 'en';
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
    s.textContent = `.date-search-controls{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:start;gap:8px 10px;width:100%;margin:0 0 16px}.date-search-controls .date-search-custom,.date-search-controls .date-search-available{display:contents}.date-search-controls label{display:flex;flex-direction:column;gap:4px;font-size:.72rem;font-weight:800;opacity:.75;grid-row:1;min-width:0}.date-search-controls .date-search-custom label{grid-column:1}.date-search-controls .date-search-available label{grid-column:2}.date-search-controls input,.date-search-controls select{height:40px;display:block;width:100%;min-width:0;border:1px solid rgba(127,120,109,.22);border-radius:10px;padding:0 10px;background:transparent;color:inherit;font:inherit}.date-search-controls button{height:40px;min-height:40px;padding:0 15px;display:inline-flex;align-items:center;justify-content:center;white-space:nowrap;width:100%;grid-row:2}.date-search-controls .date-search-submit{grid-column:1/-1;grid-row:2}.main-nav .text-button{transform:translateY(-1px)}#newsGrid .news-card{user-select:text;-webkit-user-select:text}@media(max-width:600px){.date-search-controls{align-items:stretch;gap:8px}.date-search-controls label{min-width:0}.date-search-controls input,.date-search-controls select{width:100%;min-width:0}.date-search-controls button{width:100%;padding:0 8px}}`;
    document.head.appendChild(s);
  }

  let editionRequestSeq = 0;

  async function fetchEdition(date) {
    const grid = q('#newsGrid');
    const requestLang = lang();
    const requestSeq = ++editionRequestSeq;
    if (!grid || !validCalendarDate(date)) return;
    grid.setAttribute('aria-busy', 'true');
    grid.innerHTML = '<article class="loading-card skeleton-card"><span></span><span></span><span></span></article>';
    try {
      const token = localStorage.getItem('pnw_token') || '';
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const r = await fetch(`/api/news?lang=${encodeURIComponent(requestLang)}&date=${encodeURIComponent(date)}`, { headers, cache: 'no-store' });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'News request failed.');
      if (requestSeq !== editionRequestSeq || requestLang !== lang()) return;
      const posts = Array.isArray(d.posts) ? d.posts.slice(0, 5) : [];
      const actualDate = d.date || date;
      const dateEl = q('#newsDate');
      if (dateEl) dateEl.textContent = actualDate ? formatDate(actualDate) : formatDate(date);
      if (!posts.length && !d.isLatestAvailable) {
        grid.innerHTML = '<div class="loading-card" role="status"><p>Edition unavailable — pick another date.</p></div>';
      } else if (!posts.length) {
        grid.innerHTML = '<div class="loading-card">No stories were published for this date.</div>';
      } else {
        grid.innerHTML = posts.map((p, i) => {
          const title = requestLang === 'ur' ? p.title_ur : p.title_en;
          const text = requestLang === 'ur' ? p.excerpt_ur : p.excerpt_en;
          const sourceName = requestLang === 'ur' ? ({'Dawn':'ڈان','The News':'دی نیوز','Pakistan Cricket Board':'پاکستان کرکٹ بورڈ','Associated Press':'ایسوسی ایٹڈ پریس','Yeni Şafak':'ینی شفق','Pakistan Press Information Department':'محکمہ اطلاعاتِ پاکستان'}[p.source_name] || p.source_name) : p.source_name; const source = p.source_url && sourceName ? `<a href="${esc(p.source_url)}" target="_blank" rel="noopener noreferrer">${esc(sourceName)}</a>` : esc(sourceName || '');
          const image = p.image_url ? `<img src="${esc(p.image_url)}" alt="${esc(title)}" width="1200" height="675" loading="${i===0?'eager':'lazy'}" decoding="async" fetchpriority="${i===0?'high':'auto'}" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='https://images.unsplash.com/photo-1504711434969-e33886168f5c?auto=format&fit=crop&w=1200&q=78'">` : '';
          return `<article class="news-card"><div class="news-image-wrap">${image}</div><div class="card-top"><span class="rank">0${esc(p.daily_rank)}</span><span class="category">${esc(p.category)}</span></div><h3><a href="${requestLang==='ur'?'/ur/story/':'/story/'}${encodeURIComponent(p.id)}">${esc(title)}</a></h3><p>${esc(text)}</p><div class="card-meta"><time>${esc(formatDate(p.published_on))}</time>${source ? `<span class="meta-dot">·</span><span>${source}</span>` : ''}</div></article>`;
        }).join('');
      }
      window.__PNW_USER_SELECTED_DATE = actualDate;
      localStorage.setItem('pnw_selected_news_date', actualDate);
      window.dispatchEvent(new CustomEvent('pnw:news-edition',{detail:{date:actualDate,posts}}));
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    } catch (error) {
      const premiumRequired = /Please sign in first|Premium access is required/i.test(error?.message || '');
      const message = premiumRequired
        ? (lang() === 'ur' ? 'پرانی خبریں دیکھنے کے لیے سائن اِن اور فعال پریمیم رسائی درکار ہے۔' : 'Historical editions require sign-in and active Premium access.')
        : (lang() === 'ur' ? 'یہ ایڈیشن لوڈ نہیں ہو سکا۔ دوبارہ کوشش کریں۔' : 'Couldn’t load this edition. Please try again.');
      grid.innerHTML = `<div class="loading-card error" role="alert"><div><p>${esc(message)}</p></div></div>`;
    } finally {
      grid.setAttribute('aria-busy', 'false');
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
  function getDates() {
    if (availableDatesPromise) return availableDatesPromise;
    availableDatesPromise = (async () => {
      try {
        const r = await fetch(`/api/news?lang=${encodeURIComponent(lang())}&includeDates=1&datesOnly=1`, { cache: 'no-store' });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) return [];
        return Array.isArray(d.availableDates) ? d.availableDates : [];
      } catch { return []; }
    })();
    return availableDatesPromise;
  }

  function pakistanToday() {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Karachi',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date());
  }

  const MIN_EDITION_DATE = '2026-09-04';

  function makeControls(id, premium = false) {
    if (q(id)) return;
    const target = premium ? q('#premiumGrid') : q('#newsGrid');
    if (!target) return;
    const wrap = document.createElement('div');
    wrap.id = id.slice(1);
    wrap.className = 'date-search-controls';
    wrap.innerHTML =
      `<div class="date-search-custom"><label><span class="date-search-label"></span><input type="date" min="${MIN_EDITION_DATE}" max="${pakistanToday()}"></label></div>` +
      `<div class="date-search-available"><label><span class="date-search-label"></span><select><option value=""></option></select></label></div><button class="secondary date-search-submit" type="button" data-date-search></button>`;
    target.insertAdjacentElement('beforebegin', wrap);
    const input = wrap.querySelector('input'), select = wrap.querySelector('select');
    const searchButton = wrap.querySelector('[data-date-search]');
    const minDate = MIN_EDITION_DATE;
    const maxDate = pakistanToday();
    let availableDates = [];
    const refreshLabels = () => {
      const ur = lang() === 'ur';
      const dateLabel = ur ? 'حسبِ منشا تاریخ' : 'Custom date';
      const editionsLabel = ur ? 'دستیاب ایڈیشنز' : 'Available editions';
      const selectPrompt = ur ? 'ایڈیشن منتخب کریں' : 'Select an edition';
      const searchLabel = ur ? 'فلٹر کریں' : 'Apply filters';
      const labels = wrap.querySelectorAll('.date-search-label');
      if (labels[0]) labels[0].textContent = dateLabel;
      if (labels[1]) labels[1].textContent = editionsLabel;
      input.setAttribute('aria-label', dateLabel);
      select.setAttribute('aria-label', editionsLabel);
      searchButton.textContent = searchLabel;
      searchButton.setAttribute('aria-label', searchLabel);
      select.innerHTML = `<option value="">${selectPrompt}</option>${availableDates.map(d => `<option value="${esc(d)}">${esc(formatDate(d))}</option>`).join('')}`;
      if (select.dataset.selectedDate && availableDates.includes(select.dataset.selectedDate)) select.value = select.dataset.selectedDate;
      wrap.dir = ur ? 'rtl' : 'ltr';
    };
    const loadAvailableDates = async () => {
      const dates = await getDates();
      availableDates = dates.filter(d => validCalendarDate(d) && d >= minDate && d <= maxDate);
      refreshLabels();
    };
    refreshLabels();
    loadAvailableDates();
    window.addEventListener('pnw:language-changed', refreshLabels);
    if (premium) window.addEventListener('pnw:premium-access-ready', loadAvailableDates);

    const searchDate = date => {
      if (!date) return;
      if (!validCalendarDate(date) || date < minDate || date > maxDate) {
        input.setCustomValidity(lang() === 'ur'
          ? 'صرف 4 ستمبر 2026 سے آج تک کی تاریخ منتخب کریں۔'
          : 'Please select a date from 4 September 2026 through today.');
        input.reportValidity();
        return;
      }
      input.setCustomValidity('');
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      if (premium) window.dispatchEvent(new CustomEvent('pnw:premium-date-search', { detail: { date } }));
      else fetchEdition(date);
      setTimeout(() => window.scrollTo({ top: 0, left: 0, behavior: 'instant' }), 350);
    };

    input.addEventListener('input', () => { if (input.value) select.value = ''; });
    select.addEventListener('change', () => { if (select.value) { input.value = ''; select.dataset.selectedDate = select.value; } else delete select.dataset.selectedDate; });
    searchButton.addEventListener('click', () => searchDate(input.value || select.value));
  }

  function setup() {
    styles();
    setupGuardWhenReady();
    makeControls('#pnwDateSearch', false);
    makeControls('#pnwPremiumDateSearch', true);
  }

  function init() {
    const run = () => setTimeout(setup, 250);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run, { once: true });
    else run();
  }
  init();
})();
