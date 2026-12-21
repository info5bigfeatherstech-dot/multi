export interface CustomerCheckoutState {
  paymentPending: boolean;
  canRetryPayment: boolean;
  paymentWindowExpired: boolean;
  paymentHoldExpiresAt: string | null;
  customerStatusLabel: string | null;
}

function lower(value: unknown): string {
  return String(value || '')
    .trim()
    .toLowerCase();
}

export function resolveCustomerCheckoutState(order: any): CustomerCheckoutState {
  const fromApi = order?.customerCheckout;
  if (fromApi && typeof fromApi === 'object' && typeof fromApi.paymentPending === 'boolean') {
    return {
      paymentPending: Boolean(fromApi.paymentPending),
      canRetryPayment: Boolean(fromApi.canRetryPayment),
      paymentWindowExpired: Boolean(fromApi.paymentWindowExpired),
      paymentHoldExpiresAt: fromApi.paymentHoldExpiresAt || order?.paymentHoldExpiresAt || null,
      customerStatusLabel: fromApi.customerStatusLabel || null,
    };
  }

  const method = lower(order?.paymentInfo?.method || order?.paymentMethod);
  const paid = Number(order?.amountPaidInr || 0);
  const paymentStatus = lower(order?.paymentStatus);
  const orderStatus = lower(order?.orderStatus || order?.status);
  const captured =
    paid > 0.01 ||
    paymentStatus === 'paid' ||
    paymentStatus === 'partially_paid' ||
    paymentStatus === 'refunded' ||
    paymentStatus === 'partially_refunded';
  const paymentPending =
    method !== 'cod' &&
    !captured &&
    paid <= 0.01 &&
    (orderStatus === 'pending' || orderStatus === 'payment_failed') &&
    (paymentStatus === 'pending' || paymentStatus === 'failed' || paymentStatus === 'initiated' || !paymentStatus);

  const holdRaw = order?.paymentHoldExpiresAt;
  const holdMs = holdRaw ? new Date(holdRaw).getTime() : NaN;
  const paymentWindowExpired = paymentPending && Number.isFinite(holdMs) && holdMs <= Date.now();

  return {
    paymentPending,
    canRetryPayment: paymentPending && !paymentWindowExpired,
    paymentWindowExpired,
    paymentHoldExpiresAt: holdRaw || null,
    customerStatusLabel: paymentPending
      ? paymentWindowExpired
        ? 'Payment window expired'
        : 'Payment pending'
      : null,
  };
}

export function formatPaymentHoldDeadline(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}
