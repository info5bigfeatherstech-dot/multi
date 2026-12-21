/**
 * Admin Payment details card mapping.
 * Prefer backend `paymentDisplay`; otherwise derive locally so mock / fallback
 * payloads cannot invent Razorpay IDs or treat unpaid due=0 as settled.
 */

export type AdminPaymentCollectionKind = 'settled' | 'due' | 'not_collected';
export type AdminRefundStatus = 'none' | 'pending' | 'processed' | 'failed' | 'unavailable';
export type AdminPaymentPaidAtState = 'paid' | 'unpaid' | 'paid_missing_timestamp';
export type AdminGatewaySessionTone = 'success' | 'pending' | 'failed' | 'neutral';

export interface AdminOrderPaymentDisplay {
  paymentStatusLabel: string;
  amountPaidInr: number;
  remainingPaidInr: number;
  refundedInr: number;
  refundStatus: AdminRefundStatus;
  refundStatusLabel: string | null;
  razorpayRefundId: string | null;
  razorpayRefundIdDisplay: string;
  billTotalInr: number;
  moneyCaptured: boolean;
  collectionKind: AdminPaymentCollectionKind;
  collectionLabel: string;
  collectionDueInr: number;
  showNotCollectedReason: boolean;
  notCollectedReason: string | null;
  paidAt: string | null;
  paidAtState: AdminPaymentPaidAtState;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  razorpayOrderIdDisplay: string;
  razorpayPaymentIdDisplay: string;
  gatewaySessionLabel: string;
  gatewaySessionTone: AdminGatewaySessionTone;
}

const MONEY_EPS = 0.01;
const REASON_MAX_LEN = 240;

const CAPTURED_PAYMENT_STATUSES = new Set([
  'paid',
  'partially_paid',
  'refunded',
  'partially_refunded',
]);
const TERMINAL_UNPAID_ORDER_STATUSES = new Set(['cancelled', 'payment_failed']);
const DEAD_GATEWAY_STATUSES = new Set(['abandoned', 'expired', 'failed']);

const CANCELLATION_REASON_COPY: Record<string, string> = {
  checkout_gateway_dismissed: 'Customer closed Razorpay checkout before payment',
  payment_timeout: 'Payment window expired before the customer paid',
  admin_cancelled: 'Admin cancelled this order before payment was collected',
  admin_cancelled_same_day: 'Admin cancelled this same-day order before payment was collected',
  admin_amended_empty: 'Order cancelled after admin removed all items, before payment was collected',
  user_cancelled: 'Customer cancelled this order before payment was collected',
};

function normalizeLower(value: unknown): string {
  return String(value || '')
    .trim()
    .toLowerCase();
}

function roundMoney(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

function isFiniteNumber(value: unknown): boolean {
  return value != null && value !== '' && Number.isFinite(Number(value));
}

function pickNonEmptyString(...values: unknown[]): string | null {
  for (const value of values) {
    const text = String(value == null ? '' : value).trim();
    if (text) return text;
  }
  return null;
}

function sanitizeReasonText(value: unknown): string | null {
  const text = String(value == null ? '' : value)
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return null;
  if (text.length <= REASON_MAX_LEN) return text;
  return `${text.slice(0, REASON_MAX_LEN - 1)}…`;
}

function humanizeCode(value: unknown): string | null {
  const raw = String(value || '')
    .trim()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ');
  if (!raw) return null;
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function toIsoOrNull(value: unknown): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

function sessionsOf(order: any): any[] {
  return Array.isArray(order?.paymentInfo?.sessions) ? order.paymentInfo.sessions : [];
}

function firstSessionValue(order: any, key: string): string | null {
  for (const session of sessionsOf(order)) {
    const value = pickNonEmptyString(session?.[key]);
    if (value) return value;
  }
  return null;
}

function capturedSession(order: any): any | null {
  return (
    sessionsOf(order).find((session) => {
      const status = normalizeLower(session?.status);
      return (
        (status === 'paid' || status === 'success' || status === 'captured') &&
        pickNonEmptyString(session?.razorpayPaymentId)
      );
    }) || null
  );
}

function failedSession(order: any): any | null {
  return (
    sessionsOf(order).find((session) => {
      const status = normalizeLower(session?.status);
      return status === 'failed' || status === 'abandoned' || status === 'expired';
    }) || null
  );
}

function paymentStatusLabel(paymentStatus: unknown): string {
  const status = normalizeLower(paymentStatus);
  if (status === 'paid' || status === 'confirmed' || status === 'captured') return 'Paid';
  if (status === 'partially_paid' || status === 'advance_paid') return 'Partially Paid';
  if (status === 'pending' || status === 'unpaid' || status === 'initiated') return 'Pending';
  if (status === 'failed') return 'Failed';
  if (status === 'refunded') return 'Refunded';
  if (status === 'partially_refunded') return 'Partially Refunded';
  if (!status) return '—';
  return humanizeCode(status) || '—';
}

function mapCancellationReason(reason: unknown): string | null {
  const key = normalizeLower(reason);
  if (!key) return null;
  if (CANCELLATION_REASON_COPY[key]) return CANCELLATION_REASON_COPY[key];
  return sanitizeReasonText(humanizeCode(reason));
}

function mapGatewayDeadReason(gatewayStatus: unknown): string | null {
  const status = normalizeLower(gatewayStatus);
  if (status === 'abandoned') return CANCELLATION_REASON_COPY.checkout_gateway_dismissed;
  if (status === 'expired') return CANCELLATION_REASON_COPY.payment_timeout;
  if (status === 'failed') return 'Online payment failed';
  return null;
}

function isUsablePaymentDisplay(value: any): value is AdminOrderPaymentDisplay {
  if (!value || typeof value !== 'object') return false;
  const kind = String(value.collectionKind || '');
  return (
    (kind === 'settled' || kind === 'due' || kind === 'not_collected') &&
    typeof value.collectionLabel === 'string' &&
    typeof value.razorpayOrderIdDisplay === 'string' &&
    typeof value.razorpayPaymentIdDisplay === 'string' &&
    typeof value.gatewaySessionLabel === 'string' &&
    typeof value.refundStatus === 'string' &&
    typeof value.razorpayRefundIdDisplay === 'string'
  );
}

export function buildAdminOrderPaymentDisplay(order: any): AdminOrderPaymentDisplay {
  const safeOrder = order && typeof order === 'object' ? order : {};
  const billTotalInr = isFiniteNumber(safeOrder.totalAmount) ? roundMoney(safeOrder.totalAmount) : 0;
  const history = Array.isArray(safeOrder.refundHistory) ? safeOrder.refundHistory : [];
  const historyRefundedInr = roundMoney(
    history.reduce((sum: number, row: any) => sum + (Number(row?.amountInr) || 0), 0)
  );
  const returnStatus = normalizeLower(safeOrder.returnInfo?.status);
  const returnAmount = roundMoney(Math.max(0, Number(safeOrder.returnInfo?.refundAmount) || 0));
  let refundedInr = historyRefundedInr;
  if (refundedInr <= MONEY_EPS && returnStatus === 'refunded' && returnAmount > MONEY_EPS) {
    refundedInr = returnAmount;
  }
  let refundStatus: AdminRefundStatus = 'none';
  let refundStatusLabel: string | null = null;
  let refundAmountInr = refundedInr;
  if (returnStatus === 'refund_failed') {
    refundStatus = 'failed';
    refundStatusLabel = 'Failed';
    refundAmountInr = returnAmount > MONEY_EPS ? returnAmount : refundedInr;
  } else if (returnStatus === 'refund_pending') {
    refundStatus = 'pending';
    refundStatusLabel = 'Pending';
    refundAmountInr = returnAmount > MONEY_EPS ? returnAmount : refundedInr;
  } else if (returnStatus === 'refund_unavailable') {
    refundStatus = 'unavailable';
    refundStatusLabel = 'Unavailable';
    refundAmountInr = returnAmount > MONEY_EPS ? returnAmount : refundedInr;
  } else if (
    refundedInr > MONEY_EPS ||
    returnStatus === 'refunded' ||
    normalizeLower(safeOrder.paymentStatus) === 'refunded'
  ) {
    refundStatus = 'processed';
    refundStatusLabel = 'Processed';
    refundAmountInr =
      refundedInr > MONEY_EPS
        ? refundedInr
        : returnAmount > MONEY_EPS
          ? returnAmount
          : roundMoney(Math.max(0, Number(safeOrder.amountPaidInr) || billTotalInr || 0));
  }
  const razorpayRefundId = pickNonEmptyString(
    safeOrder.returnInfo?.refundId,
    history.length ? history[history.length - 1]?.refundId : null
  );

  let remainingPaidInr = 0;
  if (isFiniteNumber(safeOrder.amountPaidInr)) remainingPaidInr = Math.max(0, roundMoney(safeOrder.amountPaidInr));
  else if (isFiniteNumber(safeOrder.paymentInfo?.amountPaidInr)) {
    remainingPaidInr = Math.max(0, roundMoney(safeOrder.paymentInfo.amountPaidInr));
  } else if (normalizeLower(safeOrder.paymentStatus) === 'paid') {
    remainingPaidInr = billTotalInr;
  }

  let amountPaidInr = remainingPaidInr;
  const paymentStatusForPaid = normalizeLower(safeOrder.paymentStatus);
  if (remainingPaidInr > MONEY_EPS) {
    if (refundedInr > MONEY_EPS && paymentStatusForPaid === 'partially_refunded') {
      amountPaidInr = roundMoney(remainingPaidInr + refundedInr);
    }
  } else if (refundedInr > MONEY_EPS) {
    amountPaidInr = refundedInr;
  } else if (paymentStatusForPaid === 'paid' || paymentStatusForPaid === 'refunded') {
    amountPaidInr = billTotalInr;
  }

  const storedDue = isFiniteNumber(safeOrder.balanceDueInr)
    ? Math.max(0, roundMoney(safeOrder.balanceDueInr))
    : null;
  const paymentStatus = normalizeLower(safeOrder.paymentStatus);
  const moneyCaptured =
    amountPaidInr > MONEY_EPS ||
    refundedInr > MONEY_EPS ||
    CAPTURED_PAYMENT_STATUSES.has(paymentStatus);
  const unpaidTerminal =
    !moneyCaptured &&
    (TERMINAL_UNPAID_ORDER_STATUSES.has(normalizeLower(safeOrder.orderStatus)) ||
      paymentStatus === 'failed' ||
      DEAD_GATEWAY_STATUSES.has(normalizeLower(safeOrder.paymentInfo?.status)));

  let collectionKind: AdminPaymentCollectionKind = 'due';
  let collectionLabel = 'Balance due';
  let collectionDueInr = 0;

  if (unpaidTerminal) {
    collectionKind = 'not_collected';
    collectionLabel = 'Not collected';
  } else if (
    refundStatus === 'processed' &&
    (paymentStatus === 'refunded' || remainingPaidInr <= MONEY_EPS)
  ) {
    collectionKind = 'settled';
    collectionLabel = 'Refunded';
  } else if (refundStatus === 'processed' && paymentStatus === 'partially_refunded') {
    collectionKind = 'settled';
    collectionLabel = 'Partially refunded';
  } else if (refundStatus === 'pending' || refundStatus === 'failed' || refundStatus === 'unavailable') {
    collectionKind = 'settled';
    collectionLabel = 'Refund';
  } else if (moneyCaptured) {
    const due = storedDue != null ? storedDue : Math.max(0, roundMoney(billTotalInr - remainingPaidInr));
    if (due > MONEY_EPS) {
      collectionKind = 'due';
      collectionLabel = 'Balance due';
      collectionDueInr = due;
    } else {
      collectionKind = 'settled';
      collectionLabel = 'All clear';
    }
  } else {
    const remainder = Math.max(0, roundMoney(billTotalInr - amountPaidInr));
    const due = storedDue != null && storedDue > MONEY_EPS ? storedDue : remainder;
    if (due > MONEY_EPS) {
      collectionKind = 'due';
      collectionLabel = 'Balance due';
      collectionDueInr = due;
    } else if (billTotalInr <= MONEY_EPS) {
      collectionKind = 'settled';
      collectionLabel = 'All clear';
    } else {
      collectionKind = 'due';
      collectionLabel = 'Balance due';
      collectionDueInr = billTotalInr;
    }
  }

  const paymentInfo = safeOrder.paymentInfo || {};
  const lastFailure = sanitizeReasonText(paymentInfo.lastFailureReason);
  const cancelCopy = mapCancellationReason(paymentInfo.cancellationReason);
  const gatewayCopy = mapGatewayDeadReason(paymentInfo.status);
  const sessionFailure = sanitizeReasonText(failedSession(safeOrder)?.failureReason);

  let notCollectedReason: string | null = null;
  if (unpaidTerminal) {
    notCollectedReason =
      cancelCopy ||
      lastFailure ||
      sessionFailure ||
      gatewayCopy ||
      (normalizeLower(safeOrder.orderStatus) === 'payment_failed' || paymentStatus === 'failed'
        ? 'Online payment was not completed'
        : normalizeLower(safeOrder.orderStatus) === 'cancelled'
          ? 'Order cancelled before payment was collected'
          : 'Payment was not collected');
  } else if (lastFailure) {
    notCollectedReason = `Last payment attempt failed: ${lastFailure}`;
  } else if (sessionFailure) {
    notCollectedReason = `Last payment attempt failed: ${sessionFailure}`;
  }

  const razorpayOrderId = pickNonEmptyString(
    paymentInfo.razorpayOrderId,
    firstSessionValue(safeOrder, 'razorpayOrderId'),
    paymentInfo.lastFailedRazorpayOrderId,
    safeOrder.gatewayReferences?.razorpayOrderId,
    safeOrder.razorpayOrderId
  );

  const captured = capturedSession(safeOrder);
  const razorpayPaymentId = moneyCaptured
    ? pickNonEmptyString(
        paymentInfo.razorpayPaymentId,
        captured?.razorpayPaymentId,
        firstSessionValue(safeOrder, 'razorpayPaymentId'),
        safeOrder.gatewayReferences?.razorpayPaymentId,
        safeOrder.razorpayPaymentId
      )
    : pickNonEmptyString(
        paymentInfo.lastFailedRazorpayPaymentId,
        failedSession(safeOrder)?.razorpayPaymentId,
        paymentInfo.razorpayPaymentId
      );

  const paidAt = moneyCaptured
    ? toIsoOrNull(paymentInfo.paidAt) ||
      toIsoOrNull(captured?.paidAt) ||
      toIsoOrNull(safeOrder.paidAt) ||
      toIsoOrNull(firstSessionValue(safeOrder, 'paidAt'))
    : null;

  let paidAtState: AdminPaymentPaidAtState = 'unpaid';
  if (moneyCaptured && paidAt) paidAtState = 'paid';
  else if (moneyCaptured) paidAtState = 'paid_missing_timestamp';

  const gatewayStatus = normalizeLower(
    paymentInfo.status || failedSession(safeOrder)?.status || sessionsOf(safeOrder)[0]?.status
  );
  let gatewaySessionLabel = 'Awaiting payment';
  let gatewaySessionTone: AdminGatewaySessionTone = 'pending';
  if (moneyCaptured || paymentStatus === 'paid' || paymentStatus === 'partially_paid') {
    if (gatewayStatus === 'authorized') {
      gatewaySessionLabel = 'Authorized';
      gatewaySessionTone = 'pending';
    } else {
      gatewaySessionLabel = 'Success';
      gatewaySessionTone = 'success';
    }
  } else if (gatewayStatus === 'abandoned') {
    gatewaySessionLabel = 'Abandoned (checkout closed)';
    gatewaySessionTone = 'failed';
  } else if (gatewayStatus === 'expired') {
    gatewaySessionLabel = 'Expired';
    gatewaySessionTone = 'failed';
  } else if (gatewayStatus === 'failed' || paymentStatus === 'failed') {
    gatewaySessionLabel = 'Failed';
    gatewaySessionTone = 'failed';
  } else if (gatewayStatus === 'authorized') {
    gatewaySessionLabel = 'Authorized';
    gatewaySessionTone = 'pending';
  } else if (
    gatewayStatus &&
    gatewayStatus !== 'created' &&
    gatewayStatus !== 'pending' &&
    gatewayStatus !== 'initiated' &&
    paymentStatus !== 'pending' &&
    paymentStatus !== 'initiated'
  ) {
    gatewaySessionLabel = humanizeCode(gatewayStatus) || '—';
    gatewaySessionTone = 'neutral';
  }

  return {
    paymentStatusLabel: paymentStatusLabel(safeOrder.paymentStatus),
    amountPaidInr,
    remainingPaidInr,
    refundedInr: refundAmountInr,
    refundStatus,
    refundStatusLabel,
    razorpayRefundId,
    razorpayRefundIdDisplay: razorpayRefundId || (refundStatus === 'none' ? '—' : 'Not available'),
    billTotalInr,
    moneyCaptured,
    collectionKind,
    collectionLabel,
    collectionDueInr,
    showNotCollectedReason: Boolean(notCollectedReason),
    notCollectedReason,
    paidAt,
    paidAtState,
    razorpayOrderId,
    razorpayPaymentId,
    razorpayOrderIdDisplay: razorpayOrderId || 'Not created',
    razorpayPaymentIdDisplay: razorpayPaymentId || 'Not captured',
    gatewaySessionLabel,
    gatewaySessionTone,
  };
}

export function resolveAdminOrderPaymentDisplay(order: any): AdminOrderPaymentDisplay {
  try {
    const backend = order?.paymentDisplay;
    const paymentStatus = normalizeLower(order?.paymentStatus);
    const backendLooksStale =
      isUsablePaymentDisplay(backend) &&
      (paymentStatus === 'refunded' || paymentStatus === 'partially_refunded') &&
      Number(backend.amountPaidInr) <= MONEY_EPS &&
      Number(backend.refundedInr) <= MONEY_EPS;
    if (isUsablePaymentDisplay(backend) && !backendLooksStale) {
      return backend;
    }
    return buildAdminOrderPaymentDisplay(order);
  } catch {
    return buildAdminOrderPaymentDisplay(order || {});
  }
}

export function paymentBadgeClassForStatus(paymentStatus: unknown, fallbackLabel?: string): string {
  const status = normalizeLower(paymentStatus || fallbackLabel);
  if (status === 'paid' || status === 'confirmed' || status === 'captured') {
    return 'text-blue-600 bg-blue-50/80 border-blue-200';
  }
  if (status === 'partially_paid' || status === 'advance_paid' || status === 'partially paid') {
    return 'text-indigo-600 bg-indigo-50/80 border-indigo-200';
  }
  if (status === 'pending' || status === 'unpaid' || status === 'initiated') {
    return 'text-amber-600 bg-amber-50/80 border-amber-200';
  }
  if (status === 'failed') {
    return 'text-rose-600 bg-rose-50/80 border-rose-200';
  }
  if (status === 'refunded' || status === 'partially_refunded' || status === 'partially refunded') {
    return 'text-slate-600 bg-slate-50 border-slate-200';
  }
  return 'text-slate-600 bg-slate-50 border-slate-200';
}

export function gatewaySessionClassForTone(tone: AdminGatewaySessionTone | string | undefined): string {
  if (tone === 'success') return 'font-semibold text-blue-600';
  if (tone === 'failed') return 'font-semibold text-rose-600';
  if (tone === 'pending') return 'font-semibold text-amber-700';
  return 'font-semibold text-slate-700';
}
