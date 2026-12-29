// Host-neutral routing adapter. No credentials or remote mutations.
// The asset binding must have no SPA fallback: missing assets must return 404.
const aliases = new Map([
  ['/api/checkout', 'checkout'], ['/.netlify/functions/checkout', 'checkout'],
  ['/api/track', 'track'], ['/.netlify/functions/track-order', 'track'],
  ['/sitemap.xml', 'sitemap'], ['/.netlify/functions/sitemap', 'sitemap'],
  ['/google-shopping.xml', 'feed'], ['/.netlify/functions/google-shopping', 'feed'],
  ['/.netlify/functions/seo-page', 'seo'],
]);
const utility = /^\/(?:admin(?:\/.*)?|private-club(?:\/payment)?|login|register|forgot-password|reset-password|auth-callback|auth\/callback|account(?:\/.*)?|checkout)$/i;
const seo = /^\/(?:about|contact|shipping|faq|blog|collections|(?:products|product|blog|collections)\/[^/]+)$/i;
const hasExtension = /\.[a-z0-9]{1,12}$/i;
const isRead = request => ['GET', 'HEAD'].includes(request.method);
const privateHeaders = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
function json(data, status) {
  return new Response(JSON.stringify(data), { status, headers: privateHeaders });
}
async function transactional(request, call, ctx) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: privateHeaders });
  if (request.method !== 'POST') return json({ success: false, error: 'Only POST requests are accepted.' }, 405);
  let payload;
  try { payload = await request.json(); } catch { return json({ success: false, error: 'Invalid JSON request body.' }, 400); }
  // Never accept x-forwarded-for, user payload or Netlify-only headers here.
  const ip = request.headers.get('CF-Connecting-IP');
  if (!ip) return json({ success: false, error: 'Client connection information is unavailable.' }, 400);
  try {
    const result = await call(payload, ip, request.headers.get('authorization'), ctx);
    return json(result.data, result.status);
  } catch {
    return json({ success: false, error: 'Internal server error.' }, 500);
  }
}
function annotate(response, preview) {
  const headers = new Headers(response.headers);
  headers.delete('Netlify-CDN-Cache-Control');
  headers.set('X-Frame-Options', 'SAMEORIGIN');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (preview) {
    headers.set('X-Robots-Tag', 'noindex, nofollow');
    headers.set('Cache-Control', 'no-store');
  }
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
export function createRouter(handlers, { preview = true } = {}) {
  return async (request, env, ctx) => {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const operation = aliases.get(path);
    let response;
    if (operation === 'checkout' || operation === 'track') {
      const limiter = operation === 'checkout' ? env.CHECKOUT_LIMIT : env.TRACK_LIMIT;
      const ip = request.headers.get('CF-Connecting-IP');
      if (limiter && ip && request.method === 'POST' && !(await limiter.limit({key:ip})).success)
        return annotate(json({success:false,error:'Too many attempts. Please try again later.'},429),preview);
      response = await transactional(request, handlers[operation], ctx);
    } else if (operation) {
      response = await handlers[operation](request);
    } else if (!isRead(request)) {
      response = new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
    } else if (path.startsWith('/api/') || path.startsWith('/.netlify/functions/')) {
      response = json({ success:false, error:'Endpoint not found.' }, 404);
    } else {
      // Real /products/... image files and built assets take precedence.
      const assetRequest = path === '/' ? new Request(new URL('/index.html', url), { method: request.method }) : request;
      const asset = await env.ASSETS.fetch(assetRequest);
      if (asset.status !== 404) response = asset;
      else if (path === '/' || hasExtension.test(path) || path.startsWith('/assets/')) response = asset;
      else if (seo.test(path)) response = await handlers.seo(request);
      else if (utility.test(path)) {
        const shell = new URL('/__spa-shell.html', url);
        // Preserve method for HEAD. The shell's noindex metadata must survive.
        response = await env.ASSETS.fetch(new Request(shell, { method: request.method }));
      } else {
        response = await handlers.seo(request); // real 404, not a homepage 200
      }
    }
    return annotate(response, preview);
  };
}
