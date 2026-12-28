(() => {
'use strict';
const q=s=>document.querySelector(s);
const categoryTabs=[
 {id:'latest',en:'Latest News',ur:'تازہ خبریں'},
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
 ...categoryTabs,
 {id:'archive',en:'News Archive',ur:'خبروں کا ریکارڈ'}
];
const grids=[
 {id:'basic',grid:'#newsGrid',nav:'newsCategoryTabsBasic',pager:'newsSectionPagerBasic'},
 {id:'premium',grid:'#premiumGrid',nav:'newsCategoryTabsPremium',pager:'newsSectionPagerPremium'}
];
const routeMatch=location.pathname.match(/^\/(?:ur\/)?category\/([a-z-]+)\/?$/);
const requestedRouteSection=routeMatch?.[1]||'latest';
const routeSection=[...categoryTabs,...premiumTabs].some(item=>item.id===requestedRouteSection)?requestedRouteSection:'latest';
const selected={basic:routeSection==='archive'?'latest':routeSection,premium:routeSection};
const pages={basic:1,premium:1};
const selectedDates={basic:'',premium:''};
const MIN_CATEGORY_DATE='2026-09-01';
const karachiToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Karachi',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const validCategoryDate=value=>{const p=String(value||'').split('-').map(Number);if(p.length!==3)return false;const d=new Date(Date.UTC(p[0],p[1]-1,p[2]));return d.getUTCFullYear()===p[0]&&d.getUTCMonth()===p[1]-1&&d.getUTCDate()===p[2];};
let initialized=false;
const requestSeq={basic:0,premium:0};
const ur=()=>document.documentElement.lang==='ur';
const language=()=>ur()?'ur':'en';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeHttps=value=>{try{const url=new URL(String(value||''));return url.protocol==='https:'&&!url.username&&!url.password?url.href:''}catch{return''}};
const safeImage=value=>{const image=String(value||'').trim();if(/^\/api\/news-image\?id=[1-9]\d{0,18}$/.test(image))return image;return safeHttps(image)};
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
 const heading=ur()?'🎁 مفت برمجیاتی پروگرام، اطلاقیے، کھیل اور تعلیمی نصاب حاصل کریں':'🎁 Looking for free premium software, apps, games, courses and more?';
 const description=ur()?'ہمارے واٹس ایپ چینل ”تمام خصوصی برمجیاتی پروگرام مفت“ میں شامل ہوں اور مفت ڈیجیٹل وسائل اور تازہ معلومات حاصل کریں!':'Join our WhatsApp channel All Premium Softwares for Free and explore exciting resources and updates!';
 const linkText=ur()?'واٹس ایپ چینل میں شامل ہوں':'Join the WhatsApp channel';
 return '<aside class="news-channel-promo category-channel-promo"><strong>'+heading+'</strong><p>'+description+'</p><a href="https://chat.whatsapp.com/BVe2FxAgmlB2onijMWabwY" target="_blank" rel="noopener noreferrer">'+linkText+'</a></aside>';
}
function card(post,item,index){
 const title=ur()?post.title_ur:post.title_en;
 const excerpt=ur()?post.excerpt_ur:post.excerpt_en;
 const sourceName=ur()?({'Dawn':'ڈان','The News':'دی نیوز','Pakistan Cricket Board':'پاکستان کرکٹ بورڈ','Associated Press':'ایسوسی ایٹڈ پریس','Yeni Şafak':'ینی شفق','Pakistan Press Information Department':'محکمہ اطلاعاتِ پاکستان','Reuters':'رائٹرز','BBC News':'بی بی سی نیوز','CNN':'سی این این','Al Jazeera':'الجزیرہ','The Guardian':'دی گارڈین','The Express Tribune':'ایکسپریس ٹریبیون','Geo News':'جیو نیوز','Dunya News':'دنیا نیوز','Google Trends':'گوگل کے مقبول تلاش کے رجحانات'}[post.source_name]||post.source_name):post.source_name;
 const categoryNames={'Pakistan':'پاکستان','World':'دنیا','Business':'کاروبار','Economy':'معیشت','Technology':'ٹیکنالوجی','Sports':'کھیل','Explainers':'وضاحتی مضامین','Fact Check':'حقائق کی جانچ','National Security':'قومی سلامتی','National':'قومی امور','Punjab & Industry':'پنجاب اور صنعت','Environment':'ماحولیات','Education':'تعلیم','Energy & Economy':'توانائی اور معیشت','Energy & Investment':'توانائی اور سرمایہ کاری','Climate':'موسمیات','Diplomacy':'سفارت کاری','Public Safety':'عوامی تحفظ','Aviation':'ہوابازی','Competition':'مسابقت','5G Connectivity':'پانچویں نسل کی رابطہ کاری','Climate Explainer':'موسمیاتی وضاحت','Technology & Markets':'ٹیکنالوجی اور منڈیاں','Cricket':'کرکٹ','Top News':'اہم خبریں'};
 const categoryName=ur()?(categoryNames[post.category]||post.category):post.category;
 const sourceUrl=safeHttps(post.source_url);
 const source=sourceUrl&&sourceName?'<a href="'+esc(sourceUrl)+'" target="_blank" rel="noopener noreferrer">'+esc(sourceName)+'</a>':esc(sourceName||'');
 const imageUrl=safeImage(post.image_url);
 const image=imageUrl?'<div class="news-image-wrap"><img src="'+esc(imageUrl)+'" alt="'+esc(title)+'" loading="'+(index<2?'eager':'lazy')+'" decoding="async" onerror="this.parentElement.remove()"></div>':'';
 const date=post.published_on?new Date(post.published_on+'T12:00:00').toLocaleDateString(ur()?'ur-PK':'en-PK',{dateStyle:'medium'}):'';
 const rank=sectionFor(item)==='latest'||sectionFor(item)==='archive'?post.daily_rank:((pages[item.id]-1)*10+index+1);
 return '<article class="news-card workspace-card '+(item.id==='premium'?'premium-card':'')+'" data-news-post-id="'+esc(post.id)+'">'+image+
  '<div class="card-top"><span class="rank">'+String(rank||index+1).padStart(2,'0')+'</span><span class="category">'+esc(categoryName)+'</span></div>'+
  '<h3><a href="'+(ur()?'/ur/story/':'/story/')+encodeURIComponent(post.id)+'">'+esc(title)+'</a></h3>'+
  '<p>'+esc(excerpt)+'</p><div class="card-meta"><time>'+esc(date)+'</time>'+
  (source?'<span class="meta-dot">·</span><span>'+source+'</span>':'')+'</div>'+
  (item.id==='premium'?'<span class="premium-tag">'+(ur()?'خصوصی مطالعے کا انداز':'Premium mode')+'</span>':'')+'</article>';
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
  if(pager&&section==='latest'){pager.innerHTML='';pager.hidden=true;}
  const categoryDate=q('#pnwCategoryDateSearch'+(item.id==='basic'?'Basic':'Premium'));
  if(categoryDate)categoryDate.style.setProperty('display',activeGrid().id===item.id&&section!=='latest'?'':'none','important');
 });
 document.querySelectorAll('.date-search-controls').forEach(el=>{
  const isPremium=el.id==='pnwPremiumDateSearch';
  const item=isPremium?grids[1]:grids[0];
  const section=sectionFor(item);
  const visible=activeGrid().id===item.id&&section==='latest';
  el.style.setProperty('display',visible?'':'none','important');
 });
 document.body.dataset.newsSection=sectionFor(activeGrid());
}
function drawPager(item,totalPages){
 const host=q('#'+item.pager);if(!host)return;
 const section=sectionFor(item),page=pages[item.id];
 if(section==='latest'||totalPages<2){host.innerHTML='';host.hidden=true;return}
 const start=Math.max(1,Math.min(page-2,totalPages-4));
 const end=Math.min(totalPages,start+4);
 const visible=[...new Set([1,...Array.from({length:Math.max(0,end-start+1)},(_,i)=>start+i),totalPages])].sort((a,b)=>a-b);
 let html='<button type="button" class="news-page" data-section-page="'+(page-1)+'" '+(page<=1?'disabled':'')+'>'+labels.previous()+'</button>';
 let last=0;
 for(const n of visible){
  if(last&&n-last>1)html+='<span class="news-page-ellipsis" aria-hidden="true">…</span>';
  html+='<button type="button" class="news-page '+(n===page?'active':'')+'" data-section-page="'+n+'" aria-current="'+(n===page?'page':'false')+'">'+n+'</button>';
  last=n;
 }
 html+='<button type="button" class="news-page" data-section-page="'+(page+1)+'" '+(page>=totalPages?'disabled':'')+'>'+labels.next()+'</button>';
 host.innerHTML=html;host.hidden=false;
}
function scrollToSection(item){
 const target=q('#'+item.nav)||q(item.id==='premium'?'#premium-heading':'#today-heading')||q(item.grid);
 if(!target)return;
 const header=q('.site-header');
 const top=target.getBoundingClientRect().top+window.scrollY-(header?.getBoundingClientRect().height||0)-12;
 window.scrollTo({top:Math.max(0,top),left:0,behavior:'instant'});
}
async function loadSection(item,pageNumber=1,shouldScroll=false){
 const seq=++requestSeq[item.id];
 const section=sectionFor(item);
 if(section==='latest')return;
 if(item.id==='premium'&&!premiumAccess()){const lockedGrid=q(item.grid);if(lockedGrid)lockedGrid.setAttribute('aria-busy','false');return;}
 const grid=q(item.grid);if(!grid)return;
 grid.style.visibility='visible';
 const lang=language();
 grid.setAttribute('aria-busy','true');
 grid.innerHTML='<div class="loading-card" role="status">'+labels.loading()+'</div>';
 const token=localStorage.getItem('pnw_token')||'';
 const headers=token?{Authorization:'Bearer '+token}:{};
 try{
  const date=selectedDates[item.id];
  const dateQuery=date?'&date='+encodeURIComponent(date):'';
  const response=await fetch('/api/news?section='+encodeURIComponent(section)+'&page='+pageNumber+'&lang='+lang+dateQuery,{headers,cache:'no-store'});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error||'News section unavailable');
  if(seq!==requestSeq[item.id]||section!==sectionFor(item)||lang!==language()||(item.id==='premium'&&!premiumAccess()))return;
  const posts=Array.isArray(data.posts)?data.posts:[];
  const content=posts.length?posts.map((p,i)=>card(p,item,i)).join(''):'<div class="news-category-empty">'+labels.empty()+'</div>';
  grid.innerHTML=content+channelPromo();
  pages[item.id]=pageNumber;
  drawPager(item,Number(data.totalPages)||1);
  grid.setAttribute('aria-busy','false');
  window.dispatchEvent(new CustomEvent(item.id==='premium'?'pnw:premium-news-rendered':'pnw:news-rendered',{detail:{posts,section,page:pageNumber,fromSection:true}}));
  if(shouldScroll)scrollToSection(item);
 }catch(error){
  if(seq!==requestSeq[item.id])return;
  grid.innerHTML='<div class="loading-card error" role="alert">'+esc(error.message||'Could not load this section.')+'</div>';
  grid.setAttribute('aria-busy','false');
 }
}
async function loadLatest(item,dateOverride=''){
 const seq=++requestSeq[item.id];
 if(item.id==='premium'&&!premiumAccess()){const lockedGrid=q(item.grid);if(lockedGrid)lockedGrid.setAttribute('aria-busy','false');return;}
 const grid=q(item.grid);if(!grid)return;
 const lang=language(),token=localStorage.getItem('pnw_token')||'';
 grid.style.visibility='visible';
 grid.setAttribute('aria-busy','true');
 try{
  const storedDate=dateOverride||(item.id==='basic'||item.id==='premium'?localStorage.getItem('pnw_selected_news_date')||'':'');
  const selectedDate=validCategoryDate(storedDate)&&storedDate<=karachiToday()?storedDate:'';
  const dateQuery=selectedDate?'&date='+encodeURIComponent(selectedDate):'';
  const response=await fetch('/api/news?section=latest&page=1&lang='+encodeURIComponent(lang)+dateQuery,{headers:token?{Authorization:'Bearer '+token}:{},cache:'no-store'});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error||'Latest edition unavailable');
  if(seq!==requestSeq[item.id]||sectionFor(item)!=='latest'||lang!==language()||(item.id==='premium'&&!premiumAccess()))return;
  const posts=Array.isArray(data.posts)?data.posts.slice(0,5):[];
  grid.innerHTML=posts.length?posts.map((p,i)=>card(p,item,i)).join(''):'<div class="news-category-empty">'+labels.empty()+'</div>';
  grid.setAttribute('aria-busy','false');
  pages[item.id]=1;
  drawPager(item,1);
  const date=q('#newsDate');if(date&&data.date)date.textContent=new Date(data.date+'T12:00:00').toLocaleDateString(ur()?'ur-PK':'en-PK',{dateStyle:'medium'});
  if(data.date&&validCategoryDate(data.date))localStorage.setItem('pnw_selected_news_date',data.date);
  window.dispatchEvent(new CustomEvent(item.id==='premium'?'pnw:premium-news-rendered':'pnw:news-rendered',{detail:{posts,section:'latest',fromSection:true}}));
 }catch(error){
  if(seq!==requestSeq[item.id])return;
  grid.innerHTML='<div class="loading-card error" role="alert">'+esc(error.message||'Could not load the latest edition.')+'</div>';
  grid.setAttribute('aria-busy','false');
 }
}
function selectTab(item,id){
 const tabs=item.id==='premium'?premiumTabs:categoryTabs;
 if(!tabs.some(c=>c.id===id))return;
 if(item.id==='basic')document.dispatchEvent(new Event('pnw:basic-date-search-cancel'));
 selected[item.id]=id;pages[item.id]=1;setSelectedCategoryDate('');
 const languagePrefix=ur()?'/ur':'';
 const route=id==='latest'?(ur()?'/ur/':'/'):(languagePrefix+'/category/'+id);
 history.pushState({newsSection:id},'',route);
 document.dispatchEvent(new Event('pnw:route-changed'));
 const dateControl=q('#pnwCategoryDateSearch'+(item.id==='basic'?'Basic':'Premium'));if(dateControl){const input=dateControl.querySelector('input');if(input)input.value='';}
 syncNavigation();
 if(id==='latest')loadLatest(item);
 else loadSection(item,1);
}
function loadActive(){
 const item=activeGrid(),section=sectionFor(item);
 syncNavigation();
 if(section==='latest')loadLatest(item);
 else loadSection(item,pages[item.id]||1);
}
function loadInitialGrid(){
 if(document.body?.dataset.mode==='premium'&&!premiumAccess())return loadLatest(grids[0]);
 return loadActive();
}
function placeCategoryNav(item){
 const grid=q(item.grid),nav=q('#'+item.nav),date=q('#pnwCategoryDateSearch'+(item.id==='basic'?'Basic':'Premium'));
 if(!grid||!nav)return;
 if(date&&date.parentNode===grid.parentNode)date.insertAdjacentElement('beforebegin',nav);
 else grid.parentNode.insertBefore(nav,grid);
}
function setSelectedCategoryDate(date){
 const selectedDate=validCategoryDate(date)&&date>=MIN_CATEGORY_DATE&&date<=karachiToday()?date:'';
 selectedDates.basic=selectedDate;
 selectedDates.premium=selectedDate;
 grids.forEach(item=>{
  const input=q('#pnwCategoryDateSearch'+(item.id==='basic'?'Basic':'Premium')+' input');
  if(input)input.value=selectedDate;
 });
 if(selectedDate)localStorage.setItem('pnw_selected_news_date',selectedDate);
 else localStorage.removeItem('pnw_selected_news_date');
}
function syncCategoryDateUrl(date){
 const url=new URL(location.href);
 if(date)url.searchParams.set('date',date);else url.searchParams.delete('date');
 const nextUrl=url.pathname+url.search+url.hash;
 const currentUrl=location.pathname+location.search+location.hash;
 if(nextUrl!==currentUrl)history.pushState({categoryDate:date||null},'',nextUrl);
 setSelectedCategoryDate(date);
}
function restoreCategoryDateFromUrl(){
 const requestedDate=new URLSearchParams(location.search).get('date')||'';
 setSelectedCategoryDate(requestedDate);
}
function makeCategoryDateControls(item){
 const grid=q(item.grid);if(!grid)return;
 const id='pnwCategoryDateSearch'+(item.id==='basic'?'Basic':'Premium');if(q('#'+id))return;
 const wrap=document.createElement('div');wrap.id=id;wrap.className='category-date-search';
 const dateLabel=ur()?'اس حصے کی تاریخ منتخب کریں':'Search this section by date';
 const searchLabel=ur()?'تلاش':'Search';const clearLabel=ur()?'تاریخ ہٹائیں':'Clear date';
 wrap.innerHTML='<label>'+dateLabel+'<input type="date" min="'+MIN_CATEGORY_DATE+'" max="'+karachiToday()+'"></label><button type="button" class="secondary" data-category-date-search>'+searchLabel+'</button><button type="button" class="text-button" data-category-date-clear>'+clearLabel+'</button>';
 grid.parentNode.insertBefore(wrap,grid);const input=wrap.querySelector('input');input.addEventListener('focus',()=>{input.max=karachiToday()});
 wrap.querySelector('[data-category-date-search]').addEventListener('click',()=>{const date=input.value;if(!date){input.setCustomValidity(ur()?'براہِ کرم تاریخ منتخب کریں۔':'Please choose a date first.');input.reportValidity();return;}if(!validCategoryDate(date)||date<MIN_CATEGORY_DATE||date>karachiToday()){input.setCustomValidity(ur()?'1 ستمبر 2026 سے آج تک کی درست تاریخ منتخب کریں۔':'Choose a valid date from 1 September 2026 through today.');input.reportValidity();return;}input.setCustomValidity('');pages[item.id]=1;syncCategoryDateUrl(date);if(sectionFor(item)==='latest')loadLatest(item,date);else loadSection(item,1);});
 wrap.querySelector('[data-category-date-clear]').addEventListener('click',()=>{input.value='';input.setCustomValidity('');pages[item.id]=1;syncCategoryDateUrl('');if(sectionFor(item)==='latest')loadLatest(item);else loadSection(item,1);});
}
function init(){
 if(initialized||!q('#newsGrid')||!q('#premiumGrid'))return;
 initialized=true;
 restoreCategoryDateFromUrl();
 const initialRoute=location.pathname.match(/^\/(?:ur\/)?category\/([a-z-]+)\/?$/);
 if(initialRoute){
  const value=initialRoute[1];
  if(categoryTabs.some(item=>item.id===value))selected.basic=value;
  if(premiumTabs.some(item=>item.id===value))selected.premium=value;
 }
 window.addEventListener('popstate',()=>{
  restoreCategoryDateFromUrl();
  const match=location.pathname.match(/^\/(?:ur\/)?category\/([a-z-]+)\/?$/);
  const value=match?.[1]||'latest';
  selected.basic=categoryTabs.some(item=>item.id===value)?value:'latest';
  selected.premium=premiumTabs.some(item=>item.id===value)?value:'latest';
  pages.basic=1;pages.premium=1;
  loadActive();
 });
 window.__PNW_CATEGORY_TABS_INITIALIZED=true;
 if(!q('#categoryDateSearchStyles')){const style=document.createElement('style');style.id='categoryDateSearchStyles';style.textContent='.category-date-search{display:flex;align-items:end;gap:8px;flex-wrap:wrap;margin:0 0 14px;padding:10px 12px;border:1px solid rgba(127,120,109,.2);border-radius:12px}.category-date-search label{display:flex;flex:1 1 180px;flex-direction:column;gap:5px;font-size:.78rem;font-weight:700}.category-date-search input{height:40px;min-width:0;width:100%;padding:0 10px;border:1px solid rgba(127,120,109,.28);border-radius:9px;background:transparent;color:inherit;font:inherit}.category-date-search button{min-height:40px}@media(max-width:520px){.category-date-search{display:grid;grid-template-columns:1fr 1fr}.category-date-search label{grid-column:1/-1}.category-date-search button{width:100%}}';document.head.appendChild(style);}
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
   event.preventDefault();event.stopPropagation();
   const next=Number(button.dataset.sectionPage)||1;
   loadSection(item,next,true);
  });
  drawNav(item);
  makeCategoryDateControls(item);
  placeCategoryNav(item);
 });
 syncNavigation();
 loadInitialGrid();
 document.addEventListener('pnw:basic-date-search-start',()=>{
  requestSeq.basic++;
  selected.basic='latest';
  pages.basic=1;
  selectedDates.basic='';
  syncNavigation();
 });
 document.addEventListener('pnw:date-search-controls-ready',syncNavigation);
 document.addEventListener('pnw:language-changed',()=>{
  grids.forEach(item=>{const el=q('#pnwCategoryDateSearch'+(item.id==='basic'?'Basic':'Premium'));if(el){const v=el.querySelector('input')?.value||selectedDates[item.id];el.remove();makeCategoryDateControls(item);const next=q('#pnwCategoryDateSearch'+(item.id==='basic'?'Basic':'Premium'));if(next)next.querySelector('input').value=v||'';}placeCategoryNav(item);});
  syncNavigation();
  loadActive();
 });
 window.addEventListener('pnw:premium-access-ready',()=>{
  if(!premiumAccess()){
   requestSeq.premium++;
   const premiumGrid=q('#premiumGrid');
   if(premiumGrid)premiumGrid.setAttribute('aria-busy','false');
   return;
  }
  if(document.body?.dataset.mode==='premium')loadActive();
 });
 window.addEventListener('pnw:premium-date-search',event=>{
  const date=event.detail?.date;
  if(!date||!validCategoryDate(date)||date>karachiToday())return;
  localStorage.setItem('pnw_selected_news_date',date);
  selectedDates.premium=date;
  pages.premium=1;
  if(selected.premium==='latest')loadLatest(grids[1],date);
  else loadSection(grids[1],1);
 });
 const observer=new MutationObserver((mutations)=>{
  if(mutations.some(m=>m.attributeName==='data-mode')){
   document.dispatchEvent(new Event('pnw:basic-date-search-cancel'));
   loadActive();
  }
 });
 observer.observe(document.body,{attributes:true,attributeFilter:['data-mode']});
 window.addEventListener('online',()=>loadActive());
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
else init();
})();