const express = require('express');
const { requireSupabase, getDefaultKitchenId, uploadImage } = require('../config/supabase');
const { protect, authorize } = require('../middleware/auth');
const upload = require('../middleware/upload');
const { logAudit } = require('../middleware/audit');

const router = express.Router();

// GET /api/settings — Public kitchen settings (Madipakkam address, cutoff, GPay QR, pincodes, socials)
router.get('/', async (req, res, next) => {
  try {
    const db = requireSupabase();
    let { data, error } = await db.from('settings').select('*').limit(1).maybeSingle();
    if (error) return next(error);

    if (!data) {
      const kitchenId = await getDefaultKitchenId();
      const inserted = await db.from('settings').insert({ kitchen_id: kitchenId }).select('*').single();
      data = inserted.data;
    }

    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// PUT /api/settings — Chef/Admin update kitchen settings, email/phone, GPay ID, GST, serviceable pincodes
router.put('/', protect, authorize('CHEF', 'ADMIN'), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { data: existing } = await db.from('settings').select('id, kitchen_id').limit(1).maybeSingle();
    const allowedFields = [
      'kitchen_name',
      'kitchen_tagline',
      'kitchen_address',
      'upi_id',
      'upi_name',
      'upi_phone',
      'qr_image_url',
      'order_cutoff_hour',
      'is_kitchen_open',
      'minimum_order_amount',
      'delivery_fee',
      'free_delivery_above',
      'gst_percentage',
      'gstin',
      'fssai_number',
      'contact_email',
      'contact_phone',
      'whatsapp_number',
      'instagram_url',
      'serviceable_pincodes',
    ];
    const updates = {};
    for (const k of allowedFields) {
      if (req.body[k] !== undefined) updates[k] = req.body[k];
    }

    let result;
    if (existing) {
      result = await db.from('settings').update(updates).eq('id', existing.id).select('*').single();
    } else {
      const kitchenId = await getDefaultKitchenId();
      result = await db.from('settings').insert({ kitchen_id: kitchenId, ...updates }).select('*').single();
    }
    if (result.error) return next(result.error);

    await logAudit({ user: req.user, action: 'SETTINGS_UPDATED', entityType: 'settings', entityId: result.data.id, details: Object.keys(updates) });
    res.json({ success: true, data: result.data, message: 'Kitchen settings saved!' });
  } catch (err) {
    next(err);
  }
});

// POST /api/settings/qr-upload — Upload real Owner GPay QR image to Supabase Storage (no Cloudinary!)
router.post('/qr-upload', protect, authorize('CHEF', 'ADMIN'), upload.single('qrImage'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please upload a GPay QR image.' });
    }
    const db = requireSupabase();
    const uploaded = await uploadImage({
      buffer: req.file.buffer,
      originalname: req.file.originalname,
      mimetype: req.file.mimetype,
      bucket: 'brand-assets',
      folder: 'gpay-qr',
    });

    const { data: existing } = await db.from('settings').select('id').limit(1).maybeSingle();
    let updated;
    if (existing) {
      const { data, error } = await db
        .from('settings')
        .update({ qr_image_url: uploaded.url })
        .eq('id', existing.id)
        .select('*')
        .single();
      if (error) return next(error);
      updated = data;
    }

    await logAudit({ user: req.user, action: 'GPAY_QR_UPLOADED', entityType: 'settings', details: { provider: uploaded.provider } });
    res.json({ success: true, data: updated, uploaded, message: 'Owner GPay QR updated!' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
