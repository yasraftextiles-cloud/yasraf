// Shared metadata for the storefront, initial HTML and dynamic sitemap.
import { BRAND_CONFIG } from '../data/brandConfig.js';
import { getCategoryLabel } from '../data/categories.js';
import { BRAND_SUMMARY, EXCHANGE_COURIER, getSiteFaqs } from '../data/seoContent.js';
import { getPublicProductFacts, plainText, designName } from './publicProductFacts.js';
import { deliveryTimeSchema, normalizeShippingConfig, shippingForSubtotal } from './shippingConfig.js';
import { getDefaultDisplayPrice } from './variantPricing.js';
import { getProductSearchTitle } from './catalogDiscovery.js';
import { getPackageMode, getPackagePrice, getPackageOptions, getProductSelection, packageContents, packageDescription, packageGroupId, packageOfferId, packageLabel, packageProductName, productSelectionQuery } from './packagePricing.js';

export const PRODUCTION_DOMAIN = BRAND_CONFIG.productionDomain;

export function getProductSlug(product) {
  if (!product) return '';
  if (typeof product.slug === 'string' && product.slug.trim()) return product.slug.toLowerCase().trim();
  if (product.title) {
    return product.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '') || product.id || '';
  }
  return product.id || '';
}

export function findProductBySlug(products = [], slugOrId = '') {
  if (!slugOrId || !Array.isArray(products)) return null;
  const clean = String(slugOrId).toLowerCase().trim();
  return products.find(p => p.id?.toLowerCase() === clean || p.slug?.toLowerCase() === clean || getProductSlug(p) === clean) || null;
}

export function isValidSeoSlug(value) {
  return typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && value.length <= 200;
}

export function normalizeCollectionSlug(category = 'all') {
  const slug = String(category || 'all').trim().toLowerCase().replace(/\s+/g, '-');
  if (slug === 'winter') return 'winter-collection';
  if (slug === 'formal') return 'party-wear';
  // Former unstitched landing page: YASRAF sells stitched clothing only.
  if (slug === 'unstitched') return 'ready-to-wear';
  if (slug === 'ready-to-wear-under-3000') return 'under-3000';
  return slug || 'all';
}

export const COLLECTION_SEO_DATA = {
  all: {
    title: "Women's Clothing Collections Pakistan | YASRAF Textiles",
    description: "Explore Pakistani women's clothing at YASRAF Textiles, from coordinated printed ready-to-wear suits to luxury prêt, festive and seasonal dresses.",
    h1: 'All Collections',
    intro: 'Discover our current clothing collections. Compare actual product photos, fabrics, prices and sizes to find the right outfit for your day or occasion.',
    canonicalPath: '/collections'
  },
  'ready-to-wear': {
    title: 'Ready to Wear Dresses in Pakistan | Stitched Suits | YASRAF',
    description: 'Shop stitched ready-to-wear dresses in Pakistan at YASRAF. Compare printed two-piece and three-piece suits, fabrics, listed prices and available sizes.',
    h1: 'Ready to Wear Dresses in Pakistan',
    intro: 'Shop Pakistani stitched two-piece and three-piece designs for everyday dressing and gatherings. Compare current prints, fabric descriptions, package details and measurements before ordering.',
    canonicalPath: '/collections/ready-to-wear'
  },
  'luxury-pret': {
    title: 'Luxury Pret Pakistan | Embroidered & Stitched Suits | YASRAF',
    description: 'Explore affordable luxury prêt dresses in Pakistan at YASRAF. Shop stitched embroidered and printed suits for weddings, dinners and festive gatherings.',
    h1: 'Luxury Prêt Dresses in Pakistan',
    intro: 'Discover Pakistani luxury prêt with refined embroidery, distinctive prints and coordinated silhouettes. Compare silk, slub and other listed fabrics, current prices and fit for dinners, wedding celebrations and special occasions.',
    canonicalPath: '/collections/luxury-pret'
  },
  'party-wear': {
    title: "Party Wear Dresses in Pakistan | Women's Formal Suits | YASRAF",
    description: "Shop Pakistani party wear and formal stitched suits for women. Discover embroidered and printed YASRAF designs, colours, sizes and current prices.",
    h1: 'Party Wear & Formal Dresses in Pakistan',
    intro: 'Find dresses for celebrations, dinners and family gatherings. Choose from the current prints, colours and details, and review the fabric and fit information for each article.',
    canonicalPath: '/collections/party-wear'
  },
  'winter-collection': {
    title: "Winter Dresses for Women in Pakistan | YASRAF Textiles",
    description: 'Shop stitched winter suits for women in Pakistan, including listed Kotrai, slub and Khaddar Silk designs. Compare outfits, prices, sizes and fabrics.',
    h1: 'Winter Dresses for Women in Pakistan',
    intro: 'Browse our seasonal stitched suits and compare actual fabrics, prints, embroidery and layers for the cooler months. Choose your preferred size and check the garment details for each design.',
    canonicalPath: '/collections/winter-collection'
  },
  festive: {
    title: "Festive Wear in Pakistan | Women's Stitched Suits | YASRAF",
    description: 'Discover Pakistani festive wear for women. Shop YASRAF embroidered and printed stitched suits for Eid, family gatherings and celebrations.',
    h1: 'Festive Wear for Women in Pakistan',
    intro: 'Explore stitched festive suits for Eid, family visits, dinners and celebrations. Compare coordinated prints, embroidered details, dupattas, current prices and sizes to find the right outfit.',
    canonicalPath: '/collections/festive'
  },
  'the-edit': {
    title: "The Signature Edit | Women's Fashion Pakistan | YASRAF",
    description: "Browse YASRAF's curated Signature Edit of Pakistani women's clothing, designs and coordinated sets.",
    h1: 'The Signature Edit',
    intro: 'A curated selection of current YASRAF designs, with details of fabrics, prints, colours and sizes on each product page.',
    canonicalPath: '/collections/the-edit'
  },
  'best-sellers': {
    title: "Best-Selling Women's Dresses Pakistan | YASRAF Textiles",
    description: "Explore YASRAF's current best-selling women's clothing selection and view product details and pricing.",
    h1: 'Best Sellers',
    intro: 'Explore our selection of popular styles when available, and compare the current designs, prices and sizes.',
    canonicalPath: '/collections/best-sellers'
  },
  'new-in': {
    title: "New Arrivals: Pakistani Women's Dresses | YASRAF Textiles",
    description: "Discover the latest YASRAF women's dresses, printed sets and new ready-to-wear styles in Pakistan.",
    h1: 'New Arrivals',
    intro: 'Explore the latest additions to the YASRAF collection. Check each article for the current price and size availability.',
    canonicalPath: '/collections/new-in'
  },
  summer: {
    title: "Women's Summer Dresses & Lawn Suits Pakistan | YASRAF",
    description: "Browse YASRAF summer clothing for women, including available lawn and lightweight styles. View fabric and product details.",
    h1: 'Summer Collection',
    intro: 'Explore seasonal styles for warmer days. Use the individual fabric description and product details to choose your preferred outfit.',
    canonicalPath: '/collections/summer'
  },
  sale: {
    title: "Women's Clothing Sale in Pakistan | YASRAF Textiles",
    description: "Explore current sale prices on selected YASRAF Pakistani women's dresses, ready-to-wear outfits and luxury prêt.",
    h1: 'Sale',
    intro: 'Shop selected YASRAF styles at their current listed sale prices. Offers and size availability may change; check the product page before ordering.',
    canonicalPath: '/collections/sale'
  },
  'under-3000': {
    title: 'Ready to Wear Dresses Under Rs. 3000 in Pakistan | YASRAF',
    description: 'Shop YASRAF stitched ready-to-wear designs with current listed prices under Rs. 3,000. Compare printed suits, sizes and package details in Pakistan.',
    h1: 'Ready to Wear Dresses Under Rs. 3,000',
    intro: 'Find current stitched ready-to-wear designs with listed prices below Rs. 3,000. Check the garment’s specific two-piece or three-piece package details before placing an order.',
    canonicalPath: '/collections/under-3000'
  },
  'slub-silk': {
    title: 'Slub Silk Suits for Women in Pakistan | YASRAF Textiles',
    description: 'Shop stitched Slub Silk suits at YASRAF. Explore floral prints, coordinated trousers, dupatta options and current listed prices in Pakistan.',
    h1: 'Slub Silk Suits in Pakistan',
    intro: 'Explore stitched suits explicitly listed as Slub Silk, with distinctive colours, floral and geometric prints, and coordinated garment details.',
    canonicalPath: '/collections/slub-silk'
  },
  kotrai: {
    title: 'Kotrai Suits for Women in Pakistan | Stitched Dresses | YASRAF',
    description: 'Explore YASRAF Kotrai stitched suits in Pakistan, including printed and embroidered three-piece designs for everyday and seasonal gatherings.',
    h1: 'Kotrai Suits for Women in Pakistan',
    intro: 'Discover our stitched outfits listed in Kotrai fabric, from coordinated floral prints to more detailed embroidered designs. Review each set’s trousers, dupatta and garment details.',
    canonicalPath: '/collections/kotrai'
  },
  'khaddar-silk': {
    title: 'Khaddar Silk Suits in Pakistan | YASRAF Textiles',
    description: 'Explore YASRAF outfits listed as Khaddar Silk. Compare actual stitched designs, available sizes, package details and current prices.',
    h1: 'Khaddar Silk Suits in Pakistan',
    intro: 'Shop our current stitched designs explicitly listed as Khaddar Silk. Check the garment-specific fabric label, print and detailing before choosing your outfit.',
    canonicalPath: '/collections/khaddar-silk'
  }
};

// Backward-compatible alias used by the client collection page.
COLLECTION_SEO_DATA.winter = COLLECTION_SEO_DATA['winter-collection'];

export function getCollectionSeoData(category = 'all') {
  const slug = normalizeCollectionSlug(category);
  if (Object.hasOwn(COLLECTION_SEO_DATA, slug)) return COLLECTION_SEO_DATA[slug];
  if (!isValidSeoSlug(slug)) return COLLECTION_SEO_DATA.all;
  const name = getCategoryLabel(slug);
  return {
    title: name + " | Women's Clothing Pakistan | YASRAF",
    description: 'Browse the current ' + name + ' collection at YASRAF Textiles. View product photos, prices and available sizes.',
    h1: name,
    intro: 'Explore the available ' + name + ' styles and review individual product details.',
    canonicalPath: '/collections/' + slug
  };
}

export function absoluteImageUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value, PRODUCTION_DOMAIN + '/');
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

export function getProductImages(product = {}) {
  const candidates = [product.image, ...(Array.isArray(product.images) ? product.images : []),
    ...(Array.isArray(product.gallery) ? product.gallery : []), product.secondaryImage];
  return [...new Set(candidates.map(absoluteImageUrl).filter(Boolean))];
}

function excerpt(value, length = 160) {
  const text = plainText(value);
  if (text.length <= length) return text;
  const clipped = text.slice(0, length - 1);
  const breakAt = clipped.lastIndexOf(' ');
  return (breakAt > length / 2 ? clipped.slice(0, breakAt) : clipped).trim() + '…';
}

function positivePrice(value) {
  return value !== null && value !== '' && Number.isFinite(Number(value)) && Number(value) > 0;
}

function offerPolicies(price, shippingConfig) {
  const shipping = normalizeShippingConfig(shippingConfig);
  const rate = shippingForSubtotal(price, 1, shipping);
  const deliveryTime = deliveryTimeSchema(shipping.deliveryTimeline);
  return {
    shippingDetails: {
      '@type': 'OfferShippingDetails',
      shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'PK' },
      shippingRate: { '@type': 'MonetaryAmount', currency: 'PKR', value: rate },
      ...(deliveryTime ? { deliveryTime } : {}),
      shippingSettingsLink: PRODUCTION_DOMAIN + '/shipping',
      description: 'Free delivery in Pakistan on orders of Rs. ' + shipping.freeShippingThreshold.toLocaleString('en-PK') + ' or more.'
    },
    hasMerchantReturnPolicy: {
      '@type': 'MerchantReturnPolicy',
      applicableCountry: 'PK',
      returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
      merchantReturnDays: 7,
      returnMethod: 'https://schema.org/ReturnByMail',
      returnFees: 'https://schema.org/ReturnFeesCustomerResponsibility',
      refundType: 'https://schema.org/ExchangeRefund',
      description: 'Exchange only within 7 days of delivery. No cash refunds. ' + EXCHANGE_COURIER,
      merchantReturnLink: PRODUCTION_DOMAIN + '/shipping'
    }
  };
}

export function getProductJsonLd(product, selection = null, shippingConfig) {
  if (!product) return null;
  const canonical = PRODUCTION_DOMAIN + '/products/' + getProductSlug(product);
  const facts = getPublicProductFacts(product);
  const images = getProductImages(product);
  const variant = selection?.variant;
  const code = selection?.packageCode;
  const exactSelection = Boolean(variant?.id && code && code !== 'standard');
  const price = exactSelection ? getPackagePrice(product, variant, code) : getDefaultDisplayPrice(product);
  const url = exactSelection ? canonical + productSelectionQuery(variant, code) : canonical;
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    '@id': exactSelection ? canonical + '#offer-' + packageOfferId(variant,code) : canonical + '#product',
    name: exactSelection ? `${packageProductName(product,code)} — ${variant.size}, ${variant.color}` : plainText(product.title),
    url,
    description: (exactSelection ? packageDescription(product,code) : facts.description) || plainText(product.title) + ' by YASRAF Textiles',
    brand: { '@type': 'Brand', name: 'YASRAF Textiles' }
  };
  if (images.length) schema.image = images;
  if (product.sku) schema.sku = String(product.sku);
  if (facts.fabric) schema.material = facts.fabric;
  if (facts.colors.length) schema.color = facts.colors;
  if (facts.sizes.length) schema.size = facts.sizes;
  if (product.categoryLabel) schema.category = plainText(product.categoryLabel);
  if (exactSelection) {
    schema.productID = packageOfferId(variant, code);
    if (variant.sku) schema.sku = String(variant.sku);
    schema.size = variant.size;
    schema.color = variant.color;
    schema.additionalProperty = { '@type': 'PropertyValue', name: 'Package', value: packageLabel(code) + ': ' + packageContents(code) };
  }
  if (positivePrice(price)) {
    schema.offers = {
      '@type': 'Offer',
      url,
      priceCurrency: 'PKR',
      price,
      ...offerPolicies(price, shippingConfig),
      itemCondition: 'https://schema.org/NewCondition',
      seller: { '@type': 'Organization', '@id': PRODUCTION_DOMAIN + '/#organization', name: 'YASRAF Textiles' }
    };
    if (exactSelection) {
      schema.offers.availability = 'https://schema.org/' + (Number(variant.stock) > 0 ? 'InStock' : 'OutOfStock');
    } else if (typeof product.inStock === 'boolean') {
      schema.offers.availability = 'https://schema.org/' + (product.inStock ? 'InStock' : 'OutOfStock');
    }
  }
  return schema;
}

// A package is a distinct garment set, not another size or color. Each
// package has its own group of actual size/color variants and exact URL.
export function getProductVariantGroups(product, selection = getProductSelection(product), shippingConfig) {
  const canonical = PRODUCTION_DOMAIN + '/products/' + getProductSlug(product);
  const facts = getPublicProductFacts(product);
  const variants = (product.variants || product.product_variants || []).filter(v => v.id && v.size && v.color);
  if (getPackageMode(product) === 'standard' || !variants.length) return [getProductJsonLd(product, null, shippingConfig)];
  const options = getPackageOptions(product,selection.variant).map(o=>o.code);
  const codes = [selection.packageCode, ...options.filter(c=>c!==selection.packageCode)].filter(Boolean);
  return codes.map(code => {
    const rows = variants.filter(v => positivePrice(getPackagePrice(product,v,code)));
    const hasVariant = rows.map(v => getProductJsonLd(product,{variant:v,packageCode:code},shippingConfig));
    if (!hasVariant.length) return null;
    const variesBy = [new Set(rows.map(v=>v.size)).size>1 && 'https://schema.org/size',new Set(rows.map(v=>v.color)).size>1 && 'https://schema.org/color'].filter(Boolean);
    if (!variesBy.length) return hasVariant[0];
    return {
      '@type': 'ProductGroup', '@id': canonical + '#group-' + code,
      productGroupID: packageGroupId(product,code), name: packageProductName(product,code),
      url: canonical + productSelectionQuery(null,code),
      description: packageDescription(product,code), brand: {'@type':'Brand',name:'YASRAF Textiles'},
      ...(facts.fabric ? {material:facts.fabric} : {}), image: getProductImages(product), variesBy, hasVariant
    };
  }).filter(Boolean);
}

export function getOrganizationAndWebsiteJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': PRODUCTION_DOMAIN + '/#organization',
        name: BRAND_CONFIG.name,
        url: PRODUCTION_DOMAIN + '/',
        logo: PRODUCTION_DOMAIN + '/yasraf-logo.svg',
        description: BRAND_SUMMARY,
        sameAs: ['instagram', 'facebook', 'tiktok', 'snapchat'].map(key => BRAND_CONFIG.socialLinks[key]).filter(Boolean),
        contactPoint: {
          '@type': 'ContactPoint',
          telephone: BRAND_CONFIG.whatsappDisplay,
          email: BRAND_CONFIG.contactEmail,
          contactType: 'customer service',
          areaServed: 'PK',
          availableLanguage: ['en', 'ur']
        }
      },
      {
        '@type': 'WebSite',
        '@id': PRODUCTION_DOMAIN + '/#website',
        name: BRAND_CONFIG.name,
        url: PRODUCTION_DOMAIN + '/',
        publisher: { '@id': PRODUCTION_DOMAIN + '/#organization' }
      }
    ]
  };
}

function breadcrumb(items) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: [{ name: 'Home', path: '/' }, ...items].map(({ name, path }, index) => ({
      '@type': 'ListItem', position: index + 1, name, item: PRODUCTION_DOMAIN + path
    }))
  };
}

function graph(...nodes) {
  return { '@context': 'https://schema.org', '@graph': nodes.filter(Boolean).map(({ '@context': omitted, ...node }) => node) };
}

// This is pure data. The same metadata is used on the server and during client navigation.
export function getSeoMetadata({
  page = 'home', product = null, category = 'all', blogPost = null, collectionIndexable = true, shippingConfig, selection
} = {}) {
  if (page === 'catalog-loading' || (page === 'product' && !product) ||
      (page === 'blog-post' && !blogPost)) return null;

  let title = "YASRAF Textiles | Stitched Women's Clothing in Pakistan";
  let description = BRAND_SUMMARY + ' Discover the current collections online.';
  let canonicalPath = '/';
  let robots = 'index, follow';
  let ogType = 'website';
  let ogImage = PRODUCTION_DOMAIN + '/favicon-512x512.png';
  let jsonLdData = null;

  if (page === 'home') {
    jsonLdData = getOrganizationAndWebsiteJsonLd();
  } else if (page === 'product') {
    const name = plainText(product.title);
    const selected = selection || getProductSelection(product);
    const facts = getPublicProductFacts(product, selected.packageCode);
    const slug = getProductSlug(product);
    title = getProductSearchTitle(product);
    const price = getPackagePrice(product, selected.variant, selected.packageCode);
    const pieces = packageLabel(selected.packageCode);
    if (pieces && price) {
      const contents = selected.packageCode === '2pc' ? 'shirt and trousers only' : 'shirt, trousers and dupatta';
      const intro = [designName(product).replace(/\s+suit$/i, ''), pieces, facts.fabric, 'suit'].filter(Boolean).join(' ');
      const cost = 'Rs. ' + price.toLocaleString('en-PK');
      const colour = plainText(selected.variant?.color);
      const shade = colour && !/^(original|default|standard)$/i.test(colour) ? ' in ' + colour : '';
      const summary = intro + shade + ' for ' + cost + '. Stitched ' + contents + '.';
      description = excerpt(summary + (summary.length <= 133 ? ' Shop YASRAF in Pakistan.' : ''));
    } else {
      description = excerpt(facts.description || ('Shop ' + name + ' by YASRAF. View current price, sizes and product details in Pakistan.'));
    }
    canonicalPath = '/products/' + slug;
    ogType = 'product';
    ogImage = getProductImages(product)[0] || ogImage;
    const categoryInfo = getCollectionSeoData(product.category || 'all');
    const trail = [{ name: 'Collections', path: '/collections' }];
    if (categoryInfo.canonicalPath !== '/collections') trail.push({ name: categoryInfo.h1, path: categoryInfo.canonicalPath });
    trail.push({ name, path: canonicalPath });
    jsonLdData = graph(...getProductVariantGroups(product,selected,shippingConfig), breadcrumb(trail));
    if (product.isPublished === false || product.is_published === false) robots = 'noindex, nofollow';
  } else if (page === 'collections') {
    const info = getCollectionSeoData(category);
    title = info.title;
    description = info.description;
    canonicalPath = info.canonicalPath;
    if (!collectionIndexable) robots = 'noindex, follow';
    const trail = [{ name: 'Collections', path: '/collections' }];
    if (canonicalPath !== '/collections') trail.push({ name: info.h1, path: canonicalPath });
    jsonLdData = graph({
      '@type': 'CollectionPage', name: info.h1, url: PRODUCTION_DOMAIN + canonicalPath,
      description, isPartOf: { '@id': PRODUCTION_DOMAIN + '/#website' }
    }, breadcrumb(trail));
  } else if (page === 'blog') {
    title = 'The Atelier Journal | Pakistani Fashion & Fabric Guides | YASRAF';
    description = 'Read YASRAF styling, fabric, garment care and shopping guides for Pakistani women’s clothing. Explore our latest articles and featured dresses.';
    canonicalPath = '/blog';
    jsonLdData = graph({
      '@type': 'Blog', name: 'The Atelier Journal', url: PRODUCTION_DOMAIN + '/blog',
      description, publisher: { '@id': PRODUCTION_DOMAIN + '/#organization' }
    }, breadcrumb([{ name: 'Journal', path: '/blog' }]));
  } else if (page === 'blog-post') {
    const blogTitle = plainText(blogPost.title);
    const seoTitle = plainText(blogPost.seo_title);
    title = seoTitle ? (/yasraf/i.test(seoTitle) ? seoTitle : seoTitle + ' | YASRAF Textiles') : blogTitle + ' | YASRAF Textiles';
    description = excerpt(blogPost.seo_description || blogPost.excerpt || blogTitle + ' — YASRAF Atelier Journal.');
    canonicalPath = '/blog/' + blogPost.slug;
    ogType = 'article';
    robots = blogPost.status === 'published' ? 'index, follow' : 'noindex, nofollow';
    ogImage = absoluteImageUrl(blogPost.social_image_url || blogPost.cover_image_url) || ogImage;
    const author = plainText(blogPost.author_name) || 'YASRAF Atelier Editorial';
    jsonLdData = graph({
      '@type': 'BlogPosting',
      '@id': PRODUCTION_DOMAIN + canonicalPath + '#article',
      headline: blogTitle,
      description,
      image: [ogImage],
      datePublished: blogPost.published_at || blogPost.created_at,
      dateModified: blogPost.updated_at || blogPost.published_at || blogPost.created_at,
      author: { '@type': /yasraf/i.test(author) ? 'Organization' : 'Person', name: author },
      publisher: { '@type': 'Organization', '@id': PRODUCTION_DOMAIN + '/#organization', name: BRAND_CONFIG.name,
        logo: { '@type': 'ImageObject', url: PRODUCTION_DOMAIN + '/yasraf-logo.svg' } },
      mainEntityOfPage: { '@type': 'WebPage', '@id': PRODUCTION_DOMAIN + canonicalPath }
    }, breadcrumb([{ name: 'Journal', path: '/blog' }, { name: blogTitle, path: canonicalPath }]));
  } else if (page === 'about') {
    title = "About YASRAF Textiles | Pakistani Women's Clothing Manufacturer";
    description = BRAND_SUMMARY + ' Learn about our own manufacturing unit, clothing and design approach.';
    canonicalPath = '/about';
    jsonLdData = graph(...getOrganizationAndWebsiteJsonLd()['@graph'], {
      '@type': 'AboutPage', name: 'About YASRAF Textiles', url: PRODUCTION_DOMAIN + '/about',
      mainEntity: { '@id': PRODUCTION_DOMAIN + '/#organization' }
    }, breadcrumb([{ name: 'About', path: '/about' }]));
  } else if (page === 'contact') {
    title = 'Contact & Customer Care | YASRAF Textiles';
    description = 'Contact YASRAF Textiles for product details, size guidance, order enquiries and delivery assistance in Pakistan.';
    canonicalPath = '/contact';
    jsonLdData = graph({
      '@type': 'ContactPage', name: 'Contact YASRAF Textiles', url: PRODUCTION_DOMAIN + canonicalPath,
      mainEntity: { '@id': PRODUCTION_DOMAIN + '/#organization' }
    }, breadcrumb([{ name: 'Contact', path: '/contact' }]));
  } else if (page === 'shipping') {
    title = 'Delivery, Cash on Delivery & Exchange Policy | YASRAF';
    description = 'Read the YASRAF Textiles delivery, cash-on-delivery and seven-day exchange policy for orders in Pakistan.';
    canonicalPath = '/shipping';
    jsonLdData = graph({ '@type': 'WebPage', name: 'Delivery & Exchange Policy', url: PRODUCTION_DOMAIN + canonicalPath, description },
      breadcrumb([{ name: 'Delivery & Exchange', path: '/shipping' }]));
  } else if (page === 'faq') {
    title = 'Frequently Asked Questions: Sizing, Orders & Delivery | YASRAF';
    description = 'Find answers about YASRAF sizes, Pakistani two-piece and three-piece dresses, fabrics, cash on delivery and exchanges.';
    canonicalPath = '/faq';
    // Adds semantic meaning, not a claim of eligibility for Google's discontinued FAQ rich result.
    jsonLdData = graph({
      '@type': 'FAQPage', name: 'YASRAF Frequently Asked Questions', url: PRODUCTION_DOMAIN + canonicalPath,
      mainEntity: getSiteFaqs(shippingConfig).map(item => ({
        '@type': 'Question', name: item.question,
        acceptedAnswer: { '@type': 'Answer', text: item.answer }
      }))
    }, breadcrumb([{ name: 'Frequently Asked Questions', path: '/faq' }]));
  } else if (['login', 'register', 'forgot-password', 'reset-password', 'auth-callback', 'account', 'admin', 'checkout'].includes(page)) {
    title = (page === 'checkout' ? 'Express Checkout' : page.replace(/-/g, ' ')) + ' | YASRAF Textiles';
    description = 'Secure client area for YASRAF Textiles.';
    canonicalPath = '/' + page;
    robots = 'noindex, follow';
  } else {
    title = 'Page Not Found | YASRAF Textiles';
    description = 'The requested page could not be found on YASRAF Textiles.';
    canonicalPath = '/404';
    robots = 'noindex, nofollow';
  }

  return {
    title, description, canonicalPath, canonicalUrl: PRODUCTION_DOMAIN + canonicalPath,
    robots, ogType, ogImage, jsonLdData
  };
}

export function updateDocumentSeo(options) {
  const meta = getSeoMetadata(options);
  if (!meta || typeof document === 'undefined') return;
  const { title, description, canonicalUrl, robots, ogType, ogImage, jsonLdData } = meta;
  document.title = title;
  const setMetaTag = (attributeName, attributeValue, content) => {
    let el = document.querySelector(`meta[${attributeName}="${attributeValue}"]`);
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attributeName, attributeValue);
      document.head.appendChild(el);
    }
    el.setAttribute('content', content);
  };
  setMetaTag('name', 'description', description);
  setMetaTag('name', 'robots', robots);
  let canonicalEl = document.querySelector('link[rel="canonical"]');
  if (!canonicalEl) {
    canonicalEl = document.createElement('link');
    canonicalEl.setAttribute('rel', 'canonical');
    document.head.appendChild(canonicalEl);
  }
  canonicalEl.setAttribute('href', canonicalUrl);
  setMetaTag('property', 'og:title', title);
  setMetaTag('property', 'og:description', description);
  setMetaTag('property', 'og:url', canonicalUrl);
  setMetaTag('property', 'og:type', ogType);
  setMetaTag('property', 'og:image', ogImage);
  setMetaTag('property', 'og:site_name', BRAND_CONFIG.name);
  setMetaTag('name', 'twitter:card', 'summary_large_image');
  setMetaTag('name', 'twitter:title', title);
  setMetaTag('name', 'twitter:description', description);
  setMetaTag('name', 'twitter:image', ogImage);
  // Use the same script element supplied by the initial HTML. Never leave a stale page schema behind.
  let scriptEl = document.getElementById('dynamic-jsonld');
  if (jsonLdData) {
    if (!scriptEl) {
      scriptEl = document.createElement('script');
      scriptEl.id = 'dynamic-jsonld';
      scriptEl.type = 'application/ld+json';
      document.head.appendChild(scriptEl);
    }
    scriptEl.textContent = JSON.stringify(jsonLdData);
  } else {
    scriptEl?.remove();
  }
}
