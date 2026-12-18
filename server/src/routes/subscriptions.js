const express = require('express');
const { z } = require('zod');
const { requireSupabase, getDefaultKitchenId } = require('../config/supabase');
const { protect, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { resolveItemPrice } = require('../services/pricingService');
const {
  calculateSubscriptionQuote,
  calculateSkipProration,
  calculateResumeExtension,
  calculateCancellationProration,
} = require('../services/prorationService');
const { createInAppNotification } = require('../services/notificationService');

const router = express.Router();

const createSubSchema = z.object({
  planType: z.enum(['WEEKLY', 'MONTHLY', 'FAMILY', 'TEAM']).default('WEEKLY'),
  schedule: z
    .array(
      z.object({
        dayOfWeek: z.coerce.number().int().min(0).max(6),
        menuItemId: z.string().uuid(),
        size: z.enum(['REGULAR', 'LARGE']).default('REGULAR'),
        quantity: z.coerce.number().int().min(1).max(20).default(1),
      })
    )
    .min(1, 'Pick at least one day and menu item for your plan'),
  deliveryAddress: z.object({
    street: z.string().min(3),
    locality: z.string().optional().default('Madipakkam'),
    city: z.string().default('Chennai'),
    state: z.string().default('Tamil Nadu'),
    postalCode: z.string().regex(/^\d{6}$/),
    landmark: z.string().optional().default(''),
  }),
  deliverySlot: z.string().default('MORNING'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().max(400).optional().default(''),
});

async function enrichSchedule(db, schedule) {
  const ids = Array.from(new Set(schedule.map((s) => s.menuItemId)));
  const { data: items, error } = await db.from('menu_items').select('*').in('id', ids);
  if (error) throw error;
  const map = new Map((items || []).map((i) => [i.id, i]));

  return schedule.map((entry) => {
    const dbItem = map.get(entry.menuItemId);
    if (!dbItem) throw Object.assign(new Error('Selected menu item not found.'), { statusCode: 400 });
    const { size, unitPrice, servingSize } = resolveItemPrice(dbItem, entry.size);
    return {
      dayOfWeek: entry.dayOfWeek,
      menuItemId: dbItem.id,
      itemName: dbItem.name,
      size,
      servingSize,
      quantity: entry.quantity,
      unitPrice,
    };
  });
}

// POST /api/subscriptions/quote — preview authoritative plan billing & discount
router.post('/quote', protect, async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { planType = 'WEEKLY', schedule = [], startDate } = req.body;
    const enriched = await enrichSchedule(db, schedule);
    const quote = calculateSubscriptionQuote({ planType, schedule: enriched, startDate: startDate || new Date() });
    res.json({ success: true, data: { ...quote, schedule: enriched } });
  } catch (err) {
    next(err);
  }
});

// POST /api/subscriptions — create subscription with authoritative pricing
router.post('/', protect, validate(createSubSchema), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const kitchenId = await getDefaultKitchenId();
    const { planType, schedule, deliveryAddress, deliverySlot, startDate, notes } = req.body;

    const enriched = await enrichSchedule(db, schedule);
    const quote = calculateSubscriptionQuote({ planType, schedule: enriched, startDate });

    const { data, error } = await db
      .from('subscriptions')
      .insert({
        customer_id: req.user.id,
        kitchen_id: kitchenId,
        plan_type: planType,
        schedule: enriched,
        delivery_address: deliveryAddress,
        delivery_slot_code: deliverySlot,
        start_date: quote.startDate,
        end_date: quote.endDate,
        next_renewal_date: quote.nextRenewalDate,
        status: 'ACTIVE',
        billing_amount: quote.billingAmount,
        per_delivery_value: quote.perDeliveryValue,
        credit_balance: 0,
        notes,
      })
      .select('*')
      .single();

    if (error) return next(error);

    await createInAppNotification({
      targetRole: 'CHEF',
      title: `New ${planType} Subscriber`,
      message: `${req.user.name} subscribed to ${quote.planLabel} (${quote.totalDeliveries} deliveries, ₹${quote.billingAmount}).`,
      metadata: { subscriptionId: data.id },
    });

    res.status(201).json({ success: true, data, quote });
  } catch (err) {
    next(err);
  }
});

// GET /api/subscriptions/my
router.get('/my', protect, async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { data, error } = await db
      .from('subscriptions')
      .select('*')
      .eq('customer_id', req.user.id)
      .order('created_at', { ascending: false });
    if (error) return next(error);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// GET /api/subscriptions — Chef/Admin list all subscribers
router.get('/', protect, authorize('CHEF', 'ADMIN'), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { status } = req.query;
    let query = db
      .from('subscriptions')
      .select('*, customer:profiles!subscriptions_customer_id_fkey(id, name, email, phone)')
      .order('created_at', { ascending: false });
    if (status) query = query.eq('status', status);

    const { data, error } = await query;
    if (error) return next(error);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// Helper: verify ownership (Customer can only manage own subscription; Chef/Admin can manage any)
async function getOwnedSubscription(db, id, user) {
  const { data: sub, error } = await db.from('subscriptions').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!sub) throw Object.assign(new Error('Subscription not found'), { statusCode: 404 });
  if (user.role === 'CUSTOMER' && sub.customer_id !== user.id) {
    throw Object.assign(new Error('Not authorized to modify this subscription'), { statusCode: 403 });
  }
  return sub;
}

// PUT /api/subscriptions/:id/pause
router.put('/:id/pause', protect, async (req, res, next) => {
  try {
    const db = requireSupabase();
    const sub = await getOwnedSubscription(db, req.params.id, req.user);
    if (sub.status !== 'ACTIVE') {
      return res.status(400).json({ success: false, message: 'Only active subscriptions can be paused.' });
    }

    const pausedAt = new Date().toISOString();
    const { data, error } = await db
      .from('subscriptions')
      .update({ status: 'PAUSED', paused_at: pausedAt })
      .eq('id', sub.id)
      .select('*')
      .single();
    if (error) return next(error);
    res.json({ success: true, data, message: 'Subscription paused. Your unused days will extend your plan when you resume!' });
  } catch (err) {
    next(err);
  }
});

// PUT /api/subscriptions/:id/resume — automatically extends end_date by paused duration!
router.put('/:id/resume', protect, async (req, res, next) => {
  try {
    const db = requireSupabase();
    const sub = await getOwnedSubscription(db, req.params.id, req.user);
    const ext = calculateResumeExtension(sub, new Date());

    const nextPauseHistory = [
      ...(Array.isArray(sub.pause_history) ? sub.pause_history : []),
      { pausedAt: sub.paused_at, resumedAt: new Date().toISOString(), extendedDays: ext.pausedDays },
    ];

    const { data, error } = await db
      .from('subscriptions')
      .update({
        status: 'ACTIVE',
        resumed_at: new Date().toISOString(),
        end_date: ext.newEndDate,
        next_renewal_date: ext.newNextRenewalDate,
        pause_history: nextPauseHistory,
      })
      .eq('id', sub.id)
      .select('*')
      .single();
    if (error) return next(error);

    res.json({
      success: true,
      data,
      proration: ext,
      message: `Subscription resumed! Plan extended by ${ext.pausedDays} day(s) until ${ext.newEndDate}.`,
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/subscriptions/:id/skip — enforces ownership + 6 PM cutoff + adds per-delivery proration credit!
router.put(
  '/:id/skip',
  protect,
  validate(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format') })),
  async (req, res, next) => {
    try {
      const db = requireSupabase();
      const sub = await getOwnedSubscription(db, req.params.id, req.user);
      const { data: settings } = await db.from('settings').select('order_cutoff_hour').limit(1).maybeSingle();

      const proration = calculateSkipProration(sub, req.body.date, settings?.order_cutoff_hour ?? 18);
      const updatedSkips = [...(sub.skipped_dates || []), proration.skippedDate];

      const { data, error } = await db
        .from('subscriptions')
        .update({
          skipped_dates: updatedSkips,
          credit_balance: proration.newCreditBalance,
        })
        .eq('id', sub.id)
        .select('*')
        .single();
      if (error) return next(error);

      res.json({
        success: true,
        data,
        proration,
        message: `Skipped ${proration.skippedDate}. ₹${proration.creditAdded} credit added (Balance: ₹${proration.newCreditBalance}).`,
      });
    } catch (err) {
      next(err);
    }
  }
);

// PUT /api/subscriptions/:id/cancel — calculates prorated unused-delivery credit
router.put('/:id/cancel', protect, async (req, res, next) => {
  try {
    const db = requireSupabase();
    const sub = await getOwnedSubscription(db, req.params.id, req.user);
    const proration = calculateCancellationProration(sub, new Date());

    const { data, error } = await db
      .from('subscriptions')
      .update({
        status: 'CANCELLED',
        credit_balance: proration.totalRefundableCredit,
      })
      .eq('id', sub.id)
      .select('*')
      .single();
    if (error) return next(error);

    res.json({
      success: true,
      data,
      proration,
      message: `Subscription cancelled. Prorated unused credit: ₹${proration.totalRefundableCredit} (${proration.remainingDeliveries} remaining deliveries).`,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
