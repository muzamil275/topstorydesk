(() => {
  'use strict';

  const BOOKMARK_KEY = 'topstorydesk:bookmarks:v1';
  const HISTORY_KEY = 'topstorydesk:reading-history:v1';
  const MAX_ITEMS = 100;
  const isUrdu = () => document.documentElement.lang === 'ur' || location.pathname.startsWith('/ur/');
  const word = (en, ur) => isUrdu() ? ur : en;
  const readList = key => {
    try {
      const value = JSON.parse(localStorage.getItem(key) || '[]');
      return Array.isArray(value) ? value.filter(item => item && typeof item === 'object') : [];
    } catch {
      return [];
    }
  };
  const writeList = (key, items) => {
    try {
      localStorage.setItem(key, JSON.stringify(items.slice(0, MAX_ITEMS)));
      return true;
    } catch {
      return false;
    }
  };
  const storyPath = () => location.pathname.match(/^\/(?:ur\/)?story\/([1-9]\d{0,18})\/?$/);
  const escapeHtml = value => String(value || '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
  const safeStoryHref = item => {
    const id = String(item?.id || '');
    if (!/^[1-9]\d{0,18}$/.test(id)) return '/';
    return (isUrdu() ? '/ur/story/' : '/story/') + encodeURIComponent(id);
  };
  const labels = {
    saved: () => word('Saved for later', 'بعد کے لیے محفوظ'),
    save: () => word('Save for later', 'بعد کے لیے محفوظ کریں'),
    remove: () => word('Remove', 'حذف کریں'),
    history: () => word('Reading history', 'مطالعے کی تاریخ'),
    bookmarks: () => word('Saved stories', 'محفوظ خبریں'),
    empty: () => word('No saved stories yet.', 'ابھی کوئی خبر محفوظ نہیں۔'),
    emptyHistory: () => word('Your reading history will appear here.', 'آپ کی پڑھی گئی خبریں یہاں نظر آئیں گی۔'),
    listen: () => word('Listen to this story', 'خبر سنیں'),
    stop: () => word('Stop audio', 'آواز بند کریں'),
    share: () => word('Share today’s Top 5', 'آج کی پانچ خبریں شیئر کریں'),
    close: () => word('Close', 'بند کریں')
  };

  function installStyles() {
    if (document.getElementById('topStoryReaderToolsStyles')) return;
    const style = document.createElement('style');
    style.id = 'topStoryReaderToolsStyles';
    style.textContent = `
      .ts-reader-tools{display:flex;gap:9px;flex-wrap:wrap;margin:16px 0}
      .ts-reader-tools button,.ts-reader-entry{padding:9px 13px;border:1px solid #ddd5c8;border-radius:999px;background:#fff;color:#81570c;font:600 14px Arial,sans-serif;cursor:pointer}
      .ts-reader-entry{white-space:nowrap}
      .ts-reader-panel-backdrop{position:fixed;inset:0;z-index:9998;display:grid;place-items:center;padding:14px;background:rgba(0,0,0,.48)}
      .ts-reader-panel{width:min(680px,100%);max-height:min(82vh,760px);overflow:auto;padding:20px;border-radius:16px;background:#fff;color:#171717;box-shadow:0 18px 60px rgba(0,0,0,.25);font:15px/1.5 Arial,sans-serif}
      .ts-reader-panel header{display:flex;justify-content:space-between;align-items:center;gap:12px}
      .ts-reader-panel h2{margin:0 0 14px;font-size:1.25rem}
      .ts-reader-panel button{cursor:pointer}
      .ts-reader-panel-close{border:0;background:transparent;font-size:1.5rem}
      .ts-reader-panel-section{margin-top:18px}
      .ts-reader-panel-item{display:grid;grid-template-columns:1fr auto;gap:10px;padding:12px 0;border-top:1px solid #e8e2d8}
      .ts-reader-panel-item a{color:#81570c;font-weight:700;text-decoration:none}
      .ts-reader-panel-item p{margin:4px 0;color:#6d685f;font-size:.82rem}
      .ts-reader-panel-item button{align-self:center;border:1px solid #ddd5c8;border-radius:8px;background:#fff;padding:6px 9px}
      .ts-reader-panel-empty{padding:14px;border-radius:10px;background:#f6f3ee;color:#6d685f}
      @media(max-width:520px){.ts-reader-entry{padding:8px 10px;font-size:12px}.ts-reader-panel{padding:15px}}
    `;
    document.head.appendChild(style);
  }

  function currentStory() {
    const match = storyPath();
    const article = document.querySelector('main article');
    if (!match || !article) return null;
    const title = article.querySelector('h1')?.textContent?.trim() || document.title;
    const excerpt = article.querySelector('.excerpt')?.textContent?.trim() || '';
    return { id: match[1], title, excerpt, saved_at: new Date().toISOString() };
  }

  function rememberStory(story) {
    if (!story) return;
    const history = readList(HISTORY_KEY).filter(item => String(item.id) !== story.id);
    writeList(HISTORY_KEY, [{ ...story, read_at: new Date().toISOString() }, ...history]);
  }

  function isSaved(id) {
    return readList(BOOKMARK_KEY).some(item => String(item.id) === String(id));
  }

  function toggleBookmark(story, button) {
    const current = readList(BOOKMARK_KEY);
    const exists = current.some(item => String(item.id) === story.id);
    const next = exists
      ? current.filter(item => String(item.id) !== story.id)
      : [{ ...story, saved_at: new Date().toISOString() }, ...current];
    if (!writeList(BOOKMARK_KEY, next)) {
      button.textContent = word('Browser storage is unavailable', 'براؤزر میں محفوظ کرنا دستیاب نہیں');
      return;
    }
    button.textContent = exists ? labels.save() : labels.saved();
    button.setAttribute('aria-pressed', String(!exists));
  }

  function createPanel() {
    const backdrop = document.createElement('div');
    backdrop.className = 'ts-reader-panel-backdrop';
    backdrop.innerHTML = `<section class="ts-reader-panel" role="dialog" aria-modal="true" aria-labelledby="tsReaderPanelTitle">
      <header><h2 id="tsReaderPanelTitle">${escapeHtml(labels.bookmarks())} / ${escapeHtml(labels.history())}</h2>
      <button class="ts-reader-panel-close" type="button" aria-label="${escapeHtml(labels.close())}">×</button></header>
      <section class="ts-reader-panel-section"><h3>${escapeHtml(labels.bookmarks())}</h3><div data-ts-bookmarks></div></section>
      <section class="ts-reader-panel-section"><h3>${escapeHtml(labels.history())}</h3><div data-ts-history></div></section>
    </section>`;
    const close = () => backdrop.remove();
    backdrop.addEventListener('click', event => { if (event.target === backdrop) close(); });
    backdrop.querySelector('.ts-reader-panel-close').addEventListener('click', close);
    const renderList = (target, items, emptyText, removable) => {
      if (!items.length) {
        target.innerHTML = '<p class="ts-reader-panel-empty">' + escapeHtml(emptyText) + '</p>';
        return;
      }
      target.innerHTML = items.map(item => `<div class="ts-reader-panel-item">
        <div><a href="${escapeHtml(safeStoryHref(item))}">${escapeHtml(item.title || word('Untitled story', 'بغیر عنوان خبر'))}</a>
        <p>${escapeHtml(item.saved_at || item.read_at || '')}</p></div>
        ${removable ? '<button type="button" data-ts-remove="' + escapeHtml(item.id) + '">' + escapeHtml(labels.remove()) + '</button>' : ''}
      </div>`).join('');
    };
    renderList(backdrop.querySelector('[data-ts-bookmarks]'), readList(BOOKMARK_KEY), labels.empty(), true);
    renderList(backdrop.querySelector('[data-ts-history]'), readList(HISTORY_KEY), labels.emptyHistory(), false);
    backdrop.querySelectorAll('[data-ts-remove]').forEach(button => button.addEventListener('click', () => {
      writeList(BOOKMARK_KEY, readList(BOOKMARK_KEY).filter(item => String(item.id) !== button.dataset.tsRemove));
      button.closest('.ts-reader-panel-item')?.remove();
      if (!backdrop.querySelector('[data-ts-bookmarks]').children.length) {
        backdrop.querySelector('[data-ts-bookmarks]').innerHTML = '<p class="ts-reader-panel-empty">' + escapeHtml(labels.empty()) + '</p>';
      }
      document.querySelector('[data-ts-reader-entry]')?.setAttribute('aria-label', labels.bookmarks() + ' (' + readList(BOOKMARK_KEY).length + ')');
    }));
    document.body.appendChild(backdrop);
    backdrop.querySelector('.ts-reader-panel-close').focus();
  }

  function installHomeControls() {
    const tools = document.querySelector('.header-tools');
    if (!tools || document.querySelector('[data-ts-reader-entry]')) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ts-reader-entry';
    button.dataset.tsReaderEntry = 'true';
    button.textContent = labels.bookmarks() + ' (' + readList(BOOKMARK_KEY).length + ')';
    button.setAttribute('aria-label', button.textContent);
    button.addEventListener('click', createPanel);
    tools.prepend(button);

    const share = document.createElement('button');
    share.type = 'button';
    share.className = 'ts-reader-entry';
    share.textContent = labels.share();
    share.addEventListener('click', async () => {
      const popup = window.open('about:blank', '_blank');
      share.disabled = true;
      try {
        const lang = isUrdu() ? 'ur' : 'en';
        const response = await fetch('/api/news?lang=' + lang + '&includeDates=0', { cache: 'no-store' });
        const data = await response.json();
        if (!response.ok || !Array.isArray(data.posts) || !data.posts.length) throw new Error('Top stories unavailable');
        const lines = data.posts.slice(0, 5).map((post, index) =>
          (index + 1) + '. ' + (lang === 'ur' ? (post.title_ur || post.title_en) : (post.title_en || post.title_ur)) +
          ' ' + location.origin + (lang === 'ur' ? '/ur/story/' : '/story/') + encodeURIComponent(post.id)
        );
        const intro = lang === 'ur' ? 'آج کی Top 5 خبریں - TopStoryDesk' : 'Today’s Top 5 - TopStoryDesk';
        const shareUrl = 'https://wa.me/?text=' + encodeURIComponent(intro + '\n\n' + lines.join('\n'));
        if (popup) popup.location.href = shareUrl;
        else location.href = shareUrl;
      } catch {
        if (popup) popup.close();
        share.textContent = word('Top stories could not be shared', 'خبریں شیئر نہیں ہو سکیں');
      } finally {
        share.disabled = false;
      }
    });
    tools.prepend(share);
  }

  function installStoryControls(story) {
    const article = document.querySelector('main article');
    if (!article) return;

    let controls = article.querySelector('.story-reader-tools, .ts-reader-tools');
    if (!controls) {
      controls = document.createElement('section');
      controls.className = 'ts-reader-tools';
      controls.setAttribute('aria-label', word('Reading tools', 'مطالعے کے ٹولز'));
      article.querySelector('h1')?.insertAdjacentElement('afterend', controls);
    }

    let listen = controls.querySelector('[data-story-listen]');
    if (!listen) {
      listen = document.createElement('button');
      listen.type = 'button';
      listen.dataset.storyListen = 'true';
      listen.textContent = labels.listen();
      controls.appendChild(listen);
    }
    listen.addEventListener('click', () => {
      if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
        listen.textContent = word('Audio is not supported in this browser', 'اس براؤزر میں آڈیو کی سہولت موجود نہیں');
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(story.title + '. ' + story.excerpt);
      utterance.lang = isUrdu() ? 'ur-PK' : 'en-PK';
      utterance.rate = 0.95;
      utterance.onend = () => { listen.textContent = labels.listen(); };
      utterance.onerror = () => { listen.textContent = word('Audio could not be played', 'آواز نہیں چل سکی'); };
      listen.textContent = word('Playing…', 'سنایا جا رہا ہے…');
      window.speechSynthesis.speak(utterance);
    });

    let save = controls.querySelector('[data-story-save]');
    if (!save) {
      save = document.createElement('button');
      save.type = 'button';
      save.dataset.storySave = 'true';
      controls.appendChild(save);
    }
    save.textContent = isSaved(story.id) ? labels.saved() : labels.save();
    save.setAttribute('aria-pressed', String(isSaved(story.id)));
    save.addEventListener('click', () => toggleBookmark(story, save));

    let stop = controls.querySelector('[data-story-stop]');
    if (!stop) {
      stop = document.createElement('button');
      stop.type = 'button';
      stop.dataset.storyStop = 'true';
      controls.appendChild(stop);
    }
    stop.textContent = labels.stop();
    stop.addEventListener('click', () => {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      listen.textContent = labels.listen();
    });
  }

  function initialize() {
    installStyles();
    const story = currentStory();
    if (story) {
      rememberStory(story);
      installStoryControls(story);
    } else {
      installHomeControls();
      const tag = new URLSearchParams(location.search).get('tag');
      if (tag) document.getElementById('readerSearchToggle')?.click();
    }
    document.addEventListener('pnw:language-changed', () => {
      const entry = document.querySelector('[data-ts-reader-entry]');
      if (entry) entry.textContent = labels.bookmarks() + ' (' + readList(BOOKMARK_KEY).length + ')';
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize, { once: true });
  else initialize();
})();