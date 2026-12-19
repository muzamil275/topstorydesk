const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function readProjectFile(relativePath) {
  return fs.readFileSync(path.join(__dirname, '..', relativePath), 'utf8');
}

test('privacy notice describes the active double opt-in newsletter flow', () => {
  const privacy = readProjectFile('privacy.html');

  assert.match(privacy, /Newsletter sign-up is active\./);
  assert.match(privacy, /subscription remains pending until you confirm/i);
  assert.match(privacy, /Each newsletter email includes an unsubscribe link/i);
  assert.match(privacy, /changes to unsubscribed/i);
  assert.doesNotMatch(privacy, /Newsletter sign-up is not active/i);
  assert.doesNotMatch(privacy, /If newsletter delivery is enabled/i);
});

test('English data page carries the current review date and the verified November CPI values', () => {
  const page = readProjectFile('data.html');

  assert.match(page, /National<\/span>[\s\S]*?9\.74%/);
  assert.match(page, /Urban<\/span>[\s\S]*?9\.26%/);
  assert.match(page, /Rural<\/span>[\s\S]*?10\.45%/);
  assert.match(page, /Last checked by TopStoryDesk: 20 December 2026\./);
  assert.match(page, /base year 2015-16/i);
});

test('Urdu data page mirrors the English CPI figure, source name, and review date', () => {
  const script = readProjectFile('data-page.js');

  assert.match(script, /سالانہ مہنگائی 9\.74 فیصد رہی/);
  assert.match(script, /پاکستان بیورو آف شماریات/);
  assert.match(script, /TopStoryDesk کی آخری جانچ: 20 دسمبر 2026/);
  assert.match(script, /PBS کے CPI کا بنیادی سال 2015-16 ہے/);
});

test('Urdu Most Read labels are grammatical and clearly distinguish article reads from search trends', () => {
  const reader = readProjectFile('reader-features.js');

  assert.match(reader, /سب سے زیادہ پڑھی جانے والی خبریں/);
  assert.match(reader, /خبروں کے ریکارڈ شدہ مطالعوں پر مبنی ہے، سرچ ٹرینڈز پر نہیں/);
  assert.match(reader, /مقبول خبریں یہاں دکھائی جائیں گی/);
  assert.doesNotMatch(reader, /سب سے زیادہ پڑھی گئیں/);
  assert.doesNotMatch(reader, /اصل مطالعاتی ویوز/);
});

test('Urdu terms and contact copy use the corrected headings and labels', () => {
  const terms = readProjectFile('terms-page.js');
  const contact = readProjectFile('contact-page.js');

  assert.match(terms, /'ویب سائٹ کا استعمال'/);
  assert.match(terms, /پریمیم خصوصیات صرف اس وقت دستیاب ہوں گی/);
  assert.match(terms, /رقم کی واپسی کی شرائط/);
  assert.doesNotMatch(terms, /'استعمال کی ویب سائٹ'/);
  assert.match(contact, /'عمومی استفسار'/);
  assert.doesNotMatch(contact, /'عمومی سوال'/);
});

test('shared Urdu UI copy uses consistent Premium and sign-in terminology', () => {
  const translations = readProjectFile('urdu-ui.js');

  assert.match(translations, /"Premium":"پریمیم"/);
  assert.match(translations, /"Premium Preview":"پریمیم پیش نظارہ"/);
  assert.match(translations, /"Sign in":"سائن اِن"/);
  assert.match(translations, /"Manage Premium":"پریمیم رکنیت کا انتظام کریں"/);
  assert.match(translations, /"View Premium Preview":"پریمیم پیش نظارہ دیکھیں"/);
  assert.match(translations, /"PREMIUM PREVIEW":"پریمیم پیش نظارہ"/);
  assert.doesNotMatch(translations, /"Premium":"اعلیٰ مطالعہ"/);
  assert.doesNotMatch(translations, /"Sign in":"داخل ہوں"/);
});
