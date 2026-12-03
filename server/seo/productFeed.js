import { getProductImages, getProductSlug, PRODUCTION_DOMAIN } from '../../src/utils/seo.js';
import { getPublicProductFacts } from '../../src/utils/publicProductFacts.js';
import { getPackageOptions, packageDescription, packageGroupId, packageOfferId, packageProductName, productSelectionQuery } from '../../src/utils/packagePricing.js';

function escapeXml(value) {
  return String(value ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&apos;' })[c]);
}

const tag = (name,value) => value === null || value === undefined || value === '' ? '' : `<${name}>${escapeXml(value)}</${name}>`;

// Only public, published catalogue products and real size/color stock enter
// the feed. No invented GTIN/MPN, sale price, review, currency, or shipping promise.
export function productFeedEntries(products = []) {
  const items = [];
  const seen = new Set();
  for (const product of products) {
    if (product.is_published !== true && product.isPublished !== true) continue;
    const images = getProductImages(product);
    if (!images.length) continue;
    const facts = getPublicProductFacts(product);
    const canonical = `${PRODUCTION_DOMAIN}/products/${getProductSlug(product)}`;
    const variants = (product.variants || product.product_variants || []).filter(v=>v.id && v.size && v.color);
    for (const variant of variants) {
      for (const option of getPackageOptions(product,variant)) {
        const id = packageOfferId(variant,option.code);
        if (seen.has(id)) continue;
        seen.add(id);
        items.push({
          id,
          groupId: variants.length>1 ? packageGroupId(product,option.code) : null,
          title: `${packageProductName(product,option.code)} — ${variant.size}, ${variant.color}`.slice(0,150),
          description: packageDescription(product,option.code).slice(0,5000) || product.title,
          link: canonical + productSelectionQuery(variant,option.code),
          image: images[0],
          // The main store photograph shows the actual design; the 2PC
          // description and landing selection explicitly exclude the dupatta.
          additionalImages: option.code==='2pc' ? [] : images.slice(1,11),
          price: `${Number(option.price).toFixed(2)} PKR`,
          availability: Number(variant.stock)>0 ? 'in_stock' : 'out_of_stock',
          color: variant.color, size: variant.size, fabric: facts.fabric,
          productType: ['Women’s Clothing','Stitched Pakistani Suits',product.categoryLabel,option.label].filter(Boolean).join(' > ')
        });
      }
    }
  }
  return items;
}

export function buildProductFeedXml(products) {
  const entries = productFeedEntries(products);
  return '<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel>' +
    tag('title','YASRAF Textiles — Stitched Suits') + tag('link',PRODUCTION_DOMAIN) + tag('description','Current product packages, sizes, prices and availability from YASRAF Textiles in Pakistan.') +
    entries.map(item=>'<item>' + tag('g:id',item.id) + tag('g:item_group_id',item.groupId) +
      tag('g:title',item.title) + tag('g:description',item.description) + tag('g:link',item.link) + tag('g:image_link',item.image) +
      item.additionalImages.map(img=>tag('g:additional_image_link',img)).join('') + tag('g:price',item.price) +
      tag('g:availability',item.availability) + tag('g:condition','new') + tag('g:brand','YASRAF Textiles') + tag('g:identifier_exists','no') +
      tag('g:gender','female') + tag('g:age_group','adult') + tag('g:color',item.color) + tag('g:size',item.size) +
      tag('g:material',item.fabric) + tag('g:product_type',item.productType) + '</item>').join('\n') + '</channel></rss>\n';
}
