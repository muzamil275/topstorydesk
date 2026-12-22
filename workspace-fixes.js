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
s.onerror=()=>{s.remove();if(!window.__PNW_DATE_SEARCH_RETRY){window.__PNW_DATE_SEARCH_RETRY=true;setTimeout(()¶»§q«^