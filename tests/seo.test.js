import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeProduct } from '../src/utils/normalizeProduct.js';
import { getPublicProductFacts } from '../src/utils/publicProductFacts.js';
import { getSeoMetadata, getProductJsonLd } from '../src/utils/seo.js';
import { buildSitemapXml, sitemapEntries } from '../server/seo/sitemap.js';
import { makeSeoPageHandler, makeSitemapHandler, makeProductFeedHandler } from '../server/seo/handlers.js';
import { productFeedEntries } from '../server/seo/productFeed.js';
import { createPublicData, resolvePublicConfig } from '../server/seo/publicData.js';
import { sanitizeEditorialHtml } from '../server/seo/render.js';
import { normalizeShippingConfig, shippingForSubtotal } from '../src/utils/shippingConfig.js';
import { variantPricingState, syncBasePrice, variantPriceForSave, getDefaultDisplayPrice } from '../src/utils/variantPricing.js';
import { matchesCategory, collectionHasIndexableInventory, getShoppingNav } from '../src/data/categories.js';
import { getCollectionBuyerGuide, getProductSearchTitle, hasMultiplePackageOptions, PACKAGE_PRICE_NOTICE } from '../src/utils/catalogDiscovery.js';

const template = '<!doctype html><html><head><title>Home</title>' +
  '<meta name="description" content="home"><link rel="canonical" href="https://yasraftextiles.com/">' +
  '<script id="dynamic-jsonld" type="application/ld+json">{"@type":"Organization"}</script>' +
  '<script type="module" src="/assets/app.js"></script></head><body><div id="root"></div></body></html>';

const product = normalizeProduct({
  id: 'yas-demo', slug: 'garden-dress', title: 'Garden Dress', category: 'ready-to-wear',
  category_label: 'Ready to Wear', is_published: true, price: 2699,
  original_price: 2999, description: 'A genuine floral printed shirt and coordinated trousers.',
  images: ['/products/dress.webp', '/products/back.webp'],
  fabric: 'Slub Silk', sizes: ['S', 'M', 'L'], colors: [{ name: 'Green' }],
  includes: 'Embroidered Shirt (3.15m), Silk Dupatta (2.5m), Dyed Trouser (2.5m)',
  updated_at: '2026-11-20T08:00:00Z',
  product_variants: [{ size: 'S', color: 'Green', price: 2699, stock: 2, updated_at: '2026-11-21T08:00:00Z' }]
});

const post = {
  title: 'Choosing a Pakistani suit', slug: 'choosing-a-pakistani-suit',
  status: 'published', excerpt: 'A guide to choosing a coordinated outfit.',
  content_html: '<h2>How to choose</h2><p>Start with your size.</p><table><tr><th>Size</th><td>S</td></tr></table>',
  author_name: 'YASRAF Atelier Editorial',
  published_at: '2026-11-22T10:00:00Z', updated_at: '2026-11-23T10:00:00Z'
};

const api = {
  listProducts: async () => [product],
  listPosts: async () => [post],
  findProduct: async slug => [product.slug, product.id].includes(slug) ? product : null,
  findPost: async slug => slug === post.slug ? post : null,
  getShippingConfig: async () => normalizeShippingConfig({ free_shipping_threshold: 10000, standard_fee: 200 })
};

const request = path => new Request('https://yasraftextiles.com' + path);

test('sitemap uses only live published canonical URLs and genuine modification dates', () => {
  const xml = buildSitemapXml({
    products: [product, { ...product, slug: 'draft-dress', isPublished: false }, product],
    posts: [post, { ...post, slug: 'draft-article', status: 'draft' }]
  });
  assert.match(xml, /products\/garden-dress/);
  assert.match(xml, /blog\/choosing-a-pakistani-suit/);
  assert.doesNotMatch(xml, /draft-dress|draft-article|\/admin|\/checkout/);
  assert.equal((xml.match(/products\/garden-dress/g) || []).length, 1);
  assert.match(xml, /2026-11-21T08:00:00.000Z/);
  assert.doesNotMatch(xml, /changefreq|priority/);
  const entries = sitemapEntries({ products: [product], posts: [post] });
  assert.ok(entries.some(x => x.loc.endsWith('/faq')));
  assert.ok(entries.some(x => x.loc.endsWith('/collections/ready-to-wear')));
  assert.ok(!entries.some(x => x.loc.endsWith('/collections/unstitched')));
});

test('public product HTML has unique canonical, real content and one schema before JS', async () => {
  const handler = makeSeoPageHandler({ template, api });
  const res = await handler(request('/products/garden-dress?kind=blog&slug=wrong'));
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /<title>Garden Dress \| Slub Silk Suit \| YASRAF<\/title>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/yasraftextiles.com\/products\/garden-dress">/);
  assert.match(html, /<h1>Garden Dress<\/h1>/);
  assert.match(html, /A genuine floral printed shirt/);
  assert.match(html, /"price":2699/);
  assert.match(html, /"availability":"https:\/\/schema.org\/InStock"/);
  assert.match(html, /"@type":"BreadcrumbList"/);
  assert.equal((html.match(/type="application\/ld\+json"/g) || []).length, 1);
  assert.match(html, /src="\/assets\/app.js"/);
  assert.doesNotMatch(html, /Embroidered Shirt \(3.15m\)/);
});

test('package feed links render the exact selected price, stock, variant and canonical', async () => {
  const dual = {...product,package_mode:'both',title:'Garden Dress – 2PC / 3PC',variants:[
    {id:'test-variant-s',size:'S',color:'Green',sku:'G-S',price:2699,stock:2},
    {id:'test-variant-m',size:'M',color:'Green',sku:'G-M',price:2799,stock:0}
  ]};
  const entries=productFeedEntries([dual,{...dual,id:'draft',is_published:false,isPublished:false}]);
  assert.equal(entries.length,4);
  const selected=entries.find(e=>e.id==='test-variant-m-2pc');
  assert.equal(selected.price,'2599.00 PKR');
  assert.equal(selected.availability,'out_of_stock');
  assert.match(selected.description,/Dupatta.*not included/i);
  const newApi={...api,listProducts:async()=>[dual],findProduct:async()=>dual};
  const feed=makeProductFeedHandler({api:newApi});
  const res=await feed(request('/google-shopping.xml'));
  assert.equal(res.status,200);
  assert.match(res.headers.get('Content-Type'),/application\/xml/);
  const xml=await res.text();
  assert.equal((xml.match(/<item>/g)||[]).length,4);
  assert.match(xml,/<g:price>2599\.00 PKR<\/g:price>/);
  assert.match(xml,/package=2pc&amp;variant=test-variant-m/);
  assert.equal((await feed(new Request('https://yasraftextiles.com/google-shopping.xml',{method:'POST'}))).status,405);
  const handler=makeSeoPageHandler({template,api:newApi});
  const html=await (await handler(new Request(selected.link))).text();
  assert.match(html,/<link rel="canonical" href="https:\/\/yasraftextiles\.com\/products\/garden-dress">/);
  assert.match(html,/<p class="seo-price">Rs\. 2,599 · 2PC<\/p>/);
  assert.match(html,/Selected size: M/);
  assert.match(html,/<p>Out of stock<\/p>/);
  const json=JSON.parse(html.match(/<script id="dynamic-jsonld" type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  const groups=json['@graph'].filter(node=>node['@type']==='ProductGroup');
  assert.equal(groups.length,2);
  assert.equal(groups[0].productGroupID,dual.id+'-2pc');
  const chosen=groups[0].hasVariant.find(node=>node.productID===selected.id);
  assert.equal(chosen.offers.price,2599);
  assert.equal(chosen.offers.url,selected.link);
  assert.equal(chosen.offers.availability,'https://schema.org/OutOfStock');
});

test('blog HTML contains real article, safe formatted table, and canonical article schema', async () => {
  const res = await makeSeoPageHandler({ template, api })(request('/blog/' + post.slug));
  const html = await res.text();
  assert.equal(res.status, 200);
  assert.match(html, /<h1>Choosing a Pakistani suit<\/h1>/);
  assert.match(html, /<h2>How to choose<\/h2>/);
  assert.match(html, /<table>/);
  assert.match(html, /"@type":"BlogPosting"/);
  assert.match(html, /"dateModified":"2026-11-23T10:00:00Z"/);
});

test('missing public product/blog and unknown collections respond with true 404', async () => {
  const handler = makeSeoPageHandler({ template, api });
  for (const path of ['/products/missing', '/blog/no-such-article', '/collections/constructor']) {
    const res = await handler(request(path));
    assert.equal(res.status, 404);
    assert.match(res.headers.get('x-robots-tag'), /noindex/);
    assert.match(await res.text(), /Page not found/);
  }
});

test('legacy product ID and collection alias resolve to the canonical URL', async () => {
  const handler = makeSeoPageHandler({ template, api });
  const res = await handler(request('/product/yas-demo'));
  assert.equal(res.status, 301);
  assert.equal(res.headers.get('location'), 'https://yasraftextiles.com/products/garden-dress');
  const alias = await handler(request('/collections/winter'));
  assert.equal(alias.status, 301);
  assert.equal(alias.headers.get('location'), 'https://yasraftextiles.com/collections/winter-collection');
});

test('internal function rewrite works; empty known categories are not indexable', async () => {
  const handler = makeSeoPageHandler({ template, api });
  const rewritten = await handler(request('/.netlify/functions/seo-page?kind=product&slug=garden-dress'));
  assert.equal(rewritten.status, 200);
  assert.match(await rewritten.text(), /Garden Dress/);
  const empty = await handler(request('/collections/khaddar-silk'));
  assert.equal(empty.status, 200);
  assert.match(empty.headers.get('x-robots-tag'), /noindex/);
});

test('legacy fabric placeholder is not a real fabric or a summer/fabric match', () => {
  const unknown = { ...product, fabric: 'Luxury Egyptian Lawn & Pure Silk', collections: [], category: 'ready-to-wear' };
  assert.equal(matchesCategory(unknown, 'summer'), false);
  assert.equal(matchesCategory(unknown, 'slub-silk'), false);
  assert.equal(getPublicProductFacts(unknown).fabric, '');
  assert.doesNotMatch(getProductSearchTitle(unknown), /Egyptian Lawn|Pure Silk/);
});

test('shopping pages use actual price and fabric, not broad tags or guesses', async () => {
  const another = { ...product, id: 'yas-demo-two', slug: 'another-dress', title: 'Another Dress', price: 2499,
    variants: [{ size: 'S', color: 'Green', price: 2499, stock: 2 }] };
  const expensive = { ...product, id: 'yas-demo-three', slug: 'expensive-dress', title: 'Expensive Dress', price: 3500,
    variants: [{ size: 'S', color: 'Green', price: 3500, stock: 2 }], fabric: 'Kotrai' };
  const all = [product, another, expensive];
  assert.equal(matchesCategory(expensive, 'under-3000'), false);
  assert.equal(matchesCategory(expensive, 'slub-silk'), false);
  assert.equal(collectionHasIndexableInventory(all, 'under-3000'), true);
  assert.equal(collectionHasIndexableInventory(all, 'kotrai'), false);
  assert.deepEqual(getShoppingNav(all).map(x => x.category), ['under-3000','slub-silk']);
  assert.match(getCollectionBuyerGuide('under-3000', all).priceLine, /2,499.*2,699/);
  const response = await makeSeoPageHandler({ template, api: { ...api, listProducts: async () => all } })(request('/collections/under-3000'));
  const html = await response.text();
  assert.equal(response.status, 200);
  assert.match(html, /Ready to Wear Dresses Under Rs\. 3,000/);
  assert.match(html, /Another Dress/);
  assert.doesNotMatch(html, /Expensive Dress/);
  assert.match(html, /Which YASRAF dresses cost under Rs\. 3,000/);
  assert.match(html, /\/collections\/slub-silk/);
  const entries = sitemapEntries({ products: all, posts: [] });
  assert.ok(entries.some(x => x.loc.endsWith('/collections/under-3000')));
  assert.ok(!entries.some(x => x.loc.endsWith('/collections/kotrai')));
});

test('old stitching category permanently redirects to the ready-to-wear collection', async () => {
  const response = await makeSeoPageHandler({ template, api })(request('/collections/unstitched'));
  assert.equal(response.status, 301);
  assert.equal(response.headers.get('location'), 'https://yasraftextiles.com/collections/ready-to-wear');
});

test('separate two/three-piece package pricing is shown without changing the listed variant price', async () => {
  const dual = { ...product, title: 'Garden Dress– 2PC / 3PC', includes: '2-piece: shirt and trousers. 3-piece: includes dupatta.' };
  assert.equal(hasMultiplePackageOptions(dual), true);
  assert.match(getProductSearchTitle(dual), /2PC\/3PC Slub Silk Suit/);
  const runtime = makeSeoPageHandler({ template, api: { ...api, findProduct: async () => dual } });
  const html = await (await runtime(request('/products/garden-dress'))).text();
  assert.ok(html.includes(PACKAGE_PRICE_NOTICE));
  assert.match(html, /"price":2699/);
});

test('temporary data failure returns 503, not a false 404 or empty success sitemap', async () => {
  const unavailable = { ...api, listProducts: async () => { throw Error('temporary'); }, findProduct: async () => { throw Error('temporary'); } };
  const sitemap = await makeSitemapHandler({ api: unavailable })(request('/sitemap.xml'));
  assert.equal(sitemap.status, 503);
  const page = await makeSeoPageHandler({ template, api: unavailable })(request('/products/garden-dress'));
  assert.equal(page.status, 503);
  assert.match(await page.text(), /src="\/assets\/app.js"/);
});

test('FAQ answers, about brand and shipping policy are present in initial HTML', async () => {
  const handler = makeSeoPageHandler({ template, api });
  const faq = await handler(request('/faq'));
  const faqHtml = await faq.text();
  assert.equal(faq.status, 200);
  assert.match(faqHtml, /Which sizes are available/);
  assert.match(faqHtml, /"@type":"FAQPage"/);
  assert.match(faqHtml, /Rs\. 10,000 or more/);
  assert.match(faqHtml, /standard fee is Rs\. 200/);
  assert.match(faqHtml, /Cash refunds are not offered under this store policy/);
  const about = await handler(request('/about'));
  assert.match(await about.text(), /own manufacturing unit/);
  const shipping = await handler(request('/shipping'));
  const shippingHtml = await shipping.text();
  assert.match(shippingHtml, /Rs\. 10,000 or more/);
  assert.match(shippingHtml, /Cash refunds are not offered under this store policy/);
});

test('metadata and structured data use real product price, image, sizes and stock', () => {
  const schema = getProductJsonLd(product);
  assert.equal(schema.offers.price, 2699);
  assert.equal(schema.offers.priceCurrency, 'PKR');
  assert.equal(schema.image.length, 2);
  assert.deepEqual(schema.size, ['S', 'M', 'L']);
  assert.ok(!schema.aggregateRating);
  const out = getProductJsonLd({ ...product, inStock: false });
  assert.match(out.offers.availability, /OutOfStock/);
  assert.equal(getSeoMetadata({ page: 'catalog-loading' }), null);
  assert.match(getSeoMetadata({ page: 'blog-post', blogPost: { ...post, status: 'draft' } }).robots, /noindex/);
});

test('editorial HTML sanitizer preserves editorial content and rejects non-content markup', () => {
  const html = sanitizeEditorialHtml('<h2>Heading</h2><table><tr><td>Value</td></tr></table><script>not-content</script><img src="/image.webp" alt="Dress">');
  assert.match(html, /<table>/);
  assert.match(html, /Value/);
  assert.match(html, /alt="Dress"/);
  assert.doesNotMatch(html, /not-content|<script/);
});

test('public SEO data config refuses privileged credentials', () => {
  assert.equal(resolvePublicConfig({ VITE_SUPABASE_URL: 'https://example.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_example' }), null);
  assert.ok(resolvePublicConfig({ VITE_SUPABASE_URL: 'https://example.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_example' }));
  assert.throws(() => createPublicData({ url: 'https://example.supabase.co', key: 'sb_secret_example' }));
});

test('shipping fee is identical to the inclusive database checkout rule', () => {
  const config = normalizeShippingConfig({ free_shipping_threshold: 10000, standard_fee: 200 });
  assert.equal(shippingForSubtotal(9999, 1, config), 200);
  assert.equal(shippingForSubtotal(10000, 1, config), 0);
  assert.equal(shippingForSubtotal(15000, 2, config), 0);
  assert.equal(shippingForSubtotal(0, 0, config), 0);
  assert.equal(normalizeShippingConfig({ standard_fee: 0 }).standardShippingFee, 0);
});

test('admin regular price changes inherited variant prices but not explicit overrides', () => {
  const inherited = variantPricingState({ price: 4400 }, 4400);
  const override = variantPricingState({ price: 5000 }, 4400);
  const missing = variantPricingState({ price: 0 }, 4400);
  const next = syncBasePrice([inherited, override, missing], 4599);
  assert.deepEqual(next.map(v => variantPriceForSave(v, 4599)), [4599, 5000, 4599]);
  assert.equal(variantPriceForSave({ priceOverride: true, price: 0 }, 4599), null);
  assert.equal(getDefaultDisplayPrice(product), 2699);
  assert.equal(getPublicProductFacts(product).includes, '');
});

test('package-specific listings keep the selected price, fabric and items consistent across the feed and HTML', async () => {
  const variant = { id: 'green-s', size: 'S', color: 'Green', stock: 1, price: 2699 };
  const dual = { ...product, package_mode: 'both', variants: [variant],
    title: 'Garden Dress – 2PC / 3PC', description: 'A floral shirt with matching trousers. The 3-piece set adds a printed dupatta.',
    details: ['Floral print', 'Chiffon dupatta'] };
  const [two, three] = productFeedEntries([dual]);
  assert.match(two.title, /2PC Stitched Slub Silk Suit/);
  assert.match(two.description, /Dupatta not included\. A floral shirt/);
  assert.doesNotMatch(two.description, /3-piece|printed dupatta/);
  assert.equal(two.price, '2499.00 PKR');
  assert.match(three.description, /printed dupatta/);
  assert.deepEqual(getPublicProductFacts(dual, '2pc').details, ['Floral print']);
  const handler = makeSeoPageHandler({ template, api: { ...api, findProduct: async () => dual,
    listStyleLinks: async () => [dual, { ...dual, slug: 'garden-blue', title: 'Garden Blue' }] } });
  const res = await handler(new Request(two.link));
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /name="description" content="Garden Dress 2PC Slub Silk suit in Green for Rs\. 2,499\. Stitched shirt and trousers only/);
  assert.ok(html.includes('rel="canonical" href="https://yasraftextiles.com/products/garden-dress"'));
  assert.match(html, /href="\/products\/garden-blue"/);
  assert.match(html, /alt="Garden Dress stitched Slub Silk suit in Green"/);
  assert.doesNotMatch(html.split('<body>')[1], /3-piece set adds|Chiffon dupatta/);
  assert.doesNotMatch(getPublicProductFacts({ ...dual, description: '3-piece green suit with dupatta.' }, '2pc').description, /3-piece|dupatta/);
});

test('Pakistan offers disclose the configured shipping threshold and exchange-only policy', () => {
  const config = { standard_fee: 200, free_shipping_threshold: 10000 };
  const offer = price => getProductJsonLd({ ...product, package_mode: '3pc', price },
    { variant: { id: 'v', size: 'S', color: 'Green', price }, packageCode: '3pc' }, config).offers;
  const { shippingDetails, hasMerchantReturnPolicy: policy } = offer(9999);
  assert.equal(shippingDetails.shippingDestination.addressCountry, 'PK');
  assert.equal(shippingDetails.shippingRate.currency, 'PKR');
  assert.equal(shippingDetails.shippingRate.value, 200);
  assert.equal(offer(10000).shippingDetails.shippingRate.value, 0);
  assert.equal(policy.merchantReturnDays, 7);
  assert.equal(policy.refundType, 'https://schema.org/ExchangeRefund');
  assert.equal(policy.merchantReturnLink, 'https://yasraftextiles.com/shipping');
});

test('Google offers separate dispatch and courier time and show buyer-paid return shipping', () => {
  const { shippingDetails: shipping, hasMerchantReturnPolicy: exchange } = getProductJsonLd(product).offers;
  assert.deepEqual(shipping.deliveryTime, {
    '@type': 'ShippingDeliveryTime',
    handlingTime: { '@type': 'QuantitativeValue', minValue: 1, maxValue: 2, unitCode: 'DAY' },
    transitTime: { '@type': 'QuantitativeValue', minValue: 1, maxValue: 5, unitCode: 'DAY' }
  });
  assert.equal(exchange.returnMethod, 'https://schema.org/ReturnByMail');
  assert.equal(exchange.returnFees, 'https://schema.org/ReturnFeesCustomerResponsibility');
  assert.equal(exchange.returnShippingFeesAmount, undefined);
  assert.match(exchange.description, /We cover delivery of the replacement/);
  const custom = delivery_timeline => getProductJsonLd(product, null, { delivery_timeline }).offers.shippingDetails.deliveryTime;
  assert.equal(custom('Delivery times vary'), undefined);
  assert.equal(custom('Dispatch in 4–2 days, then 2–3 days by courier'), undefined);
  assert.equal(custom('Dispatch in 1-2 days, then 2-4 days by courier').transitTime.maxValue, 4);
});

test('delivery and exchange terms are readable before JS on product, shipping and FAQ pages', async () => {
  const handler = makeSeoPageHandler({ template, api });
  for (const path of ['/products/garden-dress', '/shipping', '/faq']) {
    const html = (await (await handler(request(path))).text()).split('<body>')[1];
    assert.match(html, /Dispatch in 1–2 days, then 1–5 days by courier/);
    assert.match(html, /You pay the courier to send the dress back to YASRAF/);
    assert.match(html, /We cover delivery of the replacement/);
  }
});

test('sitemap dates follow actual product, collection and shipping updates independently', async () => {
  const updatedAt = '2026-12-16T12:04:05.000Z';
  const items = sitemapEntries({ products: [product], posts: [post], shippingUpdatedAt: updatedAt });
  const date = path => items.find(e => new URL(e.loc).pathname === path).lastmod;
  for (const path of ['/products/garden-dress', '/shipping', '/faq']) assert.equal(date(path), updatedAt);
  assert.equal(date('/collections/ready-to-wear'), '2026-11-21T08:00:00.000Z');
  assert.equal(date('/blog'), '2026-11-23T10:00:00.000Z');
  assert.equal(date('/about'), undefined);
  const handler = makeSitemapHandler({ api: { ...api, getShippingConfig: async () => ({ updatedAt }) } });
  const xml = await (await handler(request('/sitemap.xml'))).text();
  assert.equal(xml.split(updatedAt).length - 1, 3);
});

test('all collection cards expose real image links to crawlers beyond the first eight', async () => {
  const products = Array.from({ length: 10 }, (_, i) => ({ ...product, slug: 'garden-' + i, image: '/dress-' + i + '.webp' }));
  const handler = makeSeoPageHandler({ template, api: { ...api, listProducts: async () => products } });
  const html = await (await handler(request('/collections'))).text();
  assert.match(html, /href="\/products\/garden-9"><img[^>]+dress-9.webp/);
});
