const { supabaseFetch, dbJson } = require('../lib/api');
const SITE='https://topstorydesk.tech';
const esc=v=>String(v??'').replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
function send(res,body,status=200){res.statusCode=status;res.setHeader('Content-Type','text/html; charset=utf-8');res.setHeader('Cache-Control','public, max-age=60, s-maxage=300, stale-while-revalidate=86400');return res.end(body);}
module.exports=async(req,res)=>{
 if(req.method!=='GET')return send(res,'Method not allowed.',405);
 const id=String(req.query?.id||'');if(!/^\d+$/.test(id))return send(res,'Story not found.',404);
 const lang=req.query?.lang==='ur'?'ur':'en';
 try{
  const r=await supabaseFetch(`news_posts?id=eq.${encodeURIComponent(id)}&is_published=eq.true&select=id,category,title_en,title_ur,excerpt_en,excerpt_ur,image_url,source_name,source_url,published_on,updated_at&limit=1`);
  const rows=await dbJson(r);if(!r.ok)return send(res,'News is temporarily unavailable.',503);
  const p=Array.isArray(rows)?rows[0]:null;if(!p)return send(res,'Story not found.',404);
  const title=String((lang==='ur'?p.title_ur:p.title_en)||p.title_en||'TopStoryDesk News');
  const description=String((lang==='ur'?p.excerpt_ur:p.excerpt_en)||p.excerpt_en||title);
  const en=SITE+`/story/${id}`,ur=SITE+`/ur/story/${id}`,canonical=lang==='ur'?ur:en;
  const image = /^https:\/\//i.test(String(p.image_url || '')) ? String(p.image_url) : SITE + '/api/news-image?id=' + encodeURIComponent(id);
  const sourceUrl=/^https?:\/\//i.test(String(p.source_url||''))?String(p.source_url):'';
  const published=p.published_on||p.updated_at||new Date().toISOString(),modified=p.updated_at||published;
  const schema={'@context':'https://schema.org','@type':'NewsArticle',headline:title,description,image:[image],datePublished:published,dateModified:modified,articleSection:p.category||'News',inLanguage:lang==='ur'?'ur-PK':'en-PK',isAccessibleForFree:true,author:{'@type':'Organization',name:'TopStoryDesk Editorial Desk'},publisher:{'@type':'Organization',name:'TopStoryDesk',url:SITE+'/',logo:{'@type':'ImageObject',url:SITE+'/logo.svg'}},mainEntityOfPage:{'@type':'WebPage','@id':canonical}};
  const ld=JSON.stringify(schema).replace(/</g,'\\u003c');
  const source=sourceUrl?`<p><a href="${esc(sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(p.source_name||'Read original source')}</a></p>`:'';
  const rtl=lang==='ur';
  return send(res,`<!doctype html><html lang="${rtl?'ur-PK':'en-PK'}" dir="${rtl?'rtl':'ltr'}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} | TopStoryDesk</title><meta name="description" content="${esc(description.slice(0,300))}">
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">
<link rel="canonical" href="${esc(canonical)}"><link rel="alternate" hreflang="en-PK" href="${esc(en)}"><link rel="alternate" hreflang="ur-PK" href="${esc(ur)}"><link rel="alternate" hreflang="x-default" href="${esc(en)}">
<meta property="og:type" content="article"><meta property="og:site_name" content="TopStoryDesk"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description.slice(0,300))}"><meta property="og:url" content="${esc(canonical)}"><meta property="og:image" content="${esc(image)}">
<meta property="article:published_time" content="${esc(published)}"><meta property="article:modified_time" content="${esc(modified)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(description.slice(0,200))}"><meta name="twitter:image" content="${esc(image)}">
<script type="application/ld+json">${ld}</script><style>*{box-sizing:border-box}body{margin:0;background:#f7f7f5;color:#171717;font:17px/1.75 Georgia,"Times New Roman",serif}main{width:min(860px,calc(100% - 36px));margin:0 auto;padding:34px 0 80px}.brand{font:700 18px Arial,sans-serif;letter-spacing:.04em;color:#111;text-decoration:none}article{margin-top:42px}.kicker{font:700 12px Arial,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#9a6a10}h1{font:600 clamp(2rem,6vw,3.7rem)/1.12 Georgia,serif;letter-spacing:-.035em;margin:14px 0 18px}.meta{font:14px Arial,sans-serif;color:#666;margin-bottom:24px}img{display:block;width:100%;height:auto;aspect-ratio:1/1;object-fit:cover;border-radius:14px;background:#172033}.excerpt{font-size:1.22rem;line-height:1.65;margin:24px 0}a{color:#81570c}footer{margin-top:40px;padding-top:22px;border-top:1px solid #ddd;font:14px Arial,sans-serif}@media(prefers-color-scheme:dark){body{background:#101318;color:#f1f1ef}.brand{color:#f1f1ef}.meta{color:#b2b6be}footer{border-color:#343a44}}</style></head><body><main><a class="brand" href="${SITE}/">TOPSTORYDESK</a><article><div class="kicker">${esc(rtl?'TopStoryDesk خبر':'TopStoryDesk News')} · ${esc(p.category||'News')}</div><h1>${esc(title)}</h1><div class="meta">${esc(published)} · TopStoryDesk Editorial Desk</div><img src="${esc(image)}" alt="${esc(title)}" width="760" height="760"><p class="excerpt">${esc(description)}</p>${source}</article><footer><a href="${SITE}/">${esc(rtl?'مزید خبریں':'More news')}</a> · <a href="${SITE}/about">About &amp; Editorial Policy</a></footer></main></body></html>`);
 }catch{return send(res,'News is temporarily unavailable.',503);}
};
