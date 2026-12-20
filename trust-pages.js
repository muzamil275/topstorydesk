(() => {
  'use strict';

  const path = location.pathname.replace(/\/$/, '') || '/';
  const language = path.startsWith('/ur/') ? 'ur' : 'en';
  const page = path.endsWith('/privacy') ? 'privacy'
    : path.endsWith('/editorial-policy') ? 'editorial-policy'
    : path.endsWith('/newsletter') ? 'newsletter'
    : '';

  if (!page) return;

  const SITE = 'https://topstorydesk.tech';

  function setDocumentLanguage() {
    document.documentElement.lang = language === 'ur' ? 'ur-PK' : 'en-PK';
    document.documentElement.dir = language === 'ur' ? 'rtl' : 'ltr';
  }

  function setPageMetadata(englishPath, urduPath, title, description) {
    const canonicalPath = language === 'ur' ? urduPath : englishPath;
    const canonicalUrl = SITE + canonicalPath;
    document.title = title + ' | TopStoryDesk';

    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) canonical.href = canonicalUrl;

    const descriptionTag = document.querySelector('meta[name="description"]');
    if (descriptionTag) descriptionTag.content = description;

    setAlternateLink('en-PK', SITE + englishPath);
    setAlternateLink('ur-PK', SITE + urduPath);
    setAlternateLink('x-default', SITE + englishPath);
  }

  function setAlternateLink(languageCode, href) {
    let link = document.querySelector('link[rel="alternate"][hreflang="' + languageCode + '"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'alternate';
      link.hreflang = languageCode;
      document.head.appendChild(link);
    }
    link.href = href;
  }

  function setText(element, value) {
    if (element && typeof value === 'string') {
      element.textContent = value;
    }
  }

  function translatePrivacyPage() {
    const main = document.querySelector('main');
    if (!main) return;

    const paragraphs = [...main.querySelectorAll('p')];
    const headings = [...main.querySelectorAll('h2')];

    setText(main.querySelector('h1'), 'رازداری کا نوٹس');
    setText(paragraphs[0], 'آپ کی معلومات');
    setText(paragraphs[1], 'مالک کی منظوری درکار ہے: یہ نوٹس ویب سائٹ کی موجودہ سہولیات اور نیوز لیٹر کے طریقہ کار کی وضاحت کرتا ہے۔ حتمی پالیسی کے طور پر نافذ کرنے سے پہلے پبلشر کو ویب سائٹ کی ترتیب، رابطے کی معلومات اور ڈیٹا محفوظ رکھنے کے طریقوں کی تصدیق کرنا ہوگی۔');

    const translatedHeadings = [
      'قارئین کی ترجیحات',
      'اکاؤنٹس اور پریمیم',
      'نیوز لیٹر',
      'سروس فراہم کرنے والے ادارے',
      'ڈیٹا محفوظ رکھنا اور درخواستیں',
      'تبدیلیاں'
    ];
    const translatedParagraphs = [
      'ویب سائٹ آپ کی زبان اور مطالعے کی ترجیحات براؤزر میں محفوظ کر سکتی ہے تاکہ آپ کے انتخاب یاد رکھے جا سکیں۔ خبروں کے مشاہدات گننے کے لیے فرسٹ پارٹی، HttpOnly کوکی اور یک طرفہ SHA-256 وزیٹر ہیش استعمال ہوتا ہے۔ اس ہیش کا مقصد آپ کی ذاتی شناخت معلوم کرنا نہیں ہے۔',
      'اگر آپ اکاؤنٹ بناتے ہیں تو لاگ اِن اور تصدیق Supabase کے ذریعے ہوتی ہے۔ اکاؤنٹ اور سبسکرپشن کی معلومات سائن اِن اور پریمیم رسائی فراہم کرنے کے لیے استعمال ہوتی ہیں۔ دستی ادائیگی کی تصدیق کے لیے جمع کرائی گئی رسید اور لین دین کی تفصیلات اسی عمل میں استعمال ہوتی ہیں۔',
      'نیوز لیٹر کی رکنیت ای میل کی تصدیق کے بعد فعال ہوتی ہے۔ آپ کا ای میل پتہ اور رضامندی محفوظ کی جاتی ہے۔ رکنیت اس وقت تک زیرِ التوا رہتی ہے جب تک آپ اپنے ان باکس میں موصول ہونے والے پیغام کی تصدیق نہ کریں۔ روزانہ کی بریفنگ میں ان سبسکرائب لنک شامل ہوتا ہے۔ ان سبسکرائب کرنے کے بعد مزید نیوز لیٹر نہیں بھیجے جانے چاہییں۔',
      'ویب سائٹ صفحات، تصدیق، ڈیٹا بیس اور اسٹوریج فراہم کرنے کے لیے ہوسٹنگ اور بیک اینڈ سروسز استعمال کرتی ہے۔ نیوز لیٹر کی ترسیل کے لیے Resend ای میل سروس استعمال ہوتی ہے، جو تصدیقی پیغام اور روزانہ کی بریفنگ پہنچاتی ہے۔',
      'معلومات متعلقہ سہولت چلانے، ضروری انتظامی امور اور اکاؤنٹ یا ادائیگی کے ریکارڈ کی تکمیل کے لیے درکار مدت تک محفوظ رکھی جاتی ہیں۔ حتمی منظوری سے پہلے پبلشر کو مخصوص مدتِ تحفظ اور تصدیق شدہ پرائیویسی رابطہ شائع کرنا ہوگا۔ رازداری سے متعلق درخواست کے لیے Contact Support استعمال کریں۔',
      'ویب سائٹ کی سہولیات یا سروس فراہم کرنے والے اداروں میں تبدیلی کے ساتھ یہ نوٹس بھی اپ ڈیٹ ہو سکتا ہے۔ پبلشر کو نظرثانی کی تاریخ اپ ڈیٹ کرنی چاہیے اور اہم تبدیلیوں کی وضاحت دینی چاہیے۔'
    ];

    headings.forEach((heading, index) => setText(heading, translatedHeadings[index]));
    for (let index = 0; index < translatedParagraphs.length; index += 1) {
      setText(paragraphs[index + 2], translatedParagraphs[index]);
    }
    setText(paragraphs.find(item => item.classList.contains('data-note')), 'مسودے کی حیثیت: پبلشر کی منظوری زیرِ التوا۔ آخری تیاری: 20 دسمبر 2026۔');
    setText(main.querySelector('a[href="/"]'), 'TopStoryDesk کے ہوم پیج پر واپس جائیں');
    setPageMetadata('/privacy', '/ur/privacy', 'رازداری کا نوٹس', 'TopStoryDesk کی رازداری، اکاؤنٹس، نیوز لیٹر اور قارئین کے ڈیٹا کے بارے میں معلومات۔');
  }

  function translateEditorialPolicyPage() {
    const main = document.querySelector('main');
    if (!main) return;

    const paragraphs = [...main.querySelectorAll('p')];
    const headings = [...main.querySelectorAll('h2')];

    setText(main.querySelector('h1'), 'ادارتی پالیسی');
    setText(paragraphs[0], 'ہمارے معیارات');
    setText(paragraphs[1], 'مالک کی منظوری درکار ہے: یہ صفحہ مجوزہ ادارتی معیارات بیان کرتا ہے۔ اس کا مطلب یہ نہیں کہ ذیل میں بیان کردہ ہر عمل مکمل طور پر نافذ یا آزادانہ طور پر آڈٹ ہو چکا ہے۔ پبلشر کو اسے حتمی پالیسی کے طور پر پیش کرنے سے پہلے منظوری دینی ہوگی۔');

    const translatedHeadings = [
      'ذرائع اور تصدیق',
      'درستگی اور پس منظر',
      'تصحیحات',
      'سپانسر شدہ مواد اور مفادات کا ٹکراؤ',
      'مصنوعی ذہانت سے معاونت یافتہ کام',
      'رابطہ اور شکایات'
    ];
    const translatedParagraphs = [
      'خبروں کے خلاصوں میں اصل نیوز پبلشر یا بنیادی دستاویز کا واضح لنک ہونا چاہیے۔ اشاعت سے پہلے ایڈیٹر کو ماخذ، اشاعت کی تاریخ اور متعلقہ پس منظر جانچنا چاہیے۔ ماخذ کا لنک دینا اس کے ہر بیان کی توثیق نہیں ہے۔',
      'خلاصے میں اصل ماخذ کا مفہوم برقرار رہنا چاہیے، تصدیق شدہ حقائق کو الزامات یا پیش گوئیوں سے الگ رکھا جائے، اور غیر مصدقہ دعوے کو ثابت شدہ حقیقت کے طور پر پیش نہ کیا جائے۔ اہم غیر یقینی صورتحال واضح لکھی جانی چاہیے۔',
      'اہم غلطی کی نشاندہی ہونے پر پبلشر کو فوری جائزہ لینا چاہیے، متعلقہ خلاصہ درست کرنا چاہیے اور بڑی تصحیح کی نوعیت قارئین کے سامنے واضح کرنی چاہیے۔ قارئین ویب سائٹ کے سپورٹ رابطے کے ذریعے ممکنہ غلطی کی اطلاع دے سکتے ہیں۔',
      'ادائیگی کے عوض شائع ہونے والے مواد، سپانسرشپ یا دیگر اہم تجارتی تعلقات کو واضح طور پر لیبل کیا جانا چاہیے۔ تجارتی شراکت دار کی ادائیگی یا کنٹرول میں موجود مواد کو آزاد ادارتی رپورٹنگ ظاہر نہیں کرنا چاہیے۔',
      'مصنوعی ذہانت کے ٹولز مسودہ تیار کرنے، ترجمہ یا فارمیٹنگ میں مدد دے سکتے ہیں، لیکن وہ حقائق کی تصدیق کا متبادل نہیں ہیں۔ اشاعت سے پہلے انسانی ایڈیٹر کو حقائق، ترجمے اور ماخذ کے لنکس کا جائزہ لینا چاہیے۔ جہاں قارئین گمراہ ہو سکتے ہوں وہاں AI سے تیار کردہ اہم مواد کی وضاحت ہونی چاہیے۔',
      'قارئین غلطی کی اطلاع دینے، وضاحت مانگنے یا ادارتی شکایت درج کرانے کے لیے Contact Support استعمال کر سکتے ہیں۔ رپورٹ میں متعلقہ خبر اور مسئلے کی تفصیل شامل ہونی چاہیے۔'
    ];

    headings.forEach((heading, index) => setText(heading, translatedHeadings[index]));
    for (let index = 0; index < translatedParagraphs.length; index += 1) {
      setText(paragraphs[index + 2], translatedParagraphs[index]);
    }
    setText(main.querySelector('a[href="/"]'), 'TopStoryDesk کے ہوم پیج پر واپس جائیں');
    setPageMetadata('/editorial-policy', '/ur/editorial-policy', 'ادارتی پالیسی', 'TopStoryDesk کی خبر کے انتخاب، ذرائع، تصحیح اور ادارتی معیارات۔');
  }

  function translateNewsletterPage() {
    const main = document.querySelector('main');
    if (!main) return;

    setText(main.querySelector('p:first-child'), 'TopStoryDesk کا نیوز لیٹر');
    setText(main.querySelector('h1'), 'پانچ خبریں، واضح تصویر');
    setText(main.querySelector('h1')?.nextElementSibling, 'روزانہ کی بریفنگ ای میل کے ذریعے بھیجی جاتی ہے۔ آپ کے ان باکس میں تصدیقی پیغام آنے اور آپ کی تصدیق کے بعد ہی رکنیت فعال ہوگی۔ ہر ای میل میں ان سبسکرائب لنک شامل ہوتا ہے۔');
    setText(main.querySelector('#newsletter-heading'), 'ای میل اپ ڈیٹس');
    setText(main.querySelector('label[for="email"]'), 'ای میل ایڈریس');

    const consentLabel = document.querySelector('#consent')?.closest('label');
    if (consentLabel) {
      consentLabel.lastChild.textContent = ' میں TopStoryDesk کا نیوز لیٹر ای میل کے ذریعے وصول کرنے پر رضامند ہوں۔';
    }

    const submitButton = document.querySelector('#subscribeForm button[type="submit"]');
    setText(submitButton, 'رکنیت کی درخواست بھیجیں');
    setText(main.querySelector('a[href="/privacy.html"]'), 'رازداری کی معلومات');
    setText(main.querySelector('a[href="/"]'), 'TopStoryDesk کے ہوم پیج پر واپس جائیں');

    translateNewsletterMessages();
    observeNewsletterMessages();
    setPageMetadata('/newsletter', '/ur/newsletter', 'نیوز لیٹر', 'TopStoryDesk کی روزانہ پانچ اہم خبروں کی ای میل بریفنگ۔');
  }

  function translatedMessage(value) {
    const translations = {
      'Confirm your email address to activate the newsletter subscription.': 'نیوز لیٹر کی رکنیت فعال کرنے کے لیے اپنے ای میل ایڈریس کی تصدیق کریں۔',
      'Confirm that you want to stop receiving the TopStoryDesk newsletter.': 'تصدیق کریں کہ آپ TopStoryDesk کا نیوز لیٹر وصول کرنا بند کرنا چاہتے ہیں۔',
      'Confirm subscription': 'رکنیت کی تصدیق کریں',
      'Unsubscribe': 'رکنیت ختم کریں',
      'Submitting your request...': 'آپ کی درخواست جمع ہو رہی ہے...',
      'Your email is confirmed. You are subscribed.': 'آپ کے ای میل کی تصدیق ہو گئی ہے۔ آپ نیوز لیٹر کے رکن ہیں۔',
      'You have been unsubscribed.': 'آپ کی رکنیت ختم کر دی گئی ہے۔',
      'Request submitted. Please check your inbox for the confirmation email.': 'درخواست جمع ہو گئی۔ تصدیقی ای میل کے لیے اپنا ان باکس چیک کریں۔',
      'Request submitted': 'درخواست جمع ہو گئی',
      'Connection error. Please try again.': 'کنکشن میں مسئلہ ہے۔ دوبارہ کوشش کریں۔',
      'Request could not be completed.': 'درخواست مکمل نہیں ہو سکی۔',
      'This link is invalid or expired.': 'یہ لنک غلط ہے یا اس کی مدت ختم ہو چکی ہے۔',
      'This link is invalid, expired, or already used.': 'یہ لنک غلط، زائد المیعاد یا پہلے استعمال ہو چکا ہے۔',
      'We could not update your subscription. Please try again later.': 'آپ کی رکنیت اپ ڈیٹ نہیں ہو سکی۔ کچھ دیر بعد دوبارہ کوشش کریں۔'
    };

    return translations[value] || value;
  }

  function translateNewsletterMessages() {
    if (language !== 'ur') return;

    ['#status', '#actionText'].forEach(selector => {
      const element = document.querySelector(selector);
      if (element) element.textContent = translatedMessage(element.textContent);
    });

    const actionButton = document.querySelector('#actionButton');
    if (actionButton) actionButton.textContent = translatedMessage(actionButton.textContent);
  }

  function observeNewsletterMessages() {
    if (language !== 'ur') return;

    const targets = [
      document.getElementById('status'),
      document.getElementById('actionText'),
      document.getElementById('actionButton'),
      document.querySelector('#subscribeForm button[type="submit"]')
    ].filter(Boolean);

    const observer = new MutationObserver(() => {
      targets.forEach(element => {
        const translated = translatedMessage(element.textContent);
        if (translated !== element.textContent) {
          element.textContent = translated;
        }
      });
    });

    targets.forEach(element => observer.observe(element, {
      childList: true,
      characterData: true,
      subtree: true
    }));
  }

  function start() {
    setDocumentLanguage();
    if (language !== 'ur') {
      const canonicalPath = page === 'privacy' ? '/privacy'
        : page === 'editorial-policy' ? '/editorial-policy'
        : '/newsletter';
      const title = page === 'privacy' ? 'Privacy Notice'
        : page === 'editorial-policy' ? 'Editorial Policy'
        : 'Newsletter';
      setPageMetadata(canonicalPath, '/ur' + canonicalPath, title, document.querySelector('meta[name="description"]')?.content || title);
      return;
    }

    if (page === 'privacy') translatePrivacyPage();
    if (page === 'editorial-policy') translateEditorialPolicyPage();
    if (page === 'newsletter') translateNewsletterPage();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();
