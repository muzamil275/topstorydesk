(() => {
  'use strict';

  const root = document.getElementById('storyDataVisuals');
  if (!root) return;

  const storyId = root.dataset.storyId || '';
  const language = document.documentElement.lang.startsWith('ur') ? 'ur' : 'en';
  const grid = root.querySelector('[data-visuals-grid]');

  function localizedValue(record, field) {
    const english = record[field + '_en'];
    const urdu = record[field + '_ur'];
    return language === 'ur' ? (urdu || english || '') : (english || urdu || '');
  }

  function safeExternalUrl(value) {
    try {
      const url = new URL(String(value || ''));
      if (url.protocol !== 'https:' || url.username || url.password) {
        return '';
      }
      return url.href;
    } catch {
      return '';
    }
  }

  function createElement(tagName, className, text) {
    const element = document.createElement(tagName);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = String(text);
    return element;
  }

  function normalizeChartRows(data) {
    if (Array.isArray(data)) {
      return data.map((item, index) => {
        if (item && typeof item === 'object' && !Array.isArray(item)) {
          const label = item.label ?? item.name ?? item.category ?? item.date ?? 'Item ' + (index + 1);
          const value = item.value ?? item.count ?? item.amount ?? item.total ?? '';
          return { label: String(label), value: String(value) };
        }
        return { label: 'Item ' + (index + 1), value: String(item) };
      });
    }

    if (!data || typeof data !== 'object') {
      return [];
    }

    const labels = Array.isArray(data.labels) ? data.labels : null;
    const values = Array.isArray(data.values) ? data.values : null;
    if (labels && values && labels.length === values.length) {
      return labels.map((label, index) => ({
        label: String(label),
        value: String(values[index])
      }));
    }

    return Object.entries(data).map(([label, value]) => ({
      label,
      value: typeof value === 'object' ? JSON.stringify(value) : String(value)
    }));
  }

  function renderDataTable(rows) {
    const table = createElement('table', 'story-data-visual-table');
    const head = createElement('thead');
    const headerRow = createElement('tr');
    headerRow.append(
      createElement('th', '', language === 'ur' ? 'تفصیل' : 'Measure'),
      createElement('th', '', language === 'ur' ? 'قدر' : 'Value')
    );
    head.appendChild(headerRow);

    const body = createElement('tbody');
    rows.forEach(row => {
      const tableRow = createElement('tr');
      tableRow.append(
        createElement('th', '', row.label),
        createElement('td', '', row.value)
      );
      body.appendChild(tableRow);
    });

    table.append(head, body);
    return table;
  }

  function numericChartRows(rows) {
    return rows.map(row => ({
      label: row.label,
      value: Number(String(row.value).replace(/,/g, ''))
    })).filter(row => Number.isFinite(row.value) && row.value >= 0);
  }

  function renderBarChart(rows) {
    const numericRows = numericChartRows(rows);
    if (!numericRows.length) return null;

    const maximum = Math.max(...numericRows.map(row => row.value), 1);
    const chart = createElement('div', 'story-data-visual-bars');
    chart.setAttribute('role', 'img');
    chart.setAttribute(
      'aria-label',
      language === 'ur' ? 'اعداد و شمار کا بار چارٹ' : 'Data comparison bar chart'
    );

    numericRows.forEach(row => {
      const line = createElement('div', 'story-data-visual-bar');
      const label = createElement('span', 'story-data-visual-bar-label', row.label);
      const track = createElement('span', 'story-data-visual-bar-track');
      const fill = createElement('span', 'story-data-visual-bar-fill');
      const value = createElement('strong', 'story-data-visual-bar-value', row.value.toLocaleString());
      fill.style.width = String((row.value / maximum) * 100) + '%';
      track.appendChild(fill);
      line.append(label, track, value);
      chart.appendChild(line);
    });

    return chart;
  }

  function renderSourceLink(record) {
    const sourceUrl = safeExternalUrl(record.source_url);
    if (!sourceUrl) return null;

    const link = createElement(
      'a',
      'story-data-visual-source',
      (language === 'ur' ? 'ماخذ: ' : 'Source: ') + (record.source_name || 'Original source')
    );
    link.href = sourceUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  }

  function renderVisualCard(record) {
    const card = createElement('article', 'story-data-visual-card');
    const title = localizedValue(record, 'title');
    const description = localizedValue(record, 'description');
    const heading = createElement('h3', '', title);
    card.appendChild(heading);

    if (description) {
      card.appendChild(createElement('p', 'story-data-visual-description', description));
    }

    if (record.reporting_period) {
      card.appendChild(createElement(
        'p',
        'story-data-visual-period',
        (language === 'ur' ? 'مدت: ' : 'Reporting period: ') + record.reporting_period
      ));
    }

    const rows = normalizeChartRows(record.data);
    if (rows.length) {
      const barChart = record.chart_type === 'bar' ? renderBarChart(rows) : null;
      if (barChart) {
        card.appendChild(barChart);
      }
      card.appendChild(renderDataTable(rows));
    }

    const sourceLink = renderSourceLink(record);
    if (sourceLink) card.appendChild(sourceLink);

    return card;
  }

  function renderVisuals(records) {
    if (!Array.isArray(records) || records.length === 0) {
      root.hidden = true;
      return;
    }

    const fragment = document.createDocumentFragment();
    records.forEach(record => {
      fragment.appendChild(renderVisualCard(record));
    });

    grid.replaceChildren(fragment);
    root.hidden = false;
  }

  function showVisualError() {
    root.hidden = false;
    grid.replaceChildren(
      createElement(
        'p',
        'story-data-visual-status',
        language === 'ur'
          ? 'اعداد و شمار عارضی طور پر دستیاب نہیں۔'
          : 'Related data is temporarily unavailable.'
      )
    );
  }

  async function loadStoryDataVisuals() {
    if (!/^[1-9][0-9]{0,18}$/.test(storyId)) {
      root.hidden = true;
      return;
    }

    try {
      const response = await fetch(
        '/api/reader?action=data-visuals&storyId=' + encodeURIComponent(storyId),
        { cache: 'no-store' }
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || 'Data visuals could not be loaded.');
      }
      renderVisuals(payload.visuals);
    } catch {
      showVisualError();
    }
  }

  loadStoryDataVisuals();
})();
