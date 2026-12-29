(() => {
  'use strict';

  if (window.__PNW_READER_FEATURES_INITIALIZED) return;
  window.__PNW_READER_FEATURES_INITIALIZED = true;

  const root = document.getElementById('modalRoot');
  const api = '/api';
  const stories = new Map();
  const state = { period: '24h', tag: '' };
  let searchRequestSeq = 0;
  let mostReadRequestSeq = 0;
  let activeSearchModal = null;
  const language = () => document.documentElement.lang === 'ur' ? 'ur' : 'en';
  const word = (en, ur) => language() === 'ur' ? ur : en;
  const categoryUrdu = {
    Pakistan: 'پاکستان', World: 'دنیا', Business: 'کاروبار', Economy: 'معیشت',
    Technology: 'ٹیکنالوجی', Sports: 'کھیل', Explainers: 'وضاحتی خبریں',
    'Fact Check': 'حقائق کی جانچ', 'National Security': 'قومی سلامتی',
    National: 'قومی امور', International: 'بین الاقوامی'
  };
  const categoryText = value => language() === 'ur' ? (categoryUrdu[value] || value || '') : (value || '');
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
  const titleOf = story => language() === 'ur' ? story.title_ur : story.title_en;
  const excerptOf = story => language() === 'ur' ? story.excerpt_ur : story.excerpt_en;
  const tagSlug = tag => typeof tag === 'string' ? tag : String(tag?.slug || '');
  const tagText = tag => typeof tag === 'string' ? tag : (language() === 'ur' ? tag?.label_ur || tag?.label_en || tag?.slug : tag?.label_en || tag?.label_ur || tag?.slug);
  const safeImageUrl = value => {
    const url = String(value || '');
    if (/^\/api\/news-image(?:\?|$)/.test(url)) return url;
    try { const parsed = new URL(url); return parsed.protocol === 'https:' && !parsed.username && !parsed.password ? parsed.href : ''; } catch { return ''; }
  };
  const safeSourceUrl = value => {
    try {
      const url = new URL(String(value || ''));
      return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
    } catch { return ''; }
  };
  const formatDate = value => value ? new Date(`${value}T12:00:00`).toLocaleDateString(
    language() === 'ur' ? 'ur-PK' : 'en-PK', { dateStyle: 'medium' }
  ) : '';

  function installStyles() {
    if (document.getElementById('readerFeaturesStyles')) return;
    const link = document.createElement('link');
    link.id = 'readerFeaturesStyles';
    link.rel = 'stylesheet';
    link.href = '/reader-features.css?v=20261213-reader';
    document.head.appendChild(link);
  }

  function installEntryPoint() {
    const tools = document.querySelector('.header-tools');
    if (!tools || document.getElementById('readerSearchToggle')) return;
    const button = document.createElement('button');
    button.id = 'readerSearchToggle';
    button.className = 'pill reader-search-toggle';
    button.type = 'button';
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"></circle><path d="m16 16 5 5"></path></svg>';
    button.addEventListener('click', () => openSearch());
    tools.prepend(button);
    updateLanguageLabels();
  }

  function installMostReadSection() {
    if (document.getElementById('mostReadSection')) return;
    const popular = document.getElementById('popularNewsSection');
    if (!popular) return;
    const section = document.createElement('section');
    section.id = 'mostReadSection';
    section.className = 'most-read-section';
    section.setAttribute('aria-labelledby', 'mostReadHeading');
    section.innerHTML = `
      <div class="most-read-heading">
        <div><p class="most-read-kicker" data-most-read-kicker></p><h2 id="mostReadHeading"></h2><p data-most-read-subtitle></p></div>
        <div class="most-read-periods" role="group" aria-label="Most Read time period">
          <button type="button" data-most-read-period="24h"></button>
          <button type="button" data-most-read-period="7d"></button>
          <button type="button" data-most-read-period="all"></button>
        </div>
      </div>
      <p class="most-read-status" role="status" aria-live="polite"></p>
      <div class="most-read-grid" aria-live="polite" aria-busy="true"></div>`;
    popular.before(section);
    section.querySelectorAll('[data-most-read-period]').forEach(button => {
      button.addEventListener('click', () => {
        state.period = button.dataset.mostReadPeriod;
        loadMostRead();
      });
    });
    updateMostReadLabels();
  }

  function updateMostReadLabels() {
    const section = document.getElementById('mostReadSection');
    if (!section) return;
    section.querySelector('[data-most-read-kicker]').textContent = word('TOPSTORYDESK READERS', 'ٹاپ اسٹوری ڈیسک کے قارئین');
    section.querySelector('#mostReadHeading').textContent = word('Most Read', 'سب سے زیادہ پڑھی گئیں');
    section.querySelector('[data-most-read-subtitle]').textContent = word(
      'Based on recorded TopStoryDesk article views, separate from search trends.',
      'ٹاپ اسٹوری ڈیسک پر ریکارڈ کیے گئے خبروں کے ویوز، سرچ ٹرینڈز سے الگ۔'
    );
    section.querySelector('[data-most-read-period="24h"]').textContent = word('24 hours', '24 گھنٹے');
    section.querySelector('[data-most-read-period="7d"]').textContent = word('7 days', '7 دن');
    section.querySelector('[data-most-read-period="all"]').textContent = word('All time', 'تمام وقت');
    section.querySelector('.most-read-periods').setAttribute(
      'aria-label', word('Most Read time period', 'سب سے زیادہ پڑھی گئی خبروں کی مدت')
    );
    section.querySelectorAll('[data-most-read-period]').forEach(button => {
      const active = button.dataset.mostReadPeriod === state.period;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function updateLanguageLabels() {
    document.getElementById('readerSearchToggle')?.setAttribute(
      'aria-label', word('Search stories', 'خبریں تلاش کریں')
    );
    updateMostReadLabels();
  }

  function validMostReadPayload(data, period = state.period) {
    return Boolean(data && typeof data === 'object' && !Array.isArray(data) &&
      data.period === period && Array.isArray(data.stories) &&
      data.stories.every(story => story && typeof story === 'object' && !Array.isArray(story) &&
        story.id !== undefined && story.id !== null &&
        (typeof story.title_en === 'string' || typeof story.title_ur === 'string')));
  }

  function renderMostRead(data) {
    const section = document.getElementById('mostReadSection');
    if (!section) return;
    const grid = section.querySelector('.most-read-grid');
    const storiesData = data.stories;
    if (!storiesData.length) {
      grid.innerHTML = `<div class="most-read-empty">${esc(word(
        'Readership data is being collected. Most Read stories will appear as real article views are recorded.',
        'قارئین کے اعداد و شمار جمع کیے جا رہے ہیں۔ اصل مطالعاتی ویوز ریکارڈ ہونے کے بعد خبریں یہاں دکھائی جائیں گی۔'
      ))}</div>`;
      return;
    }
    grid.innerHTML = storiesData.map(story => {
      stories.set(String(story.id), story);
      return `<button class="most-read-card" type="button" data-reader-story="${esc(story.id)}">
        ${safeImageUrl(story.image_url) ? `<img src="${esc(safeImageUrl(story.image_url))}" alt="" loading="lazy" decoding="async">` : ''}
        <span class="most-read-card-copy"><span class="most-read-category">${esc(categoryText(story.category))}</span>
          <strong>${esc(titleOf(story))}</strong><span>${esc(formatDate(story.published_on))}</span></span>
        <span class="most-read-count">${esc(story.view_count)} ${esc(word('reads', 'مطالعے'))}</span>
      </button>`;
    }).join('');
  }

  async function loadMostRead() {
    const section = document.getElementById('mostReadSection');
    if (!section) return;
    updateMostReadLabels();
    const requestId = ++mostReadRequestSeq;
    const grid = section.querySelector('.most-read-grid');
    const status = section.querySelector('.most-read-status');
    grid.setAttribute('aria-busy', 'true');
    status.textContent = word('Loading readership…', 'قارئین کے اعداد و شمار لوڈ ہو رہے ہیں…');
    try {
      const response = await fetch(`${api}/reader?action=most-read&period=${encodeURIComponent(state.period)}`, { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Most Read is temporarily unavailable.');
      if (!validMostReadPayload(data)) throw new Error('Most Read returned an invalid response.');
      if (requestId !== mostReadRequestSeq || !section.isConnected) return;
      renderMostRead(data);
      try { localStorage.setItem('pnw_most_read_' + state.period, JSON.stringify(data)); } catch { /* Storage is optional; live data remains visible. */ }
      status.textContent = '';
    } catch (error) {
      if (requestId !== mostReadRequestSeq || !section.isConnected) return;
      let cached = null;
      try { cached = JSON.parse(localStorage.getItem('pnw_most_read_' + state.period) || 'null'); } catch { cached = null; }
      if (validMostReadPayload(cached) && cached.stories.length) {
        renderMostRead(cached);
        status.textContent = word('Showing the last saved readership snapshot.', 'قارئین کے محفوظ کردہ تازہ ترین اعداد و شمار دکھائے جا رہے ہیں۔');
      } else {
        grid.innerHTML = `<div class="most-read-empty"><p>${esc(word('Most Read is temporarily unavailable.', 'سب سے زیادہ پڑھی گئی خبریں عارضی طور پر دستیاب نہیں۔'))}</p><button type="button" class="secondary" data-most-read-retry>${esc(word('Try again', 'دوبارہ کوشش کریں'))}</button></div>`;
        status.textContent = '';
      }
    } finally {
      if (requestId === mostReadRequestSeq && section.isConnected) grid.setAttribute('aria-busy', 'false');
    }
  }

  document.addEventListener('click', event => {
    if (event.target.closest('[data-most-read-retry]')) loadMostRead();
  });

  function closeModal() {
    activeSearchModal = null;
    if (!root) return;
    root.classList.add('hidden');
    root.setAttribute('aria-hidden', 'true');
    root.innerHTML = '';
  }

  function showModal(content, titleId) {
    activeSearchModal = null;
    if (!root) return null;
    root.innerHTML = `<div class="modal reader-modal" role="dialog" aria-modal="true" aria-labelledby="${titleId}">
      <button class="close" type="button" aria-label="${esc(word('Close', 'بند کریں'))}">×</button>${content}</div>`;
    root.classList.remove('hidden');
    root.setAttribute('aria-hidden', 'false');
    root.querySelector('.close').addEventListener('click', closeModal);
    return root.querySelector('.reader-modal');
  }

  function renderResults(container, found) {
    const results = container.querySelector('.reader-search-results');
    if (!found.length) {
      results.innerHTML = `<p class="reader-search-empty" role="status">${esc(word('No matching stories found.', 'تلاش سے متعلق کوئی خبر نہیں ملی۔'))}</p>`;
      return;
    }
    results.innerHTML = found.map(story => {
      stories.set(String(story.id), story);
      return `<button class="reader-result" type="button" data-reader-story="${esc(story.id)}">
        ${safeImageUrl(story.image_url) ? `<img src="${esc(safeImageUrl(story.image_url))}" alt="" loading="lazy" decoding="async">` : ''}
        <span><span class="reader-result-meta">${esc(story.category)} · ${esc(formatDate(story.published_on))}</span>
        <strong>${esc(titleOf(story))}</strong><span>${esc(excerptOf(story))}</span></span>
      </button>`;
    }).join('');
  }

  function readSearchFilters(modal) {
    return {
      category: modal.querySelector('#readerSearchCategory')?.value || '',
      lang: modal.querySelector('#readerSearchLanguage')?.value || 'all',
      from: modal.querySelector('#readerSearchFrom')?.value || '',
      to: modal.querySelector('#readerSearchTo')?.value || '',
      exact: Boolean(modal.querySelector('#readerSearchExact')?.checked)
    };
  }

  function syncSearchUrl(query, tag, filters) {
    const params = new URLSearchParams(location.search);
    ['q', 'tag', 'category', 'lang', 'from', 'to', 'exact'].forEach(key => params.delete(key));
    if (query) params.set('q', query);
    if (tag) params.set('tag', tag);
    if (filters.category) params.set('category', filters.category);
    if (filters.lang && filters.lang !== 'all') params.set('lang', filters.lang);
    if (filters.from) params.set('from', filters.from);
    if (filters.to) params.set('to', filters.to);
    if (filters.exact) params.set('exact', '1');
    const suffix = params.toString();
    const nextUrl = location.pathname + (suffix ? '?' + suffix : '') + location.hash;
    const currentUrl = location.pathname + location.search + location.hash;
    if (nextUrl !== currentUrl) history.pushState({ readerSearch: true }, '', nextUrl);
  }

  async function runSearch(modal, query, tag = '', filters = {}, updateUrl = true) {
    const requestId = ++searchRequestSeq;
    const results = modal.querySelector('.reader-search-results');
    const status = modal.querySelector('.reader-search-status');
    results.innerHTML = '';
    if (!query && !tag && !filters.category && !filters.from && !filters.to) {
      status.textContent = word('Enter a search term or choose a filter.', 'تلاش کے لیے کوئی لفظ لکھیں یا فلٹر منتخب کریں۔');
      return;
    }
    status.textContent = word('Searching published stories…', 'شائع شدہ خبریں تلاش کی جا رہی ہیں…');
    const params = new URLSearchParams();
    if (query) params.set('q', query);
    if (tag) params.set('tag', tag);
    if (filters.category) params.set('category', filters.category);
    params.set('lang', filters.lang || 'all');
    if (filters.from) params.set('from', filters.from);
    if (filters.to) params.set('to', filters.to);
    if (filters.exact) params.set('exact', '1');
    if (updateUrl) syncSearchUrl(query, tag, filters);
    try {
      const response = await fetch(api + '/reader?action=search&' + params.toString(), { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Search is temporarily unavailable.');
      if (requestId !== searchRequestSeq || !modal.isConnected) return;
      status.textContent = '';
      renderResults(modal, data.stories || []);
      if (data.total > (data.stories || []).length) {
        status.textContent = word(
          'Showing ' + data.stories.length + ' of ' + data.total + ' matching stories.',
          data.total + ' میں سے ' + data.stories.length + ' متعلقہ خبریں دکھائی جا رہی ہیں۔'
        );
      }
    } catch (error) {
      if (requestId !== searchRequestSeq || !modal.isConnected) return;
      status.textContent = '';
      results.innerHTML = '<p class="reader-search-error" role="alert">' +
        esc(word('Search failed. Please try again.', 'تلاش ناکام رہی، دوبارہ کوشش کریں۔')) + '</p>';
    }
  }

  function restoreSearchFromUrl(modal) {
    if (!modal || !modal.isConnected) return;
    const params = new URLSearchParams(location.search);
    const query = params.get('q') || '';
    const tag = params.get('tag') || '';
    const filters = {
      category: params.get('category') || '',
      lang: params.get('lang') || 'all',
      from: params.get('from') || '',
      to: params.get('to') || '',
      exact: params.get('exact') === '1'
    };
    modal.querySelector('#readerSearchInput').value = query;
    modal.querySelector('#readerSearchCategory').value = filters.category;
    modal.querySelector('#readerSearchLanguage').value = filters.lang;
    modal.querySelector('#readerSearchFrom').value = filters.from;
    modal.querySelector('#readerSearchTo').value = filters.to;
    modal.querySelector('#readerSearchExact').checked = filters.exact;
    state.tag = tag;
    const hasSearch = Boolean(query || tag || filters.category || filters.from || filters.to);
    if (hasSearch) {
      runSearch(modal, query, tag, filters, false);
      return;
    }
    searchRequestSeq += 1;
    modal.querySelector('.reader-search-results').innerHTML = '';
    modal.querySelector('.reader-search-status').textContent = word(
      'Enter a search term or choose a filter.',
      'تلاش کے لیے کوئی لفظ لکھیں یا فلٹر منتخب کریں۔'
    );
  }

  window.addEventListener('popstate', () => {
    if (activeSearchModal) restoreSearchFromUrl(activeSearchModal);
  });

  function openSearch(initialQuery = '', initialTag = '') {
    const urlParams = new URLSearchParams(location.search);
    initialQuery = initialQuery || urlParams.get('q') || '';
    initialTag = initialTag || urlParams.get('tag') || '';
    const initialFilters = {
      category: urlParams.get('category') || '',
      lang: urlParams.get('lang') || 'all',
      from: urlParams.get('from') || '',
      to: urlParams.get('to') || '',
      exact: urlParams.get('exact') === '1'
    };
    state.tag = initialTag;
    const modal = showModal(
      '<h2 id="readerSearchTitle">' + esc(word('Search news', 'خبریں تلاش کریں')) + '</h2>' +
      '<form class="reader-search-form">' +
        '<label for="readerSearchInput">' + esc(word('Headline, summary, category, or topic', 'سرخی، خلاصہ، زمرہ یا موضوع')) + '</label>' +
        '<div><input id="readerSearchInput" name="q" maxlength="100" value="' + esc(initialQuery) + '" autocomplete="off">' +
        '<button class="primary" type="submit">' + esc(word('Search', 'تلاش کریں')) + '</button></div>' +
        '<div class="reader-search-filters">' +
          '<label for="readerSearchCategory">' + esc(word('Category', 'زمرہ')) +
            '<select id="readerSearchCategory">' +
              '<option value="">' + esc(word('All categories', 'تمام زمرے')) + '</option>' +
              '<option value="pakistan">Pakistan</option><option value="world">World</option>' +
              '<option value="business">Business</option><option value="economy">Economy</option>' +
              '<option value="technology">Technology</option><option value="sports">Sports</option>' +
              '<option value="explainers">Explainers</option><option value="factcheck">Fact Check</option>' +
            '</select>' +
          '</label>' +
          '<label for="readerSearchLanguage">' + esc(word('Language', 'زبان')) +
            '<select id="readerSearchLanguage">' +
              '<option value="all">' + esc(word('English and Urdu', 'انگریزی اور اردو')) + '</option>' +
              '<option value="en">English</option><option value="ur">اردو</option>' +
            '</select>' +
          '</label>' +
          '<label for="readerSearchFrom">' + esc(word('From date', 'ابتدائی تاریخ')) + '<input id="readerSearchFrom" type="date"></label>' +
          '<label for="readerSearchTo">' + esc(word('To date', 'آخری تاریخ')) + '<input id="readerSearchTo" type="date"></label>' +
          '<label class="reader-search-exact"><input id="readerSearchExact" type="checkbox"> ' + esc(word('Exact phrase', 'عین عبارت')) + '</label>' +
        '</div>' +
      '</form>' +
      '<p class="reader-search-status" role="status" aria-live="polite"></p><div class="reader-search-results"></div>',
      'readerSearchTitle'
    );
    if (!modal) return;
    activeSearchModal = modal;
    const form = modal.querySelector('.reader-search-form');
    const input = modal.querySelector('#readerSearchInput');
    modal.querySelector('#readerSearchCategory').value = initialFilters.category;
    modal.querySelector('#readerSearchLanguage').value = initialFilters.lang;
    modal.querySelector('#readerSearchFrom').value = initialFilters.from;
    modal.querySelector('#readerSearchTo').value = initialFilters.to;
    modal.querySelector('#readerSearchExact').checked = initialFilters.exact;
    input.addEventListener('input', () => { state.tag = ''; });
    form.addEventListener('submit', event => {
      event.preventDefault();
      runSearch(modal, input.value.trim(), state.tag, readSearchFilters(modal));
    });
    if (initialQuery || initialTag || initialFilters.category || initialFilters.from || initialFilters.to) {
      runSearch(modal, initialQuery, initialTag, initialFilters);
    } else input.focus();
  }

  function relatedMarkup(related) {
    if (!related.length) return `<p class="reader-related-empty">${esc(word('No closely related stories are available yet.', 'ابھی متعلقہ خبریں دستیاب نہیں ہیں۔'))}</p>`;
    return `<div class="reader-related-list">${related.map(story => {
      stories.set(String(story.id), story);
      return `<button type="button" class="reader-related-story" data-reader-story="${esc(story.id)}">
        ${safeImageUrl(story.image_url) ? `<img src="${esc(safeImageUrl(story.image_url))}" alt="" loading="lazy">` : ''}
        <span><strong>${esc(titleOf(story))}</strong><small>${esc(story.category)} · ${esc(formatDate(story.published_on))}</small></span>
      </button>`;
    }).join('')}</div>`;
  }

  function recordView(storyId) {
    if (!/^[1-9][0-9]{0,18}$/.test(String(storyId || ''))) return;
    let analyticsConsent = false;
    try {
      analyticsConsent = localStorage.getItem('ts-analytics-consent') === 'accepted';
    } catch {
      analyticsConsent = false;
    }
    if (!analyticsConsent) return;

    const language = String(document.documentElement.lang || '').toLowerCase().startsWith('ur') ||
      location.pathname.startsWith('/ur/') ? 'ur' : 'en';

    fetch(`${api}/reader?action=view`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ storyId: String(storyId), consent: true, language }),
      keepalive: true
    }).catch(() => {});
  }

  async function openStory(story) {
    if (!story || !root) return;
    stories.set(String(story.id), story);
    const tags = Array.isArray(story.tags) ? story.tags : [];
    const date = formatDate(story.published_on);
    const modal = showModal(`<div class="reader-story">
      ${safeImageUrl(story.image_url) ? `<img class="reader-story-image" src="${esc(safeImageUrl(story.image_url))}" alt="${esc(titleOf(story))}">` : ''}
      <div class="reader-story-meta"><span>${esc(story.category)}</span><time>${esc(date)}</time></div>
      <h2 id="readerStoryTitle">${esc(titleOf(story))}</h2>
      <p class="reader-story-excerpt">${esc(excerptOf(story))}</p>
      ${tags.length ? `<div class="reader-story-tags" aria-label="${esc(word('Topics', 'موضوعات'))}">${tags.map(tag => `<button type="button" data-reader-tag="${esc(tagSlug(tag))}">${esc(tagText(tag))}</button>`).join('')}</div>` : ''}
      ${safeSourceUrl(story.source_url) ? `<a class="reader-story-source" href="${esc(safeSourceUrl(story.source_url))}" target="_blank" rel="noopener noreferrer">${esc(story.source_name || word('Read source', 'اصل خبر پڑھیں'))} ↗</a>` : ''}
      ${window.__PNW_PREMIUM_ACCESS?.owner ? `<details class="reader-tag-editor"><summary>${esc(word('Manage story tags', 'خبر کے ٹیگز تبدیل کریں'))}</summary>
        <form><label>${esc(word('Comma-separated topic tags', 'کاما سے الگ موضوعاتی ٹیگز'))}<input name="tags" maxlength="420" value="${esc(tags.map(tag => typeof tag === 'string' ? tag : (tag.label_en || tag.label_ur || tag.slug)).join(', '))}"></label>
        <button class="secondary" type="submit">${esc(word('Save tags', 'ٹیگز محفوظ کریں'))}</button><span role="status"></span></form></details>` : ''}
      <section class="reader-related" aria-labelledby="readerRelatedHeading"><h3 id="readerRelatedHeading">${esc(word('Related stories', 'متعلقہ خبریں'))}</h3>
        <div class="reader-related-content"><p>${esc(word('Finding related stories…', 'متعلقہ خبریں تلاش ہو رہی ہیں…'))}</p></div></section>
    </div>`, 'readerStoryTitle');
    if (!modal) return;
    modal.querySelectorAll('[data-reader-tag]').forEach(button => button.addEventListener('click', () => {
      state.tag = button.dataset.readerTag;
      openSearch('', state.tag);
    }));
    const editor = modal.querySelector('.reader-tag-editor form');
    editor?.addEventListener('submit', async event => {
      event.preventDefault();
      const message = editor.querySelector('[role="status"]');
      const newTags = String(new FormData(editor).get('tags') || '').split(',').map(tag => tag.trim()).filter(Boolean);
      const token = localStorage.getItem('pnw_token') || '';
      try {
        const response = await fetch(`${api}/reader?action=tags&id=${encodeURIComponent(story.id)}`, {
          method: 'PUT',
          headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
          body: JSON.stringify({ tags: newTags })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(word('Could not save tags.', 'ٹیگز محفوظ نہیں ہو سکے۔'));
        story.tags = data.tags;
        message.textContent = word('Tags saved. Close and reopen this story to see the updated topic links.', 'ٹیگز محفوظ ہو گئے۔ تازہ موضوعاتی لنکس کے لیے خبر دوبارہ کھولیں۔');
      } catch (error) {
        message.textContent = word('Could not save tags.', 'ٹیگز محفوظ نہیں ہو سکے۔');
      }
    });
    recordView(story.id);
    try {
      const response = await fetch(`${api}/reader?action=related&id=${encodeURIComponent(story.id)}`, { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Could not load related stories.');
      const content = modal.querySelector('.reader-related-content');
      content.innerHTML = relatedMarkup(Array.isArray(data.stories) ? data.stories : []);
    } catch {
      const content = modal.querySelector('.reader-related-content');
      if (content) content.innerHTML = `<p class="reader-related-empty">${esc(word('Related stories are temporarily unavailable.', 'متعلقہ خبریں عارضی طور پر دستیاب نہیں۔'))}</p>`;
    }
  }

  function openStoryFromId(id) {
    const story = stories.get(String(id));
    if (story) openStory(story);
  }

  function attachRenderedCards() {
    const cards = document.querySelectorAll('#newsGrid .news-card[data-news-post-id], #premiumGrid .news-card[data-news-post-id]');
    cards.forEach(card => {
      const id = String(card.dataset.newsPostId || '');
      const story = stories.get(id);
      if (!story) return;
      card.dataset.readerStory = id;
      card.tabIndex = 0;
      card.setAttribute('role', 'button');
      card.setAttribute('aria-label', `${word('Read story: ', 'خبر پڑھیں: ')}${titleOf(story)}`);
    });
  }

  function attachEditionStories(event) {
    const posts = event.detail?.posts;
    if (!Array.isArray(posts)) return;
    posts.forEach(story => {
      if (!story?.id) return;
      stories.set(String(story.id), story);
    });
    attachRenderedCards();
  }

  document.addEventListener('click', event => {
    const card = event.target.closest('[data-reader-story]');
    if (!card) return;
    if (event.target.closest('a')) {
      recordView(card.dataset.readerStory);
      return;
    }
    event.preventDefault();
    openStoryFromId(card.dataset.readerStory);
  });
  document.addEventListener('keydown', event => {
    if (!['Enter', ' '].includes(event.key)) return;
    if (event.target.closest('a, button, input, select, textarea')) return;
    const card = event.target.closest('#newsGrid [data-reader-story], #premiumGrid [data-reader-story]');
    if (!card) return;
    event.preventDefault();
    openStoryFromId(card.dataset.readerStory);
  });
  window.addEventListener('pnw:news-edition', attachEditionStories);
  window.addEventListener('pnw:news-rendered', attachEditionStories);
  window.addEventListener('pnw:premium-news-rendered', attachEditionStories);
  document.addEventListener('pnw:language-changed', () => {
    updateLanguageLabels();
    if (root?.querySelector('.reader-modal')) closeModal();
    loadMostRead();
  });
  const newsGrid = document.getElementById('newsGrid');
  const premiumGrid = document.getElementById('premiumGrid');
  if (newsGrid) new MutationObserver(attachRenderedCards).observe(newsGrid, {
    childList: true, subtree: true
  });
  if (premiumGrid) new MutationObserver(attachRenderedCards).observe(premiumGrid, {
    childList: true, subtree: true
  });
  if (Array.isArray(window.__PNW_PREMIUM_POSTS)) {
    attachEditionStories({ detail: { posts: window.__PNW_PREMIUM_POSTS } });
  }
  new MutationObserver(updateLanguageLabels).observe(document.documentElement, {
    attributes: true, attributeFilter: ['lang']
  });
  installStyles();
  installEntryPoint();
  installMostReadSection();
  loadMostRead();
  const sharedSearch = new URLSearchParams(location.search);
  if (['q', 'tag', 'category', 'from', 'to', 'exact'].some(key => sharedSearch.has(key))) openSearch();
  window.addEventListener('online', () => loadMostRead());
})();
