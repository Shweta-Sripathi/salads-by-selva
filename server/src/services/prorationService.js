/**
 * Subscription Billing & Proration Engine
 * Supports WEEKLY (7d), MONTHLY (30d), FAMILY (30d w/ 8% multi-serving discount), TEAM (30d w/ 12% bulk discount).
 * Handles skip-day credit calculation, pause/resume extension, and cancellation proration cleanly.
 */

const PLAN_CONFIG = {
  WEEKLY: { durationDays: 7, discountPct: 5, label: 'Weekly Fresh Plan' },
  MONTHLY: { durationDays: 30, discountPct: 12, label: 'Monthly Lifestyle Plan' },
  FAMILY: { durationDays: 30, discountPct: 15, label: 'Family Wellness Plan' },
  TEAM: { durationDays: 30, discountPct: 18, label: 'Office / Team Plan' },
};

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function toISODate(d) {
  const dt = new Date(d);
  return dt.toISOString().split('T')[0];
}

function addDays(date, days) {
  const dt = new Date(date);
  dt.setDate(dt.getDate() + days);
  return dt;
}

/**
 * Enumerate every scheduled delivery date within [startDate, endDate] matching schedule[].dayOfWeek.
 */
function countScheduledDeliveries(startDate, endDate, schedule = [], skippedDates = []) {
  const skipSet = new Set((skippedDates || []).map((d) => toISODate(d)));
  const dayMap = new Map();
  for (const entry of schedule) {
    const d = Number(entry.dayOfWeek);
    const list = dayMap.get(d) || [];
    list.push(entry);
    dayMap.set(d, list);
  }

  const deliveries = [];
  const cursor = new Date(`${toISODate(startDate)}T00:00:00Z`);
  const end = new Date(`${toISODate(endDate)}T00:00:00Z`);

  while (cursor <= end) {
    const iso = toISODate(cursor);
    const dow = cursor.getUTCDay();
    if (dayMap.has(dow) && !skipSet.has(iso)) {
      const items = dayMap.get(dow);
      const dayValue = round2(
        items.reduce((sum, i) => sum + Number(i.unitPrice || 0) * Number(i.quantity || 1), 0)
      );
      deliveries.push({ date: iso, dayOfWeek: dow, items, value: dayValue });
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return deliveries;
}

/**
 * Calculate initial subscription pricing for a plan and weekly schedule.
 */
function calculateSubscriptionQuote({ planType = 'WEEKLY', schedule = [], startDate = new Date() }) {
  const cfg = PLAN_CONFIG[planType] || PLAN_CONFIG.WEEKLY;
  const start = new Date(`${toISODate(startDate)}T00:00:00Z`);
  const end = addDays(start, cfg.durationDays - 1);

  const deliveries = countScheduledDeliveries(start, end, schedule);
  if (deliveries.length === 0) {
    throw Object.assign(new Error('Schedule must include at least one delivery day in the plan period.'), {
      statusCode: 400,
    });
  }

  const grossAmount = round2(deliveries.reduce((sum, d) => sum + d.value, 0));
  const planDiscount = round2((grossAmount * cfg.discountPct) / 100);
  const billingAmount = round2(grossAmount - planDiscount);
  const perDeliveryValue = round2(billingAmount / deliveries.length);

  return {
    planType,
    planLabel: cfg.label,
    durationDays: cfg.durationDays,
    discountPct: cfg.discountPct,
    startDate: toISODate(start),
    endDate: toISODate(end),
    nextRenewalDate: toISODate(addDays(end, 1)),
    totalDeliveries: deliveries.length,
    grossAmount,
    planDiscount,
    billingAmount,
    perDeliveryValue,
  };
}

/**
 * Calculate proration credit for skipping a single scheduled delivery date.
 */
function calculateSkipProration(subscription, skipDateStr, cutoffHour = 18, now = new Date()) {
  const isoSkip = toISODate(skipDateStr);
  const existingSkips = (subscription.skipped_dates || []).map(toISODate);
  if (existingSkips.includes(isoSkip)) {
    throw Object.assign(new Error(`Date ${isoSkip} is already skipped.`), { statusCode: 400 });
  }

  const target = new Date(`${isoSkip}T00:00:00`);
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const tomorrow = addDays(today, 1);

  if (target <= today) {
    throw Object.assign(new Error('Cannot skip today or past deliveries.'), { statusCode: 400 });
  }
  if (target.getTime() === tomorrow.getTime() && now.getHours() >= cutoffHour) {
    throw Object.assign(new Error(`Skip cutoff (${cutoffHour}:00) for tomorrow has passed.`), { statusCode: 400 });
  }

  const dow = new Date(`${isoSkip}T00:00:00Z`).getUTCDay();
  const hasScheduledItem = (subscription.schedule || []).some((s) => Number(s.dayOfWeek) === dow);
  if (!hasScheduledItem) {
    throw Object.assign(new Error('No delivery is scheduled for that day of the week.'), { statusCode: 400 });
  }

  const creditAdded = round2(Number(subscription.per_delivery_value || 0));
  const newCreditBalance = round2(Number(subscription.credit_balance || 0) + creditAdded);

  return {
    skippedDate: isoSkip,
    creditAdded,
    newCreditBalance,
  };
}

/**
 * Calculate resume extension when a paused subscription resumes:
 * counts paused days, extends end_date & next_renewal_date so customer never loses paid deliveries.
 */
function calculateResumeExtension(subscription, resumeAt = new Date()) {
  if (subscription.status !== 'PAUSED' || !subscription.paused_at) {
    throw Object.assign(new Error('Subscription is not currently paused.'), { statusCode: 400 });
  }

  const pausedStart = new Date(subscription.paused_at);
  const msDiff = Math.max(0, new Date(resumeAt).getTime() - pausedStart.getTime());
  const pausedDays = Math.max(1, Math.ceil(msDiff / (1000 * 60 * 60 * 24)));

  const newEndDate = toISODate(addDays(new Date(`${toISODate(subscription.end_date)}T00:00:00Z`), pausedDays));
  const newNextRenewal = toISODate(addDays(new Date(`${newEndDate}T00:00:00Z`), 1));

  return {
    pausedDays,
    previousEndDate: toISODate(subscription.end_date),
    newEndDate,
    newNextRenewalDate: newNextRenewal,
  };
}

/**
 * Calculate prorated refund/credit for remaining future deliveries upon cancellation.
 */
function calculateCancellationProration(subscription, cancelDate = new Date()) {
  const fromDate = addDays(new Date(`${toISODate(cancelDate)}T00:00:00Z`), 1);
  const endDate = new Date(`${toISODate(subscription.end_date)}T00:00:00Z`);

  if (fromDate > endDate) {
    return {
      remainingDeliveries: 0,
      proratedUnusedValue: 0,
      existingCreditBalance: round2(Number(subscription.credit_balance || 0)),
      totalRefundableCredit: round2(Number(subscription.credit_balance || 0)),
    };
  }

  const remaining = countScheduledDeliveries(
    fromDate,
    endDate,
    subscription.schedule || [],
    subscription.skipped_dates || []
  );
  const proratedUnusedValue = round2(remaining.length * Number(subscription.per_delivery_value || 0));
  const existingCreditBalance = round2(Number(subscription.credit_balance || 0));

  return {
    remainingDeliveries: remaining.length,
    proratedUnusedValue,
    existingCreditBalance,
    totalRefundableCredit: round2(proratedUnusedValue + existingCreditBalance),
  };
}

module.exports = {
  PLAN_CONFIG,
  countScheduledDeliveries,
  calculateSubscriptionQuote,
  calculateSkipProration,
  calculateResumeExtension,
  calculateCancellationProration,
};
