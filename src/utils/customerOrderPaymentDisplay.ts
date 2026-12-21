export interface CustomerOrderPaymentDisplay {
  modeKey: string;
  modeLabel: string;
  statusKey: string;
  statusLabel: string;
  billTotalInr: number;
  amountPaidInr: number;
  remainingPaidInr: number;
  balanceDueInr: number;
  dueLabel: string;
  showDue: boolean;
  refundStatus: string;
  refundAmountInr: number;
  razorpayRefundId: string | null;
  refundLabel: string | null;
  refundMessage: string | null;
  pendingSettlementRefundInr: number;
  listSummary: string;
  isProductReturn: boolean;
}

const MONEY_EPS = 0.01;

function lower(value: unknown): string {
  return String(value || '')
    .trim()
    .toLowerCase();
}

function roundMoney2(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function sumRefundHistoryInr(order: any): number {
  return roundMoney2(
    (Array.isArray(order?.refundHistory) ? order.refundHistory : []).reduce(
      (sum: number, row: any) => sum + (Number(row?.amountInr) || 0),
      0,
    ),
  );
}

export function isCancellationRefundInfo(returnInfo: any): boolean {
  return lower(returnInfo?.refundContext) === 'cancellation';
}

export function isProductReturnInfo(returnInfo: any): boolean {
  if (!returnInfo || typeof returnInfo !== 'object') return false;
  const status = lower(returnInfo.status);
  if (!status || status === 'closed') return false;
  if (isCancellationRefundInfo(returnInfo)) return false;
  if (lower(returnInfo.refundContext) === 'product_return') return true;
  return (
    ['requested', 'approved', 'rejected', 'approval_failed', 'received', 'qc_passed', 'refunded'].includes(status) ||
    status.includes('transit') ||
    status.includes('pickup')
  );
}

function isUsableDisplay(value: any): value is CustomerOrderPaymentDisplay {
  return Boolean(
    value &&
      typeof value === 'object' &&
      typeof value.modeLabel === 'string' &&
      typeof value.statusLabel === 'string' &&
      Number.isFinite(Number(value.amountPaidInr)) &&
      Number.isFinite(Number(value.balanceDueInr)) &&
      typeof value.refundStatus === 'string' &&
      'razorpayRefundId' in value,
  );
}

function pickRefundId(order: any): string | null {
  const history = Array.isArray(order?.refundHistory) ? order.refundHistory : [];
  const fromHistory = history.length ? String(history[history.length - 1]?.refundId || '').trim() : '';
  const fromReturn = String(order?.returnInfo?.refundId || '').trim();
  return fromReturn || fromHistory || null;
}

export function buildCustomerOrderPaymentDisplay(order: any): CustomerOrderPaymentDisplay {
  const safeOrder = order && typeof order === 'object' ? order : {};
  const billTotalInr = roundMoney2(Math.max(0, Number(safeOrder.totalAmount ?? safeOrder.total) || 0));
  const method = lower(safeOrder.paymentInfo?.method || safeOrder.paymentMethod);
  const splitMode = lower(safeOrder.paymentInfo?.splitMode);
  const balanceCollection = lower(safeOrder.paymentInfo?.balanceCollectionMethod);

  let modeKey = 'online';
  let     modeLabel = 'Online';
  if (method === 'cod') {
    modeKey = 'cod';
    modeLabel = 'COD';
  } else if (splitMode === 'advance' && balanceCollection === 'cod') {
    modeKey = 'advance_cod';
    modeLabel = 'Advance + COD';
  } else if (splitMode === 'advance') {
    modeKey = 'advance_online';
    modeLabel = 'Advance + online';
  }

  const paymentStatus = lower(safeOrder.paymentStatus);
  const orderStatus = lower(safeOrder.orderStatus || safeOrder.status);
  let remainingPaidInr = roundMoney2(Math.max(0, Number(safeOrder.amountPaidInr) || 0));
  const historyRefundedPreview = sumRefundHistoryInr(safeOrder);
  const returnRefundedPreview =
    lower(safeOrder.returnInfo?.status) === 'refunded'
      ? roundMoney2(Math.max(0, Number(safeOrder.returnInfo?.refundAmount) || 0))
      : 0;
  if (
    remainingPaidInr <= MONEY_EPS &&
    paymentStatus === 'paid' &&
    billTotalInr > MONEY_EPS &&
    historyRefundedPreview <= MONEY_EPS &&
    returnRefundedPreview <= MONEY_EPS
  ) {
    remainingPaidInr = billTotalInr;
  }

  const historyRefundedInr = sumRefundHistoryInr(safeOrder);
  const returnInfo = safeOrder.returnInfo || {};
  const returnStatus = lower(returnInfo.status);
  const returnAmount = roundMoney2(Math.max(0, Number(returnInfo.refundAmount) || 0));
  const cancellationRefund = isCancellationRefundInfo(returnInfo);
  let refundedInr = historyRefundedInr;
  if (refundedInr <= MONEY_EPS && returnStatus === 'refunded' && returnAmount > MONEY_EPS) {
    refundedInr = returnAmount;
  }

  let refundStatus = 'none';
  let refundAmountInr = refundedInr;
  let refundLabel: string | null = null;
  let refundMessage: string | null = null;

  if (cancellationRefund && returnStatus === 'refund_failed') {
    refundStatus = 'failed';
    refundAmountInr = returnAmount > MONEY_EPS ? returnAmount : refundedInr;
    refundLabel = 'Refund failed';
    refundMessage =
      refundAmountInr > MONEY_EPS
        ? `Refund of ₹${refundAmountInr.toFixed(2)} could not be completed. Support will follow up.`
        : 'Refund could not be completed. Support will follow up.';
  } else if (cancellationRefund && (returnStatus === 'refund_pending' || returnStatus === 'refund_unavailable')) {
    refundStatus = returnStatus === 'refund_unavailable' ? 'unavailable' : 'pending';
    refundAmountInr = returnAmount > MONEY_EPS ? returnAmount : refundedInr;
    refundLabel = returnStatus === 'refund_unavailable' ? 'Refund unavailable' : 'Refund pending';
    refundMessage =
      refundAmountInr > MONEY_EPS
        ? `Refund of ₹${refundAmountInr.toFixed(2)} is ${
            returnStatus === 'refund_unavailable' ? 'not available automatically' : 'being processed'
          }.`
        : 'Refund is being processed.';
  } else if (
    refundedInr > MONEY_EPS ||
    (returnStatus === 'refunded' && returnAmount > MONEY_EPS) ||
    paymentStatus === 'refunded'
  ) {
    refundStatus = 'processed';
    refundAmountInr =
      refundedInr > MONEY_EPS
        ? refundedInr
        : returnAmount > MONEY_EPS
          ? returnAmount
          : roundMoney2(Math.max(0, Number(safeOrder.amountPaidInr) || billTotalInr || 0));
    refundLabel = 'Refund processed';
    refundMessage = `₹${refundAmountInr.toFixed(2)} has been refunded to the original payment method.`;
  }

  let pendingSettlementRefundInr = 0;
  if (
    safeOrder.paymentInfo?.oosShippingSettlement?.pending === true &&
    orderStatus !== 'cancelled' &&
    remainingPaidInr > billTotalInr + MONEY_EPS
  ) {
    pendingSettlementRefundInr = roundMoney2(remainingPaidInr - billTotalInr);
    if (refundStatus === 'none') {
      refundStatus = 'pending_settlement';
      refundAmountInr = pendingSettlementRefundInr;
      refundLabel = 'Refund after shipment booking';
      refundMessage = `₹${pendingSettlementRefundInr.toFixed(2)} will be refunded after the shipment is booked.`;
    }
  }

  let amountPaidInr = remainingPaidInr;
  if (amountPaidInr <= MONEY_EPS && refundStatus === 'processed' && refundAmountInr > MONEY_EPS) {
    amountPaidInr = refundAmountInr;
  } else if (refundedInr > MONEY_EPS) {
    if (remainingPaidInr <= MONEY_EPS) {
      amountPaidInr = refundedInr;
    } else if (
      remainingPaidInr + MONEY_EPS >= refundedInr &&
      (paymentStatus === 'refunded' || orderStatus === 'cancelled')
    ) {
      amountPaidInr = remainingPaidInr;
    } else {
      amountPaidInr = roundMoney2(remainingPaidInr + refundedInr);
    }
  }

  const cancelled = orderStatus === 'cancelled';
  let balanceDueInr = 0;
  if (!cancelled && paymentStatus !== 'refunded') {
    const storedDue = Number(safeOrder.balanceDueInr);
    if (Number.isFinite(storedDue)) {
      balanceDueInr = roundMoney2(Math.max(0, storedDue));
    } else {
      balanceDueInr = roundMoney2(Math.max(0, billTotalInr - remainingPaidInr));
    }
    if (modeKey === 'cod' && balanceDueInr <= MONEY_EPS && billTotalInr > MONEY_EPS && paymentStatus !== 'paid') {
      balanceDueInr = billTotalInr;
    }
  }

  let statusKey = 'unpaid';
  let statusLabel = 'Payment pending';
  if (paymentStatus === 'refunded' || (cancelled && refundStatus === 'processed' && balanceDueInr <= MONEY_EPS)) {
    statusKey = 'refunded';
    statusLabel = 'Refunded';
  } else if (refundStatus === 'failed') {
    statusKey = 'refund_failed';
    statusLabel = 'Refund failed';
  } else if (refundStatus === 'pending' || refundStatus === 'unavailable') {
    statusKey = 'refund_pending';
    statusLabel = refundLabel || 'Refund pending';
  } else if (paymentStatus === 'partially_refunded' || refundStatus === 'processed') {
    statusKey = 'partially_refunded';
    statusLabel = 'Partially refunded';
  } else if (paymentStatus === 'partially_paid' || (amountPaidInr > MONEY_EPS && balanceDueInr > MONEY_EPS)) {
    statusKey = 'partially_paid';
    statusLabel = 'Partially paid';
  } else if (
    paymentStatus === 'paid' ||
    (amountPaidInr > MONEY_EPS && balanceDueInr <= MONEY_EPS && modeKey !== 'cod')
  ) {
    statusKey = 'paid';
    statusLabel = 'Fully paid';
  } else if (modeKey === 'cod') {
    statusKey = 'cod';
    statusLabel = 'Pay on delivery';
  } else if (paymentStatus === 'failed') {
    statusKey = 'failed';
    statusLabel = 'Payment failed';
  }

  const dueLabel = modeKey === 'cod' || modeKey === 'advance_cod' ? 'Pay on delivery' : 'Balance due';
  const listParts: string[] = [];
  if (amountPaidInr > MONEY_EPS) listParts.push(`Paid ₹${amountPaidInr.toFixed(2)}`);
  if (balanceDueInr > MONEY_EPS) listParts.push(`${dueLabel} ₹${balanceDueInr.toFixed(2)}`);
  if (refundStatus === 'processed' && refundAmountInr > MONEY_EPS) {
    listParts.push(`Refunded ₹${refundAmountInr.toFixed(2)}`);
  } else if (refundLabel) {
    listParts.push(refundLabel);
  }

  return {
    modeKey,
    modeLabel,
    statusKey,
    statusLabel,
    billTotalInr,
    amountPaidInr,
    remainingPaidInr,
    balanceDueInr,
    dueLabel,
    showDue: balanceDueInr > MONEY_EPS,
    refundStatus,
    refundAmountInr,
    razorpayRefundId: pickRefundId(safeOrder),
    refundLabel,
    refundMessage,
    pendingSettlementRefundInr,
    listSummary: listParts.join(' · '),
    isProductReturn: isProductReturnInfo(safeOrder.returnInfo),
  };
}

function shortModeLabel(modeKey: string, fallback: string): string {
  if (modeKey === 'cod') return 'COD';
  if (modeKey === 'advance_cod') return 'Advance + COD';
  if (modeKey === 'advance_online') return 'Advance + online';
  if (modeKey === 'online') return 'Online';
  return fallback;
}

export function resolveCustomerOrderPaymentDisplay(order: any): CustomerOrderPaymentDisplay {
  const source = order?.raw && typeof order.raw === 'object' ? { ...order.raw, ...order } : order;
  const built = buildCustomerOrderPaymentDisplay(source);
  if (isUsableDisplay(order?.customerPaymentDisplay)) {
    return {
      ...order.customerPaymentDisplay,
      modeLabel: shortModeLabel(order.customerPaymentDisplay.modeKey, order.customerPaymentDisplay.modeLabel),
      razorpayRefundId: order.customerPaymentDisplay.razorpayRefundId || built.razorpayRefundId,
    };
  }
  return built;
}

export function formatInr(amount: number): string {
  return roundMoney2(amount).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}
