const express = require('express');
const { requireSupabase, getDefaultKitchenId } = require('../config/supabase');
const { protect, authorize } = require('../middleware/auth');
const { generateShoppingListForDate } = require('../services/shoppingListService');
const { logAudit } = require('../middleware/audit');

const router = express.Router();

// GET /api/kitchen/sheet?date=YYYY-MM-DD — Aggregated prep sheet (Item + Regular/Large size) & delivery list
router.get('/sheet', protect, authorize('CHEF', 'ADMIN'), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const targetDate = req.query.date || new Date().toISOString().split('T')[0];

    const { data: orders, error } = await db
      .from('orders')
      .select(
        '*, customer:profiles!orders_customer_id_fkey(id, name, email, phone), order_items(*)'
      )
      .eq('delivery_date', targetDate)
      .not('status', 'in', '(CANCELLED)')
      .order('delivery_slot_code', { ascending: true });

    if (error) return next(error);

    // 1. Production Summary grouped by (Item Name + Size)
    const prodMap = new Map();
    const slotBreakdown = {};

    for (const order of orders || []) {
      slotBreakdown[order.delivery_slot_code] = (slotBreakdown[order.delivery_slot_code] || 0) + 1;
      for (const item of order.order_items || []) {
        const key = `${item.item_name}__${item.size}`;
        if (!prodMap.has(key)) {
          prodMap.set(key, {
            itemName: item.item_name,
            size: item.size,
            servingSize: item.serving_size,
            totalQuantity: 0,
            specialNotes: [],
          });
        }
        const entry = prodMap.get(key);
        entry.totalQuantity += item.quantity;
        if (item.special_instructions) {
          entry.specialNotes.push({
            orderNumber: order.order_number,
            customer: order.customer?.name || 'Customer',
            note: item.special_instructions,
          });
        }
      }
    }

    const productionSummary = Array.from(prodMap.values()).sort(
      (a, b) => b.totalQuantity - a.totalQuantity || a.itemName.localeCompare(b.itemName)
    );

    // 2. Delivery List
    const deliveryList = (orders || []).map((o) => ({
      id: o.id,
      orderNumber: o.order_number,
      status: o.status,
      deliverySlot: o.delivery_slot_code,
      totalAmount: Number(o.total_amount),
      customer: {
        name: o.customer?.name || 'Customer',
        phone: o.customer?.phone || 'N/A',
        email: o.customer?.email || '',
      },
      deliveryAddress: o.delivery_address,
      notes: o.notes,
      items: (o.order_items || []).map((i) => ({
        name: i.item_name,
        size: i.size,
        servingSize: i.serving_size,
        quantity: i.quantity,
        specialInstructions: i.special_instructions,
      })),
    }));

    res.json({
      success: true,
      data: {
        date: targetDate,
        totalOrders: (orders || []).length,
        totalBowls: productionSummary.reduce((s, i) => s + i.totalQuantity, 0),
        slotBreakdown,
        productionSummary,
        deliveryList,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/kitchen/shopping-list?date=YYYY-MM-DD — fetch or auto-generate shopping list
router.get('/shopping-list', protect, authorize('CHEF', 'ADMIN'), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const kitchenId = await getDefaultKitchenId();
    const targetDate = req.query.date || new Date(Date.now() + 86400000).toISOString().split('T')[0];

    const { data: existing, error } = await db
      .from('shopping_lists')
      .select('*')
      .eq('kitchen_id', kitchenId)
      .eq('target_date', targetDate)
      .maybeSingle();
    if (error) return next(error);

    if (existing) {
      return res.json({ success: true, data: existing });
    }

    const generated = await generateShoppingListForDate(targetDate, req.user.id);
    res.json({ success: true, data: generated });
  } catch (err) {
    next(err);
  }
});

// POST /api/kitchen/shopping-list/generate — force recompute shopping list from live orders + inventory
router.post('/shopping-list/generate', protect, authorize('CHEF', 'ADMIN'), async (req, res, next) => {
  try {
    const targetDate = req.body.date || new Date(Date.now() + 86400000).toISOString().split('T')[0];
    const list = await generateShoppingListForDate(targetDate, req.user.id);
    await logAudit({ user: req.user, action: 'SHOPPING_LIST_GENERATED', entityType: 'shopping_list', entityId: list.id, details: { targetDate, items: list.items.length } });
    res.json({ success: true, data: list, message: `Shopping list recomputed for ${targetDate}` });
  } catch (err) {
    next(err);
  }
});

// PUT /api/kitchen/shopping-list/:id — Chef edits quantities, toggles purchased, or finalizes list
router.put('/shopping-list/:id', protect, authorize('CHEF', 'ADMIN'), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { items, status } = req.body;
    const totalEstimatedCost = Array.isArray(items)
      ? Math.round(
          items.reduce((sum, i) => sum + Number(i.needToBuy || 0) * Number(i.unitCost || 0), 0) * 100
        ) / 100
      : undefined;

    const updates = { updated_by: req.user.id };
    if (items !== undefined) {
      updates.items = items;
      updates.total_estimated_cost = totalEstimatedCost;
    }
    if (status) updates.status = status;

    const { data, error } = await db
      .from('shopping_lists')
      .update(updates)
      .eq('id', req.params.id)
      .select('*')
      .single();
    if (error) return next(error);

    res.json({ success: true, data, message: 'Shopping list updated' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
