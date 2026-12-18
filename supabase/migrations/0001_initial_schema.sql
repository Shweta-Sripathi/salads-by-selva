-- ============================================================================
-- Salads by Selva — 0001_initial_schema.sql
-- Complete PostgreSQL / Supabase schema with FK indexes, composite indexes,
-- Regular & Large size pricing, multi-kitchen extension (kitchen_id),
-- delivery partner stub, and full auditability.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ---------- ENUMS ----------
do $$ begin
  create type public.user_role as enum ('CUSTOMER', 'CHEF', 'ADMIN');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.portion_size as enum ('REGULAR', 'LARGE');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.order_type as enum ('ONE_TIME', 'SUBSCRIPTION', 'FAMILY', 'TEAM');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.order_status as enum (
    'PENDING_PAYMENT',
    'PAYMENT_VERIFIED',
    'CONFIRMED',
    'PREPARING',
    'PACKED',
    'OUT_FOR_DELIVERY',
    'DELIVERED',
    'CANCELLED'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.payment_method as enum ('GPAY_QR', 'UPI', 'RAZORPAY');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.payment_status as enum ('PENDING', 'VERIFIED', 'REJECTED', 'REFUNDED');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.subscription_plan as enum ('WEEKLY', 'MONTHLY', 'FAMILY', 'TEAM');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.subscription_status as enum ('ACTIVE', 'PAUSED', 'CANCELLED', 'EXPIRED');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.inventory_unit as enum ('kg', 'g', 'L', 'ml', 'pcs', 'dozen', 'pack');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.inventory_tx_type as enum ('PURCHASE', 'ORDER_DEDUCTION', 'ORDER_RESTORE', 'WASTE', 'ADJUSTMENT');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.waste_reason as enum ('SPOILAGE', 'OVER_PREP', 'TRIM', 'DAMAGED', 'EXPIRED');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.discount_type as enum ('PERCENTAGE', 'FLAT');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.ticket_status as enum ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED');
exception when duplicate_object then null; end $$;

-- ---------- UPDATED_AT TRIGGER ----------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------- 1. KITCHENS (Multi-Kitchen Extension Point) ----------
create table if not exists public.kitchens (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Salads by Selva — Madipakkam',
  slug text not null unique,
  address text not null default 'Madipakkam, Chennai, Tamil Nadu',
  locality text not null default 'Madipakkam',
  city text not null default 'Chennai',
  state text not null default 'Tamil Nadu',
  pincode text not null default '600091',
  serviceable_pincodes text[] not null default array['600091', '600088', '600042', '600061', '600117', '600100', '600043', '600073'],
  is_open boolean not null default true,
  cutoff_hour integer not null default 18 check (cutoff_hour between 0 and 23),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- 2. PROFILES (RBAC + Permissions) ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  email text not null unique,
  phone text,
  role public.user_role not null default 'CUSTOMER',
  permissions text[] not null default array[]::text[],
  dietary_preferences text[] not null default array[]::text[],
  loyalty_points integer not null default 0 check (loyalty_points >= 0),
  avatar_url text default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists profiles_role_idx on public.profiles (role);
create index if not exists profiles_phone_idx on public.profiles (phone);

-- Auto-create profile when a new Supabase Auth user signs up (Email, Google OAuth, Phone)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, name, email, phone, avatar_url, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(coalesce(new.email, 'guest'), '@', 1)),
    coalesce(new.email, concat(new.id::text, '@phone.saladbyselva.local')),
    coalesce(new.phone, new.raw_user_meta_data ->> 'phone'),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture', ''),
    case when lower(coalesce(new.email, '')) = 'sripathishwe04@gmail.com' then 'ADMIN'::public.user_role else 'CUSTOMER'::public.user_role end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create or replace trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ---------- 3. ADDRESSES ----------
create table if not exists public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  label text not null default 'Home',
  recipient_name text,
  phone text,
  street text not null,
  landmark text default '',
  locality text default 'Madipakkam',
  city text not null default 'Chennai',
  state text not null default 'Tamil Nadu',
  postal_code text not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists addresses_user_id_idx on public.addresses (user_id);

-- ---------- 4. MENU CATEGORIES ----------
create table if not exists public.menu_categories (
  id uuid primary key default gen_random_uuid(),
  kitchen_id uuid not null references public.kitchens(id) on delete cascade,
  name text not null,
  slug text not null unique,
  tagline text default '',
  description text default '',
  icon text default '🥗',
  display_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists menu_categories_kitchen_idx on public.menu_categories (kitchen_id, display_order);

-- ---------- 5. MENU ITEMS (Supports Regular & Optional Large Size) ----------
create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  kitchen_id uuid not null references public.kitchens(id) on delete cascade,
  category_id uuid not null references public.menu_categories(id) on delete restrict,
  name text not null,
  slug text not null unique,
  tagline text default '',
  description text default '',
  image_url text default '',
  -- Pricing per bowl/drink: Regular required, Large optional (single or both!)
  regular_price numeric(10, 2) not null check (regular_price >= 0),
  regular_discount_price numeric(10, 2) check (regular_discount_price is null or regular_discount_price >= 0),
  regular_serving_size text not null default '300g',
  has_large_size boolean not null default false,
  large_price numeric(10, 2) check (large_price is null or large_price >= 0),
  large_discount_price numeric(10, 2) check (large_discount_price is null or large_discount_price >= 0),
  large_serving_size text default '450g',
  large_recipe_multiplier numeric(4, 2) not null default 1.50 check (large_recipe_multiplier > 0),
  nutrition_info jsonb not null default '{"calories":0,"protein":0,"carbs":0,"fats":0,"fiber":0}'::jsonb,
  tags text[] not null default array[]::text[],
  highlights text[] not null default array[]::text[],
  is_available boolean not null default true,
  is_seasonal boolean not null default false,
  preparation_time_mins integer not null default 15,
  avg_rating numeric(3, 2) not null default 0,
  review_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint large_price_required_when_enabled check (not has_large_size or large_price is not null)
);
create index if not exists menu_items_category_idx on public.menu_items (category_id);
create index if not exists menu_items_kitchen_avail_idx on public.menu_items (kitchen_id, is_available);

-- ---------- 6. INVENTORY CATEGORIES (Admin-Extensible) ----------
create table if not exists public.inventory_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text default '',
  created_at timestamptz not null default now()
);

-- ---------- 7. INVENTORY (with Expiry Tracking) ----------
create table if not exists public.inventory (
  id uuid primary key default gen_random_uuid(),
  kitchen_id uuid not null references public.kitchens(id) on delete cascade,
  item_name text not null,
  category text not null default 'Vegetables',
  quantity numeric(12, 3) not null default 0 check (quantity >= 0),
  unit public.inventory_unit not null default 'kg',
  cost_per_unit numeric(10, 2) not null default 0 check (cost_per_unit >= 0),
  supplier text default '',
  min_stock_level numeric(12, 3) not null default 2 check (min_stock_level >= 0),
  expiry_date date,
  last_restocked_at timestamptz default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (kitchen_id, item_name)
);
create index if not exists inventory_kitchen_cat_idx on public.inventory (kitchen_id, category);
create index if not exists inventory_expiry_idx on public.inventory (expiry_date) where expiry_date is not null;

-- ---------- 8. RECIPES & RECIPE INGREDIENTS (Linked by inventory_id) ----------
create table if not exists public.recipes (
  id uuid primary key default gen_random_uuid(),
  menu_item_id uuid not null unique references public.menu_items(id) on delete cascade,
  instructions text default '',
  prep_notes text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.recipe_ingredients (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  inventory_id uuid not null references public.inventory(id) on delete restrict,
  quantity_regular numeric(12, 4) not null check (quantity_regular > 0),
  quantity_large numeric(12, 4) check (quantity_large is null or quantity_large > 0),
  unit public.inventory_unit not null,
  unique (recipe_id, inventory_id)
);
create index if not exists recipe_ingredients_recipe_idx on public.recipe_ingredients (recipe_id);
create index if not exists recipe_ingredients_inventory_idx on public.recipe_ingredients (inventory_id);

-- ---------- 9. INVENTORY TRANSACTIONS, PURCHASE LOGS, WASTE LOGS ----------
create table if not exists public.inventory_transactions (
  id uuid primary key default gen_random_uuid(),
  inventory_id uuid not null references public.inventory(id) on delete cascade,
  tx_type public.inventory_tx_type not null,
  quantity_delta numeric(12, 4) not null,
  balance_after numeric(12, 4) not null,
  reference_order_id uuid,
  note text default '',
  performed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists inv_tx_inventory_created_idx on public.inventory_transactions (inventory_id, created_at desc);
create index if not exists inv_tx_order_idx on public.inventory_transactions (reference_order_id) where reference_order_id is not null;

create table if not exists public.purchase_logs (
  id uuid primary key default gen_random_uuid(),
  inventory_id uuid not null references public.inventory(id) on delete cascade,
  quantity numeric(12, 3) not null check (quantity > 0),
  unit_cost numeric(10, 2) not null check (unit_cost >= 0),
  total_cost numeric(12, 2) not null check (total_cost >= 0),
  supplier text default '',
  invoice_ref text default '',
  expiry_date date,
  recorded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists purchase_logs_inventory_idx on public.purchase_logs (inventory_id, created_at desc);

create table if not exists public.waste_logs (
  id uuid primary key default gen_random_uuid(),
  inventory_id uuid not null references public.inventory(id) on delete cascade,
  quantity numeric(12, 3) not null check (quantity > 0),
  reason public.waste_reason not null default 'SPOILAGE',
  estimated_loss numeric(10, 2) not null default 0,
  notes text default '',
  recorded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists waste_logs_inventory_idx on public.waste_logs (inventory_id, created_at desc);

-- ---------- 10. DELIVERY SLOTS & DELIVERY PARTNERS (Stub) ----------
create table if not exists public.delivery_slots (
  id uuid primary key default gen_random_uuid(),
  kitchen_id uuid not null references public.kitchens(id) on delete cascade,
  slot_code text not null, -- MORNING, AFTERNOON, EVENING
  label text not null,
  start_time text not null,
  end_time text not null,
  max_orders integer not null default 40 check (max_orders > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (kitchen_id, slot_code)
);
create index if not exists delivery_slots_kitchen_idx on public.delivery_slots (kitchen_id);

create table if not exists public.delivery_partners (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null,
  vehicle_number text default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- 11. COUPONS ----------
create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  description text default '',
  discount_type public.discount_type not null default 'PERCENTAGE',
  discount_value numeric(10, 2) not null check (discount_value > 0),
  min_order_amount numeric(10, 2) not null default 0,
  max_discount_amount numeric(10, 2),
  usage_limit integer,
  used_count integer not null default 0,
  valid_from timestamptz not null default now(),
  valid_until timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists coupons_code_active_idx on public.coupons (code, is_active);

-- ---------- 12. CARTS (Persistent Server Cart) ----------
create table if not exists public.carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  items jsonb not null default '[]'::jsonb,
  coupon_code text,
  updated_at timestamptz not null default now()
);

-- ---------- 13. ORDERS & ORDER ITEMS ----------
create sequence if not exists public.order_number_seq start 1001;
create sequence if not exists public.invoice_number_seq start 1001;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique default ('SBS-' || to_char(now(), 'YYYYMMDD') || '-' || lpad(nextval('public.order_number_seq')::text, 4, '0')),
  invoice_number text unique default ('INV-SBS-' || to_char(now(), 'YYYYMM') || '-' || lpad(nextval('public.invoice_number_seq')::text, 4, '0')),
  customer_id uuid not null references public.profiles(id) on delete restrict,
  kitchen_id uuid not null references public.kitchens(id) on delete restrict,
  order_type public.order_type not null default 'ONE_TIME',
  status public.order_status not null default 'PENDING_PAYMENT',
  delivery_date date not null,
  delivery_slot_id uuid references public.delivery_slots(id) on delete set null,
  delivery_slot_code text not null default 'MORNING',
  delivery_address jsonb not null,
  subtotal numeric(10, 2) not null check (subtotal >= 0),
  discount_amount numeric(10, 2) not null default 0 check (discount_amount >= 0),
  delivery_fee numeric(10, 2) not null default 0 check (delivery_fee >= 0),
  gst_rate numeric(5, 2) not null default 5.00,
  gst_amount numeric(10, 2) not null default 0 check (gst_amount >= 0),
  total_amount numeric(10, 2) not null check (total_amount >= 0),
  coupon_id uuid references public.coupons(id) on delete set null,
  coupon_code text,
  subscription_id uuid,
  assigned_delivery_partner_id uuid references public.delivery_partners(id) on delete set null,
  family_details jsonb,
  team_details jsonb,
  notes text default '',
  cancellation_reason text default '',
  status_history jsonb not null default '[]'::jsonb,
  inventory_deducted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists orders_customer_created_idx on public.orders (customer_id, created_at desc);
create index if not exists orders_kitchen_delivery_idx on public.orders (delivery_date, delivery_slot_code, status);
create index if not exists orders_status_idx on public.orders (status);
create index if not exists orders_coupon_idx on public.orders (coupon_id) where coupon_id is not null;
create index if not exists orders_partner_idx on public.orders (assigned_delivery_partner_id) where assigned_delivery_partner_id is not null;

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  menu_item_id uuid not null references public.menu_items(id) on delete restrict,
  item_name text not null,
  size public.portion_size not null default 'REGULAR',
  serving_size text default '',
  unit_price numeric(10, 2) not null check (unit_price >= 0),
  quantity integer not null check (quantity >= 1),
  line_total numeric(10, 2) not null check (line_total >= 0),
  special_instructions text default ''
);
create index if not exists order_items_order_idx on public.order_items (order_id);
create index if not exists order_items_menu_item_idx on public.order_items (menu_item_id);

-- ---------- 14. PAYMENTS (GPay QR Proof + Refund Tracking) ----------
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  customer_id uuid not null references public.profiles(id) on delete restrict,
  method public.payment_method not null default 'GPAY_QR',
  amount numeric(10, 2) not null check (amount >= 0),
  screenshot_url text default '',
  transaction_ref text default '',
  status public.payment_status not null default 'PENDING',
  verified_by uuid references public.profiles(id) on delete set null,
  verified_at timestamptz,
  rejection_reason text default '',
  refund_amount numeric(10, 2) default 0,
  refund_reason text default '',
  refunded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists payments_order_idx on public.payments (order_id);
create index if not exists payments_customer_idx on public.payments (customer_id);
create index if not exists payments_status_idx on public.payments (status);

-- ---------- 15. SUBSCRIPTIONS (w/ Proration Credits & Pause History) ----------
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id) on delete cascade,
  kitchen_id uuid not null references public.kitchens(id) on delete restrict,
  plan_type public.subscription_plan not null default 'WEEKLY',
  schedule jsonb not null default '[]'::jsonb, -- [{dayOfWeek, menuItemId, itemName, size, quantity, unitPrice}]
  delivery_address jsonb not null,
  delivery_slot_code text not null default 'MORNING',
  start_date date not null,
  end_date date not null,
  next_renewal_date date,
  status public.subscription_status not null default 'ACTIVE',
  billing_amount numeric(10, 2) not null default 0,
  per_delivery_value numeric(10, 2) not null default 0,
  credit_balance numeric(10, 2) not null default 0,
  skipped_dates date[] not null default array[]::date[],
  paused_at timestamptz,
  resumed_at timestamptz,
  pause_history jsonb not null default '[]'::jsonb,
  notes text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists subscriptions_customer_idx on public.subscriptions (customer_id);
create index if not exists subscriptions_status_idx on public.subscriptions (status, next_renewal_date);

-- ---------- 16. REVIEWS & WISHLISTS ----------
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  menu_item_id uuid not null references public.menu_items(id) on delete cascade,
  customer_id uuid not null references public.profiles(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  comment text default '',
  is_verified_purchase boolean not null default true,
  created_at timestamptz not null default now(),
  unique (order_id, menu_item_id, customer_id)
);
create index if not exists reviews_menu_item_created_idx on public.reviews (menu_item_id, created_at desc);
create index if not exists reviews_customer_idx on public.reviews (customer_id);

create table if not exists public.wishlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  menu_item_id uuid not null references public.menu_items(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, menu_item_id)
);
create index if not exists wishlists_user_idx on public.wishlists (user_id);

-- ---------- 17. SHOPPING LISTS (Nightly Auto-Generated & Chef-Editable) ----------
create table if not exists public.shopping_lists (
  id uuid primary key default gen_random_uuid(),
  kitchen_id uuid not null references public.kitchens(id) on delete cascade,
  target_date date not null,
  items jsonb not null default '[]'::jsonb, -- [{inventoryId, itemName, unit, requiredQty, currentStock, needToBuy, estimatedCost, supplier, purchased}]
  total_estimated_cost numeric(12, 2) not null default 0,
  status text not null default 'DRAFT' check (status in ('DRAFT', 'FINALIZED', 'PURCHASED')),
  generated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (kitchen_id, target_date)
);

-- ---------- 18. NOTIFICATIONS ----------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  target_role public.user_role,
  channel text not null default 'IN_APP', -- IN_APP, WHATSAPP, EMAIL
  title text not null,
  message text not null,
  metadata jsonb not null default '{}'::jsonb,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_read_idx on public.notifications (user_id, is_read, created_at desc);

-- ---------- 19. SUPPORT TICKETS ----------
create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id) on delete cascade,
  order_id uuid references public.orders(id) on delete set null,
  subject text not null,
  category text not null default 'ORDER_ISSUE',
  description text not null,
  status public.ticket_status not null default 'OPEN',
  admin_response text default '',
  resolved_by uuid references public.profiles(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists support_tickets_customer_idx on public.support_tickets (customer_id, created_at desc);
create index if not exists support_tickets_status_idx on public.support_tickets (status);

-- ---------- 20. AUDIT LOGS ----------
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  actor_email text,
  actor_role text,
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_logs_created_idx on public.audit_logs (created_at desc);
create index if not exists audit_logs_actor_idx on public.audit_logs (actor_id);

-- ---------- 21. SETTINGS (Single-Row Kitchen & GPay Config) ----------
create table if not exists public.settings (
  id uuid primary key default gen_random_uuid(),
  kitchen_id uuid unique references public.kitchens(id) on delete cascade,
  kitchen_name text not null default 'Salads by Selva',
  kitchen_tagline text not null default 'Eat Well • Live Better',
  kitchen_address text not null default 'Madipakkam, Chennai, Tamil Nadu 600091',
  upi_id text not null default 'saladsbyselva@okaxis',
  upi_name text not null default 'Selva Priya — Salads by Selva',
  upi_phone text not null default 'Will be updated soon',
  qr_image_url text default '',
  order_cutoff_hour integer not null default 18 check (order_cutoff_hour between 0 and 23),
  is_kitchen_open boolean not null default true,
  minimum_order_amount numeric(10, 2) not null default 99,
  delivery_fee numeric(10, 2) not null default 30,
  free_delivery_above numeric(10, 2) not null default 399,
  gst_percentage numeric(5, 2) not null default 5.00,
  gstin text default '',
  fssai_number text default '',
  contact_email text not null default 'hello@saladsbyselva.com',
  contact_phone text not null default '+91 99404 64150',
  whatsapp_number text not null default '919940464150',
  instagram_url text not null default 'https://instagram.com/saladsbyselva',
  serviceable_pincodes text[] not null default array['600091', '600088', '600042', '600061', '600117', '600100', '600043', '600073'],
  updated_at timestamptz not null default now()
);

-- Attach updated_at triggers
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'kitchens','profiles','addresses','menu_categories','menu_items',
    'inventory','recipes','delivery_slots','coupons','carts',
    'orders','payments','subscriptions','shopping_lists','support_tickets','settings'
  ] loop
    execute format('drop trigger if exists trg_%I_updated_at on public.%I', tbl, tbl);
    execute format('create trigger trg_%I_updated_at before update on public.%I for each row execute procedure public.set_updated_at()', tbl, tbl);
  end loop;
end $$;
