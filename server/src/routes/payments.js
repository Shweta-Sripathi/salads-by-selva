const express = require('express');
const { z } = require('zod');
const { requireSupabase, uploadImage } = require('../config/supabase');
const { protect, authorize } = require('../middleware/auth');
const upload = require('../middleware/upload');
const { validate } = require('../middleware/validate');
const { notifyOrderStatusChange, createInAppNotification } = require('../services/notificationService');
const { logAudit } = require('../middleware/audit');

const router = express.Router();

// GET /api/payments/qr — Owner's GPay / UPI QR details (uses custom uploaded QR if set, else renders owner placeholder QR on frontend)
router.get('/qr', async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { data: settings } = await db.from('settings').select('*').limit(1).maybeSingle();
    res.json({
      success: true,
      data: {
        upiId: settings?.upi_id || 'saladsbyselva@okaxis',
        upiName: settings?.upi_name || 'Selva Priya — Salads by Selva',
        upiPhone: settings?.upi_phone || 'Will be updated by owner',
        qrImageUrl: settings?.qr_image_url || '',
        kitchenAddress: settings?.kitchen_address || 'Madipakkam, Chennai',
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/payments/upload — Customer submits GPay QR screenshot and/or UTR ref (stored in Supabase Storage, no Cloudinary)
router.post('/upload', protect, upload.single('screenshot'), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { orderId, transactionRef = '', amountPaid } = req.body;

    if (!orderId) {
      return res.status(400).json({ success: false, message: 'orderId is required.' });
    }
    if (!req.file && !transactionRef.trim()) {
      return res.status(400).json({ success: false, message: 'Please upload your GPay screenshot or enter the UPI transaction ID.' });
    }

    const { data: order, error: ordErr } = await db.from('orders').select('*').eq('id', orderId).maybeSingle();
    if (ordErr) return next(ordErr);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found.' });
    if (order.customer_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Not authorized.' });
    }

    let screenshotUrl = '';
    if (req.file) {
      const uploaded = await uploadImage({
        buffer: req.file.buffer,
        originalname: req.file.originalname,
        mimetype: req.file.mimetype,
        bucket: 'payment-proofs',
        folder: req.user.id,
      });
      screenshotUrl = uploaded.url;
    }

    const { data: payment, error: payErr } = await db
      .from('payments')
      .insert({
        order_id: order.id,
        customer_id: req.user.id,
        method: 'GPAY_QR',
        amount: amountPaid ? Number(amountPaid) : Number(order.total_amount),
        screenshot_url: screenshotUrl,
        transaction_ref: transactionRef.trim(),
        status: 'PENDING',
      })
      .select('*')
      .single();
    if (payErr) return next(payErr);

    await createInAppNotification({
      targetRole: 'CHEF',
      title: `GPay Proof Uploaded — ${order.order_number}`,
      message: `${req.user.name} submitted ₹${payment.amount} proof (Ref: ${payment.transaction_ref || 'Screenshot'}).`,
      metadata: { paymentId: payment.id, orderId: order.id },
    });

    res.status(201).json({ success: true, data: payment, message: 'Payment proof uploaded! Chef will verify shortly.' });
  } catch (err) {
    next(err);
  }
});

// GET /api/payments — Chef/Admin list all or filtered payments
router.get('/', protect, authorize('CHEF', 'ADMIN'), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { status } = req.query;
    let query = db
      .from('payments')
      .select(
        '*, order:orders(id, order_number, total_amount, delivery_date, delivery_slot_code, status), customer:profiles!payments_customer_id_fkey(id, name, email, phone)'
      )
      .order('created_at', { ascending: false });
    if (status) query = query.eq('status', status);

    const { data, error } = await query;
    if (error) return next(error);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// PUT /api/payments/:id/verify — Chef/Admin verifies GPay payment & updates Order status + history
router.put('/:id/verify', protect, authorize('CHEF', 'ADMIN'), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { data: payment, error: findErr } = await db
      .from('payments')
      .select('*, order:orders(*), customer:profiles!payments_customer_id_fkey(id, name, email, phone)')
      .eq('id', req.params.id)
      .maybeSingle();

    if (findErr) return next(findErr);
    if (!payment) return res.status(404).json({ success: false, message: 'Payment record not found.' });

    const { data: updatedPay, error: payErr } = await db
      .from('payments')
      .update({
        status: 'VERIFIED',
        verified_by: req.user.id,
        verified_at: new Date().toISOString(),
        rejection_reason: '',
      })
      .eq('id', payment.id)
      .select('*')
      .single();
    if (payErr) return next(payErr);

    const nextHistory = [
      ...(Array.isArray(payment.order?.status_history) ? payment.order.status_history : []),
      {
        status: 'PAYMENT_VERIFIED',
        timestamp: new Date().toISOString(),
        note: `GPay payment verified by ${req.user.name}`,
      },
    ];

    const { data: updatedOrder } = await db
      .from('orders')
      .update({ status: 'PAYMENT_VERIFIED', status_history: nextHistory })
      .eq('id', payment.order_id)
      .select('*')
      .single();

    if (updatedOrder) {
      await notifyOrderStatusChange({ order: updatedOrder, customer: payment.customer, status: 'PAYMENT_VERIFIED' });
    }
    await logAudit({ user: req.user, action: 'PAYMENT_VERIFIED', entityType: 'payment', entityId: payment.id, details: { orderId: payment.order_id, amount: payment.amount } });

    res.json({ success: true, data: updatedPay, message: 'Payment verified and order confirmed!' });
  } catch (err) {
    next(err);
  }
});

// PUT /api/payments/:id/reject — Chef/Admin rejects payment proof
router.put(
  '/:id/reject',
  protect,
  authorize('CHEF', 'ADMIN'),
  validate(z.object({ reason: z.string().min(3).max(300).default('Payment could not be verified') })),
  async (req, res, next) => {
    try {
      const db = requireSupabase();
      const { data: payment, error } = await db
        .from('payments')
        .update({ status: 'REJECTED', rejection_reason: req.body.reason })
        .eq('id', req.params.id)
        .select('*, order:orders(id, order_number)')
        .single();
      if (error) return next(error);

      await createInAppNotification({
        userId: payment.customer_id,
        title: `Payment Proof Needs Re-upload (${payment.order?.order_number})`,
        message: `Reason: ${req.body.reason}. Please check your GPay transaction and re-submit.`,
      });
      await logAudit({ user: req.user, action: 'PAYMENT_REJECTED', entityType: 'payment', entityId: payment.id, details: { reason: req.body.reason } });

      res.json({ success: true, data: payment, message: 'Payment rejected and customer notified.' });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/payments/:id/refund — Admin records manual UPI refund
router.post(
  '/:id/refund',
  protect,
  authorize('ADMIN'),
  validate(z.object({ amount: z.coerce.number().positive(), reason: z.string().min(3).max(300) })),
  async (req, res, next) => {
    try {
      const db = requireSupabase();
      const { data: payment, error } = await db
        .from('payments')
        .update({
          status: 'REFUNDED',
          refund_amount: req.body.amount,
          refund_reason: req.body.reason,
          refunded_at: new Date().toISOString(),
        })
        .eq('id', req.params.id)
        .select('*')
        .single();
      if (error) return next(error);

      await createInAppNotification({
        userId: payment.customer_id,
        title: `Refund Processed: ₹${req.body.amount}`,
        message: `Your UPI refund of ₹${req.body.amount} has been recorded (${req.body.reason}).`,
      });
      await logAudit({ user: req.user, action: 'PAYMENT_REFUNDED', entityType: 'payment', entityId: payment.id, details: req.body });

      res.json({ success: true, data: payment, message: 'Refund logged successfully.' });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
