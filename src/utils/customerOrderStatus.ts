export const CUSTOMER_ORDER_STATUS = {
  PENDING: 'Pending',
  CONFIRMED: 'Confirmed',
  IN_TRANSIT: 'In Transit',
  OUT_FOR_DELIVERY: 'Out for Delivery',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
} as const;

export const CUSTOMER_SAME_DAY_ORDER_STATUS = {
  PENDING: 'Pending',
  CONFIRMED: 'Confirmed',
  SHIPPED: 'Shipped',
  CANCELLED: 'Cancelled',
} as const;

export type CustomerPublicOrderStatus =
  (typeof CUSTOMER_ORDER_STATUS)[keyof typeof CUSTOMER_ORDER_STATUS];

export type CustomerSameDayOrderStatus =
  (typeof CUSTOMER_SAME_DAY_ORDER_STATUS)[keyof typeof CUSTOMER_SAME_DAY_ORDER_STATUS];

export type CustomerVisibleOrderStatus =
  | CustomerPublicOrderStatus
  | CustomerSameDayOrderStatus;

const PUBLIC_STATUSES = new Set<string>(Object.values(CUSTOMER_ORDER_STATUS));
const SAME_DAY_PUBLIC_STATUSES = new Set<string>(Object.values(CUSTOMER_SAME_DAY_ORDER_STATUS));

export const SAME_DAY_RIDER_CHARGE_LABEL =
  'Delivery charge pay to the rider at delivery';

function normalizeStatusKey(value: unknown): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ');
}

export function isSameDayFulfillmentMode(fulfillmentMode: unknown): boolean {
  return String(fulfillmentMode || '')
    .trim()
    .toLowerCase() === 'same_day';
}

export function isSameDayCustomerOrder(order: unknown): boolean {
  if (!order || typeof order !== 'object') return false;
  return isSameDayFulfillmentMode((order as { fulfillmentMode?: unknown }).fulfillmentMode);
}

/** Standard / courier customer status. Same-day orders must not use this mapper. */
export function mapCustomerOrderStatus(rawStatus: unknown): CustomerPublicOrderStatus {
  const original = String(rawStatus || '').trim();
  if (PUBLIC_STATUSES.has(original)) {
    return original as CustomerPublicOrderStatus;
  }

  const key = normalizeStatusKey(rawStatus);
  if (!key) return CUSTOMER_ORDER_STATUS.PENDING;
  if (key === 'cancelled' || key === 'canceled' || key === 'rto') {
    return CUSTOMER_ORDER_STATUS.CANCELLED;
  }
  if (key === 'delivered' || key === 'return requested' || key.includes('return')) {
    return CUSTOMER_ORDER_STATUS.DELIVERED;
  }
  if (key === 'out for delivery' || key === 'ofd') {
    return CUSTOMER_ORDER_STATUS.OUT_FOR_DELIVERY;
  }
  if (
    key === 'shipped' ||
    key === 'in transit' ||
    key === 'pickup exception' ||
    key.includes('transit')
  ) {
    return CUSTOMER_ORDER_STATUS.IN_TRANSIT;
  }
  if (key === 'confirmed' || key === 'processing') {
    return CUSTOMER_ORDER_STATUS.CONFIRMED;
  }
  return CUSTOMER_ORDER_STATUS.PENDING;
}

/**
 * Same-day customer status. Shipped is the last successful label.
 * Courier labels from older APIs collapse to Shipped so the UI never shows In Transit.
 */
export function mapCustomerSameDayOrderStatus(rawStatus: unknown): CustomerSameDayOrderStatus {
  const original = String(rawStatus || '').trim();
  if (SAME_DAY_PUBLIC_STATUSES.has(original)) {
    return original as CustomerSameDayOrderStatus;
  }

  const key = normalizeStatusKey(rawStatus);
  if (!key) return CUSTOMER_SAME_DAY_ORDER_STATUS.PENDING;
  if (key === 'cancelled' || key === 'canceled' || key === 'rto' || key === 'payment failed') {
    return CUSTOMER_SAME_DAY_ORDER_STATUS.CANCELLED;
  }
  if (key === 'confirmed' || key === 'processing') {
    return CUSTOMER_SAME_DAY_ORDER_STATUS.CONFIRMED;
  }
  if (
    key === 'shipped' ||
    key === 'in transit' ||
    key === 'out for delivery' ||
    key === 'ofd' ||
    key === 'delivered' ||
    key === 'pickup exception' ||
    key.includes('transit')
  ) {
    return CUSTOMER_SAME_DAY_ORDER_STATUS.SHIPPED;
  }
  return CUSTOMER_SAME_DAY_ORDER_STATUS.PENDING;
}

export function mapCustomerFacingOrderStatus(
  rawStatus: unknown,
  fulfillmentMode?: unknown,
): CustomerVisibleOrderStatus {
  if (isSameDayFulfillmentMode(fulfillmentMode)) {
    return mapCustomerSameDayOrderStatus(rawStatus);
  }
  return mapCustomerOrderStatus(rawStatus);
}

export function customerStatusStep(publicStatus: CustomerVisibleOrderStatus): number {
  switch (publicStatus) {
    case CUSTOMER_ORDER_STATUS.CONFIRMED:
      return 2;
    case CUSTOMER_ORDER_STATUS.IN_TRANSIT:
    case CUSTOMER_SAME_DAY_ORDER_STATUS.SHIPPED:
      return 3;
    case CUSTOMER_ORDER_STATUS.OUT_FOR_DELIVERY:
      return 4;
    case CUSTOMER_ORDER_STATUS.DELIVERED:
      return 5;
    case CUSTOMER_ORDER_STATUS.CANCELLED:
      return 0;
    default:
      return 1;
  }
}

export function customerSameDayStatusStep(publicStatus: CustomerSameDayOrderStatus): number {
  switch (publicStatus) {
    case CUSTOMER_SAME_DAY_ORDER_STATUS.CONFIRMED:
      return 2;
    case CUSTOMER_SAME_DAY_ORDER_STATUS.SHIPPED:
      return 3;
    case CUSTOMER_SAME_DAY_ORDER_STATUS.CANCELLED:
      return 0;
    default:
      return 1;
  }
}

export function customerStatusBadgeClass(publicStatus: CustomerVisibleOrderStatus): string {
  switch (publicStatus) {
    case CUSTOMER_ORDER_STATUS.DELIVERED:
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case CUSTOMER_ORDER_STATUS.OUT_FOR_DELIVERY:
      return 'bg-blue-50 text-blue-800 border-blue-200';
    case CUSTOMER_ORDER_STATUS.IN_TRANSIT:
    case CUSTOMER_SAME_DAY_ORDER_STATUS.SHIPPED:
      return 'bg-sky-50 text-sky-800 border-sky-200';
    case CUSTOMER_ORDER_STATUS.CONFIRMED:
      return 'bg-indigo-50 text-indigo-800 border-indigo-200';
    case CUSTOMER_ORDER_STATUS.CANCELLED:
      return 'bg-rose-50 text-rose-800 border-rose-200';
    default:
      return 'bg-amber-50 text-amber-800 border-amber-200';
  }
}
