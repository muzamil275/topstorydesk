(() => {
  'use strict';

  const directory = document.getElementById('authorsDirectory');
  if (!directory) return;
  const isUrdu = location.pathname.startsWith('/ur/');
  if (isUrdu) {
    document.documentElement.lang = 'ur-PK';
    document.documentElement.dir = 'rtl';
    document.title = 'مصنفین | TopStoryDesk';
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', 'https://topstorydesk.tech/ur/authors');
    document.querySelector('h1').textContent = 'مصنفین';
    document.querySelector('main > p:first-of-type').textContent = 'افراد اور جواب دہی';
    document.querySelector('main > p:nth-of-type(2)').textContent = 'TopStoryDesk انگریزی اور اردو میں اصل ذرائع سے منسلک مختصر خبری خلاصے شائع کرتا ہے۔ مصنفین کی معلومات صرف متعلقہ افراد کی منظوری کے بعد شائع کی جاتی ہیں۔';
    directory.querySelector('h2').textContent = 'مصنفین کے پروفائل کی تصدیق جاری ہے';
    directory.querySelector('p').textContent = 'فی الحال کسی انفرادی مصنف کا پروفائل شائع نہیں۔ نام، عہدہ، تعارف اور تصویر کی تصدیق اور منظوری کے بعد ہی پروفائل شائع کیا جاتا ہے۔ غیر مصدقہ نام یا فرضی تصاویر استعمال نہیں کی جاتیں۔';
    document.querySelector('main > p:last-of-type a').textContent = 'آج کی خبروں پر واپس جائیں';
  }

  const word = (en, ur) => isUrdu ? ur : en;
  const escapeUrl = value => {
    try {
      const url = new URL(String(value || ''));
      return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
    } catch { return ''; }
  };
  const make = (tag, className, value) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (value !== undefined) element.textContent = value;
    return element;
  };
  const storyUrl = id => (isUrdu ? '/ur/story/' : '/story/') + encodeURIComponent(id);

  function renderStories(stories) {
    const list = make('section', 'author-stories');
    list.appendChild(make('h2', '', word('Published stories', 'شائع شدہ خبریں')));
    if (!stories.length) {
      list.appendChild(make('p', '', word('No published stories are linked to this author yet.', 'اس مصنف کے نام سے ابھی کوئی خبر شائع نہیں ہوئی۔')));
      return list;
    }
    stories.forEach(story => {
      const item = make('article', 'author-story');
      const link = make('a', '', isUrdu ? (story.title_ur || story.title_en) : (story.title_en || story.title_ur));
      link.href = storyUrl(story.id);
      item.appendChild(link);
      item.appendChild(make('p', '', isUrdu ? (story.excerpt_ur || story.excerpt_en || '') : (story.excerpt_en || story.excerpt_ur || '')));
      if (story.published_on) item.appendChild(make('time', '', story.published_on));
      list.appendChild(item);
    });
    return list;
  }

  function renderAuthor(author, stories) {
    const profile = make('section', 'author-profile');
    document.title = (isUrdu ? (author.name_ur || author.name_en) : author.name_en) + ' | TopStoryDesk';
    const pageHeading = document.querySelector('main h1');
    if (pageHeading) pageHeading.textContent = isUrdu ? (author.name_ur || author.name_en) : author.name_en;
    const imageUrl = escapeUrl(author.photo_url);
    if (imageUrl) {
      const image = document.createElement('img');
      image.src = imageUrl;
      image.alt = isUrdu ? (author.name_ur || author.name_en) : author.name_en;
      image.loading = 'lazy';
      image.decoding = 'async';
      profile.appendChild(image);
    }
    profile.appendChild(make('h2', '', isUrdu ? (author.name_ur || author.name_en) : author.name_en));
    profile.appendChild(make('p', 'author-role', isUrdu ? (author.role_ur || author.role_en) : author.role_en));
    const bio = isUrdu ? (author.bio_ur || author.bio_en) : (author.bio_en || author.bio_ur);
    if (bio) profile.appendChild(make('p', 'author-bio', bio));
    directory.replaceChildren(profile, renderStories(stories));
  }

  function renderDirectory(authors) {
    if (!authors.length) return;
    const list = make('div', 'author-directory-list');
    authors.forEach(author => {
      const card = make('article', 'author-directory-card');
      const imageUrl = escapeUrl(author.photo_url);
      if (imageUrl) {
        const image = document.createElement('img');
        image.src = imageUrl;
        image.alt = isUrdu ? (author.name_ur || author.name_en) : author.name_en;
        image.loading = 'lazy';
        card.appendChild(image);
      }
      const name = make('a', '', isUrdu ? (author.name_ur || author.name_en) : author.name_en);
      name.href = (isUrdu ? '/ur/authors/' : '/authors/') + encodeURIComponent(author.slug);
      card.appendChild(name);
      card.appendChild(make('p', 'author-role', isUrdu ? (author.role_ur || author.role_en) : author.role_en));
      const bio = isUrdu ? (author.bio_ur || author.bio_en) : (author.bio_en || author.bio_ur);
      if (bio) card.appendChild(make('p', '', bio));
      list.appendChild(card);
    });
    directory.replaceChildren(list);
  }

  async function load() {
    const match = location.pathname.match(/^\/(?:ur\/)?authors\/([a-z0-9-]+)\/?$/);
    const slug = match?.[1] || new URLSearchParams(location.search).get('slug') || '';
    const canonicalPath = slug ? (isUrdu ? '/ur/authors/' : '/authors/') + slug : (isUrdu ? '/ur/authors' : '/authors');
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', 'https://topstorydesk.tech' + canonicalPath);
    const englishAlternate = document.querySelector('link[hreflang="en-PK"]');
    const urduAlternate = document.querySelector('link[hreflang="ur-PK"]');
    if (englishAlternate) englishAlternate.href = 'https://topstorydesk.tech' + (slug ? '/authors/' + slug : '/authors');
    if (urduAlternate) urduAlternate.href = 'https://topstorydesk.tech' + (slug ? '/ur/authors/' + slug : '/ur/authors');
    const url = '/api/reader?action=authors' + (slug ? '&slug=' + encodeURIComponent(slug) : '');
    try {
      const response = await fetch(url, { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) return;
      if (slug && data.author) renderAuthor(data.author, Array.isArray(data.stories) ? data.stories : []);
      else if (Array.isArray(data.authors)) {
        if (data.authors.length) renderDirectory(data.authors);
        else directory.textContent = word(
          'No individual author profiles are currently published. Profiles appear only after names, roles, biographies and photographs are verified and approved.',
          'فی الحال کسی انفرادی مصنف کا پروفائل شائع نہیں۔ نام، عہدہ، تعارف اور تصویر کی تصدیق اور منظوری کے بعد ہی پروفائل شائع کیا جاتا ہے۔'
        );
      }
    } catch { /* Keep the editorially approved static explanation visible. */ }
  }

  load();
})();
