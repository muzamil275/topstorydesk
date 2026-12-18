(() => {
  'use strict';

  const form = document.getElementById('contactForm');
  if (!form) return;
  const status = document.getElementById('contactStatus');
  const submit = form.querySelector('button[type="submit"]');
  const emailLink = document.getElementById('officialContactEmail');
  const phoneLink = document.getElementById('officialContactWhatsApp');
  const config = window.PNW_CONFIG || {};
  const isUrdu = document.documentElement.lang === 'ur' || location.pathname.startsWith('/ur/');
  const email = String(config.OWNER_EMAIL || '').trim();
  const phone = String(config.OWNER_PHONE || '').replace(/[^0-9]/g, '');

  if (emailLink && email) {
    emailLink.href = 'mailto:' + email;
    emailLink.textContent = email;
  } else if (emailLink) {
    emailLink.textContent = isUrdu ? 'رابطہ ای میل دستیاب نہیں' : 'Contact email is not configured';
    emailLink.removeAttribute('href');
  }
  if (phoneLink && phone) {
    phoneLink.href = 'https://wa.me/' + phone;
  } else if (phoneLink) {
    phoneLink.hidden = true;
  }

  function setStatus(message, kind) {
    status.textContent = message;
    status.dataset.kind = kind || '';
  }

  async function submitContact(event) {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const fields = new FormData(form);
    const payload = {
      name: String(fields.get('name') || '').trim(),
      email: String(fields.get('email') || '').trim(),
      topic: String(fields.get('topic') || ''),
      message: String(fields.get('message') || '').trim()
    };
    submit.disabled = true;
    submit.textContent = isUrdu ? 'بھیجا جا رہا ہے…' : 'Sending…';
    setStatus(isUrdu ? 'آپ کا پیغام بھیجا جا رہا ہے۔' : 'Sending your message…', 'loading');
    try {
      const response = await fetch('/api/reader?action=contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Message delivery is unavailable.');
      form.reset();
      setStatus(isUrdu ? 'آپ کا پیغام بھیج دیا گیا ہے۔ شکریہ۔' : data.message || 'Your message has been sent. Thank you.', 'success');
    } catch (error) {
      const fallback = isUrdu
        ? 'پیغام نہیں بھیجا جا سکا۔ براہِ کرم دوبارہ کوشش کریں یا آفیشل ای میل استعمال کریں۔'
        : 'Your message could not be sent. Please try again or use the official email.';
      setStatus(isUrdu ? fallback : (error.message || fallback), 'error');
    } finally {
      submit.disabled = false;
      submit.textContent = isUrdu ? 'پیغام بھیجیں' : 'Send message';
    }
  }

  form.addEventListener('submit', submitContact);
})();
