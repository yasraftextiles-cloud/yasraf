import { createClient } from '@supabase/supabase-js';
import { normalizeProduct } from '../../src/utils/normalizeProduct.js';
import { normalizeShippingConfig } from '../../src/utils/shippingConfig.js';

const PRODUCT_FIELDS = [
  'id', 'slug', 'title', 'subheading', 'category', 'category_label', 'collections',
  'price', 'original_price', 'package_mode', 'badge', 'description', 'details', 'fabric', 'includes',
  'care_instructions', 'images', 'colors', 'sizes', 'is_published', 'is_new',
  'is_featured', 'created_at', 'updated_at',
  'product_variants(id,size,color,sku,price,stock,updated_at)'
].join(',');

const BLOG_SUMMARY_FIELDS = [
  'id', 'title', 'slug', 'excerpt', 'cover_image_url', 'cover_image_alt',
  'author_name', 'category', 'status', 'seo_title', 'seo_description',
  'social_image_url', 'published_at', 'created_at', 'updated_at'
].join(',');

const PAGE_SIZE = 250;
const MAX_PUBLIC_ROWS = 50000;

function isPublicKey(key) {
  if (typeof key !== 'string') return false;
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return true;
  // Legacy anon JWTs are permitted. Never accept a service-role or secret key.
  try {
    const parts = key.split('.');
    if (parts.length !== 3) return false;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return payload.role === 'anon';
  } catch {
    return false;
  }
}

function validateConfig(url, key) {
  if (!url || !isPublicKey(key)) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password ||
        parsed.search || parsed.hash || parsed.pathname !== '/') return null;
    return { url: parsed.origin, key };
  } catch {
    return null;
  }
}

// Only public, RLS-constrained credentials are used for crawler-facing pages.
// The built fallback is generated from the same public Vite configuration
// when the deployment environment exposes those variables only at build time.
export function resolvePublicConfig(env = process.env, built = null) {
  return validateConfig(
    env.VITE_SUPABASE_URL || env.SUPABASE_URL,
    env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY ||
      env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY
  ) || validateConfig(built?.url, built?.key);
}

async function readAll(makeQuery) {
  const rows = [];
  for (let offset = 0; offset < MAX_PUBLIC_ROWS; offset += PAGE_SIZE) {
    const { data, error } = await makeQuery().range(offset, offset + PAGE_SIZE - 1);
    if (error || !Array.isArray(data)) throw new Error('Public catalogue request failed.');
    rows.push(...data);
    if (data.length < PAGE_SIZE) return rows;
  }
  throw new Error('Public catalogue exceeds single-sitemap capacity.');
}

async function readOne(query) {
  const { data, error } = await query.maybeSingle();
  if (error) throw new Error('Public item request failed.');
  return data || null;
}

export function createPublicData(config, { fetchImpl = globalThis.fetch } = {}) {
  const validated = validateConfig(config?.url, config?.key);
  if (!validated) throw new Error('Public SEO data is not configured.');
  const client = createClient(validated.url, validated.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: (input, init = {}) => {
        const timeout = AbortSignal.timeout(8000);
        const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
        return fetchImpl(input, { ...init, signal });
      }
    }
  });

  const products = () => client.from('products').select(PRODUCT_FIELDS).eq('is_published', true);
  const blogs = (withContent = false) => client.from('blog_posts')
    .select(BLOG_SUMMARY_FIELDS + (withContent ? ',content_html' : ''))
    .eq('status', 'published');

  return {
    async listStyleLinks() {
      return readAll(() => client.from('products').select('slug,title,category,fabric')
        .eq('is_published', true).order('slug', { ascending: true }));
    },
    async listProducts() {
      const rows = await readAll(() => products().order('created_at', { ascending: false })
        .order('id', { ascending: true }));
      return rows.filter(row => row.is_published === true).map(normalizeProduct);
    },
    async findProduct(slugOrId) {
      let row = await readOne(products().eq('slug', slugOrId));
      if (!row) row = await readOne(products().eq('id', slugOrId));
      return row?.is_published === true ? normalizeProduct(row) : null;
    },
    async listPosts() {
      const rows = await readAll(() => blogs().order('published_at', { ascending: false })
        .order('id', { ascending: true }));
      return rows.filter(row => row.status === 'published');
    },
    async findPost(slug) {
      const row = await readOne(blogs(true).eq('slug', slug));
      return row?.status === 'published' ? row : null;
    },
    async getShippingConfig() {
      const row = await readOne(client.from('store_settings').select('value,updated_at').eq('key', 'shipping_config'));
      return { ...normalizeShippingConfig(row?.value), updatedAt: row?.updated_at };
    }
  };
}

export async function loadPublicCatalogue(api) {
  const [products, posts, shipping] = await Promise.all([
    api.listProducts(), api.listPosts(),
    Promise.resolve().then(() => api.getShippingConfig?.()).catch(() => null)
  ]);
  return { products, posts, shippingUpdatedAt: shipping?.updatedAt };
}
