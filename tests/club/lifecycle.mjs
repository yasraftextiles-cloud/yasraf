// Run from project root with PGlite installed in an isolated test environment.
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync as read, readdirSync } from "node:fs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const db = new PGlite({ extensions: { pgcrypto } });
const sql = (s) => db.exec(s);
const value = async (s) => Object.values((await db.query(s)).rows[0])[0];
const u = randomUUID(),
  admin = randomUUID(),
  other = randomUUID(),
  v = randomUUID();
const migration = (prefix) =>
  read(
    "supabase/migrations/" +
      readdirSync("supabase/migrations").find((n) => n.startsWith(prefix)),
    "utf8",
  );
const as = (id) =>
  sql("reset role;set request.uid='" + id + "';set role authenticated");
try {
  await sql(
    `create schema auth;create schema storage;create schema extensions;create schema yasraf_private;
create extension pgcrypto schema extensions;
create role anon;create role authenticated;create role service_role bypassrls;
create table auth.users(id uuid primary key,email text,phone text,raw_user_meta_data jsonb);
insert into auth.users(id,email) values ('${u}','test@example.invalid'),('${admin}','admin@example.invalid'),('${other}','other@example.invalid');
create function auth.uid() returns uuid language sql as $$ select current_setting('request.uid')::uuid $$;
create function public.is_admin() returns boolean language sql as $$select auth.uid()='${admin}'$$;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(bucket_id text,name text,metadata jsonb);
alter table storage.objects enable row level security;
grant usage on schema auth,storage to authenticated;grant insert,select on storage.objects to authenticated;
create table customer_profiles(id uuid,full_name text);
create table products(id text primary key,price numeric,title text,is_published boolean,images text[],package_mode text);
create function public.save_product_with_variants(payload jsonb) returns jsonb language sql as $$select jsonb_build_object('product_id','p','success',true)$$;
create table product_variants(id uuid,product_id text,size text,color text,price numeric,sku text,stock int,updated_at timestamptz);
insert into products values('p',4799,'Test',true,'{}','both');
insert into product_variants values('${v}','p','M','Black',4799,'P-M',10,now());
create table orders(order_id text primary key,user_id uuid,customer_name text,customer_email text,customer_phone text,shipping_address text,city text,province text,postal_code text,notes text,subtotal numeric,shipping_fee numeric,total numeric,estimated_delivery text,status text default 'Delivered');
create table order_items(order_id text,product_id text,variant_id uuid,title text,sku text,size text,color text,quantity int,price numeric,unit_price numeric,line_total numeric,image text,package_code text);
create table store_settings(key text,value jsonb);
insert into store_settings values('shipping_config','{"supported_provinces":["Punjab"],"standard_fee":200,"free_shipping_threshold":10000}'),('payment_config','{"cod_active":true}');
create table customer_carts(id uuid,user_id uuid,version int,updated_at timestamptz);
create table customer_cart_items(cart_id uuid,variant_id text,package_code text,quantity int,updated_at timestamptz);
create table yasraf_private.checkout_requests(key text,payload_hash text,response jsonb);
create table yasraf_private.order_tokens(id text,token text);
grant usage on schema extensions,yasraf_private to service_role;
grant all on all tables in schema public,yasraf_private to service_role;
grant select on products to authenticated;
` +
      migration("20261203")
        .split("CREATE OR REPLACE FUNCTION public.resolve_garment_package")[1]
        .split("REVOKE ALL")[0]
        .replace(
          /^/,
          "CREATE OR REPLACE FUNCTION public.resolve_garment_package",
        ),
  );
  await sql(migration("2026122917"));
  await sql(migration("2026122917"));
  await as(admin);
  await sql(
    "update club_plan set enabled=true;insert into club_prices(product_id,cost,expenses,processing,target,price,enabled) values('p',3100,100,0,400,3899,true)",
  );
  await sql(
    `select club_save_product('{}','{"cost":3100,"expenses":100,"processing":0,"target":400,"price":3899,"enabled":true,"confirmed":true}')`,
  );
  await assert.rejects(
    sql("update club_prices set price=2000,confirmed=false"),
  );
  await as(u);
  await sql("select club_submit()");
  await assert.rejects(
    sql("select club_submit('invalid',current_date,null,4999,365)"),
    /receipt/,
  );
  const submit = async () => {
    await as(u);
    const path = u + "/" + randomUUID() + ".png";
    await sql("select club_submit()");
    await sql(
      `insert into storage.objects values('club-proofs','${path}','{"size":250,"mimetype":"image/png"}')`,
    );
    await sql(`select club_submit('${path}',current_date,null,4999,365)`);
    return value("select id from club_payments where status='under_review'");
  };
  let id = await submit();
  const approve = () => sql("select club_review_payment('" + id + "',true)");
  await assert.rejects(approve, /Admin required/);
  await assert.rejects(submit, /already under review/);
  await assert.rejects(sql("update club_members set suspended=false"));
  await assert.rejects(sql("select create_order_checkout('{}')"));
  await as(other);
  for (const t of [
    "club_members",
    "club_payments",
    "club_prices",
    "storage.objects",
  ])
    assert.equal(await value("select count(*)::int from " + t), 0);
  await as(admin);
  await sql("select club_review_payment('" + id + "',false,'Unreadable')");
  id = await submit();
  await as(admin);
  await Promise.all([approve(), approve()]);
  await as(u);
  assert.equal((await value("select club_status()")).days, 365);
  await assert.rejects(submit, /eligible/);
  const buy = async (price) =>
    value(
      "select create_order_checkout('" +
        JSON.stringify({
          idempotency_key: randomUUID(),
          user_id: u,
          buy_now: true,
          customer: {
            fullName: "Test",
            phone: "000",
            address: "Test",
            city: "Test",
            province: "Punjab",
          },
          items: [
            {
              variantId: v,
              productId: "p",
              quantity: 1,
              packageCode: "3pc",
              price: 1,
            },
          ],
          expected_subtotal: price,
        }) +
        "')",
    );
  await sql("reset role;set role service_role");
  await assert.rejects(buy(1), /prices changed/);
  assert.equal((await buy(3899)).subtotal, 3899);
  await as(u);
  assert.equal((await value("select club_status()")).orders[0].saved, 900);
  await as(admin);
  assert.equal((await value("select club_report()")).costs, 3100);
  await sql(
    "reset role;update club_members set expires=now()+interval '9 days'",
  );
  id = await submit();
  await as(admin);
  await approve();
  assert.equal(
    await value(
      "select ceil(extract(epoch from expires-now())/86400)::int from club_members",
    ),
    374,
  );
  await sql(
    "reset role;update club_members set expires=now()-interval '1 day';set role service_role",
  );
  await assert.rejects(buy(3899), /prices changed/);
  assert.equal((await buy(4799)).subtotal, 4799);
  id = await submit();
  await as(admin);
  await approve();
  await as(u);
  assert.equal((await value("select club_status()")).days, 365);
  console.log("Club SQL lifecycle passed");
} catch (e) {
  console.error(e.message, e.where, e.position, e.stack?.slice(-350));
  process.exitCode = 1;
} finally {
  await db.close();
}
