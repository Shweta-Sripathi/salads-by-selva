/**
 * Granular RBAC permissions matrix for Salads by Selva.
 * Admin can also assign custom per-user permissions[] overrides on profiles.
 */
const ROLE_PERMISSIONS = {
  CUSTOMER: [
    'menu:read',
    'orders:create',
    'orders:read_own',
    'subscriptions:manage_own',
    'addresses:manage_own',
    'reviews:create',
    'wishlist:manage_own',
    'support:create',
  ],
  CHEF: [
    'menu:read',
    'menu:write',
    'recipes:manage',
    'inventory:manage',
    'orders:read_all',
    'orders:update_status',
    'payments:verify',
    'subscriptions:read_all',
    'kitchen:sheet',
    'kitchen:shopping_list',
    'slots:manage',
    'settings:update',
    'support:read_all',
  ],
  ADMIN: [
    '*',
    'menu:read',
    'menu:write',
    'recipes:manage',
    'inventory:manage',
    'orders:read_all',
    'orders:update_status',
    'payments:verify',
    'payments:refund',
    'subscriptions:read_all',
    'kitchen:sheet',
    'kitchen:shopping_list',
    'slots:manage',
    'settings:update',
    'users:manage',
    'coupons:manage',
    'analytics:read',
    'audit:read',
    'support:manage',
  ],
};

function getEffectivePermissions(user) {
  const base = ROLE_PERMISSIONS[user?.role] || ROLE_PERMISSIONS.CUSTOMER;
  const custom = Array.isArray(user?.permissions) ? user.permissions : [];
  return Array.from(new Set([...base, ...custom]));
}

function hasPermission(user, permission) {
  const perms = getEffectivePermissions(user);
  return perms.includes('*') || perms.includes(permission);
}

module.exports = {
  ROLE_PERMISSIONS,
  getEffectivePermissions,
  hasPermission,
};
