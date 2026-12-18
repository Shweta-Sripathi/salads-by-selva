const express = require('express');
const { z } = require('zod');
const { requireSupabase } = require('../config/supabase');
const { protect, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { isPincodeServiceable } = require('../services/pricingService');
const { logAudit } = require('../middleware/audit');

const router = express.Router();

// GET /api/slots — list delivery slots
router.get('/', async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { data, error } = await db.from('delivery_slots').select('*').order('start_time');
    if (error) return next(error);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// GET /api/slots/availability?date=YYYY-MM-DD — live remaining capacity per slot
router.get('/availability', async (req, res, next) => {
  try {
    const db = requireSupabase();
    const targetDate = req.query.date || new Date(Date.now() + 86400000).toISOString().split('T')[0];

    const [{ data: slots, error: sErr }, { data: orders, error: oErr }] = await Promise.all([
      db.from('delivery_slots').select('*').eq('is_active', true).order('start_time'),
      db
        .from('orders')
        .select('delivery_slot_code')
        .eq('delivery_date', targetDate)
        .neq('status', 'CANCELLED'),
    ]);

    if (sErr) return next(sErr);
    if (oErr) return next(oErr);

    const counts = {};
    for (const o of orders || []) {
      counts[o.delivery_slot_code] = (counts[o.delivery_slot_code] || 0) + 1;
    }

    const result = (slots || []).map((s) => {
      const booked = counts[s.slot_code] || 0;
      const remaining = Math.max(0, s.max_orders - booked);
      return {
        ...s,
        date: targetDate,
        booked_orders: booked,
        remaining_capacity: remaining,
        is_full: remaining <= 0,
      };
    });

    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// PUT /api/slots/:id — Chef/Admin update slot capacity or toggle active
router.put(
  '/:id',
  protect,
  authorize('CHEF', 'ADMIN'),
  validate(
    z.object({
      label: z.string().min(2).max(80).optional(),
      start_time: z.string().optional(),
      end_time: z.string().optional(),
      max_orders: z.coerce.number().int().min(1).max(500).optional(),
      is_active: z.boolean().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const db = requireSupabase();
      const { data, error } = await db
        .from('delivery_slots')
        .update(req.body)
        .eq('id', req.params.id)
        .select('*')
        .single();
      if (error) return next(error);
      await logAudit({ user: req.user, action: 'SLOT_UPDATED', entityType: 'delivery_slot', entityId: data.id, details: req.body });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/slots/check-pincode/:pincode — Madipakkam serviceability check
router.get('/check-pincode/:pincode', async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { data: settings } = await db.from('settings').select('serviceable_pincodes, kitchen_address').limit(1).maybeSingle();
    const pincodes = settings?.serviceable_pincodes || ['600091', '600088', '600042', '600061', '600117', '600100', '600043', '600073'];
    const serviceable = isPincodeServiceable(req.params.pincode, pincodes);
    res.json({
      success: true,
      data: {
        pincode: req.params.pincode,
        serviceable,
        kitchenLocation: settings?.kitchen_address || 'Madipakkam, Chennai',
        message: serviceable
          ? 'Great news! We deliver fresh daily to your pincode.'
          : 'This pincode is currently outside our regular delivery zone. Message us on WhatsApp for bulk or special requests!',
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
