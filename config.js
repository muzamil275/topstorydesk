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
  const pageUrl = new URL(window.location.href);
  const apiUrl = new URL(apiBase, pageUrl);
  const originalUrl = input instanceof Request ? input.url : String(input);
  const parsedUrl = new URL(originalUrl, pageUrl);
  const legacyApiPath = parsedUrl.origin === pageUrl.origin &&
    (parsedUrl.pathname === '/api' || parsedUrl.pathname.startsWith('/api/'));
  const apiBasePath = apiUrl.pathname.replace(/\/+$/, '');
  const edgeApiRequest = /^https?:$/.test(apiUrl.protocol) && parsedUrl.origin === apiUrl.origin &&
    (parsedUrl.pathname === apiBasePath || parsedUrl.pathname.startsWith(`${apiBasePath}/`));
  if ((!legacyApiPath && !edgeApiRequest) || !/^https?:$/.test(apiUrl.protocol)) {
    return pnwNativeFetch(input, init);
  }
  const requestUrl = legacyApiPath
    ? new URL(`${apiBasePath}${parsedUrl.pathname.slice(4)}${parsedUrl.search}${parsedUrl.hash}`, apiUrl.origin).href
    : parsedUrl.href;
  const headers = new Headers(input instanceof Request ? input.headers : undefined);
  new Headers(init.headers).forEach((value, key) => headers.set(key, value));
  if (config.SUPABASE_PUBLISHABLE_KEY) headers.set('apikey', config.SUPABASE_PUBLISHABLE_KEY);
  const requestInit = { ...init, headers };
  const request = input instanceof Request
    ? new Request(input, requestInit)
    : new Request(requestUrl, requestInit);
  return pnwNativeFetch(request.url === requestUrl ? request : new Request(requestUrl, request));
};
