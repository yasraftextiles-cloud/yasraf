import { BRAND_CONFIG } from '../data/brandConfig.js';

function nonNegative(value, fallback) {
  if (value === null || value === undefined || value === '') return fallback;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : fallback;
}

export function normalizeShippingConfig(value = {}) {
  return {
    freeShippingThreshold: nonNegative(value?.free_shipping_threshold ?? value?.freeShippingThreshold, BRAND_CONFIG.freeShippingThreshold),
    standardShippingFee: nonNegative(value?.standard_fee ?? value?.standardShippingFee, BRAND_CONFIG.standardShippingFee),
    deliveryTimeline: value?.delivery_timeline || value?.deliveryTimeline || '2 - 4 Working Days'
  };
}

// The checkout RPC applies free shipping to the merchandise subtotal, inclusive
// of the threshold. Use the same rule in the cart and all customer-facing UI.
export function shippingForSubtotal(subtotal, itemCount, config = normalizeShippingConfig()) {
  const safeSubtotal = Math.max(0, Number(subtotal) || 0);
  if (!itemCount) return 0;
  return safeSubtotal >= config.freeShippingThreshold ? 0 : config.standardShippingFee;
}
