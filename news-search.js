(() => {
'use strict';
const $=(selector,root=document)=>root.querySelector(selector);
const $$=(selector,root=document)=>Array.from(root.querySelectorAll(selector));
const panels=['basic','premium'];
const state={basic:{query:'',category:'',date:'',page:1},premium:{query:'',category:'',date:'',page:1}};
const isUrdu=()=>document.documentElement.lang==='ur';
const text={
 en:{category:'Category',all:'All categories',date:'Date',search:'Search',clear:'Clear',loading:'Searching published news…',empty:'No published stories matched your search.',error:'Search is temporarily unavailable. Please try again.',min:'Enter at least 2 characters.',previous:'Previous',next:'Next',premium:'Active Premium access is required to search in Premium mode.',source:'Source'},
 ur:{category:'زمرہ',all:'تمام زمرے',date:'تاریخ',search:'تلاش',clear:'صاف کریں',loading:'شائع شدہ خبریں تلاش کی جا رہی ہیں…',empty:'آپ کی تلاش سے متعلق کوئی شائع شدہ خبر نہیں ملی۔',error:'تلاش عارضی طور پر دستیاب نہیں۔ دوبارہ کوشش کریں۔',min:'کم از کم 2 حروف درج کریں۔',previous:'پچھلا',next:'اگلا',premium:'پریمیم موڈ میں تلاش کے لیے فعال پریمیم رسائی ضروری ہے۔',source:'ماخذ'}
};
const labels={pakistan:['Pakistan','پاکستان'],world:['World','دنیا'],business:['Business','کاروبار'],economy:['Economy','معیشت'],technology:['Technology','ٹیکنالوجی'],sports:['Sports','کھیل'],explainers:['Explainers','وضاحتی مضامین'],factcheck:['Fact Check','حقائق کی جانچ']};
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function syncLanguage(){
 const ur=isUrdu(),t=text[ur?'ur':'en'];
 panels.forEach(mode=>{
  const panel=$('[data-news-search="'+mode+'"]');if(!panel)return;
  panel.dir=ur?'rtl':'ltr';
  const q=panel.querySelector('input[name="q"]');
  const qLabel=panel.querySelector('[data-search-label]');
  const catLabel=panel.querySelector('[data-search-category-label]');
  const dateLabel=panel.querySelector('[data-search-date-label]');
  const select=panel.querySelector('select[name="category"]');
  if(qLabel)qLabel.textContent=mode==='premium'?(ur?'پریمیم خبریں تلاش کریں':'Search Premium news'):(ur?'خبریں تلاش کریں':'Search news');
  if(q){q.placeholder=mode==='premium'?(ur?'پریمیم خبریں تلاش کریں':'Search Premium news'):(ur?'خبریں تلاش کریں':'Search news');q.setAttribute('aria-label',q.placeholder);}
  if(catLabel)catLabel.textContent=t.category;
  if(dateLabel)dateLabel.textContent=t.date;
  if(select){select.options[0].textContent=t.all;Array.from(select.options).slice(1).forEach(option=>{const pair=labels[option.value];if(pair)option.textContent=pair[ur?1:0];});}
  const submit=panel.querySelector('[data-search-submit]');if(submit)submit.textContent=t.search;
  const clear=panel.querySelector('[data-search-clear]');if(clear)clear.textContent=t.clear;
  const pagination=$('[data-search-pagination="'+mode+'"]',panel);
  if(pagination&&pagination.childElementCount)drawPagination(mode,Number(pagination.dataset.totalPages)||1);
 });
}
function dateText(value){
 if(!value)return '';
 const d=new Date(value+'T12:00:00');
 return Number.isNaN(d.getTime())?value:d.toLocaleDateString(isUrdu()?'ur-PK':'en-PK',{dateStyle:'medium'});
}
function renderCards(mode,posts){
 const ur=isUrdu(),t=text[ur?'ur':'en'];
 return posts.map(post=>{
  const title=ur?(post.title_ur||post.title_en):(post.title_en||post.title_ur);
  const excerpt=ur?(post.excerpt_ur||post.excerpt_en):(post.excerpt_en||post.excerpt_ur);
  const category=labels[String(post.category||'').toLowerCase()]?.[ur?1:0]||post.category||'';
  const story=(ur?'/ur/story/':'/story/')+encodeURIComponent(post.id);
  const image=post.image_url?'<a class="news-search-image" href="'+escape(story)+'"><img src="'+escape(post.image_url)+'" alt="'+escape(title)+'" loading="lazy" decoding="async"></a>':'';
  const source=post.source_url&&post.source_name?'<a href="'+escape(post.source_url)+'" target="_blank" rel="noopener noreferrer">'+escape(post.source_name)+'</a>':escape(post.source_name||'');
  return '<article class="news-search-card">'+image+'<div class="news-search-card-copy"><div class="news-search-meta"><span>'+escape(category)+'</span><time>'+escape(dateText(post.published_on))+'</time></div><h3><a href="'+escape(story)+'">'+escape(title)+'</a></h3><p>'+escape(excerpt||'')+'</p>'+(source?'<div class="news-search-source">'+escape(t.source)+': '+source+'</div>':'')+'</div></article>';
 }).join('');
}
function drawPagination(mode,totalPages){
 const host=$('[data-search-pagination="'+mode+'"]');if(!host)return;
 const page=state[mode].page,ur=isUrdu(),t=text[ur?'ur':'en'];
 host.dataset.totalPages=String(totalPages);
 if(totalPages<2){host.hidden=true;host.innerHTML='';return;}
 host.hidden=false;
 host.innerHTML='<button type="button" data-search-page="'+(page-1)+'" '+(page<=1?'disabled':'')+'>'+t.previous+'</button><span>'+page+' / '+totalPages+'</span><button type="button" data-search-page="'+(page+1)+'" '+(page>=totalPages?'disabled':'')+'>'+t.next+'</button>';
}
async function runSearch(mode,page=1){
 const panel=$('[data-news-search="'+mode+'"]');if(!panel)return;
 const form=$('.news-search-form',panel),status=$('[data-search-status="'+mode+'"]'),results=$('[data-search-results="'+mode+'"]');
 const t=text[isUrdu()?'ur':'en'];
 const query=String(form.elements.q.value||'').trim();
 if(query.length<2){status.textContent=t.min;results.innerHTML='';$('[data-search-pagination="'+mode+'"]').hidden=true;form.elements.q.focus();return;}
 if(mode==='premium'&&window.__PNW_PREMIUM_ACCESS?.active!==true){status.textContent=t.premium;results.innerHTML='';return;}
 state[mode]={query,category:form.elements.category.value,date:form.elements.date.value,page};
 status.textContent=t.loading;results.setAttribute('aria-busy','true');results.innerHTML='';
 $('[data-search-pagination="'+mode+'"]').hidden=true;
 try{
  const params=new URLSearchParams({search:query,page:String(page)});
  if(state[mode].category)params.set('category',state[mode].category);
  if(state[mode].date)params.set('date',state[mode].date);
  const response=await fetch('/api/news?'+params.toString(),{headers:{},cache:'no-store'});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error||t.error);
  results.innerHTML=data.posts?.length?renderCards(mode,data.posts):'<p class="news-search-empty">'+escape(t.empty)+'</p>';
  status.textContent='';
  state[mode].page=Number(data.page)||page;
  drawPagination(mode,Number(data.totalPages)||1);
 }catch(error){status.textContent=error.message||t.error;results.innerHTML='';}
 finally{results.setAttribute('aria-busy','false');}
}
function init(){
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Karachi',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 panels.forEach(mode=>{
  const panel=$('[data-news-search="'+mode+'"]');if(!panel)return;
  const date=panel.querySelector('input[name="date"]');if(date)date.max=today;
  const form=$('.news-search-form',panel);
  form.addEventListener('submit',event=>{event.preventDefault();runSearch(mode,1);});
  form.addEventListener('reset',()=>{setTimeout(()=>{state[mode]={query:'',category:'',date:'',page:1};$('[data-search-status="'+mode+'"]').textContent='';$('[data-search-results="'+mode+'"]').innerHTML='';$('[data-search-pagination="'+mode+'"]').hidden=true;},0);});
  $('[data-search-pagination="'+mode+'"]',panel).addEventListener('click',event=>{
   const button=event.target.closest('[data-search-page]');if(!button||button.disabled)return;
   runSearch(mode,Number(button.dataset.searchPage)||1);
  });
 });
 syncLanguage();
 document.addEventListener('pnw:language-changed',()=>{syncLanguage();panels.forEach(mode=>{if(state[mode].query)runSearch(mode,state[mode].page);});});
 const observer=new MutationObserver(syncLanguage);
 observer.observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();