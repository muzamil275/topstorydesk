(()=>{
'use strict';
const q=s=>document.querySelector(s);
const categories=[
 {id:'all',en:'Latest News',ur:'تازہ خبریں'},
 {id:'pakistan',en:'Pakistan',ur:'پاکستان'},
 {id:'world',en:'World',ur:'دنیا'},
 {id:'business',en:'Business',ur:'کاروبار'},
 {id:'economy',en:'Economy',ur:'معیشت'},
 {id:'technology',en:'Technology',ur:'ٹیکنالوجی'},
 {id:'sports',en:'Sports',ur:'کھیل'},
 {id:'explainers',en:'Explainers',ur:'وضاحتی مضامین'},
 {id:'factcheck',en:'Fact Check',ur:'حقائق کی جانچ'},
 {id:'archive',en:'News Archive',ur:'خبروں کا ریکارڈ'}
];
const grids=[
 {id:'basic',grid:'#newsGrid',nav:'newsCategoryTabsBasic'},
 {id:'premium',grid:'#premiumGrid',nav:'newsCategoryTabsPremium'}
];
let selected='all',ready=false;
const urdu=()=>document.documentElement.lang==='ur';
const normalize=s=>String(s||'').toLocaleLowerCase().replace(/&/g,' and ').replace(/[^\\p{L}\\p{N}]+/gu,' ').trim();
function cardText(card){return normalize([card.querySelector('.category')?.textContent,card.querySelector('h3')?.textContent,card.querySelector('p')?.textContent].filter(Boolean).join(' '))}
function matches(id,card){
 const category=normalize(card.querySelector('.category')?.textContent);
 const t=cardText(card);
 if(id==='all')return Number(card.querySelector('.rank')?.textContent||0)<=5;
 const exact={
  pakistan:/\\b(pakistan|politics|infrastructure|weather)\\b|پاکستان|اسلام آباد|لاہور|کراچی|پنجاب|سندھ|بلوچستان/,
  world:/\\b(world|international|global)\\b|عالمی|بین الاقوامی|دنیا/,
  business:/\\b(business|trade|market|finance)\\b|کاروبار|تجارت|مارکیٹ/,
  economy:/\\b(economy|economic|tariff|nepra|energy|electricity|inflation|gdp)\\b|معیشت|بجلی|توانائی|مہنگائی/,
  technology:/\\b(technology|tech|digital|internet|software|artificial intelligence|cyber|spacex|satellite)\\b|ٹیکنالوجی|ڈیجیٹل|انٹرنیٹ|خلائی/,
  sports:/\\b(sport|cricket|football|tennis|hockey|match|tournament)\\b|کھیل|کرکٹ|فٹبال|ہاکی/,
  explainers:/\\b(explainer|explained|what you need to know|how it works)\\b|وضاحت|تفصیل/,
  factcheck:/\\b(fact check|factcheck|verified claim|false claim|misleading|unverified)\\b|غلط دعویٰ|حقائق کی جانچ/
 };
 const categoryRules={
  pakistan:/\\b(pakistan|politics|infrastructure|weather)\\b/,
  world:/\\b(world|international)\\b/,
  business:/\\b(business)\\b/,
  economy:/\\b(economy)\\b/,
  technology:/\\b(technology)\\b/,
  sports:/\\b(sports?)\\b/,
  explainers:/\\b(explainer|explainers)\\b/,
  factcheck:/\\b(fact check|factcheck)\\b/
 };
 return Boolean(categoryRules[id]?.test(category)||exact[id]?.test(t));
}
function drawNav(nav){
 nav.innerHTML=categories.map(c=>'<button type="button" data-category-tab="'+c.id+'" aria-pressed="'+(selected===c.id)+'">'+(urdu()?c.ur:c.en)+'</button>').join('');
 nav.setAttribute('dir',urdu()?'rtl':'ltr');
}
function filterOne(item){
 const grid=q(item.grid),nav=q('#'+item.nav);if(!grid||!nav)return;
 const cards=[...grid.querySelectorAll(':scope > .news-card')];
 nav.hidden=item.id==='premium'&&cards.length===0;
 let count=0;
 cards.forEach(card=>{const show=matches(selected,card);card.hidden=!show;if(show)count++});
 const emptyId='newsCategoryEmpty'+(item.id==='basic'?'Basic':'Premium');
 let empty=q('#'+emptyId);
 if(!empty){empty=document.createElement('div');empty.id=emptyId;empty.className='news-category-empty';empty.hidden=true;grid.appendChild(empty)}
 empty.hidden=count>0||cards.length===0;
 if(!empty.hidden)empty.textContent=urdu()?'اس زمرے میں اس تاریخ کے لیے کوئی خبر دستیاب نہیں۔':'No stories in this category for the selected date.';
 nav.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.categoryTab===selected)));
}
function filter(){grids.forEach(filterOne)}
function onSelect(id){
 if(id==='archive'){
  const input=q('#pnwDateSearch input[type=date]')||q('#pnwDateSearch select');
  (input||q('#newsPager'))?.scrollIntoView({behavior:'smooth',block:'center'});
  input?.focus({preventScroll:true});return;
 }
 selected=id;filter();
}
function init(){
 if(ready||!q('#newsGrid')||!q('#premiumGrid'))return;
 ready=true;
 grids.forEach(item=>{
  const grid=q(item.grid);const nav=document.createElement('nav');nav.id=item.nav;
  nav.className='news-category-tabs';nav.setAttribute('aria-label',item.id==='basic'?'Basic news categories':'Premium news categories');
  grid.parentNode.insertBefore(nav,grid);nav.addEventListener('click',e=>{const b=e.target.closest('[data-category-tab]');if(b)onSelect(b.dataset.categoryTab)});drawNav(nav);
 });
 filter();
 window.addEventListener('pnw:news-rendered',filter);
 window.addEventListener('pnw:news-edition',filter);
 window.addEventListener('pnw:premium-news-rendered',filter);
 document.addEventListener('pnw:language-changed',()=>{grids.forEach(item=>{const nav=q('#'+item.nav);if(nav)drawNav(nav)});filter()});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();