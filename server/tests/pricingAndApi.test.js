const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const {
  resolveItemPrice,
  calculateOrderTotals,
  checkDeliveryDateCutoff,
  isPincodeServiceable,
} = require('../src/services/pricingService');

process.env.NODE_ENV = 'test';
process.env.ENABLE_CRON = 'false';
const app = require('../src/index');

test('resolveItemPrice supports Regular only and Both Regular + Large sizes accurately', () => {
  const dualItem = {
    name: 'Rajma Salad',
    regular_price: 149,
    regular_serving_size: '300g',
    has_large_size: true,
    large_price: 219,
    large_serving_size: '450g',
  };
  assert.deepEqual(resolveItemPrice(dualItem, 'REGULAR'), { size: 'REGULAR', unitPrice: 149, servingSize: '300g' });
  assert.deepEqual(resolveItemPrice(dualItem, 'LARGE'), { size: 'LARGE', unitPrice: 219, servingSize: '450g' });

  const regularOnly = {
    name: 'Ash Gourd Juice',
    regular_price: 79,
    regular_serving_size: '250ml',
    has_large_size: false,
    large_price: null,
  };
  assert.equal(resolveItemPrice(regularOnly, 'REGULAR').unitPrice, 79);
  assert.throws(() => resolveItemPrice(regularOnly, 'LARGE'), /Large size is not available/i);
});

test('calculateOrderTotals enforces coupon cap, free delivery threshold, and 5% GST', () => {
  const settings = { minimum_order_amount: 99, delivery_fee: 30, free_delivery_above: 399, gst_percentage: 5 };
  const coupon = {
    id: 'c1',
    code: 'FRESH10',
    discount_type: 'PERCENTAGE',
    discount_value: 10,
    min_order_amount: 199,
    max_discount_amount: 50,
    is_active: true,
    used_count: 2,
    usage_limit: 100,
  };

  const totals = calculateOrderTotals({
    lineItems: [
      { unitPrice: 219, quantity: 2 }, // 438
    ],
    settings,
    coupon,
  });

  assert.equal(totals.subtotal, 438);
  assert.equal(totals.discountAmount, 43.8); // 10% of 438
  // Discounted subtotal = 394.20 (< 399, so deliveryFee = 30)
  assert.equal(totals.deliveryFee, 30);
  // 5% GST on 394.20 = 19.71
  assert.equal(totals.gstAmount, 19.71);
  assert.equal(totals.totalAmount, 443.91);
});

test('checkDeliveryDateCutoff & isPincodeServiceable validate Madipakkam rules', () => {
  const beforeCutoff = checkDeliveryDateCutoff('2026-12-23', 18, new Date('2026-12-22T17:30:00'));
  assert.equal(beforeCutoff.allowed, true);

  const afterCutoff = checkDeliveryDateCutoff('2026-12-23', 18, new Date('2026-12-22T18:05:00'));
  assert.equal(afterCutoff.allowed, false);

  assert.equal(isPincodeServiceable('600091', ['600091', '600088']), true);
  assert.equal(isPincodeServiceable('600001', ['600091', '600088']), false);
});

test('API integration: GET /api/health returns 200 and protected routes reject unauthenticated requests', async () => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();

  try {
    const healthRes = await fetch(`http://127.0.0.1:${port}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.success, true);
    assert.match(healthJson.kitchen, /Madipakkam/i);

    const unauthRes = await fetch(`http://127.0.0.1:${port}/api/orders/my`);
    assert.equal(unauthRes.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
