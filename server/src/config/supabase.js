const { createClient } = require('@supabase/supabase-js');
const { AsyncLocalStorage } = require('node:async_hooks');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const requestTokenStore = new AsyncLocalStorage();

const SUPABASE_URL = process.env.SUPABASE_URL;
const rawServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const SUPABASE_SERVICE_ROLE_KEY =
  rawServiceKey && !rawServiceKey.includes('PASTE_YOUR_') ? rawServiceKey : '';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || '';

const isServiceRoleConfigured = Boolean(SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY);
const isSupabaseConfigured = Boolean(SUPABASE_URL && (SUPABASE_SERVICE_ROLE_KEY || SUPABASE_ANON_KEY));

/**
 * Primary server client:
 * - Uses service_role when configured (full admin access + RPCs + Phone OTP admin API)
 * - Falls back cleanly to publishable/anon key (protected by our Supabase RLS policies!) so public
 *   and authenticated routes work live immediately even before service_role is pasted.
 */
const supabaseAdmin = isSupabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY || SUPABASE_ANON_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
  : null;

/**
 * Supabase public/anon client used to verify incoming user JWTs cleanly.
 */
const supabaseAuthClient =
  SUPABASE_URL && (SUPABASE_ANON_KEY || SUPABASE_SERVICE_ROLE_KEY)
    ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY || SUPABASE_SERVICE_ROLE_KEY, {
        auth: { autoRefreshToken: false, persistSession: false },
      })
    : null;

/**
 * Returns an RLS-scoped client acting as the authenticated user (or service_role if configured).
 */
function getDbClient(userAccessToken) {
  if (isServiceRoleConfigured && supabaseAdmin) return supabaseAdmin;
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    const err = new Error(
      'Supabase is not configured. Set SUPABASE_URL and SUPABASE_ANON_KEY in server/.env'
    );
    err.statusCode = 503;
    throw err;
  }
  const token = userAccessToken || requestTokenStore.getStore();
  if (token) {
    return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
  }
  return supabaseAdmin;
}

function requireSupabase(userAccessToken) {
  if (!isSupabaseConfigured || !supabaseAdmin) {
    const err = new Error(
      'Supabase is not configured. Set SUPABASE_URL and SUPABASE_ANON_KEY in server/.env'
    );
    err.statusCode = 503;
    throw err;
  }
  return getDbClient(userAccessToken);
}

/**
 * Resolve default active kitchen (Madipakkam) — multi-kitchen extension ready.
 */
let cachedDefaultKitchenId = null;
async function getDefaultKitchenId() {
  if (cachedDefaultKitchenId) return cachedDefaultKitchenId;
  const db = requireSupabase();
  const { data, error } = await db
    .from('kitchens')
    .select('id')
    .order('created_at', { ascending: true })
    .limit(1)
    .single();
  if (error || !data) {
    const err = new Error('Default kitchen not found. Please run supabase/seed.sql first.');
    err.statusCode = 500;
    throw err;
  }
  cachedDefaultKitchenId = data.id;
  return cachedDefaultKitchenId;
}

/**
 * Upload an image buffer to Supabase Storage (replaces Cloudinary!).
 * Falls back cleanly to local server/uploads/<bucket>/ if Supabase Storage is unavailable.
 */
async function uploadImage({ buffer, originalname, mimetype, bucket = 'menu-images', folder = '', userAccessToken }) {
  const ext = path.extname(originalname || '.jpg').toLowerCase() || '.jpg';
  const safeName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
  const storagePath = folder ? `${folder}/${safeName}` : safeName;

  if (isSupabaseConfigured) {
    const client = getDbClient(userAccessToken);
    const { error } = await client.storage.from(bucket).upload(storagePath, buffer, {
      contentType: mimetype || 'image/jpeg',
      upsert: true,
    });

    if (!error) {
      if (bucket === 'payment-proofs') {
        const { data: signed } = await client.storage
          .from(bucket)
          .createSignedUrl(storagePath, 60 * 60 * 24 * 30);
        return {
          url: signed?.signedUrl || storagePath,
          path: storagePath,
          provider: 'supabase',
        };
      }
      const { data: pub } = client.storage.from(bucket).getPublicUrl(storagePath);
      return {
        url: pub.publicUrl,
        path: storagePath,
        provider: 'supabase',
      };
    }
    console.warn(`[Storage] Supabase bucket "${bucket}" upload failed (${error.message}); using local fallback.`);
  }

  // Zero-config local disk fallback
  const localDir = path.join(__dirname, '..', '..', 'uploads', bucket, folder);
  fs.mkdirSync(localDir, { recursive: true });
  fs.writeFileSync(path.join(localDir, safeName), buffer);
  const relUrl = `/uploads/${bucket}/${storagePath}`.replace(/\\/g, '/');
  return { url: relUrl, path: storagePath, provider: 'local' };
}

module.exports = {
  supabaseAdmin,
  supabaseAuthClient,
  isSupabaseConfigured,
  isServiceRoleConfigured,
  requestTokenStore,
  getDbClient,
  requireSupabase,
  getDefaultKitchenId,
  uploadImage,
};
