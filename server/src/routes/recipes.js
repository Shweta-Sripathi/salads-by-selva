const express = require('express');
const { z } = require('zod');
const { requireSupabase } = require('../config/supabase');
const { protect, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { logAudit } = require('../middleware/audit');

const router = express.Router();

const recipeUpsertSchema = z.object({
  instructions: z.string().max(2000).optional().default(''),
  prep_notes: z.string().max(1000).optional().default(''),
  ingredients: z
    .array(
      z.object({
        inventory_id: z.string().uuid('Must link to a valid Inventory item'),
        quantity_regular: z.coerce.number().positive(),
        quantity_large: z.coerce.number().positive().nullable().optional(),
        unit: z.enum(['kg', 'g', 'L', 'ml', 'pcs', 'dozen', 'pack']),
      })
    )
    .min(1, 'Recipe needs at least one linked ingredient'),
});

// GET /api/recipes — list all recipes with menu items & linked inventory
router.get('/', protect, authorize('CHEF', 'ADMIN'), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { data, error } = await db
      .from('recipes')
      .select(`
        *,
        menu_item:menu_items(id, name, slug, regular_serving_size, has_large_size, large_serving_size, large_recipe_multiplier),
        ingredients:recipe_ingredients(id, inventory_id, quantity_regular, quantity_large, unit, inventory:inventory(id, item_name, unit, quantity, cost_per_unit))
      `)
      .order('updated_at', { ascending: false });
    if (error) return next(error);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// GET /api/recipes/item/:menuItemId
router.get('/item/:menuItemId', protect, authorize('CHEF', 'ADMIN'), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { data, error } = await db
      .from('recipes')
      .select(`
        *,
        ingredients:recipe_ingredients(id, inventory_id, quantity_regular, quantity_large, unit, inventory:inventory(id, item_name, unit, quantity, cost_per_unit))
      `)
      .eq('menu_item_id', req.params.menuItemId)
      .maybeSingle();
    if (error) return next(error);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// PUT /api/recipes/item/:menuItemId — create or replace ingredient-linked recipe
router.put(
  '/item/:menuItemId',
  protect,
  authorize('CHEF', 'ADMIN'),
  validate(recipeUpsertSchema),
  async (req, res, next) => {
    try {
      const db = requireSupabase();
      const { menuItemId } = req.params;
      const { instructions, prep_notes, ingredients } = req.body;

      const { data: recipe, error: recErr } = await db
        .from('recipes')
        .upsert({ menu_item_id: menuItemId, instructions, prep_notes }, { onConflict: 'menu_item_id' })
        .select('*')
        .single();
      if (recErr) return next(recErr);

      // Replace linked ingredients cleanly
      await db.from('recipe_ingredients').delete().eq('recipe_id', recipe.id);
      const rows = ingredients.map((ing) => ({
        recipe_id: recipe.id,
        inventory_id: ing.inventory_id,
        quantity_regular: ing.quantity_regular,
        quantity_large: ing.quantity_large ?? null,
        unit: ing.unit,
      }));

      const { error: ingErr } = await db.from('recipe_ingredients').insert(rows);
      if (ingErr) return next(ingErr);

      const { data: full, error: fetchErr } = await db
        .from('recipes')
        .select(`
          *,
          ingredients:recipe_ingredients(id, inventory_id, quantity_regular, quantity_large, unit, inventory:inventory(id, item_name, unit, cost_per_unit))
        `)
        .eq('id', recipe.id)
        .single();
      if (fetchErr) return next(fetchErr);

      await logAudit({ user: req.user, action: 'RECIPE_SAVED', entityType: 'recipe', entityId: recipe.id, details: { menuItemId, ingredientCount: rows.length } });
      res.json({ success: true, data: full });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
