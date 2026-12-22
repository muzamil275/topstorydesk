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
    ['نام', 'ای میل', 'موضوع', 'پیغام'].forEach((label, index) => { if (labels[index]?.firstChild)���q�^