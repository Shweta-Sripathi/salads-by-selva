const express = require('express');
const { z } = require('zod');
const { requireSupabase } = require('../config/supabase');
const { ROLE_PERMISSIONS } = require('../config/permissions');
const { protect, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { logAudit } = require('../middleware/audit');

const router = express.Router();

// GET /api/admin/users — List all users with search, role filter, pagination
router.get('/users', protect, authorize('ADMIN'), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { role, search, page = 1, limit = 25 } = req.query;
    let query = db.from('profiles').select('*', { count: 'exact' });
    if (role) query = query.eq('role', role);
    if (search) query = query.or(`name.ilike.%${search}%,email.ilike.%${search}%,phone.ilike.%${search}%`);

    const from = (Number(page) - 1) * Number(limit);
    const { data, count, error } = await query
      .order('created_at', { ascending: false })
      .range(from, from + Number(limit) - 1);
    if (error) return next(error);

    res.json({
      success: true,
      data,
      rolePermissionsMatrix: ROLE_PERMISSIONS,
      pagination: { page: Number(page), limit: Number(limit), total: count || 0, pages: Math.ceil((count || 0) / Number(limit)) },
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/admin/users/:id/role — Update role, custom permissions[], or active status
router.put(
  '/users/:id/role',
  protect,
  authorize('ADMIN'),
  validate(
    z.object({
      role: z.enum(['CUSTOMER', 'CHEF', 'ADMIN']).optional(),
      permissions: z.array(z.string()).optional(),
      is_active: z.boolean().optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const db = requireSupabase();
      const { data, error } = await db
        .from('profiles')
        .update(req.body)
        .eq('id', req.params.id)
        .select('*')
        .single();
      if (error) return next(error);

      await logAudit({ user: req.user, action: 'USER_RBAC_UPDATED', entityType: 'profile', entityId: data.id, details: req.body });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/admin/analytics?period=30 — On-the-fly comprehensive analytics (zero stale Analytics collection!)
router.get('/analytics', protect, authorize('ADMIN', 'CHEF'), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const periodDays = Math.min(365, Math.max(7, parseInt(req.query.period || '30', 10)));
    const sinceIso = new Date(Date.now() - periodDays * 86400000).toISOString();

    const [
      { data: orders },
      { data: orderItems },
      { data: profiles },
      { data: subs },
      { data: purchases },
      { data: wastes },
      { data: coupons },
    ] = await Promise.all([
      db.from('orders').select('id, customer_id, status, total_amount, discount_amount, coupon_code, created_at').gte('created_at', sinceIso),
      db.from('order_items').select('item_name, size, quantity, line_total, order_id'),
      db.from('profiles').select('id, role, created_at'),
      db.from('subscriptions').select('id, status, plan_type, billing_amount, created_at'),
      db.from('purchase_logs').select('total_cost, created_at').gte('created_at', sinceIso),
      db.from('waste_logs').select('estimated_loss, reason, created_at').gte('created_at', sinceIso),
      db.from('coupons').select('code, used_count, discount_type, discount_value, is_active'),
    ]);

    const paidStatuses = new Set(['PAYMENT_VERIFIED', 'CONFIRMED', 'PREPARING', 'PACKED', 'OUT_FOR_DELIVERY', 'DELIVERED']);
    const validOrderIds = new Set();
    const dailyMap = new Map();
    const customerOrderCounts = new Map();
    const couponStats = new Map();

    let totalRevenue = 0;
    let totalOrders = 0;
    let totalDiscounts = 0;

    for (const o of orders || []) {
      if (!paidStatuses.has(o.status)) continue;
      validOrderIds.add(o.id);
      const day = String(o.created_at).split('T')[0];
      const entry = dailyMap.get(day) || { date: day, revenue: 0, orders: 0 };
      entry.revenue = Math.round((entry.revenue + Number(o.total_amount || 0)) * 100) / 100;
      entry.orders += 1;
      dailyMap.set(day, entry);

      totalRevenue += Number(o.total_amount || 0);
      totalOrders += 1;
      totalDiscounts += Number(o.discount_amount || 0);

      customerOrderCounts.set(o.customer_id, (customerOrderCounts.get(o.customer_id) || 0) + 1);

      if (o.coupon_code) {
        const cs = couponStats.get(o.coupon_code) || { code: o.coupon_code, redemptions: 0, revenueGenerated: 0, discountGiven: 0 };
        cs.redemptions += 1;
        cs.revenueGenerated += Number(o.total_amount || 0);
        cs.discountGiven += Number(o.discount_amount || 0);
        couponStats.set(o.coupon_code, cs);
      }
    }

    // Popular items
    const productMap = new Map();
    for (const oi of orderItems || []) {
      if (!validOrderIds.has(oi.order_id)) continue;
      const key = `${oi.item_name} (${oi.size})`;
      const p = productMap.get(key) || { name: key, quantity: 0, revenue: 0 };
      p.quantity += Number(oi.quantity || 0);
      p.revenue = Math.round((p.revenue + Number(oi.line_total || 0)) * 100) / 100;
      productMap.set(key, p);
    }

    const popularProducts = Array.from(productMap.values())
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 8);

    // Retention (repeat customers / ordering customers)
    const orderingCustomers = customerOrderCounts.size;
    const repeatCustomers = Array.from(customerOrderCounts.values()).filter((c) => c >= 2).length;
    const retentionRate = orderingCustomers > 0 ? Math.round((repeatCustomers / orderingCustomers) * 100) : 0;

    // Costs & Profit Estimate
    const purchaseCost = (purchases || []).reduce((s, p) => s + Number(p.total_cost || 0), 0);
    const wasteLoss = (wastes || []).reduce((s, w) => s + Number(w.estimated_loss || 0), 0);
    const estimatedProfit = Math.round((totalRevenue - purchaseCost - wasteLoss) * 100) / 100;

    // Customer & Subscription counts
    const totalUsers = (profiles || []).length;
    const newCustomersInPeriod = (profiles || []).filter((p) => p.role === 'CUSTOMER' && p.created_at >= sinceIso).length;
    const activeSubscribers = (subs || []).filter((s) => s.status === 'ACTIVE').length;
    const monthlyRecurringEstimate = (subs || [])
      .filter((s) => s.status === 'ACTIVE')
      .reduce((s, sub) => s + (sub.plan_type === 'WEEKLY' ? Number(sub.billing_amount || 0) * 4 : Number(sub.billing_amount || 0)), 0);

    res.json({
      success: true,
      data: {
        periodDays,
        summary: {
          totalRevenue: Math.round(totalRevenue * 100) / 100,
          totalOrders,
          avgOrderValue: totalOrders > 0 ? Math.round((totalRevenue / totalOrders) * 100) / 100 : 0,
          totalUsers,
          newCustomersInPeriod,
          activeSubscribers,
          monthlyRecurringEstimate: Math.round(monthlyRecurringEstimate * 100) / 100,
          retentionRate,
          purchaseCost: Math.round(purchaseCost * 100) / 100,
          wasteLoss: Math.round(wasteLoss * 100) / 100,
          estimatedProfit,
          totalDiscounts: Math.round(totalDiscounts * 100) / 100,
        },
        daily: Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
        popularProducts,
        couponPerformance: Array.from(couponStats.values()),
        couponsConfigured: (coupons || []).length,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/admin/audit-logs — Accountability log for Chef & Admin mutations
router.get('/audit-logs', protect, authorize('ADMIN'), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { limit = 50 } = req.query;
    const { data, error } = await db
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(Math.min(200, Number(limit)));
    if (error) return next(error);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// GET /api/admin/notifications — Current user's or role's notifications
router.get('/notifications', protect, async (req, res, next) => {
  try {
    const db = requireSupabase();
    let query = db.from('notifications').select('*').order('created_at', { ascending: false }).limit(30);
    if (req.user.role === 'CUSTOMER') {
      query = query.eq('user_id', req.user.id);
    } else {
      query = query.or(`user_id.eq.${req.user.id},target_role.eq.${req.user.role}`);
    }
    const { data, error } = await query;
    if (error) return next(error);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// PUT /api/admin/notifications/:id/read
router.put('/notifications/:id/read', protect, async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { data, error } = await db
      .from('notifications')
      .update({ is_read: true })
      .eq('id', req.params.id)
      .select('*')
      .single();
    if (error) return next(error);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
