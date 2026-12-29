import test from 'node:test';
import assert from 'node:assert/strict';
import { getPackagePrice, getPackageOptions, getProductSelection, productSelectionQuery, resolvePackageCode } from '../src/utils/packagePricing.js';
import { getCartItemKey, revalidateCartItems, formatCartItemsForRpc } from '../src/services/customerCartService.js';

const cheap = { id: 'cheap', title: 'Printed Suit', price: 2499, package_mode: 'both', sizes: ['M'], colors: [{name: 'Blue'}], variants: [{ id: 'v1', size:'M', color:'Blue', price:2499, stock:4, sku:'ABC-M' }] };
const fancy = { ...cheap, id: 'lux', price: 4599, variants: [{...cheap.variants[0], id:'v2', price:4599}] };

test('2PC deduction follows current product price; variant price overrides stay authoritative', () => {
  assert.deepEqual(getPackageOptions(cheap, cheap.variants[0]).map(o=>[o.code,o.price]), [['2pc',2299],['3pc',2499]]);
  assert.equal(getPackagePrice(fancy,fancy.variants[0],'2pc'),4199);
  assert.equal(getPackagePrice({...cheap,price:2999},{price:3099},'2pc'),2899);
  assert.equal(getPackagePrice({...cheap,price:3000},{price:3100},'2pc'),2700);
  assert.equal(getPackagePrice(cheap,cheap.variants[0]),2499);
  assert.equal(getPackagePrice({...cheap, package_mode:'2pc'},cheap.variants[0],'2pc'),2499);
  assert.equal(getPackagePrice({...cheap, package_mode:'2pc'},cheap.variants[0],'3pc'),null);
  assert.equal(resolvePackageCode(cheap,'both'),null);
  assert.equal(getPackagePrice(cheap,{price:200},'2pc'),null);
});

test('exact package and variant preselection round-trips from a shareable landing URL', () => {
  const second = {id:'v3',size:'L',color:'Blue',price:2599,stock:1};
  const p = {...cheap,variants:[cheap.variants[0],second]};
  const selection = getProductSelection(p,productSelectionQuery(second,'2pc'));
  assert.equal(selection.variant.id,'v3');
  assert.equal(selection.packageCode,'2pc');
  assert.equal(getPackagePrice(p,selection.variant,selection.packageCode),2399);
});

test('2PC and 3PC remain separate cart rows and share size/color inventory', () => {
  const line = { id:cheap.id, variantId:'v1', selectedSize:'M', selectedColor:'Blue', quantity:2 };
  const both = revalidateCartItems([{...line,packageCode:'2pc'},{...line,packageCode:'3pc'}],[cheap]).validatedItems;
  assert.deepEqual(both.map(i=>[i.packageCode,i.quantity,i.price]),[['2pc',2,2299],['3pc',2,2499]]);
  assert.notEqual(getCartItemKey(both[0]),getCartItemKey(both[1]));
  assert.deepEqual(formatCartItemsForRpc(both).map(i=>i.packageCode),['2pc','3pc']);
  const limited = revalidateCartItems([{...line,quantity:3,packageCode:'2pc'},{...line,packageCode:'3pc'}],[cheap]).validatedItems;
  assert.equal(limited[0].quantity+limited[1].quantity,4);
  const legacy = revalidateCartItems([line],[cheap]).validatedItems[0];
  assert.equal(legacy.packageCode,'3pc');
  assert.equal(legacy.price,2499);
  const invalid = revalidateCartItems([{...line,packageCode:'4pc'}],[cheap]).validatedItems[0];
  assert.equal(invalid.isUnavailable,true);
});

test('club cap recalculates merged cart lines and expires without changing selection', () => {
  const line = {id:fancy.id,variantId:'v2',selectedSize:'M',selectedColor:'Blue',quantity:1,price:1,packageCode:'3pc'};
  const member = {...fancy,clubPrice:4299};
  const priced = revalidateCartItems([line],[member]).validatedItems[0];
  assert.deepEqual([priced.price,priced.clubSaving,priced.selectedSize,priced.color,priced.quantity],[4299,300,'M','Blue',1]);
  assert.equal(getPackagePrice(member,member.variants[0],'2pc'),4199);
  const expired = revalidateCartItems([priced],[fancy]).validatedItems[0];
  assert.equal(expired.price,4599);
  assert.equal(expired.clubSaving,0);
  assert.equal(formatCartItemsForRpc([priced])[0].price,undefined);
});
