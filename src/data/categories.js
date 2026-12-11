// Canonical shared category & collection taxonomy for YASRAF Textiles
// Used across storefront header, admin product forms, filters, and collections
import { getPublicFabric } from '../utils/publicProductFacts.js';
import { getDefaultDisplayPrice } from '../utils/variantPricing.js';

// Shopping destinations derive from live catalogue facts. They are not manual
// merchandising labels and do not require an admin to tag every new product.
export const SHOPPING_COLLECTIONS = [
  { id: 'under-3000', label: 'Ready to Wear Under Rs. 3,000' },
  { id: 'slub-silk', label: 'Slub Silk Suits' },
  { id: 'kotrai', label: 'Kotrai Suits' },
  { id: 'khaddar-silk', label: 'Khaddar Silk Suits' }
];

export function isShoppingCollection(id) {
  return SHOPPING_COLLECTIONS.some(item => item.id === id);
}

export const PRODUCT_CATEGORIES = [
  { id: 'luxury-pret', label: 'Luxury Prêt' },
  { id: 'ready-to-wear', label: 'Ready to Wear' },
  { id: 'festive', label: 'Festive' },
  { id: 'party-wear', label: 'Party Wear' },
  { id: 'winter-collection', label: 'Winter Collection' },
  { id: 'summer', label: 'Summer' }
];

export const BASE_COLLECTIONS = [
  { id: 'new-in', label: 'New In' },
  { id: 'best-sellers', label: 'Best Sellers' },
  { id: 'festive', label: 'Festive' },
  { id: 'ready-to-wear', label: 'Ready to Wear' },
  { id: 'luxury-pret', label: 'Luxury Prêt' },
  { id: 'party-wear', label: 'Party Wear' },
  { id: 'winter-collection', label: 'Winter Collection' },
  { id: 'summer', label: 'Summer' },
  { id: 'sale', label: 'Sale' }
];

export const NAV_CATEGORIES = [
  { id: 'all', label: 'All Products', shortLabel: 'All' },
  { id: 'new-in', label: 'New In', shortLabel: 'New In', badge: 'NEW' },
  { id: 'ready-to-wear', label: 'Ready to Wear', shortLabel: 'Ready to Wear' },
  { id: 'summer', label: 'Summer', shortLabel: 'Summer' },
  { id: 'festive', label: 'Festive', shortLabel: 'Festive' },
  { id: 'luxury-pret', label: 'Luxury Prêt', shortLabel: 'Luxury Prêt', badge: 'LUXE' },
  { id: 'party-wear', label: 'Party Wear', shortLabel: 'Party Wear' },
  { id: 'winter-collection', label: 'Winter Collection', shortLabel: 'Winter' },
  { id: 'best-sellers', label: 'Best Sellers', shortLabel: 'Best Sellers', badge: 'HOT' },
  { id: 'sale', label: 'Sale', shortLabel: 'Sale' }
];

export function getCategoryLabel(categoryId) {
  if (!categoryId) return 'Luxury Prêt';
  if (categoryId === 'unstitched') return 'Ready to Wear';
  const match = PRODUCT_CATEGORIES.find((c) => c.id === categoryId) ||
                BASE_COLLECTIONS.find((c) => c.id === categoryId) ||
                NAV_CATEGORIES.find((c) => c.id === categoryId) ||
                SHOPPING_COLLECTIONS.find((c) => c.id === categoryId);
  if (match) return match.label;
  return categoryId
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function matchesCategory(p, catId) {
  const c = (catId || '').toLowerCase().trim();
  if (!c || c === 'all') return true;
  const inCols = Array.isArray(p.collections) && p.collections.some((col) => {
    const cl = String(col).toLowerCase().trim();
    return (c === 'winter-collection' && cl === 'winter') || cl === c || cl === c.replace(/-/g, ' ') || cl.replace(/-/g, ' ') === c.replace(/-/g, ' ');
  });
  const catF = (p.category || '').toLowerCase().trim();
  const occF = (p.occasion || '').toLowerCase().trim();
  const tagF = (p.tag || '').toLowerCase().trim();
  const fabF = getPublicFabric(p.fabric).toLowerCase().trim();
  const fabCat = (p.fabricCategory || '').toLowerCase().trim();

  if (c === 'under-3000') {
    const price = getDefaultDisplayPrice(p);
    return Number.isFinite(price) && price > 0 && price < 3000 && matchesCategory(p, 'ready-to-wear');
  }
  if (c === 'slub-silk') return /\bslub\s+silk\b/.test(fabF);
  if (c === 'kotrai') return /\bkotrai\b/.test(fabF);
  if (c === 'khaddar-silk') return /\bkhaddar\s+silk\b/.test(fabF);

  if (c === 'ready-to-wear') return catF === 'ready-to-wear' || occF.includes('ready to wear') || inCols;
  // Only retain a legacy-route alias; never display an obsolete category.
  if (c === 'unstitched') return matchesCategory(p, 'ready-to-wear');
  if (c === 'luxury-pret') return catF === 'luxury-pret' || occF.includes('luxury') || inCols;
  if (c === 'party-wear' || c === 'formal') return catF === 'party-wear' || catF === 'festive' || occF.includes('party') || occF.includes('festive') || occF.includes('formal') || inCols;
  if (c === 'summer') return catF === 'summer' || fabCat.includes('lawn') || fabF.includes('lawn') || inCols;
  if (c === 'winter' || c === 'winter-collection') return catF === 'winter' || catF === 'winter-collection' || tagF.includes('winter') || inCols;
  if (c === 'festive') return catF === 'festive' || catF === 'party-wear' || occF.includes('festive') || tagF.includes('festive') || inCols;
  if (c === 'sale') return getMarkdownPercent(p) > 0;
  if (c === 'best-sellers') return Boolean(p.isBestSeller || inCols);
  if (c === 'new-in') return Boolean(p.isNew || inCols);
  return catF === c || occF === c || inCols;
}

export function collectionHasIndexableInventory(products, category) {
  const minimum = isShoppingCollection(category) ? 2 : 1;
  return (products || []).filter(product => product.isPublished !== false &&
    product.is_published !== false && matchesCategory(product, category)).length >= minimum;
}

export function getShoppingNav(products) {
  return SHOPPING_COLLECTIONS.filter(item => collectionHasIndexableInventory(products, item.id))
    .map(item => ({ category: item.id, label: item.label }));
}

export function getMarkdownPercent(product) {
  const price = Number(product.price);
  const originalPrice = Number(product.originalPrice);
  return price > 0 && originalPrice > price
    ? Math.round((1 - price / originalPrice) * 100)
    : 0;
}

export function getStorefrontNav(products) {
  return [
    { label: '12.12 Sale', category: 'sale' },
    { label: 'Collections', category: 'all' },
    ...['ready-to-wear', 'luxury-pret', 'festive', 'winter-collection'].map((category) => ({
      category,
      label: getCategoryLabel(category)
    }))
  ].filter(({ category }) => category === 'all' || products.some((product) => (
    product.inStock && matchesCategory(product, category)
  )));
}
