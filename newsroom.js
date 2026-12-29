(function () {
  'use strict';

  const form = document.getElementById('newsroomForm');
  const list = document.getElementById('newsroomList');
  const status = document.getElementById('newsroomStatus');
  const filter = document.getElementById('statusFilter');
  const apiBase = String(window.PNW_CONFIG?.API_URL || '/api').replace(/\/$/, '');
  const tokenKey = 'pnw_token';
  let stories = [];

  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[character]));

  function localDateInPakistan() {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Karachi',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(new Date());
    const value = {};
    for (const part of parts) value[part.type] = part.value;
    return value.year + '-' + value.month + '-' + value.day;
  }

  function setStatus(message, kind) {
    status.textContent = message;
    status.dataset.kind = kind || '';
  }

  function getToken() {
    try {
      return localStorage.getItem(tokenKey) || '';
    } catch {
      return '';
    }
  }

  async function request(path, options = {}) {
    const token = getToken();
    if (!token) {
      const error = new Error('Sign in with the newsroom owner account to continue.');
      error.status = 401;
      throw error;
    }

    const headers = new Headers(options.headers || {});
    headers.set('Authorization', 'Bearer ' + token);
    if (options.body) headers.set('Content-Type', 'application/json');

    const response = await fetch(apiBase + path, {
      ...options,
      headers,
      cache: 'no-store',
      signal: AbortSignal.timeout(20000)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.error || 'Newsroom request failed.');
      error.status = response.status;
      error.data = data;
      throw error;
    }
    return data;
  }

  function formValues() {
    const values = new FormData(form);
    const scheduled = String(values.get('scheduledPublishAt') || '');
    return {
      section: String(values.get('section') || ''),
      category: String(values.get('category') || ''),
      titleEn: String(values.get('titleEn') || ''),
      titleUr: String(values.get('titleUr') || ''),
      excerptEn: String(values.get('excerptEn') || ''),
      excerptUr: String(values.get('excerptUr') || ''),
      imageUrl: String(values.get('imageUrl') || ''),
      imageAltEn: String(values.get('imageAltEn') || ''),
      imageAltUr: String(values.get('imageAltUr') || ''),
      sourceName: String(values.get('sourceName') || ''),
      sourceUrl: String(values.get('sourceUrl') || ''),
      publishedOn: String(values.get('publishedOn') || ''),
      dailyRank: Number(values.get('dailyRank')),
      workflowStatus: String(values.get('workflowStatus') || 'draft'),
      scheduledPublishAt: scheduled ? new Date(scheduled).toISOString() : null,
      changeNoteEn: String(values.get('changeNoteEn') || ''),
      changeNoteUr: String(values.get('changeNoteUr') || '')
    };
  }

  function formatDate(value) {
    if (!value) return '';
    const date = new Date(value + (String(value).length === 10 ? 'T00:00:00+05:00' : ''));
    if (Number.isNaN(date.getTime())) return String(value);
    return new Intl.DateTimeFormat('en-PK', {
      dateStyle: 'medium',
      timeStyle: value.length > 10 ? 'short' : undefined,
      timeZone: 'Asia/Karachi'
    }).format(date);
  }

  function renderStories() {
    if (!stories.length) {
      list.innerHTML = '<div class="newsroom-empty">No stories found for this filter.</div>';
      return;
    }

    list.innerHTML = stories.map(story => {
      const title = story.title_en || story.title_ur || 'Untitled story';
      const scheduled = story.scheduled_publish_at
        ? '<p>Scheduled: ' + escapeHtml(formatDate(story.scheduled_publish_at)) + ' PKT</p>'
        : '';
      const statusLabel = String(story.workflow_status || (story.is_published ? 'published' : 'draft')).toUpperCase();
      return '<article class="newsroom-story" data-story-id="' + escapeHtml(story.id) + '">' +
        '<span class="newsroom-badge">' + escapeHtml(statusLabel) + '</span>' +
        '<h3>' + escapeHtml(title) + '</h3>' +
        '<p>' + escapeHtml(story.title_ur || '') + '</p>' +
        '<p>' + escapeHtml(story.section || story.category || '') +
        ' · Rank ' + escapeHtml(story.daily_rank) +
        ' · ' + escapeHtml(formatDate(story.published_on)) + '</p>' +
        scheduled +
        '<div class="newsroom-story-actions">' +
        '<button type="button" data-edit="' + escapeHtml(story.id) + '">Edit</button>' +
        (story.workflow_status === 'draft'
          ? '<button type="button" class="secondary" data-review="' + escapeHtml(story.id) + '">Send to Review</button>'
          : '') +
        (story.workflow_status === 'review'
          ? '<button type="button" data-publish="' + escapeHtml(story.id) + '">Publish now</button>'
          : '') +
        '<button type="button" class="secondary" data-delete="' + escapeHtml(story.id) + '">Delete</button>' +
        '</div></article>';
    }).join('');
  }

  async function loadStories() {
    list.innerHTML = '<div class="newsroom-empty">Loading stories…</div>';
    try {
      const data = await request('/admin/news?status=' + encodeURIComponent(filter.value));
      stories = Array.isArray(data.posts) ? data.posts : [];
      renderStories();
    } catch (error) {
      list.innerHTML = '<div class="newsroom-empty">' + escapeHtml(error.message) + '</div>';
      if (error.status === 401 || error.status === 403) {
        const home = document.createElement('p');
        home.innerHTML = '<a class="newsroom-link" href="/">Return to TopStoryDesk and sign in.</a>';
        list.appendChild(home);
      }
    }
  }

  function toLocalInput(value) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const offset = date.getTimezoneOffset() * 60000;
    return new Date(date.getTime() - offset).toISOString().slice(0, 16);
  }

  function populateForm(story) {
    form.elements.id.value = story.id || '';
    form.elements.section.value = story.section || 'pakistan';
    form.elements.category.value = story.category || '';
    form.elements.titleEn.value = story.title_en || '';
    form.elements.titleUr.value = story.title_ur || '';
    form.elements.excerptEn.value = story.excerpt_en || '';
    form.elements.excerptUr.value = story.excerpt_ur || '';
    form.elements.imageUrl.value = story.image_url || '';
    form.elements.imageAltEn.value = story.image_alt_en || '';
    form.elements.imageAltUr.value = story.image_alt_ur || '';
    form.elements.sourceName.value = story.source_name || '';
    form.elements.sourceUrl.value = story.source_url || '';
    form.elements.publishedOn.value = story.published_on || localDateInPakistan();
    form.elements.dailyRank.value = String(story.daily_rank || 6);
    form.elements.workflowStatus.value = story.workflow_status || (story.is_published ? 'published' : 'draft');
    form.elements.scheduledPublishAt.value = toLocalInput(story.scheduled_publish_at);
    form.elements.changeNoteEn.value = 'Story updated.';
    form.elements.changeNoteUr.value = 'خبر میں ترمیم کی گئی۔';
    document.getElementById('form-heading').textContent = 'Edit story #' + story.id;
    setStatus('Editing story #' + story.id + '.', 'success');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function clearForm() {
    form.reset();
    form.elements.id.value = '';
    form.elements.publishedOn.value = localDateInPakistan();
    form.elements.dailyRank.value = '6';
    form.elements.workflowStatus.value = 'draft';
    document.getElementById('form-heading').textContent = 'Create or edit a story';
    setStatus('', '');
  }

  async function save(event) {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    setStatus('Saving story…', '');

    try {
      const id = String(form.elements.id.value || '');
      const payload = formValues();
      const path = id ? '/admin/news?id=' + encodeURIComponent(id) : '/admin/news';
      const data = await request(path, {
        method: id ? 'PATCH' : 'POST',
        body: JSON.stringify(payload)
      });
      setStatus(
        'Story saved as ' + String(data.status || payload.workflowStatus).toUpperCase() +
        '. Image and duplicate checks passed for this action.',
        'success'
      );
      clearForm();
      await loadStories();
    } catch (error) {
      const duplicate = error.data?.duplicate;
      setStatus(
        error.message + (duplicate?.titleEn ? ' Similar headline: ' + duplicate.titleEn : ''),
        'error'
      );
    } finally {
      button.disabled = false;
    }
  }

  async function changeStatus(storyId, nextStatus) {
    const story = stories.find(item => String(item.id) === String(storyId));
    if (!story) return;
    populateForm(story);
    form.elements.workflowStatus.value = nextStatus;
    if (nextStatus === 'published') {
      form.elements.scheduledPublishAt.value = '';
      setStatus('Review the fields, then select Save story to publish. Image checks run before publication.', '');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    await save(new Event('submit', { cancelable: true }));
  }

  async function deleteStory(storyId) {
    if (!window.confirm('Delete this story permanently?')) return;
    try {
      await request('/admin/news?id=' + encodeURIComponent(storyId), { method: 'DELETE' });
      setStatus('Story deleted.', 'success');
      await loadStories();
    } catch (error) {
      setStatus(error.message, 'error');
    }
  }

  form.addEventListener('submit', save);
  document.getElementById('resetNewsroom').addEventListener('click', clearForm);
  document.getElementById('refreshNewsroom').addEventListener('click', loadStories);
  filter.addEventListener('change', loadStories);

  list.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.edit) {
      const story = stories.find(item => String(item.id) === button.dataset.edit);
      if (story) populateForm(story);
    } else if (button.dataset.review) {
      changeStatus(button.dataset.review, 'review').catch(error => setStatus(error.message, 'error'));
    } else if (button.dataset.publish) {
      changeStatus(button.dataset.publish, 'published').catch(error => setStatus(error.message, 'error'));
    } else if (button.dataset.delete) {
      deleteStory(button.dataset.delete);
    }
  });

  clearForm();
  loadStories();
})();