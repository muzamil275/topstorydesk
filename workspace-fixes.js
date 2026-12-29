(() => {
'use strict';
const SUPPORT_EMAIL=String((window.PNW_CONFIG||{}).SUPPORT_EMAIL||'').trim();
const FALLBACK_IMAGE='/news-images/fallback.svg?v=20261004a';
const qs=s=>document.querySelector(s), lang=()=>document.documentElement.lang==='ur'?'ur':'en', isUrdu=()=>lang()==='ur';
const esc=v=>String(v??'').replace(/[&<>\"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[x]));
const safeHttps=value=>{try{const url=new URL(String(value||''));return url.protocol==='https:'&&!url.username&&!url.password?url.href:''}catch{return''}};
const safeImage=value=>{const image=String(value||'').trim();if(/^\/api\/news-image\?id=[1-9]\d{0,18}$/.test(image))return image;return safeHttps(image)};
const fmtDate=d=>new Date(`${d}T12:00:00`).toLocaleDateString(isUrdu()?'ur-PK':'en-PK',{dateStyle:'medium'});
const state={dates:[],selected:null,loading:false,posts:[],latestNotice:null};
let editionRequestSeq=0;
let initRequestSeq=0;
const newsTop=()=>qs('#today-heading')||qs('.news-section')||qs('#newsGrid');
function ensureDateSearch(){
if(document.querySelector('.date-search-controls'))return;
if(document.querySelector('script[data-pnw-date-search]'))return;
const s=document.createElement('script');s.src='/date-search.js?v=20261217-date-reconnect-race';s.dataset.pnwDateSearch='true';
s.onload=()=>{s.dataset.loaded='true';window.__PNW_DATE_SEARCH_RETRY=false;};
s.onerror=()=>{s.remove();if(!window.__PNW_DATE_SEARCH_RETRY){window.__PNW_DATE_SEARCH_RETRY=true;setTimeout(()=>ensureDateSearch(),1000);}};
document.head.appendChild(s);
if(!window.__PNW_DATE_SEARCH_ONLINE_RETRY){window.__PNW_DATE_SEARCH_ONLINE_RETRY=true;window.addEventListener('online',ensureDateSearch);}
}
function ensureReaderFeatures(attempt=0){
if(window.__PNW_READER_FEATURES_INITIALIZED)return Promise.resolve();
if(!window.__PNW_READER_FEATURES_ONLINE_RETRY){window.__PNW_READER_FEATURES_ONLINE_RETRY=true;window.addEventListener('online',()=>{if(!window.__PNW_READER_FEATURES_INITIALIZED)ensureReaderFeatures(1);});}
const existing=[...document.scripts].find(script=>/\/reader-features\.js(?:\?|$)/.test(script.src));
if(existing&&document.readyState==='loading')return new Promise(resolve=>{existing.addEventListener('load',resolve,{once:true});existing.addEventListener('error',()=>{existing.remove();if(attempt<1)setTimeout(()=>ensureReaderFeatures(attempt+1).then(resolve),1000);else resolve();},{once:true});});
if(existing)existing.remove();
return new Promise(resolve=>{const s=document.createElement('script');s.src='/reader-features.js?v=20261217-premium-keyboard';s.dataset.pnwReaderFeatures='true';s.onload=resolve;s.onerror=()=>{s.remove();if(attempt<1)setTimeout(()=>ensureReaderFeatures(attempt+1).then(resolve),1000);else resolve();};document.head.appendChild(s);});
}
function installLayout(){if(qs('#pnw-layout-fixes'))return;const s=document.createElement('style');s.id='pnw-layout-fixes';s.textContent=`html{scroll-behavior:smooth;scroll-padding-top:92px}#newsGrid,#premiumGrid{scroll-margin-top:92px}.news-grid,.premium-grid{overflow:visible}.news-pager{display:flex!important;align-items:stretch;justify-content:center;flex-wrap:wrap;gap:8px;width:100%;max-width:100%;box-sizing:border-box;margin:0 0 22px;padding:0 2px;position:relative;z-index:5}.news-pager .news-page{display:inline-flex;flex:0 1 auto;min-width:54px;min-height:44px;box-sizing:border-box;align-items:center;justify-content:center;gap:4px;padding:7px 9px;white-space:nowrap}.news-pager .news-page span{font-weight:900;line-height:1}.news-pager .news-page small{font-size:.65rem;line-height:1.05}.news-pager .news-page.active{font-weight:900}#newsGrid,#premiumGrid{scroll-margin-top:92px}.news-grid,.premium-grid{overflow:visible}.news-card .news-image-wrap{width:100%;display:flex;justify-content:center;align-items:center;margin:0 0 20px;overflow:hidden;background:var(--card,#fbf9f4)}.news-card .news-image-wrap img{display:block;width:100%!important;max-width:100%!important;height:auto!important;aspect-ratio:16/9;object-fit:cover!important;object-position:center center!important;margin:0!important;position:static!important}.premium-card .news-image-wrap{display:flex;justify-content:center;background:var(--premium-surface,#0b1018)}.premium-mode{overflow:visible}.premium-strip{scroll-margin-top:92px}body[data-mode="premium"] .premium-strip{display:none!important}body[data-mode="premium"] .site-header{background:rgba(247,243,239,.96);border-bottom-color:rgba(104,31,59,.13);color:#211820;box-shadow:0 8px 28px rgba(41,20,31,.055)}body[data-mode="premium"] .main-nav a,body[data-mode="premium"] .text-button{color:#5d5059}body[data-mode="premium"] .main-nav a:hover,body[data-mode="premium"] .text-button:hover,body[data-mode="premium"] .main-nav a:focus-visible,body[data-mode="premium"] .text-button:focus-visible{color:#681f3b}body[data-mode="premium"] .mode-switch{border-color:#e2d8d7;background:#eee7e5}body[data-mode="premium"] .mode-pill{color:#716b72}body[data-mode="premium"] .mode-pill.active{background:linear-gradient(135deg,#681f3b,#853653);color:#fff;box-shadow:0 6px 18px rgba(104,31,59,.18)}body[data-mode="premium"] .pill{border-color:#e2d8d7;color:#211820;background:#fffdf9}body[data-mode="premium"] .account-button{background:linear-gradient(135deg,#681f3b,#873c58);border-color:#681f3b;color:#fff}.hero{padding:clamp(36px,5vw,64px) 0 34px!important}.hero>.eyebrow{margin-bottom:9px!important}.hero h1{font-size:clamp(3.1rem,7.5vw,7rem)!important;line-height:.98!important;max-width:100%!important;white-space:normal!important;overflow-wrap:normal;word-break:normal}.hero-copy{margin:15px 0 18px!important;line-height:1.35!important;max-width:670px}.hero-actions{gap:10px 14px!important}.bonus{max-width:min(520px,100%)!important;text-wrap:pretty!important;white-space:normal!important;overflow-wrap:anywhere!important;line-height:1.35!important}.news-card h3{line-height:1!important;margin:16px 0 8px!important}.news-card p{line-height:1.36!important}.news-card .news-image-wrap{margin-bottom:16px!important}.premium-card h3{line-height:1.12!important}.premium-card p{line-height:1.4!important}.premium-strip .premium-offer-actions{margin-top:18px!important;gap:10px 14px!important}.premium-strip .bonus{display:block;max-width:100%!important;white-space:normal!important;overflow-wrap:anywhere!important}.date-search-controls{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:8px 10px!important;margin-bottom:16px!important}.date-search-controls .date-search-custom,.date-search-controls .date-search-available{display:contents!important}.date-search-controls label{grid-row:1;min-width:0}.date-search-controls .date-search-custom label{grid-column:1}.date-search-controls .date-search-available label{grid-column:2}.date-search-controls [data-date-custom-search]{grid-column:1;grid-row:2}.date-search-controls [data-date-available-search]{grid-column:2;grid-row:2}.date-search-controls label{gap:4px!important}.date-search-controls input,.date-search-controls select{height:40px!important;padding:0 9px!important;border-radius:10px!important}.date-search-controls button{height:40px!important;min-height:40px!important;padding:0 15px!important}.workspace-overlay{max-height:calc(100dvh - 32px);overflow:auto;-webkit-overflow-scrolling:touch}.news-pager{scroll-margin-top:92px}.news-grid{visibility:hidden}.brand-logo{display:block;width:150px;height:40px;max-width:42vw;object-fit:contain}`;document.head.appendChild(s)}
function reveal(){const g=qs('#newsGrid');if(g)g.style.visibility='visible'}
function goToNewsTop(){const target=newsTop();if(!target)return;setTimeout(()=>{const header=qs('.site-header');const y=Math.max(0,target.getBoundingClientRect().top+window.scrollY-(header?.getBoundingClientRect().height||78)-12);window.scrollTo({top:y,behavior:'smooth'})},60)}
function goToPremiumNews(){const target=qs('#premiumGrid')||qs('#premiumMode');if(!target)return;setTimeout(()=>{const header=qs('.site-header');const y=Math.max(0,target.getBoundingClientRect().top+window.scrollY-(header?.getBoundingClientRect().height||78)-18);window.scrollTo({top:y,behavior:'smooth'})},60)}
function pager(){const el=qs('#newsPager');if(el)el.replaceChildren();}
function card(p,premium=false){const title=isUrdu()?p.title_ur:p.title_en,text=isUrdu()?p.excerpt_ur:p.excerpt_en,src=safeImage(p.image_url),sourceUrl=safeHttps(p.source_url);const img=src?`<div class="news-image-wrap"><img src="${esc(src)}" alt="${esc(title)}" loading="${Number(p.daily_rank)===1?'eager':'lazy'}" decoding="async" fetchpriority="${Number(p.daily_rank)===1?'high':'auto'}" onerror="this.parentElement.remove()"></div>`:'';const source=sourceUrl&&p.source_name?`<a href="${esc(sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(p.source_name)}</a>`:esc(p.source_name||'');return `<article class="news-card ${premium?'premium-card':''} workspace-card" data-history-title="${esc(title)}" data-news-post-id="${esc(p.id)}">${img}<div class="card-top"><span class="rank">0${esc(p.daily_rank)}</span><span class="category">${esc(p.category)}</span></div><h3>${esc(title)}</h3><p>${esc(text)}</p><div class="card-meta"><time>${esc(fmtDate(p.published_on))}</time>${source?`<span class="meta-dot">·</span><span>${source}</span>`:''}</div>${premium?'<span class="premium-tag">Premium mode</span>':''}</article>`}
function syncPremiumEdition(){if(document.body?.dataset.mode!=='premium')return;const grid=qs('#premiumGrid');if(!grid)return;if(window.__PNW_PREMIUM_ACCESS?.active===true)return;if(grid.querySelector('.premium-preview-gate'))return;if(window.__PNW_PREMIUM_ACCESS?.checked===true){grid.innerHTML='';return;}}
async function loadEdition(date,shouldScroll=false){
if(!date||state.loading)return;
const requestId=++editionRequestSeq;
const requestLang=lang();
const previousSelected=state.selected;
state.loading=true;
state.selected=date;
pager();
const grid=qs('#newsGrid');
if(grid){grid.setAttribute('aria-busy','true');grid.innerHTML='<article class="loading-card skeleton-card"><span></span><span></span><span></span></article>'}
try{
 const token=localStorage.getItem('pnw_token')||'';const headers=token?{Authorization:`Bearer ${token}`} : {};const r=await fetch(`/api/news?lang=${encodeURIComponent(requestLang)}&date=${encodeURIComponent(date)}&includeDates=0`,{headers,cache:'default'}),d=await r.json();
 if(!r.ok)throw new Error(d.error||'News unavailable');
 if(requestId!==editionRequestSeq||requestLang!==lang())return;
 state.dates=Array.isArray(d.availableDates)?d.availableDates:state.dates;
 const posts=Array.isArray(d.posts)?d.posts:[];
 if(!posts.length&&!d.isLatestAvailable){
   state.posts=[];
   const fallback=previousSelected&&state.dates.includes(previousSelected)?previousSelected:(state.dates[0]||null);
   state.selected=fallback;
   pager();
   if(grid){
     grid.innerHTML='<div class="loading-card" role="status"><p>Edition unavailable — pick another date.</p><button class="secondary" type="button" id="retryEdition">Reload edition</button></div>';
     grid.setAttribute('aria-busy','false');
     reveal();
     qs('#retryEdition')?.addEventListener('click',()=>loadEdition(date,true));
   }
   const dateEl=qs('#newsDate');if(dateEl)dateEl.textContent='';
   if(fallback)localStorage.setItem('pnw_selected_news_date',fallback);else localStorage.removeItem('pnw_selected_news_date');
   syncPremiumEdition();
   return;
 }
 state.selected=d.date||date;
 state.posts=posts;
 pager();
 if(grid){
   grid.innerHTML=state.posts.map(p=>card(p)).join('')||'<div class="loading-card">No stories were published for this edition.</div>';
   grid.setAttribute('aria-busy','false');reveal();
 }
 const dateEl=qs('#newsDate');
 if(dateEl)dateEl.textContent=state.latestNotice===state.selected?`Latest edition: ${fmtDate(state.selected)}`:fmtDate(state.selected);
 state.latestNotice=null;
 localStorage.setItem('pnw_selected_news_date',state.selected);
 syncPremiumEdition();
 window.dispatchEvent(new CustomEvent('pnw:news-edition',{detail:{date:state.selected,posts:state.posts}}));
 if(shouldScroll){if(document.body?.dataset.mode==='premium')goToPremiumNews();else goToNewsTop()}
}catch(e){
 if(requestId!==editionRequestSeq||requestLang!==lang())return;
 if(grid){
  grid.setAttribute('aria-busy','false');grid.style.visibility='visible';
  grid.innerHTML='<div class="loading-card error" role="alert"><div><p>Couldn’t load this edition.</p><span>Please try again.</span></div><button class="secondary" type="button" id="retryEdition">Retry</button></div>';
  qs('#retryEdition')?.addEventListener('click',()=>loadEdition(date,true));
 }
}finally{if(requestId===editionRequestSeq)state.loading=false}
}
function showInitialLoadError(){
 state.dates=[];state.selected=null;state.posts=[];pager();
 const grid=qs('#newsGrid');
 if(grid){grid.innerHTML='<div class="loading-card error" role="alert"><div><p>Couldn’t load today’s edition.</p><span>Please check your connection and retry.</span></div><button class="secondary" type="button" id="retryInitialEdition">Retry</button></div>';grid.setAttribute('aria-busy','false');reveal();qs('#retryInitialEdition')?.addEventListener('click',()=>initEditions());}
 const dateEl=qs('#newsDate');if(dateEl)dateEl.textContent='';
}
async function initEditions(){
const initId=++initRequestSeq;
const requestLang=lang();
try{
 const token=localStorage.getItem('pnw_token')||'';const headers=token?{Authorization:`Bearer ${token}`} : {};const r=await fetch(`/api/news?lang=${encodeURIComponent(requestLang)}&includeDates=0`,{headers,cache:'default'}),d=await r.json();
 if(initId!==initRequestSeq||requestLang!==lang())return;
 if(!r.ok){showInitialLoadError();return}
 state.dates=Array.isArray(d.availableDates)?d.availableDates:[];
 // A fresh launch must always start on the current latest edition. The saved date is only for explicit date-selection state after the app has loaded.
 const latest=d.date||state.dates[0]||null;
 state.selected=latest;
 state.latestNotice=d.isLatestAvailable&&d.date?d.date:null;
 if(latest)localStorage.setItem('pnw_selected_news_date',latest);else localStorage.removeItem('pnw_selected_news_date');
 pager();
 if(latest){
   state.selected=d.date||latest;
   state.posts=Array.isArray(d.posts)?d.posts:[];
   const grid=qs('#newsGrid');
   if(grid){grid.innerHTML=state.posts.map(p=>card(p)).join('')||'<div class="loading-card">No stories have been published yet.</div>';grid.setAttribute('aria-busy','false');reveal();}
   const dateEl=qs('#newsDate');if(dateEl)dateEl.textContent=state.latestNotice===state.selected?`Latest edition: ${fmtDate(state.selected)}`:fmtDate(state.selected);
   localStorage.setItem('pnw_selected_news_date',state.selected);
   state.latestNotice=null;
   syncPremiumEdition();
   window.dispatchEvent(new CustomEvent('pnw:news-edition',{detail:{date:state.selected,posts:state.posts}}));
 }else{const grid=qs('#newsGrid');if(grid){grid.innerHTML='<div class="loading-card">No news edition is available yet. Please check again soon.</div>';grid.setAttribute('aria-busy','false');reveal();}}

}catch{
 if(initId!==initRequestSeq||requestLang!==lang())return;
 showInitialLoadError();
}}
function scrollToNews(){if(document.body?.dataset.mode==='premium'){goToPremiumNews();return}goToNewsTop()}
function openOverlay(kind){const root=qs('#modalRoot');if(!root)return;const premium=kind==='premium';root.innerHTML=`<div class="modal workspace-overlay" role="dialog" aria-modal="true" aria-labelledby="workspace-overlay-title"><button class="close" type="button" aria-label="Close">×</button><span class="auth-premium-kicker">${premium?'PREMIUM PREVIEW':'SUPPORT'}</span><h2 id="workspace-overlay-title">${premium?'See what Premium adds.':'Need help? We’re here.'}</h2>${premium?`<p class="overlay-lead">A richer reading workspace without changing the simple Basic briefing.</p><div class="preview-feature-grid"><div><b>Deep brief</b><span>More context around each daily story.</span></div><div><b>Source context</b><span>Cleaner source details and easier reading.</span></div><div><b>Priority layout</b><span>A focused Premium workspace for deeper reading.</span></div><button class="primary" type="button" data-overlay-subscribe>Open Premium</button>`:`<p class="overlay-lead">For Premium, account, payment, news or website issues, contact us directly.</p><div class="support-contact"><b>Email support</b><a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a><button class="secondary" type="button" data-copy-email>Copy email</button></div>`}</div>`;root.classList.remove('hidden');root.setAttribute('aria-hidden','false');const close=()=>{root.classList.add('hidden');root.setAttribute('aria-hidden','true');root.innerHTML=''};root.querySelector('.close').onclick=close;root.querySelector('[data-copy-email]')?.addEventListener('click',async e=>{try{await navigator.clipboard.writeText(SUPPORT_EMAIL);e.currentTarget.textContent='Copied';setTimeout(()=>e.currentTarget.textContent='Copy email',1400)}catch{location.href=`mailto:${SUPPORT_EMAIL}`}});root.querySelector('[data-overlay-subscribe]')?.addEventListener('click',()=>{close();document.querySelector('[data-action="subscribe"]')?.click()})}
function bind(){ensureDateSearch();document.addEventListener('click',e=>{const target=e.target instanceof Element?e.target:null;if(!target)return;const today=target.closest('.main-nav a[href="#newsGrid"]');if(today){e.preventDefault();scrollToNews();return}const support=target.closest('[data-action="open-support"]');if(support){e.preventDefault();openOverlay('support');return}const preview=target.closest('#premium-anchor .primary:not(#heroCta)');if(preview){e.preventDefault();openOverlay('premium');return}});document.addEventListener('pnw:language-changed',()=>{if(window.__PNW_CATEGORY_TABS_INITIALIZED)return;const selectedDate=localStorage.getItem('pnw_selected_news_date')||state.selected;editionRequestSeq++;initRequestSeq++;state.loading=false;state.posts=[];const grid=qs('#newsGrid');if(grid){grid.setAttribute('aria-busy','true');grid.innerHTML='<article class="loading-card skeleton-card"><span></span><span></span><span></span></article>';}setTimeout(()=>selectedDate?loadEdition(selectedDate):initEditions(),100);});document.addEventListener('pnw:premium-render',syncPremiumEdition);let previousMode=document.body?.dataset.mode||'basic';const observer=new MutationObserver(()=>{const mode=document.body?.dataset.mode||'basic';previousMode=mode;if(mode==='premium')syncPremiumEdition()});observer.observe(document.body,{attributes:true,attributeFilter:['data-mode']})}
async function start(){installLayout();bind();await ensureReaderFeatures();const footer=qs('footer');if(footer&&!footer.querySelector('.support-email'))footer.insertAdjacentHTML('afterbegin',`<span class="support-email"><span>Support:</span> <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a></span>`);setTimeout(()=>{if(!window.__PNW_CATEGORY_TABS_INITIALIZED)initEditions()},0)}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
