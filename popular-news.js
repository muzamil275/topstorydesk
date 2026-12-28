(() => {
"use strict";
const root=document.getElementById("popularNewsSection");if(!root)return;
const grid=document.getElementById("popularNewsGrid"),status=document.getElementById("popularNewsStatus"),updated=document.getElementById("popularNewsUpdated"),buttons=[...root.querySelectorAll("[data-popular-window]")];
const pagination=document.createElement("nav");pagination.className="popular-news-pagination";pagination.setAttribute("aria-label","Popular news archive pages");pagination.hidden=true;grid.insertAdjacentElement("afterend",pagination);
const ARCHIVE_START="2026-09-03";
const state={window:"archive",page:1,lang:document.documentElement.lang||"en"};
let requestSequence=0;
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const categoryUrdu={Pakistan:"پاکستان",World:"دنیا",Business:"کاروبار",Economy:"معیشت",Technology:"ٹیکنالوجی",Sports:"کھیل",Explainers:"وضاحتی خبریں","Fact Check":"حقائق کی جانچ","National Security":"قومی سلامتی",National:"قومی امور",International:"بین الاقوامی"};
const categoryLabel=(value,ur)=>ur?(categoryUrdu[value]||({"Punjab & Industry":"پنجاب اور صنعت","Environment":"ماحولیات","Education":"تعلیم","Energy & Economy":"توانائی اور معیشت","Energy & Investment":"توانائی اور سرمایہ کاری","Climate":"موسمیات","Diplomacy":"سفارت کاری","Public Safety":"عوامی تحفظ","Aviation":"ہوابازی","Competition":"مسابقت","5G Connectivity":"پانچویں نسل کی رابطہ کاری","Climate Explainer":"موسمیاتی وضاحت","Technology & Markets":"ٹیکنالوجی اور منڈیاں","Cricket":"کرکٹ","Top News":"اہم خبریں"}[value]||value||"")):(value||"");
const countryLabel=(value,ur)=>ur?({"Pakistan":"پاکستان","India":"بھارت"}[value]||value||""):(value||"");
const sourceLabel=(value,ur)=>ur?({"Dawn":"ڈان","The News":"دی نیوز","Reuters":"رائٹرز","Associated Press":"ایسوسی ایٹڈ پریس","Dunya News":"دنیا نیوز","HEC":"اعلیٰ تعلیمی کمیشن","GSMArena":"جی ایس ایم ایرینا","CareerIndia":"کیرئیر انڈیا","Investing.com India":"انویسٹنگ ڈاٹ کام بھارت","Google Trends":"گوگل کے مقبول تلاش کے رجحانات"}[value]||value||""):(value||"");
const safeHttps=value=>{try{const url=new URL(String(value||''));return url.protocol==='https:'&&!url.username&&!url.password?url.href:''}catch{return''}};
function expectedArchiveEndDate(){return shiftSnapshotDate(expectedSnapshotDate(),1)}
function expectedSnapshotDate(){
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Karachi",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
 const values=Object.fromEntries(parts.map(part=>[part.type,part.value]));
 const date=new Date(Date.UTC(Number(values.year),Number(values.month)-1,Number(values.day)-1));
 return date.toISOString().slice(0,10);
}
function shiftSnapshotDate(date,days){
 const value=new Date(String(date||"")+"T00:00:00Z");
 if(!Number.isFinite(value.getTime()))return "";
 value.setUTCDate(value.getUTCDate()+days);
 return value.toISOString().slice(0,10);
}
function isUsableCachedSnapshot(cached,requestedWindow){
 if(!cached||cached.window!==requestedWindow||!Array.isArray(cached.stories)||cached.stories.length===0)return false;
 const snapshotDate=String(cached.date||"");
 if(requestedWindow==="archive"){
  const rangeEnd=expectedArchiveEndDate();
  return cached.range_start===ARCHIVE_START&&cached.range_end===rangeEnd&&Number(cached.page)>=1&&Number(cached.total_pages)>=1;
 }
 if(!/^\d{4}-\d{2}-\d{2}$/.test(snapshotDate))return false;
 const rangeEnd=expectedSnapshotDate();
 if(requestedWindow==="24h")return snapshotDate===rangeEnd&&(!cached.range_end||cached.range_end===rangeEnd);
 if(requestedWindow!=="7d")return false;
 const rangeStart=shiftSnapshotDate(rangeEnd,-6);
 if(snapshotDate<rangeStart||snapshotDate>rangeEnd)return false;
 if(cached.range_start&&cached.range_start!==rangeStart)return false;
 if(cached.range_end&&cached.range_end!==rangeEnd)return false;
 return true;
}
function applyLabels() {
 const ur = state.lang === "ur";
 root.querySelector(".popular-news-kicker").textContent = ur ? "تلاش کے مقبول رجحانات" : "SEARCH INTEREST";
 root.querySelector("#popularNewsHeading").textContent = ur ? "مقبول ترین خبریں" : "Most Popular News";
 root.querySelector(".popular-news-subtitle").textContent = ur ? "3 ستمبر سے آج تک پاکستان اور بھارت کے تمام محفوظ شدہ تلاش کے رجحانات۔" : "All saved Pakistan and India search-interest snapshots from 3 September through today.";
 root.querySelector(".popular-news-source-note").textContent = ur ? "تلاش کے رجحانات + معتبر خبروں سے تصدیق" : "Search interest + newsroom verification";
 buttons[0].textContent = ur ? "گزشتہ روز اور اس سے پہلے" : "Yesterday + Earlier";
 buttons[1].textContent = ur ? "گزشتہ 7 دن" : "Last 7 Days";
 root.querySelector(".popular-news-foot span").textContent = ur ? "تلاش میں نمایاں موضوعات کو معتبر نیوز پبلشرز سے جانچا جاتا ہے۔" : "Search-interest topics, checked against trusted news publishers.";
 root.querySelector(".popular-news-foot a").textContent = ur ? "گوگل ٹرینڈز دیکھیں ↗" : "Explore Google Trends ↗";
 buttons.forEach(button=>{const active=button.dataset.popularWindow===state.window;button.classList.toggle("active",active);button.setAttribute("aria-pressed",String(active));});
}
function message(s,k){status.textContent=s;status.dataset.kind=k||""}
function formatSnapshotDate(value,ur){
 if(!value)return "";
 const date=new Date(String(value)+"T00:00:00+05:00");
 return Number.isNaN(date.getTime())?"":date.toLocaleDateString(ur?"ur-PK":"en-PK",{dateStyle:"medium",timeZone:"Asia/Karachi"});
}
function renderPagination(data,ur){
 if(state.window!=="archive"||Number(data.total_pages||1)<=1){pagination.innerHTML="";pagination.hidden=true;return}
 const page=Number(data.page||1),totalPages=Number(data.total_pages||1),total=Number(data.total_stories||0);
 pagination.hidden=false;
 pagination.innerHTML='<button type="button" data-popular-page="previous" '+(page<=1?'disabled':'')+'>'+esc(ur?"پچھلا صفحہ":"Previous")+'</button><span>'+esc(ur?("صفحہ "+page+" از "+totalPages+" · کل "+total+" خبریں"):("Page "+page+" of "+totalPages+" · "+total.toLocaleString()+" stories"))+'</span><button type="button" data-popular-page="next" '+(page>=totalPages?'disabled':'')+'>'+esc(ur?"اگلا صفحہ":"Next")+'</button>';
}
function render(data){
 const rows=Array.isArray(data.stories)?data.stories:[],ur=state.lang==="ur";
 if(!rows.length){grid.innerHTML='<div class="popular-news-empty"><strong>'+(ur?"محفوظ شدہ تلاش کے رجحانات دستیاب نہیں":"No saved search-interest stories are available")+'</strong><p>'+(ur?"اس تاریخ کی حد میں کوئی محفوظ شدہ ریکارڈ نہیں ملا۔":"No saved records were found in this date range.")+'</p></div>';pagination.innerHTML="";pagination.hidden=true;message(ur?"محفوظ شدہ آرکائیو خالی ہے":"The saved archive is empty","muted");updated.textContent="";return}
 grid.innerHTML=rows.map((x,i)=>{
  const title=ur?x.title_ur:x.title_en,excerpt=ur?x.excerpt_ur:x.excerpt_en,country=Array.isArray(x.countries)?x.countries.map(v=>countryLabel(v,ur)).join(" · "):countryLabel(x.country,ur);
  const imageUrl=safeHttps(x.image_url),image=imageUrl?'<img src="'+esc(imageUrl)+'" alt="" loading="'+(i<2?"eager":"lazy")+'" decoding="async">':'<div class="popular-news-image-fallback"><span>PN</span></div>';
  const sourceUrl=safeHttps(x.source_url),source=sourceUrl?'<a class="popular-news-source" href="'+esc(sourceUrl)+'" target="_blank" rel="noopener noreferrer">'+esc(sourceLabel(x.source_name||"Read source",ur))+' ↗</a>':"";
  const days=Number(x.trend_count||1),snapshotDate=formatSnapshotDate(x.trend_date,ur);
  const label=state.window==="7d"?(ur?days+" دن ٹرینڈنگ":"Trending "+days+(days===1?" day":" days")):(ur?("محفوظ شدہ اسنیپ شاٹ · "+snapshotDate):("Snapshot · "+snapshotDate));
  return '<article class="popular-news-card" style="--card-order:'+i+'"><div class="popular-news-card-image">'+image+'<span class="popular-news-live"><i></i>'+label+'</span></div><div class="popular-news-card-body"><div class="popular-news-meta"><span class="popular-news-category">'+esc(categoryLabel(x.category||"Top News",ur))+'</span><span>'+esc(country)+'</span></div><h3>'+esc(title)+'</h3><p>'+esc(excerpt)+'</p><div class="popular-news-card-footer">'+source+'<span class="popular-news-arrow">↗</span></div></div></article>';
 }).join("");
 renderPagination(data,ur);
 const stamp=data.updated_at?new Date(data.updated_at).toLocaleString(ur?"ur-PK":"en-PK",{dateStyle:"medium",timeStyle:"short"}):"";
 const latestDate=formatSnapshotDate(data.date,ur),rangeStart=formatSnapshotDate(data.range_start,ur),rangeEnd=formatSnapshotDate(data.range_end,ur);
 if(state.window==="archive"){
  updated.textContent=(ur?"آرکائیو: ":"Archive: ")+rangeStart+" - "+rangeEnd+(latestDate?(ur?" · تازہ ترین محفوظ اسنیپ شاٹ: ":" · Latest saved snapshot: ")+latestDate:"")+(stamp?(ur?" · آخری اپ ڈیٹ: ":" · Last updated: ")+stamp:"");
  const missing=Array.isArray(data.missing_dates)?data.missing_dates:[];
  message(ur?("تمام محفوظ شدہ پرانے اسنیپ شاٹس دکھائے جا رہے ہیں۔ اس تاریخ کی حد میں "+missing.length+" دن کا ریکارڈ موجود نہیں۔"):("Showing all saved previous-day snapshots. "+missing.length+" dates in this range have no saved snapshot."),"ready");
 }else{
  updated.textContent=latestDate?(ur?"رجحان کی تاریخ: ":"Trend date: ")+latestDate+(stamp?(ur?" · محفوظ شدہ: ":" · Snapshot saved: ")+stamp:""):"";
  message(ur?"گزشتہ سات دن کے روزانہ کے رجحانات سے مرتب کردہ":"Aggregated from the last seven daily trend snapshots","ready");
 }
}
async function load(){
 const requestId=++requestSequence,requestedWindow=state.window,requestedPage=state.page;
 grid.setAttribute("aria-busy","true");
 message(state.lang==="ur"?"محفوظ شدہ تلاش کے رجحانات لوڈ ہو رہے ہیں...":"Loading saved search-interest snapshots…");
 const cacheKey="pnw_popular_news_"+requestedWindow+(requestedWindow==="archive"?"_"+requestedPage:"");
 try{
  const pageQuery=requestedWindow==="archive"?"&page="+encodeURIComponent(requestedPage):"";
  const r=await fetch("/api/news?popular=1&window="+encodeURIComponent(requestedWindow)+pageQuery,{cache:"no-store"});
  const d=await r.json().catch(()=>({}));
  if(!r.ok)throw Error(d.error||"Popular news unavailable.");
  if(requestId!==requestSequence)return;
  render(d);
  try{localStorage.setItem(cacheKey,JSON.stringify(d))}catch(error){}
 }catch(e){
  if(requestId!==requestSequence)return;
  let cached=null;
  try{cached=JSON.parse(localStorage.getItem(cacheKey)||"null")}catch(error){cached=null}
  if(isUsableCachedSnapshot(cached,requestedWindow)){
   render(cached);
   message(state.lang==="ur"?"محفوظ شدہ رجحان دکھایا جا رہا ہے":"Showing the saved search-interest snapshot","muted");
  }else{
   grid.innerHTML='<div class="popular-news-empty"><strong>'+esc(state.lang==="ur"?"رجحانات عارضی طور پر دستیاب نہیں":"Trends are temporarily unavailable")+'</strong><p>'+esc(state.lang==="ur"?"براہِ کرم دوبارہ کوشش کریں۔":"Please try again.")+'</p><button type="button" class="secondary" data-popular-retry>'+esc(state.lang==="ur"?"دوبارہ کوشش کریں":"Try again")+'</button></div>';
   pagination.innerHTML="";pagination.hidden=true;
   message(state.lang==="ur"?"کنکشن کا مسئلہ":"Connection issue","muted");
  }
 }finally{
  if(requestId===requestSequence)grid.setAttribute("aria-busy","false");
 }
}
buttons.forEach(b=>b.addEventListener("click",()=>{if(state.window===b.dataset.popularWindow)return;state.window=b.dataset.popularWindow;state.page=1;applyLabels();load()}));
pagination.addEventListener("click",event=>{const button=event.target.closest("[data-popular-page]");if(!button||button.disabled)return;state.page=Math.max(1,state.page+(button.dataset.popularPage==="next"?1:-1));load()});
root.addEventListener("click",event=>{if(event.target.closest("[data-popular-retry]"))load()});
new MutationObserver(()=>{const l=document.documentElement.lang||"en";if(l!==state.lang){state.lang=l;applyLabels();load()}}).observe(document.documentElement,{attributes:true,attributeFilter:["lang"]});applyLabels();window.addEventListener("online",load);const startLoad=()=>load();if("requestIdleCallback" in window)requestIdleCallback(startLoad,{timeout:1800});else setTimeout(startLoad,900);
})();