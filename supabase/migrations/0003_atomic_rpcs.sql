-- ============================================================================
-- Salads by Selva — 0003_atomic_rpcs.sql
-- ACID PostgreSQL RPCs for:
-- 1) Atomic inventory deduction with deterministic row locking (FOR UPDATE)
-- 2) Atomic inventory restore on order cancellation
-- 3) Review rating rollup trigger
-- ============================================================================

-- Atomic inventory deduction for an order (called by backend service_role inside transaction)
-- Locks inventory rows in deterministic UUID order to eliminate deadlocks.
create or replace function private.deduct_inventory_atomic(
  p_order_id uuid,
  p_deductions jsonb, -- [{"inventory_id": "uuid", "quantity": 0.25}]
  p_actor_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item record;
  v_inv record;
  v_new_qty numeric(12, 4);
  v_low_stock jsonb := '[]'::jsonb;
begin
  set local statement_timeout = '10s';

  for v_item in
    select
      (elem ->> 'inventory_id')::uuid as inventory_id,
      sum((elem ->> 'quantity')::numeric) as total_qty
    from jsonb_array_elements(p_deductions) as elem
    group by (elem ->> 'inventory_id')::uuid
    order by (elem ->> 'inventory_id')::uuid
  loop
    select id, item_name, quantity, min_stock_level, unit
    into v_inv
    from public.inventory
    where id = v_item.inventory_id
    for update;

    if not found then
      raise exception 'Inventory item % not found', v_item.inventory_id;
    end if;

    if v_inv.quantity < v_item.total_qty then
      raise exception 'Insufficient stock for % (available: % %, required: % %)',
        v_inv.item_name, v_inv.quantity, v_inv.unit, v_item.total_qty, v_inv.unit;
    end if;

    v_new_qty := v_inv.quantity - v_item.total_qty;

    update public.inventory
    set quantity = v_new_qty
    where id = v_inv.id;

    insert into public.inventory_transactions (
      inventory_id, tx_type, quantity_delta, balance_after, reference_order_id, note, performed_by
    ) values (
      v_inv.id, 'ORDER_DEDUCTION', -v_item.total_qty, v_new_qty, p_order_id, 'Auto-deducted for order', p_actor_id
    );

    if v_new_qty <= v_inv.min_stock_level then
      v_low_stock := v_low_stock || jsonb_build_object(
        'inventory_id', v_inv.id,
        'item_name', v_inv.item_name,
        'quantity', v_new_qty,
        'min_stock_level', v_inv.min_stock_level,
        'unit', v_inv.unit
      );

      insert into public.notifications (target_role, channel, title, message, metadata)
      values (
        'CHEF',
        'IN_APP',
        'Low Stock Alert: ' || v_inv.item_name,
        v_inv.item_name || ' dropped to ' || round(v_new_qty, 2) || ' ' || v_inv.unit || ' (min: ' || v_inv.min_stock_level || ' ' || v_inv.unit || ').',
        jsonb_build_object('inventory_id', v_inv.id, 'order_id', p_order_id)
      );
    end if;
  end loop;

  update public.orders
  set inventory_deducted = true
  where id = p_order_id;

  return jsonb_build_object('deducted', true, 'low_stock_alerts', v_low_stock);
end;
$$;

revoke execute on function private.deduct_inventory_atomic(uuid, jsonb, uuid) from public, anon, authenticated;
grant execute on function private.deduct_inventory_atomic(uuid, jsonb, uuid) to service_role;

-- Public RPC wrapper restricted to service_role only (PostgREST calls public schema functions)
create or replace function public.rpc_deduct_inventory_for_order(
  p_order_id uuid,
  p_deductions jsonb,
  p_actor_id uuid default null
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.deduct_inventory_atomic(p_order_id, p_deductions, p_actor_id);
$$;

revoke execute on function public.rpc_deduct_inventory_for_order(uuid, jsonb, uuid) from public, anon, authenticated;
grant execute on function public.rpc_deduct_inventory_for_order(uuid, jsonb, uuid) to service_role;

-- Atomic inventory restore on order cancellation
create or replace function public.rpc_restore_inventory_for_order(
  p_order_id uuid,
  p_actor_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tx record;
  v_new_qty numeric(12, 4);
  v_restored integer := 0;
begin
  for v_tx in
    select inventory_id, abs(quantity_delta) as qty
    from public.inventory_transactions
    where reference_order_id = p_order_id
      and tx_type = 'ORDER_DEDUCTION'
    order by inventory_id
  loop
    update public.inventory
    set quantity = quantity + v_tx.qty
    where id = v_tx.inventory_id
    returning quantity into v_new_qty;

    if found then
      insert into public.inventory_transactions (
        inventory_id, tx_type, quantity_delta, balance_after, reference_order_id, note, performed_by
      ) values (
        v_tx.inventory_id, 'ORDER_RESTORE', v_tx.qty, v_new_qty, p_order_id, 'Restored on order cancellation', p_actor_id
      );
      v_restored := v_restored + 1;
    end if;
  end loop;

  update public.orders
  set inventory_deducted = false
  where id = p_order_id;

  return jsonb_build_object('restored_items', v_restored);
end;
$$;

revoke execute on function public.rpc_restore_inventory_for_order(uuid, uuid) from public, anon, authenticated;
grant execute on function public.rpc_restore_inventory_for_order(uuid, uuid) to service_role;

-- Update menu_items avg_rating & review_count automatically when a review is added/deleted
create or replace function public.refresh_menu_item_rating()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_menu_id uuid := coalesce(new.menu_item_id, old.menu_item_id);
begin
  update public.menu_items
  set
    avg_rating = coalesce((select round(avg(rating)::numeric, 2) from public.reviews where menu_item_id = v_menu_id), 0),
    review_count = (select count(*) from public.reviews where menu_item_id = v_menu_id)
  where id = v_menu_id;
  return coalesce(new, old);
end;
$$;

revoke execute on function public.refresh_menu_item_rating() from public, anon, authenticated;

create or replace trigger trg_reviews_refresh_rating
  after insert or update or delete on public.reviews
  for each row execute procedure public.refresh_menu_item_rating();
