import { BRAND_CONFIG } from '../data/brandConfig.js';

export const DELIVERY_TIMELINE = 'Dispatch in 1–2 days, then 1–5 days by courier';

// An admin can override the free-text estimate. Only publish exact ranges
// when both the dispatch and the courier windows are specified.
export function deliveryTimeSchema(timeline) {
  const match = /^Dispatch in (\d+)[–-](\d+) days, then (\d+)[–-](\d+) days by courier$/i.exec(String(timeline).trim());
  if (!match) return null;
  const [minHandling, maxHandling, minTransit, maxTransit] = match.slice(1).map(Number);
  if (minHandling > maxHandling || minTransit > maxTransit || !Number.isSafeInteger(maxHandling) || !Number.isSafeInteger(maxTransit)) return null;
  const days = (minValue, maxValue) => ({ '@type': 'QuantitativeValue', minValue, maxValue, unitCode: 'DAY' });
  return {
    '@type': 'ShippingDeliveryTime',
    handlingTime: days(minHandling, maxHandling),
    transitTime: days(minTransit, maxTransit)
  };
}

function nonNegative(value, fallback) {
  if (value === null || value === undefined || value === '') return fallback;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : fallback;
}

export function normalizeShippingConfig(value = {}) {
  return {
    freeShippingThreshold: nonNegative(value?.free_shipping_threshold ?? value?.freeShippingThreshold, BRAND_CONFIG.freeShippingThreshold),
    standardShippingFee: nonNegative(value?.standard_fee ?? value?.standardShippingFee, BRAND_CONFIG.standardShippingFee),
    deliveryTimeline: value?.delivery_timeline || value?.deliveryTimeline || DELIVERY_TIMELINE
  };
}

// The checkout RPC applies free shipping to the merchandise subtotal, inclusive
// of the threshold. Use the same rule in the cart and all customer-facing UI.
export function shippingForSubtotal(subtotal, itemCount, config = normalizeShippingConfig()) {
  const safeSubtotal = Math.max(0, Number(subtotal) || 0);
  if (!itemCount) return 0;
  return safeSubtotal >= config.freeShippingThreshold ? 0 : config.standardShippingFee;
}
