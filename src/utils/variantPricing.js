function positiveNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

// Existing variant prices equal to the product base price inherit that price.
// A deliberately different positive price remains an explicit override.
export function variantPricingState(variant = {}, basePrice, originalBasePrice = basePrice) {
  const price = positiveNumber(variant.price);
  const priceOverride = typeof variant.priceOverride === 'boolean'
    ? variant.priceOverride
    : price !== null && price !== positiveNumber(originalBasePrice);
  return { priceOverride, price: priceOverride ? price : positiveNumber(basePrice) };
}

export function syncBasePrice(variants, basePrice) {
  return variants.map(variant => variant.priceOverride
    ? variant
    : { ...variant, price: positiveNumber(basePrice), priceOverride: false });
}

export function variantPriceForSave(variant, basePrice) {
  return variant.priceOverride ? positiveNumber(variant.price) : positiveNumber(basePrice);
}

const clean = value => String(value ?? '').trim().toLowerCase();

export function findCatalogVariant(product = {}, size, color) {
  if (!size) return null;
  const variants = product.variants || product.product_variants || [];
  if (!Array.isArray(variants)) return null;
  const colorName = typeof color === 'string' ? color : color?.name;
  return variants.find(variant => {
    if (clean(variant.size) !== clean(size)) return false;
    if (!colorName || !variant.color) return true;
    const requested = clean(colorName);
    const available = clean(variant.color);
    return requested === available ||
      (['standard', 'default', 'original'].includes(requested) &&
       ['standard', 'default', 'original'].includes(available));
  }) || null;
}

export function getVariantDisplayPrice(product = {}, variant = null) {
  return positiveNumber(variant?.price) ?? positiveNumber(product.price) ?? 0;
}

export function getDefaultDisplayPrice(product = {}) {
  const variant = findCatalogVariant(product, product.sizes?.[0], product.colors?.[0]);
  return getVariantDisplayPrice(product, variant);
}
