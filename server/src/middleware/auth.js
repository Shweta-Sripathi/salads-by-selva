const { supabaseAuthClient, requireSupabase } = require('../config/supabase');
const { getEffectivePermissions, hasPermission } = require('../config/permissions');

/**
 * Verify Supabase access token and load authoritative role/permissions from `public.profiles`.
 * IMPORTANT (Supabase Security): NEVER trust JWT user_metadata for roles or permissions!
 */
const protect = async (req, res, next) => {
  try {
    let token = null;
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
      token = req.headers.authorization.slice(7).trim();
    } else if (req.cookies && req.cookies['sb-access-token']) {
      token = req.cookies['sb-access-token'];
    }

    if (!token) {
      return res.status(401).json({ success: false, message: 'Authentication required. Please sign in.' });
    }

    if (!supabaseAuthClient) {
      return res.status(503).json({
        success: false,
        message: 'Supabase Auth is not configured on the server yet.',
      });
    }

    const { data: authData, error: authErr } = await supabaseAuthClient.auth.getUser(token);
    if (authErr || !authData?.user) {
      return res.status(401).json({ success: false, message: 'Session expired or invalid token.' });
    }

    const authUser = authData.user;
    const db = requireSupabase(token);
    req.accessToken = token;

    // Fetch authoritative profile from DB (creates one automatically if first OAuth login raced trigger)
    let { data: profile, error: profErr } = await db
      .from('profiles')
      .select('*')
      .eq('id', authUser.id)
      .maybeSingle();

    if (profErr) {
      return next(profErr);
    }

    if (!profile) {
      const { data: created, error: createErr } = await db
        .from('profiles')
        .insert({
          id: authUser.id,
          name:
            authUser.user_metadata?.full_name ||
            authUser.user_metadata?.name ||
            (authUser.email ? authUser.email.split('@')[0] : 'Customer'),
          email: authUser.email || `${authUser.id}@phone.saladbyselva.local`,
          phone: authUser.phone || authUser.user_metadata?.phone || null,
          avatar_url: authUser.user_metadata?.avatar_url || authUser.user_metadata?.picture || '',
          role: 'CUSTOMER',
        })
        .select('*')
        .single();

      if (createErr) return next(createErr);
      profile = created;
    }

    if (!profile.is_active) {
      return res.status(403).json({ success: false, message: 'Account is deactivated. Please contact support.' });
    }

    req.user = {
      ...profile,
      effectivePermissions: getEffectivePermissions(profile),
    };
    req.authUser = authUser;
    return next();
  } catch (error) {
    return next(error);
  }
};

/**
 * Optional auth middleware for public routes that personalize output when logged in (e.g. wishlist status).
 */
const optionalAuth = async (req, res, next) => {
  const hasBearer = req.headers.authorization && req.headers.authorization.startsWith('Bearer ');
  if (!hasBearer) return next();
  return protect(req, res, (err) => {
    if (err) return next();
    return next();
  });
};

/**
 * Role-based guard: authorize('CHEF', 'ADMIN')
 */
const authorize = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: `Access denied for role '${req.user?.role || 'GUEST'}'.`,
    });
  }
  return next();
};

/**
 * Fine-grained permission guard: requirePermission('coupons:manage')
 */
const requirePermission = (permission) => (req, res, next) => {
  if (!req.user || !hasPermission(req.user, permission)) {
    return res.status(403).json({
      success: false,
      message: `Missing required permission: ${permission}`,
    });
  }
  return next();
};

module.exports = {
  protect,
  optionalAuth,
  authorize,
  requirePermission,
};
