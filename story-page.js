(() => {
  'use strict';

  const section = document.getElementById('premiumBrief');
  if (!section) return;
  const storyId = section.dataset.storyId || '';
  const language = document.documentElement.lang.startsWith('ur') ? 'ur' : 'en';
  const token = localStorage.getItem('pnw_token') || '';
  if (!token || !/^[1-9][0-9]{0,18}$/.test(storyId)) return;

  function text(en, ur) {
    return language === 'ur' ? ur : en;
  }

  function addTextBlock(parent, headingText, bodyText) {
    if (!String(bodyText || '').trim()) return;
    const block = document.createElement('section');
    const heading = document.createElement('h2');
    const paragraph = document.createElement('p');
    heading.textContent = headingText;
    paragraph.textContent = bodyText;
    block.append(heading, paragraph);
    parent.appendChild(block);
  }

  function showStatus(message, retry) {
    section.hidden = false;
    section.textContent = '';
    const paragraph = document.createElement('p');
    paragraph.textContent = message;
    section.appendChild(paragraph);
    if (retry) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'premium-retry';
      button.textContent = text('Try again', 'دوبارہ کوشش کریں');
      button.addEventListener('click', loadPremiumBrief);
      section.appendChild(button);
    }
  }

  async function loadPremiumBrief() {
    section.hidden = true;
    try {
      const response = await fetch('/api/reader?action=premium-brief&id=' + encodeURIComponent(storyId), {
        headers: { Authorization: 'Bearer ' + token },
        cache: 'no-store'
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) {
        showStatus(text('Sign in to access Premium story analysis.', 'پریمیم تجزیہ پڑھنے کے لیے سائن اِن کریں۔'), false);
        return;
      }
      if (response.status === 403) {
        showStatus(text('An active Premium subscription is required to read this section.', 'یہ حصہ پڑھنے کے لیے فعال پریمیم سبسکرپشن درکار ہے۔'), false);
        return;
      }
      if (response.status === 404) return;
      if (!response.ok) throw new Error('Premium content unavailable.');
      section.textContent = '';
      section.hidden = false;
      section.classList.toggle('priority-layout', data.priority_layout === true);
      section.setAttribute('aria-label', text('Premium story briefing', 'پریمیم خبر کی تفصیلی بریفنگ'));
      addTextBlock(section, text('Deep Brief', 'تفصیلی بریف'), language === 'ur' ? data.deep_brief_ur : data.deep_brief_en);
      addTextBlock(section, text('Source Context', 'ماخذ کا پس منظر'), language === 'ur' ? data.source_context_ur : data.source_context_en);
      if (!section.children.length) section.hidden = true;
    } catch {
      showStatus(text('Premium content could not be loaded. Please retry.', 'پریمیم مواد لوڈ نہیں ہو سکا۔ دوبارہ کوشش کریں۔'), true);
    }
  }

  loadPremiumBrief();
})();
