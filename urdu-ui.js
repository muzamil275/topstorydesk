(()=>{'use strict';
const M={
"DAILY NEWS, WITHOUT THE NOISE":"روزانہ کی خبریں، غیر ضروری شور کے بغیر",
"Five stories worth your time.":"پانچ اہم خبریں جو آپ کے وقت کے قابل ہیں۔",
"Top 5 Pakistan news today.":"آج پاکستان کی 5 اہم خبریں۔",
"Your daily briefing of the five most important Pakistan headlines in English and Urdu.":"پاکستان کی پانچ اہم ترین خبروں کا روزانہ خلاصہ، انگریزی اور اردو میں۔",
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
"Pakistan":"پاکستان",
"World":"دنیا",
"Business":"کاروبار",
"Technology":"ٹیکنالوجی",
"Sports":"کھیل",
"Explainers":"وضاحتی مضامین",
"Fact Check":"حقائق کی جانچ",
"News Archive":"خبروں کا ریکارڈ",
"Latest News":"تازہ خبریں",
"Energy":"توانائی",
"Dawn":"ڈان",
"Today":"آج",
"Custom date":"حسبِ منشا تاریخ",
"Available editions":"دستیاب ایڈیشنز",
"Select an edition":"ایڈیشن منتخب کریں",
"Search":"تلاش",
"Please choose a date first.":"براہِ کرم پہلے تاریخ منتخب کریں۔",
"Please select an available edition first.":"براہِ کرم پہلے دستیاب ایڈیشن منتخب کریں۔",
"Search stories":"خبریں تلاش کریں",
"Workspace":"خبری مرکز",
"Languages":"زبانیں",
"Open account or sign in":"اکاؤنٹ کھولیں یا سائن اِن کریں",
"Switch to Basic reading mode":"بنیادی مطالعے کے انداز پر جائیں",
"Switch to Premium mode":"پریمیم موڈ پر جائیں",
"Switch language":"زبان تبدیل کریں",
"Close sign in window":"سائن اِن کی کھڑکی بند کریں",
"Top stories":"اہم خبریں","Today's five stories.":"آج کی پانچ اہم خبریں۔","Top 5":"پانچ اہم خبریں","Premium Preview":"اعلیٰ مطالعے کا پیش نظارہ","Premium":"اعلیٰ مطالعہ","Basic":"بنیادی","Support":"مدد","Sign in":"داخل ہوں","SEARCH INTEREST":"تلاش میں مقبول موضوعات","Most Popular News":"مقبول ترین خبریں","The stories people are searching for in Pakistan and India.":"پاکستان اور بھارت میں سب سے زیادہ تلاش کی جانے والی خبریں۔","Search interest + newsroom verification":"تلاش کے رجحانات اور معتبر خبر رساں اداروں سے تصدیق","Last 24 Hours":"گزشتہ ۲۴ گھنٹے","Last 7 Days":"گزشتہ ۷ دن","Explore Google Trends ↗":"گوگل کے مقبول رجحانات دیکھیں ↗","The previous day's saved search-interest snapshot for Pakistan and India.":"پاکستان اور بھارت میں گزشتہ روز کے محفوظ شدہ تلاش کے رجحانات۔",
"Search-interest topics, checked against trusted news publishers.":"تلاش میں نمایاں موضوعات، معتبر خبر رساں اداروں سے تصدیق شدہ۔",
"Yesterday's search-interest snapshot is not available":"گزشتہ روز کے تلاش رجحانات دستیاب نہیں",
"Yesterday's saved search-interest snapshot":"گزشتہ روز محفوظ کیے گئے تلاش کے رجحانات",
"Loading yesterday's search-interest snapshot…":"گزشتہ روز کے تلاش رجحانات لوڈ ہو رہے ہیں…",
"PREMIUM WORKSPACE":"اعلیٰ مطالعے کا مرکز","A richer reading experience.":"خبریں پڑھنے کا مزید بہتر تجربہ۔","Deep brief":"تفصیلی خبرنامہ","Source context":"خبر کا پس منظر","Priority layout":"ترجیحی ترتیب","Manage Premium":"اعلیٰ مطالعے کی رکنیت سنبھالیں","Loading stories…":"خبریں لوڈ ہو رہی ہیں…","Loading verified search-interest topics…":"تلاش میں نمایاں موضوعات لوڈ ہو رہے ہیں…","Popular news could not be loaded":"مقبول خبریں دستیاب نہیں ہو سکیں","Pakistan":"پاکستان","India":"بھارت","Punjab & Industry":"پنجاب اور صنعت","Environment":"ماحولیات","Education":"تعلیم","Energy & Economy":"توانائی اور معیشت","Energy & Investment":"توانائی اور سرمایہ کاری","Climate":"موسمیات","Diplomacy":"سفارت کاری","Public Safety":"عوامی تحفظ","Aviation":"ہوابازی","Competition":"مسابقت","5G Connectivity":"پانچویں نسل کی رابطہ کاری","Climate Explainer":"موسمیاتی وضاحت","Technology & Markets":"ٹیکنالوجی اور منڈیاں","Cricket":"کرکٹ","Reuters":"رائٹرز","Associated Press":"ایسوسی ایٹڈ پریس","HEC":"اعلیٰ تعلیمی کمیشن","Google Trends":"گوگل کے مقبول تلاش کے رجحانات","Contact support":"مدد کے لیے رابطہ کریں","View Premium Preview":"اعلیٰ مطالعے کا پیش نظارہ دیکھیں","See Premium benefits":"اعلیٰ مطالعے کی سہولیات دیکھیں","PREMIUM READING":"اعلیٰ مطالعہ","PREMIUM PREVIEW":"اعلیٰ مطالعے کا پیش نظارہ"
};
M["Read today's top 5 Pakistan news stories in English and Urdu. Follow breaking headlines on politics, the economy, education, technology, climate and cricket, with links to original reporting."] = "پاکستان کی پانچ اہم خبریں انگریزی اور اردو میں پڑھیں۔ سیاست، معیشت، تعلیم، ٹیکنالوجی، ماحولیات اور کرکٹ کی تازہ خبروں کے ساتھ اصل ذرائع کے روابط بھی دیکھیں۔";
const reverseM=Object.create(null);Object.entries(M).forEach(([en,ur])=>{if(!(ur in reverseM))reverseM[ur]=en});
const textStates=new WeakMap(),attrStates=new WeakMap();
const attrs=['placeholder','aria-label','title'];
function isManagedSection(el){return !!(el&&el.closest&&el.closest('#mostReadSection,#popularNewsSection,.reader-modal'));}
function isLocaleManaged(el){
 if(!el||!el.closest)return false;
 if(isManagedSection(el))return true;
 const card=el.closest('.news-card');
 return !!card&&!el.closest('.category');
}
function updateText(node,ur){
 const el=node.parentElement;
 if(!el||isLocaleManaged(el)||el.closest('script,style,noscript,textarea,input,select,option,code,pre'))return;
 const current=node.nodeValue;
 let state=textStates.get(node);
 if(!state){state={source:current,rendered:null};textStates.set(node,state)}
 else if(state.rendered!==null&&current!==state.rendered)state.source=current;
 const trimmed=state.source.trim(),translated=ur?(M[trimmed]||trimmed):(reverseM[trimmed]||trimmed);
 const leading=(state.source.match(/^\s*/)||[''])[0],trailing=(state.source.match(/\s*$/)||[''])[0];
 const next=leading+translated+trailing;
 if(current!==next)node.nodeValue=next;
 state.rendered=next;
}
function updateAttr(el,name,ur){
 if(isLocaleManaged(el))return;
 let values=attrStates.get(el);if(!values){values={};attrStates.set(el,values)}
 const current=el.getAttribute(name);if(current===null)return;
 let state=values[name];
 if(!state){state={source:current,rendered:null};values[name]=state}
 else if(state.rendered!==null&&current!==state.rendered)state.source=current;
 const next=ur?(M[state.source]||state.source):(reverseM[state.source]||state.source);
 if(current!==next)el.setAttribute(name,next);
 state.rendered=next;
}
function scan(root,ur){
 if(!root)return;
 if(root.nodeType===Node.TEXT_NODE){updateText(root,ur);return}
 if(root.nodeType!==Node.ELEMENT_NODE&&root!==document)return;
 if(root.nodeType===Node.ELEMENT_NODE&&isManagedSection(root))return;
 if(root.nodeType===Node.ELEMENT_NODE)attrs.forEach(a=>updateAttr(root,a,ur));
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
 let node;while((node=walker.nextNode()))updateText(node,ur);
 if(root.querySelectorAll)root.querySelectorAll('*').forEach(el=>attrs.forEach(a=>updateAttr(el,a,ur)));
}
function run(){const ur=document.documentElement.lang==='ur';document.documentElement.dir=ur?'rtl':'ltr';scan(document.body,ur)}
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