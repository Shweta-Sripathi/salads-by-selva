const express = require('express');
const { z } = require('zod');
const { requireSupabase } = require('../config/supabase');
const { protect } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

const router = express.Router();

// GET /api/reviews/item/:menuItemId — Public verified reviews for a menu item
router.get('/item/:menuItemId', async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { data, error } = await db
      .from('reviews')
      .select('*, customer:profiles(id, name, avatar_url)')
      .eq('menu_item_id', req.params.menuItemId)
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) return next(error);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// POST /api/reviews — Only allowed for a DELIVERED order containing that item (prevents fake reviews!)
router.post(
  '/',
  protect,
  validate(
    z.object({
      orderId: z.string().uuid(),
      menuItemId: z.string().uuid(),
      rating: z.coerce.number().int().min(1).max(5),
      comment: z.string().max(600).optional().default(''),
    })
  ),
  async (req, res, next) => {
    try {
      const db = requireSupabase();
      const { orderId, menuItemId, rating, comment } = req.body;

      const { data: order, error: ordErr } = await db
        .from('orders')
        .select('id, customer_id, status, order_items(menu_item_id)')
        .eq('id', orderId)
        .maybeSingle();
      if (ordErr) return next(ordErr);

      if (!order || order.customer_id !== req.user.id) {
        return res.status(403).json({ success: false, message: 'Order not found for your account.' });
      }
      if (order.status !== 'DELIVERED') {
        return res.status(400).json({ success: false, message: 'You can rate items once your order is delivered.' });
      }
      const hadItem = (order.order_items || []).some((oi) => oi.menu_item_id === menuItemId);
      if (!hadItem) {
        return res.status(400).json({ success: false, message: 'This item was not part of the selected order.' });
      }

      const { data, error } = await db
        .from('reviews')
        .upsert(
          {
            order_id: orderId,
            menu_item_id: menuItemId,
            customer_id: req.user.id,
            rating,
            comment,
            is_verified_purchase: true,
          },
          { onConflict: 'order_id,menu_item_id,customer_id' }
        )
        .select('*')
        .single();
      if (error) return next(error);

      res.status(201).json({ success: true, data, message: 'Thank you for your review!' });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/reviews/wishlist — Customer's favorited menu items
router.get('/wishlist', protect, async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { data, error } = await db
      .from('wishlists')
      .select('id, menu_item_id, created_at, menu_item:menu_items(*, category:menu_categories(name, slug, icon))')
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: false });
    if (error) return next(error);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// POST /api/reviews/wishlist/:menuItemId — Toggle favorite
router.post('/wishlist/:menuItemId', protect, async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { menuItemId } = req.params;
    const { data: existing } = await db
      .from('wishlists')
      .select('id')
      .eq('user_id', req.user.id)
      .eq('menu_item_id', menuItemId)
      .maybeSingle();

    if (existing) {
      await db.from('wishlists').delete().eq('id', existing.id);
      return res.json({ success: true, wishlisted: false, message: 'Removed from favorites' });
    }

    await db.from('wishlists').insert({ user_id: req.user.id, menu_item_id: menuItemId });
    res.status(201).json({ success: true, wishlisted: true, message: 'Added to favorites' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
