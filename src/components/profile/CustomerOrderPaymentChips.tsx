import React from 'react';
import {
  formatInr,
  type CustomerOrderPaymentDisplay,
} from '../../utils/customerOrderPaymentDisplay';

function statusClass(statusKey: string): string {
  if (statusKey === 'partially_paid' || statusKey === 'cod' || statusKey === 'unpaid') {
    return 'bg-amber-50 text-amber-800 border-amber-200';
  }
  if (statusKey === 'refund_failed' || statusKey === 'failed') {
    return 'bg-rose-50 text-rose-800 border-rose-200';
  }
  if (statusKey === 'refunded' || statusKey === 'refund_pending' || statusKey === 'partially_refunded') {
    return 'bg-sky-50 text-sky-800 border-sky-200';
  }
  return 'bg-emerald-50 text-emerald-800 border-emerald-200';
}

function SummaryRow({
  label,
  value,
  emphasize = false,
}: {
  label: string;
  value: string;
  emphasize?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4 text-sm">
      <span className="text-slate-500 shrink-0">{label}</span>
      <span className={`font-bold text-right break-all ${emphasize ? 'text-navy' : 'text-slate-800'}`}>{value}</span>
    </div>
  );
}

function refundStatusText(display: CustomerOrderPaymentDisplay): string | null {
  if (display.refundStatus === 'processed') return 'Processed';
  if (display.refundStatus === 'pending' || display.refundStatus === 'pending_settlement') return 'Pending';
  if (display.refundStatus === 'failed') return 'Failed';
  if (display.refundStatus === 'unavailable') return 'Unavailable';
  return null;
}

export const CustomerOrderPaymentChips: React.FC<{
  display: CustomerOrderPaymentDisplay | null | undefined;
  paymentPending?: boolean;
  variant?: 'compact' | 'detail';
  sameDayRiderChargeLabel?: string | null;
}> = ({ display, paymentPending = false, variant = 'compact', sameDayRiderChargeLabel = null }) => {
  if (paymentPending) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
        Payment is pending. Complete payment to place this order.
      </div>
    );
  }

  if (!display) return null;

  const dueLabel = display.modeKey === 'cod' || display.modeKey === 'advance_cod' ? 'COD to pay' : display.dueLabel;
  const statusText = refundStatusText(display);
  const showRefund = display.refundStatus !== 'none' && display.refundAmountInr > 0.01;

  if (variant === 'compact') {
    return (
      <div className="space-y-1">
        <span className={`inline-flex text-[11px] font-bold px-2 py-0.5 rounded-full border ${statusClass(display.statusKey)}`}>
          {display.statusLabel}
        </span>
        <p className="text-xs font-semibold text-navy leading-relaxed">
          {showRefund
            ? `Refund ₹${formatInr(display.refundAmountInr)}${statusText ? ` · ${statusText}` : ''}`
            : display.amountPaidInr > 0.01
              ? `Paid ₹${formatInr(display.amountPaidInr)}`
              : 'Paid ₹0.00'}
          {!showRefund && display.showDue ? ` · ${dueLabel} ₹${formatInr(display.balanceDueInr)}` : ''}
        </p>
        {sameDayRiderChargeLabel ? (
          <p className="text-[11px] font-bold text-amber-900 leading-relaxed">
            {sameDayRiderChargeLabel}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-4 py-4 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-navy">Payment</p>
          <p className="text-xs text-slate-500 mt-0.5">{display.modeLabel}</p>
        </div>
        <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${statusClass(display.statusKey)}`}>
          {display.statusLabel}
        </span>
      </div>
      <div className="space-y-2.5 pt-1 border-t border-slate-100">
        <SummaryRow label="Amount paid" value={`₹${formatInr(display.amountPaidInr)}`} emphasize />
        {display.showDue ? (
          <SummaryRow label={dueLabel} value={`₹${formatInr(display.balanceDueInr)}`} emphasize />
        ) : null}
        {showRefund ? (
          <>
            <SummaryRow label="Refund amount" value={`₹${formatInr(display.refundAmountInr)}`} emphasize />
            <SummaryRow label="Refund status" value={statusText || display.refundLabel || '—'} />
            {display.razorpayRefundId ? (
              <SummaryRow label="Razorpay refund ID" value={display.razorpayRefundId} />
            ) : null}
          </>
        ) : null}
      </div>
      {display.refundMessage ? (
        <p className="text-xs leading-relaxed text-slate-600 bg-slate-50 border border-slate-100 rounded-xl px-3 py-2">
          {display.refundMessage}
        </p>
      ) : null}
    </div>
  );
};
