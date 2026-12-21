import { adminOrdersApi, adminShippingLabelApi, type LabelSettingsStorefront } from '../../api/adminApi';

export type FulfillmentActionKey =
  | 'accept'
  | 'reject'
  | 'shipNow'
  | 'schedulePickup'
  | 'generateManifest'
  | 'downloadManifest'
  | 'downloadLabel'
  | 'downloadTaxInvoice'
  | 'syncShiprocket'
  | 'refreshTracking'
  | 'retryPickup'
  | 'cancelShipment'
  | 'openShiprocketSupport'
  | 'openShiprocket'
  | 'track'
  | 'openDetail';

export interface OrderOpsView {
  caps: Record<string, boolean>;
  primaryAction: string | null;
  primaryActionLabel: string | null;
  nextStepMessage: string | null;
  blockReasons: Record<string, string>;
  externalLinks: Record<string, string>;
  shippingProvider: string;
  isSameDay: boolean;
}

export interface ShipNowSubstitutePrompt {
  needsSubstitute: true;
  message: string;
  courierId: number | null;
  suggestedName: string;
}

const ACTION_LABELS: Record<string, string> = {
  accept: 'Accept',
  reject: 'Reject',
  shipNow: 'Ship now',
  schedulePickup: 'Schedule pickup',
  generateManifest: 'Generate manifest',
  downloadManifest: 'Download manifest',
  downloadLabel: 'Download label',
  downloadTaxInvoice: 'Tax invoice',
  syncShiprocket: 'Refresh Shiprocket',
  refreshTracking: 'Refresh tracking',
  retryPickup: 'Retry pickup',
  cancelShipment: 'Cancel on Shiprocket',
  openShiprocketSupport: 'Open Shiprocket support',
  openShiprocket: 'Open on Shiprocket',
  track: 'Track',
  openDetail: 'Open order',
};

export const FULFILLMENT_ACTION_ORDER: FulfillmentActionKey[] = [
  'accept',
  'reject',
  'retryPickup',
  'shipNow',
  'schedulePickup',
  'generateManifest',
  'downloadManifest',
  'downloadLabel',
  'syncShiprocket',
  'refreshTracking',
  'cancelShipment',
  'downloadTaxInvoice',
  'openShiprocketSupport',
  'openShiprocket',
  'track',
  'openDetail',
];

export function readOrderOps(source: any): OrderOpsView {
  const ops = source?.shipmentOps && typeof source.shipmentOps === 'object' ? source.shipmentOps : source || {};
  const mode = String(source?.fulfillmentMode || '').toLowerCase();
  return {
    caps: (ops.actionCapabilities && typeof ops.actionCapabilities === 'object'
      ? ops.actionCapabilities
      : source?.actionCapabilities) || {},
    primaryAction: ops.primaryAction || source?.primaryAction || null,
    primaryActionLabel: ops.primaryActionLabel || source?.primaryActionLabel || null,
    nextStepMessage: ops.nextStepMessage || source?.nextStepMessage || null,
    blockReasons: ops.blockReasons || source?.blockReasons || {},
    externalLinks: ops.externalLinks || source?.externalLinks || {},
    shippingProvider: String(source?.shippingProvider || source?.shipmentInfo?.provider || 'shiprocket').toLowerCase(),
    isSameDay: source?.isSameDayOrder === true || mode === 'same_day',
  };
}

export function isActionAllowed(ops: OrderOpsView, key: string): boolean {
  if (ops.isSameDay && key !== 'openDetail' && key !== 'track' && key !== 'downloadTaxInvoice') {
    return false;
  }
  return ops.caps?.[key] === true;
}

export function providerDisplayName(opsOrProvider?: OrderOpsView | string | null): string {
  const provider =
    typeof opsOrProvider === 'string'
      ? opsOrProvider
      : opsOrProvider?.shippingProvider;
  return String(provider || '').toLowerCase() === 'shipmozo' ? 'Shipmozo' : 'Shiprocket';
}

export function providerLabelOptionName(opsOrProvider?: OrderOpsView | string | null): string {
  return `${providerDisplayName(opsOrProvider)} label`;
}

export function fulfillmentActionLabel(ops: OrderOpsView, key: string): string {
  if (ops.primaryAction === key && ops.primaryActionLabel) return ops.primaryActionLabel;
  if (ops.shippingProvider === 'shipmozo' && key === 'syncShiprocket') return 'Refresh Shipmozo';
  if (ops.shippingProvider === 'shipmozo' && key === 'cancelShipment') return 'Cancel on Shipmozo';
  return ACTION_LABELS[key] || key;
}

export function listAllowedActions(ops: OrderOpsView, keys: FulfillmentActionKey[] = FULFILLMENT_ACTION_ORDER): FulfillmentActionKey[] {
  return keys.filter((key) => isActionAllowed(ops, key));
}

function cleanOrderId(orderId: string): string {
  return String(orderId || '').replace(/^#/, '').trim();
}

function apiMessage(result: any, fallback: string): string {
  return String(result?.message || result?.error || fallback);
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function firstBulkResult(data: any, orderId: string) {
  const results = Array.isArray(data?.results) ? data.results : [];
  return results.find((row: any) => String(row?.orderId || '').replace(/^#/, '') === orderId) || results[0] || null;
}

export async function acceptOrder(orderId: string, storefront: LabelSettingsStorefront) {
  const id = cleanOrderId(orderId);
  const data = await adminOrdersApi.bulkConfirm([id], undefined, storefront);
  const row = firstBulkResult(data, id);
  if (!row?.success) throw new Error(apiMessage(row, 'Could not accept this order.'));
  return row;
}

export async function rejectOrder(orderId: string, storefront: LabelSettingsStorefront) {
  const id = cleanOrderId(orderId);
  const data = await adminOrdersApi.bulkCancel([id], undefined, storefront);
  const row = firstBulkResult(data, id);
  if (!row?.success) throw new Error(apiMessage(row, 'Could not reject this order.'));
  return row;
}

export async function shipOrderNow(
  orderId: string,
  storefront: LabelSettingsStorefront,
  substitute?: { courierId?: number | null }
): Promise<{ ok: true; message: string } | ShipNowSubstitutePrompt> {
  const id = cleanOrderId(orderId);
  const ensured = await adminOrdersApi.ensureShipment(id, storefront);
  if (!ensured?.success) {
    throw new Error(apiMessage(ensured, 'Could not create the shipment.'));
  }
  const awb =
    ensured?.order?.shipmentInfo?.awbCode ||
    ensured?.order?.shipmentInfo?.trackingNumber ||
    ensured?.shipment?.awbCode ||
    ensured?.shipment?.awb;
  if (awb) {
    return { ok: true, message: 'Shipment is ready with AWB.' };
  }

  const assigned = await adminOrdersApi.assignShip(
    id,
    substitute
      ? {
          confirmSubstitute: true,
          ...(substitute.courierId ? { courierId: Number(substitute.courierId) } : {}),
        }
      : {},
    storefront
  );
  if (assigned?.code === 'AWB_ALREADY_ASSIGNED') {
    return { ok: true, message: assigned.message || 'AWB already assigned.' };
  }
  if (assigned?.code === 'QUOTED_COURIER_UNAVAILABLE' || assigned?.code === 'NO_ALTERNATE_COURIER') {
    const suggested = assigned.suggestedCourier || {};
    const courierId = Number(suggested.courierId || suggested.id || assigned.courierId);
    return {
      needsSubstitute: true,
      message:
        assigned.message ||
        'Checkout courier is unavailable. Assign the suggested courier? Customer total will not change.',
      courierId: Number.isFinite(courierId) && courierId > 0 ? courierId : null,
      suggestedName: String(suggested.courierName || suggested.name || 'suggested courier'),
    };
  }
  if (!assigned?.success) {
    throw new Error(apiMessage(assigned, 'Could not assign AWB.'));
  }
  return { ok: true, message: assigned.message || 'AWB assigned.' };
}

export async function scheduleOrderPickup(
  orderId: string,
  pickupDate: string,
  storefront: LabelSettingsStorefront
) {
  const result = await adminOrdersApi.schedulePickup(orderId, pickupDate, storefront);
  if (!result?.success) throw new Error(apiMessage(result, 'Could not schedule pickup.'));
  return result;
}

export async function syncOrderProvider(orderId: string, storefront: LabelSettingsStorefront) {
  const result = await adminOrdersApi.syncShiprocket(orderId, storefront);
  if (!result?.success) throw new Error(apiMessage(result, 'Could not refresh courier status.'));
  return result;
}

export async function generateOrderManifest(orderId: string, storefront: LabelSettingsStorefront) {
  const result = await adminOrdersApi.generateManifest(orderId, storefront);
  if (!result?.success) throw new Error(apiMessage(result, 'Could not generate manifest.'));
  return result;
}

export async function downloadOrderManifest(orderId: string, storefront: LabelSettingsStorefront) {
  const { blob, filename } = await adminOrdersApi.downloadManifestFile(orderId, storefront);
  triggerBlobDownload(blob, filename);
}

export async function downloadOrderLabel(
  orderId: string,
  labelSource: 'custom' | 'provider',
  storefront: LabelSettingsStorefront
) {
  const { blob, filename } = await adminShippingLabelApi.downloadLabelFile(orderId, {
    labelSource,
    storefront,
  });
  triggerBlobDownload(blob, filename);
}

export async function openOrderInvoice(
  orderId: string,
  storefront: LabelSettingsStorefront,
  preview?: Window | null
) {
  const blob = await adminOrdersApi.downloadInvoiceHtml(orderId, storefront);
  const url = URL.createObjectURL(new Blob([blob], { type: 'text/html' }));
  if (preview && !preview.closed) {
    preview.location.href = url;
  } else {
    const opened = window.open(url, '_blank', 'noopener,noreferrer');
    if (!opened) triggerBlobDownload(blob, `invoice-${cleanOrderId(orderId)}.html`);
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function retryOrderPickup(orderId: string, storefront: LabelSettingsStorefront) {
  const result = await adminOrdersApi.retryPickup(orderId, storefront);
  if (!result?.success) throw new Error(apiMessage(result, 'Could not retry pickup.'));
  return result;
}

export async function cancelOrderShipment(orderId: string, storefront: LabelSettingsStorefront) {
  const result = await adminOrdersApi.cancelShipment(orderId, storefront);
  if (!result?.success) throw new Error(apiMessage(result, 'Could not cancel shipment.'));
  return result;
}

export function openExternalLink(ops: OrderOpsView, key: 'openShiprocketSupport' | 'openShiprocket') {
  const links = ops.externalLinks || {};
  const url =
    key === 'openShiprocketSupport'
      ? links.shiprocketSupportUrl || links.createTicketUrl || links.shiprocketOrderUrl
      : links.shiprocketOrderUrl || links.shiprocketSupportUrl;
  if (!url) throw new Error('Courier link is not available for this order.');
  window.open(url, '_blank', 'noopener,noreferrer');
}
