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

  const analyticsMetrics = document.getElementById('readerAnalyticsMetrics');
  const analyticsStories = document.getElementById('readerAnalyticsStories');
  const analyticsStatus = document.getElementById('readerAnalyticsStatus');
  const analyticsUpdated = document.getElementById('readerAnalyticsUpdated');
  const analyticsRefreshButton = document.getElementById('refreshReaderAnalytics');
  let analyticsRequestInFlight = false;
  let analyticsAccessDenied = false;

  function formatCount(value) {
    const count = Number(value || 0);
    if (!Number.isFinite(count) || count < 0) return '0';
    return new Intl.NumberFormat('en-PK', {
      maximumFractionDigits: 0
    }).format(count);
  }

  function setAnalyticsStatus(message, kind) {
    if (!analyticsStatus) return;
    analyticsStatus.textContent = message;
    analyticsStatus.dataset.kind = kind || '';
  }

  function renderReaderAnalytics(data) {
    if (!analyticsMetrics || !analyticsStories) return;

    const totals = data.totals || {};
    const metricDefinitions = [
      ['Total views', totals.total_views],
      ['Unique visitors', totals.unique_visitors],
      ['Views - 24 hours', totals.views_24h],
      ['Visitors - 24 hours', totals.visitors_24h],
      ['Views - 7 days', totals.views_7d],
      ['Visitors - 7 days', totals.visitors_7d],
      ['Stories with views', totals.stories_with_views]
    ];

    analyticsMetrics.innerHTML = metricDefinitions.map(([label, value]) =>
      '<article class="reader-analytics-metric">' +
        '<span>' + escapeHtml(label) + '</span>' +
        '<strong>' + escapeHtml(formatCount(value)) + '</strong>' +
      '</article>'
    ).join('');

    const storyRows = Array.isArray(data.stories) ? data.stories : [];
    if (!storyRows.length) {
      analyticsStories.innerHTML =
        '<div class="reader-analytics-empty">No recorded article views are available yet.</div>';
    } else {
      analyticsStories.innerHTML =
        '<table class="reader-analytics-table">' +
          '<thead><tr>' +
            '<th scope="col">Story</th>' +
            '<th scope="col">All-time views</th>' +
            '<th scope="col">Unique visitors</th>' +
            '<th scope="col">24h views</th>' +
            '<th scope="col">24h visitors</th>' +
            '<th scope="col">7d views</th>' +
            '<th scope="col">7d visitors</th>' +
            '<th scope="col">Last viewed - PKT</th>' +
          '</tr></thead>' +
          '<tbody>' + storyRows.map(story => {
            const titleEn = story.title_en || story.title_ur || 'Untitled story';
            const titleUr = story.title_ur || '';
            const lastViewed = story.last_viewed_at
              ? formatDate(story.last_viewed_at) + ' PKT'
              : 'Not recorded';
            return '<tr>' +
              '<td>' +
                '<span class="reader-analytics-story-title">' + escapeHtml(titleEn) + '</span>' +
                (titleUr
                  ? '<span class="reader-analytics-story-urdu" lang="ur" dir="rtl">' +
                    escapeHtml(titleUr) + '</span>'
                  : '') +
                '<span class="reader-analytics-story-urdu">#' +
                  escapeHtml(story.id) + ' · ' +
                  escapeHtml(story.section || story.category || '') +
                '</span>' +
              '</td>' +
              '<td data-number>' + escapeHtml(formatCount(story.total_views)) + '</td>' +
              '<td data-number>' + escapeHtml(formatCount(story.unique_visitors)) + '</td>' +
              '<td data-number>' + escapeHtml(formatCount(story.views_24h)) + '</td>' +
              '<td data-number>' + escapeHtml(formatCount(story.visitors_24h)) + '</td>' +
              '<td data-number>' + escapeHtml(formatCount(story.views_7d)) + '</td>' +
              '<td data-number>' + escapeHtml(formatCount(story.visitors_7d)) + '</td>' +
              '<td>' + escapeHtml(lastViewed) + '</td>' +
            '</tr>';
          }).join('') + '</tbody></table>';
    }

    if (analyticsUpdated) {
      analyticsUpdated.textContent = data.generatedAt
        ? 'Updated ' + formatDate(data.generatedAt) + ' PKT'
        : 'Updated just now';
    }
  }

  async function loadOwnerAnalytics(force = false) {
    if (!analyticsMetrics || !analyticsStories || analyticsRequestInFlight) return;
    if (analyticsAccessDenied && !force) return;
    if (document.visibilityState === 'hidden' && !force) return;

    analyticsRequestInFlight = true;
    if (analyticsRefreshButton) analyticsRefreshButton.disabled = true;
    if (analyticsUpdated && !analyticsUpdated.textContent) {
      analyticsUpdated.textContent = 'Loading…';
    }
    if (!analyticsMetrics.innerHTML.trim()) {
      analyticsMetrics.innerHTML = '<div class="reader-analytics-empty">Loading reader analytics…</div>';
    }
    setAnalyticsStatus('Refreshing recorded reader activity…', '');

    try {
      const data = await request('/reader?action=owner-analytics');
      if (!data || typeof data !== 'object' || !data.totals ||
          typeof data.totals !== 'object' || !Array.isArray(data.stories)) {
        throw new Error('Reader analytics returned an invalid response.');
      }

      analyticsAccessDenied = false;
      renderReaderAnalytics(data);
      setAnalyticsStatus('Reader analytics are up to date.', 'success');
    } catch (error) {
      if (error.status === 401 || error.status === 403) {
        analyticsAccessDenied = true;
        analyticsMetrics.innerHTML =
          '<div class="reader-analytics-empty">Owner sign-in is required to view these statistics.</div>';
        analyticsStories.innerHTML =
          '<div class="reader-analytics-empty">Story-level readership is available only to the verified owner.</div>';
        if (analyticsUpdated) analyticsUpdated.textContent = 'Owner access required';
        setAnalyticsStatus(
          error.status === 403
            ? 'This account does not have owner access.'
            : 'Sign in with the owner account, then refresh this panel.',
          'error'
        );
      } else {
        setAnalyticsStatus(error.message || 'Reader analytics are temporarily unavailable.', 'error');
      }
    } finally {
      analyticsRequestInFlight = false;
      if (analyticsRefreshButton) analyticsRefreshButton.disabled = false;
    }
  }

  form.addEventListener('submit', save);
  document.getElementById('resetNewsroom').addEventListener('click', clearForm);
  document.getElementById('refreshNewsroom').addEventListener('click', loadStories);
  analyticsRefreshButton?.addEventListener('click', () => loadOwnerAnalytics(true));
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
  loadOwnerAnalytics();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') loadOwnerAnalytics();
  });
  window.addEventListener('focus', () => loadOwnerAnalytics());
  window.setInterval(() => {
    if (document.visibilityState === 'visible') loadOwnerAnalytics();
  }, 60_000);
})();