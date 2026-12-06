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
const grids=[{id:'basic',grid:'#newsGrid',nav:'newsCategoryTabsBasic'},{id:'premium',grid:'#premiumGrid',nav:'newsCategoryTabsPremium'}];
let selected='all',ready=false;
const urdu=()=>document.documentElement.lang==='ur';
const normalize=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const hasAny=(text,words)=>words.some(word=>text.includes(word));
function matches(id,card){
 const category=normalize(card.querySelector('.category')?.textContent);
 const title=normalize(card.querySelector('h3')?.textContent);
 const excerpt=normalize(card.querySelector('p')?.textContent);
 const t=category+' '+title+' '+excerpt;
 if(id==='all')return Number(card.querySelector('.rank')?.textContent||0)<=5;
 const rules={
  pakistan:{categories:['pakistan','politics','infrastructure','weather'],words:['pakistan','islamabad','lahore','karachi','punjab','sindh','balochistan','khyber']},
  world:{categories:['world','international'],words:['world','international','global','united nations','foreign minister','diplomacy']},
  business:{categories:['business'],words:['business','trade','market','finance','investment','mining']},
  economy:{categories:['economy'],words:['economy','economic','tariff','nepra','electricity','energy','inflation','gdp']},
  technology:{categories:['technology'],words:['technology','tech','digital','internet','software','artificial intelligence','cyber','spacex','satellite']},
  sports:{categories:['sports','sport'],words:['cricket','football','tennis','hockey','match','tournament']},
  explainers:{categories:['explainer','explainers'],words:['explainer','explained','what you need to know','how it works']},
  factcheck:{categories:['fact check','factcheck'],words:['fact check','factcheck','verified claim','false claim','misleading','unverified']}
 };
 const rule=rules[id];return Boolean(rule&&(rule.categories.includes(category)||hasAny(t,rule.words)));
}
function drawNav(nav){nav.innerHTML=categories.map(c=>'<button type="button" data-category-tab="'+c.id+'" aria-pressed="'+(selected===c.id)+'">'+(urdu()?c.ur:c.en)+'</button>').join('');nav.setAttribute('dir',urdu()?'rtl':'ltr')}
function filterOne(item){
 const grid=q(item.grid),nav=q('#'+item.nav);if(!grid||!nav)return;
 const cards=[...grid.querySelectorAll(':scope > .news-card')];nav.hidden=item.id==='premium'&&cards.length===0;
 let count=0;cards.forEach(card=>{const show=matches(selected,card);card.hidden=!show;if(show)count++});
 const emptyId='newsCategoryEmpty'+(item.id==='basic'?'Basic':'Premium');let empty=q('#'+emptyId);
 if(!empty){empty=document.createElement('div');empty.id=emptyId;empty.className='news-category-empty';empty.hidden=true;grid.appendChild(empty)}
 empty.hidden=count>0||cards.length===0;
 if(!empty.hidden)empty.textContent=urdu()?'اس زمرے میں اس تاریخ کے لیے کوئی خبر دستیاب نہیں۔':'No stories in this category for the selected date.';
 nav.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.categoryTab===selected)));
}
function filter(){grids.forEach(filterOne)}
function onSelect(id){if(id==='archive'){const input=q('#pnwDateSearch input[type=date]')||q('#pnwDateSearch select');(input||q('#newsPager'))?.scrollIntoView({behavior:'smooth',block:'center'});input?.focus({preventScroll:true});return}selected=id;filter()}
function init(){if(ready||!q('#newsGrid')||!q('#premiumGrid'))return;ready=true;grids.forEach(item=>{const grid=q(item.grid),nav=document.createElement('nav');nav.id=item.nav;nav.className='news-category-tabs';nav.setAttribute('aria-label',item.id==='basic'?'Basic news categories':'Premium news categories');grid.parentNode.insertBefore(nav,grid);nav.addEventListener('click',e=>{const b=e.target.closest('[data-category-tab]');if(b)onSelect(b.dataset.categoryTab)});drawNav(nav)});filter();window.addEventListener('pnw:news-rendered',filter);window.addEventListener('pnw:news-edition',filter);window.addEventListener('pnw:premium-news-rendered',filter);document.addEventListener('pnw:language-changed',()=>{grids.forEach(item=>{const nav=q('#'+item.nav);if(nav)drawNav(nav)});filter()})}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();