import { collectionHasIndexableInventory, getCategoryLabel, getShoppingNav, matchesCategory } from '../data/categories.js';
import { designName, getPublicFabric, getPublicProductFacts, plainText } from './publicProductFacts.js';
import { getDefaultDisplayPrice } from './variantPricing.js';
import { getPackageMode } from './packagePricing.js';

const journal = (slug, label) => ({ href: '/blog/' + slug, label });
const collection = (id, label = getCategoryLabel(id)) => ({ href: '/collections/' + id, label, category: id });
const TWO_THREE = journal('2-piece-vs-3-piece-suits-in-pakistan', 'Two-piece vs three-piece suits: buying guide');
const SLUB = journal('slub-fabric-features-season-yasraf-dresses', 'Understand slub fabric');
const KHADDAR = journal('best-khaddar-silk-fabric-in-pakistan', 'Khaddar silk fabric guide');
const WINTER = journal('best-winter-dresses-for-women-in-pakistan-2026', 'Winter dress and fabric guide');
const SILK_CARE = journal('silk-organza-care-guide', 'Silk and organza care guide');
const SAGE = journal('silver-sage-sage-grey-silk-suit-styling-guide', 'How to style Silver Sage');
const RUBY = journal('how-to-style-pakistani-embroidered-suits', 'How to style Ruby Royale');

// Each commercial destination answers different buyer questions. Avoid
// repeating the same generic SEO paragraph on every collection page.
const BUYER_GUIDES = {
  'ready-to-wear': {
    heading: 'Choosing ready-to-wear dresses in Pakistan',
    questions: [
      ['What is a ready-to-wear suit?', 'A ready-to-wear suit is a stitched outfit sold in a listed size. Compare the garment measurements with a suit you already own, then choose the fabric, print and pieces that suit your occasion.'],
      ['Should I choose a two-piece or three-piece dress?', 'A two-piece design typically pairs a shirt with trousers; a three-piece design adds a dupatta. Check the individual product’s package details and the price of the option you intend to order.']
    ], links: [collection('under-3000'), collection('slub-silk'), collection('luxury-pret'), TWO_THREE]
  },
  'luxury-pret': {
    heading: 'Luxury prêt for weddings, dinners and celebrations',
    questions: [
      ['What does luxury prêt mean in Pakistani fashion?', 'Luxury prêt refers to ready-to-wear clothing designed with more refined fabrics, prints or detailing. At YASRAF, compare the actual embroidery, neckline, trousers and dupatta shown for each design before choosing.'],
      ['How can I choose an affordable luxury prêt suit?', 'Start with your budget and occasion rather than embellishment alone. Compare the current listed prices, fabric descriptions and size charts, and choose a style you can wear to more than one gathering.']
    ], links: [collection('festive'), collection('party-wear'), SAGE, RUBY, SILK_CARE]
  },
  festive: {
    heading: 'Festive wear for Eid and family gatherings',
    questions: [
      ['What is the difference between festive and formal wear?', 'Festive dressing can range from a colourful printed suit to a more intricately embroidered three-piece ensemble. Choose lighter prints for daytime visits or richer colours and details for a dinner or celebration.'],
      ['How do I pick a festive three-piece suit?', 'Look at the shirt, trousers and dupatta together. Check the listed pieces, fabric and fit, then coordinate simple shoes and accessories with the colours of the design.']
    ], links: [collection('luxury-pret'), collection('party-wear'), collection('kotrai'), TWO_THREE, RUBY]
  },
  'party-wear': {
    heading: 'Find a Pakistani party wear dress that suits the occasion',
    questions: [
      ['Which dresses suit an evening party?', 'Printed botanical outfits work for smaller gatherings; silk and more detailed embroidered styles can suit wedding dinners and celebrations. Check the individual design’s embellishments and fabric rather than assuming all party wear is the same.'],
      ['How should I style a formal suit?', 'Let the strongest detail of the outfit lead the look. Pair a heavily detailed neckline with simpler jewellery and use a coordinating dupatta or shoes to bring the colours together.']
    ], links: [collection('luxury-pret'), collection('festive'), SAGE, RUBY]
  },
  'winter-collection': {
    heading: 'How to shop for winter suits in Pakistan',
    questions: [
      ['Which fabric should I choose for winter?', 'Check the actual fabric on each product page. Textured fabrics such as slub, Kotrai and Khaddar Silk are listed across our seasonal range; their weight and fibre composition can vary, so choose suitable layers for your local weather.'],
      ['How can I style a winter outfit?', 'A coordinated trouser and shirt work for everyday dressing. A dupatta, shawl or additional layer can make the same design more suitable for cooler mornings and evenings.']
    ], links: [collection('kotrai'), collection('slub-silk'), collection('khaddar-silk'), WINTER, SLUB]
  },
  'under-3000': {
    heading: 'Shop Pakistani ready-to-wear suits on a budget',
    questions: [
      ['Which YASRAF dresses cost under Rs. 3,000?', 'This collection updates from the current catalogue and includes ready-to-wear designs whose listed product price is below Rs. 3,000. Check the product page for the exact price, stocked sizes and package details.'],
      ['Does the listed price include a dupatta?', 'The 3PC option includes the dupatta. Select 2PC on the product page to buy the shirt and trousers without a dupatta at the lower displayed price.']
    ], links: [collection('ready-to-wear'), collection('slub-silk'), TWO_THREE]
  },
  'slub-silk': {
    heading: 'Choosing a Slub Silk suit',
    questions: [
      ['What is Slub Silk?', 'Slub describes a yarn or fabric texture with subtle irregularities. A fabric sold as Slub Silk can have a textured finish and drape, but the name alone does not establish fibre percentages. Check the article’s actual description and care instructions.'],
      ['How do I choose a Slub Silk dress?', 'Consider the print, colour, measurements and whether the selected design includes a dupatta. Browse the pictured outfits and compare their current prices before ordering.']
    ], links: [collection('under-3000'), collection('ready-to-wear'), SLUB, TWO_THREE]
  },
  kotrai: {
    heading: 'Kotrai suits for seasonal dressing',
    questions: [
      ['What types of Kotrai dresses are in this collection?', 'These designs are listed with Kotrai as their fabric in the YASRAF catalogue. Compare the specific printed and embroidered three-piece outfits, coordinating trousers and dupattas shown on each product page.'],
      ['How should I choose a Kotrai suit for cooler weather?', 'Check the fabric details, garment measurements and care instructions, and select layers that suit your climate. Fabric names alone do not confirm thickness or fibre composition.']
    ], links: [collection('winter-collection'), collection('festive'), WINTER]
  },
  'khaddar-silk': {
    heading: 'Buying Khaddar Silk women’s suits',
    questions: [
      ['What is Khaddar Silk?', 'Khaddar Silk is a fabric label used for certain textured and silk-style outfits. The actual texture, weight and composition may differ by design, so review the product’s fabric and garment description before purchasing.'],
      ['What should I look for in a Khaddar Silk outfit?', 'Compare the individual shirt details, trousers, dupatta, fit and current price. Choose a design appropriate for your climate and occasion, and follow the garment-specific care instructions.']
    ], links: [collection('winter-collection'), collection('luxury-pret'), KHADDAR, WINTER]
  }
};

const formatPKR = value => 'Rs. ' + Number(value).toLocaleString('en-PK');

export function getCollectionBuyerGuide(category, products = []) {
  const guide = BUYER_GUIDES[category];
  const special = getShoppingNav(products).filter(item => item.category !== category)
    .map(item => collection(item.category, item.label));
  const links = [...(guide?.links || []), ...special]
    .filter(item => !item.category || (item.category !== category && collectionHasIndexableInventory(products, item.category)))
    .filter((item, index, all) => all.findIndex(other => other.href === item.href) === index);
  if (!guide && !links.length) return null;
  const catalogue = products.filter(product => matchesCategory(product, category));
  const prices = catalogue.map(getDefaultDisplayPrice).filter(price => Number.isFinite(price) && price > 0);
  const priceLine = prices.length ? 'Current listed product prices: ' + formatPKR(Math.min(...prices)) +
    (Math.max(...prices) !== Math.min(...prices) ? '–' + formatPKR(Math.max(...prices)) : '') + '. See each article for package and size availability.' : '';
  return { heading: guide?.heading || 'Explore by fabric and budget', questions: guide?.questions || [], links, priceLine };
}

const PRODUCT_SPECIFIC_GUIDES = {
  'ivory-roselle-3-piece-embroidered-suit': journal('ivory-roselle-embroidered-khaddar-silk-winter-styling', 'How to style Ivory Roselle'),
  'silver-sage': SAGE, 'ruby-royale': RUBY, 'lavender-clat': SLUB, aylin: WINTER
};

export function hasMultiplePackageOptions(product = {}) {
  return getPackageMode(product) === 'both' || /2\s*(?:pc|[- ]?piece)\s*\/\s*3\s*(?:pc|[- ]?piece)/i.test(plainText(product.title));
}

export const PACKAGE_PRICE_NOTICE = 'Two-piece and three-piece packages have different prices. Please confirm your chosen package and its price with YASRAF before ordering.';

export function getProductGuideLinks(product = {}) {
  const facts = getPublicProductFacts(product);
  const fabric = facts.fabric.toLowerCase();
  const title = plainText(product.title);
  const links = [PRODUCT_SPECIFIC_GUIDES[product.slug]];
  if (/\bkhaddar\s+silk\b/.test(fabric)) links.push(KHADDAR);
  else if (/\bslub\b/.test(fabric)) links.push(SLUB);
  else if (/\bsilk\b/.test(fabric)) links.push(SILK_CARE);
  if (/kotrai|katrai|khaddar/.test(fabric) || product.category === 'winter-collection') links.push(WINTER);
  if (hasMultiplePackageOptions(product) || /[23]\s*(?:pc|[- ]?piece)|(?:two|three)[ -]piece/i.test(title + ' ' + facts.includes + ' ' + facts.description)) links.push(TWO_THREE);
  return links.filter(Boolean).filter((item, index, all) => all.findIndex(other => other.href === item.href) === index).slice(0, 3);
}

// Neighbours in the same fabric first, then similar categories. Rotate
// around the current style so the same four newest items do not monopolize links.
export function getRelatedStyles(product, catalogue = []) {
  const family = item => getPublicFabric(item.fabric).toLowerCase().replace(/^(pure|premium) /, '').replace(/^katrai$/, 'kotrai');
  const key = item => [item.category, family(item), item.slug].join('|');
  const pool = catalogue.filter(p => p.slug && p.is_published !== false && p.isPublished !== false && p.slug !== product.slug);
  const sorted = [...pool, product].sort((a, b) => key(a).localeCompare(key(b), 'en'));
  const pivot = sorted.indexOf(product);
  const rotated = [...sorted.slice(pivot + 1), ...sorted.slice(0, pivot)];
  const score = p => (family(product) && family(p) === family(product) ? 2 : 0) +
    (p.category && p.category === product.category ? 1 : 0);
  // Keep the next style in catalogue order reachable even for a rare fabric.
  const neighbour = rotated[0];
  const ranked = rotated.sort((a, b) => score(b) - score(a));
  const best = ranked.slice(0, 3);
  if (ranked.length <= 4 || best.includes(neighbour)) return ranked.slice(0, 4);
  return [...best, neighbour];
}

export function getProductSearchTitle(product = {}) {
  const facts = getPublicProductFacts(product);
  const rawTitle = plainText(product.title);
  const name = designName(product).replace(/\s+embroidered suit$/i, '');
  const text = rawTitle + ' ' + facts.includes + ' ' + facts.description;
  let pieces = '';
  if (hasMultiplePackageOptions(product)) pieces = '2PC/3PC';
  else if (getPackageMode(product) === '3pc') pieces = '3-Piece';
  else if (getPackageMode(product) === '2pc') pieces = '2-Piece';
  else if (/\b(?:3\s*[- ]?\s*piece|3pc|three[ -]piece)\b/i.test(text)) pieces = '3-Piece';
  else if (/\b(?:2\s*[- ]?\s*piece|2pc|two[ -]piece)\b/i.test(text)) pieces = '2-Piece';
  const fabric = facts.fabric.replace(/^(?:premium(?:\s+shiny)?|luxury|pure)\s+/i, '').trim();
  const style = /embroider/i.test(text) ? 'Embroidered' : /\bprint(?:ed|s)?\b/i.test(text) ? 'Printed' : '';
  const descriptor = [pieces, fabric || style, 'Suit'].filter(Boolean).join(' ');
  const fallback = plainText(product.categoryLabel) || getCategoryLabel(product.category || 'ready-to-wear');
  return name + ' | ' + (descriptor === 'Suit' ? fallback : descriptor) + ' | YASRAF';
}
