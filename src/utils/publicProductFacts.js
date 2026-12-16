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

export function designName(product) {
  const title = plainText(product.title);
  return title.replace(/\s*[–—-]\s*(?:2\s*pc\s*\/\s*3\s*pc|[23]\s*[- ]?\s*piece(?:\s+embroidered)?\s+suit)$/i, '').trim() || title;
}

// Keep complete sentences about the design. Legacy descriptions often sell
// the entire set, even when the customer selected only the shirt and trousers.
const mentionsThirdPiece = /\b(?:dupat+as?|dopattas?|scarves|scarf|(?:3|three)[\s-]*(?:pc|pieces?))\b/i;
export function designDescription(product, code) {
  const copy = plainText(product.description);
  if (code !== '2pc') return copy;
  const sentences = copy.split(/(?<=[.!?])\s+/);
  const firstExtra = sentences.findIndex(sentence => mentionsThirdPiece.test(sentence));
  if (firstExtra === -1) return copy;
  if (firstExtra > 0) return sentences.slice(0, firstExtra).join(' ');
  const fabric = getPublicFabric(product.fabric);
  return [designName(product), 'stitched', fabric, 'suit'].filter(Boolean).join(' ') + '.';
}

export function productImageAlt(product, index = 0) {
  const fabric = getPublicFabric(product.fabric);
  const colours = [...new Set((Array.isArray(product.colors) ? product.colors : []).map(c => plainText(typeof c === 'string' ? c : c?.name))
    .filter(c => c && !/^(original|default|standard)$/i.test(c)))];
  const colour = colours.length === 1 ? ' in ' + colours[0] : '';
  const name = designName(product).replace(/\s+suit$/i, '');
  return [name, 'stitched', fabric, 'suit'].filter(Boolean).join(' ') + colour +
    (index > 0 ? ', view ' + (index + 1) : '');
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
    .filter(item => typeof item === 'string').map(plainText).filter(Boolean)
    .filter(item => code !== '2pc' || !mentionsThirdPiece.test(item));

  return {
    description: designDescription(product, code),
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
