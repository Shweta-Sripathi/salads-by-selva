const express = require('express');
const { z } = require('zod');
const { requireSupabase } = require('../config/supabase');
const { protect, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { calculateCouponDiscount } = require('../services/pricingService');
const { logAudit } = require('../middleware/audit');

const router = express.Router();

const couponSchema = z.object({
  code: z.string().min(3).max(30).transform((s) => s.trim().toUpperCase()),
  description: z.string().max(250).optional().default(''),
  discount_type: z.enum(['PERCENTAGE', 'FLAT']).default('PERCENTAGE'),
  discount_value: z.coerce.number().positive(),
  min_order_amount: z.coerce.number().min(0).default(0),
  max_discount_amount: z.coerce.number().positive().nullable().optional(),
  usage_limit: z.coerce.number().int().positive().nullable().optional(),
  valid_from: z.string().optional(),
  valid_until: z.string().nullable().optional(),
  is_active: z.boolean().optional().default(true),
});

// POST /api/coupons/validate (Customer)
router.post(
  '/validate',
  protect,
  validate(z.object({ code: z.string().min(2), subtotal: z.coerce.number().min(0) })),
  async (req, res, next) => {
    try {
      const db = requireSupabase();
      const { data: coupon, error } = await db
        .from('coupons')
        .select('*')
        .eq('code', req.body.code.trim().toUpperCase())
        .maybeSingle();
      if (error) return next(error);

      const check = calculateCouponDiscount(coupon, req.body.subtotal);
      if (!check.valid) {
        return res.status(400).json({ success: false, message: check.message });
      }
      res.json({ success: true, data: { coupon, discount: check.discount, message: check.message } });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/coupons/public — active promo codes shown as banners
router.get('/public', async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { data, error } = await db
      .from('coupons')
      .select('id, code, description, discount_type, discount_value, min_order_amount, max_discount_amount')
      .eq('is_active', true)
      .order('created_at', { ascending: false });
    if (error) return next(error);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// GET /api/coupons (Admin)
router.get('/', protect, authorize('ADMIN', 'CHEF'), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { data, error } = await db.from('coupons').select('*').order('created_at', { ascending: false });
    if (error) return next(error);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// POST /api/coupons (Admin)
router.post('/', protect, authorize('ADMIN'), validate(couponSchema), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { data, error } = await db.from('coupons').insert(req.body).select('*').single();
    if (error) return next(error);
    await logAudit({ user: req.user, action: 'COUPON_CREATED', entityType: 'coupon', entityId: data.id, details: { code: data.code } });
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// PUT /api/coupons/:id (Admin)
router.put('/:id', protect, authorize('ADMIN'), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { data, error } = await db
      .from('coupons')
      .update(req.body)
      .eq('id', req.params.id)
      .select('*')
      .single();
    if (error) return next(error);
    await logAudit({ user: req.user, action: 'COUPON_UPDATED', entityType: 'coupon', entityId: data.id });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/coupons/:id (Admin)
router.delete('/:id', protect, authorize('ADMIN'), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { error } = await db.from('coupons').delete().eq('id', req.params.id);
    if (error) return next(error);
    await logAudit({ user: req.user, action: 'COUPON_DELETED', entityType: 'coupon', entityId: req.params.id });
    res.json({ success: true, message: 'Coupon deleted' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
