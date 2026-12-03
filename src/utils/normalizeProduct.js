import { getCategoryLabel } from '../data/categories.js';

/**
 * Normalizes a raw database product row into the format expected by storefront and admin components.
 * Solves the TEXT[] vs JSON image-access mismatch and normalizes snake_case to camelCase.
 */
export function normalizeProduct(p) {
  if (!p) return null;

  // Handle images TEXT[] / JSON / string / legacy array
  let imgList = [];
  if (Array.isArray(p.images)) {
    imgList = p.images.filter(Boolean);
  } else if (typeof p.images === 'string' && p.images.trim()) {
    try {
      const parsed = JSON.parse(p.images);
      imgList = Array.isArray(parsed) ? parsed : [p.images];
    } catch {
      imgList = [p.images];
    }
  }

  // Cover and secondary images
  const coverImage = imgList[0] || p.image || '/products/yasraf-meerab-black-1.png';
  const secondaryImage = imgList[1] || p.secondaryImage || coverImage;
  const gallery = imgList.length > 0 ? imgList : [coverImage, secondaryImage].filter(Boolean);

  // Parse colors (support array of objects or strings or JSONB)
  let colorsList = [];
  if (Array.isArray(p.colors)) {
    colorsList = p.colors.map(c => {
      if (typeof c === 'string') return { name: c, hex: '#c5a880' };
      return { name: c.name || 'Default', hex: c.hex || '#c5a880' };
    });
  } else if (p.colors && typeof p.colors === 'object') {
    colorsList = [p.colors];
  } else if (p.color) {
    colorsList = [{ name: p.color, hex: '#c5a880' }];
  } else {
    colorsList = [{ name: 'Original', hex: '#d4c5b9' }];
  }

  // Use configured sizes and variant inventory rather than inventing options or stock.
  const variants = p.product_variants || p.variants || [];
  const sizesList = (Array.isArray(p.sizes) && p.sizes.length > 0
    ? p.sizes
    : [...new Set(variants.map(v => v.size).filter(Boolean))])
    .filter(size => String(size).toLowerCase() !== 'unstitched');
  const totalStock = variants.length > 0
    ? variants.reduce((acc, v) => acc + (parseInt(v.stock, 10) || 0), 0)
    : (p.stock_count ?? p.stockCount ?? (p.is_published === undefined ? 14 : 0));

  const isPublished = p.is_published ?? (p.isPublished ?? true);

  return {
    ...p,
    id: p.id,
    sku: p.sku ? String(p.sku).trim() : null,
    slug: p.slug || p.id,
    title: p.title,
    subheading: p.subheading || p.tag || 'HAUTE COUTURE',
    tag: p.subheading || p.badge || p.tag || 'HAUTE COUTURE',
    category: p.category,
    categoryLabel: p.category_label || p.categoryLabel || getCategoryLabel(p.category) || 'Luxury Prêt',
    collections: Array.isArray(p.collections) ? p.collections : [],
    price: Number(p.price) || 0,
    originalPrice: p.original_price ? Number(p.original_price) : (p.originalPrice ? Number(p.originalPrice) : null),
    badge: p.badge || null,
    rating: p.rating ?? null,
    reviewsCount: p.reviews_count ?? (p.reviewsCount ?? 0),
    description: p.description || '',
    fabric: p.fabric || '',
    includes: p.includes || '',
    careInstructions: p.care_instructions || p.careInstructions || '',
    sizeGuide: p.size_guide || p.sizeGuide || null,
    relatedProductIds: Array.isArray(p.related_product_ids) ? p.related_product_ids : (p.relatedProductIds || []),
    image: coverImage,
    secondaryImage: secondaryImage,
    images: imgList,
    gallery: gallery,
    colors: colorsList,
    sizes: sizesList,
    variants: variants,
    stockCount: totalStock,
    inStock: totalStock > 0,
    isNew: Boolean(p.show_in_new_arrivals ?? p.showInNewArrivals ?? p.is_new ?? p.isNew ?? false),
    isFeatured: Boolean(p.show_in_signature_edit ?? p.showInSignatureEdit ?? p.is_featured ?? p.isFeatured ?? false),
    isPublished: isPublished,
    showInNewArrivals: Boolean(p.show_in_new_arrivals ?? p.showInNewArrivals ?? p.is_new ?? p.isNew ?? false),
    showInSignatureEdit: Boolean(p.show_in_signature_edit ?? p.showInSignatureEdit ?? p.is_featured ?? p.isFeatured ?? false),
    show_in_new_arrivals: Boolean(p.show_in_new_arrivals ?? p.showInNewArrivals ?? p.is_new ?? p.isNew ?? false),
    show_in_signature_edit: Boolean(p.show_in_signature_edit ?? p.showInSignatureEdit ?? p.is_featured ?? p.isFeatured ?? false)
  };
}
