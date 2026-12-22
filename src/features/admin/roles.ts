// roles.ts — Ported from Offerwale Baba ADMIN_SEGMENT/roles.js
// Single source of truth for role-based tab & action access.

export const ROLES = {
  ADMIN: 'admin',
  PRODUCT_MANAGER: 'product_manager',
  ORDER_MANAGER: 'order_manager',
  MARKETING_MANAGER: 'marketing_manager',
  INVENTORY_MANAGER: 'inventory_manager',
  PACKING_VIEWER: 'packing_viewer',
} as const;

export type KnownAdminRole = (typeof ROLES)[keyof typeof ROLES];

export const ROLE_PERMISSIONS: Record<string, string[]> = {
  [ROLES.ADMIN]: [
    'dashboard',
    'orders',
    'same-day-orders',
    'returns_refunds',
    'rto',
    'outofstock',
    'products',
    'archived',
    'reviews',
    'analytics',
    'customers',
    'marketing',
    'bulk_inquiries',
    'gift_customization',
    'support',
    'dropshippers',
    'staff',
    'settings',
  ],
  [ROLES.PRODUCT_MANAGER]: ['products', 'archived', 'dropshippers'],
  [ROLES.ORDER_MANAGER]: [
    'orders',
    'same-day-orders',
    'returns_refunds',
    'rto',
    'dropshipper_orders',
  ],
  [ROLES.MARKETING_MANAGER]: ['analytics', 'marketing', 'gift_customization', 'bulk_inquiries'],
  [ROLES.INVENTORY_MANAGER]: ['products'],
  [ROLES.PACKING_VIEWER]: ['orders'],
};

export const ROLE_LABELS: Record<string, string> = {
  [ROLES.ADMIN]: 'Super Admin',
  [ROLES.PRODUCT_MANAGER]: 'Product Manager',
  [ROLES.ORDER_MANAGER]: 'Order Manager',
  [ROLES.MARKETING_MANAGER]: 'Marketing Manager',
  [ROLES.INVENTORY_MANAGER]: 'Inventory Manager',
  [ROLES.PACKING_VIEWER]: 'Packing Viewer',
};

export function normalizeRole(role?: string | null): string {
  const r = String(role || '').toLowerCase().trim();
  if (r === 'super_admin' || r === 'superadmin') return ROLES.ADMIN;
  return r || ROLES.ADMIN;
}

export function getRoleLabel(role?: string | null): string {
  const r = normalizeRole(role);
  return ROLE_LABELS[r] || String(role || 'Staff').replace(/_/g, ' ');
}

export function canManageProductCatalog(role?: string | null): boolean {
  const r = normalizeRole(role);
  return r === ROLES.ADMIN || r === ROLES.PRODUCT_MANAGER;
}

export function isInventoryManagerRole(role?: string | null): boolean {
  return normalizeRole(role) === ROLES.INVENTORY_MANAGER;
}

export function isPackingViewerRole(role?: string | null): boolean {
  return normalizeRole(role) === ROLES.PACKING_VIEWER;
}

export function canViewOrdersRevenue(role?: string | null): boolean {
  return normalizeRole(role) === ROLES.ADMIN;
}

export const PACKING_VIEWER_ORDER_TABS = Object.freeze([
  'Confirmed',
  'Ready to Ship',
  'Processing',
]);

export const PACKING_VIEWER_ORDER_ACTIONS = Object.freeze([
  'openDetail',
]);

/**
 * Maps an AdminTab ID in d:\multi to the canonical permission key in ROLE_PERMISSIONS.
 */
export function adminTabToPermissionKey(tab: string): string {
  if (tab === 'dashboard') return 'dashboard';
  if (tab === 'orders') return 'orders';
  if (tab === 'same-day-orders') return 'same-day-orders';
  if (tab === 'returns') return 'returns_refunds';
  if (tab === 'rto') return 'rto';
  if (tab === 'outofstock-query' || tab === 'outofstock') return 'outofstock';
  if (tab === 'products-archived' || tab === 'archived') return 'archived';
  if (tab === 'products' || tab.startsWith('products-')) return 'products';
  if (tab === 'reviews' || tab.startsWith('reviews-')) return 'reviews';
  if (tab === 'analytics') return 'analytics';
  if (tab === 'leads' || tab === 'abandoned' || tab === 'wishlists') return 'customers';
  if (tab === 'marketing') return 'marketing';
  if (tab === 'bulk-inquiries') return 'bulk_inquiries';
  if (tab === 'gift-customization') return 'gift_customization';
  if (tab === 'support-tickets') return 'support';
  if (tab === 'dropshipper-orders') return 'dropshipper_orders';
  if (tab === 'dropshippers' || tab.startsWith('dropshipper-')) return 'dropshippers';
  if (tab === 'staff') return 'staff';
  if (tab === 'settings' || tab.startsWith('settings-')) return 'settings';
  return tab;
}

export function canAccessAdminTab(
  role: string | undefined | null,
  tab: string,
  permissionsMatrix?: Record<string, any> | null
): boolean {
  const r = normalizeRole(role);
  if (r === ROLES.ADMIN) return true;
  if (r === ROLES.PACKING_VIEWER) return adminTabToPermissionKey(tab) === 'orders';
  const permKey = adminTabToPermissionKey(tab);
  const allowedList = ROLE_PERMISSIONS[r] || ROLE_PERMISSIONS[ROLES.ORDER_MANAGER];

  if (allowedList.includes(permKey)) return true;

  // Also honor explicit per-user permissions matrix from backend if granted
  // Full dropshipper access also includes the dropship orders tab.
  if (permKey === 'dropshipper_orders' && allowedList.includes('dropshippers')) return true;

  // Also honor explicit per-user permissions matrix from backend if granted
  if (permissionsMatrix && typeof permissionsMatrix === 'object') {
    const matrixKey =
      permKey === 'returns_refunds' || permKey === 'rto'
        ? 'returns'
        : permKey === 'same-day-orders'
        ? 'orders'
        : permKey === 'dropshipper_orders'
        ? 'dropshippers'
        : permKey;
    if (permissionsMatrix[matrixKey]?.read === true) return true;
  }

  return false;
}

export function getDefaultAdminTabForRole(
  role: string | undefined | null,
  permissionsMatrix?: Record<string, any> | null
): string {
  const r = normalizeRole(role);
  if (r === ROLES.ADMIN) return 'dashboard';
  if (r === ROLES.PRODUCT_MANAGER || r === ROLES.INVENTORY_MANAGER) return 'products-all';
  if (r === ROLES.ORDER_MANAGER || r === ROLES.PACKING_VIEWER) return 'orders';
  if (r === ROLES.MARKETING_MANAGER) return 'analytics';

  const candidates = [
    'dashboard',
    'orders',
    'products-all',
    'analytics',
    'returns',
    'rto',
    'marketing',
    'leads',
    'support-tickets',
    'settings-controls',
  ];
  for (const tab of candidates) {
    if (canAccessAdminTab(r, tab, permissionsMatrix)) return tab;
  }
  return 'orders';
}
