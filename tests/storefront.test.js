import test from 'node:test';
import assert from 'node:assert/strict';
import { getPublicProductFacts } from '../src/utils/publicProductFacts.js';
import { trackShopEvent } from '../src/utils/storeEvents.js';

test('selected package excludes stale copy for the other option', () => {
  const product = { package_mode: '3pc', includes: '2PC: Shirt only. 3PC: Shirt, trousers and printed dupatta.' };
  assert.equal(getPublicProductFacts(product).includes, 'Shirt, trousers and printed dupatta.');
  assert.equal(getPublicProductFacts(product, '2pc').includes, 'Shirt and trousers only. Dupatta not included.');
  assert.equal(getPublicProductFacts({...product, includes:'2PC: Shirt only.'}).includes, '');
});

test('funnel values exclude shipping and omit private fields', () => {
  globalThis.window = {};
  try {
    const items = [{ id: 'sku', price: 4599, quantity: 1, phone: 'private', trackingToken: 'private' }];
    for (const event of ['view_item','add_to_cart','begin_checkout','purchase']) {
      trackShopEvent(event, items, event === 'purchase' ? { id: 'abc', total: 4799, shipping: 200 } : null);
      const payload = window.dataLayer.at(-1);
      assert.equal(payload.event, event);
      assert.equal(payload.ecommerce.value, 4599);
      assert.doesNotMatch(JSON.stringify(payload), /private/);
    }
    assert.equal(window.dataLayer.at(-1).ecommerce.transaction_id, 'abc');
  } finally {
    delete globalThis.window;
  }
});
