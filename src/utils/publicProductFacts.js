// Share factual product text between the visible storefront and initial SEO HTML.
// These historic placeholder values are not product-specific facts.
const LEGACY_INCLUSIONS = 'embroidered shirt (3.15m), silk dupatta (2.5m), dyed trouser (2.5m)';
const LEGACY_FABRIC = 'luxury egyptian lawn & pure silk';

export function plainText(value = '') {
  return String(value ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\*{1,2}|__/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getPublicFabric(value) {
  const fabric = plainText(value);
  return fabric.toLowerCase() === LEGACY_FABRIC ? '' : fabric;
}

export function getPublicProductFacts(product = {}, code = product.package_mode) {
  const fabric = getPublicFabric(product.fabric);
  let includes = plainText(product.includes);
  if (code === '2pc' || code === '3pc') {
    const parts = includes.split(/\b([23]pc)\s*:\s*/i);
    if (parts.length > 1) {
      const index = parts.findIndex((text, i) => i % 2 && text.toLowerCase() === code);
      includes = index < 0 ? '' : parts[index + 1].trim();
    }
    if (code === '2pc') includes = 'Shirt and trousers only. Dupatta not included.';
  }
  const rawCare = plainText(product.careInstructions || product.care_instructions);
  const care = rawCare.toLowerCase() === 'dry clean recommended to preserve hand-embellished threadwork.'
    ? 'Dry clean recommended.' : rawCare;
  const sizes = [...new Set((Array.isArray(product.sizes) ? product.sizes : [])
    .map(plainText).filter(size => size && size.toLowerCase() !== 'unstitched'))];
  const colors = [...new Set((Array.isArray(product.colors) ? product.colors : [])
    .map(color => plainText(typeof color === 'string' ? color : color?.name))
    .filter(color => color && !['original', 'default'].includes(color.toLowerCase())))];
  const details = (Array.isArray(product.details) ? product.details : [])
    .filter(item => typeof item === 'string').map(plainText).filter(Boolean);

  return {
    description: plainText(product.description),
    fabric,
    // Do not say a printed 2-piece outfit includes an embroidered shirt and dupatta
    // just because the old admin placeholder is present; use the specific description.
    includes: !includes || includes.toLowerCase() === LEGACY_INCLUSIONS ||
      !/shirt|kameez|kurta|trouser|shalwar|dupatta|piece|pc|set/i.test(includes) ? '' : includes,
    care,
    sizes,
    colors,
    details
  };
}
