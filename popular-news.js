(() => {
"use strict";
const root=document.getElementById("popularNewsSection");if(!root)return;
const grid=document.getElementById("popularNewsGrid"),status=document.getElementById("popularNewsStatus"),updated=document.getElementById("popularNewsUpdated"),buttons=[...root.querySelectorAll("[data-popular-window]")];
const state={window:"24h",loading:false,lang:document.documentElement.lang||"en"};
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function applyLabels() {
 const ur = state.lang === "ur";
 root.querySelector(".popular-news-kicker").textContent = ur ? "گوگل سرچ ٹرینڈز" : "SEARCH TRENDS";
 root.querySelector("#popularNewsHeading").textContent = ur ? "مقبول ترین خبریں" : "Most Popular News";
 root.querySelector(".popular-news-subtitle").textContent = ur ? "پاکستان اور بھارت میں سب سے زیادہ تلاش کی جانے والی خبریں۔" : "The stories people are searching for in Pakistan and India.";
 root.querySelector(".popular-news-source-note").textContent = ur ? "گوگل ٹرینڈز + معتبر خبروں سے تصدیق" : "Google Trends + newsroom verification";
 buttons[0].textContent = ur ? "گزشتہ 24 گھنٹے" : "Last 24 Hours";
 buttons[1].textContent = ur ? "گزشتہ 7 دن" : "Last 7 Days";
 root.querySelector(".popular-news-foot span").textContent = ur ? "گوگل سرچ ٹرینڈز کو معتبر نیوز پبلشرز سے جانچا جاتا ہے۔" : "Google Search trend signals, checked against trusted news publishers.";
 root.querySelector(".popular-news-foot a").textContent = ur ? "گوگل ٹرینڈز دیکھیں ↗" : "Explore Google Trends ↗";
}
function message(s,k){status.textContent=s;status.dataset.kind=k||""}
function render(data){
 const rows=(data.stories||[]).slice(0,5),ur=state.lang==="ur";
 if(!rows.length){grid.innerHTML='<div class="popular-news-empty"><strong>'+(ur?"ٹرینڈنگ خبریں جلد دستیاب ہوں گی":"Popular stories are being prepared")+'</strong><p>'+(ur?"پاکستان اور بھارت کے گوگل سرچ ٹرینڈز کی روزانہ تصدیق کے بعد یہاں دکھائی جائیں گی۔":"Verified Pakistan and India Google search trends will appear here after the daily update.")+'</p></div>';message(ur?"ابھی کوئی تازہ ٹرینڈ دستیاب نہیں":"No verified trend snapshot is available yet","muted");updated.textContent="";return}
 grid.innerHTML=rows.map((x,i)=>{
  const title=ur?x.title_ur:x.title_en,excerpt=ur?x.excerpt_ur:x.excerpt_en,countryNames={Pakistan:"پاکستان",India:"بھارت"},country=Array.isArray(x.countries)?x.countries.map(v=>ur?(countryNames[v]||v):v).join(" · "):(ur?(countryNames[x.country]||x.country||""):(x.country||""));
  const imageUrl=x.image_url||(x.id?"/api/news-image?type=popular&id="+encodeURIComponent(x.id):"");
  const image=imageUrl?'<img src="'+esc(imageUrl)+'" alt="'+esc(title)+'" width="640" height="360" loading="'+(i===0?"eager":"lazy")+'" fetchpriority="'+(i===0?"high":"auto")+'" decoding="async" onerror="this.onerror=null;this.src=\'https://images.unsplash.com/photo-1504711434969-e33886168f5c?auto=format&fit=crop&w=900&q=78\'">':'<div class="popular-news-image-fallback"><span>PN</span></div>';
  const categoryLabel=ur&&/^entertainment$/i.test(String(x.category||""))?"تفریح":(x.category||"Top News");const sourceName=ur?({"Google Trends":"گوگل ٹرینڈز","The News":"دی نیوز","Dawn":"ڈان","Associated Press":"ایسوسی ایٹڈ پریس","Pakistan Cricket Board":"پاکستان کرکٹ بورڈ"}[x.source_name]||x.source_name||"خبر کا ماخذ"): (x.source_name||"Read source");const isTrendsSource=/google\s*trends/i.test(String(x.source_name||""));const source=x.source_url&&!isTrendsSource?'<a class="popular-news-source" href="'+esc(x.source_url)+'" target="_blank" rel="noopener noreferrer">'+esc(sourceName)+' ↗</a>':"";
  const days=Number(x.trend_count||1);const label=state.window==="7d"?(ur?days+" دن ٹرینڈنگ":"Trending "+days+(days===1?" day":" days")):(ur?"گوگل سرچ ٹرینڈ":"Google Search Trend");
  return '<article class="popular-news-card" style="--card-order:'+i+'"><div class="popular-news-card-image">'+image+'<span class="popular-news-live"><i></i>'+label+'</span></div><div class="popular-news-card-body"><div class="popular-news-meta"><span class="popular-news-category">'+esc(categoryLabel)+'</span><span>'+esc(country)+'</span></div><h3>'+esc(title)+'</h3><p>'+esc(excerpt)+'</p>'+(source?'<div class="popular-news-card-footer">'+source+'</div>':'')+'</div></article>';
 }).join("");
 const stamp=data.updated_at?new Date(data.updated_at).toLocaleString(ur?"ur-PK":"en-PK",{dateStyle:"medium",timeStyle:"short"}):"";
 updated.textContent=stamp?(ur?"آخری اپ ڈیٹ: ":"Updated ")+stamp:"";
 message(state.window==="7d"?(ur?"گزشتہ سات دن کے روزانہ ٹرینڈز سے مرتب کردہ":"Aggregated from the last seven daily trend snapshots"):(ur?"تازہ ترین دستیاب روزانہ ٹرینڈز":"Latest daily Google Trends snapshot"),"ready");
}
async function load(){if(state.loading)return;state.loading=true;grid.setAttribute("aria-busy","true");message(state.lang==="ur"?"ٹرینڈنگ خبریں لوڈ ہو رہی ہیں...":"Loading verified trends…");
 try{const r=await fetch("/api/news?popular=1&window="+state.window,{cache:"no-store"}),d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||"Popular news unavailable.");render(d)}
 catch(e){const ur=state.lang==="ur";grid.innerHTML='<div class="popular-news-empty"><strong>'+(ur?"مقبول خبریں لوڈ نہیں ہو سکیں":"Popular news could not be loaded")+'</strong><p>'+esc(e.message)+'</p></div>';message(ur?"کنکشن کا مسئلہ":"Connection issue","error")}
 finally{state.loading=false;grid.setAttribute("aria-busy","false")}}
buttons.forEach(b=>b.addEventListener("click",()=>{if(state.window===b.dataset.popularWindow)return;state.window=b.dataset.popularWindow;buttons.forEach(x=>{const active=x===b;x.classList.toggle("active",active);x.setAttribute("aria-pressed",String(active))});load()}));
new MutationObserver(()=>{const l=document.documentElement.lang||"en";if(l!==state.lang){state.lang=l;applyLabels();load()}}).observe(document.documentElement,{attributes:true,attributeFilter:["lang"]});applyLabels();load();
})();