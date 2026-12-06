(()=>{
'use strict';
const q=s=>document.querySelector(s);
const categories=[
 {id:'all',en:'Latest News',ur:'تازہ خبریں'},
 {id:'pakistan',en:'Pakistan',ur:'پاکستان'},
 {id:'world',en:'World',ur:'دنیا'},
 {id:'business',en:'Business & Economy',ur:'کاروبار اور معیشت'},
 {id:'technology',en:'Technology',ur:'ٹیکنالوجی'},
 {id:'sports',en:'Sports',ur:'کھیل'},
 {id:'explainers',en:'Explainers',ur:'وضاحتی مضامین'},
 {id:'factcheck',en:'Fact Check',ur:'حقائق کی جانچ'},
 {id:'archive',en:'News Archive',ur:'خبروں کا ریکارڈ'}
];
let selected='all',ready=false;
const urdu=()=>document.documentElement.lang==='ur';
function haystack(card){return [card.querySelector('.category')?.textContent,card.querySelector('h3')?.textContent,card.querySelector('p')?.textContent].filter(Boolean).join(' ').toLocaleLowerCase()}
function matches(id,card){
 const t=haystack(card);
 if(id==='all')return Number(card.querySelector('.rank')?.textContent||0)<=5;
 const rules={
  pakistan:/pakistan|islamabad|lahore|karachi|punjab|sindh|balochistan|khyber|پاکستان|اسلام آباد|لاہور|کراچی|پنجاب|سندھ|بلوچستان/,
  world:/world|international|global|united nations|foreign|diplomacy|امریکا|امریکہ|چین|بھارت|دنیا|عالمی|بین الاقوامی/,
  business:/business|economy|market|finance|bank|trade|tariff|energy|electricity|nepra|معیشت|کاروبار|مارکیٹ|بینک|تجارت|بجلی|توانائی/,
  technology:/technology|tech|digital|internet|software|ai|artificial intelligence|cyber|space|satellite|ٹیکنالوجی|ڈیجیٹل|انٹرنیٹ|خلائی/,
  sports:/sport|cricket|football|tennis|hockey|match|tournament|کھیل|کرکٹ|فٹبال|ہاکی/,
  explainers:/explainer|explained|what you need to know|how it works|وضاحت|تفصیل/,
  factcheck:/fact.?check|verified claim|false claim|misleading|غلط دعویٰ|حقائق کی جانچ/
 };
 return rules[id]?.test(t)??true;
}
function drawNav(){
 const nav=q('#newsCategoryTabs');if(!nav)return;
 nav.innerHTML=categories.map(c=>'<button type="button" data-category-tab="'+c.id+'" aria-pressed="'+(selected===c.id)+'">'+(urdu()?c.ur:c.en)+'</button>').join('');
 nav.setAttribute('dir',urdu()?'rtl':'ltr');
}
function filter(){
 const grid=q('#newsGrid');if(!grid)return;
 const cards=[...grid.querySelectorAll(':scope > .news-card')];
 let count=0;
 cards.forEach(card=>{const show=matches(selected,card);card.hidden=!show;if(show)count++});
 let empty=q('#newsCategoryEmpty');
 if(!empty){empty=document.createElement('div');empty.id='newsCategoryEmpty';empty.className='news-category-empty';empty.hidden=true;grid.appendChild(empty)}
 empty.hidden=count>0||cards.length===0;
 if(!empty.hidden)empty.textContent=urdu()?'اس زمرے میں اس تاریخ کے لیے کوئی خبر دستیاب نہیں۔':'No stories in this category for the selected date.';
 const nav=q('#newsCategoryTabs');nav?.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.categoryTab===selected)));
}
function onSelect(id){
 if(id==='archive'){
  const input=q('#pnwDateSearch input[type=date]')||q('#pnwDateSearch select');
  (input||q('#newsPager'))?.scrollIntoView({behavior:'smooth',block:'center'});
  input?.focus({preventScroll:true});
  return;
 }
 selected=id;filter();
}
function init(){
 const pager=q('#newsPager');if(!pager||ready)return;
 ready=true;
 const nav=document.createElement('nav');nav.id='newsCategoryTabs';nav.setAttribute('aria-label','News categories');pager.parentNode.insertBefore(nav,pager);
 nav.addEventListener('click',e=>{const b=e.target.closest('[data-category-tab]');if(b)onSelect(b.dataset.categoryTab)});
 drawNav();filter();
 window.addEventListener('pnw:news-rendered',filter);window.addEventListener('pnw:news-edition',filter);
 document.addEventListener('pnw:language-changed',drawNav);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();