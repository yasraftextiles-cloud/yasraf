-- Enable a package choice, while keeping existing size/color SKUs and the
-- inventory, base prices and past order prices intact. All orders are priced
-- on the server from the current catalog; omitted package means the legacy
-- default (3PC for a dress with both options).
BEGIN;

ALTER TABLE public.products ADD COLUMN package_mode text NOT NULL DEFAULT 'standard',
  ADD CONSTRAINT products_package_mode_check CHECK (package_mode IN ('standard','2pc','3pc','both')),
  ADD CONSTRAINT products_package_base_price_check CHECK (package_mode <> 'both' OR price > CASE WHEN price<3000 THEN 200 ELSE 400 END);

ALTER TABLE public.customer_cart_items ADD COLUMN package_code text NOT NULL DEFAULT 'standard',
  ADD CONSTRAINT customer_cart_items_package_code_check CHECK (package_code IN ('standard','2pc','3pc'));
ALTER TABLE public.customer_cart_items
  DROP CONSTRAINT customer_cart_items_cart_id_product_id_variant_id_size_colo_key,
  ADD CONSTRAINT customer_cart_items_package_unique UNIQUE NULLS NOT DISTINCT
    (cart_id,product_id,variant_id,size,color,package_code);

ALTER TABLE public.order_items ADD COLUMN package_code text NOT NULL DEFAULT 'standard',
  ADD CONSTRAINT order_items_package_code_check CHECK (package_code IN ('standard','2pc','3pc'));

CREATE OR REPLACE FUNCTION public.resolve_garment_package(p_mode text, p_requested text)
 RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path TO '' AS $function$
DECLARE code text;
BEGIN
  IF p_mode NOT IN ('standard','2pc','3pc','both') OR p_mode IS NULL THEN
    RAISE EXCEPTION 'Invalid package mode';
  END IF;
  code := CASE WHEN coalesce(p_requested,'') IN ('','standard')
    THEN CASE WHEN p_mode='both' THEN '3pc' ELSE p_mode END ELSE p_requested END;
  IF code=p_mode OR (p_mode='both' AND code IN ('2pc','3pc')) THEN
    -- "both" is a mode, never a purchasable package code.
    IF code<>'both' THEN RETURN code; END IF;
  END IF;
  RAISE EXCEPTION 'Selected package unavailable';
END;
$function$;

CREATE OR REPLACE FUNCTION public.garment_package_price(p_mode text,p_requested text,p_product_price numeric,p_variant_price numeric)
 RETURNS numeric LANGUAGE plpgsql IMMUTABLE SET search_path TO '' AS $function$
DECLARE code text; unit_price numeric;
BEGIN
  code := public.resolve_garment_package(p_mode,p_requested);
  unit_price := p_variant_price - CASE WHEN p_mode='both' AND code='2pc'
    THEN CASE WHEN p_product_price<3000 THEN 200 ELSE 400 END ELSE 0 END;
  IF p_product_price IS NULL OR p_product_price::text IN ('NaN','Infinity','-Infinity') OR
     unit_price IS NULL OR unit_price<=0 OR unit_price::text IN ('NaN','Infinity','-Infinity') THEN
    RAISE EXCEPTION 'Selected package has no valid positive price';
  END IF;
  RETURN unit_price;
END;
$function$;

REVOKE ALL ON FUNCTION public.resolve_garment_package(text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.garment_package_price(text,text,numeric,numeric) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.resolve_garment_package(text,text) TO authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.garment_package_price(text,text,numeric,numeric) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.merge_guest_cart_items(p_items jsonb, p_merge_key text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE c uuid; it jsonb; v record; qty integer; prior jsonb; code text;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' OR jsonb_array_length(p_items)>100 THEN RAISE EXCEPTION 'Invalid cart'; END IF;
 INSERT INTO public.customer_carts(user_id) VALUES(auth.uid()) ON CONFLICT(user_id) DO UPDATE SET updated_at=now() RETURNING id INTO c;
 IF p_merge_key IS NOT NULL THEN
  IF length(p_merge_key)<16 OR length(p_merge_key)>200 THEN RAISE EXCEPTION 'Invalid merge key'; END IF;
  SELECT payload INTO prior FROM public.customer_cart_merges WHERE user_id=auth.uid() AND merge_key=p_merge_key;
  IF FOUND THEN
   IF prior<>p_items THEN RAISE EXCEPTION 'Merge key reused with different items'; END IF;
   RETURN jsonb_build_object('success',true,'already_merged',true);
  END IF;
 END IF;
 FOR it IN SELECT value FROM jsonb_array_elements(p_items) LOOP
  IF coalesce(it->>'quantity','') !~ '^[1-9][0-9]{0,2}$' THEN RAISE EXCEPTION 'Quantity must be 1 to 999'; END IF;
  qty=(it->>'quantity')::integer;
  SELECT pv.*,p.package_mode INTO v FROM public.product_variants pv JOIN public.products p ON p.id=pv.product_id
  WHERE pv.id=nullif(it->>'variantId','')::uuid AND p.is_published IS TRUE;
  IF NOT FOUND OR v.product_id IS DISTINCT FROM coalesce(it->>'productId',it->>'id') THEN RAISE EXCEPTION 'Cart variant unavailable; refresh catalog'; END IF;
  code=public.resolve_garment_package(v.package_mode,coalesce(it->>'packageCode',it->>'package_code'));
  INSERT INTO public.customer_cart_items(cart_id,product_id,variant_id,size,color,quantity,package_code)
  VALUES(c,v.product_id,v.id::text,v.size,v.color,qty,code)
  ON CONFLICT(cart_id,product_id,variant_id,size,color,package_code) DO UPDATE SET quantity=public.customer_cart_items.quantity+EXCLUDED.quantity,updated_at=now();
 END LOOP;
 IF p_merge_key IS NOT NULL THEN INSERT INTO public.customer_cart_merges(user_id,merge_key,payload) VALUES(auth.uid(),p_merge_key,p_items); END IF;
 UPDATE public.customer_carts SET version=version+1,updated_at=now() WHERE id=c;
 RETURN jsonb_build_object('success',true);
END $function$;

CREATE OR REPLACE FUNCTION public.create_order_checkout(payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE k text; h text; oldhash text; resp jsonb; customer jsonb; items jsonb; it jsonb; agg record; v record;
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
    display_title=CASE WHEN pack.package_code='standard' THEN v.title ELSE
      btrim(regexp_replace(v.title,'[[:space:]]*[–—-][[:space:]]*(2[[:space:]]*pc[[:space:]]*/[[:space:]]*3[[:space:]]*pc|[23][[:space:]-]*piece([[:space:]]+embroidered)?[[:space:]]+suit)[[:space:]]*$','','i'))
      ||' — '||upper(pack.package_code) END;
    sub=sub+unit_price*pack.quantity;
    lines=lines||jsonb_build_array(jsonb_build_object('product_id',v.product_id,'variant_id',v.id,'title',display_title,
      'sku',v.sku,'size',v.size,'color',v.color,'package_code',pack.package_code,'quantity',pack.quantity,
      'price',unit_price,'unit_price',unit_price,'line_total',unit_price*pack.quantity,'image',v.image));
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
  INSERT INTO public.order_items(order_id,product_id,variant_id,title,sku,size,color,quantity,price,unit_price,line_total,image,package_code)
  VALUES(oid,it->>'product_id',(it->>'variant_id')::uuid,it->>'title',it->>'sku',it->>'size',it->>'color',qty,(it->>'price')::numeric,(it->>'price')::numeric,(it->>'price')::numeric*qty,it->>'image',it->>'package_code');
  IF cart IS NOT NULL THEN
   DELETE FROM public.customer_cart_items WHERE cart_id=cart AND variant_id=it->>'variant_id' AND package_code=it->>'package_code' AND quantity<=qty;
   UPDATE public.customer_cart_items SET quantity=quantity-qty,updated_at=now() WHERE cart_id=cart AND variant_id=it->>'variant_id' AND package_code=it->>'package_code' AND quantity>qty;
  END IF;
 END LOOP;
 IF cart IS NOT NULL THEN UPDATE public.customer_carts SET version=version+1,updated_at=now() WHERE id=cart; END IF;
 INSERT INTO yasraf_private.order_tokens VALUES(oid,encode(extensions.digest(token,'sha256'),'hex'));
 resp=jsonb_build_object('success',true,'order_id',oid,'tracking_token',token,'subtotal',sub,'shipping_fee',fee,'total',total,'currency','PKR','status','Order Received','estimated_delivery',shipping->>'delivery_timeline','items',lines);
 INSERT INTO yasraf_private.checkout_requests(key,payload_hash,response) VALUES(k,h,resp);
 RETURN resp;
END $function$;

CREATE OR REPLACE FUNCTION public.save_product_with_variants(payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_id TEXT;
  v_slug TEXT;
  v_title TEXT;
  v_field TEXT;
  v_item JSONB;
  v_variant_owner TEXT;
  v_size TEXT;
  v_color TEXT;
  v_sku TEXT;
  v_price NUMERIC;
  v_package_mode TEXT;
  v_original_price NUMERIC;
  v_variants JSONB;
  v_existing_id UUID;
  v_variant_ids UUID[] := ARRAY[]::UUID[];
  v_result JSONB;
BEGIN
  -- 1. Security Check: Only verified administrators can execute
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access Denied: Only administrators can save products and variants';
  END IF;
  -- 2. Input Validations. Normalize JSON nulls for optional arrays.
  IF jsonb_typeof(payload) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Product payload must be a JSON object';
  END IF;
  FOREACH v_field IN ARRAY ARRAY['collections', 'related_product_ids', 'images', 'sizes', 'details', 'colors'] LOOP
    IF payload->v_field = 'null'::jsonb THEN
      payload := payload - v_field;
    END IF;
    IF payload ? v_field AND jsonb_typeof(payload->v_field) <> 'array' THEN
      RAISE EXCEPTION '% must be an array', v_field;
    END IF;
  END LOOP;
  IF payload ? 'variants' AND jsonb_typeof(payload->'variants') <> 'array' THEN
    RAISE EXCEPTION 'variants must be an array (omit to preserve, [] to clear)';
  END IF;
  IF jsonb_typeof(payload->'variants') = 'array' AND EXISTS (
    SELECT 1 FROM jsonb_array_elements(payload->'variants') a
    WHERE jsonb_typeof(a) <> 'object'
  ) THEN
    RAISE EXCEPTION 'Each variant must be an object';
  END IF;
  -- 2. Input Validations
  v_title := trim(coalesce(payload->>'title', ''));
  IF v_title = '' THEN
    RAISE EXCEPTION 'Product title is required';
  END IF;
  v_price := (payload->>'price')::NUMERIC;
  IF v_price IS NULL OR v_price < 0 OR v_price::text IN ('NaN', 'Infinity', '-Infinity') THEN
    RAISE EXCEPTION 'Valid positive price in PKR is required';
  END IF;
  IF payload ? 'original_price' AND payload->>'original_price' IS NOT NULL AND trim(payload->>'original_price') <> '' THEN
    v_original_price := (payload->>'original_price')::NUMERIC;
    IF v_original_price < v_price OR v_original_price::text IN ('NaN', 'Infinity', '-Infinity') THEN
      RAISE EXCEPTION 'Compare-at price (%) cannot be less than regular price (%)', v_original_price, v_price;
    END IF;
  ELSE
    v_original_price := NULL;
  END IF;
  -- Slug generation / sanitization
  v_slug := lower(regexp_replace(coalesce(nullif(trim(payload->>'slug'), ''), v_title), '[^a-zA-Z0-9]+', '-', 'g'));
  v_slug := trim(both '-' from v_slug);
  IF v_slug = '' THEN
    v_slug := 'product-' || floor(random() * 90000 + 10000)::text;
  END IF;
  -- Product ID (use provided or generate a new UUID-based ID)
  v_id := coalesce(nullif(trim(payload->>'id'), ''), 'yas-' || gen_random_uuid()::text);
  -- A legacy admin without the new field must preserve the existing mode.
  v_package_mode := coalesce(nullif(trim(payload->>'package_mode'), ''),
    (SELECT p.package_mode FROM public.products p WHERE p.id=v_id), 'both');
  IF v_package_mode NOT IN ('standard','2pc','3pc','both') THEN
    RAISE EXCEPTION 'Invalid package mode';
  END IF;
  IF v_package_mode='both' THEN
    PERFORM public.garment_package_price(v_package_mode,'2pc',v_price,v_price);
  END IF;
  -- 3. Upsert Product record atomically
  INSERT INTO public.products (
    id,
    slug,
    title,
    subheading,
    category,
    category_label,
    collections,
    price,
    package_mode,
    original_price,
    badge,
    description,
    details,
    fabric,
    includes,
    care_instructions,
    size_guide,
    related_product_ids,
    images,
    colors,
    sizes,
    is_published,
    is_new,
    is_featured,
    updated_at
  ) VALUES (
    v_id,
    v_slug,
    v_title,
    nullif(trim(payload->>'subheading'), ''),
    coalesce(nullif(trim(payload->>'category'), ''), 'luxury-pret'),
    nullif(trim(payload->>'category_label'), ''),
    coalesce((SELECT array_agg(x::text) FROM jsonb_array_elements_text(coalesce(payload->'collections', '[]'::jsonb)) x), ARRAY[]::TEXT[]),
    v_price,
    v_package_mode,
    v_original_price,
    nullif(trim(payload->>'badge'), ''),
    coalesce(payload->>'description', ''),
    ARRAY(SELECT jsonb_array_elements_text(coalesce(payload->'details', '[]'::jsonb))),
    coalesce(payload->>'fabric', ''),
    coalesce(payload->>'includes', ''),
    coalesce(payload->>'care_instructions', ''),
    coalesce(payload->'size_guide', '{}'::jsonb),
    coalesce((SELECT array_agg(x::text) FROM jsonb_array_elements_text(coalesce(payload->'related_product_ids', '[]'::jsonb)) x), ARRAY[]::TEXT[]),
    coalesce((SELECT array_agg(x::text) FROM jsonb_array_elements_text(coalesce(payload->'images', '[]'::jsonb)) x), ARRAY[]::TEXT[]),
    coalesce(payload->'colors', '[]'::jsonb),
    coalesce((SELECT array_agg(x::text) FROM jsonb_array_elements_text(coalesce(payload->'sizes', '[]'::jsonb)) x), ARRAY[]::TEXT[]),
    coalesce((payload->>'is_published')::BOOLEAN, false),
    coalesce((payload->>'is_new')::BOOLEAN, false),
    coalesce((payload->>'is_featured')::BOOLEAN, false),
    timezone('utc'::text, now())
  )
  ON CONFLICT (id) DO UPDATE SET
    slug = EXCLUDED.slug,
    title = EXCLUDED.title,
    subheading = EXCLUDED.subheading,
    category = EXCLUDED.category,
    category_label = EXCLUDED.category_label,
    collections = EXCLUDED.collections,
    price = EXCLUDED.price,
    package_mode = EXCLUDED.package_mode,
    original_price = EXCLUDED.original_price,
    badge = EXCLUDED.badge,
    description = EXCLUDED.description,
    details = EXCLUDED.details,
    fabric = EXCLUDED.fabric,
    includes = EXCLUDED.includes,
    care_instructions = EXCLUDED.care_instructions,
    size_guide = EXCLUDED.size_guide,
    related_product_ids = EXCLUDED.related_product_ids,
    images = EXCLUDED.images,
    colors = EXCLUDED.colors,
    sizes = EXCLUDED.sizes,
    is_published = EXCLUDED.is_published,
    is_new = EXCLUDED.is_new,
    is_featured = EXCLUDED.is_featured,
    updated_at = timezone('utc'::text, now());
  -- The product upsert holds its row lock, serializing edits for this product.
  -- IDs remain stable when sizes, colors or SKUs are edited.
  IF payload ? 'variants' THEN
    SET CONSTRAINTS public.yasraf_variant_sku_unique,
                    public.yasraf_variant_options_unique DEFERRED;
    v_variants := payload->'variants';
    FOR v_item IN SELECT value FROM jsonb_array_elements(v_variants) LOOP
      v_sku := trim(coalesce(v_item->>'sku', ''));
      v_size := coalesce(nullif(trim(v_item->>'size'), ''), 'Standard');
      v_color := coalesce(nullif(trim(v_item->>'color'), ''), 'Default');
      IF v_sku = '' THEN
        RAISE EXCEPTION 'SKU is required for variant % / %', v_size, v_color;
      END IF;
      IF coalesce((v_item->>'price')::numeric, v_price)::text IN ('NaN', 'Infinity', '-Infinity') THEN
        RAISE EXCEPTION 'Variant price must be finite';
      END IF;
      v_existing_id := nullif(trim(v_item->>'id'), '')::uuid;
      IF v_existing_id IS NOT NULL THEN
        SELECT product_id INTO v_variant_owner
        FROM public.product_variants WHERE id = v_existing_id;
        IF FOUND AND v_variant_owner <> v_id THEN
          RAISE EXCEPTION 'Variant belongs to another product';
        END IF;
      ELSE
        -- Older clients may omit IDs when editing unchanged options.
        SELECT id INTO v_existing_id FROM public.product_variants
        WHERE product_id = v_id AND size = v_size AND color = v_color;
        v_existing_id := coalesce(v_existing_id, gen_random_uuid());
      END IF;
      IF v_existing_id = ANY(v_variant_ids) THEN
        RAISE EXCEPTION 'Duplicate variant in payload';
      END IF;
      INSERT INTO public.product_variants AS current_variant
        (id, product_id, sku, size, color, price, stock, updated_at)
      VALUES (
        v_existing_id, v_id, v_sku, v_size, v_color,
        coalesce((v_item->>'price')::numeric, v_price),
        coalesce((v_item->>'stock')::integer, 0), now()
      )
      ON CONFLICT (id) DO UPDATE SET
        sku = EXCLUDED.sku, size = EXCLUDED.size, color = EXCLUDED.color,
        price = EXCLUDED.price, stock = EXCLUDED.stock, updated_at = now()
      WHERE current_variant.product_id = v_id;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Variant belongs to another product';
      END IF;
      v_variant_ids := array_append(v_variant_ids, v_existing_id);
    END LOOP;
    DELETE FROM public.product_variants
    WHERE product_id = v_id AND NOT (id = ANY(v_variant_ids));
    SET CONSTRAINTS public.yasraf_variant_sku_unique,
                    public.yasraf_variant_options_unique IMMEDIATE;
  END IF;
  IF v_package_mode='both' THEN
    -- Also check preserved variants when editing a product without a variant payload.
    PERFORM public.garment_package_price(v_package_mode,'2pc',v_price,pv.price)
    FROM public.product_variants pv WHERE pv.product_id=v_id;
  END IF;
  SELECT jsonb_build_object(
    'success', true,
    'product_id', v_id,
    'slug', v_slug,
    'is_published', coalesce((payload->>'is_published')::BOOLEAN, false)
  ) INTO v_result;
  RETURN v_result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.track_order_secure(p_order_id text, p_tracking_token text, p_client_ip text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE o public.orders%rowtype; items jsonb;
BEGIN
 IF p_tracking_token IS NULL OR length(p_tracking_token)<32 OR length(p_tracking_token)>200 THEN RETURN jsonb_build_object('success',false,'error','Order not found or tracking token invalid'); END IF;
 SELECT ord.* INTO o FROM public.orders ord JOIN yasraf_private.order_tokens t ON t.order_id=ord.order_id
 WHERE ord.order_id=upper(btrim(p_order_id)) AND t.token_hash=encode(extensions.digest(btrim(p_tracking_token),'sha256'),'hex');
 IF NOT FOUND THEN RETURN jsonb_build_object('success',false,'error','Order not found or tracking token invalid'); END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('title',i.title,'size',i.size,'color',i.color,'package_code',i.package_code,'quantity',i.quantity,'image',i.image)),'[]') INTO items FROM public.order_items i WHERE i.order_id=o.order_id;
 RETURN jsonb_build_object('success',true,'order_id',o.order_id,'status',o.status,'current_step',o.current_step,'courier_tracking',o.courier_tracking,'destination_city',o.city,'destination_province',o.province,'estimated_delivery',o.estimated_delivery,'date_placed',to_char(o.created_at,'DD Mon YYYY'),'items',items);
END $function$;

-- The business confirmed both choices for every current dress. Verify the
-- 2PC price is valid before changing any product metadata.
DO $$
BEGIN
  IF EXISTS(SELECT 1 FROM public.product_variants v JOIN public.products p ON p.id=v.product_id
    WHERE v.price <= CASE WHEN p.price<3000 THEN 200 ELSE 400 END) THEN
    RAISE EXCEPTION 'A variant price is too low to enable both packages';
  END IF;
END $$;
UPDATE public.products SET package_mode='both',updated_at=now();
ALTER TABLE public.products ALTER COLUMN package_mode SET DEFAULT 'both';

-- Update only the audited copy, preserving any concurrent seller edits.
UPDATE public.products p
SET includes=CASE WHEN p.includes IS NOT DISTINCT FROM c.old_includes THEN c.new_includes ELSE p.includes END,
    description=CASE WHEN p.description IS NOT DISTINCT FROM c.old_description THEN c.new_description ELSE p.description END
FROM (VALUES
  ('crimson-heritage',
    '2-piece: printed shirt and matching trousers. 3-piece: the shirt and trousers plus the coordinated printed dupatta. Separate package prices; confirm your chosen option with YASRAF before ordering.',
    '2PC: printed shirt and matching trousers. 3PC: the shirt and trousers plus the coordinated printed dupatta.',
    'Crimson Heritage is a stitched Slub Silk suit in deep crimson red with charcoal and ivory floral prints. A round slit neckline and black tassel ties finish the shirt, while the matching trousers have scattered motifs and mustard-gold, charcoal and ivory hem borders. The three-piece look adds a crimson floral dupatta with bold striped and traditional border details.',
    'Crimson Heritage is a stitched Slub Silk suit in deep crimson red with charcoal and ivory floral prints. A round slit neckline and black tassel ties finish the shirt, while the matching trousers have scattered motifs and mustard-gold, charcoal and ivory hem borders. The three-piece look adds a crimson floral dupatta with bold striped and traditional border details.'),
  ('crimson-rose',
    '2-piece: printed shirt and matching trousers. 3-piece: the shirt and trousers plus the coordinated printed dupatta. Separate package prices; confirm your chosen option with YASRAF before ordering.',
    '2PC: printed shirt and matching trousers. 3PC: the shirt and trousers plus the coordinated printed dupatta.',
    'Crimson Rose is a stitched Slub Silk suit with a midnight navy base and vivid red and coral floral prints. The shirt features a round neckline and black tassel detailing, with coordinating straight trousers carrying floral motifs and a printed hem border. The three-piece look features a floral dupatta with red and gold-toned borders.',
    'Crimson Rose is a stitched Slub Silk suit with a midnight navy base and vivid red and coral floral prints. The shirt features a round neckline and black tassel detailing, with coordinating straight trousers carrying floral motifs and a printed hem border. The three-piece look features a floral dupatta with red and gold-toned borders.'),
  ('fuchsia-bloom',
    '2-piece: printed shirt and matching trousers. 3-piece: the shirt and trousers plus the coordinated printed dupatta. Separate package prices; confirm your chosen option with YASRAF before ordering.',
    '2PC: printed shirt and matching trousers. 3PC: the shirt and trousers plus the coordinated printed dupatta.',
    'Fuchsia Bloom is a stitched Slub Silk suit in deep magenta with yellow floral vine prints and a round slit neckline finished with black tassel ties. Matching trousers carry scattered yellow motifs and a printed hem border. The three-piece look pairs the outfit with a mustard-gold floral dupatta framed in cream and deep magenta.',
    'Fuchsia Bloom is a stitched Slub Silk suit in deep magenta with yellow floral vine prints and a round slit neckline finished with black tassel ties. Matching trousers carry scattered yellow motifs and a printed hem border. The three-piece look pairs the outfit with a mustard-gold floral dupatta framed in cream and deep magenta.'),
  ('golden-ember',
    '2-piece: printed shirt and matching trousers. 3-piece: the shirt and trousers plus the coordinated printed dupatta. Separate package prices; confirm your chosen option with YASRAF before ordering.',
    '2PC: printed shirt and matching trousers. 3PC: the shirt and trousers plus the coordinated printed dupatta.',
    'Golden Ember is a stitched Slub Silk suit with a rust-maroon and dark striped base highlighted by mustard-yellow floral vines. A round slit neckline and black tassel ties complement matching striped trousers with a bold mustard geometric hem. The three-piece look adds a mustard and black geometric dupatta with contrasting traditional borders.',
    'Golden Ember is a stitched Slub Silk suit with a rust-maroon and dark striped base highlighted by mustard-yellow floral vines. A round slit neckline and black tassel ties complement matching striped trousers with a bold mustard geometric hem. The three-piece look adds a mustard and black geometric dupatta with contrasting traditional borders.'),
  ('golden-petal',
    '2-piece: printed shirt and matching trousers. 3-piece: the shirt and trousers plus the coordinated printed dupatta. Separate package prices; confirm your chosen option with YASRAF before ordering.',
    '2PC: printed shirt and matching trousers. 3PC: the shirt and trousers plus the coordinated printed dupatta.',
    'Golden Petal is a stitched Slub Silk suit with a rich royal blue base and mustard floral prints. The round neckline, black tassels and matching printed trousers with a geometric border give the outfit a traditional finish. The three-piece look includes a coordinated dupatta with a geometric pattern and floral border.',
    'Golden Petal is a stitched Slub Silk suit with a rich royal blue base and mustard floral prints. The round neckline, black tassels and matching printed trousers with a geometric border give the outfit a traditional finish. The three-piece look includes a coordinated dupatta with a geometric pattern and floral border.'),
  ('leaf-green-floral-chevron',
    'Floral printed kurta; matching printed palazzo trousers; chevron-pattern dupatta with floral border.',
    '2PC: Shirt and trousers (without dupatta). 3PC: Floral printed kurta; matching printed palazzo trousers; chevron-pattern dupatta with floral border.',
    'Leaf Green Floral Chevron is a stitched 3-piece suit in fresh leaf green with an all-over floral printed kurta and matching palazzo trousers. Small floral motifs and a detailed printed hem border coordinate with the green, beige and tan chevron-pattern dupatta. The floral border adds a graceful finish for everyday wear.',
    'Leaf Green Floral Chevron is a stitched suit in fresh leaf green with an all-over floral printed kurta and matching palazzo trousers. Small floral motifs and a detailed printed hem border coordinate with the green, beige and tan chevron-pattern dupatta. The floral border adds a graceful finish for everyday wear.'),
  ('saffron-emerald',
    '2-piece: printed shirt and matching trousers. 3-piece: the shirt and trousers plus the coordinated printed dupatta. Separate package prices; confirm your chosen option with YASRAF before ordering.',
    '2PC: printed shirt and matching trousers. 3PC: the shirt and trousers plus the coordinated printed dupatta.',
    'Saffron Emerald is a stitched Slub Silk suit in mustard gold with delicate teal and earthy floral detailing. Its round slit neckline and black tassels coordinate with matching printed trousers and a decorative floral border. The three-piece look adds a deep teal printed dupatta framed with mustard floral borders for a distinctive contrast.',
    'Saffron Emerald is a stitched Slub Silk suit in mustard gold with delicate teal and earthy floral detailing. Its round slit neckline and black tassels coordinate with matching printed trousers and a decorative floral border. The three-piece look adds a deep teal printed dupatta framed with mustard floral borders for a distinctive contrast.'),
  ('blooming-rose',
    '2-piece: printed shirt and matching trousers. 3-piece: the shirt and trousers plus the coordinated printed dupatta. Separate package prices; confirm your chosen option with YASRAF before ordering.',
    '2PC: printed shirt and matching trousers. 3PC: the shirt and trousers plus the coordinated printed dupatta.',
    'Blooming Rose is a stitched Slub Silk suit with a soft lemon yellow base and red and golden rose prints. The neckline is finished with black tassel detailing and paired with coordinated printed trousers. Choose the two-piece look or a three-piece look with a coordinating printed dupatta for everyday styling or family gatherings.',
    'Blooming Rose is a stitched Slub Silk suit with a soft lemon yellow base and red and golden rose prints. The neckline is finished with black tassel detailing and paired with coordinated printed trousers. Choose the two-piece look or a three-piece look with a coordinating printed dupatta for everyday styling or family gatherings.'),
  ('crimson-bloom',
    '2-piece: printed shirt and matching trousers. 3-piece: the shirt and trousers plus the coordinated printed dupatta. Separate package prices; confirm your chosen option with YASRAF before ordering.',
    '2PC: printed shirt and matching trousers. 3PC: the shirt and trousers plus the coordinated printed dupatta.',
    'Crimson Bloom is a stitched Slub Silk suit in ruby crimson with delicate floral prints and an elegant black-tassel neckline. The matching trousers complement the shirt for everyday and semi-formal wear. The three-piece look adds a contrasting printed dupatta to complete the outfit.',
    'Crimson Bloom is a stitched Slub Silk suit in ruby crimson with delicate floral prints and an elegant black-tassel neckline. The matching trousers complement the shirt for everyday and semi-formal wear. The three-piece look adds a contrasting printed dupatta to complete the outfit.'),
  ('golden-blossom',
    '2-piece: printed shirt and matching trousers. 3-piece: the shirt and trousers plus the coordinated printed dupatta. Separate package prices; confirm your chosen option with YASRAF before ordering.',
    '2PC: printed shirt and matching trousers. 3PC: the shirt and trousers plus the coordinated printed dupatta.',
    'Golden Blossom is a stitched Slub Silk suit in deep teal navy with golden floral prints, an elegant neckline and black tassel detailing. Matching straight trousers are finished with printed borders. The three-piece look adds a botanical patchwork dupatta in mustard, beige, brown and navy for a coordinated statement.',
    'Golden Blossom is a stitched Slub Silk suit in deep teal navy with golden floral prints, an elegant neckline and black tassel detailing. Matching straight trousers are finished with printed borders. The three-piece look adds a botanical patchwork dupatta in mustard, beige, brown and navy for a coordinated statement.'),
  ('sunlit-royal-garden',
    'Two-piece set: printed kameez and matching trousers.',
    '2PC: Printed kameez and matching trousers. 3PC: Kameez, trousers and dupatta.',
    'Sunlit Royal Garden is a stitched 2-piece chiffon silk suit in golden mustard yellow, with multicoloured floral prints, a navy blue neckline and statement printed sleeves. Matching trousers complete the outfit. The design pairs a bright floral palette with an everyday coordinated silhouette.',
    'Sunlit Royal Garden is a stitched chiffon silk suit in golden mustard yellow, with multicoloured floral prints, a navy blue neckline and statement printed sleeves. Matching trousers complete the outfit. The design pairs a bright floral palette with an everyday coordinated silhouette.'),
  ('alina',
    'Printed shirt and matching printed trousers as pictured; confirm any additional pieces with YASRAF.',
    '2PC: Printed shirt and matching printed trousers. 3PC: Shirt, trousers and dupatta.',
    'Alina is a stitched ivory and royal blue printed outfit with ornamental motifs and delicate green floral accents. Coordinated printed trousers and detailed borders create a fresh, balanced everyday look. Choose your listed size and check the product photographs for the print placement.',
    'Alina is a stitched ivory and royal blue printed outfit with ornamental motifs and delicate green floral accents. Coordinated printed trousers and detailed borders create a fresh, balanced everyday look. Choose your listed size and check the product photographs for the print placement.'),
  ('ayla',
    'Printed shirt and matching printed trousers as pictured; confirm any additional pieces with YASRAF.',
    '2PC: Printed shirt and matching printed trousers. 3PC: Shirt, trousers and dupatta.',
    'Ayla is a stitched blue and ivory printed outfit with bright blue floral and ornamental motifs. The long straight shirt features patterned cuffs and hem borders; matching printed trousers complete the pictured ensemble. A fresh, versatile design for everyday Pakistani dressing.',
    'Ayla is a stitched blue and ivory printed outfit with bright blue floral and ornamental motifs. The long straight shirt features patterned cuffs and hem borders; matching printed trousers complete the pictured ensemble. A fresh, versatile design for everyday Pakistani dressing.'),
  ('aylin',
    'Embroidered shirt with cutwork detailing; matching trousers; softly printed dupatta.',
    '2PC: Shirt and trousers (without dupatta). 3PC: Embroidered shirt with cutwork detailing; matching trousers; softly printed dupatta.',
    'Aylin is a stitched 3-piece Katrai suit in dusty lavender with delicate floral embroidery and cutwork on the neckline, sleeves and hem. The softly printed dupatta and matching trousers complete a graceful seasonal outfit for daytime gatherings and everyday elegance.',
    'Aylin is a stitched Katrai suit in dusty lavender with delicate floral embroidery and cutwork on the neckline, sleeves and hem. The softly printed dupatta and matching trousers complete a graceful seasonal outfit for daytime gatherings and everyday elegance.'),
  ('azure-bloom',
    'Floral printed shirt with embroidered cutwork; matching floral trousers; printed dupatta.',
    '2PC: Shirt and trousers (without dupatta). 3PC: Floral printed shirt with embroidered cutwork; matching floral trousers; printed dupatta.',
    'Azure Bloom is a stitched 3-piece silk suit in powder ice blue, featuring floral prints and embroidered cutwork. A detailed neckline, scalloped lace and embroidered sleeves coordinate with matching floral trousers and a printed dupatta. A refined option for daytime festive gatherings.',
    'Azure Bloom is a stitched silk suit in powder ice blue, featuring floral prints and embroidered cutwork. A detailed neckline, scalloped lace and embroidered sleeves coordinate with matching floral trousers and a printed dupatta. A refined option for daytime festive gatherings.'),
  ('azure-bloom-ivory',
    'Floral printed shirt with white lace detailing; matching printed straight trousers; coordinated printed dupatta.',
    '2PC: Shirt and trousers (without dupatta). 3PC: Floral printed shirt with white lace detailing; matching printed straight trousers; coordinated printed dupatta.',
    'Azure Bloom Ivory is a stitched 3-piece slub suit with an ivory base and vibrant blue floral print. Delicate white lace embellishment accents the neckline, front, hem and sleeves. Printed straight trousers and a coordinated printed dupatta complete the look for casual, daytime and semi-formal wear.',
    'Azure Bloom Ivory is a stitched slub suit with an ivory base and vibrant blue floral print. Delicate white lace embellishment accents the neckline, front, hem and sleeves. Printed straight trousers and a coordinated printed dupatta complete the look for casual, daytime and semi-formal wear.'),
  ('dusty-azure-blue',
    'Floral shirt with lace and pearl detailing; matching floral trousers; lightweight printed dupatta with decorative borders.',
    '2PC: Shirt and trousers (without dupatta). 3PC: Floral shirt with lace and pearl detailing; matching floral trousers; lightweight printed dupatta with decorative borders.',
    'Azure Blossom is a stitched 3-piece slub suit in a dusty azure blue floral print. White lace embroidery, pearl embellishments on the neckline and a scalloped hem give the shirt a detailed finish, with matching floral trousers and a lightweight printed dupatta framed by decorative borders. Style it for everyday and semi-formal occasions.',
    'Azure Blossom is a stitched slub suit in a dusty azure blue floral print. White lace embroidery, pearl embellishments on the neckline and a scalloped hem give the shirt a detailed finish, with matching floral trousers and a lightweight printed dupatta framed by decorative borders. Style it for everyday and semi-formal occasions.'),
  ('elara',
    'Photographed with printed shirt, coordinated trousers and printed dupatta; confirm package contents before ordering.',
    '2PC: Printed shirt and coordinated trousers. 3PC: Printed shirt, trousers and printed dupatta.',
    'Elara is a stitched peach beige outfit with deep pink paisley and floral prints and contrasting dark accents. The detailed printed neckline, coordinated trousers and printed dupatta shown in the photographs create a graceful traditional look for daytime styling.',
    'Elara is a stitched peach beige outfit with deep pink paisley and floral prints and contrasting dark accents. The detailed printed neckline, coordinated trousers and printed dupatta shown in the photographs create a graceful traditional look for daytime styling.'),
  ('lavender-clat',
    'Embroidered slub shirt; matching floral printed trousers; lightweight printed dupatta.',
    '2PC: Shirt and trousers (without dupatta). 3PC: Embroidered slub shirt; matching floral printed trousers; lightweight printed dupatta.',
    'Lavender Éclat is a stitched 3-piece slub suit in ivory and lavender. Plum and ivory embroidery decorates the front and sleeves, with a detailed neckline, matching floral printed trousers and a lightweight printed dupatta. A graceful choice for daytime events and semi-formal styling.',
    'Lavender Éclat is a stitched slub suit in ivory and lavender. Plum and ivory embroidery decorates the front and sleeves, with a detailed neckline, matching floral printed trousers and a lightweight printed dupatta. A graceful choice for daytime events and semi-formal styling.'),
  ('mehr',
    'Printed shirt, matching printed trousers and coordinated printed dupatta.',
    '2PC: Shirt and trousers (without dupatta). 3PC: Printed shirt, matching printed trousers and coordinated printed dupatta.',
    'Mehr is a stitched 3-piece Slub Silk ensemble in deep teal green with vibrant floral motifs, intricate borders and delicate lace-inspired detailing. Matching printed trousers and a coordinated floral dupatta complete the outfit for family occasions and seasonal styling.',
    'Mehr is a stitched Slub Silk ensemble in deep teal green with vibrant floral motifs, intricate borders and delicate lace-inspired detailing. Matching printed trousers and a coordinated floral dupatta complete the outfit for family occasions and seasonal styling.'),
  ('rivah',
    'Floral and paisley printed shirt; mulberry trousers; printed dupatta.',
    '2PC: Shirt and trousers (without dupatta). 3PC: Floral and paisley printed shirt; mulberry trousers; printed dupatta.',
    'Rivah is a stitched 3-piece slub suit in rich charcoal plum, soft pink and mint. Intricate floral and paisley prints are paired with vibrant mulberry trousers and a coordinated printed dupatta. The contrast of deep purples and lighter accents creates a timeless seasonal look.',
    'Rivah is a stitched slub suit in rich charcoal plum, soft pink and mint. Intricate floral and paisley prints are paired with vibrant mulberry trousers and a coordinated printed dupatta. The contrast of deep purples and lighter accents creates a timeless seasonal look.'),
  ('zaria',
    'Photographed with printed shirt, coordinated trousers and printed dupatta; confirm package contents before ordering.',
    '2PC: Printed shirt and coordinated trousers. 3PC: Printed shirt, trousers and printed dupatta.',
    'Zaria is a stitched cream-beige printed outfit with rich plum, magenta and green floral and ornamental motifs. The shirt is framed by navy and mustard geometric borders, while the trousers and floral dupatta shown in the photographs coordinate the look. A colourful choice for daytime gatherings.',
    'Zaria is a stitched cream-beige printed outfit with rich plum, magenta and green floral and ornamental motifs. The shirt is framed by navy and mustard geometric borders, while the trousers and floral dupatta shown in the photographs coordinate the look. A colourful choice for daytime gatherings.'),
  ('zehra',
    'Floral and geometric printed shirt; coordinated trousers; printed dupatta.',
    '2PC: Shirt and trousers (without dupatta). 3PC: Floral and geometric printed shirt; coordinated trousers; printed dupatta.',
    'Zehra is a stitched 3-piece slub suit in deep plum purple with intricate floral and geometric prints. Coordinated trousers and a printed dupatta complete the outfit. The rich monochromatic palette and traditional pattern work make it suitable for seasonal gatherings and refined everyday wear.',
    'Zehra is a stitched slub suit in deep plum purple with intricate floral and geometric prints. Coordinated trousers and a printed dupatta complete the outfit. The rich monochromatic palette and traditional pattern work make it suitable for seasonal gatherings and refined everyday wear.'),
  ('olive-botanical-elegance-3-piece-suit',
    'Printed shirt with lace and floral embroidery; matching printed trousers; coordinated printed dupatta.',
    '2PC: Shirt and trousers (without dupatta). 3PC: Printed shirt with lace and floral embroidery; matching printed trousers; coordinated printed dupatta.',
    'Olive Botanical Elegance is a stitched 3-piece Kotrai suit with a soft olive green botanical print, white lace detailing and floral embroidery on the sleeves and hem. Coordinated printed trousers and dupatta complete the outfit for day gatherings, festive visits and everyday dressing.',
    'Olive Botanical Elegance is a stitched Kotrai suit with a soft olive green botanical print, white lace detailing and floral embroidery on the sleeves and hem. Coordinated printed trousers and dupatta complete the outfit for day gatherings, festive visits and everyday dressing.'),
  ('teal-blossom',
    'Printed shirt with embroidered neckline; matching printed trousers; geometric-bordered printed dupatta.',
    '2PC: Shirt and trousers (without dupatta). 3PC: Printed shirt with embroidered neckline; matching printed trousers; geometric-bordered printed dupatta.',
    'Teal Blossom is a stitched 3-piece Kotrai suit in deep teal blue, decorated with coral and golden floral prints. Its embroidered neckline, white lace detailing and intricate floral borders coordinate with printed trousers and a geometric-bordered dupatta. Style it for family gatherings, festive occasions or everyday wear.',
    'Teal Blossom is a stitched Kotrai suit in deep teal blue, decorated with coral and golden floral prints. Its embroidered neckline, white lace detailing and intricate floral borders coordinate with printed trousers and a geometric-bordered dupatta. Style it for family gatherings, festive occasions or everyday wear.'),
  ('floral-charm-3-piece-suit',
    'Floral printed and embroidered shirt; matching floral printed wide-leg trousers; printed dupatta with decorative borders.',
    '2PC: Shirt and trousers (without dupatta). 3PC: Floral printed and embroidered shirt; matching floral printed wide-leg trousers; printed dupatta with decorative borders.',
    'Floral Charm is a stitched 3-piece Kotrai suit in navy blue with multicoloured floral prints. White embroidery highlights the neckline, front panels, sleeves and hem. Coordinated wide-leg floral trousers and a printed dupatta with decorative borders create a polished look for casual and semi-formal occasions.',
    'Floral Charm is a stitched Kotrai suit in navy blue with multicoloured floral prints. White embroidery highlights the neckline, front panels, sleeves and hem. Coordinated wide-leg floral trousers and a printed dupatta with decorative borders create a polished look for casual and semi-formal occasions.'),
  ('plum-rose-elegance-3-piece-embroidered-suit',
    'Floral printed and embroidered shirt; matching floral printed trousers; rose-print dupatta with geometric borders.',
    '2PC: Shirt and trousers (without dupatta). 3PC: Floral printed and embroidered shirt; matching floral printed trousers; rose-print dupatta with geometric borders.',
    'Plum Rose Elegance is a stitched 3-piece embroidered Kotrai suit with a deep plum base and mauve rose prints. White embroidery decorates the neckline, front, sleeves and hem with delicate white tassels. Matching floral trousers and a dupatta with oversized roses and geometric borders suit semi-formal styling and family celebrations.',
    'Plum Rose Elegance is a stitched embroidered Kotrai suit with a deep plum base and mauve rose prints. White embroidery decorates the neckline, front, sleeves and hem with delicate white tassels. Matching floral trousers and a dupatta with oversized roses and geometric borders suit semi-formal styling and family celebrations.'),
  ('watercolor-bloom-elegance-3-piece-embroidered-suit',
    'Floral printed and embroidered shirt; matching printed trousers; printed dupatta with fuchsia and teal borders.',
    '2PC: Shirt and trousers (without dupatta). 3PC: Floral printed and embroidered shirt; matching printed trousers; printed dupatta with fuchsia and teal borders.',
    'Watercolor Bloom Elegance is a stitched embroidered 3-piece Kotrai suit on a soft ivory base with multicoloured watercolor floral prints. White embroidery accents the neckline, front, sleeves and hem, with delicate tassels. Matching printed trousers and a dupatta framed in fuchsia and teal complete the look for day gatherings and semi-formal occasions.',
    'Watercolor Bloom Elegance is a stitched embroidered Kotrai suit on a soft ivory base with multicoloured watercolor floral prints. White embroidery accents the neckline, front, sleeves and hem, with delicate tassels. Matching printed trousers and a dupatta framed in fuchsia and teal complete the look for day gatherings and semi-formal occasions.'),
  ('zarelle-mist',
    'Printed shirt, matching printed trousers and coordinated paisley-bordered dupatta.',
    '2PC: Shirt and trousers (without dupatta). 3PC: Printed shirt, matching printed trousers and coordinated paisley-bordered dupatta.',
    'Zarelle Mist is a stitched 3-piece Kotrai suit in dusty taupe beige with ivory floral prints. The matching printed trousers and coordinated dupatta have an understated palette, with intricate paisley borders adding detail to the look. A timeless choice for everyday dressing.',
    'Zarelle Mist is a stitched Kotrai suit in dusty taupe beige with ivory floral prints. The matching printed trousers and coordinated dupatta have an understated palette, with intricate paisley borders adding detail to the look. A timeless choice for everyday dressing.'),
  ('celestial-ice-blue',
    'Embellished silk shirt; matching silk trousers; sheer net dupatta with scalloped lace borders.',
    '2PC: Shirt and trousers (without dupatta). 3PC: Embellished silk shirt; matching silk trousers; sheer net dupatta with scalloped lace borders.',
    'Celestial Ice Blue is a stitched 3-piece silk suit in dusty ice blue. Its hand-embellished pearl, sequin and beadwork neckline, scattered motifs and silver and soft peach floral embroidery create a detailed front and hem. Matching silk trousers and a sheer net dupatta with scalloped lace borders complete the formal look.',
    'Celestial Ice Blue is a stitched silk suit in dusty ice blue. Its hand-embellished pearl, sequin and beadwork neckline, scattered motifs and silver and soft peach floral embroidery create a detailed front and hem. Matching silk trousers and a sheer net dupatta with scalloped lace borders complete the formal look.'),
  ('ivory-roselle-3-piece-embroidered-suit',
    'Floral printed shirt with embroidered neckline, sleeves and hem; matching floral printed wide-leg trousers; printed dupatta with decorative borders.',
    '2PC: Shirt and trousers (without dupatta). 3PC: Floral printed shirt with embroidered neckline, sleeves and hem; matching floral printed wide-leg trousers; printed dupatta with decorative borders.',
    'Ivory Roselle is a stitched 3-piece Khaddar Silk suit in pearl ivory and deep maroon. The floral printed shirt features embroidery on the neckline, sleeves and hem, paired with matching floral printed wide-leg trousers and a printed dupatta with decorative borders. An elegant Eastern wear choice for casual, semi-formal and festive gatherings.',
    'Ivory Roselle is a stitched Khaddar Silk suit in pearl ivory and deep maroon. The floral printed shirt features embroidery on the neckline, sleeves and hem, paired with matching floral printed wide-leg trousers and a printed dupatta with decorative borders. An elegant Eastern wear choice for casual, semi-formal and festive gatherings.'),
  ('ruby-royale',
    'Embellished silk shirt; matching trousers; embroidered sheer dupatta.',
    '2PC: Shirt and trousers (without dupatta). 3PC: Embellished silk shirt; matching trousers; embroidered sheer dupatta.',
    'Ruby Royale is a stitched luxury 3-piece silk suit in deep ruby maroon with golden moti, sitara and floral embroidery. An embellished neckline, detailed borders and side dori tassels coordinate with matching trousers and a delicate embroidered sheer dupatta. Style it for wedding celebrations, festive dinners and formal occasions.',
    'Ruby Royale is a stitched luxury silk suit in deep ruby maroon with golden moti, sitara and floral embroidery. An embellished neckline, detailed borders and side dori tassels coordinate with matching trousers and a delicate embroidered sheer dupatta. Style it for wedding celebrations, festive dinners and formal occasions.'),
  ('silver-sage',
    'Embellished chiffon silk shirt; matching wide-leg trousers; embroidered sheer dupatta.',
    '2PC: Shirt and trousers (without dupatta). 3PC: Embellished chiffon silk shirt; matching wide-leg trousers; embroidered sheer dupatta.',
    'Silver Sage is a stitched 3-piece chiffon silk formal suit in soft sage-grey. Shimmering silver sequins, delicate moti and sitara work and floral embellishments coordinate with wide-leg trousers and an embroidered sheer dupatta. An elegant choice for wedding dinners, parties and festive celebrations.',
    'Silver Sage is a stitched chiffon silk formal suit in soft sage-grey. Shimmering silver sequins, delicate moti and sitara work and floral embellishments coordinate with wide-leg trousers and an embroidered sheer dupatta. An elegant choice for wedding dinners, parties and festive celebrations.')
) AS c(slug,old_includes,new_includes,old_description,new_description)
WHERE p.slug=c.slug;

-- Existing bags retain their original price as 3PC; only their package
-- metadata changes. Historical orders are deliberately not reclassified.
WITH upgraded AS (
  UPDATE public.customer_cart_items ci SET package_code='3pc',updated_at=now()
  FROM public.products p WHERE p.id=ci.product_id AND p.package_mode='both' AND ci.package_code='standard'
  RETURNING ci.cart_id
)
UPDATE public.customer_carts c SET version=version+1,updated_at=now()
WHERE c.id IN (SELECT cart_id FROM upgraded);

-- Keep the buying guide consistent with the live package selector.
UPDATE public.blog_posts
SET content_html=replace(replace(content_html,'<p>YASRAF offers several designs at accessible catalogue prices. At the time of writing, Golden Ember is listed at <strong>Rs. 2,499</strong> and Blooming Rose at <strong>Rs. 2,500</strong>. Both are presented in two-piece and three-piece styles, and these packages have different prices. The listed product prices are not a promise that both packages cost the same. Please confirm your preferred package and its separate price with YASRAF before ordering.</p>','<p>YASRAF lets you choose either a stitched 2PC (shirt and trousers) or a stitched 3PC (shirt, trousers and dupatta) directly on each product page. As of 3 December 2026, Golden Ember is Rs. 2,299 for 2PC and Rs. 2,499 for 3PC; Blooming Rose is Rs. 2,300 for 2PC and Rs. 2,500 for 3PC. When the listed 3PC price is under Rs. 3,000, the 2PC option is Rs. 200 less. For designs priced at Rs. 3,000 and above, the 2PC option is Rs. 400 less. The live product page always shows the latest price of each package.</p>'),
  '<p>Ivory Roselle was listed at <strong>Rs. 4,599</strong> on 3 December 2026; check its live product page for current pricing. It illustrates the difference between a simple everyday two-piece and a more fully detailed three-piece ensemble. Its extra decorative details and coordinated dupatta make it a particularly attractive option if you are shopping for an elegant family gathering or a semi-formal event.</p>','<p>As of 3 December 2026, Ivory Roselle is Rs. 4,199 for 2PC or Rs. 4,599 for 3PC; check its live product page for current pricing. Its extra decorative details and coordinated dupatta make the 3PC option particularly attractive for an elegant family gathering or semi-formal event, while the 2PC option includes the same stitched shirt and trousers without the dupatta.</p>'),updated_at=now()
WHERE slug='2-piece-vs-3-piece-suits-in-pakistan'
  AND (strpos(content_html,'<p>YASRAF offers several designs at accessible catalogue prices. At the time of writing, Golden Ember is listed at <strong>Rs. 2,499</strong> and Blooming Rose at <strong>Rs. 2,500</strong>. Both are presented in two-piece and three-piece styles, and these packages have different prices. The listed product prices are not a promise that both packages cost the same. Please confirm your preferred package and its separate price with YASRAF before ordering.</p>')>0 OR strpos(content_html,'<p>Ivory Roselle was listed at <strong>Rs. 4,599</strong> on 3 December 2026; check its live product page for current pricing. It illustrates the difference between a simple everyday two-piece and a more fully detailed three-piece ensemble. Its extra decorative details and coordinated dupatta make it a particularly attractive option if you are shopping for an elegant family gathering or a semi-formal event.</p>')>0);

COMMIT;
