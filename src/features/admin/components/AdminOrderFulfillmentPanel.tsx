import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import type { LabelSettingsStorefront } from '../../../api/adminApi';
import { adminOrdersApi } from '../../../api/adminApi';
import {
  acceptOrder,
  cancelOrderShipment,
  downloadOrderLabel,
  downloadOrderManifest,
  fulfillmentActionLabel,
  generateOrderManifest,
  isActionAllowed,
  listAllowedActions,
  openExternalLink,
  openOrderInvoice,
  providerLabelOptionName,
  readOrderOps,
  rejectOrder,
  retryOrderPickup,
  scheduleOrderPickup,
  shipOrderNow,
  syncOrderProvider,
  type FulfillmentActionKey,
} from '../adminFulfillmentActions';

type Storefront = LabelSettingsStorefront;

interface AdminOrderFulfillmentPanelProps {
  order: any;
  orderId: string;
  storefront?: Storefront;
  variant?: 'detail' | 'row';
  onChanged?: () => void | Promise<void>;
  onOpenDetail?: () => void;
  hideKeys?: FulfillmentActionKey[];
}

function todayYmd(): string {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
}

export const AdminOrderFulfillmentPanel: React.FC<AdminOrderFulfillmentPanelProps> = ({
  order,
  orderId,
  storefront = 'ecomm',
  variant = 'detail',
  onChanged,
  onOpenDetail,
  hideKeys = [],
}) => {
  const ops = useMemo(() => readOrderOps(order), [order]);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirm, setConfirm] = useState<{ key: FulfillmentActionKey; title: string; body: string } | null>(null);
  const [pickupOpen, setPickupOpen] = useState(false);
  const [pickupDate, setPickupDate] = useState(todayYmd());
  const [allowedDates, setAllowedDates] = useState<string[]>([]);
  const [labelOpen, setLabelOpen] = useState(false);
  const [substitute, setSubstitute] = useState<{ message: string; courierId: number | null; suggestedName: string } | null>(null);

  const detailKeys: FulfillmentActionKey[] = [
    'accept',
    'reject',
    'shipNow',
    'schedulePickup',
    'generateManifest',
    'downloadManifest',
    'downloadLabel',
    'downloadTaxInvoice',
    'syncShiprocket',
    'refreshTracking',
    'retryPickup',
    'cancelShipment',
    'openShiprocketSupport',
    'openShiprocket',
  ];
  const rowKeys: FulfillmentActionKey[] = detailKeys;
  const allowed = listAllowedActions(ops, variant === 'row' ? rowKeys : detailKeys).filter(
    (key) => !hideKeys.includes(key)
  );
  const primary =
    (ops.primaryAction && allowed.includes(ops.primaryAction as FulfillmentActionKey)
      ? (ops.primaryAction as FulfillmentActionKey)
      : allowed[0]) || null;
  const menuActions = allowed.filter((key) => key !== primary);

  useEffect(() => {
    if (!pickupOpen) return;
    let active = true;
    adminOrdersApi
      .getPickupCalendar({ daysAhead: 45 }, storefront)
      .then((res) => {
        if (!active) return;
        const dates = Array.isArray(res?.calendar?.allowedDates) ? res.calendar.allowedDates : [];
        setAllowedDates(dates);
        const preferred = res?.calendar?.defaultDate;
        if (preferred && (dates.length === 0 || dates.includes(preferred))) setPickupDate(preferred);
        else if (dates[0]) setPickupDate(dates[0]);
      })
      .catch(() => {
        if (active) setAllowedDates([]);
      });
    return () => {
      active = false;
    };
  }, [pickupOpen, storefront]);

  const refresh = async () => {
    await onChanged?.();
  };

  const run = async (key: FulfillmentActionKey) => {
    if (busyKey) return;
    if (key === 'schedulePickup') {
      setPickupOpen(true);
      setMenuOpen(false);
      return;
    }
    if (key === 'downloadLabel') {
      setLabelOpen(true);
      setMenuOpen(false);
      return;
    }
    if (key === 'accept') {
      setConfirm({
        key,
        title: 'Accept this order?',
        body: 'The order will move to fulfillment. Confirm only after items and address look correct.',
      });
      return;
    }
    if (key === 'reject') {
      setConfirm({
        key,
        title: 'Reject this pending order?',
        body: 'Stock will be restored. This does not use customer cancel.',
      });
      return;
    }
    if (key === 'cancelShipment') {
      setConfirm({
        key,
        title: ops.shippingProvider === 'shipmozo' ? 'Cancel on Shipmozo?' : 'Cancel on Shiprocket?',
        body: 'This cancels the courier booking only. The order stays open, and Ship now may be needed again.',
      });
      return;
    }
    if (key === 'downloadTaxInvoice') {
      const preview = window.open('about:blank', '_blank');
      await execute(key, { preview });
      return;
    }
    await execute(key);
  };

  const execute = async (
    key: FulfillmentActionKey,
    extra?: { courierId?: number | null; labelSource?: 'custom' | 'provider'; preview?: Window | null }
  ) => {
    setBusyKey(key);
    setMenuOpen(false);
    try {
      if (key === 'accept') {
        await acceptOrder(orderId, storefront);
        toast.success('Order accepted');
      } else if (key === 'reject') {
        await rejectOrder(orderId, storefront);
        toast.success('Order rejected');
      } else if (key === 'shipNow') {
        const result = await shipOrderNow(
          orderId,
          storefront,
          extra ? { courierId: extra.courierId } : undefined
        );
        if ('needsSubstitute' in result) {
          setSubstitute({
            message: result.message,
            courierId: result.courierId,
            suggestedName: result.suggestedName,
          });
          return;
        }
        toast.success(result.message);
      } else if (key === 'schedulePickup') {
        const result = await scheduleOrderPickup(orderId, pickupDate, storefront);
        toast.success(result?.message || 'Pickup scheduled');
        setPickupOpen(false);
      } else if (key === 'generateManifest') {
        await generateOrderManifest(orderId, storefront);
        toast.success('Manifest generated');
      } else if (key === 'downloadManifest') {
        await downloadOrderManifest(orderId, storefront);
        toast.success('Manifest downloaded');
      } else if (key === 'downloadLabel') {
        await downloadOrderLabel(orderId, extra?.labelSource || 'custom', storefront);
        toast.success(extra?.labelSource === 'provider' ? 'Provider label downloaded' : 'Custom label downloaded');
        setLabelOpen(false);
      } else if (key === 'downloadTaxInvoice') {
        await openOrderInvoice(orderId, storefront, extra?.preview);
      } else if (key === 'syncShiprocket' || key === 'refreshTracking') {
        if (isActionAllowed(ops, 'syncShiprocket')) {
          await syncOrderProvider(orderId, storefront);
          toast.success(ops.shippingProvider === 'shipmozo' ? 'Shipmozo refreshed' : 'Shiprocket refreshed');
        } else {
          toast.success('Tracking refreshed');
        }
      } else if (key === 'retryPickup') {
        await retryOrderPickup(orderId, storefront);
        toast.success('Pickup retry requested');
      } else if (key === 'cancelShipment') {
        await cancelOrderShipment(orderId, storefront);
        toast.success('Shipment cancelled');
      } else if (key === 'openShiprocketSupport' || key === 'openShiprocket') {
        openExternalLink(ops, key);
        return;
      } else if (key === 'openDetail' || key === 'track') {
        onOpenDetail?.();
        return;
      }
      await refresh();
    } catch (err: any) {
      extra?.preview?.close();
      toast.error(err?.message || 'Action failed');
    } finally {
      setBusyKey(null);
      setConfirm(null);
    }
  };

  if (!order || allowed.length === 0) {
    if (variant === 'detail' && ops.nextStepMessage) {
      return <p className="text-xs text-slate-500">{ops.nextStepMessage}</p>;
    }
    return null;
  }

  const buttonClass =
    variant === 'row'
      ? 'px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold disabled:opacity-50'
      : 'px-4 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold disabled:opacity-50';

  return (
    <div className={variant === 'detail' ? 'space-y-2' : 'relative'} onClick={(e) => e.stopPropagation()}>
      {variant === 'detail' && ops.nextStepMessage ? (
        <p className="text-xs text-slate-500">{ops.nextStepMessage}</p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {variant === 'detail'
          ? (
            <>
              {primary ? (
                <button
                  type="button"
                  disabled={Boolean(busyKey)}
                  onClick={() => run(primary)}
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold disabled:opacity-50"
                >
                  {busyKey === primary ? 'Working...' : fulfillmentActionLabel(ops, primary)}
                </button>
              ) : null}
              {allowed.filter((key) => key !== primary && !(primary === 'generateManifest' && key === 'downloadManifest') && !(primary === 'downloadManifest' && key === 'generateManifest')).map((key) => (
                <button
                  key={key}
                  type="button"
                  disabled={Boolean(busyKey)}
                  title={ops.blockReasons?.[key] || undefined}
                  onClick={() => run(key)}
                  className={
                    key === 'reject' || key === 'cancelShipment'
                      ? 'px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold disabled:opacity-50'
                      : 'px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-800 text-xs font-bold disabled:opacity-50'
                  }
                >
                  {busyKey === key ? 'Working...' : fulfillmentActionLabel(ops, key)}
                </button>
              ))}
            </>
          )
          : (
            <>
              {primary ? (
                <button
                  type="button"
                  disabled={Boolean(busyKey)}
                  onClick={() => run(primary)}
                  className={buttonClass}
                >
                  {busyKey === primary ? '...' : fulfillmentActionLabel(ops, primary)}
                </button>
              ) : null}
              {menuActions.length > 0 ? (
                <div className="relative">
                  <button
                    type="button"
                    disabled={Boolean(busyKey)}
                    onClick={() => setMenuOpen((open) => !open)}
                    className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600"
                    aria-label="More order actions"
                  >
                    {busyKey ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                  {menuOpen ? (
                    <div className="absolute right-0 z-20 mt-1 w-48 rounded-xl border border-slate-200 bg-white shadow-lg py-1">
                      {menuActions.map((key) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => run(key)}
                          className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          {fulfillmentActionLabel(ops, key)}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </>
          )}
      </div>

      {confirm ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl space-y-3">
            <h3 className="text-sm font-bold text-slate-900">{confirm.title}</h3>
            <p className="text-xs text-slate-600 leading-relaxed">{confirm.body}</p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirm(null)}
                className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-bold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(busyKey)}
                onClick={() => execute(confirm.key)}
                className="px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold disabled:opacity-50"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {substitute ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Assign another courier?</h3>
            <p className="text-xs text-slate-600 leading-relaxed">{substitute.message}</p>
            <p className="text-xs text-slate-500">Suggested: {substitute.suggestedName}. Customer total stays the same.</p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSubstitute(null)}
                className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-bold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(busyKey)}
                onClick={async () => {
                  const courierId = substitute.courierId;
                  setSubstitute(null);
                  await execute('shipNow', { courierId });
                }}
                className="px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold disabled:opacity-50"
              >
                Assign courier
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {pickupOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Schedule pickup</h3>
            {allowedDates.length > 0 ? (
              <select
                value={pickupDate}
                onChange={(e) => setPickupDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                {allowedDates.map((date) => (
                  <option key={date} value={date}>
                    {date}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="date"
                min={todayYmd()}
                value={pickupDate}
                onChange={(e) => setPickupDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            )}
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPickupOpen(false)}
                className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-bold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(busyKey) || !/^\d{4}-\d{2}-\d{2}$/.test(pickupDate)}
                onClick={() => execute('schedulePickup')}
                className="px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold disabled:opacity-50"
              >
                Schedule
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {labelOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Download label</h3>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={Boolean(busyKey)}
                onClick={() => execute('downloadLabel', { labelSource: 'custom' })}
                className="px-3 py-2 rounded-lg bg-[#A44101] text-white text-xs font-bold disabled:opacity-50"
              >
                Custom label
              </button>
              <button
                type="button"
                disabled={Boolean(busyKey)}
                onClick={() => execute('downloadLabel', { labelSource: 'provider' })}
                className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 disabled:opacity-50"
              >
                {providerLabelOptionName(ops)}
              </button>
            </div>
            <button
              type="button"
              onClick={() => setLabelOpen(false)}
              className="text-xs font-bold text-slate-500"
            >
              Close
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
};
