-- Minimal isolated schema matching the production columns and cart/variant
-- constraints exercised by the garment-package migration. Test data is synthetic.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE SCHEMA extensions;
CREATE EXTENSION pgcrypto SCHEMA extensions;
CREATE SCHEMA yasraf_private;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true),'')::uuid $$;
CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT current_setting('test.admin', true)='true' $$;
CREATE FUNCTION yasraf_private.next_admin_order_number() RETURNS text LANGUAGE sql AS $$ SELECT gen_random_uuid()::text $$;
CREATE TABLE public.store_settings (key text PRIMARY KEY,value jsonb);
CREATE TABLE public.blog_posts (slug text PRIMARY KEY,content_html text,updated_at timestamptz DEFAULT now());
CREATE TABLE public.customer_cart_merges (user_id uuid,merge_key text,payload jsonb,PRIMARY KEY (user_id,merge_key));
CREATE TABLE yasraf_private.checkout_requests (key text PRIMARY KEY,payload_hash text,response jsonb);
CREATE TABLE yasraf_private.order_tokens (order_id text PRIMARY KEY,token_hash text);
CREATE TABLE public.products (
  id text NOT NULL,
  slug text,
  title text NOT NULL,
  subheading text,
  category text NOT NULL,
  category_label text,
  collections text[] DEFAULT '{}'::text[],
  price numeric NOT NULL,
  original_price numeric,
  badge text,
  rating numeric,
  reviews_count integer DEFAULT 0,
  description text,
  details text[] DEFAULT '{}'::text[],
  fabric text,
  includes text,
  care_instructions text,
  size_guide jsonb DEFAULT '{}'::jsonb,
  related_product_ids text[] DEFAULT '{}'::text[],
  images text[] DEFAULT '{}'::text[] NOT NULL,
  colors jsonb DEFAULT '[]'::jsonb NOT NULL,
  sizes text[] DEFAULT '{}'::text[] NOT NULL,
  is_published boolean DEFAULT false,
  is_new boolean DEFAULT false,
  is_featured boolean DEFAULT false,
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
  product_video_path text,
  product_instagram_url text,
  CONSTRAINT products_check CHECK (((original_price IS NULL) OR (original_price >= price))),
  CONSTRAINT products_pkey PRIMARY KEY (id),
  CONSTRAINT products_price_check CHECK ((price >= (0)::numeric)),
  CONSTRAINT products_rating_check CHECK (((rating IS NULL) OR ((rating >= (0)::numeric) AND (rating <= (5)::numeric)))),
  CONSTRAINT products_reviews_count_check CHECK ((reviews_count >= 0)),
  CONSTRAINT products_slug_key UNIQUE (slug)
);
CREATE TABLE public.product_variants (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  product_id text NOT NULL,
  sku text NOT NULL,
  size text NOT NULL,
  color text NOT NULL,
  price numeric NOT NULL,
  stock integer DEFAULT 0 NOT NULL,
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL,
  CONSTRAINT product_variants_pkey PRIMARY KEY (id),
  CONSTRAINT product_variants_price_check CHECK ((price >= (0)::numeric)),
  CONSTRAINT product_variants_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  CONSTRAINT product_variants_stock_check CHECK ((stock >= 0)),
  CONSTRAINT yasraf_variant_options_unique UNIQUE (product_id, size, color) DEFERRABLE,
  CONSTRAINT yasraf_variant_sku_unique UNIQUE (sku) DEFERRABLE
);
CREATE TABLE public.customer_carts (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  user_id uuid NOT NULL,
  version bigint DEFAULT 0 NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  PRIMARY KEY (id), UNIQUE (user_id)
);
CREATE TABLE public.customer_cart_items (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  cart_id uuid NOT NULL,
  product_id text NOT NULL,
  variant_id text,
  size text DEFAULT ''::text NOT NULL,
  color text,
  quantity integer NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT customer_cart_items_cart_id_fkey FOREIGN KEY (cart_id) REFERENCES customer_carts(id) ON DELETE CASCADE,
  CONSTRAINT customer_cart_items_cart_id_product_id_variant_id_size_colo_key UNIQUE NULLS NOT DISTINCT (cart_id, product_id, variant_id, size, color),
  CONSTRAINT customer_cart_items_pkey PRIMARY KEY (id),
  CONSTRAINT customer_cart_items_quantity_check CHECK (((quantity >= 1) AND (quantity <= 999)))
);
CREATE TABLE public.orders (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  order_id text NOT NULL,
  user_id uuid,
  status text DEFAULT 'Order Received'::text NOT NULL,
  current_step integer DEFAULT 1 NOT NULL,
  customer_name text NOT NULL,
  customer_email text,
  customer_phone text NOT NULL,
  shipping_address text NOT NULL,
  city text NOT NULL,
  province text NOT NULL,
  postal_code text,
  notes text,
  payment_method text DEFAULT 'cod'::text NOT NULL,
  payment_status text DEFAULT 'pending'::text NOT NULL,
  currency text DEFAULT 'PKR'::text NOT NULL,
  subtotal numeric NOT NULL,
  shipping_fee numeric NOT NULL,
  total numeric NOT NULL,
  courier_tracking text,
  estimated_delivery text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  order_number text DEFAULT yasraf_private.next_admin_order_number() NOT NULL,
  is_archived boolean DEFAULT false NOT NULL,
  archived_at timestamp with time zone,
  archived_by uuid,
  PRIMARY KEY(id), UNIQUE(order_id)
);
CREATE TABLE public.order_items (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  order_id text NOT NULL,
  product_id text,
  variant_id uuid,
  title text NOT NULL,
  sku text NOT NULL,
  size text NOT NULL,
  color text,
  quantity integer NOT NULL,
  price numeric NOT NULL,
  unit_price numeric NOT NULL,
  line_total numeric NOT NULL,
  image text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT order_items_check CHECK ((line_total = (unit_price * (quantity)::numeric))),
  CONSTRAINT order_items_order_id_fkey FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE CASCADE,
  CONSTRAINT order_items_pkey PRIMARY KEY (id),
  CONSTRAINT order_items_price_check CHECK ((price >= (0)::numeric)),
  CONSTRAINT order_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL,
  CONSTRAINT order_items_quantity_check CHECK ((quantity > 0)),
  CONSTRAINT order_items_unit_price_check CHECK ((unit_price >= (0)::numeric)),
  CONSTRAINT order_items_variant_id_fkey FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE SET NULL
);
CREATE OR REPLACE FUNCTION public.replace_customer_cart(p_items jsonb, p_expected_version bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE c uuid; cv bigint; result jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 INSERT INTO public.customer_carts(user_id) VALUES(auth.uid()) ON CONFLICT(user_id) DO NOTHING;
 SELECT id,version INTO c,cv FROM public.customer_carts WHERE user_id=auth.uid() FOR UPDATE;
 IF p_expected_version IS NOT NULL AND cv<>p_expected_version THEN RAISE EXCEPTION 'Cart changed; reload before saving'; END IF;
 DELETE FROM public.customer_cart_items WHERE cart_id=c;
 result=public.merge_guest_cart_items(p_items,NULL);
 RETURN jsonb_build_object('success',true,'version',cv+1);
END $function$;
