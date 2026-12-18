const { isSupabaseConfigured, getDbClient } = require('../config/supabase');

/**
 * Record an immutable audit trail entry for Admin/Chef actions.
 * Best-effort (never crashes the primary mutation if logging fails).
 */
async function logAudit({ user, action, entityType, entityId = null, details = {} }) {
  try {
    if (!isSupabaseConfigured) return;
    const db = getDbClient();
    await db.from('audit_logs').insert({
      actor_id: user?.id || null,
      actor_email: user?.email || 'system',
      actor_role: user?.role || 'SYSTEM',
      action,
      entity_type: entityType,
      entity_id: entityId ? String(entityId) : null,
      details,
    });
  } catch (err) {
    console.warn('[AuditLog] Failed to write audit log:', err.message);
  }
}

module.exports = { logAudit };
