/**
 * Admin list + bulk actions — keep in sync with backend shipment ops `actionPolicy`.
 * List rows expose `actionCapabilities` from GET /admin/orders; prefer those over heuristics.
 */

export interface OrderEligibilityRow {
  orderStatus?: string;
  paymentStatus?: string;
  amountPaidInr?: number;
  canConfirmForFulfillment?: boolean;
  hasAwb?: boolean;
  hasShipmentId?: boolean;
  hasShiprocketOrderId?: boolean;
  pickupScheduled?: boolean;
  providerStatus?: string;
  shipmentInfo?: {
    providerStatus?: string;
  };
  actionCapabilities?: Record<string, boolean>;
}

function rowActionEnabled(row: OrderEligibilityRow | null | undefined, key: string): boolean | null {
  const caps = row?.actionCapabilities;
  if (caps && typeof caps === 'object' && key in caps) {
    return caps[key] === true;
  }
  return null;
}

export function isAdminOrderRowPending(row: OrderEligibilityRow | null | undefined): boolean {
  return String(row?.orderStatus || '').toLowerCase() === 'pending';
}

export function isPostConfirmOrderStatus(orderStatus?: string): boolean {
  const st = String(orderStatus || '').toLowerCase();
  return (
    st === 'confirmed' ||
    st === 'ready_to_ship' ||
    st === 'processing' ||
    st === 'shipped' ||
    st === 'delivered'
  );
}

/**
 * Bulk confirm: pending and server-evaluated payment gate (same as order detail Confirm).
 */
export function canAdminBulkConfirmOrderRow(row: OrderEligibilityRow | null | undefined): boolean {
  if (!isAdminOrderRowPending(row)) return false;
  return row?.canConfirmForFulfillment === true;
}

/**
 * Bulk cancel: any pending order (payment not required).
 */
export function canAdminBulkCancelOrderRow(row: OrderEligibilityRow | null | undefined): boolean {
  return isAdminOrderRowPending(row);
}

/**
 * Bulk ship now — uses server-evaluated actionCapabilities when present.
 */
export function canAdminBulkShipNowOrderRow(row: OrderEligibilityRow | null | undefined): boolean {
  if (!row) return false;
  const fromCaps = rowActionEnabled(row, 'shipNow');
  if (fromCaps != null) return fromCaps;
  const st = String(row.orderStatus || '').toLowerCase();
  return st === 'confirmed' && !row.hasAwb;
}

/**
 * Bulk schedule pickup.
 */
export function canAdminBulkSchedulePickupOrderRow(row: OrderEligibilityRow | null | undefined): boolean {
  if (!row) return false;
  const fromCaps = rowActionEnabled(row, 'schedulePickup');
  if (fromCaps != null) return fromCaps;
  const st = String(row.orderStatus || '').toLowerCase();
  return (st === 'confirmed' || st === 'processing') && Boolean(row.hasAwb) && !row.pickupScheduled;
}

function isRowRtoBlocked(row: OrderEligibilityRow | null | undefined): boolean {
  const st = String(row?.orderStatus || '').toLowerCase();
  if (st === 'rto') return true;
  const ps = String(row?.providerStatus || row?.shipmentInfo?.providerStatus || '');
  return /\brto\b/i.test(ps) || /return to origin/i.test(ps);
}

function isRowMoneyCaptured(row: OrderEligibilityRow | null | undefined): boolean {
  const pay = String(row?.paymentStatus || '').toLowerCase();
  return (pay === 'paid' || pay === 'partially_paid') && Number(row?.amountPaidInr || 0) > 0.01;
}

function isRowUnpaidTerminalBlocked(row: OrderEligibilityRow | null | undefined): boolean {
  const st = String(row?.orderStatus || '').toLowerCase();
  if (st !== 'cancelled' && st !== 'payment_failed') return false;
  return !isRowMoneyCaptured(row);
}

export function canAdminBulkDownloadManifestOrderRow(row: OrderEligibilityRow | null | undefined): boolean {
  if (!row) return false;
  if (isRowUnpaidTerminalBlocked(row) || isRowRtoBlocked(row)) return false;
  const fromCaps = rowActionEnabled(row, 'downloadManifest');
  if (fromCaps != null) return fromCaps;
  return Boolean(row.hasShipmentId && row.hasAwb);
}

export function canAdminBulkDownloadLabelOrderRow(row: OrderEligibilityRow | null | undefined): boolean {
  if (!row) return false;
  if (isRowUnpaidTerminalBlocked(row) || isRowRtoBlocked(row)) return false;
  const fromCaps = rowActionEnabled(row, 'downloadLabel');
  if (fromCaps != null) return fromCaps;
  return Boolean(row.hasShipmentId && row.hasAwb);
}

export function canAdminBulkSyncShiprocketOrderRow(row: OrderEligibilityRow | null | undefined): boolean {
  if (!row) return false;
  if (isRowUnpaidTerminalBlocked(row) || isRowRtoBlocked(row)) return false;
  const fromCaps = rowActionEnabled(row, 'syncShiprocket');
  if (fromCaps === true) return true;
  return Boolean(row.hasShiprocketOrderId || row.hasShipmentId || row.hasAwb);
}
