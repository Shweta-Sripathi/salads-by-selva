const express = require('express');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const { requireSupabase } = require('../config/supabase');
const { protect } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { sendWhatsAppMessage } = require('../services/notificationService');

const router = express.Router();

// Rate limiter for OTP & sensitive auth actions
const otpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many OTP requests. Please wait 15 minutes.' },
});

// In-memory OTP store (for dev sandbox / lightweight deployments; replace with Redis/Supabase Auth Phone in prod)
const otpStore = new Map();

const profileUpdateSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  phone: z
    .string()
    .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number')
    .optional()
    .or(z.literal('')),
  dietary_preferences: z.array(z.string()).optional(),
  avatar_url: z.string().url().optional().or(z.literal('')),
});

// GET /api/auth/me — authoritative profile + RBAC permissions
router.get('/me', protect, (req, res) => {
  res.json({ success: true, user: req.user });
});

// PUT /api/auth/profile — update current user's profile
router.put('/profile', protect, validate(profileUpdateSchema), async (req, res, next) => {
  try {
    const db = requireSupabase();
    const { name, phone, dietary_preferences, avatar_url } = req.body;
    const updates = {};
    if (name !== undefined) updates.name = name;
    if (phone !== undefined) updates.phone = phone || null;
    if (dietary_preferences !== undefined) updates.dietary_preferences = dietary_preferences;
    if (avatar_url !== undefined) updates.avatar_url = avatar_url;

    const { data, error } = await db
      .from('profiles')
      .update(updates)
      .eq('id', req.user.id)
      .select('*')
      .single();

    if (error) return next(error);
    res.json({ success: true, user: { ...data, effectivePermissions: req.user.effectivePermissions } });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/otp/send — send 6-digit OTP to Indian mobile number (sandbox-ready)
router.post(
  '/otp/send',
  otpLimiter,
  validate(z.object({ phone: z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number') })),
  async (req, res, next) => {
    try {
      const { phone } = req.body;
      const code = String(crypto.randomInt(100000, 999999));
      otpStore.set(phone, { code, expiresAt: Date.now() + 5 * 60 * 1000, attempts: 0 });

      await sendWhatsAppMessage({
        toPhone: phone,
        text: `🥗 Salads by Selva verification code: ${code}. Valid for 5 minutes.`,
      });

      const isDev = process.env.NODE_ENV !== 'production' && !process.env.SMS_PROVIDER_API_KEY;
      res.json({
        success: true,
        message: 'OTP sent to your mobile number.',
        ...(isDev && { devOtp: code }),
      });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/auth/otp/verify — verify OTP and attach/verify phone on Supabase account
router.post(
  '/otp/verify',
  otpLimiter,
  validate(
    z.object({
      phone: z.string().regex(/^[6-9]\d{9}$/),
      otp: z.string().length(6),
      name: z.string().min(2).max(100).optional(),
    })
  ),
  async (req, res, next) => {
    try {
      const { phone, otp, name } = req.body;
      const entry = otpStore.get(phone);
      if (!entry || entry.expiresAt < Date.now()) {
        otpStore.delete(phone);
        return res.status(400).json({ success: false, message: 'OTP expired. Please request a new one.' });
      }
      if (entry.attempts >= 5) {
        otpStore.delete(phone);
        return res.status(429).json({ success: false, message: 'Too many invalid attempts. Request a new OTP.' });
      }
      if (entry.code !== otp) {
        entry.attempts += 1;
        return res.status(400).json({ success: false, message: 'Invalid OTP code.' });
      }
      otpStore.delete(phone);

      const db = requireSupabase();
      const syntheticEmail = `${phone}@phone.saladbyselva.com`;
      const tempPassword = crypto.randomBytes(24).toString('hex');

      // Find or create Supabase Auth user for this phone
      const { data: existingProfile } = await db
        .from('profiles')
        .select('id, email')
        .eq('phone', phone)
        .maybeSingle();

      let userEmail = existingProfile?.email || syntheticEmail;

      if (!existingProfile) {
        const { data: created, error: createErr } = await db.auth.admin.createUser({
          email: syntheticEmail,
          password: tempPassword,
          email_confirm: true,
          user_metadata: { full_name: name || `Customer ${phone.slice(-4)}`, phone },
        });
        if (createErr && !createErr.message?.includes('already been registered')) {
          return next(createErr);
        }
        if (created?.user) {
          await db
            .from('profiles')
            .upsert({
              id: created.user.id,
              name: name || `Customer ${phone.slice(-4)}`,
              email: syntheticEmail,
              phone,
              role: 'CUSTOMER',
            });
        }
      }

      // Generate a one-time magic-link token hash so client can exchange it via supabase.auth.verifyOtp
      const { data: linkData, error: linkErr } = await db.auth.admin.generateLink({
        type: 'magiclink',
        email: userEmail,
      });
      if (linkErr) return next(linkErr);

      res.json({
        success: true,
        message: 'Phone verified successfully.',
        email: userEmail,
        tokenHash: linkData?.properties?.hashed_token,
      });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
