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
  if (isUrdu) {
    document.documentElement.lang = 'ur-PK';
    document.documentElement.dir = 'rtl';
    document.title = 'رابطہ اور معاونت | TopStoryDesk';
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', 'https://topstorydesk.tech/ur/contact');
    document.querySelector('.eyebrow').textContent = 'قارئین کی معاونت';
    document.querySelector('h1').textContent = 'رابطہ اور معاونت';
    document.querySelector('main > p:nth-of-type(2)').textContent = 'عمومی سوال، خبر کی اطلاع، تصحیح کی درخواست یا تکنیکی معاونت کے لیے پیغام بھیجیں۔ تصحیح کے لیے خبر کا لنک بھی شامل کریں۔';
    document.querySelector('#contactHeading').textContent = 'پیغام بھیجیں';
    const labels = form.querySelectorAll('label');
    ['نام', 'ای میل', 'موضوع', 'پیغام'].forEach((label, index) => { if (labels[index]?.firstChild) labels[index].firstChild.textContent = label; });
    const options = form.querySelectorAll('option');
    ['عمومی سوال', 'خبر کی اطلاع', 'تصحیح کی درخواست', 'تکنیکی معاونت'].forEach((label, index) => { if (options[index]) options[index].textContent = label; });
    form.querySelector('button[type="submit"]').textContent = 'پیغام بھیجیں';
    document.querySelector('.contact-actions a').textContent = 'TopStoryDesk پر واپس جائیں';
    document.querySelector('.contact-actions a').href = '/ur/';
    document.querySelector('.contact-shell > p:last-child small').textContent = 'آپ کا پیغام ویب سائٹ پر شائع نہیں کیا جائے گا؛ اسے صرف ترتیب شدہ رابطہ ای میل پر بھیجا جائے گا۔';
  }
  const email = String(config.SUPPORT_EMAIL || '').trim();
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

  if (isUrdu && emailLink && email) {
    emailLink.textContent = 'رابطہ ای میل: ' + email;
  }
  if (isUrdu && phoneLink && phone) {
    phoneLink.textContent = 'واٹس ایپ معاونت';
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
      message: String(fields.get('message') || '').trim(),\n      website: String(fields.get('website') || '').trim()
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
