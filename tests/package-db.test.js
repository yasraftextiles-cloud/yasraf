import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

test('package migration preserves existing data and authoritative checkout, cart and admin flows', async () => {
  // This is an isolated in-memory database. Never creates a real order or changes live stock.
  const db = await PGlite.create({ extensions: { pgcrypto } });
  const query = (sql, args=[]) => db.query(sql,args).then(r=>r.rows);
  const one = async (sql,args=[]) => (await query(sql,args))[0];
  const rpc = async (name,payload) => (await one(`SELECT public.${name}($1::jsonb) result`,[JSON.stringify(payload)])).result;
  const uid='00000000-0000-4000-8000-000000000001';
  const cart='00000000-0000-4000-8000-000000000002';
  const cheap='00000000-0000-4000-8000-000000000003';
  const fancy='00000000-0000-4000-8000-000000000004';
  try {
    await db.exec(await readFile(new URL('./fixtures/package-pre-migration.sql',import.meta.url),'utf8'));
    await db.exec(`INSERT INTO public.products(id,slug,title,category,price,is_published) VALUES
      ('cheap','cheap','Printed Suit – 2PC / 3PC','ready-to-wear',2499,true),
      ('fancy','fancy','Fancy Suit – 3 Piece Embroidered Suit','luxury-pret',4599,true);
      INSERT INTO public.product_variants(id,product_id,sku,size,color,price,stock) VALUES
      ('${cheap}','cheap','CHEAP-M','M','Blue',2499,5),('${fancy}','fancy','FANCY-L','L','Gold',4599,4);
      INSERT INTO public.customer_carts(id,user_id,version) VALUES('${cart}','${uid}',2);
      INSERT INTO public.customer_cart_items(cart_id,product_id,variant_id,size,color,quantity)
      VALUES('${cart}','cheap','${cheap}','M','Blue',1);
      INSERT INTO public.store_settings(key,value) VALUES
      ('shipping_config','{"supported_provinces":["Punjab"],"free_shipping_threshold":10000,"standard_fee":200,"delivery_timeline":"2 - 4 Working Days"}'),
      ('payment_config','{"cod_active":true}');
      INSERT INTO public.orders(order_id,customer_name,customer_phone,shipping_address,city,province,subtotal,shipping_fee,total,estimated_delivery)
      VALUES('HISTORICAL','Test','000000000','Test','Test','Punjab',2499,200,2699,'2 days');
      INSERT INTO public.order_items(order_id,product_id,variant_id,title,sku,size,color,quantity,price,unit_price,line_total)
      VALUES('HISTORICAL','cheap','${cheap}','Old order','CHEAP-M','M','Blue',1,2499,2499,2499);`);
    await db.exec(await readFile(new URL('../supabase/migrations/20261203113801_garment_package_selection.sql',import.meta.url),'utf8'));
    assert.equal((await one(`SELECT package_mode FROM products WHERE id='cheap'`)).package_mode,'both');
    assert.equal((await one(`SELECT package_code FROM order_items WHERE order_id='HISTORICAL'`)).package_code,'standard');
    assert.equal((await one(`SELECT package_code FROM customer_cart_items WHERE cart_id=$1`,[cart])).package_code,'3pc');
    await query(`SELECT set_config('test.uid',$1,false),set_config('test.admin','true',false)`,[uid]);
    const cheapLine={productId:'cheap',variantId:cheap,size:'M',color:'Blue'};
    const fancyLine={productId:'fancy',variantId:fancy,size:'L',color:'Gold'};
    await rpc('merge_guest_cart_items',[{...cheapLine,packageCode:'2pc',quantity:2},{...cheapLine,quantity:1}]);
    assert.deepEqual((await query(`SELECT package_code,quantity FROM customer_cart_items ORDER BY package_code`)).map(r=>[r.package_code,r.quantity]),[['2pc',2],['3pc',2]]);
    await rpc('replace_customer_cart',[{...cheapLine,packageCode:'2pc',quantity:2},{...cheapLine,packageCode:'3pc',quantity:2},{...fancyLine,packageCode:'2pc',quantity:1}]);
    const payload={idempotency_key:'test-only-package-checkout-00000000001',user_id:uid,customer:{fullName:'Synthetic Test',phone:'0000000000',address:'Test only',city:'Test',province:'Punjab'},paymentMethod:'cod',expected_subtotal:11296,items:[{...cheapLine,packageCode:'2pc',quantity:2},{...cheapLine,packageCode:'3pc',quantity:1},{...fancyLine,packageCode:'2pc',quantity:1}]};
    const result=await rpc('create_order_checkout',payload);
    assert.equal(Number(result.subtotal),11296);
    assert.equal(Number(result.shipping_fee),0);
    assert.equal(Number(result.total),11296);
    assert.deepEqual(result.items.map(r=>[r.package_code,Number(r.price),r.quantity]),[['2pc',2299,2],['3pc',2499,1],['2pc',4199,1]]);
    assert.deepEqual((await query(`SELECT package_code,quantity FROM customer_cart_items ORDER BY package_code`)).map(r=>[r.package_code,r.quantity]),[['3pc',1]]);
    assert.equal((await one(`SELECT stock FROM product_variants WHERE id=$1`,[cheap])).stock,2);
    assert.equal((await one(`SELECT stock FROM product_variants WHERE id=$1`,[fancy])).stock,3);
    assert.equal((await rpc('create_order_checkout',payload)).order_id,result.order_id);
    assert.equal((await one(`SELECT stock FROM product_variants WHERE id=$1`,[cheap])).stock,2);
    const tracking=(await one(`SELECT public.track_order_secure($1,$2) result`,[result.order_id,result.tracking_token])).result;
    assert.equal(tracking.success,true);
    assert.equal(tracking.items.filter(i=>i.package_code==='2pc').length,2);
    const unavailable={...payload,idempotency_key:'test-only-package-checkout-00000000002',items:[{...cheapLine,packageCode:'2pc',quantity:2},{...cheapLine,packageCode:'3pc',quantity:1}]};
    await assert.rejects(rpc('create_order_checkout',unavailable),/Insufficient stock/);
    assert.equal((await one(`SELECT stock FROM product_variants WHERE id=$1`,[cheap])).stock,2);
    const outdated={...payload,idempotency_key:'test-only-package-checkout-00000000004',expected_subtotal:2699,items:[{...cheapLine,packageCode:'3pc',quantity:1}]};
    await assert.rejects(rpc('create_order_checkout',outdated),/Catalog prices changed/);
    assert.equal((await one(`SELECT stock FROM product_variants WHERE id=$1`,[cheap])).stock,2);
    const direct={...outdated,idempotency_key:'test-only-package-checkout-00000000005',expected_subtotal:2499,buy_now:true};
    const directResult=await rpc('create_order_checkout',direct);
    assert.equal(Number(directResult.total),2699);
    assert.equal((await one(`SELECT quantity FROM customer_cart_items WHERE cart_id=$1`,[cart])).quantity,1);
    const {expected_subtotal: _expected, ...legacyPayload} = payload;
    const single={...legacyPayload,idempotency_key:'test-only-package-checkout-00000000003',items:[{...cheapLine,quantity:1}]};
    const oldClient=await rpc('create_order_checkout',single);
    assert.equal(Number(oldClient.total),2699);
    assert.equal(oldClient.items[0].package_code,'3pc');
    await rpc('save_product_with_variants',{id:'cheap',slug:'cheap',title:'Printed Suit',price:3000,category:'ready-to-wear',is_published:true,variants:[{id:cheap,size:'M',color:'Blue',sku:'CHEAP-M',price:3000,stock:1}]});
    const adminPrice=await one(`SELECT package_mode,public.garment_package_price(package_mode,'2pc',p.price,v.price) two_piece FROM products p JOIN product_variants v ON v.product_id=p.id WHERE p.id='cheap'`);
    assert.equal(adminPrice.package_mode,'both');
    assert.equal(Number(adminPrice.two_piece),2600);
    assert.equal((await one(`SELECT has_function_privilege('anon','public.resolve_garment_package(text,text)','execute') permitted`)).permitted,false);
  } finally {
    await db.close();
  }
});
