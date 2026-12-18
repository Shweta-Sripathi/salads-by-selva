-- ============================================================================
-- Salads by Selva — supabase/seed.sql
-- Seeds Madipakkam Chennai kitchen, settings, delivery slots, real menu
-- categories & dishes from salad-by-selva.vercel.app (with Regular & Large
-- pricing), inventory, ingredient-linked recipes, and launch coupons.
-- Safe to re-run (idempotent via ON CONFLICT).
-- ============================================================================

do $$
declare
  v_kitchen_id uuid;
  v_cat_veg uuid;
  v_cat_fruit uuid;
  v_cat_detox uuid;
  v_cat_protein uuid;
  v_item_rajma uuid;
  v_item_corn uuid;
  v_item_paneer uuid;
  v_item_fruit uuid;
  v_item_abc uuid;
  v_item_ashgourd uuid;
  v_item_kanji uuid;
  v_inv_rajma uuid;
  v_inv_paneer uuid;
  v_inv_corn uuid;
  v_inv_cucumber uuid;
  v_inv_tomato uuid;
  v_inv_apple uuid;
  v_inv_beetroot uuid;
  v_inv_carrot uuid;
  v_inv_ashgourd uuid;
  v_inv_urad uuid;
  v_inv_fruits uuid;
  v_inv_bowl_reg uuid;
  v_inv_bowl_lrg uuid;
  v_inv_bottle uuid;
  v_rec_id uuid;
begin
  -- 1. Kitchen (Madipakkam, Chennai)
  insert into public.kitchens (name, slug, address, locality, city, state, pincode, serviceable_pincodes, is_open, cutoff_hour)
  values (
    'Salads by Selva — Madipakkam',
    'madipakkam-main',
    'Madipakkam, Chennai, Tamil Nadu 600091',
    'Madipakkam',
    'Chennai',
    'Tamil Nadu',
    '600091',
    array['600091','600088','600042','600061','600117','600100','600043','600073'],
    true,
    18
  )
  on conflict (slug) do update set updated_at = now()
  returning id into v_kitchen_id;

  -- 2. Settings (GPay QR placeholder + Madipakkam details)
  insert into public.settings (
    kitchen_id, kitchen_name, kitchen_tagline, kitchen_address,
    upi_id, upi_name, upi_phone, qr_image_url,
    order_cutoff_hour, is_kitchen_open, minimum_order_amount,
    delivery_fee, free_delivery_above, gst_percentage,
    contact_email, contact_phone, whatsapp_number, instagram_url,
    serviceable_pincodes
  ) values (
    v_kitchen_id,
    'Salads by Selva',
    'Eat Well • Live Better',
    'Madipakkam, Chennai, Tamil Nadu 600091',
    'saladsbyselva@okaxis',
    'Selva Priya — Salads by Selva',
    'To be updated by owner',
    '',
    18, true, 99, 30, 399, 5.00,
    'sripathishwe04@gmail.com',
    '+91 99404 64150',
    '919940464150',
    'https://instagram.com/saladsbyselva',
    array['600091','600088','600042','600061','600117','600100','600043','600073']
  )
  on conflict (kitchen_id) do nothing;

  -- 3. Delivery Slots with capacity caps
  insert into public.delivery_slots (kitchen_id, slot_code, label, start_time, end_time, max_orders)
  values
    (v_kitchen_id, 'MORNING', 'Morning Fresh (7:30 AM – 9:30 AM)', '07:30', '09:30', 40),
    (v_kitchen_id, 'AFTERNOON', 'Midday Lunch (12:00 PM – 2:00 PM)', '12:00', '14:00', 35),
    (v_kitchen_id, 'EVENING', 'Evening Light (5:30 PM – 7:30 PM)', '17:30', '19:30', 25)
  on conflict (kitchen_id, slot_code) do nothing;

  -- 4. Inventory Categories
  insert into public.inventory_categories (name, description)
  values
    ('Vegetables', 'Fresh daily produce'),
    ('Fruits', 'Seasonal fresh fruits'),
    ('Proteins', 'Paneer, legumes, sprouts, grains'),
    ('Traditional Grains', 'Black urad, millets, seeds'),
    ('Liquids & Dressings', 'Cold-pressed oils, herbs, lemon'),
    ('Packaging', 'Eco-friendly salad bowls and juice bottles')
  on conflict (name) do nothing;

  -- 5. Menu Categories (aligned with live salad-by-selva.vercel.app)
  insert into public.menu_categories (kitchen_id, name, slug, tagline, description, icon, display_order)
  values (v_kitchen_id, 'Veg Salads', 'veg-salads', 'Crisp, seasoned, and filling', 'Wholesome, freshly tossed vegetable and protein salads made to order.', '🥗', 1)
  on conflict (slug) do update set tagline = excluded.tagline returning id into v_cat_veg;

  insert into public.menu_categories (kitchen_id, name, slug, tagline, description, icon, display_order)
  values (v_kitchen_id, 'Fruit Bowls', 'fruit-bowls', 'Seasonal fruit, cut fresh', 'Colourful bowls of hand-cut seasonal produce with zero added sugar.', '🍓', 2)
  on conflict (slug) do update set tagline = excluded.tagline returning id into v_cat_fruit;

  insert into public.menu_categories (kitchen_id, name, slug, tagline, description, icon, display_order)
  values (v_kitchen_id, 'Detox Drinks', 'detox-drinks', 'Cold-pressed & traditional', 'Freshly blended juices and nourishing traditional wellness drinks.', '🥤', 3)
  on conflict (slug) do update set tagline = excluded.tagline returning id into v_cat_detox;

  insert into public.menu_categories (kitchen_id, name, slug, tagline, description, icon, display_order)
  values (v_kitchen_id, 'Protein Bowls', 'protein-bowls', 'Hearty everyday nutrition', 'High-protein vegetarian bowls crafted for sustained energy.', '💪', 4)
  on conflict (slug) do update set tagline = excluded.tagline returning id into v_cat_protein;

  -- 6. Real Menu Items (with Regular & Optional Large pricing)
  insert into public.menu_items (
    kitchen_id, category_id, name, slug, tagline, description, image_url,
    regular_price, regular_serving_size, has_large_size, large_price, large_serving_size, large_recipe_multiplier,
    nutrition_info, tags, highlights
  ) values (
    v_kitchen_id, v_cat_veg, 'Rajma Salad', 'rajma-salad', 'Protein-packed & hearty',
    'Slow-cooked kidney beans tossed with crunchy onions, tomatoes, and a tangy lime dressing. A filling, protein-rich bowl that never feels heavy.',
    'https://salad-by-selva.vercel.app/offerings/rajma-salad.jpg',
    149, '300g', true, 219, '450g', 1.5,
    '{"calories":290,"protein":14,"carbs":42,"fats":5,"fiber":11}'::jsonb,
    array['Vegan','High-Protein','Gluten-Free','Bestseller'],
    array['High in plant protein','Rich in fibre','No refined oil']
  ) on conflict (slug) do update set regular_price = excluded.regular_price returning id into v_item_rajma;

  insert into public.menu_items (
    kitchen_id, category_id, name, slug, tagline, description, image_url,
    regular_price, regular_serving_size, has_large_size, large_price, large_serving_size, large_recipe_multiplier,
    nutrition_info, tags, highlights
  ) values (
    v_kitchen_id, v_cat_veg, 'Sweet Corn Cucumber Salad', 'sweet-corn-cucumber', 'Light & refreshing',
    'Sweet corn kernels and crisp cucumber with a hint of lemon and herbs — a cooling bowl built for warm Chennai afternoons.',
    'https://salad-by-selva.vercel.app/offerings/sweet-corn-cucumber.jpg',
    129, '280g', true, 189, '420g', 1.5,
    '{"calories":175,"protein":5,"carbs":30,"fats":4,"fiber":6}'::jsonb,
    array['Vegan','Low-Calorie','Gluten-Free'],
    array['Hydrating','Low calorie','Naturally sweet']
  ) on conflict (slug) do update set regular_price = excluded.regular_price returning id into v_item_corn;

  insert into public.menu_items (
    kitchen_id, category_id, name, slug, tagline, description, image_url,
    regular_price, regular_serving_size, has_large_size, large_price, large_serving_size, large_recipe_multiplier,
    nutrition_info, tags, highlights
  ) values (
    v_kitchen_id, v_cat_protein, 'Paneer Protein Bowl', 'paneer-protein-bowl', 'The everyday favourite',
    'Soft home-style paneer cubes with sautéed vegetables and a light seasoning — balanced, satisfying, and quietly indulgent.',
    'https://salad-by-selva.vercel.app/offerings/paneer-protein-bowl.jpg',
    189, '320g', true, 269, '480g', 1.5,
    '{"calories":380,"protein":22,"carbs":24,"fats":18,"fiber":6}'::jsonb,
    array['Vegetarian','High-Protein','Bestseller'],
    array['Good source of protein','Freshly prepared paneer','Balanced macros']
  ) on conflict (slug) do update set regular_price = excluded.regular_price returning id into v_item_paneer;

  insert into public.menu_items (
    kitchen_id, category_id, name, slug, tagline, description, image_url,
    regular_price, regular_serving_size, has_large_size, large_price, large_serving_size, large_recipe_multiplier,
    nutrition_info, tags, highlights
  ) values (
    v_kitchen_id, v_cat_fruit, 'Seasonal Fruit Bowl', 'fruit-bowl', 'Seasonal & vibrant',
    'A rotating mix of the season''s freshest fruit, cut and served the way it should be — simple, colourful, and honest.',
    'https://salad-by-selva.vercel.app/offerings/fruit-bowl.jpg',
    139, '300g', true, 199, '450g', 1.5,
    '{"calories":190,"protein":3,"carbs":44,"fats":1,"fiber":7}'::jsonb,
    array['Vegan','Gluten-Free','Bestseller'],
    array['Seasonal produce','No added sugar','Rich in natural fibre']
  ) on conflict (slug) do update set regular_price = excluded.regular_price returning id into v_item_fruit;

  insert into public.menu_items (
    kitchen_id, category_id, name, slug, tagline, description, image_url,
    regular_price, regular_serving_size, has_large_size, large_price, large_serving_size, large_recipe_multiplier,
    nutrition_info, tags, highlights
  ) values (
    v_kitchen_id, v_cat_detox, 'ABC Juice', 'abc-juice', 'Apple · Beetroot · Carrot',
    'A cold-pressed classic — three root-and-orchard staples blended fresh, with nothing added and nothing taken away.',
    'https://salad-by-selva.vercel.app/offerings/abc-juice.jpg',
    99, '250ml', true, 149, '400ml', 1.6,
    '{"calories":110,"protein":2,"carbs":25,"fats":0,"fiber":4}'::jsonb,
    array['Vegan','Detox','Gluten-Free','Bestseller'],
    array['Cold-pressed fresh','No preservatives','Naturally vibrant']
  ) on conflict (slug) do update set regular_price = excluded.regular_price returning id into v_item_abc;

  insert into public.menu_items (
    kitchen_id, category_id, name, slug, tagline, description, image_url,
    regular_price, regular_serving_size, has_large_size, large_price, large_serving_size, large_recipe_multiplier,
    nutrition_info, tags, highlights
  ) values (
    v_kitchen_id, v_cat_detox, 'Ash Gourd Juice', 'ash-gourd-juice', 'A quiet morning ritual',
    'Traditionally prepared ash gourd juice, light and cooling — the kind of drink that asks for nothing but a quiet morning.',
    'https://salad-by-selva.vercel.app/offerings/ash-gourd-juice%20(2).jpg',
    79, '250ml', false, null, null, 1.0,
    '{"calories":45,"protein":1,"carbs":10,"fats":0,"fiber":2}'::jsonb,
    array['Vegan','Detox','Low-Calorie'],
    array['Traditional recipe','Low calorie','Gently prepared']
  ) on conflict (slug) do update set regular_price = excluded.regular_price returning id into v_item_ashgourd;

  insert into public.menu_items (
    kitchen_id, category_id, name, slug, tagline, description, image_url,
    regular_price, regular_serving_size, has_large_size, large_price, large_serving_size, large_recipe_multiplier,
    nutrition_info, tags, highlights
  ) values (
    v_kitchen_id, v_cat_detox, 'Karuppu Ulundhu Kanji', 'karuppu-ulundhu-kanji', 'Rooted in tradition',
    'A wholesome black urad porridge made the traditional way — nourishing, grounding, and full of home-kitchen care.',
    'https://salad-by-selva.vercel.app/offerings/salad-bowls-hero.jpg',
    119, '300ml', true, 169, '450ml', 1.5,
    '{"calories":210,"protein":9,"carbs":34,"fats":4,"fiber":6}'::jsonb,
    array['Vegetarian','Traditional','High-Protein'],
    array['Bone-strengthening black urad','Traditional Tamil recipe','Warm & comforting']
  ) on conflict (slug) do update set regular_price = excluded.regular_price returning id into v_item_kanji;

  -- 7. Inventory Items (Madipakkam Kitchen Stock)
  insert into public.inventory (kitchen_id, item_name, category, quantity, unit, cost_per_unit, supplier, min_stock_level, expiry_date)
  values (v_kitchen_id, 'Rajma (Kidney Beans)', 'Proteins', 12, 'kg', 165, 'Madipakkam Agro', 3, current_date + 90)
  on conflict (kitchen_id, item_name) do update set quantity = excluded.quantity returning id into v_inv_rajma;

  insert into public.inventory (kitchen_id, item_name, category, quantity, unit, cost_per_unit, supplier, min_stock_level, expiry_date)
  values (v_kitchen_id, 'Fresh Paneer', 'Proteins', 6, 'kg', 340, 'Dairy Fresh Chennai', 2, current_date + 3)
  on conflict (kitchen_id, item_name) do update set quantity = excluded.quantity returning id into v_inv_paneer;

  insert into public.inventory (kitchen_id, item_name, category, quantity, unit, cost_per_unit, supplier, min_stock_level, expiry_date)
  values (v_kitchen_id, 'Sweet Corn', 'Vegetables', 8, 'kg', 90, 'Koyambedu Fresh', 2, current_date + 4)
  on conflict (kitchen_id, item_name) do update set quantity = excluded.quantity returning id into v_inv_corn;

  insert into public.inventory (kitchen_id, item_name, category, quantity, unit, cost_per_unit, supplier, min_stock_level, expiry_date)
  values (v_kitchen_id, 'Cucumber', 'Vegetables', 10, 'kg', 45, 'Koyambedu Fresh', 3, current_date + 4)
  on conflict (kitchen_id, item_name) do update set quantity = excluded.quantity returning id into v_inv_cucumber;

  insert into public.inventory (kitchen_id, item_name, category, quantity, unit, cost_per_unit, supplier, min_stock_level, expiry_date)
  values (v_kitchen_id, 'Tomatoes', 'Vegetables', 9, 'kg', 50, 'Koyambedu Fresh', 3, current_date + 3)
  on conflict (kitchen_id, item_name) do update set quantity = excluded.quantity returning id into v_inv_tomato;

  insert into public.inventory (kitchen_id, item_name, category, quantity, unit, cost_per_unit, supplier, min_stock_level, expiry_date)
  values (v_kitchen_id, 'Fresh Apples', 'Fruits', 8, 'kg', 180, 'Fruit Basket TN', 2, current_date + 7)
  on conflict (kitchen_id, item_name) do update set quantity = excluded.quantity returning id into v_inv_apple;

  insert into public.inventory (kitchen_id, item_name, category, quantity, unit, cost_per_unit, supplier, min_stock_level, expiry_date)
  values (v_kitchen_id, 'Beetroot', 'Vegetables', 7, 'kg', 60, 'Koyambedu Fresh', 2, current_date + 6)
  on conflict (kitchen_id, item_name) do update set quantity = excluded.quantity returning id into v_inv_beetroot;

  insert into public.inventory (kitchen_id, item_name, category, quantity, unit, cost_per_unit, supplier, min_stock_level, expiry_date)
  values (v_kitchen_id, 'Carrots', 'Vegetables', 7, 'kg', 70, 'Koyambedu Fresh', 2, current_date + 6)
  on conflict (kitchen_id, item_name) do update set quantity = excluded.quantity returning id into v_inv_carrot;

  insert into public.inventory (kitchen_id, item_name, category, quantity, unit, cost_per_unit, supplier, min_stock_level, expiry_date)
  values (v_kitchen_id, 'Ash Gourd', 'Vegetables', 10, 'kg', 40, 'Koyambedu Fresh', 3, current_date + 10)
  on conflict (kitchen_id, item_name) do update set quantity = excluded.quantity returning id into v_inv_ashgourd;

  insert into public.inventory (kitchen_id, item_name, category, quantity, unit, cost_per_unit, supplier, min_stock_level, expiry_date)
  values (v_kitchen_id, 'Karuppu Ulundhu (Black Urad)', 'Traditional Grains', 10, 'kg', 175, 'Madipakkam Agro', 2, current_date + 120)
  on conflict (kitchen_id, item_name) do update set quantity = excluded.quantity returning id into v_inv_urad;

  insert into public.inventory (kitchen_id, item_name, category, quantity, unit, cost_per_unit, supplier, min_stock_level, expiry_date)
  values (v_kitchen_id, 'Seasonal Mixed Fruits', 'Fruits', 12, 'kg', 160, 'Fruit Basket TN', 4, current_date + 2)
  on conflict (kitchen_id, item_name) do update set quantity = excluded.quantity returning id into v_inv_fruits;

  insert into public.inventory (kitchen_id, item_name, category, quantity, unit, cost_per_unit, supplier, min_stock_level)
  values (v_kitchen_id, 'Eco Salad Bowl — Regular (500ml)', 'Packaging', 250, 'pcs', 9, 'EcoPack Chennai', 50)
  on conflict (kitchen_id, item_name) do update set quantity = excluded.quantity returning id into v_inv_bowl_reg;

  insert into public.inventory (kitchen_id, item_name, category, quantity, unit, cost_per_unit, supplier, min_stock_level)
  values (v_kitchen_id, 'Eco Salad Bowl — Large (750ml)', 'Packaging', 180, 'pcs', 13, 'EcoPack Chennai', 40)
  on conflict (kitchen_id, item_name) do update set quantity = excluded.quantity returning id into v_inv_bowl_lrg;

  insert into public.inventory (kitchen_id, item_name, category, quantity, unit, cost_per_unit, supplier, min_stock_level)
  values (v_kitchen_id, 'Glass/PET Juice Bottle (300ml)', 'Packaging', 200, 'pcs', 11, 'EcoPack Chennai', 40)
  on conflict (kitchen_id, item_name) do update set quantity = excluded.quantity returning id into v_inv_bottle;

  -- 8. Recipes linked strictly by inventory_id
  insert into public.recipes (menu_item_id, instructions) values (v_item_rajma, 'Soak & slow-cook rajma, toss with diced cucumber, tomato, lime and herbs.')
  on conflict (menu_item_id) do update set instructions = excluded.instructions returning id into v_rec_id;
  insert into public.recipe_ingredients (recipe_id, inventory_id, quantity_regular, quantity_large, unit) values
    (v_rec_id, v_inv_rajma, 0.120, 0.180, 'kg'),
    (v_rec_id, v_inv_tomato, 0.060, 0.090, 'kg'),
    (v_rec_id, v_inv_cucumber, 0.060, 0.090, 'kg'),
    (v_rec_id, v_inv_bowl_reg, 1, 1, 'pcs')
  on conflict (recipe_id, inventory_id) do nothing;

  insert into public.recipes (menu_item_id, instructions) values (v_item_paneer, 'Lightly sauté fresh paneer with crisp vegetables and home seasoning.')
  on conflict (menu_item_id) do update set instructions = excluded.instructions returning id into v_rec_id;
  insert into public.recipe_ingredients (recipe_id, inventory_id, quantity_regular, quantity_large, unit) values
    (v_rec_id, v_inv_paneer, 0.120, 0.180, 'kg'),
    (v_rec_id, v_inv_cucumber, 0.080, 0.120, 'kg'),
    (v_rec_id, v_inv_tomato, 0.060, 0.090, 'kg'),
    (v_rec_id, v_inv_bowl_reg, 1, 1, 'pcs')
  on conflict (recipe_id, inventory_id) do nothing;

  insert into public.recipes (menu_item_id, instructions) values (v_item_abc, 'Cold-press fresh apple, beetroot, and carrot immediately before dispatch.')
  on conflict (menu_item_id) do update set instructions = excluded.instructions returning id into v_rec_id;
  insert into public.recipe_ingredients (recipe_id, inventory_id, quantity_regular, quantity_large, unit) values
    (v_rec_id, v_inv_apple, 0.100, 0.160, 'kg'),
    (v_rec_id, v_inv_beetroot, 0.080, 0.130, 'kg'),
    (v_rec_id, v_inv_carrot, 0.080, 0.130, 'kg'),
    (v_rec_id, v_inv_bottle, 1, 1, 'pcs')
  on conflict (recipe_id, inventory_id) do nothing;

  -- 9. Starter Promo Coupons
  insert into public.coupons (code, description, discount_type, discount_value, min_order_amount, max_discount_amount, usage_limit, is_active)
  values
    ('FRESH10', '10% off on orders above ₹199', 'PERCENTAGE', 10, 199, 100, 500, true),
    ('MADIPAKKAM50', 'Flat ₹50 off for Madipakkam neighbours on orders above ₹299', 'FLAT', 50, 299, 50, 200, true)
  on conflict (code) do nothing;
end $$;
