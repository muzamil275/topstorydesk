(() => {
  'use strict';
  if (!location.pathname.startsWith('/ur/')) return;
  document.documentElement.lang = 'ur-PK';
  document.documentElement.dir = 'rtl';
  document.title = 'استعمال کی شرائط | TopStoryDesk';
  document.querySelector('link[rel="canonical"]')?.setAttribute('href', 'https://topstorydesk.tech/ur/terms');
  document.querySelector('header a')?.setAttribute('href', '/ur/');
  const main = document.querySelector('main');
  if (!main) return;
  const eyebrow = main.querySelector('.eyebrow');
  if (eyebrow) eyebrow.textContent = 'ویب سائٹ کی شرائط';
  const title = main.querySelector('h1');
  if (title) title.textContent = 'استعمال کی شرائط';
  const paragraphs = main.querySelectorAll('p:not(.eyebrow)');
  const paragraphText = [
    'پبلشر کی منظوری درکار ہے: یہ پبلشر کے جائزے کے لیے ابتدائی مسودہ ہے۔ یہ قانونی مشورہ نہیں اور حتمی نہیں سمجھا جائے گا جب تک پبلشر قابلِ اطلاق قانون، رابطہ معلومات، سبسکرپشن کی شرائط اور تنازعات کے طریقۂ کار کی تصدیق نہ کرے۔',
    'TopStoryDesk مختصر دو لسانی خبروں کے خلاصے، وضاحتی مضامین، حقائق کی جانچ اور تیسرے فریق کے ذرائع کے لنکس فراہم کرتا ہے۔ آپ ویب سائٹ کو قانونی اور معلوماتی ذاتی مقاصد کے لیے استعمال کر سکتے ہیں۔ سروس میں مداخلت، غیر مجاز رسائی، اینڈ پوائنٹس پر غیر ضروری بوجھ یا فارم کے غلط استعمال کی اجازت نہیں۔',
    'خلاصوں کا مقصد منسلک اصل خبر کی درست عکاسی کرنا ہے اور معلومات تبدیل ہونے پر انہیں اپ ڈیٹ کیا جا سکتا ہے۔ اصل پبلشر اپنی رپورٹنگ کا خود ذمہ دار ہے۔ کسی ماخذ کا لنک اس کی ہر بات کی توثیق نہیں سمجھا جائے گا۔',
    'آپ اپنے اکاؤنٹ کی اسناد محفوظ رکھنے اور درست معلومات فراہم کرنے کے ذمہ دار ہیں۔ پریمیم سہولیات صرف فعال اہل سبسکرپشن کے دوران دستیاب ہوں گی۔ قیمت، ادائیگی، تجدید، منسوخی اور واپسی کی شرائط ادائیگی سے پہلے واضح دکھائی جائیں گی اور پبلشر کی حتمی منظوری سے مشروط ہیں۔',
    'TopStoryDesk کی برانڈنگ، اصل خلاصے، صفحے کا ڈیزائن اور دیگر اصل مواد متعلقہ حقوق رکھنے والوں کی ملکیت ہیں۔ تیسرے فریق کے نام، مضامین، تصاویر اور نشانات ان کے مالکان کی ملکیت رہیں گے۔',
    'بیرونی ویب سائٹس آزادانہ طور پر چلائی جاتی ہیں۔ TopStoryDesk ان کے مواد، رازداری کے طریقوں یا دستیابی کو کنٹرول نہیں کرتا۔ سروس میں تبدیلی یا عارضی تعطل ہو سکتا ہے۔',
    'حقائق کی غلطی یا وضاحت کی درخواست کے لیے رابطہ اور معاونت کا صفحہ استعمال کریں۔ پبلشر کو ان شرائط کی منظوری سے پہلے تصحیح، ذمہ داری اور تنازعات کے حل کی حتمی پالیسی کا جائزہ لینا چاہیے۔',
    'ویب سائٹ یا اس کی خدمات میں تبدیلی کے ساتھ ان شرائط پر نظرثانی ہو سکتی ہے۔ حتمی منظور شدہ ورژن میں مؤثر ہونے کی تاریخ اور اہم تبدیلیوں کی تفصیل شامل ہونی چاہیے۔'
  ];
  paragraphs.forEach((paragraph, index) => { if (paragraphText[index]) paragraph.textContent = paragraphText[index]; });
  const headings = ['استعمال کی ویب سائٹ', 'درستگی اور اصل رپورٹنگ', 'اکاؤنٹس اور پریمیم رسائی', 'دانشورانہ ملکیت', 'بیرونی لنکس اور دستیابی', 'تصحیحات اور رابطہ', 'تبدیلیاں'];
  main.querySelectorAll('h2').forEach((heading, index) => { if (headings[index]) heading.textContent = headings[index]; });
  const contactLink = main.querySelector('a[href="/contact.html"]');
  if (contactLink) { contactLink.textContent = 'رابطہ اور معاونت کا صفحہ'; contactLink.href = '/ur/contact'; }
  const homeLink = main.querySelector('p:last-child a');
  if (homeLink) { homeLink.textContent = 'TopStoryDesk کے ہوم پیج پر واپس جائیں'; homeLink.href = '/ur/'; }
})();
