export default async function handler(_request, context) {
  const secret = Netlify.env.get('DAILY_NEWS_TRIGGER_SECRET');
  if (!secret) return new Response('Daily news scheduler is not configured', { status: 503 });
  const siteUrl = (context && context.site && context.site.url) || Netlify.env.get('URL') || 'https://topstorydesk.tech';
  const workerUrl = new URL('/.netlify/functions/daily-news-worker', siteUrl);
  if (workerUrl.protocol !== 'https:') return new Response('Invalid worker URL', { status: 500 });
  const response = await fetch(workerUrl, {
    method: 'POST', headers: { 'Authorization': 'Bearer ' + secret, 'Content-Type': 'application/json' },
    body: JSON.stringify({ trigger: 'scheduled' }), signal: AbortSignal.timeout(9000)
  });
  if (response.status !== 202 && !response.ok) return new Response('Daily news worker could not be queued', { status: 502 });
  console.log('[daily-news-cron] Worker queued');
  return new Response('Daily news worker queued', { status: 202 });
}
export const config = { schedule: '0 14 * * *' };
