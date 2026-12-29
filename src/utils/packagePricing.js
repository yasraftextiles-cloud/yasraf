import { findCatalogVariant, getVariantDisplayPrice } from './variantPricing.js';
import { plainText, designName, designDescription, getPublicFabric } from './publicProductFacts.js';

// The existing catalog/variant price is the 3-piece price. The same rule is
// enforced by the checkout RPC; the browser never supplies an authoritative price.
export function getPackageMode(product = {}) {
  return ['both', '2pc', '3pc'].includes(product.package_mode) ? product.package_mode : 'standard';
}

export function getTwoPieceDiscount(product = {}) {
  return Number(product.price) < 3000 ? 200 : 400;
}

export function resolvePackageCode(product = {}, requested) {
  const mode = getPackageMode(product);
  const code = requested == null || requested === '' || requested === 'standard'
    ? (mode === 'both' ? '3pc' : mode) : requested;
  return code !== 'both' && (code === mode || (mode === 'both' && ['2pc', '3pc'].includes(code))) ? code : null;
}

export function isDiscountedPackage(product, code) {
  return getPackageMode(product) === 'both' && resolvePackageCode(product, code) === '2pc';
}

export function getPackagePrice(product = {}, variant = null, requested) {
  const code = resolvePackageCode(product, requested);
  if (!code) return null;
  const base = variant ? Number(variant.price) : getVariantDisplayPrice(product, null);
  const price = base - (isDiscountedPackage(product, code) ? getTwoPieceDiscount(product) : 0);
  if (!Number.isFinite(price) || price <= 0) return null;
  return product.clubPrice > 0 ? Math.min(product.clubPrice, price) : price;
}

export function packageLabel(code) {
  return code === '2pc' ? '2PC' : code === '3pc' ? '3PC' : '';
}

export function packageContents(code) {
  return code === '2pc' ? 'Shirt + trousers' : code === '3pc' ? 'Shirt + trousers + dupatta' : '';
}

export function packageProductName(product, code) {
  const title = plainText(product.title);
  if (!packageLabel(code)) return title;
  const name = designName(product).replace(/\s+suit$/i, '');
  return [name, '—', packageLabel(code), 'Stitched', getPublicFabric(product.fabric), 'Suit'].filter(Boolean).join(' ');
}

export function packageDescription(product, code) {
  const base = designDescription(product, code);
  if (code === '2pc') return `2-piece set with a stitched shirt and trousers. Dupatta not included. ${base}`.trim();
  if (code === '3pc') return `3-piece set with a stitched shirt, trousers and dupatta. ${base}`.trim();
  return base;
}

// Offer IDs are distinct for Google and other discovery channels, while the
// real warehouse SKU and size/color stock remain shared.
export const packageOfferId = (variant, code) => `${variant.id}-${code}`;
export const packageGroupId = (product, code) => `${product.id}-${code}`;

export function getPackageOptions(product, variant = null) {
  const mode = getPackageMode(product);
  return (mode === 'both' ? ['2pc', '3pc'] : [mode]).map(code => ({
    code, label: packageLabel(code), includes: packageContents(code),
    price: getPackagePrice(product, variant, code)
  })).filter(option => option.price !== null);
}

// Preserve one canonical product URL while allowing an exact, shareable
// package/size/color selection for customers and product discovery feeds.
export function getProductSelection(product = {}, search = '') {
  const params = new URLSearchParams(search);
  const variants = product.variants || product.product_variants || [];
  const variant = variants.find(v => v.id && v.id === params.get('variant')) ||
    findCatalogVariant(product, product.sizes?.[0], product.colors?.[0]) || variants[0] || null;
  const packageCode = resolvePackageCode(product, params.get('package')) || resolvePackageCode(product);
  return { variant, packageCode };
}

export function productSelectionQuery(variant, code) {
  const params = new URLSearchParams();
  if (code && code !== 'standard') params.set('package', code);
  if (variant?.id) params.set('variant', variant.id);
  return params.size ? '?' + params.toString() : '';
}
