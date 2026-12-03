import {
  COLLECTION_SEO_DATA, PRODUCTION_DOMAIN, getProductSlug,
  isValidSeoSlug, normalizeCollectionSlug
} from '../../src/utils/seo.js';
import { collectionHasIndexableInventory } from '../../src/data/categories.js';

// These are actual public, canonical React routes (not auth/account/checkout URLs).
const CORE_PATHS = ['/', '/collections', '/about', '/contact', '/shipping', '/faq', '/blog'];

export function collectionSlugs(products = []) {
  const candidates = new Set([
    ...Object.keys(COLLECTION_SEO_DATA),
    ...products.flatMap(product => [product.category, ...(Array.isArray(product.collections) ? product.collections : [])])
  ].filter(Boolean).map(normalizeCollectionSlug));
  return [...candidates].filter(slug =>
    slug !== 'all' && isValidSeoSlug(slug) && collectionHasIndexableInventory(products, slug)
  ).sort();
}

function mostRecentDate(values) {
  const times = values.map(value => value ? Date.parse(value) : NaN).filter(Number.isFinite);
  return times.length ? new Date(Math.max(...times)).toISOString() : undefined;
}

export function sitemapEntries({ products = [], posts = [] } = {}) {
  const entries = new Map();
  const add = (path, lastmod) => {
    const loc = PRODUCTION_DOMAIN + path;
    if (!entries.has(loc)) entries.set(loc, { loc, lastmod });
  };
  const published = products.filter(p => p.isPublished !== false && p.is_published !== false);
  CORE_PATHS.forEach(path => add(path));
  collectionSlugs(published).forEach(slug => add('/collections/' + slug));
  for (const product of published) {
    const slug = getProductSlug(product);
    if (!isValidSeoSlug(slug)) continue;
    add('/products/' + slug, mostRecentDate([
      product.updated_at || product.created_at,
      ...(Array.isArray(product.variants) ? product.variants : []).map(v => v.updated_at)
    ]));
  }
  for (const post of posts) {
    if (post.status !== 'published' || !isValidSeoSlug(post.slug)) continue;
    add('/blog/' + post.slug, mostRecentDate([post.updated_at || post.published_at || post.created_at]));
  }
  return [...entries.values()];
}

function xmlText(value) {
  return String(value).replace(/[&<>"']/g, char =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]);
}

export function buildSitemapXml(catalogue) {
  const entries = sitemapEntries(catalogue);
  if (entries.length > 50000) throw new Error('Sitemap index required.');
  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    entries.map(({ loc, lastmod }) => '  <url>\n    <loc>' + xmlText(loc) + '</loc>' +
      (lastmod ? '\n    <lastmod>' + xmlText(lastmod) + '</lastmod>' : '') + '\n  </url>').join('\n') +
    '\n</urlset>\n';
}
