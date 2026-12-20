(() => {
  'use strict';

  const root = document.getElementById('storyDataVisuals');
  if (!root) return;
  const isUrdu = location.pathname.startsWith('/ur/');
  if (isUrdu) {
    document.documentElement.lang = 'ur-PK';
    document.documentElement.dir = 'rtl';
    document.title = 'اعداد و شمار اور انفوگرافکس | TopStoryDesk';
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', 'https://topstorydesk.tech/ur/data');
    document.querySelector('main > .data-kicker').textContent = 'اعداد و شمار اور ان کا پس منظر';
    document.querySelector('main > h1').textContent = 'پاکستان میں مہنگائی ایک نظر میں';
    document.querySelector('main > p:nth-of-type(2)').textContent = 'نومبر 2026 میں صارف قیمت اشاریہ (CPI) کی مہنگائی، نومبر 2025 کے مقابلے میں۔ اس اجراء میں دیہی شرح شہری شرح سے زیادہ تھی۔';
    document.querySelector('.data-card > .data-kicker').textContent = 'سالانہ CPI · نومبر 2026';
    document.querySelector('#cpi-chart-title').textContent = 'قیمتوں میں سالانہ تبدیلی';
    document.querySelectorAll('.data-row span:first-child').forEach((node, index) => { node.textContent = ['ملکی','شہری','دیہی'][index] || node.textContent; });
    const headers = document.querySelectorAll('.data-table th');
    ['علاقہ','ماہانہ تبدیلی','سالانہ تبدیلی'].forEach((value, index) => { if (headers[index]) headers[index].textContent = value; });
    const labels = document.querySelectorAll('.data-table tbody tr td:first-child');
    ['ملکی','شہری','دیہی'].forEach((value, index) => { if (labels[index]) labels[index].textContent = value; });
    document.querySelector('.data-card > p.data-note').textContent = 'پیمانہ: 0 سے 12 فیصد۔ اعداد فیصدی تبدیلی ظاہر کرتے ہیں، قیمتوں کی سطح نہیں۔';
    document.querySelector('main > p:nth-of-type(3)').innerHTML = '<strong>اعداد کا مطلب:</strong> سالانہ موازنہ نومبر 2026 کو نومبر 2025 سے، جبکہ ماہانہ موازنہ نومبر 2026 کو اکتوبر 2026 سے ملاتا ہے۔ PBS کا CPI بنیادی سال 2015-16 استعمال کرتا ہے۔';
    document.querySelector('main > p:nth-of-type(4) strong').textContent = 'ماخذ: ';
    document.querySelector('main > p:nth-of-type(4) a').textContent = 'پاکستان ادارۂ شماریات، نومبر 2026 کی ماہانہ مہنگائی رپورٹ';
    document.querySelector('main > p.data-note').textContent = 'ماخذ کی اشاعت: 1 دسمبر 2026۔ TopStoryDesk کی آخری جانچ: 20 دسمبر 2026۔ یہ جامد معلومات ہیں، براہِ راست فیڈ نہیں۔ ماخذ اعداد میں نظرثانی کر سکتا ہے۔';
    document.querySelector('main > h2:last-of-type').textContent = 'اعداد و شمار کے اصول';
    document.querySelector('main > h2:last-of-type + p').textContent = 'TopStoryDesk کے چارٹس میں ماخذ، مدت، اکائیاں، اشاعت کی تاریخ اور ضروری وضاحت شامل ہوتی ہے۔ ترجیحی ذرائع میں پاکستان ادارۂ شماریات، اسٹیٹ بینک، پاکستان اکنامک سروے اور سرکاری ادارے شامل ہیں۔';
    document.querySelector('main > h2:last-of-type + p + p').textContent = 'چارٹ کو براہِ راست فیڈ صرف اسی صورت کہا جائے گا جب وہ تکنیکی طور پر اصل ماخذ سے منسلک ہو۔ ماخذ کے اعداد تبدیل ہوں تو چارٹ اور آخری جانچ کی تاریخ اپ ڈیٹ کی جائے۔ تخمینوں کو واضح طور پر تخمینہ لکھا جائے۔';
    document.querySelector('main > p:last-child a').textContent = 'TopStoryDesk کے ہوم پیج پر واپس جائیں';
    document.querySelector('main > p:last-child a').href = '/ur/';
  }
  const word = (en, ur) => isUrdu ? ur : en;
  const element = (tag, className, value) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  };
  const svgElement = (tag, attrs) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, String(value)));
    return node;
  };
  function pointsFor(data) {
    if (Array.isArray(data)) {
      return data.map((row, index) => ({
        label: String(row.label || row.name || (index + 1)),
        value: Number(row.value)
      })).filter(row => Number.isFinite(row.value));
    }
    if (data && Array.isArray(data.labels) && Array.isArray(data.values)) {
      return data.labels.map((label, index) => ({ label: String(label), value: Number(data.values[index]) }))
        .filter(row => Number.isFinite(row.value));
    }
    return [];
  }

  function drawChart(card, visual) {
    const points = pointsFor(visual.data);
    if (!points.length) return;
    const svg = svgElement('svg', { viewBox: '0 0 640 250', role: 'img', 'aria-label': visual.title_en || 'Data chart' });
    const max = Math.max(1, ...points.map(point => point.value));
    const chartType = visual.chart_type;
    if (chartType === 'table') {
      const table = element('table', 'data-table');
      const body = document.createElement('tbody');
      points.forEach(point => {
        const row = document.createElement('tr');
        row.append(element('th', '', point.label), element('td', '', point.value + (visual.units ? ' ' + visual.units : '')));
        body.appendChild(row);
      });
      table.appendChild(body);
      card.appendChild(table);
      return;
    }
    if (chartType === 'line') {
      const coordinates = points.map((point, index) => {
        const x = 40 + (points.length < 2 ? 0 : index * 560 / (points.length - 1));
        const y = 210 - point.value / max * 175;
        return x + ',' + y;
      }).join(' ');
      svg.appendChild(svgElement('polyline', { points: coordinates, fill: 'none', stroke: 'currentColor', 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
      points.forEach((point, index) => {
        const x = 40 + (points.length < 2 ? 0 : index * 560 / (points.length - 1));
        const y = 210 - point.value / max * 175;
        svg.appendChild(svgElement('circle', { cx: x, cy: y, r: 5, fill: 'currentColor' }));
        const label = svgElement('text', { x, y: 238, 'text-anchor': 'middle', 'font-size': 12, fill: 'currentColor' });
        label.textContent = point.label.slice(0, 12);
        svg.appendChild(label);
      });
    } else if (chartType === 'pie' || chartType === 'infographic') {
      const total = points.reduce((sum, point) => sum + Math.max(0, point.value), 0);
      if (total <= 0) return;
      const centerX = chartType === 'pie' ? 205 : 170;
      const centerY = 120;
      const radius = chartType === 'pie' ? 92 : 78;
      let angle = -Math.PI / 2;
      points.forEach((point, index) => {
        const value = Math.max(0, point.value);
        if (value <= 0) return;
        const nextAngle = angle + value / total * Math.PI * 2;
        const x1 = centerX + radius * Math.cos(angle);
        const y1 = centerY + radius * Math.sin(angle);
        const x2 = centerX + radius * Math.cos(nextAngle);
        const y2 = centerY + radius * Math.sin(nextAngle);
        const largeArc = nextAngle - angle > Math.PI ? 1 : 0;
        const pathData = ['M', centerX, centerY, 'L', x1, y1, 'A', radius, radius, 0, largeArc, 1, x2, y2, 'Z'].join(' ');
        svg.appendChild(svgElement('path', { d: pathData, fill: 'currentColor', opacity: .85 - (index % 5) * .12, stroke: 'white', 'stroke-width': 2 }));
        const legendY = 32 + index * 30;
        svg.appendChild(svgElement('rect', { x: 365, y: legendY - 10, width: 12, height: 12, rx: 2, fill: 'currentColor', opacity: .85 - (index % 5) * .12 }));
        const label = svgElement('text', { x: 386, y: legendY, 'font-size': 13, fill: 'currentColor' });
        label.textContent = point.label.slice(0, 22) + ': ' + value;
        svg.appendChild(label);
        angle = nextAngle;
      });
    } else {
      const width = Math.min(72, 520 / points.length);
      points.forEach((point, index) => {
        const x = 48 + index * (544 / points.length);
        const height = point.value / max * 175;
        svg.appendChild(svgElement('rect', { x, y: 210 - height, width, height, rx: 5, fill: 'currentColor', opacity: .78 }));
        const label = svgElement('text', { x: x + width / 2, y: 238, 'text-anchor': 'middle', 'font-size': 12, fill: 'currentColor' });
        label.textContent = point.label.slice(0, 12);
        svg.appendChild(label);
      });
    }
    card.appendChild(svg);
  }

  function renderVisual(visual) {
    const card = element('article', 'data-card story-data-card');
    const title = isUrdu ? (visual.title_ur || visual.title_en) : visual.title_en;
    card.appendChild(element('h2', '', title));
    const description = isUrdu ? (visual.description_ur || visual.description_en) : visual.description_en;
    if (description) card.appendChild(element('p', '', description));
    drawChart(card, visual);
    const sourceUrl = (() => {
      try {
        const url = new URL(visual.source_url);
        return url.protocol === 'https:' ? url.href : '';
      } catch { return ''; }
    })();
    if (sourceUrl) {
      const source = element('a', '', word('Source: ', 'ماخذ: ') + (visual.source_name || 'Source'));
      source.href = sourceUrl;
      source.target = '_blank';
      source.rel = 'noopener noreferrer';
      card.appendChild(source);
    }
    const metadata = [visual.reporting_period, visual.units, visual.released_at, visual.last_checked_at]
      .filter(Boolean).join(' · ');
    if (metadata) card.appendChild(element('p', 'data-note', metadata));
    const post = Array.isArray(visual.news_posts) ? visual.news_posts[0] : visual.news_posts;
    if (post?.id) {
      const story = element('a', '', word('Read related story', 'متعلقہ خبر پڑھیں'));
      story.href = (isUrdu ? '/ur/story/' : '/story/') + encodeURIComponent(post.id);
      card.appendChild(story);
    }
    return card;
  }

  async function load() {
    try {
      const response = await fetch('/api/reader?action=data-visuals', { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !Array.isArray(data.visuals) || !data.visuals.length) return;
      const heading = element('h2', '', word('Story-linked data and infographics', 'خبروں سے منسلک اعداد و شمار اور انفوگرافکس'));
      root.replaceChildren(heading, ...data.visuals.map(renderVisual));
      root.hidden = false;
    } catch {
      root.hidden = true;
    }
  }

  load();
})();
