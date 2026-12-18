const { requireSupabase } = require('../config/supabase');

/**
 * Pure calculation engine for ingredient requirements across Regular & Large items.
 * Tested directly in tests/inventoryDeduction.test.js.
 *
 * @param {Array<{menuItemId: string, size: 'REGULAR'|'LARGE', quantity: number, largeRecipeMultiplier?: number}>} orderItems
 * @param {Map<string, Array<{inventory_id: string, quantity_regular: number, quantity_large?: number|null, unit: string}>>} recipesByMenuItem
 * @returns {Array<{inventory_id: string, quantity: number}>}
 */
function computeIngredientDeductions(orderItems, recipesByMenuItem) {
  const totals = new Map();

  for (const item of orderItems) {
    const ingredients = recipesByMenuItem.get(item.menuItemId) || [];
    const multiplier = Number(item.largeRecipeMultiplier || 1.5);
    const isLarge = String(item.size || 'REGULAR').toUpperCase() === 'LARGE';

    for (const ing of ingredients) {
      const perUnit = isLarge
        ? ing.quantity_large != null
          ? Number(ing.quantity_large)
          : Number(ing.quantity_regular) * multiplier
        : Number(ing.quantity_regular);

      const required = perUnit * Number(item.quantity);
      const prev = totals.get(ing.inventory_id) || 0;
      totals.set(ing.inventory_id, Math.round((prev + required) * 10000) / 10000);
    }
  }

  return Array.from(totals.entries())
    .map(([inventory_id, quantity]) => ({ inventory_id, quantity }))
    .sort((a, b) => a.inventory_id.localeCompare(b.inventory_id));
}

/**
 * Pure validation helper checking stock sufficiency & predicting low-stock alerts before commit.
 */
function evaluateStockAvailability(deductions, inventoryById) {
  const insufficient = [];
  const lowStockAlerts = [];

  for (const ded of deductions) {
    const inv = inventoryById.get(ded.inventory_id);
    if (!inv) {
      insufficient.push({ inventory_id: ded.inventory_id, reason: 'Inventory item not found' });
      continue;
    }
    const available = Number(inv.quantity);
    if (available < ded.quantity) {
      insufficient.push({
        inventory_id: ded.inventory_id,
        item_name: inv.item_name,
        available,
        required: ded.quantity,
        unit: inv.unit,
      });
      continue;
    }
    const remaining = Math.round((available - ded.quantity) * 10000) / 10000;
    if (remaining <= Number(inv.min_stock_level || 0)) {
      lowStockAlerts.push({
        inventory_id: ded.inventory_id,
        item_name: inv.item_name,
        remaining,
        min_stock_level: Number(inv.min_stock_level || 0),
        unit: inv.unit,
      });
    }
  }

  return {
    ok: insufficient.length === 0,
    insufficient,
    lowStockAlerts,
  };
}

/**
 * Load linked recipes from Supabase and execute atomic PostgreSQL RPC deduction with row locks.
 */
async function deductInventoryForOrder({ orderId, orderItems, actorId }) {
  const db = requireSupabase();
  const menuItemIds = Array.from(new Set(orderItems.map((i) => i.menuItemId)));

  const { data: recipes, error: recErr } = await db
    .from('recipes')
    .select('menu_item_id, recipe_ingredients(inventory_id, quantity_regular, quantity_large, unit)')
    .in('menu_item_id', menuItemIds);

  if (recErr) throw recErr;

  const map = new Map();
  for (const r of recipes || []) {
    map.set(r.menu_item_id, r.recipe_ingredients || []);
  }

  const deductions = computeIngredientDeductions(orderItems, map);
  if (deductions.length === 0) {
    return { deducted: false, low_stock_alerts: [], deductions: [] };
  }

  const { data, error } = await db.rpc('rpc_deduct_inventory_for_order', {
    p_order_id: orderId,
    p_deductions: deductions,
    p_actor_id: actorId || null,
  });

  if (error) {
    const err = new Error(error.message || 'Inventory deduction failed');
    err.statusCode = error.message?.includes('Insufficient stock') ? 409 : 500;
    throw err;
  }

  return { ...data, deductions };
}

/**
 * Restore inventory atomically when a pending/confirmed order is cancelled.
 */
async function restoreInventoryForOrder({ orderId, actorId }) {
  const db = requireSupabase();
  const { data, error } = await db.rpc('rpc_restore_inventory_for_order', {
    p_order_id: orderId,
    p_actor_id: actorId || null,
  });
  if (error) throw error;
  return data;
}

module.exports = {
  computeIngredientDeductions,
  evaluateStockAvailability,
  deductInventoryForOrder,
  restoreInventoryForOrder,
};
