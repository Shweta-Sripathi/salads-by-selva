const express = require('express');
const { z } = require('zod');
const { requireSupabase, getDefaultKitchenId } = require('../config/supabase');
const { protect, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { logAudit } = require('../middleware/audit');
const { createInAppNotification } = require('../services/notificationService');

const router = express.Router();

const inventoryItemSchema = z.object({
  item_name: z.string().min(2).max(120),
  category: z.string().min(2).max(80),
  quantity: z.coerce.number().min(0),
  unit: z.enum(['kg', 'g', 'L', 'ml', 'pcs', 'dozen', 'pack']),
  cost_per_unit: z.coerce.number().min(0),
  supplier: z.string().max(120).optional().default(''),
  min_stock_level: z.coerce.number().min(0).default(2),
  expiry_date: z.string().nullable().optional(),
});

// GET /api/inventory
router.get('/', protect, authorize('CHEF', 'ADMIN'), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { category, lowStock, expiringSoon } = req.query;
    let query = db.from('inventory').select('*').order('category').order('item_name');
    if (category) query = query.eq('category', category);

    const { data, error } = await query;
    if (error) return next(error);

    let items = (data || []).map((i) => ({
      ...i,
      is_low_stock: Number(i.quantity) <= Number(i.min_stock_level),
      is_expiring_soon:
        i.expiry_date != null && new Date(i.expiry_date) <= new Date(Date.now() + 3 * 86400000),
    }));

    if (lowStock === 'true') items = items.filter((i) => i.is_low_stock);
    if (expiringSoon === 'true') items = items.filter((i) => i.is_expiring_soon);

    res.json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
});

// GET /api/inventory/categories
router.get('/categories', protect, authorize('CHEF', 'ADMIN'), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { data, error } = await db.from('inventory_categories').select('*').order('name');
    if (error) return next(error);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// POST /api/inventory/categories (Admin/Chef extensible categories)
router.post(
  '/categories',
  protect,
  authorize('CHEF', 'ADMIN'),
  validate(z.object({ name: z.string().min(2).max(60), description: z.string().max(200).optional().default('') })),
  async (req, res, next) => {
    try {
      const db = requireSupabase();
      const { data, error } = await db.from('inventory_categories').insert(req.body).select('*').single();
      if (error) return next(error);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/inventory/low-stock
router.get('/low-stock', protect, authorize('CHEF', 'ADMIN'), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { data, error } = await db.from('inventory').select('*').order('category').order('item_name');
    if (error) return next(error);
    const low = (data || []).filter((i) => Number(i.quantity) <= Number(i.min_stock_level));
    res.json({ success: true, data: low });
  } catch (err) {
    next(err);
  }
});

// POST /api/inventory
router.post('/', protect, authorize('CHEF', 'ADMIN'), validate(inventoryItemSchema), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const kitchenId = await getDefaultKitchenId();
    const { data, error } = await db
      .from('inventory')
      .insert({ ...req.body, kitchen_id: kitchenId, expiry_date: req.body.expiry_date || null })
      .select('*')
      .single();
    if (error) return next(error);

    await db.from('inventory_transactions').insert({
      inventory_id: data.id,
      tx_type: 'ADJUSTMENT',
      quantity_delta: data.quantity,
      balance_after: data.quantity,
      note: 'Initial stock entry',
      performed_by: req.user.id,
    });

    await logAudit({ user: req.user, action: 'INVENTORY_CREATED', entityType: 'inventory', entityId: data.id, details: { item_name: data.item_name } });
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// PUT /api/inventory/:id
router.put('/:id', protect, authorize('CHEF', 'ADMIN'), validate(inventoryItemSchema.partial()), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { data, error } = await db
      .from('inventory')
      .update({ ...req.body, expiry_date: req.body.expiry_date === '' ? null : req.body.expiry_date })
      .eq('id', req.params.id)
      .select('*')
      .single();
    if (error) return next(error);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// POST /api/inventory/:id/purchase — Record a stock purchase + update balance + ledger
router.post(
  '/:id/purchase',
  protect,
  authorize('CHEF', 'ADMIN'),
  validate(
    z.object({
      quantity: z.coerce.number().positive(),
      unit_cost: z.coerce.number().min(0).optional(),
      supplier: z.string().max(120).optional(),
      invoice_ref: z.string().max(80).optional().default(''),
      expiry_date: z.string().nullable().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const db = requireSupabase();
      const { data: item, error: findErr } = await db.from('inventory').select('*').eq('id', req.params.id).single();
      if (findErr || !item) return res.status(404).json({ success: false, message: 'Inventory item not found' });

      const qty = Number(req.body.quantity);
      const unitCost = req.body.unit_cost != null ? Number(req.body.unit_cost) : Number(item.cost_per_unit);
      const newQty = Math.round((Number(item.quantity) + qty) * 1000) / 1000;

      const { data: updated, error: updErr } = await db
        .from('inventory')
        .update({
          quantity: newQty,
          cost_per_unit: unitCost,
          supplier: req.body.supplier || item.supplier,
          expiry_date: req.body.expiry_date || item.expiry_date,
          last_restocked_at: new Date().toISOString(),
        })
        .eq('id', item.id)
        .select('*')
        .single();
      if (updErr) return next(updErr);

      await Promise.all([
        db.from('purchase_logs').insert({
          inventory_id: item.id,
          quantity: qty,
          unit_cost: unitCost,
          total_cost: Math.round(qty * unitCost * 100) / 100,
          supplier: req.body.supplier || item.supplier,
          invoice_ref: req.body.invoice_ref || '',
          expiry_date: req.body.expiry_date || null,
          recorded_by: req.user.id,
        }),
        db.from('inventory_transactions').insert({
          inventory_id: item.id,
          tx_type: 'PURCHASE',
          quantity_delta: qty,
          balance_after: newQty,
          note: `Purchased from ${req.body.supplier || item.supplier || 'supplier'}`,
          performed_by: req.user.id,
        }),
      ]);

      await logAudit({ user: req.user, action: 'INVENTORY_PURCHASE', entityType: 'inventory', entityId: item.id, details: { qty, unitCost } });
      res.json({ success: true, data: updated, message: `Added ${qty} ${item.unit} to ${item.item_name}` });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/inventory/:id/waste — Record kitchen waste with reason
router.post(
  '/:id/waste',
  protect,
  authorize('CHEF', 'ADMIN'),
  validate(
    z.object({
      quantity: z.coerce.number().positive(),
      reason: z.enum(['SPOILAGE', 'OVER_PREP', 'TRIM', 'DAMAGED', 'EXPIRED']).default('SPOILAGE'),
      notes: z.string().max(300).optional().default(''),
    })
  ),
  async (req, res, next) => {
    try {
      const db = requireSupabase();
      const { data: item, error: findErr } = await db.from('inventory').select('*').eq('id', req.params.id).single();
      if (findErr || !item) return res.status(404).json({ success: false, message: 'Inventory item not found' });

      const qty = Math.min(Number(req.body.quantity), Number(item.quantity));
      const newQty = Math.max(0, Math.round((Number(item.quantity) - qty) * 1000) / 1000);
      const loss = Math.round(qty * Number(item.cost_per_unit || 0) * 100) / 100;

      const { data: updated, error: updErr } = await db
        .from('inventory')
        .update({ quantity: newQty })
        .eq('id', item.id)
        .select('*')
        .single();
      if (updErr) return next(updErr);

      await Promise.all([
        db.from('waste_logs').insert({
          inventory_id: item.id,
          quantity: qty,
          reason: req.body.reason,
          estimated_loss: loss,
          notes: req.body.notes,
          recorded_by: req.user.id,
        }),
        db.from('inventory_transactions').insert({
          inventory_id: item.id,
          tx_type: 'WASTE',
          quantity_delta: -qty,
          balance_after: newQty,
          note: `Waste (${req.body.reason}): ${req.body.notes || 'Recorded by kitchen'}`,
          performed_by: req.user.id,
        }),
      ]);

      if (newQty <= Number(item.min_stock_level)) {
        await createInAppNotification({
          targetRole: 'CHEF',
          title: `Low Stock Alert: ${item.item_name}`,
          message: `After recording waste, ${item.item_name} is down to ${newQty} ${item.unit}.`,
        });
      }

      await logAudit({ user: req.user, action: 'INVENTORY_WASTE', entityType: 'inventory', entityId: item.id, details: { qty, reason: req.body.reason, loss } });
      res.json({ success: true, data: updated, message: `Recorded ${qty} ${item.unit} waste (${req.body.reason})` });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/inventory/:id/transactions — Full stock history
router.get('/:id/transactions', protect, authorize('CHEF', 'ADMIN'), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { data, error } = await db
      .from('inventory_transactions')
      .select('*, actor:profiles(name, email)')
      .eq('inventory_id', req.params.id)
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) return next(error);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// POST /api/inventory/bulk-import — Bulk CSV rows
router.post('/bulk-import', protect, authorize('CHEF', 'ADMIN'), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const kitchenId = await getDefaultKitchenId();
    const { rows } = req.body;
    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ success: false, message: 'Provide an array of inventory rows.' });
    }

    const toUpsert = rows
      .filter((r) => r.item_name)
      .map((r) => ({
        kitchen_id: kitchenId,
        item_name: String(r.item_name).trim(),
        category: r.category || 'Vegetables',
        quantity: Number(r.quantity || 0),
        unit: ['kg', 'g', 'L', 'ml', 'pcs', 'dozen', 'pack'].includes(r.unit) ? r.unit : 'kg',
        cost_per_unit: Number(r.cost_per_unit || 0),
        supplier: r.supplier || '',
        min_stock_level: Number(r.min_stock_level || 2),
        expiry_date: r.expiry_date || null,
      }));

    const { data, error } = await db
      .from('inventory')
      .upsert(toUpsert, { onConflict: 'kitchen_id,item_name' })
      .select('id, item_name');
    if (error) return next(error);

    await logAudit({ user: req.user, action: 'INVENTORY_BULK_IMPORT', entityType: 'inventory', details: { count: data.length } });
    res.status(201).json({ success: true, count: data.length, data });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/inventory/:id
router.delete('/:id', protect, authorize('ADMIN'), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { error } = await db.from('inventory').delete().eq('id', req.params.id);
    if (error) return next(error);
    await logAudit({ user: req.user, action: 'INVENTORY_DELETED', entityType: 'inventory', entityId: req.params.id });
    res.json({ success: true, message: 'Inventory item deleted' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
