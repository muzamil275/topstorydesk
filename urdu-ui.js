(()=>{'use strict';
const M={
"DAILY NEWS, WITHOUT THE NOISE":"روزانہ کی خبریں، غیر ضروری شور کے بغیر",
"Five stories worth your time.":"پانچ اہم خبریں جو آپ کے وقت کے قابل ہیں۔",
"A focused Punjabi, English, and Urdu daily brief.":"پنجابی، انگریزی اور اردو میں روزانہ کی اہم خبروں کا مختصر خلاصہ۔",
"Go Premium":"پریمیم حاصل کریں",
"First verified payment: 2 months for the price of 1":"پہلی تصدیق شدہ ادائیگی پر ایک کی قیمت میں دو ماہ",
"TODAY":"آج",
"Today's five stories.":"آج کی پانچ اہم خبریں۔",
"Premium Preview":"پریمیم پیش نظارہ",
"PREMIUM PREVIEW":"پریمیم پیش نظارہ",
"Basic stays simple. Premium goes further.":"بنیادی موڈ سادہ ہے، پریمیم میں مزید سہولیات ہیں۔",
"Premium is available separately for readers who want the enhanced experience.":"بہتر تجربہ چاہنے والے قارئین کے لیے پریمیم الگ سے دستیاب ہے۔",
"View Premium Preview":"پریمیم پیش نظارہ دیکھیں",
"OWNER AREA":"مالک کا حصہ",
"Today's five":"آج کی پانچ خبریں",
"Refresh":"تازہ کریں",
"Publish news":"خبر شائع کریں",
"Clear":"صاف کریں",
"Save news":"خبر محفوظ کریں",
"Published cards":"شائع شدہ خبریں",
"Payment verification queue":"ادائیگی کی تصدیق کی فہرست",
"Rank (1–5)":"درجہ (۱ تا ۵)",
"Category":"زمرہ",
"English headline":"انگریزی سرخی",
"English summary":"انگریزی خلاصہ",
"Urdu headline":"اردو سرخی",
"Urdu summary":"اردو خلاصہ",
"Image URL (HTTPS)":"تصویر کا پتا",
"Source name":"ماخذ کا نام",
"Source URL (HTTPS)":"ماخذ کا پتا",
"Support":"مدد",
"Contact support":"مدد کے لیے رابطہ کریں",
"Basic":"بنیادی",
"Premium":"پریمیم",
"Sign in":"سائن اِن",
"Deep brief":"تفصیلی خبرنامہ",
"Source context":"خبر کا پس منظر",
"Priority layout":"ترجیحی ترتیب",
"Manage Premium":"پریمیم کی رکنیت سنبھالیں",
"AI ASSISTANT":"مصنوعی ذہانت کا معاون",
"New session":"نیا مکالمہ",
"Clear activity":"سرگرمیاں صاف کریں",
"Close":"بند کریں",
"Ask for today's news, a summary of a story, or a comparison of the available workspace stories.":"آج کی خبروں، کسی خبر کے خلاصے یا دستیاب خبروں کے تقابل کے بارے میں سوال کریں۔",
"e.g. Give me today's news in five concise points.":"مثلاً آج کی پانچ اہم خبریں مختصر نکات میں بتائیں۔",
"Premium access is active.":"پریمیم رسائی فعال ہے۔",
"Premium mode is separate from Basic mode and requires active access.":"پریمیم موڈ بنیادی موڈ سے الگ ہے اور اسے استعمال کرنے کے لیے فعال رسائی ضروری ہے۔",
"A richer reading experience.":"خبریں پڑھنے کا مزید بہتر تجربہ۔",
"PREMIUM WORKSPACE":"پریمیم خبری مرکز",
"Premium mode":"پریمیم موڈ",
"You":"آپ",
"No stories have been published for today yet.":"آج کے لیے ابھی تک کوئی خبر شائع نہیں ہوئی۔",
"Today’s news couldn’t be loaded.":"آج کی خبریں دستیاب نہیں ہو سکیں۔",
"Today’s news could not be loaded.":"آج کی خبریں دستیاب نہیں ہو سکیں۔",
"Please try again.":"براہِ کرم دوبارہ کوشش کریں۔",
"Retry":"دوبارہ کوشش کریں",
"No stories for this edition.":"اس تاریخ کے لیے کوئی خبر موجود نہیں۔",
"Please choose another date from the editions below.":"براہِ کرم نیچے دی گئی تاریخوں میں سے کوئی دوسری تاریخ منتخب کریں۔",
"Edition unavailable":"یہ ایڈیشن دستیاب نہیں",
"Couldn’t load this edition.":"یہ ایڈیشن دستیاب نہیں ہو سکا۔",
"No stories were published for this edition.":"اس ایڈیشن کے لیے کوئی خبر شائع نہیں کی گئی۔",
"Edition unavailable — pick another date.":"یہ ایڈیشن دستیاب نہیں، کوئی دوسری تاریخ منتخب کریں۔",
"Please select a date from 4 September 2026 through today.":"براہِ کرم 4 ستمبر 2026 سے آج تک کی کوئی تاریخ منتخب کریں۔",
"No expiry":"میعاد ختم ہونے کی تاریخ مقرر نہیں",
"Request failed.":"درخواست مکمل نہیں ہو سکی۔",
"National Security":"قومی سلامتی",
"National":"قومی امور",
"Economy":"معیشت",
"Energy":"توانائی",
"Dawn":"ڈان",
"Today":"آج",
"Workspace":"خبری مرکز",
"Languages":"زبانیں",
"Open account or sign in":"اکاؤنٹ کھولیں یا سائن اِن کریں",
"Switch to Basic reading mode":"بنیادی مطالعے کے انداز پر جائیں",
"Switch to Premium mode":"پریمیم موڈ پر جائیں",
"Switch language":"زبان تبدیل کریں",
"Close sign in window":"سائن اِن کی کھڑکی بند کریں",
"Latest News":"تازہ خبریں",
"Pakistan":"پاکستان",
"World":"دنیا",
"Business & Economy":"کاروبار اور معیشت",
"Technology":"ٹیکنالوجی",
"Sports":"کھیل",
"Explainers":"وضاحتی مضامین",
"Fact Check":"حقائق کی جانچ",
"News Archive":"خبروں کا ریکارڈ",
"News categories":"خبروں کے زمرے",
"News editions":"خبروں کے شمارے",
"Business":"کاروبار",
"Politics":"سیاست",
"Infrastructure":"بنیادی ڈھانچہ",
"Weather":"موسم",
"Explainer":"وضاحتی مضمون",
"National":"قومی",
"International":"بین الاقوامی",
"Pakistan U19 pair build unbeaten 159-run stand against England":"پاکستان انڈر 19 کے کھلاڑیوں کی انگلینڈ کے خلاف 159 رنز کی ناقابلِ شکست شراکت",
"Deep brief":"تفصیلی خبر",
"Source context":"خبر کا پس منظر",
"Priority layout":"ترجیحی ترتیب",
"Today's five stories.":"آج کی پانچ اہم خبریں۔",
"Five stories worth your time.":"پانچ اہم خبریں",
"Today's five stories":"آج کی پانچ اہم خبریں",
"Basic stays simple. Premium goes further.":"بنیادی موڈ سادہ، پریمیم میں مزید سہولیات",
"Premium is available separately for readers who want the enhanced experience.":"بہتر تجربے کے خواہش مند قارئین کے لیے پریمیم الگ دستیاب ہے۔",
"View Premium Preview":"پریمیم پیش نظارہ دیکھیں",
"Go Premium":"پریمیم حاصل کریں",
"Last 24 Hours":"گزشتہ 24 گھنٹے",
"Last 7 Days":"گزشتہ 7 دن",
"Most Popular News":"مقبول ترین خبریں",
"SEARCH TRENDS":"سرچ کے مقبول رجحانات",
"English":"انگریزی",
"Urdu":"اردو",
"Support":"مدد",
"Contact support":"مدد سے رابطہ کریں",
"Workspace":"خبری مرکز",
"Languages":"زبانیں",
"Today":"آج",
"Premium Preview":"پریمیم پیش نظارہ",
"Sign in":"سائن اِن",
"Manage Premium":"پریمیم کا انتظام",
"Today's five":"آج کی پانچ خبریں",
"Join the WhatsApp channel":"واٹس ایپ چینل میں شامل ہوں",
"Looking for free premium software, apps, games, courses and more?":"مفت پریمیم سافٹ ویئر، ایپس، گیمز اور کورسز تلاش کر رہے ہیں؟",
"Read source":"خبر کا ماخذ دیکھیں",
"A focused Pakistan news brief in English and Urdu.":"پاکستان کی تازہ اور اہم خبروں کا مختصر روزنامچہ۔",
"Read the latest Pakistan news today, breaking headlines and important updates in English and Urdu. Follow current affairs, economy, education, technology, cricket and sports with links to original sources.":"پاکستان کی تازہ خبریں، اہم سرخیاں اور فوری اطلاعات پڑھیں۔ سیاست، معیشت، تعلیم، ٹیکنالوجی، کرکٹ اور کھیلوں کی خبروں کے ساتھ اصل ذرائع کے روابط بھی دیکھیں۔",
"A daily Pakistan news brief in English and Urdu, with five concise stories and links to their original publishers.":"پاکستان کی روزانہ اہم خبروں کا مختصر انتخاب، اصل خبر رساں اداروں کے روابط کے ساتھ۔",
"Built for a cleaner daily reading experience.":"خبریں پڑھنے کے ایک آسان اور بہتر تجربے کے لیے تیار کیا گیا۔",
"News Archive":"خبروں کا ریکارڈ",
"News categories":"خبروں کے زمرے",
"Available editions":"دستیاب شمارے",
"Custom date":"اپنی پسند کی تاریخ",
"Search":"تلاش",
"Select an edition":"شمارہ منتخب کریں",
"Edition unavailable — pick another date.":"یہ شمارہ دستیاب نہیں، کوئی دوسری تاریخ منتخب کریں۔",
"No stories were published for this date.":"اس تاریخ کے لیے کوئی خبر شائع نہیں ہوئی۔",
"Premium Preview":"پریمیم پیش نظارہ",
"See what Premium adds.":"پریمیم کی اضافی سہولیات دیکھیں۔",
"PREMIUM PREVIEW":"پریمیم پیش نظارہ",
"Premium mode":"پریمیم موڈ",
"Read the latest":"تازہ خبریں پڑھیں",
"Politics":"سیاست",
"Economy":"معیشت",
"Sports":"کھیل",
"Infrastructure":"بنیادی ڈھانچہ",
"Weather":"موسم",
"Pakistan":"پاکستان",
"World":"دنیا",
"Business":"کاروبار",
"Technology":"ٹیکنالوجی",
"Explainer":"وضاحتی مضمون",
"Fact Check":"حقائق کی جانچ",
"Fact check":"حقائق کی جانچ",
"International":"بین الاقوامی",
"Pakistan Cricket Board":"پاکستان کرکٹ بورڈ",
"Associated Press":"ایسوسی ایٹڈ پریس",
"Pakistan Press Information Department":"محکمہ اطلاعاتِ پاکستان",
"Dawn":"ڈان",
"The News":"دی نیوز",
"Yeni Şafak":"ینی شفق",
"Pakistan News Today":"پاکستان کی تازہ خبریں",
"Today’s five stories.":"آج کی پانچ اہم خبریں۔",
"Today's five stories.":"آج کی پانچ اہم خبریں۔",
"Latest":"تازہ ترین",
"All":"تمام",
"Education":"تعلیم",
"Health":"صحت",
"Entertainment":"تفریح",
"Cricket":"کرکٹ",
"Football":"فٹ بال",
"Technology":"ٹیکنالوجی",
"News":"خبریں",
"Loading stories…":"خبریں لوڈ ہو رہی ہیں…",
"Loading edition":"شمارہ لوڈ ہو رہا ہے",
"Switching news date…":"خبروں کی تاریخ تبدیل ہو رہی ہے…",
"Popular news could not be loaded":"مقبول خبریں لوڈ نہیں ہو سکیں",
"Popular stories are being prepared":"مقبول خبریں تیار کی جا رہی ہیں",
"Google Trends + newsroom verification":"گوگل ٹرینڈز + نیوز روم سے تصدیق",
"Google Search trend signals, checked against trusted news publishers.":"گوگل سرچ کے رجحانات کو معتبر خبر رساں اداروں سے جانچا جاتا ہے۔",
"Explore Google Trends ↗":"گوگل ٹرینڈز دیکھیں ↗",
"Apply filters":"فلٹر کریں",
"Custom date":"اپنی پسند کی تاریخ",
"Available editions":"دستیاب شمارے",
"Select an edition":"شمارہ منتخب کریں",
"Previous":"پچھلا",
"Next":"اگلا",
"Premium account":"پریمیم اکاؤنٹ",
"My account":"میرا اکاؤنٹ",
"Owner / Premium":"مالک / پریمیم",
"Sign in":"سائن اِن",
"Open Premium":"پریمیم کھولیں",
"Log out":"سائن آؤٹ",
"Account":"اکاؤنٹ",
"ACCOUNT":"اکاؤنٹ",
"Forgot password?":"پاس ورڈ بھول گئے؟",
"Need an account? Create one":"اکاؤنٹ نہیں؟ نیا بنائیں",
"Already have an account? Sign in":"پہلے سے اکاؤنٹ ہے؟ سائن اِن کریں",
"Remember this device":"اس ڈیوائس کو یاد رکھیں",
"How can we help?":"ہم آپ کی کیا مدد کر سکتے ہیں؟",
"Open WhatsApp":"واٹس ایپ کھولیں",
"Email support":"ای میل کے ذریعے رابطہ",
"Copy email address":"ای میل کاپی کریں",
"Submit for verification":"تصدیق کے لیے جمع کریں",
"Reset your password":"اپنا پاس ورڈ تبدیل کریں",
"Send reset link":"ری سیٹ لنک بھیجیں",
"Update password":"پاس ورڈ اپ ڈیٹ کریں",
"Uploading proof…":"ثبوت اپ لوڈ ہو رہا ہے…",
"Premium activation pending":"پریمیم کی منظوری زیرِ التوا ہے",
"Cancel Premium":"پریمیم منسوخ کریں",
"Entertainment":"تفریح",
"Google Trends":"گوگل ٹرینڈز",
"Top News":"اہم خبریں"
};
const R=Object.fromEntries(Object.entries(M).map(([en,ur])=>[ur,en]));
const textStates=new WeakMap(),attrStates=new WeakMap();
const attrs=['placeholder','aria-label','title'];
function updateText(node,ur){
 const el=node.parentElement;
 if(!el||el.closest('script,style,noscript,textarea,input,select,option,code,pre'))return;
 const current=node.nodeValue;
 let state=textStates.get(node);
 if(!state){state={source:current,rendered:null};textStates.set(node,state)}
 else if(state.rendered!==null&&current!==state.rendered)state.source=current;
 const trimmed=state.source.trim(),translated=ur?(M[trimmed]||trimmed):(R[trimmed]||trimmed);
 const leading=(state.source.match(/^\s*/)||[''])[0],trailing=(state.source.match(/\s*$/)||[''])[0];
 const next=leading+translated+trailing;
 if(current!==next)node.nodeValue=next;
 state.rendered=next;
}
function updateAttr(el,name,ur){
 let values=attrStates.get(el);if(!values){values={};attrStates.set(el,values)}
 const current=el.getAttribute(name);if(current===null)return;
 let state=values[name];
 if(!state){state={source:current,rendered:null};values[name]=state}
 else if(state.rendered!==null&&current!==state.rendered)state.source=current;
 const next=ur?(M[state.source]||state.source):(R[state.source]||state.source);
 if(current!==next)el.setAttribute(name,next);
 state.rendered=next;
}
function scan(root,ur){
 if(!root)return;
 if(root.nodeType===Node.TEXT_NODE){updateText(root,ur);return}
 if(root.nodeType!==Node.ELEMENT_NODE&&root!==document)return;
 if(root.nodeType===Node.ELEMENT_NODE)attrs.forEach(a=>updateAttr(root,a,ur));
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
 let node;while((node=walker.nextNode()))updateText(node,ur);
 if(root.querySelectorAll)root.querySelectorAll('*').forEach(el=>attrs.forEach(a=>updateAttr(el,a,ur)));
}
function run(){const ur=document.documentElement.lang==='ur';document.documentElement.dir=ur?'rtl':'ltr';document.querySelectorAll('[data-i18n-en][data-i18n-ur]').forEach(el=>{const value=ur?el.getAttribute('data-i18n-ur'):el.getAttribute('data-i18n-en');if(value!==null&&el.textContent.trim()!==value)el.textContent=value});scan(document.body,ur)}
let queued=false;
const observer=new MutationObserver(records=>{
 const ur=document.documentElement.lang==='ur';
 for(const record of records){
  if(record.type==='attributes'){
   if(record.target===document.documentElement&&record.attributeName==='lang'){if(!queued){queued=true;queueMicrotask(()=>{queued=false;run()})}}
   else if(record.target.nodeType===Node.ELEMENT_NODE&&attrs.includes(record.attributeName))updateAttr(record.target,record.attributeName,ur);
  }else if(record.type==='characterData')updateText(record.target,ur);
  else if(record.type==='childList')record.addedNodes.forEach(node=>scan(node,ur));
 }
});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',run,{once:true});else run();
observer.observe(document.documentElement,{attributes:true,attributeFilter:['lang','placeholder','aria-label','title'],childList:true,characterData:true,subtree:true});
})();