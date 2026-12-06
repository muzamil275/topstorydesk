const { json, supabaseFetch, dbJson } = require('../lib/api');

function esc(value) {
  return String(value ?? '').replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
}
function hash(text) {
  let h = 0;
  for (let i = 0; i < text.length; i += 1) h = ((h << 5) - h + text.charCodeAt(i)) | 0;
  return Math.abs(h);
}
function sceneFor(text) {
  const t = text.toLowerCase();
  if (/youth card|youth empowerment|digital bank|digital banking|bank account|visa debit|scholarship|internship|job placement|نوجوان|یوتھ کارڈ/.test(t)) return 'youth';
  if (/hec|hat|usat|education|school|teacher|exam|university|student|تعلیم|اساتذہ|امتحان|یونیورسٹی/.test(t)) return 'education';
  if (/missile|fatah-?3|cruise missile|supersonic/.test(t)) return 'security';
  if (/climate observatory|climate|smog|air quality|environment|موسمیاتی|سموگ/.test(t)) return 'weather';
  if (/court|supreme court|judiciary|inheritance|legal|عدالت|سپریم کورٹ|قانونی/.test(t)) return 'civic';
  if (/microsoft|outlook|teams outage|global outage|software outage/.test(t)) return 'technology';
  if (/water supply|water and sanitation|sanitation|hydropower|dam|cricket stadium|development project|infrastructure|پانی|صفائی|ڈیم/.test(t)) return 'infrastructure';
  if (/road accident|van plunges|vehicle crash|passenger van|traffic accident/.test(t)) return 'infrastructure';
  if (/inflation|sbp|monetary policy|interest rate|small business|sme|business facilitation|entrepreneur/.test(t)) return 'finance';
  if (/e-passport|passport|پاسپورٹ/.test(t)) return 'passport';
  if (/imf|budget|economy|remittance|psx|stock|finance|profit|forecast|dollar|billion|rs\b/.test(t)) return 'finance';
  if (/tractor|farmer|wheat|agriculture|sugar|kissan|زراعت|گندم|کسان|ٹریکٹر|چینی/.test(t)) return 'agriculture';
  if (/rain|flood|monsoon|weather|ndma|بارش|سیلاب|مون سون|موسم/.test(t)) return 'weather';
  if (/polio|health|medical|hospital|vaccin|health worker|پولیو|صحت|ویکس/.test(t)) return 'health';
  if (/football|soccer|manchester united|man united|barcelona|premier league|champions league|uefa|coventry|کوونٹری|مانچسٹر یونائیٹڈ|بارسلونا|فٹ بال/.test(t)) return 'football';
  if (/cricket|test match|hockey|kabaddi|squash|us open|tennis|alcaraz|zverev|player|sports|کھیل|کرکٹ|ہاکی/.test(t)) return 'sports';
  if (/(?:\\bai\\b|artificial intelligence|openai|gpt|cyberattack|cybersecurity|technology|\\btech\\b|گوگل|مصنوعی ذہانت|ٹیکنالوجی)/.test(t)) return 'technology';
  if (/airport|flight|airline|drone|aviation|ایئرپورٹ|پرواز|ڈرون/.test(t)) return 'aviation';
  if (/ship|shipping|hormuz|naval|vessel|maritime|port|جہاز|آبنائے|بندرگاہ/.test(t)) return 'shipping';
  if (/oil|petrol|diesel|fuel|energy|lng|refinery|pipeline|nepra|electricity|توانائی|پٹرول|ڈیزل|بجلی|ریفائنری/.test(t)) return 'energy';
  if (/diplomacy|diplomatic|unga|united nations|foreign|sco|mecca pact|saudi|iran|india|china|russia|ukraine|sanction|معاہدہ|سفارت|اقوام متحدہ|ایران|سعودی|بھارت|چین/.test(t)) return 'diplomacy';
  if (/section 144|protest|march|rally|pti|arrest|police|rangers|politics|political|اسلام آباد مارچ|احتجاج|گرفتار|پولیس|سیکشن 144/.test(t)) return 'civic';
  if (/terror|militant|attack|security|army|ispr|insurgent|compound|balochistan|hangu|kohat|waziristan|دہشت|حملہ|سکیورٹی|فوج|بلوچستان/.test(t)) return 'security';
  if (/bridge|road|transport|city|lahore|karachi|islamabad|turbat|gwadar|bridge|پُل|سڑک|شہر/.test(t)) return 'infrastructure';
  return 'news';
}
function wrapTitle(title, max = 34) {
  const words = String(title || '').split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line ? line + ' ' + word : word;
    if (next.length > max && line) { lines.push(line); line = word; } else line = next;
    if (lines.length === 2) break;
  }
  if (line && lines.length < 3) lines.push(line);
  if (words.join(' ').length > lines.join(' ').length) lines[lines.length - 1] = lines[lines.length - 1].slice(0, max - 1) + '…';
  return lines;
}
function icon(scene, accent) {
  const stroke = '#f7fafc', muted = '#b8c6d9';
  const sw = 7;
  const common = `fill="none" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"`;
  const a = `fill="${accent}"`;
  switch(scene) {
    case 'football': return `<rect x="145" y="150" width="470" height="390" rx="26" fill="#176b48" opacity=".92"/><path d="M380 150v390M145 345h470M145 250h75v190h-75M615 250h-75v190h75" ${common} stroke="${muted}"/><circle cx="380" cy="345" r="68" ${common} stroke="${muted}"/><circle cx="380" cy="345" r="28" fill="${accent}"/><path d="M380 317l24 17-9 29h-30l-9-29z" fill="#f7fafc"/>`;
    case 'passport': return `<rect x="230" y="105" width="300" height="390" rx="24" fill="${accent}" opacity=".95"/><rect x="255" y="135" width="250" height="330" rx="16" fill="#0b1020" opacity=".75"/><circle cx="380" cy="242" r="54" ${common}/><path d="M300 390h160" ${common}/><path d="M310 300h140" ${common}/><path d="M330 345h100" ${common}/>`;
    case 'finance': return `<rect x="190" y="355" width="70" height="115" rx="8" ${a}/><rect x="290" y="295" width="70" height="175" rx="8" ${a}/><rect x="390" y="225" width="70" height="245" rx="8" ${a}/><path d="M180 215l95 55 95-90 110 55" ${common}/><path d="M480 235l8-52-52 8" ${common}/><circle cx="225" cy="145" r="34" fill="#f2c94c"/><path d="M225 124v42m-16-11h24c14 0 18 20 0 20h-18c-18 0-14 21 0 21h28" ${common} stroke="${muted}"/>`;
    case 'agriculture': return `<path d="M120 430 Q360 275 600 430 V520 H120Z" fill="${accent}" opacity=".7"/><path d="M175 425 Q360 315 545 425" ${common} stroke="${muted}"/><rect x="235" y="285" width="185" height="105" rx="22" fill="${accent}"/><rect x="390" y="330" width="105" height="60" rx="15" fill="${accent}"/><circle cx="275" cy="408" r="42" ${a}/><circle cx="450" cy="408" r="32" ${a}/><path d="M455 390h90l35 70" ${common}/><path d="M510 460h55" ${common}/>`;
    case 'weather': return `<path d="M175 280c0-58 46-104 104-104 47 0 88 31 100 74 9-5 20-8 31-8 39 0 70 31 70 70 0 3 0 7-1 10H205c-17-8-30-24-30-42z" fill="${accent}" opacity=".9"/><path d="M255 355l-15 82m75-82l-15 82m75-82l-15 82m75-82l-15 82" ${common} stroke="${muted}"/><path d="M155 465h390" ${common}/>`;
    case 'youth': return `<rect x="235" y="180" width="290" height="190" rx="28" fill="${accent}" opacity=".92"/><rect x="275" y="220" width="210" height="110" rx="16" fill="#0b1020"/><circle cx="380" cy="275" r="28" fill="none" stroke="#f7fafc" stroke-width="7"/><path d="M380 252v46m-23-23h46" ${common}/><circle cx="235" cy="430" r="32" fill="${accent}"/><circle cx="380" cy="430" r="32" fill="${accent}"/><circle cx="525" cy="430" r="32" fill="${accent}"/><path d="M190 500c0-35 22-55 45-55s45 20 45 55m55 0c0-35 22-55 45-55s45 20 45 55m55 0c0-35 22-55 45-55s45 20 45 55" ${common} stroke="${muted}"/>`;
    case 'education': return `<path d="M160 240l220-85 220 85-220 85z" fill="${accent}"/><path d="M230 285v130c90 55 210 55 300 0V285" ${common}/><path d="M380 325v150m-150-60h300" ${common} stroke="${muted}"/><path d="M555 255v145" ${common}/><circle cx="555" cy="425" r="18" fill="${accent}"/>`;
    case 'health': return `<rect x="215" y="155" width="330" height="330" rx="38" fill="${accent}" opacity=".88"/><path d="M380 220v200M280 320h200" ${common}/><circle cx="380" cy="320" r="118" fill="none" stroke="${muted}" stroke-width="5"/><path d="M245 455h270" ${common}/>`;
    case 'sports': return `<rect x="165" y="165" width="430" height="290" rx="26" fill="${accent}" opacity=".65"/><circle cx="470" cy="270" r="38" fill="#fff"/><path d="M210 390h340" ${common}/><path d="M240 390V250h12m236 140V250h-12" ${common} stroke="${muted}"/><circle cx="380" cy="330" r="34" fill="none" stroke="#fff" stroke-width="7"/>`;
    case 'technology': return `<rect x="195" y="140" width="370" height="300" rx="28" fill="${accent}" opacity=".9"/><rect x="235" y="180" width="290" height="220" rx="16" fill="#0b1020"/><path d="M280 285h55l28-55 45 100 30-55h45" ${common}/><path d="M265 475h230" ${common}/><path d="M225 195h-55m55 55h-55m55 55h-55m390-110h55m-55 55h55m-55 55h55" ${common} stroke="${muted}"/>`;
    case 'aviation': return `<path d="M160 340l185-40 200-95c28-13 51 21 27 40l-173 111 65 77c10 12-3 29-18 23l-115-47-78 53c-15 10-33-5-26-21l32-72-117-10c-20-2-21-28-2-32z" fill="${accent}"/><circle cx="520" cy="260" r="12" fill="#fff"/>`;
    case 'shipping': return `<path d="M145 340h470l-44 112H190z" fill="${accent}" opacity=".9"/><path d="M205 340V230h290v110" ${common}/><path d="M260 230v-60h180v60" ${common}/><path d="M120 470c55 28 110 28 165 0 55 28 110 28 165 0 55 28 110 28 165 0" ${common} stroke="${muted}"/>`;
    case 'energy': return `<rect x="205" y="180" width="165" height="250" rx="26" fill="${accent}"/><rect x="390" y="180" width="165" height="250" rx="26" fill="#2a3550"/><path d="M288 225v70m-38-35h76m123-35v70m-38-35h76" ${common}/><path d="M205 455h350" ${common}/>`;
    case 'diplomacy': return `<circle cx="380" cy="305" r="140" fill="${accent}" opacity=".85"/><path d="M240 305h280M380 165v280" ${common}/><path d="M315 178c-34 39-52 80-52 127s18 88 52 127m130-254c34 39 52 80 52 127s-18 88-52 127" ${common} stroke="${muted}"/><path d="M185 500h390" ${common}/>`;
    case 'civic': return `<circle cx="275" cy="255" r="34" fill="${accent}"/><circle cx="390" cy="225" r="34" fill="${accent}"/><circle cx="500" cy="255" r="34" fill="${accent}"/><path d="M225 425l50-105 50 105m15-25l50-105 50 105m-15 25l50-105 50 105" fill="none" stroke="${accent}" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"/><rect x="300" y="350" width="160" height="65" rx="10" fill="#0b1020" stroke="${muted}" stroke-width="5"/>`;
    case 'security': return `<path d="M380 145l150 60v120c0 105-63 167-150 205-87-38-150-100-150-205V205z" fill="${accent}" opacity=".9"/><path d="M315 320l42 42 88-96" ${common}/><path d="M185 490h390" ${common} stroke="${muted}"/>`;
    case 'infrastructure': return `<path d="M135 390h490" ${common}/><path d="M180 390c80-150 150-150 200 0m0 0c50-150 120-150 200 0" fill="none" stroke="${accent}" stroke-width="22"/><rect x="120" y="425" width="520" height="35" rx="10" fill="${muted}" opacity=".75"/>`;
    default: return `<rect x="175" y="155" width="410" height="300" rx="28" fill="${accent}" opacity=".85"/><path d="M235 235h290m-290 70h220m-220 70h170" ${common}/>`;
  }
}
function makeSvg(row) {
  const seed = hash(String(row.id) + row.title_en);
  const accents = ['#22c55e','#38bdf8','#f59e0b','#a78bfa','#fb7185'];
  const accent = accents[seed % accents.length];
  const scene = sceneFor(`${row.title_en} ${row.category}`);
  const lines = wrapTitle(row.title_en, 38);
  const titleSvg = lines.map((line, i) => `<text x="58" y="${610 + i * 31}" font-size="24" font-weight="700" fill="#f8fafc">${esc(line)}</text>`).join('');
  const date = esc(row.published_on || row.trend_date || '');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 760" role="img" aria-label="${esc(row.title_en)}">
<defs><linearGradient id="g" x1="0" x2="1" y1="0" y2="1"><stop offset="0%" stop-color="#0a1020"/><stop offset="100%" stop-color="#18243a"/></linearGradient><filter id="s"><feDropShadow dx="0" dy="12" stdDeviation="18" flood-opacity=".25"/></filter></defs>
<rect width="760" height="760" rx="34" fill="url(#g)"/>
<circle cx="660" cy="100" r="90" fill="${accent}" opacity=".12"/><circle cx="80" cy="640" r="110" fill="${accent}" opacity=".08"/>
<rect x="38" y="38" width="684" height="26" rx="13" fill="${accent}" opacity=".9"/>
<g filter="url(#s)" stroke="#f7fafc">${icon(scene, accent)}</g>
<rect x="45" y="575" width="670" height="130" rx="24" fill="#050812" opacity=".9"/>
<text x="58" y="598" font-size="15" font-weight="700" letter-spacing="2" fill="${accent}">TOPSTORYDESK • ${esc(String(row.category || 'NEWS').toUpperCase())}</text>
${titleSvg}
<text x="58" y="697" font-size="13" fill="#9fb0c7">${date} • Story ${esc(row.daily_rank)}</text>
</svg>`;
}
const IMAGE_SOURCE_HOSTS = [
  'dawn.com', 'bbc.com', 'bbc.co.uk', 'aljazeera.com', 'reuters.com',
  'apnews.com', 'geo.tv', 'thenews.com.pk', 'tribune.com.pk', 'nation.com.pk',
  'businessday.co.za', 'indiatoday.in', 'skysports.com', 'acmilan.com',
  'bjk.com.tr', 'aajtak.in', 'epaper.dawn.com', 'socialtrends.app',
  'dunyanews.tv', 'cricbuzz.com', 'pcb.com.pk', 'imd.gov.in',
  'profit.pakistantoday.com.pk', 'abcnews.com', 'cricket.com.au',
  'ibjarates.com', 'grammy.com', 'federalreserve.gov', 'uefa.com'
];
function allowedSourceHost(host) {
  const value = String(host || '').toLowerCase();
  return IMAGE_SOURCE_HOSTS.some(domain => value === domain || value.endsWith('.' + domain));
}
async function fetchPublisherImage(sourceUrl) {
  let current;
  try {
    current = new URL(sourceUrl);
    if (current.protocol !== 'https:' || !allowedSourceHost(current.hostname)) return '';
  } catch { return ''; }
  try {
    for (let hop = 0; hop < 3; hop += 1) {
      const response = await fetch(current.href, {
        redirect: 'manual',
        headers: { 'User-Agent': 'TopStoryDeskImageResolver/1.0 (+https://topstorydesk.tech)', 'Accept': 'text/html,application/xhtml+xml' },
        signal: AbortSignal.timeout(900)
      });
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get('location');
        if (!location) return '';
        const next = new URL(location, current);
        if (next.protocol !== 'https:' || !allowedSourceHost(next.hostname)) return '';
        current = next;
        continue;
      }
      if (!response.ok || !/text\/html|application\/xhtml\+xml/i.test(response.headers.get('content-type') || '')) return '';
      const html = await response.text();
      const metas = html.slice(0, 350000).match(/<meta\b[^>]*>/gi) || [];
      for (const meta of metas) {
        const property = (meta.match(/\b(?:property|name)\s*=\s*["']([^"']+)["']/i) || [])[1] || '';
        if (!/^og:image$|^twitter:image$/i.test(property)) continue;
        const raw = (meta.match(/\bcontent\s*=\s*["']([^"']+)["']/i) || [])[1] || '';
        const decoded = raw.replace(/&amp;/g, '&').replace(/&#x2F;/gi, '/');
        const image = new URL(decoded, current);
        if (image.protocol === 'https:' && !/\.svg(?:[?#]|$)/i.test(image.href)) return image.href;
      }
      return '';
    }
  } catch { return ''; }
  return '';
}
const FALLBACK_IMAGES = {
  sports: 'https://images.unsplash.com/photo-1531415074968-036ba1b575da?auto=format&fit=crop&w=1200&q=82',
  technology: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1200&q=82',
  finance: 'https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?auto=format&fit=crop&w=1200&q=82',
  weather: 'https://images.unsplash.com/photo-1547683905-f686c993aae5?auto=format&fit=crop&w=1200&q=82',
  agriculture: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1200&q=82',
  education: 'https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=1200&q=82',
  health: 'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=1200&q=82',
  energy: 'https://images.unsplash.com/photo-1473341304170-971dccb5ac1e?auto=format&fit=crop&w=1200&q=82',
  diplomacy: 'https://images.unsplash.com/photo-1529107386315-e1a2ed48a620?auto=format&fit=crop&w=1200&q=82',
  civic: 'https://images.unsplash.com/photo-1529107386315-e1a2ed48a620?auto=format&fit=crop&w=1200&q=82',
  security: 'https://images.unsplash.com/photo-1453873531674-2151bcd01707?auto=format&fit=crop&w=1200&q=82',
  infrastructure: 'https://images.unsplash.com/photo-1530789253388-582c481c54b0?auto=format&fit=crop&w=1200&q=82',
  aviation: 'https://images.unsplash.com/photo-1436491865332-7a61a109cc05?auto=format&fit=crop&w=1200&q=82',
  shipping: 'https://images.unsplash.com/photo-1524522173746-f628baad3644?auto=format&fit=crop&w=1200&q=82',
  youth: 'https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=1200&q=82',
  passport: 'https://images.unsplash.com/photo-1529107386315-e1a2ed48a620?auto=format&fit=crop&w=1200&q=82',
  news: 'https://images.unsplash.com/photo-1504711434969-e33886168f5c?auto=format&fit=crop&w=1200&q=82'
};
function fallbackImage(row) {
  const scene = sceneFor(`${row.title_en || ''} ${row.category || ''}`);
  return FALLBACK_IMAGES[scene] || FALLBACK_IMAGES.news;
}
module.exports = async (req, res) => {
  if (req.method !== 'GET') return json(res, { error: 'Method not allowed.' }, 405);
  const id = String(req.query?.id || '');
  if (!/^\d+$/.test(id)) return json(res, { error: 'Invalid story id.' }, 400);
  try {
    const popular = String(req.query?.type || '') === 'popular';
    const table = popular ? 'popular_news' : 'news_posts';
    const fields = popular
      ? 'id,title_en,category,daily_rank,trend_date,source_url'
      : 'id,title_en,category,daily_rank,published_on,source_url';
    const r = await supabaseFetch(table + '?id=eq.' + encodeURIComponent(id) +
      '&is_published=eq.true&select=' + fields + '&limit=1');
    const rows = await dbJson(r);
    if (!r.ok || !Array.isArray(rows) || !rows[0]) return json(res, { error: 'Story not found.' }, 404);
    const row = rows[0];
    const publisherImage = row.source_url ? await fetchPublisherImage(row.source_url) : '';
    if (publisherImage) {
      res.statusCode = 302;
      res.setHeader('Location', publisherImage);
      res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      return res.end();
    }
    res.statusCode = 302;
    res.setHeader('Location', fallbackImage(row));
    res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.end();
  } catch (error) {
    return json(res, { error: error.message || 'Image generation failed.' }, 500);
  }
};