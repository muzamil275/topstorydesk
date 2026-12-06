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
 {id:'archive',en:'News Archive',ur:'خبروں کا آرکائیو'}
];
let selected='all',lastPosts=[];
const urdu=()=>localStorage.getItem('pnw_language')==='ur';
function text(p){return [p.category,p.title_en,p.title_ur,p.excerpt_en,p.excerpt_ur].filter(Boolean).join(' ').toLowerCase()}
function match(id,p){
 const t=text(p);
 if(id==='all')return true;
 if(id==='pakistan')return /pakistan|islamabad|lahore|karachi|punjab|sindh|balochistan|khyber|پاکستان|اسلام آباد|لاہور|کراچی|پنجاب|سندھ|بلوچستان/.test(t);
 if(id==='world')return /world|international|global|united nations|foreign|diplomacy|امریکا|امریکہ|چین|بھارت|دنیا|عالمی|بین الاقوامی/.test(t);
 if(id==='business')return /business|economy|market|finance|bank|trade|tariff|energy|electricity|معیشت|کاروبار|مارکیٹ|بینک|تجارت|بجلی|توانائی/.test(t);
 if(id==='technology')return /technology|tech|digital|internet|software|ai|artificial intelligence|cyber|ٹیکنالوجی|ڈیجیٹل|انٹرنیٹ/.test(t);
 if(id==='sports')return /sport|cricket|football|tennis|hockey|match|tournament|کھیل|کرکٹ|فٹبال|ہاکی/.test(t);
 if(id==='explainers')return /explainer|explained|what you need to know|how it works|وضاحت|تفصیل/.test(t);
 if(id==='factcheck')return /fact.?check|verified claim|false claim|misleading|غلط دعویٰ|حقائق کی جانچ/.test(t);
 return true;
}
function render(){
 let nav=q('#newsCategoryTabs');if(!nav)return;
 nav.innerHTML=categories.map(c=>'<button type="button" data-category-tab="'+c.id+'" aria-pressed="'+(selected===c.id)+'">'+(urdu()?c.ur:c.en)+'</button>').join('');
 nav.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>activate(b.dataset.categoryTab)));
 apply();
}
function activate(id){
 if(id==='archive'){
  const controls=q('.date-search-controls');
  if(controls){controls.scrollIntoView({behavior:'smooth',block:'center'});controls.querySelector('input,select')?.focus({preventScroll:true})}
  else q('#newsPager')?.scrollIntoView({behavior:'smooth',block:'center'});
  return;
 }
 selected=id;render();
}
function apply(){
 const grid=q('#newsGrid');if(!grid)return;
 const cards=[...grid.querySelectorAll('.news-card')];
 let visible=0;
 cards.forEach(card=>{
  const cat=card.querySelector('.category')?.textContent||'';
  const p={category:cat,title_en:card.querySelector('h3')?.textContent||'',excerpt_en:card.querySelector('p')?.textContent||''};
  const show=match(selected,p);card.hidden=!show;if(show)visible++;
 });
 let empty=q('#newsCategoryEmpty');
 if(!empty){empty=document.createElement('div');empty.id='newsCategoryEmpty';empty.hidden=true;grid.appendChild(empty)}
 empty.hidden=visible>0||!cards.length;
 if(!empty.hidden)empty.textContent=urdu()?'اس کیٹیگری میں منتخب تاریخ کے لیے کوئی خبر دستیاب نہیں۔':'No stories in this section for the selected edition yet.';
}
function mount(){
 const section=q('.news-section'),pager=q('#newsPager');if(!section||!pager||q('#newsCategoryTabs'))return false;
 const nav=document.createElement('nav');nav.id='newsCategoryTabs';nav.setAttribute('aria-label','News sections');nav.setAttribute('dir',urdu()?'rtl':'ltr');
 pager.parentNode.insertBefore(nav,pager);render();return true;
}
function init(){
 if(!mount()){setTimeout(init,120);return}
 window.addEventListener('pnw:news-edition',e=>{lastPosts=Array.isArray(e.detail?.posts)?e.detail.posts:[];apply()});
 document.addEventListener('pnw:language-changed',()=>{const nav=q('#newsCategoryTabs');if(nav)nav.setAttribute('dir',urdu()?'rtl':'ltr');render()});
 const observer=new MutationObserver(()=>{if(document.body.dataset.mode==='basic')apply()});
 if(q('#newsGrid'))observer.observe(q('#newsGrid'),{childList:true,subtree:true});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();