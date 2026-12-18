const test = require('node:test');
const assert = require('node:assert/strict');
const { computeIngredientDeductions, evaluateStockAvailability } = require('../src/services/inventoryService');

test('computeIngredientDeductions scales REGULAR and LARGE sizes accurately and aggregates shared ingredients', () => {
  const recipes = new Map([
    [
      'item-rajma',
      [
        { inventory_id: 'inv-rajma', quantity_regular: 0.12, quantity_large: 0.18, unit: 'kg' },
        { inventory_id: 'inv-tomato', quantity_regular: 0.06, quantity_large: null, unit: 'kg' }, // falls back to multiplier 1.5
      ],
    ],
    [
      'item-paneer',
      [
        { inventory_id: 'inv-paneer', quantity_regular: 0.12, quantity_large: 0.18, unit: 'kg' },
        { inventory_id: 'inv-tomato', quantity_regular: 0.05, quantity_large: 0.08, unit: 'kg' },
      ],
    ],
  ]);

  const orderItems = [
    { menuItemId: 'item-rajma', size: 'REGULAR', quantity: 2, largeRecipeMultiplier: 1.5 },
    { menuItemId: 'item-rajma', size: 'LARGE', quantity: 1, largeRecipeMultiplier: 1.5 },
    { menuItemId: 'item-paneer', size: 'LARGE', quantity: 2, largeRecipeMultiplier: 1.5 },
  ];

  const deductions = computeIngredientDeductions(orderItems, recipes);
  const byId = Object.fromEntries(deductions.map((d) => [d.inventory_id, d.quantity]));

  // Rajma: 2 * 0.12 + 1 * 0.18 = 0.42
  assert.equal(byId['inv-rajma'], 0.42);
  // Paneer: 2 * 0.18 = 0.36
  assert.equal(byId['inv-paneer'], 0.36);
  // Tomato: Rajma Regular (2 * 0.06 = 0.12) + Rajma Large (1 * 0.06 * 1.5 = 0.09) + Paneer Large (2 * 0.08 = 0.16) = 0.37
  assert.equal(byId['inv-tomato'], 0.37);

  // Deterministic ordering prevents Postgres FOR UPDATE deadlocks
  assert.deepEqual(
    deductions.map((d) => d.inventory_id),
    ['inv-paneer', 'inv-rajma', 'inv-tomato']
  );
});

test('evaluateStockAvailability blocks overselling and flags low-stock alerts accurately', () => {
  const inventoryMap = new Map([
    ['inv-paneer', { id: 'inv-paneer', item_name: 'Fresh Paneer', quantity: 2.2, min_stock_level: 2.0, unit: 'kg' }],
    ['inv-rajma', { id: 'inv-rajma', item_name: 'Rajma', quantity: 0.5, min_stock_level: 1.0, unit: 'kg' }],
  ]);

  // Case 1: Sufficient stock, drops below min_stock_level -> low-stock alert triggered
  const okCheck = evaluateStockAvailability(
    [{ inventory_id: 'inv-paneer', quantity: 0.5 }],
    inventoryMap
  );
  assert.equal(okCheck.ok, true);
  assert.equal(okCheck.lowStockAlerts.length, 1);
  assert.equal(okCheck.lowStockAlerts[0].remaining, 1.7);

  // Case 2: Insufficient stock -> blocked cleanly
  const failCheck = evaluateStockAvailability(
    [{ inventory_id: 'inv-rajma', quantity: 1.2 }],
    inventoryMap
  );
  assert.equal(failCheck.ok, false);
  assert.equal(failCheck.insufficient.length, 1);
  assert.equal(failCheck.insufficient[0].item_name, 'Rajma');
});
