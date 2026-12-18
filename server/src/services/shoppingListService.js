const { requireSupabase, getDefaultKitchenId } = require('../config/supabase');
const { computeIngredientDeductions } = require('./inventoryService');

/**
 * Compute and persist tomorrow's (or any target date's) "Need to Buy" Shopping List
 * by comparing confirmed orders + active subscriptions against current inventory stock.
 */
async function generateShoppingListForDate(targetDateStr, actorId = null) {
  const db = requireSupabase();
  const kitchenId = await getDefaultKitchenId();

  const targetDate = targetDateStr || new Date(Date.now() + 86400000).toISOString().split('T')[0];
  const targetDow = new Date(`${targetDate}T00:00:00Z`).getUTCDay();

  // 1. Confirmed/active orders for targetDate
  const { data: orders, error: ordErr } = await db
    .from('orders')
    .select('id, order_items(menu_item_id, size, quantity, menu_items(large_recipe_multiplier))')
    .eq('kitchen_id', kitchenId)
    .eq('delivery_date', targetDate)
    .not('status', 'in', '(CANCELLED)');

  if (ordErr) throw ordErr;

  // 2. Active subscriptions scheduled for targetDate's dayOfWeek (and not skipped)
  const { data: subs, error: subErr } = await db
    .from('subscriptions')
    .select('id, schedule, skipped_dates')
    .eq('kitchen_id', kitchenId)
    .eq('status', 'ACTIVE')
    .lte('start_date', targetDate)
    .gte('end_date', targetDate);

  if (subErr) throw subErr;

  const combinedItems = [];
  for (const order of orders || []) {
    for (const oi of order.order_items || []) {
      combinedItems.push({
        menuItemId: oi.menu_item_id,
        size: oi.size || 'REGULAR',
        quantity: oi.quantity,
        largeRecipeMultiplier: oi.menu_items?.large_recipe_multiplier || 1.5,
      });
    }
  }

  for (const sub of subs || []) {
    const skipped = (sub.skipped_dates || []).map((d) => String(d).split('T')[0]);
    if (skipped.includes(targetDate)) continue;
    for (const entry of sub.schedule || []) {
      if (Number(entry.dayOfWeek) === targetDow && entry.menuItemId) {
        combinedItems.push({
          menuItemId: entry.menuItemId,
          size: entry.size || 'REGULAR',
          quantity: Number(entry.quantity || 1),
          largeRecipeMultiplier: 1.5,
        });
      }
    }
  }

  // 3. Expand recipes
  const menuIds = Array.from(new Set(combinedItems.map((i) => i.menuItemId).filter(Boolean)));
  const recipeMap = new Map();
  if (menuIds.length > 0) {
    const { data: recipes, error: recErr } = await db
      .from('recipes')
      .select('menu_item_id, recipe_ingredients(inventory_id, quantity_regular, quantity_large, unit)')
      .in('menu_item_id', menuIds);
    if (recErr) throw recErr;
    for (const r of recipes || []) {
      recipeMap.set(r.menu_item_id, r.recipe_ingredients || []);
    }
  }

  const requiredList = computeIngredientDeductions(combinedItems, recipeMap);

  // 4. Compare against current inventory (also include already low-stock items!)
  const { data: allInventory, error: invErr } = await db
    .from('inventory')
    .select('*')
    .eq('kitchen_id', kitchenId);
  if (invErr) throw invErr;

  const reqMap = new Map(requiredList.map((r) => [r.inventory_id, r.quantity]));
  const items = [];
  let totalEstimatedCost = 0;

  for (const inv of allInventory || []) {
    const requiredQty = Number(reqMap.get(inv.id) || 0);
    const currentStock = Number(inv.quantity || 0);
    const minLevel = Number(inv.min_stock_level || 0);

    // Need to buy enough to cover tomorrow's demand + maintain min_stock_level
    const shortfall = Math.max(0, requiredQty + minLevel - currentStock);
    if (shortfall > 0) {
      const needToBuy = Math.round(shortfall * 100) / 100;
      const estCost = Math.round(needToBuy * Number(inv.cost_per_unit || 0) * 100) / 100;
      totalEstimatedCost += estCost;
      items.push({
        inventoryId: inv.id,
        itemName: inv.item_name,
        category: inv.category,
        unit: inv.unit,
        requiredQty: Math.round(requiredQty * 100) / 100,
        currentStock,
        minStockLevel: minLevel,
        needToBuy,
        unitCost: Number(inv.cost_per_unit || 0),
        estimatedCost: estCost,
        supplier: inv.supplier || '',
        purchased: false,
      });
    }
  }

  items.sort((a, b) => a.category.localeCompare(b.category) || a.itemName.localeCompare(b.itemName));

  const { data: saved, error: saveErr } = await db
    .from('shopping_lists')
    .upsert(
      {
        kitchen_id: kitchenId,
        target_date: targetDate,
        items,
        total_estimated_cost: Math.round(totalEstimatedCost * 100) / 100,
        status: 'DRAFT',
        generated_at: new Date().toISOString(),
        updated_by: actorId,
      },
      { onConflict: 'kitchen_id,target_date' }
    )
    .select('*')
    .single();

  if (saveErr) throw saveErr;
  return saved;
}

module.exports = { generateShoppingListForDate };
