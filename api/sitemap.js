const { supabaseFetch, dbJson } = require('../lib/api');
const SITE='https://topstorydesk.tech';
const esc=v=>String(v??'').replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&apos;','"':'&quot;'}[c]));
module.exports=async(req,res)=>{
 if(req.method!=='GET'){res.statusCode=405;res.setHeader('Content-Type','text/plain; charset=utf-8');return res.end('Method not allowed.');}
 try{
  const r=await supabaseFetch('news_posts?is_published=eq.true&select=id,published_on,updated_at&order=published_on.desc,daily_rank.asc&limit=1000');
  const rows=await dbJson(r);
  if(!r.ok||!Array.isArray(rows)){res.statusCode=503;res.setHeader('Content-Type','application/xml; charset=utf-8');return res.end('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>');}
  const urls=[],add=(loc,lastmod,alt='')=>urls.push(`<url><loc>${esc(loc)}</loc>${lastmod?`<lastmod>${esc(String(lastmod).slice(0,10))}</lastmod>`:''}${alt}</url>`);
  add(SITE+'/',new Date().toISOString());add(SITE+'/about','2026-12-05');
  for(const row of rows){const id=String(row.id||'');if(!/^\\d+$/.test(id))continue;const en=SITE+`/story/${id}`,ur=SITE+`/ur/story/${id}`,last=row.updated_at||row.published_on;const alt=`<xhtml:link rel="alternate" hreflang="en-PK" href="${esc(en)}"/><xhtml:link rel="alternate" hreflang="ur-PK" href="${esc(ur)}"/><xhtml:link rel="alternate" hreflang="x-default" href="${esc(en)}"/>`;add(en,last,alt);add(ur,last,alt);}
  const xml=`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>`;
  res.statusCode=200;res.setHeader('Content-Type','application/xml; charset=utf-8');res.setHeader('Cache-Control','public, max-age=300, s-maxage=3600, stale-while-revalidate=86400');return res.end(xml);
 }catch{res.statusCode=503;res.setHeader('Content-Type','application/xml; charset=utf-8');return res.end('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>');}
};
