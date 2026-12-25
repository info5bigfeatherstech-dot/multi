const PENDING_ONLINE_CHECKOUT_KEY = 'mhm_pending_online_checkout';

export type PendingOnlineCheckout = {
  orderId: string;
  savedAt: number;
};

export function readPendingOnlineCheckout(): PendingOnlineCheckout | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(PENDING_ONLINE_CHECKOUT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const orderId = String(parsed?.orderId || '').trim();
    if (!orderId) return null;
    return {
      orderId,
      savedAt: Number(parsed?.savedAt) || Date.now(),
    };
  } catch {
    return null;
  }
}

export function writePendingOnlineCheckout(orderId: string): void {
  if (typeof window === 'undefined') return;
  const normalized = String(orderId || '').trim();
  if (!normalized) return;
  try {
    localStorage.setItem(
      PENDING_ONLINE_CHECKOUT_KEY,
      JSON.stringify({ orderId: normalized, savedAt: Date.now() })
    );
  } catch {
    // Ignore quota / private-mode storage failures; in-memory state still resumes payment.
  }
}

export function clearPendingOnlineCheckout(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(PENDING_ONLINE_CHECKOUT_KEY);
  } catch {
    // ignore
  }
}

export function pendingOrderIdFromApiError(err: unknown): string {
  if (!err || typeof err !== 'object') return '';
  const anyErr = err as { orderId?: unknown; details?: { orderId?: unknown } };
  return String(anyErr.orderId || anyErr.details?.orderId || '').trim();
}
