const express = require('express');
const { z } = require('zod');
const { requireSupabase, getDefaultKitchenId } = require('../config/supabase');
const { protect, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const {
  resolveItemPrice,
  calculateOrderTotals,
  checkDeliveryDateCutoff,
  isPincodeServiceable,
} = require('../services/pricingService');
const { deductInventoryForOrder, restoreInventoryForOrder } = require('../services/inventoryService');
const { notifyOrderStatusChange, createInAppNotification } = require('../services/notificationService');
const { logAudit } = require('../middleware/audit');

const router = express.Router();

const orderCreateSchema = z.object({
  items: z
    .array(
      z.object({
        menuItemId: z.string().uuid(),
        size: z.enum(['REGULAR', 'LARGE']).default('REGULAR'),
        quantity: z.coerce.number().int().min(1).max(50),
        specialInstructions: z.string().max(300).optional().default(''),
      })
    )
    .min(1, 'Cart cannot be empty'),
  deliveryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Delivery date must be YYYY-MM-DD'),
  deliverySlot: z.string().min(2).default('MORNING'),
  deliveryAddress: z.object({
    street: z.string().min(3, 'Street address is required'),
    locality: z.string().optional().default('Madipakkam'),
    city: z.string().min(2).default('Chennai'),
    state: z.string().default('Tamil Nadu'),
    postalCode: z.string().regex(/^\d{6}$/, 'Enter a valid 6-digit pincode'),
    landmark: z.string().optional().default(''),
    phone: z.string().optional(),
  }),
  couponCode: z.string().trim().toUpperCase().optional().or(z.literal('')),
  orderType: z.enum(['ONE_TIME', 'SUBSCRIPTION', 'FAMILY', 'TEAM']).default('ONE_TIME'),
  notes: z.string().max(500).optional().default(''),
  familyDetails: z.any().optional(),
  teamDetails: z.any().optional(),
});

async function buildAuthoritativePricing(db, items, couponCode) {
  const menuIds = Array.from(new Set(items.map((i) => i.menuItemId)));
  const [{ data: menuItems, error: mErr }, { data: settings }] = await Promise.all([
    db.from('menu_items').select('*').in('id', menuIds),
    db.from('settings').select('*').limit(1).maybeSingle(),
  ]);
  if (mErr) throw mErr;

  const menuMap = new Map((menuItems || []).map((m) => [m.id, m]));
  const resolvedItems = items.map((reqItem) => {
    const dbItem = menuMap.get(reqItem.menuItemId);
    if (!dbItem) {
      throw Object.assign(new Error('One or more menu items no longer exist.'), { statusCode: 400 });
    }
    if (!dbItem.is_available) {
      throw Object.assign(new Error(`'${dbItem.name}' is currently unavailable.`), { statusCode: 400 });
    }
    const { size, unitPrice, servingSize } = resolveItemPrice(dbItem, reqItem.size);
    return {
      menuItemId: dbItem.id,
      itemName: dbItem.name,
      size,
      servingSize,
      unitPrice,
      quantity: reqItem.quantity,
      lineTotal: Math.round(unitPrice * reqItem.quantity * 100) / 100,
      specialInstructions: reqItem.specialInstructions || '',
      largeRecipeMultiplier: Number(dbItem.large_recipe_multiplier || 1.5),
    };
  });

  let coupon = null;
  if (couponCode) {
    const { data: cData } = await db
      .from('coupons')
      .select('*')
      .eq('code', couponCode.toUpperCase())
      .maybeSingle();
    if (!cData) {
      throw Object.assign(new Error(`Invalid coupon code '${couponCode}'.`), { statusCode: 400 });
    }
    coupon = cData;
  }

  const totals = calculateOrderTotals({ lineItems: resolvedItems, settings, coupon });
  return { resolvedItems, totals, settings, coupon };
}

// POST /api/orders/preview — authoritative subtotal, discount, delivery fee, GST, total before placing
router.post('/preview', protect, async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { items = [], couponCode = '' } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: 'Items are required for preview.' });
    }
    const { resolvedItems, totals } = await buildAuthoritativePricing(db, items, couponCode);
    res.json({ success: true, data: { items: resolvedItems, ...totals } });
  } catch (err) {
    next(err);
  }
});

// POST /api/orders — Create order with authoritative pricing, pincode & slot cap check, & atomic inventory deduction
router.post('/', protect, validate(orderCreateSchema), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const kitchenId = await getDefaultKitchenId();
    const { items, deliveryDate, deliverySlot, deliveryAddress, couponCode, orderType, notes, familyDetails, teamDetails } =
      req.body;

    const { resolvedItems, totals, settings, coupon } = await buildAuthoritativePricing(db, items, couponCode);

    // 1. Kitchen open check
    if (settings && !settings.is_kitchen_open) {
      return res.status(400).json({ success: false, message: 'Kitchen is currently closed. Please check back soon.' });
    }

    // 2. Pincode serviceability check (Madipakkam & configured zones)
    if (!isPincodeServiceable(deliveryAddress.postalCode, settings?.serviceable_pincodes || [])) {
      return res.status(400).json({
        success: false,
        message: `Pincode ${deliveryAddress.postalCode} is currently outside our Madipakkam delivery zone. Contact us on WhatsApp for special delivery!`,
      });
    }

    // 3. Cutoff check (6 PM default for tomorrow's orders)
    if (orderType === 'ONE_TIME') {
      const cutoffCheck = checkDeliveryDateCutoff(deliveryDate, settings?.order_cutoff_hour ?? 18);
      if (!cutoffCheck.allowed) {
        return res.status(400).json({ success: false, message: cutoffCheck.message });
      }
    }

    // 4. Delivery slot capacity check
    const { data: slotRecord } = await db
      .from('delivery_slots')
      .select('*')
      .eq('kitchen_id', kitchenId)
      .eq('slot_code', deliverySlot)
      .eq('is_active', true)
      .maybeSingle();

    if (slotRecord) {
      const { count: bookedCount } = await db
        .from('orders')
        .select('id', { count: 'exact', head: true })
        .eq('kitchen_id', kitchenId)
        .eq('delivery_date', deliveryDate)
        .eq('delivery_slot_code', deliverySlot)
        .neq('status', 'CANCELLED');

      if ((bookedCount || 0) >= slotRecord.max_orders) {
        return res.status(409).json({
          success: false,
          message: `The ${slotRecord.label} slot is full for ${deliveryDate}. Please choose another slot or date.`,
        });
      }
    }

    // 5. Insert Order & Order Items
    const initialHistory = [
      { status: 'PENDING_PAYMENT', timestamp: new Date().toISOString(), note: 'Order placed — awaiting GPay QR payment' },
    ];

    const { data: order, error: ordErr } = await db
      .from('orders')
      .insert({
        customer_id: req.user.id,
        kitchen_id: kitchenId,
        order_type: orderType,
        status: 'PENDING_PAYMENT',
        delivery_date: deliveryDate,
        delivery_slot_id: slotRecord?.id || null,
        delivery_slot_code: deliverySlot,
        delivery_address: deliveryAddress,
        subtotal: totals.subtotal,
        discount_amount: totals.discountAmount,
        delivery_fee: totals.deliveryFee,
        gst_rate: totals.gstRate,
        gst_amount: totals.gstAmount,
        total_amount: totals.totalAmount,
        coupon_id: coupon?.id || null,
        coupon_code: coupon?.code || null,
        notes,
        family_details: familyDetails || null,
        team_details: teamDetails || null,
        status_history: initialHistory,
      })
      .select('*')
      .single();

    if (ordErr) return next(ordErr);

    const itemRows = resolvedItems.map((ri) => ({
      order_id: order.id,
      menu_item_id: ri.menuItemId,
      item_name: ri.itemName,
      size: ri.size,
      serving_size: ri.servingSize,
      unit_price: ri.unitPrice,
      quantity: ri.quantity,
      line_total: ri.lineTotal,
      special_instructions: ri.specialInstructions,
    }));

    const { error: itemsErr } = await db.from('order_items').insert(itemRows);
    if (itemsErr) {
      await db.from('orders').delete().eq('id', order.id);
      return next(itemsErr);
    }

    // 6. Atomic Inventory Deduction via Postgres RPC (rolls back order if stock insufficient!)
    let deductionResult = null;
    try {
      deductionResult = await deductInventoryForOrder({
        orderId: order.id,
        orderItems: resolvedItems,
        actorId: req.user.id,
      });
    } catch (stockErr) {
      await db.from('orders').delete().eq('id', order.id);
      return next(stockErr);
    }

    // 7. Increment coupon usage & clear server cart
    if (coupon) {
      await db
        .from('coupons')
        .update({ used_count: (coupon.used_count || 0) + 1 })
        .eq('id', coupon.id);
    }
    await db.from('carts').delete().eq('user_id', req.user.id);

    // 8. Notifications (Customer + Chef)
    await notifyOrderStatusChange({ order, customer: req.user, status: 'PENDING_PAYMENT' });
    await createInAppNotification({
      targetRole: 'CHEF',
      title: `New Order ${order.order_number}`,
      message: `${req.user.name} ordered ${resolvedItems.length} item(s) for ${deliveryDate} (${deliverySlot}) — ₹${order.total_amount}`,
      metadata: { orderId: order.id },
    });

    res.status(201).json({
      success: true,
      data: { ...order, order_items: itemRows, inventoryDeduction: deductionResult },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/orders/stats/dashboard (Chef/Admin)
router.get('/stats/dashboard', protect, authorize('CHEF', 'ADMIN'), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const today = new Date().toISOString().split('T')[0];
    const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];

    const [{ data: allOrders, error }, { count: activeSubs }, { data: invItems }] = await Promise.all([
      db.from('orders').select('id, delivery_date, status, total_amount'),
      db.from('subscriptions').select('id', { count: 'exact', head: true }).eq('status', 'ACTIVE'),
      db.from('inventory').select('quantity, min_stock_level'),
    ]);
    if (error) return next(error);

    const paidStatuses = new Set(['PAYMENT_VERIFIED', 'CONFIRMED', 'PREPARING', 'PACKED', 'OUT_FOR_DELIVERY', 'DELIVERED']);
    let todayOrders = 0;
    let tomorrowOrders = 0;
    let todayRevenue = 0;
    let pendingPayments = 0;

    for (const o of allOrders || []) {
      if (o.status === 'PENDING_PAYMENT') pendingPayments += 1;
      if (o.status === 'CANCELLED') continue;
      if (o.delivery_date === today) {
        todayOrders += 1;
        if (paidStatuses.has(o.status)) todayRevenue += Number(o.total_amount || 0);
      }
      if (o.delivery_date === tomorrow) tomorrowOrders += 1;
    }

    const lowStockCount = (invItems || []).filter((i) => Number(i.quantity) <= Number(i.min_stock_level)).length;

    res.json({
      success: true,
      data: {
        todayOrders,
        tomorrowOrders,
        todayRevenue: Math.round(todayRevenue * 100) / 100,
        totalOrders: (allOrders || []).length,
        pendingPayments,
        activeSubscribers: activeSubs || 0,
        lowStockCount,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/orders/my — customer's orders with pagination
router.get('/my', protect, async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { status, page = 1, limit = 15 } = req.query;
    let query = db
      .from('orders')
      .select('*, order_items(*, menu_item:menu_items(id, name, slug, image_url)), payments(*)', { count: 'exact' })
      .eq('customer_id', req.user.id);
    if (status) query = query.eq('status', status);

    const from = (Number(page) - 1) * Number(limit);
    const { data, count, error } = await query
      .order('created_at', { ascending: false })
      .range(from, from + Number(limit) - 1);
    if (error) return next(error);

    res.json({
      success: true,
      data,
      pagination: { page: Number(page), limit: Number(limit), total: count || 0, pages: Math.ceil((count || 0) / Number(limit)) },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/orders — all orders for Chef/Admin with filters & pagination
router.get('/', protect, authorize('CHEF', 'ADMIN'), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { status, date, slot, orderType, search, page = 1, limit = 25 } = req.query;
    let query = db
      .from('orders')
      .select(
        '*, customer:profiles!orders_customer_id_fkey(id, name, email, phone), order_items(*), payments(*)',
        { count: 'exact' }
      );

    if (status) query = query.eq('status', status);
    if (date) query = query.eq('delivery_date', date);
    if (slot) query = query.eq('delivery_slot_code', slot);
    if (orderType) query = query.eq('order_type', orderType);
    if (search) query = query.ilike('order_number', `%${search}%`);

    const from = (Number(page) - 1) * Number(limit);
    const { data, count, error } = await query
      .order('created_at', { ascending: false })
      .range(from, from + Number(limit) - 1);
    if (error) return next(error);

    res.json({
      success: true,
      data,
      pagination: { page: Number(page), limit: Number(limit), total: count || 0, pages: Math.ceil((count || 0) / Number(limit)) },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/orders/:id — single order detail
router.get('/:id', protect, async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { data: order, error } = await db
      .from('orders')
      .select(
        '*, customer:profiles!orders_customer_id_fkey(id, name, email, phone), order_items(*, menu_item:menu_items(id, name, slug, image_url)), payments(*)'
      )
      .eq('id', req.params.id)
      .maybeSingle();

    if (error) return next(error);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    if (req.user.role === 'CUSTOMER' && order.customer_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Not authorized to view this order' });
    }

    res.json({ success: true, data: order });
  } catch (err) {
    next(err);
  }
});

// GET /api/orders/:id/invoice — GST-compliant invoice payload for printing/PDF download
router.get('/:id/invoice', protect, async (req, res, next) => {
  try {
    const db = requireSupabase();
    const [{ data: order, error }, { data: settings }] = await Promise.all([
      db
        .from('orders')
        .select('*, customer:profiles!orders_customer_id_fkey(id, name, email, phone), order_items(*)')
        .eq('id', req.params.id)
        .maybeSingle(),
      db.from('settings').select('*').limit(1).maybeSingle(),
    ]);

    if (error) return next(error);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    if (req.user.role === 'CUSTOMER' && order.customer_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    const halfGst = Math.round((Number(order.gst_amount || 0) / 2) * 100) / 100;
    res.json({
      success: true,
      data: {
        invoiceNumber: order.invoice_number,
        orderNumber: order.order_number,
        issuedAt: order.created_at,
        deliveryDate: order.delivery_date,
        seller: {
          name: settings?.kitchen_name || 'Salads by Selva',
          tagline: settings?.kitchen_tagline || 'Eat Well • Live Better',
          address: settings?.kitchen_address || 'Madipakkam, Chennai, Tamil Nadu 600091',
          gstin: settings?.gstin || 'Unregistered / Composition (Pending)',
          fssai: settings?.fssai_number || 'Pending update',
          email: settings?.contact_email || 'hello@saladsbyselva.com',
          phone: settings?.contact_phone || '+91 99404 64150',
        },
        buyer: {
          name: order.customer?.name,
          email: order.customer?.email,
          phone: order.customer?.phone,
          address: order.delivery_address,
        },
        items: order.order_items,
        summary: {
          subtotal: Number(order.subtotal),
          discount: Number(order.discount_amount),
          deliveryFee: Number(order.delivery_fee),
          gstRate: Number(order.gst_rate),
          cgst: halfGst,
          sgst: halfGst,
          gstAmount: Number(order.gst_amount),
          totalAmount: Number(order.total_amount),
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/orders/:id/status — Chef/Admin update order lifecycle status (clean single history push + loyalty points on delivery)
router.put(
  '/:id/status',
  protect,
  authorize('CHEF', 'ADMIN'),
  validate(
    z.object({
      status: z.enum([
        'PENDING_PAYMENT',
        'PAYMENT_VERIFIED',
        'CONFIRMED',
        'PREPARING',
        'PACKED',
        'OUT_FOR_DELIVERY',
        'DELIVERED',
        'CANCELLED',
      ]),
      note: z.string().max(300).optional().default(''),
    })
  ),
  async (req, res, next) => {
    try {
      const db = requireSupabase();
      const { data: order, error: findErr } = await db
        .from('orders')
        .select('*, customer:profiles!orders_customer_id_fkey(id, name, email, phone, loyalty_points)')
        .eq('id', req.params.id)
        .maybeSingle();

      if (findErr) return next(findErr);
      if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

      const nextHistory = [
        ...(Array.isArray(order.status_history) ? order.status_history : []),
        {
          status: req.body.status,
          timestamp: new Date().toISOString(),
          note: req.body.note || `Marked as ${req.body.status.replace(/_/g, ' ')} by ${req.user.name}`,
        },
      ];

      const { data: updated, error: updErr } = await db
        .from('orders')
        .update({ status: req.body.status, status_history: nextHistory })
        .eq('id', order.id)
        .select('*, customer:profiles!orders_customer_id_fkey(id, name, email, phone), order_items(*)')
        .single();
      if (updErr) return next(updErr);

      // Restore inventory if cancelled before prep
      if (req.body.status === 'CANCELLED' && order.inventory_deducted) {
        await restoreInventoryForOrder({ orderId: order.id, actorId: req.user.id });
      }

      // Award 1 loyalty point per ₹50 spent when DELIVERED
      if (req.body.status === 'DELIVERED' && order.status !== 'DELIVERED' && order.customer) {
        const earned = Math.floor(Number(order.total_amount || 0) / 50);
        if (earned > 0) {
          await db
            .from('profiles')
            .update({ loyalty_points: (order.customer.loyalty_points || 0) + earned })
            .eq('id', order.customer.id);
        }
      }

      await notifyOrderStatusChange({ order: updated, customer: order.customer, status: req.body.status });
      await logAudit({ user: req.user, action: 'ORDER_STATUS_UPDATED', entityType: 'order', entityId: order.id, details: { from: order.status, to: req.body.status } });

      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);

// PUT /api/orders/:id/cancel — customer or staff cancellation with automatic inventory restoration
router.put('/:id/cancel', protect, async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { data: order, error: findErr } = await db
      .from('orders')
      .select('*, customer:profiles!orders_customer_id_fkey(id, name, email, phone)')
      .eq('id', req.params.id)
      .maybeSingle();

    if (findErr) return next(findErr);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    if (req.user.role === 'CUSTOMER' && order.customer_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }
    if (!['PENDING_PAYMENT', 'PAYMENT_VERIFIED', 'CONFIRMED'].includes(order.status)) {
      return res.status(400).json({ success: false, message: 'Order is already being prepared and cannot be cancelled.' });
    }

    const reason = req.body.reason || `Cancelled by ${req.user.role.toLowerCase()}`;
    const nextHistory = [
      ...(Array.isArray(order.status_history) ? order.status_history : []),
      { status: 'CANCELLED', timestamp: new Date().toISOString(), note: reason },
    ];

    const { data: updated, error: updErr } = await db
      .from('orders')
      .update({ status: 'CANCELLED', cancellation_reason: reason, status_history: nextHistory })
      .eq('id', order.id)
      .select('*')
      .single();
    if (updErr) return next(updErr);

    if (order.inventory_deducted) {
      await restoreInventoryForOrder({ orderId: order.id, actorId: req.user.id });
    }

    await notifyOrderStatusChange({ order: updated, customer: order.customer, status: 'CANCELLED' });
    res.json({ success: true, data: updated, message: 'Order cancelled and stock restored.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
