const test = require('node:test');
const assert = require('node:assert/strict');
const {
  calculateSubscriptionQuote,
  calculateSkipProration,
  calculateResumeExtension,
  calculateCancellationProration,
} = require('../src/services/prorationService');

test('calculateSubscriptionQuote computes Weekly plan deliveries, 5% discount, and per-delivery value', () => {
  // 2026-12-21 is Monday (1). Schedule Mon(1), Wed(3), Fri(5) -> 3 deliveries in 7-day window.
  const quote = calculateSubscriptionQuote({
    planType: 'WEEKLY',
    startDate: '2026-12-21',
    schedule: [
      { dayOfWeek: 1, menuItemId: 'm1', unitPrice: 200, quantity: 1 },
      { dayOfWeek: 3, menuItemId: 'm2', unitPrice: 200, quantity: 1 },
      { dayOfWeek: 5, menuItemId: 'm3', unitPrice: 200, quantity: 1 },
    ],
  });

  assert.equal(quote.totalDeliveries, 3);
  assert.equal(quote.grossAmount, 600);
  assert.equal(quote.planDiscount, 30); // 5%
  assert.equal(quote.billingAmount, 570);
  assert.equal(quote.perDeliveryValue, 190);
  assert.equal(quote.endDate, '2026-12-27');
  assert.equal(quote.nextRenewalDate, '2026-12-28');
});

test('calculateSkipProration enforces 6 PM cutoff and credits per-delivery value on valid skip', () => {
  const sub = {
    schedule: [{ dayOfWeek: 3, menuItemId: 'm1', unitPrice: 200, quantity: 1 }], // Wednesday
    per_delivery_value: 190,
    credit_balance: 50,
    skipped_dates: [],
  };

  // Now = Tuesday Dec 22 at 19:00 (after 6 PM cutoff) -> skipping Wednesday Dec 23 must fail
  assert.throws(
    () => calculateSkipProration(sub, '2026-12-23', 18, new Date('2026-12-22T19:00:00')),
    /cutoff/i
  );

  // Now = Tuesday Dec 22 at 14:00 (before 6 PM cutoff) -> skipping Wednesday Dec 23 succeeds
  const res = calculateSkipProration(sub, '2026-12-23', 18, new Date('2026-12-22T14:00:00'));
  assert.equal(res.skippedDate, '2026-12-23');
  assert.equal(res.creditAdded, 190);
  assert.equal(res.newCreditBalance, 240);
});

test('calculateResumeExtension extends end_date by paused days so customer never loses deliveries', () => {
  const sub = {
    status: 'PAUSED',
    paused_at: '2026-12-20T09:00:00Z',
    end_date: '2026-12-27',
  };
  const ext = calculateResumeExtension(sub, new Date('2026-12-23T09:00:00Z'));
  assert.equal(ext.pausedDays, 3);
  assert.equal(ext.newEndDate, '2026-12-30');
  assert.equal(ext.newNextRenewalDate, '2026-12-31');
});

test('calculateCancellationProration refunds remaining future deliveries + existing skip credit', () => {
  const sub = {
    end_date: '2026-12-27',
    per_delivery_value: 190,
    credit_balance: 190,
    skipped_dates: ['2026-12-25'],
    schedule: [
      { dayOfWeek: 1, menuItemId: 'm1', unitPrice: 200, quantity: 1 },
      { dayOfWeek: 3, menuItemId: 'm2', unitPrice: 200, quantity: 1 },
      { dayOfWeek: 5, menuItemId: 'm3', unitPrice: 200, quantity: 1 },
    ],
  };
  // Cancel on Tue Dec 22 -> remaining between Dec 23..Dec 27: Wed Dec 23 (counted), Fri Dec 25 (already skipped) = 1 delivery
  const cancel = calculateCancellationProration(sub, '2026-12-22');
  assert.equal(cancel.remainingDeliveries, 1);
  assert.equal(cancel.proratedUnusedValue, 190);
  assert.equal(cancel.existingCreditBalance, 190);
  assert.equal(cancel.totalRefundableCredit, 380);
});
