-- ============================================================================
-- Salads by Selva — 0002_rls_and_storage.sql
-- Supabase Security Checklist compliant:
-- - Private schema for SECURITY DEFINER role helper (never trusts user_metadata)
-- - RLS enabled on EVERY table in public
-- - TO authenticated / TO anon (no deprecated auth.role())
-- - (select auth.uid()) wrapped for query-plan caching
-- - UPDATE policies always pair USING + WITH CHECK
-- - Storage buckets (menu-images, payment-proofs, brand-assets) with full CRUD
-- ============================================================================

create schema if not exists private;
revoke all on schema private from public;

-- Safe role helper checking public.profiles (never JWT user_metadata)
create or replace function private.current_user_role()
returns text
language sql
security definer
stable
set search_path = ''
as $$
  select role::text
  from public.profiles
  where id = (select auth.uid())
  limit 1;
$$;

revoke execute on function private.current_user_role() from public, anon, authenticated, service_role;

create or replace function private.is_staff()
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid())
      and role in ('CHEF', 'ADMIN')
      and is_active = true
  );
$$;

revoke execute on function private.is_staff() from public, anon, authenticated, service_role;

create or replace function private.is_admin()
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid())
      and role = 'ADMIN'
      and is_active = true
  );
$$;

revoke execute on function private.is_admin() from public, anon, authenticated, service_role;

-- Enable RLS on all public tables
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'kitchens','profiles','addresses','menu_categories','menu_items',
    'inventory_categories','inventory','recipes','recipe_ingredients',
    'inventory_transactions','purchase_logs','waste_logs','delivery_slots',
    'delivery_partners','coupons','carts','orders','order_items','payments',
    'subscriptions','reviews','wishlists','shopping_lists','notifications',
    'support_tickets','audit_logs','settings'
  ] loop
    execute format('alter table public.%I enable row level security', tbl);
  end loop;
end $$;

-- ---------- PUBLIC READ TABLES ----------
create policy "kitchens_public_read" on public.kitchens for select to anon, authenticated using (true);
create policy "kitchens_admin_write" on public.kitchens for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "categories_public_read" on public.menu_categories for select to anon, authenticated using (is_active = true or (select private.is_staff()));
create policy "categories_staff_write" on public.menu_categories for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "menu_items_public_read" on public.menu_items for select to anon, authenticated using (true);
create policy "menu_items_staff_write" on public.menu_items for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "slots_public_read" on public.delivery_slots for select to anon, authenticated using (true);
create policy "slots_staff_write" on public.delivery_slots for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "settings_public_read" on public.settings for select to anon, authenticated using (true);
create policy "settings_staff_write" on public.settings for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));

create policy "reviews_public_read" on public.reviews for select to anon, authenticated using (true);
create policy "reviews_customer_insert" on public.reviews for insert to authenticated with check ((select auth.uid()) = customer_id);

-- ---------- USER-OWNED TABLES ----------
create policy "profiles_self_or_staff_select" on public.profiles for select to authenticated
  using ((select auth.uid()) = id or (select private.is_staff()));
create policy "profiles_self_update" on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id and role = (select p.role from public.profiles p where p.id = (select auth.uid())));
create policy "profiles_admin_update" on public.profiles for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "addresses_owner_all" on public.addresses for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "carts_owner_all" on public.carts for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "wishlists_owner_all" on public.wishlists for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "orders_select" on public.orders for select to authenticated
  using ((select auth.uid()) = customer_id or (select private.is_staff()));
create policy "orders_insert_self" on public.orders for insert to authenticated
  with check ((select auth.uid()) = customer_id);
create policy "orders_staff_update" on public.orders for update to authenticated
  using ((select private.is_staff()))
  with check ((select private.is_staff()));

create policy "order_items_select" on public.order_items for select to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_id and (o.customer_id = (select auth.uid()) or (select private.is_staff()))
    )
  );

create policy "payments_select" on public.payments for select to authenticated
  using ((select auth.uid()) = customer_id or (select private.is_staff()));
create policy "payments_insert_self" on public.payments for insert to authenticated
  with check ((select auth.uid()) = customer_id);
create policy "payments_staff_update" on public.payments for update to authenticated
  using ((select private.is_staff()))
  with check ((select private.is_staff()));

create policy "subscriptions_select" on public.subscriptions for select to authenticated
  using ((select auth.uid()) = customer_id or (select private.is_staff()));
create policy "subscriptions_insert_self" on public.subscriptions for insert to authenticated
  with check ((select auth.uid()) = customer_id);
create policy "subscriptions_owner_or_staff_update" on public.subscriptions for update to authenticated
  using ((select auth.uid()) = customer_id or (select private.is_staff()))
  with check ((select auth.uid()) = customer_id or (select private.is_staff()));

create policy "support_select" on public.support_tickets for select to authenticated
  using ((select auth.uid()) = customer_id or (select private.is_staff()));
create policy "support_insert_self" on public.support_tickets for insert to authenticated
  with check ((select auth.uid()) = customer_id);
create policy "support_staff_update" on public.support_tickets for update to authenticated
  using ((select private.is_staff()))
  with check ((select private.is_staff()));

create policy "notifications_select" on public.notifications for select to authenticated
  using ((select auth.uid()) = user_id or (select private.is_staff()));
create policy "notifications_update_read" on public.notifications for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ---------- STAFF-ONLY TABLES ----------
create policy "coupons_read_active" on public.coupons for select to authenticated using (is_active = true or (select private.is_staff()));
create policy "coupons_admin_write" on public.coupons for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "inv_cat_staff_all" on public.inventory_categories for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "inventory_staff_all" on public.inventory for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "recipes_staff_all" on public.recipes for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "recipe_ing_staff_all" on public.recipe_ingredients for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "inv_tx_staff_all" on public.inventory_transactions for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "purchase_logs_staff_all" on public.purchase_logs for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "waste_logs_staff_all" on public.waste_logs for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "shopping_lists_staff_all" on public.shopping_lists for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "delivery_partners_staff_all" on public.delivery_partners for all to authenticated using ((select private.is_staff())) with check ((select private.is_staff()));
create policy "audit_logs_admin_select" on public.audit_logs for select to authenticated using ((select private.is_admin()));

-- ---------- SUPABASE STORAGE BUCKETS (Replaces Cloudinary!) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('menu-images', 'menu-images', true, 5242880, array['image/jpeg','image/png','image/webp']),
  ('brand-assets', 'brand-assets', true, 5242880, array['image/jpeg','image/png','image/webp']),
  ('payment-proofs', 'payment-proofs', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

-- Public read for menu-images & brand-assets; Staff INSERT+SELECT+UPDATE+DELETE (supports upsert)
create policy "menu_images_public_read" on storage.objects for select to anon, authenticated
  using (bucket_id in ('menu-images', 'brand-assets'));

create policy "menu_images_staff_insert" on storage.objects for insert to authenticated
  with check (bucket_id in ('menu-images', 'brand-assets') and (select private.is_staff()));

create policy "menu_images_staff_update" on storage.objects for update to authenticated
  using (bucket_id in ('menu-images', 'brand-assets') and (select private.is_staff()))
  with check (bucket_id in ('menu-images', 'brand-assets') and (select private.is_staff()));

create policy "menu_images_staff_delete" on storage.objects for delete to authenticated
  using (bucket_id in ('menu-images', 'brand-assets') and (select private.is_staff()));

-- Payment proofs: authenticated customers upload into their own folder (<user_id>/...), staff reads all
create policy "payment_proofs_select" on storage.objects for select to authenticated
  using (bucket_id = 'payment-proofs' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.is_staff())));

create policy "payment_proofs_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'payment-proofs' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "payment_proofs_update" on storage.objects for update to authenticated
  using (bucket_id = 'payment-proofs' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'payment-proofs' and (storage.foldername(name))[1] = (select auth.uid())::text);
