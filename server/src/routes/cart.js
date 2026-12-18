const express = require('express');
const { z } = require('zod');
const { requireSupabase } = require('../config/supabase');
const { protect } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

const router = express.Router();

const cartSchema = z.object({
  items: z.array(
    z.object({
      menuItemId: z.string().uuid(),
      name: z.string(),
      size: z.enum(['REGULAR', 'LARGE']).default('REGULAR'),
      servingSize: z.string().optional().default(''),
      price: z.coerce.number().min(0),
      quantity: z.coerce.number().int().min(1),
      imageUrl: z.string().optional().default(''),
      specialInstructions: z.string().max(250).optional().default(''),
    })
  ),
  coupon_code: z.string().nullable().optional(),
});

// GET /api/cart
router.get('/', protect, async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { data, error } = await db
      .from('carts')
      .select('*')
      .eq('user_id', req.user.id)
      .maybeSingle();
    if (error) return next(error);
    res.json({ success: true, data: data || { user_id: req.user.id, items: [], coupon_code: null } });
  } catch (err) {
    next(err);
  }
});

// PUT /api/cart — sync persistent cart
router.put('/', protect, validate(cartSchema), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { data, error } = await db
      .from('carts')
      .upsert(
        {
          user_id: req.user.id,
          items: req.body.items,
          coupon_code: req.body.coupon_code || null,
        },
        { onConflict: 'user_id' }
      )
      .select('*')
      .single();
    if (error) return next(error);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/cart — clear cart
router.delete('/', protect, async (req, res, next) => {
  try {
    const db = requireSupabase();
    await db.from('carts').delete().eq('user_id', req.user.id);
    res.json({ success: true, message: 'Cart cleared' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
