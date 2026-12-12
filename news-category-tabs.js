(() => {
'use strict';
const q=s=>document.querySelector(s);
const categoryTabs=[
 {id:'pakistan',en:'Pakistan',ur:'پاکستان'},
 {id:'world',en:'World',ur:'دنیا'},
 {id:'business',en:'Business',ur:'کاروبار'},
 {id:'economy',en:'Economy',ur:'معیشت'},
 {id:'technology',en:'Technology',ur:'ٹیکنالوجی'},
 {id:'sports',en:'Sports',ur:'کھیل'},
 {id:'explainers',en:'Explainers',ur:'وضاحتی مضامین'},
 {id:'factcheck',en:'Fact Check',ur:'حقائق کی جانچ'}
];
const premiumTabs=[
 {id:'latest',en:'Latest News',ur:'تازہ خبریں'},
 ...categoryTabs,
 {id:'archive',en:'News Archive',ur:'خبروں کا ریکارڈ'}
];
const grids=[
 {id:'basic',grid:'#newsGrid',nav:'newsCategoryTabsBasic',pager:'newsSectionPagerBasic'},
 {id:'premium',grid:'#premiumGrid',nav:'newsCategoryTabsPremium',pager:'newsSectionPagerPremium'}
];
const selected={basic:'pakistan',premium:'latest'};
const pages={basic:1,premium:1};
let initialized=false,requestSeq=0;
const ur=()=>document.documentElement.lang==='ur';
const language=()=>ur()?'ur':'en';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const premiumAccess=()=>window.__PNW_PREMIUM_ACCESS?.active===true;
const activeGrid=()=>document.body?.dataset.mode==='premium'?grids[1]:grids[0];
const sectionFor=item=>selected[item.id];
const labels={
 loading:()=>ur()?'خبریں لوڈ ہو رہی ہیں…':'Loading stories…',
 empty:()=>ur()?'اس حصے میں ابھی کوئی خبر دستیاب نہیں۔':'No stories are available in this section yet.',
 previous:()=>ur()?'پچھلا':'Previous',
 next:()=>ur()?'اگلا':'Next'
};
function channelPromo(){
 const heading=ur()?'🎁 مفت پریمیم سافٹ ویئر، ایپس، گیمز اور کورسز حاصل کریں':'🎁 Looking for free premium software, apps, games, courses and more?';
 const description=ur()?'ہمارے واٹس ایپ چینل ”تمام پریمیم سافٹ ویئر مفت“ میں شامل ہوں اور مفت ڈیجیٹل وسائل اور تازہ معلومات حاصل کریں!':'Join our WhatsApp channel All Premium Softwares for Free and explore exciting resources and updates!';
 const linkText=ur()?'واٹس ایپ چینل میں شامل ہوں':'Join the WhatsApp channel';
 return '<aside class="news-channel-promo category-channel-promo"><strong>'+heading+'</strong><p>'+description+'</p><a href="https://chat.whatsapp.com/BVe2FxAgmlB2onijMWabwY" target="_blank" rel="noopener noreferrer">'+linkText+'</a></aside>';
}
function card(post,item,index){
 const title=ur()?post.title_ur:post.title_en;
 const excerpt=ur()?post.excerpt_ur:post.excerpt_en;
 const sourceName=ur()?({'Dawn':'ڈان','The News':'دی نیوز','Pakistan Cricket Board':'پاکستان کرکٹ بورڈ','Associated Press':'ایسوسی ایٹڈ پریس','Yeni Şafak':'ینی شفق','Pakistan Press Information Department':'محکمہ اطلاعاتِ پاکستان'}[post.source_name]||post.source_name):post.source_name;
 const source=post.source_url&&sourceName?'<a href="'+esc(post.source_url)+'" target="_blank" rel="noopener noreferrer">'+esc(sourceName)+'</a>':esc(sourceName||'');
 const image=post.image_url?'<div class="news-image-wrap"><img src="'+esc(post.image_url)+'" alt="'+esc(title)+'" loading="'+(index<2?'eager':'lazy')+'" decoding="async" onerror="this.parentElement.remove()"></div>':'';
 const date=post.published_on?new Date(post.published_on+'T12:00:00').toLocaleDateString(ur()?'ur-PK':'en-PK',{dateStyle:'medium'}):'';
 const rank=sectionFor(item)==='latest'||sectionFor(item)==='archive'?post.daily_rank:((pages[item.id]-1)*10+index+1);
 return '<article class="news-card workspace-card '+(item.id==='premium'?'premium-card':'')+'">'+image+
  '<div class="card-top"><span class="rank">'+String(rank||index+1).padStart(2,'0')+'</span><span class="category">'+esc(post.category)+'</span></div>'+
  '<h3><a href="'+(ur()?'/ur/story/':'/story/')+encodeURIComponent(post.id)+'">'+esc(title)+'</a></h3>'+
  '<p>'+esc(excerpt)+'</p><div class="card-meta"><time>'+esc(date)+'</time>'+
  (source?'<span class="meta-dot">·</span><span>'+source+'</span>':'')+'</div>'+
  (item.id==='premium'?'<span class="premium-tag">Premium mode</span>':'')+'</article>';
}
function drawNav(item){
 const nav=q('#'+item.nav);if(!nav)return;
 const tabs=item.id==='premium'?premiumTabs:categoryTabs;
 nav.innerHTML=tabs.map(c=>'<button type="button" data-category-tab="'+c.id+'" aria-pressed="'+String(sectionFor(item)===c.id)+'">'+(ur()?c.ur:c.en)+'</button>').join('');
 nav.setAttribute('dir',ur()?'rtl':'ltr');
}
function syncNavigation(){
 grids.forEach(item=>{
  drawNav(item);
  const section=sectionFor(item),pager=q('#'+item.pager);
  if(pager&&(section==='latest'||section==='archive'&&false)){pager.innerHTML='';pager.hidden=true;}
  const dateSearch=q(item.id==='premium'?'#pnwPremiumDateSearch':'#pnwDateSearch');
  if(dateSearch)dateSearch.style.setProperty('display',item.id==='premium'&&(section==='latest'||section==='archive')?'':'none','important');
 });
 document.querySelectorAll('.date-search-controls').forEach(el=>{
  const isPremium=el.id==='pnwPremiumDateSearch';
  el.style.setProperty('display',isPremium&&document.body.dataset.mode==='premium'&&(selected.premium==='latest'||selected.premium==='archive')?'':'none','important');
 });
 document.body.dataset.newsSection=sectionFor(activeGrid());
}
function drawPager(item,totalPages){
 const host=q('#'+item.pager);if(!host)return;
 const section=sectionFor(item),page=pages[item.id];
 if(section==='latest'||totalPages<2){host.innerHTML='';host.hidden=true;return}
 const start=Math.max(1,Math.min(page-2,totalPages-4));
 const end=Math.min(totalPages,start+4);
 let html='<button type="button" class="news-page" data-section-page="'+(page-1)+'" '+(page<=1?'disabled':'')+'>'+labels.previous()+'</button>';
 for(let n=start;n<=end;n++)html+='<button type="button" class="news-page '+(n===page?'active':'')+'" data-section-page="'+n+'" aria-current="'+(n===page?'page':'false')+'">'+n+'</button>';
 html+='<button type="button" class="news-page" data-section-page="'+(page+1)+'" '+(page>=totalPages?'disabled':'')+'>'+labels.next()+'</button>';
 host.innerHTML=html;host.hidden=false;
}
async function loadSection(item,pageNumber=1){
 const section=sectionFor(item);
 if(section==='latest'||(item.id==='premium'&&!premiumAccess()))return;
 const grid=q(item.grid);if(!grid)return;
 grid.style.visibility='visible';
 const seq=++requestSeq,lang=language();
 grid.setAttribute('aria-busy','true');
 grid.innerHTML='<div class="loading-card" role="status">'+labels.loading()+'</div>';
 const token=localStorage.getItem('pnw_token')||'';
 const headers=token?{Authorization:'Bearer '+token}:{};
 try{
  const response=await fetch('/api/news?section='+encodeURIComponent(section)+'&page='+pageNumber+'&lang='+lang,{headers,cache:'no-store'});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error||'News section unavailable');
  if(seq!==requestSeq||section!==sectionFor(item)||lang!==language())return;
  const posts=Array.isArray(data.posts)?data.posts:[];
  const content=posts.length?posts.map((p,i)=>card(p,item,i)).join(''):'<div class="news-category-empty">'+labels.empty()+'</div>';
  grid.innerHTML=content+channelPromo();
  pages[item.id]=pageNumber;
  drawPager(item,Number(data.totalPages)||1);
  grid.setAttribute('aria-busy','false');
  window.dispatchEvent(new CustomEvent(item.id==='premium'?'pnw:premium-news-rendered':'pnw:news-rendered',{detail:{posts,section,page:pageNumber,fromSection:true}}));
 }catch(error){
  if(seq!==requestSeq)return;
  grid.innerHTML='<div class="loading-card error" role="alert">'+esc(error.message||'Could not load this section.')+'</div>';
  grid.setAttribute('aria-busy','false');
 }
}
async function loadLatest(item){
 if(item.id!=='premium'||!premiumAccess())return;
 const grid=q(item.grid);if(!grid)return;
 const seq=++requestSeq,lang=language(),token=localStorage.getItem('pnw_token')||'';
 grid.setAttribute('aria-busy','true');
 try{
  const response=await fetch('/api/news?lang='+lang+'&includeDates=0',{headers:token?{Authorization:'Bearer '+token}:{},cache:'no-store'});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error||'Latest edition unavailable');
  if(seq!==requestSeq||sectionFor(item)!=='latest'||lang!==language())return;
  const posts=Array.isArray(data.posts)?data.posts.slice(0,5):[];
  grid.innerHTML=posts.length?posts.map((p,i)=>card(p,item,i)).join(''):'<div class="news-category-empty">'+labels.empty()+'</div>';
  grid.setAttribute('aria-busy','false');
  const date=q('#newsDate');if(date&&data.date)date.textContent=new Date(data.date+'T12:00:00').toLocaleDateString(ur()?'ur-PK':'en-PK',{dateStyle:'medium'});
  const pager=q('#'+item.pager);if(pager){pager.innerHTML='';pager.hidden=true;}
  window.dispatchEvent(new CustomEvent('pnw:premium-news-rendered',{detail:{posts,section:'latest',fromSection:true}}));
 }catch(error){
  if(seq!==requestSeq)return;
  grid.innerHTML='<div class="loading-card error" role="alert">'+esc(error.message||'Could not load the latest edition.')+'</div>';
  grid.setAttribute('aria-busy','false');
 }
}
function selectTab(item,id){
 const tabs=item.id==='premium'?premiumTabs:categoryTabs;
 if(!tabs.some(c=>c.id===id))return;
 selected[item.id]=id;pages[item.id]=1;syncNavigation();
 if(id==='latest')loadLatest(item);
 else loadSection(item,1);
}
function loadActive(){
 const item=activeGrid(),section=sectionFor(item);
 syncNavigation();
 if(section==='latest')loadLatest(item);
 else loadSection(item,pages[item.id]||1);
}
function init(){
 if(initialized||!q('#newsGrid')||!q('#premiumGrid'))return;
 initialized=true;
 grids.forEach(item=>{
  const grid=q(item.grid),nav=q('#'+item.nav)||document.createElement('nav'),pager=q('#'+item.pager)||document.createElement('div');
  nav.id=item.nav;nav.className='news-category-tabs';nav.setAttribute('aria-label',item.id==='basic'?'Basic news categories':'Premium news categories');
  if(!nav.isConnected)grid.parentNode.insertBefore(nav,grid);
  pager.id=item.pager;pager.className='news-pager section-news-pager';pager.hidden=true;
  if(!pager.isConnected)grid.insertAdjacentElement('afterend',pager);
  nav.addEventListener('click',event=>{
   const button=event.target.closest('[data-category-tab]');
   if(button)selectTab(item,button.dataset.categoryTab);
  });
  pager.addEventListener('click',event=>{
   const button=event.target.closest('[data-section-page]');
   if(!button||button.disabled)return;
   const next=Number(button.dataset.sectionPage)||1;
   loadSection(item,next);
  });
  drawNav(item);
 });
 syncNavigation();
 loadSection(grids[0],1);
 document.addEventListener('pnw:language-changed',()=>{
  syncNavigation();
  loadActive();
 });
 window.addEventListener('pnw:premium-access-ready',()=>{
  if(document.body?.dataset.mode==='premium')loadActive();
 });
 const observer=new MutationObserver((mutations)=>{
  if(mutations.some(m=>m.attributeName==='data-mode'))loadActive();
 });
 observer.observe(document.body,{attributes:true,attributeFilter:['data-mode']});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
else init();
})();