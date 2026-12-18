const express = require('express');
const { z } = require('zod');
const { requireSupabase } = require('../config/supabase');
const { protect, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { createInAppNotification } = require('../services/notificationService');
const { logAudit } = require('../middleware/audit');

const router = express.Router();

// POST /api/support — Customer raises an order complaint / support ticket
router.post(
  '/',
  protect,
  validate(
    z.object({
      orderId: z.string().uuid().nullable().optional(),
      subject: z.string().min(4).max(160),
      category: z.enum(['ORDER_ISSUE', 'DELIVERY_DELAY', 'QUALITY', 'PAYMENT', 'SUBSCRIPTION', 'OTHER']).default('ORDER_ISSUE'),
      description: z.string().min(10).max(1500),
    })
  ),
  async (req, res, next) => {
    try {
      const db = requireSupabase();
      const { data, error } = await db
        .from('support_tickets')
        .insert({
          customer_id: req.user.id,
          order_id: req.body.orderId || null,
          subject: req.body.subject,
          category: req.body.category,
          description: req.body.description,
          status: 'OPEN',
        })
        .select('*')
        .single();
      if (error) return next(error);

      await createInAppNotification({
        targetRole: 'ADMIN',
        title: `New Support Ticket: ${data.subject}`,
        message: `${req.user.name} raised a ${data.category} ticket.`,
        metadata: { ticketId: data.id },
      });

      res.status(201).json({ success: true, data, message: 'Support ticket submitted. Our team will respond shortly.' });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/support/my — Customer's tickets
router.get('/my', protect, async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { data, error } = await db
      .from('support_tickets')
      .select('*, order:orders(order_number, delivery_date)')
      .eq('customer_id', req.user.id)
      .order('created_at', { ascending: false });
    if (error) return next(error);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// GET /api/support — Admin/Chef view all tickets
router.get('/', protect, authorize('CHEF', 'ADMIN'), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { status } = req.query;
    let query = db
      .from('support_tickets')
      .select('*, customer:profiles!support_tickets_customer_id_fkey(id, name, email, phone), order:orders(order_number, total_amount)')
      .order('created_at', { ascending: false });
    if (status) query = query.eq('status', status);

    const { data, error } = await query;
    if (error) return next(error);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// PUT /api/support/:id — Admin/Chef respond & resolve ticket
router.put(
  '/:id',
  protect,
  authorize('CHEF', 'ADMIN'),
  validate(
    z.object({
      status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']).optional(),
      admin_response: z.string().max(1500).optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const db = requireSupabase();
      const updates = { ...req.body };
      if (updates.status === 'RESOLVED' || updates.status === 'CLOSED') {
        updates.resolved_by = req.user.id;
        updates.resolved_at = new Date().toISOString();
      }

      const { data, error } = await db
        .from('support_tickets')
        .update(updates)
        .eq('id', req.params.id)
        .select('*')
        .single();
      if (error) return next(error);

      await createInAppNotification({
        userId: data.customer_id,
        title: `Support Ticket Updated: ${data.subject}`,
        message: data.admin_response || `Status changed to ${data.status}`,
      });
      await logAudit({ user: req.user, action: 'SUPPORT_TICKET_UPDATED', entityType: 'support_ticket', entityId: data.id, details: updates });

      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
