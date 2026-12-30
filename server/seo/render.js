import sanitize from './sanitizer.generated.cjs';
import { matchesCategory } from '../../src/data/categories.js';
import { BRAND_CONFIG } from '../../src/data/brandConfig.js';
import { BRAND_SUMMARY, ABOUT_SECTIONS, EXCHANGE_COURIER, getSiteFaqs } from '../../src/data/seoContent.js';
import { designName, getPublicProductFacts, productImageAlt } from '../../src/utils/publicProductFacts.js';
import { getDefaultDisplayPrice } from '../../src/utils/variantPricing.js';
import { getPackageMode, getPackageOptions, getPackagePrice, getProductSelection, packageLabel, productSelectionQuery } from '../../src/utils/packagePricing.js';
import { getRelatedStyles, getCollectionBuyerGuide, getProductGuideLinks, hasMultiplePackageOptions, PACKAGE_PRICE_NOTICE } from '../../src/utils/catalogDiscovery.js';
import { normalizeShippingConfig } from '../../src/utils/shippingConfig.js';
import {
  absoluteImageUrl, getCollectionSeoData, getProductImages, getProductSlug,
  getSeoMetadata, isValidSeoSlug, normalizeCollectionSlug
} from '../../src/utils/seo.js';
import { collectionSlugs } from './sitemap.js';

function esc(value = '') {
  return String(value ?? '').replace(/[&<>"']/g, char =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function link(path, label) {
  return '<a href="' + esc(path) + '">' + esc(label) + '</a>';
}

function listLinks(items) {
  return '<ul class="seo-links">' + items.map(item => '<li>' + link(item.href, item.label) + '</li>').join('') + '</ul>';
}

function image(src, alt, { lazy = false, cover = false } = {}) {
  const safeUrl = absoluteImageUrl(src);
  if (!safeUrl) return '';
  return '<img class="' + (cover ? 'seo-cover' : 'seo-photo') + '" src="' + esc(safeUrl) +
    '" alt="' + esc(alt) + '" decoding="async"' + (lazy ? ' loading="lazy"' : '') + '>';
}

function priceText(price) {
  const value = Number(price);
  return Number.isFinite(value) && value > 0 ? 'Rs. ' + value.toLocaleString('en-PK') : '';
}

function productList(products, withImages = false, withPrices = true) {
  const entries = products.filter(p => isValidSeoSlug(getProductSlug(p)));
  if (!entries.length) return '<p>No styles are currently listed in this collection. Browse all collections for available dresses.</p>';
  return '<ul class="seo-grid">' + entries.map(product => {
    const url = '/products/' + getProductSlug(product);
    const imageUrl = getProductImages(product)[0];
    return '<li>' + (withImages ? '<a href="' + esc(url) + '">' +
      image(imageUrl, productImageAlt(product), { lazy: true }) + '</a>' : '') +
      '<h3>' + link(url, product.title) + '</h3>' +
      (withPrices && priceText(getDefaultDisplayPrice(product)) ? '<p>' + esc(priceText(getDefaultDisplayPrice(product))) + '</p>' : '') + '</li>';
  }).join('') + '</ul>';
}

function blogList(posts) {
  const entries = posts.filter(post => post.status === 'published' && isValidSeoSlug(post.slug));
  if (!entries.length) return '<p>Explore our current clothing collections.</p>';
  return '<ul class="seo-articles">' + entries.map(post =>
    '<li><h3>' + link('/blog/' + post.slug, post.title) + '</h3>' +
    (post.excerpt ? '<p>' + esc(post.excerpt) + '</p>' : '') + '</li>'
  ).join('') + '</ul>';
}

// The CMS stores rich HTML. Parse and sanitize it before ever inserting it in
// server HTML; do not rely on the browser's sanitizer or a regex-based filter.
export function sanitizeEditorialHtml(rawHtml) {
  return sanitize(String(rawHtml || ''), {
    allowedTags: ['h2', 'h3', 'h4', 'p', 'div', 'span', 'b', 'strong', 'i', 'em', 'u', 's',
      'ul', 'ol', 'li', 'blockquote', 'a', 'img', 'figure', 'figcaption', 'br', 'hr',
      'code', 'pre', 'table', 'caption', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td'],
    allowedAttributes: {
      a: ['href', 'title', 'rel'],
      img: ['src', 'alt', 'title', 'width', 'height', 'loading'],
      blockquote: ['cite'],
      h2: ['id'], h3: ['id'], h4: ['id'],
      th: ['scope', 'colspan', 'rowspan'], td: ['colspan', 'rowspan']
    },
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    allowedSchemesByTag: { img: ['http', 'https'] },
    allowProtocolRelative: false,
    nonTextTags: ['script', 'style', 'textarea', 'option', 'iframe', 'object', 'embed', 'svg', 'math', 'noscript'],
    transformTags: {
      a: (name, attribs) => ({ tagName: name, attribs: { ...attribs, rel: 'noopener noreferrer' } }),
      img: (name, attribs) => ({ tagName: name, attribs: { ...attribs, loading: 'lazy' } })
    }
  });
}

function renderProduct(product, selection = getProductSelection(product), products, shippingConfig) {
  const shipping = normalizeShippingConfig(shippingConfig);
  const related = getRelatedStyles(product, products).filter(p => isValidSeoSlug(p.slug))
    .map(p => ({ href: '/products/' + p.slug, label: designName(p) }));
  const facts = getPublicProductFacts(product, selection.packageCode);
  const images = getProductImages(product);
  const categoryInfo = getCollectionSeoData(product.category || 'all');
  const displayPrice = getPackagePrice(product,selection.variant,selection.packageCode) ?? getDefaultDisplayPrice(product);
  const priceOptions = getPackageOptions(product,selection.variant);
  const available = selection.variant ? Number(selection.variant.stock) > 0 : product.inStock;
  const guides = getProductGuideLinks(product);
  const factRows = [
    facts.fabric && ['Fabric', facts.fabric],
    facts.colors.length && ['Colours', facts.colors.join(', ')],
    facts.sizes.length && ['Listed sizes', facts.sizes.join(', ')],
    facts.includes && ['Package inclusions', facts.includes],
    facts.care && ['Care instructions', facts.care]
  ].filter(Boolean);
  const rows = factRows.map(([key, value]) => '<dt>' + esc(key) + '</dt><dd>' + esc(value) + '</dd>').join('');
  return '<article class="seo-product"><div>' +
    image(images[0], productImageAlt(product)) +
    '</div><div><p class="seo-eyebrow">' + link(categoryInfo.canonicalPath, product.categoryLabel || categoryInfo.h1) + '</p>' +
    '<h1>' + esc(product.title) + '</h1>' +
    (priceText(displayPrice) ? '<p class="seo-price">' + esc(priceText(displayPrice)) + (packageLabel(selection.packageCode) ? ' · ' + packageLabel(selection.packageCode) : '') + '</p>' : '') +
    (priceOptions.length > 1 ? '<h2>Select package</h2><ul>' + priceOptions.map(option => '<li>' + link('/products/' + getProductSlug(product) + productSelectionQuery(selection.variant,option.code),option.label + ' — ' + priceText(option.price)) + ' (' + esc(option.includes) + ')</li>').join('') + '</ul>' : '') +
    (getPackageMode(product)==='standard' && hasMultiplePackageOptions(product) ? '<p>' + esc(PACKAGE_PRICE_NOTICE) + '</p>' : '') +
    (selection.variant?.id ? '<p>Selected size: ' + esc(selection.variant.size) + ' · Colour: ' + esc(selection.variant.color) + '</p>' : '') +
    (typeof available === 'boolean' ? '<p>' + (available ? 'In stock' : 'Out of stock') + '</p>' : '') +
    (facts.description ? '<p>' + esc(facts.description) + '</p>' : '') +
    '<h2>Product details</h2><dl>' + rows + '</dl>' +
    (facts.details.length ? '<ul>' + facts.details.map(detail => '<li>' + esc(detail) + '</li>').join('') + '</ul>' : '') +
    (!facts.includes ? '<p>Check the specific product description and contact our team to confirm package inclusions before ordering.</p>' : '') +
    (guides.length ? '<h2>Fabric &amp; styling guides</h2><p>Read more about the fabric, fit and styling of your outfit before ordering.</p>' + listLinks(guides) : '') +
    '<p>Delivery in Pakistan is ' + esc(priceText(shipping.standardShippingFee) || 'free') +
    '. Free on orders of ' + esc(priceText(shipping.freeShippingThreshold) || 'Rs. 0') +
    ' or more. ' + esc(shipping.deliveryTimeline) + '.</p>' +
    '<p>Exchange only within 7 days of delivery. No cash refunds. ' + esc(EXCHANGE_COURIER) + '</p>' +
    '<p>' + link('/shipping', 'Delivery and exchange policy') + ' · ' + link('/faq', 'Sizing and ordering FAQs') + '</p>' +
    (related.length ? '<h2>Similar suits</h2>' + listLinks(related) : '') +
    '<p><a class="seo-button" href="' + esc(BRAND_CONFIG.getWhatsAppSupportUrl('Hello YASRAF, I would like information about ' + product.title)) +
    '">Ask about this dress on WhatsApp</a></p></div></article>';
}

function renderCollectionGuide(category, products) {
  const guide = getCollectionBuyerGuide(category, products);
  if (!guide) return '';
  return '<section class="seo-readable"><h2>' + esc(guide.heading) + '</h2>' +
    (guide.priceLine ? '<p>' + esc(guide.priceLine) + '</p>' : '') +
    guide.questions.map(([question, answer]) => '<h3>' + esc(question) + '</h3><p>' + esc(answer) + '</p>').join('') +
    listLinks(guide.links) + '</section>';
}

function renderBlogPost(post) {
  const pubDate = post.published_at || post.created_at;
  return '<article class="seo-editorial"><p class="seo-eyebrow">' + link('/blog', 'The Atelier Journal') +
    '</p><h1>' + esc(post.title) + '</h1>' +
    (post.excerpt ? '<p class="seo-lede">' + esc(post.excerpt) + '</p>' : '') +
    '<p class="seo-byline">' + esc(post.author_name || 'YASRAF Atelier Editorial') +
    (pubDate && Number.isFinite(Date.parse(pubDate)) ? ' · <time datetime="' + esc(new Date(pubDate).toISOString()) + '">' +
      esc(new Date(pubDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })) + '</time>' : '') +
    '</p>' + image(post.cover_image_url, post.cover_image_alt || post.title, { cover: true }) +
    '<div class="seo-editorial-body">' + sanitizeEditorialHtml(post.content_html) + '</div>' +
    '<p>' + link('/blog', 'Explore more YASRAF fabric and styling guides') + '</p></article>';
}

function renderFaq(shippingConfig) {
  return '<section class="seo-readable"><h1>Frequently Asked Questions</h1>' +
    '<p>Practical answers about YASRAF products, sizes, delivery, exchanges and fabric care.</p>' +
    getSiteFaqs(shippingConfig).map(item => '<section><h2>' + esc(item.question) + '</h2><p>' + esc(item.answer) + '</p>' +
      listLinks(item.links) + '</section>').join('') + '</section>';
}

function renderAbout() {
  return '<section class="seo-readable"><h1>About YASRAF Textiles</h1><p class="seo-lede">' + esc(BRAND_SUMMARY) + '</p>' +
    ABOUT_SECTIONS.map(section => '<h2>' + esc(section.heading) + '</h2><p>' + esc(section.text) + '</p>').join('') +
    '<p>' + link('/collections', 'Explore our collections') + ' · ' + link('/blog', 'The Atelier Journal') + ' · ' + link('/contact', 'Contact YASRAF') + '</p></section>';
}

function renderContact() {
  return '<section class="seo-readable"><h1>Contact YASRAF Textiles</h1><p>Our customer care team can help with product details, sizing, orders and delivery.</p>' +
    '<h2>Customer care</h2><p>WhatsApp: ' + link(BRAND_CONFIG.socialLinks.whatsapp, BRAND_CONFIG.whatsappDisplay) +
    '</p><p>Email: ' + link('mailto:' + BRAND_CONFIG.contactEmail, BRAND_CONFIG.contactEmail) + '</p>' +
    '<p>' + esc(BRAND_CONFIG.supportHours) + '</p><p>' + link('/faq', 'Frequently asked questions') +
    ' · ' + link('/shipping', 'Delivery and exchange policy') + '</p></section>';
}

function renderShipping(shippingConfig = normalizeShippingConfig()) {
  const questions = getSiteFaqs(shippingConfig).filter(item => /cash on delivery|exchange a dress/i.test(item.question));
  return '<section class="seo-readable"><h1>Delivery &amp; Exchange Policy</h1>' +
    '<p>Delivery in Pakistan, cash on delivery and a seven-day exchange window subject to the store policy.</p>' +
    '<h2>Shipping charges</h2><p>Orders of Rs. ' + esc(shippingConfig.freeShippingThreshold.toLocaleString('en-PK')) +
    ' or more qualify for free standard shipping. Below that amount, the standard delivery fee is Rs. ' +
    esc(shippingConfig.standardShippingFee.toLocaleString('en-PK')) + '. ' +
    esc(shippingConfig.deliveryTimeline) + '.</p>' +
    questions.map(item => '<h2>' + esc(item.question) + '</h2><p>' + esc(item.answer) + '</p>').join('') +
    '<p>For help with an order, ' + link('/contact', 'contact YASRAF customer care') + '.</p></section>';
}

function pageContent({ page, product, selection, blogPost, products = [], posts = [], category = 'all', shippingConfig }) {
  switch (page) {
    case 'home': return '<section><h1>YASRAF Textiles — Pakistani Women’s Clothing</h1>' +
      '<p class="seo-lede">' + esc(BRAND_SUMMARY) + '</p><h2>Explore our collections</h2>' +
      listLinks([{ href: '/collections', label: 'All collections' }, ...collectionSlugs(products).map(slug => ({
        href: '/collections/' + slug, label: getCollectionSeoData(slug).h1
      }))]) + (products.length ? '<h2>Discover our dresses</h2>' + productList(products.slice(0, 8), true, false) : '') +
      '<h2>The Atelier Journal</h2>' + (posts.length ? blogList(posts.slice(0, 4)) : '<p>' + link('/blog', 'Read our fabric, sizing and fashion guides') + '</p>') +
      '<p>' + link('/faq', 'Find answers about sizes, orders and delivery') + '</p></section>';
    case 'product': return renderProduct(product, selection, products, shippingConfig);
    case 'collections': {
      const info = getCollectionSeoData(category);
      const filtered = products.filter(p => matchesCategory(p, normalizeCollectionSlug(category)));
      return '<section><h1>' + esc(info.h1) + '</h1><p class="seo-lede">' + esc(info.intro) +
        '</p><h2>Current styles</h2>' + productList(filtered, true) + renderCollectionGuide(normalizeCollectionSlug(category), products) +
        '<p>' + link('/collections', 'All collections') + ' · ' + link('/faq', 'Shopping and size guide FAQs') + '</p></section>';
    }
    case 'blog': return '<section class="seo-readable"><h1>The Atelier Journal</h1>' +
      '<p>Pakistani fashion, fabric, styling and practical shopping guides from YASRAF Textiles.</p>' + blogList(posts) + '</section>';
    case 'blog-post': return renderBlogPost(blogPost);
    case 'faq': return renderFaq(shippingConfig);
    case 'about': return renderAbout();
    case 'contact': return renderContact();
    case 'shipping': return renderShipping(shippingConfig);
    default: return '<section class="seo-readable"><h1>Page not found</h1><p>This article or page is no longer available.</p><p>' +
      link('/collections', 'Browse current collections') + ' · ' + link('/blog', 'Visit the journal') + '</p></section>';
  }
}

const PUBLIC_NAV = [
  { href: '/', label: 'YASRAF' }, { href: '/collections', label: 'Collections' },
  { href: '/blog', label: 'Journal' }, { href: '/about', label: 'About' },
  { href: '/faq', label: 'FAQs' }, { href: '/shipping', label: 'Delivery' },
  { href: '/contact', label: 'Contact' }
];

// Initial HTML is served identically to every visitor, not only crawlers.
// React replaces this lightweight, accessible snapshot when the app mounts.
export function renderInitialContent(state) {
  return '<div class="seo-entry"><nav aria-label="Store navigation">' + PUBLIC_NAV.map(item =>
    link(item.href, item.label)).join(' ') + '</nav><main>' + pageContent(state) +
    '</main><footer><p>YASRAF Textiles · ' + link('/contact', 'Customer care') +
    ' · ' + link('/shipping', 'Delivery & exchange') + '</p></footer></div>';
}

const FALLBACK_STYLE = `<style id="initial-content-style">
  /* Preserve readable HTML with JS off or if the application fails to boot. */
  @media (scripting: enabled) {
    @keyframes yasraf-snapshot { from { visibility:hidden } to { visibility:visible } }
    @keyframes yasraf-boot { from { visibility:visible } to { visibility:hidden } }
    .seo-entry { animation:yasraf-snapshot 4s steps(1,end) }
    .seo-entry::before { content:"";position:fixed;inset:0;z-index:10;background:white url(/yasraf-logo.svg) center/136px auto no-repeat;visibility:hidden;animation:yasraf-boot 4s steps(1,end) }
  }
  .seo-entry{background:#fff;color:#26221e;font:16px/1.65 system-ui,sans-serif;min-height:100vh}
  .seo-entry nav{display:flex;flex-wrap:wrap;gap:1rem;padding:1.2rem max(5vw,1rem);border-bottom:1px solid #e6ded3}
  .seo-entry a{color:#55432d;text-decoration:underline;text-underline-offset:3px}
  .seo-entry main{max-width:1120px;margin:auto;padding:2.5rem 1.2rem 4rem}
  .seo-entry h1,.seo-entry h2,.seo-entry h3{font-family:Georgia,serif;font-weight:400;line-height:1.25}
  .seo-entry h1{font-size:clamp(2rem,4vw,3.2rem);margin:0 0 1rem}
  .seo-entry h2{font-size:1.6rem;margin:1.8rem 0 .6rem}.seo-entry h3{font-size:1.2rem;margin:.65rem 0}
  .seo-entry p{margin:.75rem 0}.seo-entry .seo-lede{color:#5e574e;font-size:1.15rem}
  .seo-entry .seo-readable,.seo-entry .seo-editorial{max-width:840px;margin:auto}
  .seo-entry .seo-price{font-size:1.4rem;font-weight:600}.seo-entry .seo-eyebrow,.seo-entry .seo-byline{font-size:.85rem;color:#6b6258}
  .seo-entry .seo-product{display:grid;grid-template-columns:1fr 1fr;gap:2rem;align-items:start}
  .seo-entry .seo-photo,.seo-entry .seo-cover,.seo-entry .seo-editorial-body img{display:block;width:100%;max-height:700px;object-fit:contain;background:#f8f4ee}
  .seo-entry .seo-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:1rem;list-style:none;padding:0}
  .seo-entry .seo-grid li{border:1px solid #e8e1d8;padding:.7rem}.seo-entry .seo-grid .seo-photo{aspect-ratio:4/5}
  .seo-entry .seo-articles{list-style:none;padding:0}.seo-entry .seo-articles li{border-bottom:1px solid #e6ded3;padding:.8rem 0}
  .seo-entry .seo-links{display:flex;flex-wrap:wrap;gap:.5rem 1rem;padding:0;list-style:none}
  .seo-entry dl{display:grid;grid-template-columns:minmax(100px,auto) 1fr;gap:.5rem 1rem}.seo-entry dt{font-weight:600}.seo-entry dd{margin:0}
  .seo-entry .seo-button{display:inline-block;background:#211c17;color:white;padding:.7rem 1rem;text-decoration:none}
  .seo-entry .seo-editorial-body{overflow-wrap:anywhere}.seo-entry table{width:100%;border-collapse:collapse;display:block;overflow-x:auto}
  .seo-entry th,.seo-entry td{padding:.55rem;border:1px solid #dfd8ce;text-align:left}.seo-entry th{background:#f4efe8}
  .seo-entry footer{padding:1rem max(5vw,1rem);border-top:1px solid #e6ded3}
  @media(max-width:640px){.seo-entry .seo-product{grid-template-columns:1fr}.seo-entry main{padding-top:1.5rem}}
</style>`;

function jsonForScript(data) {
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

function metaTag(attribute, key, value) {
  return '<meta ' + attribute + '="' + esc(key) + '" content="' + esc(value) + '">';
}

export function renderPageHtml(template, state, { shellOnly = false, metadataOverride = null } = {}) {
  const metadata = metadataOverride || getSeoMetadata(state);
  if (!metadata || !/<\/head>/i.test(template) || !/<div\s+id=["']root["']\s*>\s*<\/div>/i.test(template)) {
    throw new Error('Invalid application HTML template.');
  }
  // Replace precisely the managed head fields, keeping the original asset tags,
  // fonts, favicon and other build output intact.
  let html = template.replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi, '')
    .replace(/<meta\b[^>]*(?:name|property)=["'](?:description|keywords|robots|og:[^"']+|twitter:[^"']+)["'][^>]*>/gi, '')
    .replace(/<link\b[^>]*rel=["']canonical["'][^>]*>/gi, '')
    .replace(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi, '');
  const head = [
    '<title>' + esc(metadata.title) + '</title>',
    metaTag('name', 'description', metadata.description),
    metaTag('name', 'robots', metadata.robots),
    '<link rel="canonical" href="' + esc(metadata.canonicalUrl) + '">',
    ...Object.entries({
      'og:title': metadata.title, 'og:description': metadata.description, 'og:url': metadata.canonicalUrl,
      'og:image': metadata.ogImage, 'og:type': metadata.ogType, 'og:site_name': BRAND_CONFIG.name
    }).map(([key, value]) => metaTag('property', key, value)),
    ...Object.entries({
      'twitter:card': 'summary_large_image', 'twitter:title': metadata.title,
      'twitter:description': metadata.description, 'twitter:image': metadata.ogImage
    }).map(([key, value]) => metaTag('name', key, value)),
    metadata.jsonLdData ? '<script id="dynamic-jsonld" type="application/ld+json">' +
      jsonForScript(metadata.jsonLdData) + '</script>' : '',
    shellOnly ? '' : FALLBACK_STYLE
  ].join('\n');
  html = html.replace(/<\/head>/i, () => head + '\n</head>');
  if (!shellOnly) {
    html = html.replace(/<div\s+id=["']root["']\s*>\s*<\/div>/i, () =>
      '<div id="root">' + renderInitialContent(state) + '</div>');
  }
  return html;
}
