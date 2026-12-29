begin;
create table if not exists public.club_plan (
 id boolean primary key default true check(id), fee int not null default 4999 check(fee>0),
 days int not null default 365 check(days between 1 and 3650),
 bank text not null default 'Meezan Bank', holder text not null default 'Tahir javed',
 account text not null default '02480112146718', enabled boolean not null default false,
 renew_days int not null default 30 check(renew_days>=0), renewals boolean not null default true,
 terms text not null default 'Personal, non-transferable membership. Manual renewal only. Prices apply to eligible items while active. No coupon stacking.',
 target int not null default 0 check(target>=0), expenses int not null default 0 check(expenses>=0),
 processing int not null default 0 check(processing>=0), overhead int check(overhead>=0),
 created_at timestamptz default now(),updated_at timestamptz default now(),
 check(length(trim(bank))*length(trim(holder))>0 and length(trim(account))>0 and length(trim(terms))>0)
);
insert into public.club_plan default values on conflict do nothing;
create sequence if not exists yasraf_private.club_number;
create table if not exists public.club_members (
 user_id uuid primary key references auth.users, code text unique,
 starts timestamptz, expires timestamptz, suspended boolean not null default false,
 created_at timestamptz default now(),updated_at timestamptz default now()
);
create table if not exists public.club_payments (
 id uuid primary key default gen_random_uuid(),user_id uuid not null references public.club_members,
 name text not null,contact text not null,ref text, paid_on date not null,proof text unique not null,
 fee int not null, days int not null, renewal boolean not null,
 status text not null default 'under_review' check(status in ('under_review','verified','rejected')),
 reason text, reviewer uuid references auth.users,created_at timestamptz default now(),updated_at timestamptz default now()
);
create unique index if not exists club_pending on public.club_payments(user_id) where status='under_review';
create index if not exists club_history on public.club_payments(user_id,created_at desc);
create index if not exists club_expiry on public.club_members(expires);
create table if not exists public.club_prices(
 product_id text primary key references public.products on delete cascade,
 cost int not null check(cost>0), expenses int not null check(expenses>=0),
 processing int not null check(processing>=0),target int not null check(target>=0),
 price int not null check(price>0),enabled boolean not null default false,
 confirmed boolean not null default false,created_at timestamptz default now(),updated_at timestamptz default now(),
 check(confirmed or price>=cost+expenses+processing+target)
);
create table if not exists public.club_events(
 id uuid primary key default gen_random_uuid(),user_id uuid references public.club_members,
 message text not null,created_at timestamptz default now()
);
create index if not exists club_events_history on public.club_events(user_id,created_at desc);
create table if not exists public.club_sales(
 order_id text primary key references public.orders(order_id) on delete cascade,
 user_id uuid not null references public.club_members, revenue numeric not null,
 savings numeric not null,cost numeric,expenses numeric,created_at timestamptz default now()
);
create index if not exists club_sales_user on public.club_sales(user_id);
alter table public.order_items add column if not exists regular_unit_price numeric,
 add column if not exists member_discount numeric default 0;
do $setup$
declare t text;
begin
 foreach t in array array['club_plan','club_members','club_payments','club_events','club_sales','club_prices'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 execute format('drop policy if exists club_read on public.%I',t);
 execute format('create policy club_read on public.%I for select to authenticated using (public.is_admin() %s)',t,
 case when t in ('club_payments','club_members','club_events') then 'or user_id=auth.uid()' else '' end);
 end loop;
end $setup$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('club-proofs','club-proofs',false,5242880,array['image/jpeg','image/png','application/pdf'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists club_upload on storage.objects;
create policy club_upload on storage.objects for insert to authenticated with check(
 bucket_id='club-proofs' and split_part(name,'/',1)=auth.uid()::text and
 name ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}[.](jpg|png|pdf)$' and exists(select 1 from public.club_members where user_id=auth.uid() and not suspended)
 and not exists(select 1 from public.club_payments where user_id=auth.uid() and status='under_review'));
drop policy if exists club_review on storage.objects;
create policy club_review on storage.objects for select to authenticated using(bucket_id='club-proofs' and public.is_admin());

create or replace function public.club_info() returns jsonb language sql stable security definer set search_path='' as $$
 select to_jsonb(p)-array['target','expenses','processing','overhead'] from public.club_plan p
$$;
create or replace function public.club_status() returns jsonb language sql stable security definer set search_path='' as $$
 with seat as (select m.*,m.expires>now() and not m.suspended as active from public.club_members m where user_id=auth.uid()),
 last_attempt as (select status from public.club_payments where user_id=auth.uid() order by created_at desc limit 1)
 select jsonb_build_object('state',case when m.suspended then 'Suspended' when m.active then 'Active'
 when a.status='under_review' then 'Under Review' when a.status='rejected' then 'Rejected'
 when m.expires is not null then 'Expired' else 'Pending Payment' end,
 'days',greatest(0,ceil(extract(epoch from m.expires-now())/86400)),
 'renew',coalesce(p.renewals and m.expires<=now()+make_interval(days=>p.renew_days),false),
 'now',now(),'prices',case when m.active then (select jsonb_object_agg(c.product_id,c.price) from public.club_prices c join public.products pr on pr.id=c.product_id where c.enabled and pr.is_published) end,
 'orders',(select coalesce(jsonb_agg(jsonb_build_object('order',s.order_id,'amount',s.revenue,'saved',s.savings,'date',s.created_at) order by s.created_at desc),'[]') from public.club_sales s join public.orders o using(order_id) where s.user_id=auth.uid() and lower(o.status) not in ('cancelled','returned','refunded')))
 from public.club_plan p left join seat m on true left join last_attempt a on true
$$;
create or replace function public.club_submit(proof_path text default null,payment_date date default null,reference_no text default null,expected_fee int default null,expected_days int default null)
returns void language plpgsql security definer set search_path='' as $$
declare u uuid=auth.uid(); p public.club_plan; m public.club_members; n text; c text;
begin
 if u is null then raise exception 'Sign in first'; end if;
 select * into p from public.club_plan for share;
 if not p.enabled then raise exception 'Applications are closed'; end if;
 insert into public.club_members(user_id) values(u) on conflict do nothing;
 select * into m from public.club_members where user_id=u for update;
 if m.suspended or (m.code is not null and (not p.renewals or m.expires>now()+make_interval(days=>p.renew_days))) then raise exception 'Not eligible for renewal'; end if;
 if exists(select from public.club_payments where user_id=u and status='under_review') then raise exception 'Payment already under review'; end if;
 if proof_path is null then return;end if;
 if expected_fee is distinct from p.fee or expected_days is distinct from p.days then raise exception 'Plan changed. Refresh before submitting';end if;
 if payment_date is null or payment_date>(now() at time zone 'Asia/Karachi')::date or length(reference_no)>120 then raise exception 'Invalid payment details';end if;
 if split_part(proof_path,'/',1)<>u::text or not exists(select from storage.objects where bucket_id='club-proofs' and name=proof_path and (metadata->>'size')::bigint between 1 and 5242880 and metadata->>'mimetype'=case split_part(name,'.',2) when 'pdf' then 'application/pdf' when 'png' then 'image/png' when 'jpg' then 'image/jpeg' end) then raise exception 'Invalid receipt';end if;
 select coalesce(nullif(btrim(f.full_name),''),a.raw_user_meta_data->>'full_name',a.email,a.phone),coalesce(a.email,a.phone) into n,c from auth.users a left join public.customer_profiles f on f.id=a.id where a.id=u;
 insert into public.club_payments(user_id,name,contact,ref,paid_on,proof,fee,days,renewal)
 values(u,n,c,nullif(trim(reference_no),''),payment_date,proof_path,p.fee,p.days,m.code is not null);
 insert into public.club_events(user_id,message) values(u,'Your payment is under review.');
end $$;
create or replace function public.club_review_payment(payment uuid,approve boolean,reason_text text default null)
returns void language plpgsql security definer set search_path='' as $$
declare r public.club_payments; m public.club_members; num text;
begin
 if public.is_admin() is not true or approve is null then raise exception 'Admin required'; end if;
 select * into strict r from public.club_payments where id=payment for update;
 if r.status<>'under_review' then return;end if;
 select * into strict m from public.club_members where user_id=r.user_id for update;
 if approve then
 if m.suspended then raise exception 'Account suspended';end if;
 if m.code is null then num=nextval('yasraf_private.club_number')::text;end if;
 update public.club_members set code=coalesce(code,'YPC-'||lpad(num,greatest(6,length(num)),'0')),
 starts=case when expires>now() then starts else now() end,
 expires=greatest(expires,now())+make_interval(hours=>24*r.days),updated_at=now() where user_id=r.user_id;
 elsif nullif(trim(reason_text),'') is null then raise exception 'Enter a rejection reason';end if;
 update public.club_payments set status=case when approve then 'verified' else 'rejected' end,
 reason=case when not approve then reason_text end,reviewer=auth.uid(),updated_at=now() where id=r.id;
 insert into public.club_events(user_id,message) values(r.user_id,case when not approve then 'Payment rejected — '||reason_text when r.renewal then 'Payment approved. Membership renewed.' else 'Payment approved. Membership activated.' end);
end $$;

grant update on public.club_plan to authenticated;
grant insert,update on public.club_prices to authenticated;
drop policy if exists manage_plan on public.club_plan;
create policy manage_plan on public.club_plan for update to authenticated using(public.is_admin()) with check(public.is_admin());
drop policy if exists manage_prices on public.club_prices;
create policy manage_prices on public.club_prices for all to authenticated using(public.is_admin()) with check(public.is_admin() and exists(select from public.products p where p.id=product_id and (not club_prices.enabled or p.price>club_prices.price)));
-- Product and club costs are submitted separately but committed together.
create or replace function public.club_save_product(payload jsonb, pricing jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb; q public.club_prices;
begin
 if public.is_admin() is not true then raise exception 'Admin required';end if;
 if payload ?| array['product_video_path','product_instagram_url'] then
   result=public.save_product_with_media(payload);
 else
   result=public.save_product_with_variants(payload);
 end if;
 if (result->>'success')::boolean is not true then raise exception 'Could not save product';end if;
 q=jsonb_populate_record(null::public.club_prices,pricing);
 insert into public.club_prices(product_id,cost,expenses,processing,target,price,enabled,confirmed)
 values(result->>'product_id',q.cost,q.expenses,q.processing,q.target,q.price,q.enabled,q.confirmed)
 on conflict(product_id) do update set cost=q.cost,expenses=q.expenses,processing=q.processing,
 target=q.target,price=q.price,enabled=q.enabled,confirmed=q.confirmed,updated_at=now();
 return result;
end $$;
revoke all on function public.club_save_product(jsonb,jsonb) from public,anon;
grant execute on function public.club_save_product(jsonb,jsonb) to authenticated;
create or replace function public.club_suspend(member_uid uuid,paused boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if public.is_admin() is not true then raise exception 'Admin required';end if;
 update public.club_members set suspended=paused,updated_at=now() where user_id=member_uid;
 insert into public.club_events(user_id,message) values(member_uid,case when paused then 'Membership suspended' else 'Suspension removed' end);
end $$;
create or replace function public.club_report() returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if public.is_admin() is not true then raise exception 'Admin required';end if;
 return (with sales as (select s.*,lower(o.status)='delivered' delivered from public.club_sales s join public.orders o using(order_id) where lower(o.status) not in ('cancelled','returned','refunded')),
 totals as (select count(*) orders,coalesce(sum(savings),0) savings,coalesce(sum(revenue) filter(where delivered),0) revenue,
 case when count(*) filter(where delivered and cost is null)=0 then coalesce(sum(cost) filter(where delivered),0) end costs,
 case when count(*) filter(where delivered and expenses is null)=0 then coalesce(sum(expenses) filter(where delivered),0) end expenses from sales),
 counts as (select count(code) members,count(*) filter(where expires>now() and not suspended) active,
 count(*) filter(where expires<=now()) expired,count(*) filter(where expires>now() and not suspended and expires<=now()+interval '30 days') expiring from public.club_members),
 receipts as (select count(*) filter(where status='under_review') pending,count(*) filter(where status='rejected') rejected,coalesce(sum(fee) filter(where status='verified'),0) fees,
 count(*) filter(where renewal and status='verified') renewed,count(*) filter(where status='verified' and paid.updated_at+make_interval(days=>days)<=now()) matured from public.club_payments paid)
 select to_jsonb(t)||to_jsonb(c)||to_jsonb(r)||jsonb_build_object('repeat',(select round(100.0*count(*) filter(where n>1)/nullif(count(*),0),1) from (select count(*) n from sales group by user_id) buyers),
 'renewal_rate',(select round(100.0*count(*) filter(where n>1)/nullif(count(*),0),1) from (select user_id,count(*) n from public.club_payments where status='verified' group by user_id having min(updated_at+make_interval(days=>days))<=now()) eligible))
 from totals t,counts c,receipts r);
end $$;
grant select,update on public.club_members,public.club_prices to service_role;
grant insert,select on public.club_sales to service_role;
revoke all on function public.club_info() from public;
grant execute on function public.club_info() to anon,authenticated;
revoke all on function public.club_submit(text,date,text,int,int),public.club_status(),public.club_report(), public.club_suspend(uuid,boolean), public.club_review_payment(uuid,boolean,text) from public,anon;
grant execute on function public.club_submit(text,date,text,int,int),public.club_status(),public.club_report(),public.club_suspend(uuid,boolean),public.club_review_payment(uuid,boolean,text) to authenticated;

CREATE OR REPLACE FUNCTION public.create_order_checkout(payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE member_active boolean=false; regular numeric; pricing public.club_prices; costs numeric=0; variable numeric=0; saved numeric=0;
 k text; h text; oldhash text; resp jsonb; customer jsonb; items jsonb; it jsonb; agg record; v record;
uid uuid; shipping jsonb; pay jsonb; sub numeric=0; fee numeric; total numeric; oid text; token text;
lines jsonb='[]'; qty integer; cart uuid; pack record; unit_price numeric; display_title text;
BEGIN
 k=btrim(payload->>'idempotency_key');
 IF k IS NULL OR length(k)<32 OR length(k)>200 THEN RAISE EXCEPTION 'Invalid checkout request key'; END IF;
 h=encode(extensions.digest((payload-'idempotency_key'-'client_ip')::text,'sha256'),'hex');
 PERFORM pg_advisory_xact_lock(hashtextextended('yasraf-checkout:'||k,0));
 SELECT payload_hash,response INTO oldhash,resp FROM yasraf_private.checkout_requests WHERE key=k;
 IF FOUND THEN
  IF h<>oldhash THEN RAISE EXCEPTION 'Checkout key reused with different details'; END IF;
  RETURN resp;
 END IF;
 uid=nullif(payload->>'user_id','')::uuid;
 if uid is not null then
 select not suspended and expires>clock_timestamp() into member_active from public.club_members where user_id=uid for share;
 end if;
 if member_active and (payload ?| array['coupon','coupon_code','promoCode','discount']) then raise exception 'Coupons cannot be combined'; end if;
 customer=payload->'customer';items=payload->'items';
 IF jsonb_typeof(customer) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Customer details required'; END IF;
 IF coalesce(btrim(customer->>'fullName'),'')='' OR coalesce(btrim(customer->>'phone'),'')='' OR coalesce(btrim(customer->>'address'),'')='' OR coalesce(btrim(customer->>'city'),'')='' THEN RAISE EXCEPTION 'Name, phone, address and city are required'; END IF;
 IF length(customer::text)>12000 THEN RAISE EXCEPTION 'Customer details too long'; END IF;
 SELECT value INTO shipping FROM public.store_settings WHERE key='shipping_config';
 SELECT value INTO pay FROM public.store_settings WHERE key='payment_config';
 IF coalesce((shipping->'supported_provinces') ? (customer->>'province'),false) IS NOT TRUE THEN RAISE EXCEPTION 'Unsupported province'; END IF;
 IF coalesce(payload->>'paymentMethod','cod')<>'cod' OR coalesce((pay->>'cod_active')::boolean,false) IS NOT TRUE THEN RAISE EXCEPTION 'Payment method unavailable'; END IF;
 IF jsonb_typeof(items) IS DISTINCT FROM 'array' OR jsonb_array_length(items)=0 OR jsonb_array_length(items)>100 THEN RAISE EXCEPTION 'Cart must contain 1 to 100 items'; END IF;
 FOR it IN SELECT value FROM jsonb_array_elements(items) LOOP
  IF coalesce(it->>'quantity','') !~ '^[1-9][0-9]{0,2}$' OR nullif(it->>'variantId','') IS NULL THEN RAISE EXCEPTION 'Valid variant and positive integer quantity required'; END IF;
 END LOOP;
 IF uid IS NOT NULL AND coalesce((payload->>'buy_now')::boolean,false) IS FALSE THEN
  SELECT id INTO cart FROM public.customer_carts WHERE user_id=uid FOR UPDATE;
 END IF;
 FOR agg IN SELECT (x->>'variantId')::uuid AS vid,sum((x->>'quantity')::integer)::integer AS quantity FROM jsonb_array_elements(items) x GROUP BY 1 ORDER BY 1 LOOP
  SELECT pv.*,p.title,p.is_published,p.images[1] AS image,p.package_mode,p.price AS base_product_price INTO v FROM public.product_variants pv JOIN public.products p ON p.id=pv.product_id WHERE pv.id=agg.vid FOR UPDATE OF pv;
  IF NOT FOUND OR v.is_published IS NOT TRUE THEN RAISE EXCEPTION 'Product variant unavailable'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(items) x WHERE (x->>'variantId')::uuid=agg.vid AND (x->>'productId' IS DISTINCT FROM v.product_id OR (x ? 'size' AND x->>'size' IS DISTINCT FROM v.size) OR (nullif(x->>'color','') IS NOT NULL AND x->>'color' IS DISTINCT FROM v.color))) THEN RAISE EXCEPTION 'Selected variant does not match product, size or color'; END IF;
  IF agg.quantity>999 OR v.stock<agg.quantity THEN RAISE EXCEPTION 'Insufficient stock for % (%)',v.title,v.size; END IF;
  UPDATE public.product_variants SET stock=stock-agg.quantity,updated_at=now() WHERE id=agg.vid;
  -- Lock and deduct the inventory for the entire size/color once; both
  -- packages draw from that same stock. Split prices and order lines by package.
  FOR pack IN
    SELECT public.resolve_garment_package(v.package_mode,coalesce(x->>'packageCode',x->>'package_code')) AS package_code,
           sum((x->>'quantity')::integer)::integer AS quantity
    FROM jsonb_array_elements(items) x
    WHERE (x->>'variantId')::uuid=agg.vid
    GROUP BY 1 ORDER BY 1
  LOOP
    unit_price=public.garment_package_price(v.package_mode,pack.package_code,v.base_product_price,v.price);
    regular=unit_price;
    if member_active then
      select * into pricing from public.club_prices where product_id=v.product_id for share;
      if pricing.enabled then unit_price=least(regular,pricing.price);end if;
      costs=costs+pricing.cost*pack.quantity;
      variable=variable+(pricing.expenses+pricing.processing)*pack.quantity;
      saved=saved+(regular-unit_price)*pack.quantity;
    end if;
    display_title=CASE WHEN pack.package_code='standard' THEN v.title ELSE
      btrim(regexp_replace(v.title,'[[:space:]]*[–—-][[:space:]]*(2[[:space:]]*pc[[:space:]]*/[[:space:]]*3[[:space:]]*pc|[23][[:space:]-]*piece([[:space:]]+embroidered)?[[:space:]]+suit)[[:space:]]*$','','i'))
      ||' — '||upper(pack.package_code) END;
    sub=sub+unit_price*pack.quantity;
    lines=lines||jsonb_build_array(jsonb_build_object('product_id',v.product_id,'variant_id',v.id,'title',display_title,
      'sku',v.sku,'size',v.size,'color',v.color,'package_code',pack.package_code,'quantity',pack.quantity,
      'regular_unit_price',regular,'member_discount',regular-unit_price,'price',unit_price,'unit_price',unit_price,'line_total',unit_price*pack.quantity,'image',v.image));
  END LOOP;
 END LOOP;
 -- Do not confirm a purchase against a stale displayed price. This is a
 -- consistency check only; all authoritative prices come from locked variants.
 IF payload ? 'expected_subtotal' AND (payload->>'expected_subtotal')::numeric IS DISTINCT FROM sub THEN
  RAISE EXCEPTION 'Catalog prices changed; refresh your bag before ordering';
 END IF;
 fee=CASE WHEN sub>=(shipping->>'free_shipping_threshold')::numeric THEN 0 ELSE (shipping->>'standard_fee')::numeric END;
 IF fee IS NULL OR fee<0 THEN RAISE EXCEPTION 'Shipping configuration invalid'; END IF;
 total=sub+fee;
 oid='YAS-'||upper(replace(gen_random_uuid()::text,'-',''));
 token=encode(extensions.gen_random_bytes(32),'hex');
 INSERT INTO public.orders(order_id,user_id,customer_name,customer_email,customer_phone,shipping_address,city,province,postal_code,notes,subtotal,shipping_fee,total,estimated_delivery)
 VALUES(oid,uid,btrim(customer->>'fullName'),nullif(btrim(customer->>'email'),''),btrim(customer->>'phone'),btrim(customer->>'address'),btrim(customer->>'city'),customer->>'province',customer->>'postalCode',customer->>'notes',sub,fee,total,coalesce(shipping->>'delivery_timeline','2 - 4 Working Days'));
 FOR it IN SELECT value FROM jsonb_array_elements(lines) LOOP
  qty=(it->>'quantity')::integer;
  INSERT INTO public.order_items(order_id,product_id,variant_id,title,sku,size,color,quantity,price,unit_price,line_total,image,package_code,regular_unit_price,member_discount)
  VALUES(oid,it->>'product_id',(it->>'variant_id')::uuid,it->>'title',it->>'sku',it->>'size',it->>'color',qty,(it->>'price')::numeric,(it->>'price')::numeric,(it->>'price')::numeric*qty,it->>'image',it->>'package_code',(it->>'regular_unit_price')::numeric,(it->>'member_discount')::numeric);
  IF cart IS NOT NULL THEN
   DELETE FROM public.customer_cart_items WHERE cart_id=cart AND variant_id=it->>'variant_id' AND package_code=it->>'package_code' AND quantity<=qty;
   UPDATE public.customer_cart_items SET quantity=quantity-qty,updated_at=now() WHERE cart_id=cart AND variant_id=it->>'variant_id' AND package_code=it->>'package_code' AND quantity>qty;
  END IF;
 END LOOP;
 if member_active then
   if not exists(select from public.club_members where user_id=uid and expires>clock_timestamp() and not suspended) then raise exception 'Catalog prices changed'; end if;
   insert into public.club_sales(order_id,user_id,revenue,savings,cost,expenses) values(oid,uid,sub,saved,costs,variable);
 end if;
 IF cart IS NOT NULL THEN UPDATE public.customer_carts SET version=version+1,updated_at=now() WHERE id=cart; END IF;
 INSERT INTO yasraf_private.order_tokens VALUES(oid,encode(extensions.digest(token,'sha256'),'hex'));
 resp=jsonb_build_object('success',true,'order_id',oid,'tracking_token',token,'subtotal',sub,'shipping_fee',fee,'total',total,'currency','PKR','status','Order Received','estimated_delivery',shipping->>'delivery_timeline','items',lines);
 INSERT INTO yasraf_private.checkout_requests(key,payload_hash,response) VALUES(k,h,resp);
 RETURN resp;
END $function$;

revoke all on function public.create_order_checkout(jsonb) from public,anon,authenticated;
grant execute on function public.create_order_checkout(jsonb) to service_role;
commit;
