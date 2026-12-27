(() => {
"use strict";
const root=document.getElementById("popularNewsSection");if(!root)return;
const grid=document.getElementById("popularNewsGrid"),status=document.getElementById("popularNewsStatus"),updated=document.getElementById("popularNewsUpdated"),buttons=[...root.querySelectorAll("[data-popular-window]")];
const state={window:"24h",lang:document.documentElement.lang||"en"};
let requestSequence=0;
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const categoryUrdu={Pakistan:"پاکستان",World:"دنیا",Business:"کاروبار",Economy:"معیشت",Technology:"ٹیکنالوجی",Sports:"کھیل",Explainers:"وضاحتی خبریں","Fact Check":"حقائق کی جانچ","National Security":"قومی سلامتی",National:"قومی امور",International:"بین الاقوامی"};
const categoryLabel=(value,ur)=>ur?(categoryUrdu[value]||({"Punjab & Industry":"پنجاب اور صنعت","Environment":"ماحولیات","Education":"تعلیم","Energy & Economy":"توانائی اور معیشت","Energy & Investment":"توانائی اور سرمایہ کاری","Climate":"موسمیات","Diplomacy":"سفارت کاری","Public Safety":"عوامی تحفظ","Aviation":"ہوابازی","Competition":"مسابقت","5G Connectivity":"پانچویں نسل کی رابطہ کاری","Climate Explainer":"موسمیاتی وضاحت","Technology & Markets":"ٹیکنالوجی اور منڈیاں","Cricket":"کرکٹ","Top News":"اہم خبریں"}[value]||value||"")):(value||"");
const countryLabel=(value,ur)=>ur?({"Pakistan":"پاکستان","India":"بھارت"}[value]||value||""):(value||"");
const sourceLabel=(value,ur)=>ur?({"Dawn":"ڈان","The News":"دی نیوز","Reuters":"رائٹرز","Associated Press":"ایسوسی ایٹڈ پریس","Dunya News":"دنیا نیوز","HEC":"اعلیٰ تعلیمی کمیشن","GSMArena":"جی ایس ایم ایرینا","CareerIndia":"کیرئیر انڈیا","Investing.com India":"انویسٹنگ ڈاٹ کام بھارت","Google Trends":"گوگل کے مقبول تلاش کے رجحانات"}[value]||value||""):(value||"");
const safeHttps=value=>{try{const url=new URL(String(value||''));return url.protocol==='https:'&&!url.username&&!url.password?url.href:''}catch{return''}};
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
 root.querySelector(".popular-news-subtitle").textContent = ur ? "پاکستان اور بھارت میں گزشتہ روز کے محفوظ شدہ تلاش کے رجحانات۔" : "The previous day's saved search-interest snapshot for Pakistan and India.";
 root.querySelector(".popular-news-source-note").textContent = ur ? "تلاش کے رجحانات + معتبر خبروں سے تصدیق" : "Search interest + newsroom verification";
 buttons[0].textContent = ur ? "گزشتہ روز" : "Yesterday";
 buttons[1].textContent = ur ? "گزشتہ 7 دن" : "Last 7 Days";
 root.querySelector(".popular-news-foot span").textContent = ur ? "تلاش میں نمایاں موضوعات کو معتبر نیوز پبلشرز سے جانچا جاتا ہے۔" : "Search-interest topics, checked against trusted news publishers.";
 root.querySelector(".popular-news-foot a").textContent = ur ? "گوگل ٹرینڈز دیکھیں ↗" : "Explore Google Trends ↗";
 buttons.forEach(button=>{const active=button.dataset.popularWindow===state.window;button.classList.toggle("active",active);button.setAttribute("aria-pressed",String(active));});
}
function message(s,k){status.textContent=s;status.dataset.kind=k||""}
function render(data){
 const rows=(data.stories||[]).slice(0,10),ur=state.lang==="ur";
 if(!rows.length){grid.innerHTML='<div class="popular-news-empty"><strong>'+(ur?"گزشتہ روز کے تلاش رجحانات دستیاب نہیں":"Yesterday's search-interest snapshot is not available")+'</strong><p>'+(ur?"پاکستان اور بھارت کے گزشتہ روز کے محفوظ شدہ تلاش کے رجحانات تصدیق کے بعد یہاں دکھائے جائیں گے۔":"The saved previous-day search-interest snapshots for Pakistan and India will appear here when verified.")+'</p></div>';message(ur?"گزشتہ روز کا تصدیق شدہ ٹرینڈ اسنیپ شاٹ دستیاب نہیں":"No verified snapshot is available for yesterday","muted");updated.textContent="";return}
 grid.innerHTML=rows.map((x,i)=>{
  const title=ur?x.title_ur:x.title_en,excerpt=ur?x.excerpt_ur:x.excerpt_en,country=Array.isArray(x.countries)?x.countries.map(v=>countryLabel(v,ur)).join(" · "):countryLabel(x.country,ur);
  const imageUrl=safeHttps(x.image_url),image=imageUrl?'<img src="'+esc(imageUrl)+'" alt="" loading="'+(i<2?"eager":"lazy")+'" decoding="async">':'<div class="popular-news-image-fallback"><span>PN</span></div>';
  const sourceUrl=safeHttps(x.source_url),source=sourceUrl?'<a class="popular-news-source" href="'+esc(sourceUrl)+'" target="_blank" rel="noopener noreferrer">'+esc(sourceLabel(x.source_name||"Read source",ur))+' ↗</a>':"";
  const days=Number(x.trend_count||1);const label=state.window==="7d"?(ur?days+" دن ٹرینڈنگ":"Trending "+days+(days===1?" day":" days")):(ur?"گزشتہ روز کا رجحان":"Yesterday's trend");
  return '<article class="popular-news-card" style="--card-order:'+i+'"><div class="popular-news-card-image">'+image+'<span class="popular-news-live"><i></i>'+label+'</span></div><div class="popular-news-card-body"><div class="popular-news-meta"><span class="popular-news-category">'+esc(categoryLabel(x.category||"Top News",ur))+'</span><span>'+esc(country)+'</span></div><h3>'+esc(title)+'</h3><p>'+esc(excerpt)+'</p><div class="popular-news-card-footer">'+source+'<span class="popular-news-arrow">↗</span></div></div></article>';
 }).join("");
 const stamp=data.updated_at?new Date(data.updated_at).toLocaleString(ur?"ur-PK":"en-PK",{dateStyle:"medium",timeStyle:"short"}):"";
 const trendDate=data.date?new Date(data.date+"T00:00:00+05:00").toLocaleDateString(ur?"ur-PK":"en-PK",{dateStyle:"medium",timeZone:"Asia/Karachi"}):"";
 updated.textContent=trendDate?(ur?"رجحان کی تاریخ: ":"Trend date: ")+trendDate+(stamp?(ur?" · محفوظ شدہ: ":" · Snapshot saved: ")+stamp:""):"";
 message(state.window==="7d"?(ur?"گزشتہ سات دن کے روزانہ کے رجحانات سے مرتب کردہ":"Aggregated from the last seven daily trend snapshots"):(ur?"گزشتہ روز محفوظ کیے گئے تلاش کے رجحانات":"Yesterday's saved search-interest snapshot"),"ready");
}
async function load(){const requestId=++requestSequence,requestedWindow=state.window;grid.setAttribute("aria-busy","true");message(state.lang==="ur"?"گزشتہ روز کے تلاش رجحانات لوڈ ہو رہے ہیں...":"Loading yesterday's search-interest snapshot…");
 try{const r=await fetch("/api/news?popular=1&window="+encodeURIComponent(requestedWindow),{cache:"no-store"}),d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||"Popular news unavailable.");if(requestId!==requestSequence)return;render(d);try{localStorage.setItem("pnw_popular_news_"+requestedWindow,JSON.stringify(d))}catch(error){}}
 catch(e){if(requestId!==requestSequence)return;let cached=null;try{cached=JSON.parse(localStorage.getItem("pnw_popular_news_"+requestedWindow)||"null")}catch(error){cached=null}if(isUsableCachedSnapshot(cached,requestedWindow)){render(cached);message(state.lang==="ur"?"گزشتہ روز کا محفوظ شدہ رجحان دکھایا جا رہا ہے":"Showing yesterday's saved trend snapshot","muted")}else{grid.innerHTML='<div class="popular-news-empty"><strong>'+esc(state.lang==="ur"?"رجحانات عارضی طور پر دستیاب نہیں":"Trends are temporarily unavailable")+'</strong><p>'+esc(state.lang==="ur"?"براہِ کرم دوبارہ کوشش کریں۔":"Please try again.")+'</p><button type="button" class="secondary" data-popular-retry>'+esc(state.lang==="ur"?"دوبارہ کوشش کریں":"Try again")+'</button></div>';message(state.lang==="ur"?"کنکشن کا مسئلہ":"Connection issue","muted")}}
 finally{if(requestId===requestSequence)grid.setAttribute("aria-busy","false")}}
buttons.forEach(b=>b.addEventListener("click",()=>{if(state.window===b.dataset.popularWindow)return;state.window=b.dataset.popularWindow;applyLabels();load()}));
root.addEventListener("click",event=>{if(event.target.closest("[data-popular-retry]"))load()});
new MutationObserver(()=>{const l=document.documentElement.lang||"en";if(l!==state.lang){state.lang=l;applyLabels();load()}}).observe(document.documentElement,{attributes:true,attributeFilter:["lang"]});applyLabels();window.addEventListener("online",load);const startLoad=()=>load();if("requestIdleCallback" in window)requestIdleCallback(startLoad,{timeout:1800});else setTimeout(startLoad,900);
})();