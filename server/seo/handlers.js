import {
  getSeoMetadata, COLLECTION_SEO_DATA, isValidSeoSlug,
  normalizeCollectionSlug
} from '../../src/utils/seo.js';
import { collectionHasIndexableInventory, matchesCategory } from '../../src/data/categories.js';
import { createPublicData, loadPublicCatalogue, resolvePublicConfig } from './publicData.js';
import { buildSitemapXml } from './sitemap.js';
import { renderPageHtml } from './render.js';
import { normalizeShippingConfig } from '../../src/utils/shippingConfig.js';
import { getProductSelection } from '../../src/utils/packagePricing.js';
import { buildProductFeedXml } from './productFeed.js';

const STATIC_PAGES = new Set(['about', 'contact', 'shipping', 'faq']);

function requestRoute(input) {
  const url = new URL(input);
  let path;
  try {
    path = decodeURIComponent(url.pathname).replace(/\/+$/, '') || '/';
  } catch {
    return { page: '404' };
  }
  // Normal public requests take their route from the actual URL, not from
  // user-supplied query parameters. Some Netlify rewrites expose the internal
  // function URL instead; the explicit rewrite parameters support that case.
  if (path === '/.netlify/functions/seo-page') {
    const kind = url.searchParams.get('kind');
    const slug = url.searchParams.get('slug') || '';
    if (kind === 'product') path = (url.searchParams.get('legacy') === '1' ? '/product/' : '/products/') + slug;
    else if (kind === 'blog-post') path = '/blog/' + slug;
    else if (kind === 'collections') path = slug ? '/collections/' + slug : '/collections';
    else if (kind === 'blog' || STATIC_PAGES.has(kind)) path = '/' + kind;
    else return { page: '404' };
  }

  const clean = path.toLowerCase();
  if (clean === '/blog') return { page: 'blog', path };
  if (clean === '/collections') return { page: 'collections', category: 'all', path };
  if (STATIC_PAGES.has(clean.slice(1))) return { page: clean.slice(1), path };
  const match = clean.match(/^\/(products|product|blog|collections)\/([^/]+)$/);
  if (!match || !isValidSeoSlug(match[2])) return { page: '404', path };
  const [, kind, slug] = match;
  if (kind === 'products' || kind === 'product') return { page: 'product', slug, path };
  if (kind === 'blog') return { page: 'blog-post', slug, path };
  return { page: 'collections', category: normalizeCollectionSlug(slug), path };
}

function commonHeaders() {
  return {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'strict-origin-when-cross-origin'
  };
}

function htmlResponse(req, html, status, robots) {
  const headers = {
    ...commonHeaders(),
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': status === 200 ? 'public, max-age=0, must-revalidate' : 'no-store'
  };
  if (status === 200) headers['Netlify-CDN-Cache-Control'] = 'public, s-maxage=60, stale-while-revalidate=120';
  if (status === 503) headers['Retry-After'] = '60';
  if (robots?.startsWith('noindex')) headers['X-Robots-Tag'] = robots;
  return new Response(req.method === 'HEAD' ? null : html, { status, headers });
}

export function makeSeoPageHandler({ template, builtConfig, api: injectedApi, env = process.env } = {}) {
  return async req => {
    if (!['GET', 'HEAD'].includes(req.method)) {
      return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    const route = requestRoute(req.url);
    let status = 200;
    let state = { page: route.page };
    try {
      if (route.page === 'shipping' || route.page === 'faq') {
        try {
          const api = injectedApi || createPublicData(resolvePublicConfig(env, builtConfig));
          state.shippingConfig = await api.getShippingConfig();
        } catch {
          state.shippingConfig = normalizeShippingConfig();
        }
      }
      if (['product', 'collections', 'blog', 'blog-post'].includes(route.page)) {
        const api = injectedApi || createPublicData(resolvePublicConfig(env, builtConfig));
        if (route.page === 'product') {
          const [product, shippingConfig, products] = await Promise.all([
            api.findProduct(route.slug),
            Promise.resolve().then(() => api.getShippingConfig()).catch(() => normalizeShippingConfig()),
            Promise.resolve().then(() => api.listStyleLinks()).catch(() => [])
          ]);
          if (!product) state = { page: '404' };
          else state = { page: 'product', product, products, shippingConfig, selection: getProductSelection(product, new URL(req.url).search) };
        } else if (route.page === 'blog-post') {
          const blogPost = await api.findPost(route.slug);
          state = blogPost ? { page: 'blog-post', blogPost } : { page: '404' };
        } else if (route.page === 'blog') {
          state = { page: 'blog', posts: await api.listPosts() };
        } else {
          const products = await api.listProducts();
          const matching = products.some(product => matchesCategory(product, route.category));
          if (route.category !== 'all' && !Object.hasOwn(COLLECTION_SEO_DATA, route.category) && !matching) {
            state = { page: '404' };
          } else {
            state = { page: 'collections', products, category: route.category, collectionIndexable: collectionHasIndexableInventory(products, route.category) };
          }
        }
      }

      if (state.page === '404') status = 404;
      const metadata = getSeoMetadata(state);
      // Canonicalize legacy product-ID URLs and collection aliases without
      // redirecting valid canonical pages or adding duplicate sitemap entries.
      if (status === 200 && route.path && route.path !== metadata.canonicalPath) {
        return new Response(null, {
          status: 301,
          headers: { ...commonHeaders(), Location: metadata.canonicalUrl, 'Cache-Control': 'public, max-age=300' }
        });
      }
      return htmlResponse(req, renderPageHtml(template, state), status, metadata.robots);
    } catch {
      // A backend outage is not a deleted article. Return a temporary status
      // and preserve the ordinary React app shell for visitors to retry.
      console.warn('[SEO] Public page data temporarily unavailable:', route.page);
      const unavailable = { ...getSeoMetadata({ page: '404' }), title: 'YASRAF Textiles | Please retry shortly' };
      return htmlResponse(req, renderPageHtml(template, { page: '404' }, {
        shellOnly: true, metadataOverride: unavailable
      }), 503, 'noindex, nofollow');
    }
  };
}

export function makeSitemapHandler({ builtConfig, api: injectedApi, env = process.env } = {}) {
  return async req => {
    if (!['GET', 'HEAD'].includes(req.method)) {
      return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    try {
      const api = injectedApi || createPublicData(resolvePublicConfig(env, builtConfig));
      const xml = buildSitemapXml(await loadPublicCatalogue(api));
      return new Response(req.method === 'HEAD' ? null : xml, {
        headers: {
          ...commonHeaders(),
          'Content-Type': 'application/xml; charset=utf-8',
          'Cache-Control': 'public, max-age=60, must-revalidate',
          'Netlify-CDN-Cache-Control': 'public, s-maxage=120, stale-while-revalidate=120'
        }
      });
    } catch {
      console.warn('[SEO] Sitemap source temporarily unavailable.');
      // Do not replace a healthy indexed sitemap with an empty or stale list
      // when the database connection fails.
      return new Response(req.method === 'HEAD' ? null : 'Sitemap temporarily unavailable. Please retry.', {
        status: 503, headers: { ...commonHeaders(), 'Cache-Control': 'no-store', 'Retry-After': '60' }
      });
    }
  };
}

export function makeProductFeedHandler({ builtConfig, api: injectedApi, env = process.env } = {}) {
  return async req => {
    if (!['GET','HEAD'].includes(req.method)) return new Response(null,{ status:405,headers:{Allow:'GET, HEAD'} });
    try {
      const api = injectedApi || createPublicData(resolvePublicConfig(env,builtConfig));
      const xml = buildProductFeedXml(await api.listProducts());
      return new Response(req.method==='HEAD' ? null : xml, { headers:{
        ...commonHeaders(), 'Content-Type':'application/xml; charset=utf-8', 'Cache-Control':'public, max-age=60, must-revalidate'
      } });
    } catch {
      return new Response(req.method==='HEAD' ? null : 'Product data temporarily unavailable. Please retry.', {status:503,headers:{...commonHeaders(),'Cache-Control':'no-store','Retry-After':'60'}});
    }
  };
}
