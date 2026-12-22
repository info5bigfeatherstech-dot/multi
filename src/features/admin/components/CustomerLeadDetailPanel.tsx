import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Phone,
  Mail,
  ShoppingBag,
  Heart,
  Clock,
  CalendarClock,
  Package,
  Loader2,
  RefreshCw,
  MessageCircle,
} from 'lucide-react';
import { adminAnalyticsApi } from '../../../api/adminIndex';

export interface CustomerLeadDetailFallback {
  id: string;
  name: string;
  phone: string;
  email: string;
}

interface CustomerLeadDetailPanelProps {
  lead: CustomerLeadDetailFallback;
  onClose: () => void;
}

const formatIstDateTime = (value?: string | null) => {
  if (!value) return 'Not recorded yet';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not recorded yet';
  return date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};

const formatInr = (value?: number | null) => {
  const amount = Number(value || 0);
  return `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
};

const formatRelative = (value?: string | null) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const diffMs = Date.now() - date.getTime();
  if (diffMs < 0) return '';
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
};

const itemLabel = (count?: number | null) => {
  const total = Number(count || 0);
  return `${total} ${total === 1 ? 'item' : 'items'}`;
};

export const CustomerLeadDetailPanel: React.FC<CustomerLeadDetailPanelProps> = ({ lead, onClose }) => {
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState<any>(null);

  const loadDetail = async () => {
    setIsLoading(true);
    setError('');
    try {
      const data = await adminAnalyticsApi.getCustomerById(lead.id);
      setDetail(data);
    } catch (err: any) {
      setDetail(null);
      setError(err?.message || 'Could not load customer details');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadDetail();
  }, [lead.id]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  const user = detail?.user || {};
  const cart = detail?.cart || { items: [], totalAmount: 0, itemCount: 0 };
  const wishlist = detail?.wishlist || { items: [], totalValue: 0, itemCount: 0 };
  const orders = detail?.orders || { orderCount: 0, lastOrderAt: null, recent: [] };
  const displayName = user.name || lead.name;
  const phone = user.phone || lead.phone;
  const email = user.email || lead.email;
  const cleanPhone = String(phone || '').replace(/[^0-9]/g, '');
  const whatsappUrl = cleanPhone
    ? `https://wa.me/${cleanPhone.length === 10 ? '91' + cleanPhone : cleanPhone}?text=${encodeURIComponent(`Hi ${displayName}, thank you for visiting Mehta Mart! Can we help you find anything today?`)}`
    : null;
  const lastActive = user.lastSeenAt || user.lastActive || null;

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[99999] bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`${displayName} details`}
      >
        <div className="shrink-0 bg-white border-b border-slate-100 px-5 py-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Customer details</p>
            <h2 className="text-lg font-black text-navy mt-0.5 truncate">{displayName}</h2>
            <p className="text-xs text-slate-500 mt-0.5 truncate">{email || phone || 'No contact recorded'}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer shrink-0"
            aria-label="Close customer details"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {isLoading ? (
            <div className="py-16 flex flex-col items-center gap-2 text-slate-500 text-xs font-semibold">
              <Loader2 className="w-5 h-5 animate-spin text-[#A44101]" />
              Loading customer activity...
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 space-y-3">
              <p>{error}</p>
              <button
                type="button"
                onClick={loadDetail}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 font-bold"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-2xl border border-slate-200 p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    <CalendarClock className="w-3.5 h-3.5" />
                    Account created
                  </div>
                  <p className="mt-1 text-sm font-black text-navy">{formatIstDateTime(user.createdAt)}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    <Clock className="w-3.5 h-3.5" />
                    Last active on website
                  </div>
                  <p className="mt-1 text-sm font-black text-navy">{formatIstDateTime(lastActive)}</p>
                  {lastActive && (
                    <p className="text-[11px] text-slate-500 mt-0.5">{formatRelative(lastActive)}</p>
                  )}
                </div>
                <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-700">
                    <ShoppingBag className="w-3.5 h-3.5" />
                    Cart value
                  </div>
                  <p className="mt-1 text-sm font-black text-navy">{formatInr(cart.totalAmount)}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">{itemLabel(cart.itemCount)}</p>
                </div>
                <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-rose-700">
                    <Heart className="w-3.5 h-3.5" />
                    Wishlist value
                  </div>
                  <p className="mt-1 text-sm font-black text-navy">{formatInr(wishlist.totalValue)}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">{itemLabel(wishlist.itemCount)}</p>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-500">Phone</span>
                  <span className="font-bold text-navy">{phone || 'No phone recorded'}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-500">Email</span>
                  <span className="font-bold text-navy truncate max-w-[280px]">{email || 'No email recorded'}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-500">Registration</span>
                  <span className="font-bold text-navy">
                    {user.registrationMethod === 'google' ? 'Google Auth' : 'Store Registration'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-500">Email verified</span>
                  <span className="font-bold text-navy">{user.isEmailVerified ? 'Yes' : 'No'}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-500">Phone verified</span>
                  <span className="font-bold text-navy">{user.isPhoneVerified ? 'Yes' : 'No'}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-500">Cart last updated</span>
                  <span className="font-bold text-navy">{cart.updatedAt ? formatIstDateTime(cart.updatedAt) : 'No cart yet'}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-500">Wishlist last updated</span>
                  <span className="font-bold text-navy">{wishlist.updatedAt ? formatIstDateTime(wishlist.updatedAt) : 'No wishlist yet'}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-500">Orders placed</span>
                  <span className="font-bold text-navy">{orders.orderCount || 0}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-500">Last order</span>
                  <span className="font-bold text-navy">{orders.lastOrderAt ? formatIstDateTime(orders.lastOrderAt) : 'No orders yet'}</span>
                </div>
              </div>

              <section className="space-y-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">Cart items</h3>
                <div className="rounded-2xl border border-slate-200 divide-y divide-slate-100">
                  {(cart.items || []).length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-400">This customer has no items in cart.</p>
                  ) : (
                    (cart.items || []).map((item: any, idx: number) => (
                      <div key={`${item.productId || idx}-${item.variantId || idx}`} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <p className="font-bold text-navy truncate">{item.productName || 'Product'}</p>
                          <p className="text-[11px] text-slate-500">
                            Qty {item.quantity || 1}
                            {item.sku ? ` • ${item.sku}` : ''}
                          </p>
                        </div>
                        <span className="font-black text-navy shrink-0">{formatInr(item.lineTotal ?? item.unitPrice)}</span>
                      </div>
                    ))
                  )}
                </div>
              </section>

              <section className="space-y-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">Wishlist items</h3>
                <div className="rounded-2xl border border-slate-200 divide-y divide-slate-100">
                  {(wishlist.items || []).length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-400">This customer has no wishlist items.</p>
                  ) : (
                    (wishlist.items || []).map((item: any, idx: number) => (
                      <div key={`${item.productId || idx}-${item.variantId || idx}`} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <p className="font-bold text-navy truncate">{item.productName || 'Product'}</p>
                          <p className="text-[11px] text-slate-500">
                            {item.addedAt ? `Added ${formatIstDateTime(item.addedAt)}` : 'Saved item'}
                            {item.available === false ? ' • Product unavailable' : ''}
                          </p>
                        </div>
                        <span className="font-black text-navy shrink-0">{formatInr(item.unitPrice)}</span>
                      </div>
                    ))
                  )}
                </div>
              </section>

              <section className="space-y-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">Recent orders</h3>
                <div className="rounded-2xl border border-slate-200 divide-y divide-slate-100">
                  {(orders.recent || []).length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-400">This customer has not placed an order yet.</p>
                  ) : (
                    (orders.recent || []).map((order: any) => (
                      <div key={order.orderId} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <p className="font-bold text-navy truncate flex items-center gap-1.5">
                            <Package className="w-3.5 h-3.5 text-slate-400" />
                            {order.orderId}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {formatIstDateTime(order.createdAt)} • {order.orderStatus || 'pending'}
                          </p>
                        </div>
                        <span className="font-black text-navy shrink-0">{formatInr(order.totalAmount)}</span>
                      </div>
                    ))
                  )}
                </div>
              </section>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {whatsappUrl ? (
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    WhatsApp
                  </a>
                ) : null}
                {email ? (
                  <a
                    href={`mailto:${email}`}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-slate-700 font-bold text-xs"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    Email
                  </a>
                ) : null}
                {phone ? (
                  <a
                    href={`tel:${phone}`}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-slate-700 font-bold text-xs"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    Call
                  </a>
                ) : null}
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default CustomerLeadDetailPanel;
