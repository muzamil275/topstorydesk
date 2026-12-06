import runWorker from './daily-news-worker.mjs';

export default async function handler(request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== 'Bearer ' + secret) {
    return new Response('Unauthorized', { status: 401 });
  }
  const workerSecret = process.env.DAILY_NEWS_TRIGGER_SECRET;
  if (!workerSecret) return new Response('Daily news worker is not configured', { status: 503 });
  const internalRequest = new Request('https://topstorydesk.tech/api/daily-news-worker', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + workerSecret, 'content-type': 'application/json' },
    body: JSON.stringify({ trigger: 'scheduled' })
  });
  return runWorker(internalRequest);
}

export const config = { maxDuration: 60 };
