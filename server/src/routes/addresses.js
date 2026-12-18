const express = require('express');
const { z } = require('zod');
const { requireSupabase } = require('../config/supabase');
const { protect } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

const router = express.Router();

const addressSchema = z.object({
  label: z.string().min(1).max(40).default('Home'),
  recipient_name: z.string().max(100).optional(),
  phone: z.string().max(15).optional(),
  street: z.string().min(3, 'Street address is required'),
  landmark: z.string().max(120).optional().default(''),
  locality: z.string().max(80).optional().default('Madipakkam'),
  city: z.string().min(2).default('Chennai'),
  state: z.string().default('Tamil Nadu'),
  postal_code: z.string().regex(/^\d{6}$/, 'Enter a valid 6-digit pincode'),
  is_default: z.boolean().optional().default(false),
});

// GET /api/addresses
router.get('/', protect, async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { data, error } = await db
      .from('addresses')
      .select('*')
      .eq('user_id', req.user.id)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: false });
    if (error) return next(error);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// POST /api/addresses
router.post('/', protect, validate(addressSchema), async (req, res, next) => {
  try {
    const db = requireSupabase();
    if (req.body.is_default) {
      await db.from('addresses').update({ is_default: false }).eq('user_id', req.user.id);
    }
    const { data, error } = await db
      .from('addresses')
      .insert({ ...req.body, user_id: req.user.id })
      .select('*')
      .single();
    if (error) return next(error);
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// PUT /api/addresses/:id
router.put('/:id', protect, validate(addressSchema.partial()), async (req, res, next) => {
  try {
    const db = requireSupabase();
    if (req.body.is_default) {
      await db.from('addresses').update({ is_default: false }).eq('user_id', req.user.id);
    }
    const { data, error } = await db
      .from('addresses')
      .update(req.body)
      .eq('id', req.params.id)
      .eq('user_id', req.user.id)
      .select('*')
      .single();
    if (error) return next(error);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/addresses/:id
router.delete('/:id', protect, async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { error } = await db
      .from('addresses')
      .delete()
      .eq('id', req.params.id)
      .eq('user_id', req.user.id);
    if (error) return next(error);
    res.json({ success: true, message: 'Address deleted' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
