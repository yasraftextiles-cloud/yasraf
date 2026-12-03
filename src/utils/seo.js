// Shared metadata for the storefront, initial HTML and dynamic sitemap.
import { BRAND_CONFIG } from '../data/brandConfig.js';
import { getCategoryLabel } from '../data/categories.js';
import { BRAND_SUMMARY, getSiteFaqs } from '../data/seoContent.js';
import { getPublicProductFacts, plainText } from './publicProductFacts.js';
import { getDefaultDisplayPrice } from './variantPricing.js';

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
    title: "Women's Ready to Wear Dresses in Pakistan | YASRAF Textiles",
    description: "Shop women's ready-to-wear dresses in Pakistan. Discover printed two-piece and three-piece suits, coordinated outfits and current prices at YASRAF.",
    h1: 'Ready to Wear Collection',
    intro: 'Explore coordinated Pakistani ready-to-wear outfits, including printed two-piece and three-piece designs. Check the individual size guide, fabric details and available options before ordering.',
    canonicalPath: '/collections/ready-to-wear'
  },
  unstitched: {
    title: "Unstitched Suits for Women in Pakistan | YASRAF Textiles",
    description: "Browse the current availability of YASRAF unstitched women's suits and check the individual fabric and package details.",
    h1: 'Unstitched Collection',
    intro: 'Browse unstitched styles when available. Check each product description to confirm the fabric, pieces included and tailoring requirements.',
    canonicalPath: '/collections/unstitched'
  },
  'luxury-pret': {
    title: "Luxury Prêt Dresses in Pakistan | YASRAF Textiles",
    description: "Explore YASRAF luxury prêt, coordinated Pakistani women's dresses and detailed designs for formal and special occasions.",
    h1: 'Luxury Prêt Collection',
    intro: 'Discover refined Pakistani clothing for dinners, gatherings and special occasions. Explore the photographs and garment details of each article to choose a design that suits your style.',
    canonicalPath: '/collections/luxury-pret'
  },
  'party-wear': {
    title: "Party Wear & Formal Dresses for Women Pakistan | YASRAF",
    description: "Discover YASRAF party wear and formal Pakistani dresses for women. Compare designs, colours, sizes and current prices.",
    h1: 'Party Wear & Formals',
    intro: 'Find dresses for celebrations, dinners and family gatherings. Choose from the current prints, colours and details, and review the fabric and fit information for each article.',
    canonicalPath: '/collections/party-wear'
  },
  'winter-collection': {
    title: "Women's Winter Dresses & Suits Pakistan | YASRAF Textiles",
    description: "Shop YASRAF women's winter dresses and suits in Pakistan. Explore current seasonal outfits, fabric details and styling options.",
    h1: 'Winter Collection',
    intro: 'Explore current seasonal styles for cooler weather, and choose the fabric and layers that suit your local climate. Check each product page for the actual fabric and sizes.',
    canonicalPath: '/collections/winter-collection'
  },
  festive: {
    title: "Festive Dresses for Women in Pakistan | YASRAF Textiles",
    description: "Explore Pakistani festive wear and coordinated women's suits at YASRAF. Discover current designs for celebrations and special occasions.",
    h1: 'Festive Collection',
    intro: 'Discover coordinated outfits for family celebrations and festive occasions, with the colours, prints and garment details shown on each product page.',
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

export function getProductJsonLd(product) {
  if (!product) return null;
  const canonical = PRODUCTION_DOMAIN + '/products/' + getProductSlug(product);
  const facts = getPublicProductFacts(product);
  const images = getProductImages(product);
  const price = getDefaultDisplayPrice(product);
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    '@id': canonical + '#product',
    name: plainText(product.title),
    url: canonical,
    description: facts.description || plainText(product.title) + ' by YASRAF Textiles',
    brand: { '@type': 'Brand', name: 'YASRAF Textiles' }
  };
  if (images.length) schema.image = images;
  if (product.sku) schema.sku = String(product.sku);
  if (facts.fabric) schema.material = facts.fabric;
  if (facts.colors.length) schema.color = facts.colors;
  if (facts.sizes.length) schema.size = facts.sizes;
  if (product.categoryLabel) schema.category = plainText(product.categoryLabel);
  if (positivePrice(price)) {
    schema.offers = {
      '@type': 'Offer',
      url: canonical,
      priceCurrency: 'PKR',
      price,
      itemCondition: 'https://schema.org/NewCondition',
      seller: { '@type': 'Organization', '@id': PRODUCTION_DOMAIN + '/#organization', name: 'YASRAF Textiles' }
    };
    if (typeof product.inStock === 'boolean') {
      schema.offers.availability = 'https://schema.org/' + (product.inStock ? 'InStock' : 'OutOfStock');
    }
  }
  return schema;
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
  page = 'home', product = null, category = 'all', blogPost = null, collectionIndexable = true, shippingConfig
} = {}) {
  if (page === 'catalog-loading' || (page === 'product' && !product) ||
      (page === 'blog-post' && !blogPost)) return null;

  let title = "YASRAF Textiles | Premium Women's Clothing in Pakistan";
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
    const facts = getPublicProductFacts(product);
    const slug = getProductSlug(product);
    title = name + ' | ' + (plainText(product.categoryLabel) || "Women's Dresses") + ' | YASRAF Textiles';
    description = excerpt('Shop ' + name + ' by YASRAF. ' + (facts.description || 'View current price, sizes and product details in Pakistan.'));
    canonicalPath = '/products/' + slug;
    ogType = 'product';
    ogImage = getProductImages(product)[0] || ogImage;
    const categoryInfo = getCollectionSeoData(product.category || 'all');
    const trail = [{ name: 'Collections', path: '/collections' }];
    if (categoryInfo.canonicalPath !== '/collections') trail.push({ name: categoryInfo.h1, path: categoryInfo.canonicalPath });
    trail.push({ name, path: canonicalPath });
    jsonLdData = graph(getProductJsonLd(product), breadcrumb(trail));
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
