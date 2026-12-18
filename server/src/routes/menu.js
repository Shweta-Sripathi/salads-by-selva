const express = require('express');
const { z } = require('zod');
const { requireSupabase, getDefaultKitchenId, uploadImage } = require('../config/supabase');
const { protect, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const upload = require('../middleware/upload');
const { logAudit } = require('../middleware/audit');

const router = express.Router();

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

const categorySchema = z.object({
  name: z.string().min(2).max(80),
  slug: z.string().min(2).max(100).optional(),
  tagline: z.string().max(140).optional().default(''),
  description: z.string().max(400).optional().default(''),
  icon: z.string().max(16).optional().default('🥗'),
  display_order: z.coerce.number().int().min(0).optional().default(0),
  is_active: z.boolean().optional().default(true),
});

const menuItemSchema = z
  .object({
    name: z.string().min(2).max(120),
    slug: z.string().min(2).max(140).optional(),
    category_id: z.string().uuid('Please select a valid category'),
    tagline: z.string().max(120).optional().default(''),
    description: z.string().max(800).optional().default(''),
    image_url: z.string().optional().default(''),
    regular_price: z.coerce.number().min(1, 'Regular price is required'),
    regular_discount_price: z.coerce.number().min(0).nullable().optional(),
    regular_serving_size: z.string().min(1).max(40).optional().default('300g'),
    has_large_size: z.boolean().optional().default(false),
    large_price: z.coerce.number().min(1).nullable().optional(),
    large_discount_price: z.coerce.number().min(0).nullable().optional(),
    large_serving_size: z.string().max(40).nullable().optional().default('450g'),
    large_recipe_multiplier: z.coerce.number().min(0.5).max(5).optional().default(1.5),
    nutrition_info: z
      .object({
        calories: z.coerce.number().min(0).default(0),
        protein: z.coerce.number().min(0).default(0),
        carbs: z.coerce.number().min(0).default(0),
        fats: z.coerce.number().min(0).default(0),
        fiber: z.coerce.number().min(0).default(0),
      })
      .optional(),
    tags: z.array(z.string()).optional().default([]),
    highlights: z.array(z.string()).optional().default([]),
    is_available: z.boolean().optional().default(true),
    is_seasonal: z.boolean().optional().default(false),
    preparation_time_mins: z.coerce.number().int().min(5).max(180).optional().default(15),
  })
  .refine((data) => !data.has_large_size || (data.large_price != null && data.large_price > 0), {
    message: 'Large price is required when Large size is enabled.',
    path: ['large_price'],
  });

// ===================== CATEGORIES =====================

// GET /api/menu/categories (Public — active categories)
router.get('/categories', async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { data, error } = await db
      .from('menu_categories')
      .select('*')
      .eq('is_active', true)
      .order('display_order', { ascending: true });
    if (error) return next(error);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// GET /api/menu/categories/all (Chef/Admin)
router.get('/categories/all', protect, authorize('CHEF', 'ADMIN'), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { data, error } = await db
      .from('menu_categories')
      .select('*')
      .order('display_order', { ascending: true });
    if (error) return next(error);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// POST /api/menu/categories (Chef/Admin)
router.post('/categories', protect, authorize('CHEF', 'ADMIN'), validate(categorySchema), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const kitchenId = await getDefaultKitchenId();
    const payload = {
      ...req.body,
      kitchen_id: kitchenId,
      slug: req.body.slug ? slugify(req.body.slug) : slugify(req.body.name),
    };
    const { data, error } = await db.from('menu_categories').insert(payload).select('*').single();
    if (error) return next(error);
    await logAudit({ user: req.user, action: 'CATEGORY_CREATED', entityType: 'menu_category', entityId: data.id, details: { name: data.name } });
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// PUT /api/menu/categories/:id (Chef/Admin)
router.put('/categories/:id', protect, authorize('CHEF', 'ADMIN'), validate(categorySchema.partial()), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const updates = { ...req.body };
    if (updates.slug) updates.slug = slugify(updates.slug);
    const { data, error } = await db
      .from('menu_categories')
      .update(updates)
      .eq('id', req.params.id)
      .select('*')
      .single();
    if (error) return next(error);
    await logAudit({ user: req.user, action: 'CATEGORY_UPDATED', entityType: 'menu_category', entityId: data.id });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/menu/categories/:id (Chef/Admin)
router.delete('/categories/:id', protect, authorize('CHEF', 'ADMIN'), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { error } = await db.from('menu_categories').delete().eq('id', req.params.id);
    if (error) return next(error);
    await logAudit({ user: req.user, action: 'CATEGORY_DELETED', entityType: 'menu_category', entityId: req.params.id });
    res.json({ success: true, message: 'Category deleted' });
  } catch (err) {
    next(err);
  }
});

// ===================== MENU ITEMS =====================

// GET /api/menu/items (Public — available items with search, category slug, tag, pagination)
router.get('/items', async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { category, search, tag, page = 1, limit = 50 } = req.query;
    let query = db
      .from('menu_items')
      .select('*, category:menu_categories(id, name, slug, tagline, icon)', { count: 'exact' })
      .eq('is_available', true);

    if (category) {
      const { data: cat } = await db.from('menu_categories').select('id').eq('slug', category).maybeSingle();
      if (cat) query = query.eq('category_id', cat.id);
      else return res.json({ success: true, data: [], pagination: { page: 1, limit: Number(limit), total: 0, pages: 0 } });
    }
    if (tag) {
      query = query.contains('tags', [tag]);
    }
    if (search) {
      query = query.or(`name.ilike.%${search}%,description.ilike.%${search}%,tagline.ilike.%${search}%`);
    }

    const from = (Number(page) - 1) * Number(limit);
    const to = from + Number(limit) - 1;
    const { data, count, error } = await query.order('created_at', { ascending: false }).range(from, to);
    if (error) return next(error);

    res.json({
      success: true,
      data,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total: count || 0,
        pages: Math.ceil((count || 0) / Number(limit)),
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/menu/items/all (Chef/Admin — includes unavailable items)
router.get('/items/all', protect, authorize('CHEF', 'ADMIN'), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { data, error } = await db
      .from('menu_items')
      .select('*, category:menu_categories(id, name, slug, icon)')
      .order('created_at', { ascending: false });
    if (error) return next(error);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// GET /api/menu/items/slug/:slug (Public SEO Product Page)
router.get('/items/slug/:slug', async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { data, error } = await db
      .from('menu_items')
      .select('*, category:menu_categories(id, name, slug, tagline, icon)')
      .eq('slug', req.params.slug)
      .maybeSingle();
    if (error) return next(error);
    if (!data) return res.status(404).json({ success: false, message: 'Menu item not found' });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// GET /api/menu/items/:id
router.get('/items/:id', async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { data, error } = await db
      .from('menu_items')
      .select('*, category:menu_categories(id, name, slug, tagline, icon)')
      .eq('id', req.params.id)
      .maybeSingle();
    if (error) return next(error);
    if (!data) return res.status(404).json({ success: false, message: 'Menu item not found' });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// POST /api/menu/items (Chef/Admin — create item with Regular & optional Large size)
router.post('/items', protect, authorize('CHEF', 'ADMIN'), validate(menuItemSchema), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const kitchenId = await getDefaultKitchenId();
    const slugBase = req.body.slug ? slugify(req.body.slug) : slugify(req.body.name);
    const payload = {
      ...req.body,
      kitchen_id: kitchenId,
      slug: slugBase,
      large_price: req.body.has_large_size ? req.body.large_price : null,
      large_discount_price: req.body.has_large_size ? req.body.large_discount_price ?? null : null,
      large_serving_size: req.body.has_large_size ? req.body.large_serving_size || '450g' : null,
    };

    const { data, error } = await db
      .from('menu_items')
      .insert(payload)
      .select('*, category:menu_categories(id, name, slug, icon)')
      .single();
    if (error) return next(error);

    await logAudit({ user: req.user, action: 'MENU_ITEM_CREATED', entityType: 'menu_item', entityId: data.id, details: { name: data.name, regular_price: data.regular_price, large_price: data.large_price } });
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// POST /api/menu/upload-image (Chef/Admin — uploads food image to Supabase Storage, NO Cloudinary!)
router.post('/upload-image', protect, authorize('CHEF', 'ADMIN'), upload.single('image'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please select an image file to upload.' });
    }
    const uploaded = await uploadImage({
      buffer: req.file.buffer,
      originalname: req.file.originalname,
      mimetype: req.file.mimetype,
      bucket: 'menu-images',
      folder: 'items',
    });
    res.status(201).json({ success: true, data: uploaded });
  } catch (err) {
    next(err);
  }
});

// PUT /api/menu/items/:id (Chef/Admin)
router.put('/items/:id', protect, authorize('CHEF', 'ADMIN'), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const updates = { ...req.body };
    if (updates.slug) updates.slug = slugify(updates.slug);
    if (updates.has_large_size === false) {
      updates.large_price = null;
      updates.large_discount_price = null;
      updates.large_serving_size = null;
    }

    const { data, error } = await db
      .from('menu_items')
      .update(updates)
      .eq('id', req.params.id)
      .select('*, category:menu_categories(id, name, slug, icon)')
      .single();
    if (error) return next(error);

    await logAudit({ user: req.user, action: 'MENU_ITEM_UPDATED', entityType: 'menu_item', entityId: data.id });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/menu/items/:id (Chef/Admin)
router.delete('/items/:id', protect, authorize('CHEF', 'ADMIN'), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { error } = await db.from('menu_items').delete().eq('id', req.params.id);
    if (error) return next(error);
    await logAudit({ user: req.user, action: 'MENU_ITEM_DELETED', entityType: 'menu_item', entityId: req.params.id });
    res.json({ success: true, message: 'Menu item deleted' });
  } catch (err) {
    next(err);
  }
});

// POST /api/menu/bulk-import (Chef/Admin — CSV rows parsed into menu items)
router.post('/bulk-import', protect, authorize('CHEF', 'ADMIN'), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const kitchenId = await getDefaultKitchenId();
    const { rows } = req.body;
    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ success: false, message: 'Provide an array of menu rows.' });
    }

    const { data: categories } = await db.from('menu_categories').select('id, name, slug');
    const catBySlugOrName = new Map();
    for (const c of categories || []) {
      catBySlugOrName.set(c.slug.toLowerCase(), c.id);
      catBySlugOrName.set(c.name.toLowerCase(), c.id);
    }

    const toInsert = [];
    for (const r of rows) {
      const catId = catBySlugOrName.get(String(r.category || '').trim().toLowerCase());
      if (!catId || !r.name || !r.regular_price) continue;
      const hasLarge = Boolean(r.large_price && Number(r.large_price) > 0);
      toInsert.push({
        kitchen_id: kitchenId,
        category_id: catId,
        name: String(r.name).trim(),
        slug: slugify(r.slug || r.name),
        tagline: r.tagline || '',
        description: r.description || '',
        image_url: r.image_url || '',
        regular_price: Number(r.regular_price),
        regular_serving_size: r.regular_serving_size || '300g',
        has_large_size: hasLarge,
        large_price: hasLarge ? Number(r.large_price) : null,
        large_serving_size: hasLarge ? r.large_serving_size || '450g' : null,
        tags: r.tags ? String(r.tags).split('|').map((t) => t.trim()).filter(Boolean) : [],
      });
    }

    if (toInsert.length === 0) {
      return res.status(400).json({ success: false, message: 'No valid menu rows found (check category names and regular_price).' });
    }

    const { data, error } = await db
      .from('menu_items')
      .upsert(toInsert, { onConflict: 'slug' })
      .select('id, name, slug');
    if (error) return next(error);

    await logAudit({ user: req.user, action: 'MENU_BULK_IMPORT', entityType: 'menu_item', details: { count: data.length } });
    res.status(201).json({ success: true, count: data.length, data });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
