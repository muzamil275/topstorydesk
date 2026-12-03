window.PNW_CONFIG = {
  API_URL: '/api',
  SUPABASE_URL: 'https://mqxoegglwznspxsjydjo.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_5zNYDsB3-esKhjLhewBCBA_z1pnkWHn',
  OWNER_EMAIL: 'muzamil.275pk@gmail.com',
  PREMIUM_PRICE: 500,
  PAYMENT_EASYPAISA: '+92 342 5078246',
  PAYMENT_UBL: 'PK91UNIL0109000315081244'
};

const pnwNativeFetch = window.fetch.bind(window);
window.fetch = (input, init = {}) => {
  const config = window.PNW_CONFIG || {};
  const apiBase = String(config.API_URL || '/api').replace(/\/+$/, '');
  const originalUrl = input instanceof Request ? input.url : String(input);
  const legacyApiPath = /^\/api(?=\/|[?#]|$)/.test(originalUrl);
  const requestUrl = legacyApiPath ? `${apiBase}${originalUrl.slice(4)}` : originalUrl;
  const edgeApiRequest = /^https?:\/\//.test(apiBase) && requestUrl.startsWith(apiBase);
  if (!edgeApiRequest) return pnwNativeFetch(legacyApiPath ? requestUrl : input, init);
  const headers = new Headers(input instanceof Request ? input.headers : undefined);
  new Headers(init.headers).forEach((value, key) => headers.set(key, value));
  headers.set('apikey', config.SUPABASE_PUBLISHABLE_KEY);
  const requestInit = input instanceof Request
    ? { method: input.method, headers: input.headers, body: ['GET', 'HEAD'].includes(input.method) ? undefined : input.body, signal: input.signal, ...init, headers }
    : { ...init, headers };
  return pnwNativeFetch(requestUrl, requestInit);
};
