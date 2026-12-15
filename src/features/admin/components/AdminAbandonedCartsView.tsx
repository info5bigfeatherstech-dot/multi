import React, { useState, useEffect, useCallback } from 'react';
import {
  ShoppingCart,
  RefreshCw,
  Clock,
  IndianRupee,
  Eye,
  Mail,
  Bell,
  MessageCircle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ListChecks,
  X,
  ShoppingBag,
} from 'lucide-react';
import { adminAnalyticsApi } from '../../../api';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../../components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../../components/ui/select';
import toast from 'react-hot-toast';

type CartSubTab = 'all' | 'abandoned' | 'high-value';

interface CartRow {
  _id: string;
  user?: {
    _id?: string;
    name?: string;
    email?: string;
    phone?: string;
  };
  itemCount?: number;
  items?: Array<{
    product?: { title?: string; name?: string; images?: string[] };
    productTitle?: string;
    title?: string;
    price?: number;
    quantity?: number;
    image?: string;
  }>;
  totalAmount: number;
  updatedAt?: string;
  createdAt?: string;
  hoursSinceUpdate?: number;
}

export const AdminAbandonedCartsView: React.FC = () => {
  const [activeSubTab, setActiveSubTab] = useState<CartSubTab>('all');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;
  const [minAmount, setMinAmount] = useState(5000);
  const [hours, setHours] = useState(24);

  const [carts, setCarts] = useState<CartRow[]>([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, totalPages: 1 });
  const [counts, setCounts] = useState({ all: 0, abandoned: 0, highValue: 0 });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [isBulkSending, setIsBulkSending] = useState(false);

  const [detailCart, setDetailCart] = useState<CartRow | null>(null);

  const fetchCarts = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [allRes, abandonedRes, highValueRes] = await Promise.allSettled([
        adminAnalyticsApi.getAllCarts({ page: activeSubTab === 'all' ? page : 1, limit: PAGE_SIZE }),
        adminAnalyticsApi.getAbandonedCarts({ page: activeSubTab === 'abandoned' ? page : 1, limit: PAGE_SIZE, hours }),
        adminAnalyticsApi.getHighValueCarts({ page: activeSubTab === 'high-value' ? page : 1, limit: PAGE_SIZE, minAmount }),
      ]);

      const allVal = allRes.status === 'fulfilled' ? allRes.value : null;
      const abVal = abandonedRes.status === 'fulfilled' ? abandonedRes.value : null;
      const hvVal = highValueRes.status === 'fulfilled' ? highValueRes.value : null;

      setCounts({
        all: allVal?.pagination?.total ?? (Array.isArray(allVal?.data) ? allVal.data.length : 0),
        abandoned: abVal?.pagination?.total ?? (Array.isArray(abVal?.data) ? abVal.data.length : 0),
        highValue: hvVal?.pagination?.total ?? (Array.isArray(hvVal?.data) ? hvVal.data.length : 0),
      });

      const activeRes =
        activeSubTab === 'abandoned' ? abVal : activeSubTab === 'high-value' ? hvVal : allVal;

      if (!activeRes) {
        throw new Error('Failed to load carts');
      }

      const list: CartRow[] = Array.isArray(activeRes?.data)
        ? activeRes.data
        : Array.isArray(activeRes)
        ? activeRes
        : [];
      setCarts(list);
      setPagination(activeRes?.pagination || { total: list.length, page: 1, totalPages: 1 });
    } catch (err: any) {
      setError(err?.message || 'Could not load carts');
    } finally {
      setIsLoading(false);
    }
  }, [activeSubTab, page, hours, minAmount]);

  useEffect(() => {
    fetchCarts();
  }, [fetchCarts]);

  useEffect(() => {
    setSelectedUserIds([]);
  }, [activeSubTab, page]);

  const selectableIds = carts.map((c) => c.user?._id).filter((id): id is string => Boolean(id));
  const allSelected =
    selectableIds.length > 0 && selectableIds.every((id) => selectedUserIds.includes(id));

  const handleSelectAll = () => {
    if (allSelected) {
      setSelectedUserIds([]);
    } else {
      setSelectedUserIds(selectableIds);
    }
  };

  const handleSelectCart = (userId?: string) => {
    if (!userId) return;
    setSelectedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleBulkReminder = async (kind: 'cart_email' | 'cart_push') => {
    if (selectedUserIds.length === 0) return;
    setIsBulkSending(true);
    try {
      const res =
        kind === 'cart_email'
          ? await adminAnalyticsApi.sendBulkCartReminderEmail(selectedUserIds)
          : await adminAnalyticsApi.sendBulkCartReminderPush(selectedUserIds);

      const sent = res?.sent ?? res?.summary?.sent ?? res?.summary?.completed ?? selectedUserIds.length;
      const skipped = res?.skipped ?? res?.summary?.skipped ?? 0;
      toast.success(
        `Processed ${kind === 'cart_email' ? 'cart reminder emails' : 'cart reminder notifications'}: ${sent} sent${
          skipped ? `, ${skipped} skipped` : ''
        }`
      );
    } catch (err: any) {
      toast.error(err?.message || 'Failed to send bulk cart reminder');
    } finally {
      setIsBulkSending(false);
    }
  };

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(Math.round(amount || 0));

  const avgCartValue =
    carts.length > 0
      ? carts.reduce((sum, c) => sum + (c.totalAmount || 0), 0) / carts.length
      : 0;

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* 1. Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="flex items-center gap-2.5">
          <span className="p-2.5 rounded-xl bg-orange-50 text-[#A44101] border border-orange-200/60 shadow-2xs">
            <ShoppingCart className="w-5 h-5" />
          </span>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-navy tracking-tight">
              Carts &amp; Abandoned Carts
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Monitor active carts, abandoned checkouts, and high-value baskets with bulk recovery outreach.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={fetchCarts}
          disabled={isLoading}
          className="flex items-center gap-1.5 text-xs font-bold text-navy bg-white hover:bg-slate-50 px-3.5 py-2 rounded-xl border border-slate-200/80 shadow-2xs cursor-pointer transition-all active:scale-95 disabled:opacity-50 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#A44101] ${isLoading ? 'animate-spin' : ''}`} />
          <span>{isLoading ? 'Syncing...' : 'Refresh'}</span>
        </button>
      </div>

      {/* 2. Sub Tabs (All Carts / Abandoned / High Value) */}
      <div className="bg-white rounded-2xl shadow-2xs border border-slate-200/80 p-2 flex flex-wrap gap-2">
        {[
          { id: 'all' as CartSubTab, label: 'All Carts', icon: ShoppingCart },
          { id: 'abandoned' as CartSubTab, label: 'Abandoned', icon: Clock },
          { id: 'high-value' as CartSubTab, label: 'High Value', icon: IndianRupee },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveSubTab(tab.id);
                setPage(1);
              }}
              className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                active
                  ? 'bg-navy text-white shadow-sm'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 3. Conditional Sub-Tab Filters */}
      {activeSubTab === 'abandoned' && (
        <div className="bg-white rounded-2xl shadow-2xs border border-slate-200/80 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-slate-600">Hours Since Abandoned:</span>
            <Select
              value={String(hours)}
              onValueChange={(v) => {
                setHours(Number(v));
                setPage(1);
              }}
            >
              <SelectTrigger className="w-[150px] h-9 bg-slate-50 text-xs font-bold text-navy">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="12">12 hours</SelectItem>
                <SelectItem value="24">24 hours</SelectItem>
                <SelectItem value="48">48 hours</SelectItem>
                <SelectItem value="72">72 hours</SelectItem>
                <SelectItem value="168">7 days</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      )}

      {activeSubTab === 'high-value' && (
        <div className="bg-white rounded-2xl shadow-2xs border border-slate-200/80 p-4 flex flex-wrap items-center gap-3">
          <label className="text-xs font-bold text-slate-600">Minimum Cart Value (₹):</label>
          <input
            type="number"
            value={minAmount}
            onChange={(e) => setMinAmount(Number(e.target.value) || 0)}
            className="w-40 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-navy focus:outline-none focus:border-[#A44101]"
          />
          <button
            type="button"
            onClick={() => {
              setPage(1);
              fetchCarts();
            }}
            className="px-4 py-1.5 bg-[#A44101] hover:bg-[#8C3701] text-white text-xs font-bold rounded-xl cursor-pointer transition-all"
          >
            Apply
          </button>
        </div>
      )}

      {/* 4. Stats Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Total Carts</span>
          <span className="text-2xl font-black text-navy mt-1 block">{counts.all}</span>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
            Abandoned ({hours}h+)
          </span>
          <span className="text-2xl font-black text-[#A44101] mt-1 block">{counts.abandoned}</span>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
            High Value (≥₹{minAmount.toLocaleString()})
          </span>
          <span className="text-2xl font-black text-emerald-600 mt-1 block">{counts.highValue}</span>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Avg Cart Value</span>
          <span className="text-2xl font-black text-navy mt-1 block">{formatCurrency(avgCartValue)}</span>
        </div>
      </div>

      {/* 5. Bulk Actions Bar */}
      {selectedUserIds.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-bold text-navy">{selectedUserIds.length} customer(s) selected</span>
            <button
              type="button"
              onClick={() => setSelectedUserIds([])}
              className="text-slate-500 hover:text-navy underline font-semibold cursor-pointer"
            >
              Clear
            </button>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                disabled={isBulkSending}
                className="flex items-center gap-2 bg-[#A44101] hover:bg-[#8C3701] text-white px-3.5 py-2 rounded-xl font-bold text-xs shadow-sm transition-all cursor-pointer disabled:opacity-50"
              >
                <ListChecks className="w-4 h-4" />
                <span>{isBulkSending ? 'Sending...' : `Bulk Actions (${selectedUserIds.length})`}</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-80" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              <DropdownMenuItem onClick={() => handleBulkReminder('cart_email')}>
                <Mail className="w-3.5 h-3.5 mr-2 text-indigo-600" />
                Send cart reminder (Email)
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleBulkReminder('cart_push')}>
                <Bell className="w-3.5 h-3.5 mr-2 text-amber-500" />
                Send cart reminder (Notification)
              </DropdownMenuItem>
              <DropdownMenuItem disabled title="WhatsApp bulk — connect WATI/Meta API later">
                <MessageCircle className="w-3.5 h-3.5 mr-2 text-slate-400" />
                WhatsApp (coming soon)
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}

      {/* 6. Error or Table */}
      {error ? (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-8 text-center text-xs text-red-700 font-semibold">
          {error}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-extrabold uppercase text-[10px] tracking-wider border-b border-slate-200">
                <tr>
                  <th className="py-3.5 pl-4 pr-2 w-10">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={handleSelectAll}
                      className="rounded border-slate-300 text-[#A44101] focus:ring-[#A44101] cursor-pointer w-4 h-4"
                      aria-label="Select all carts"
                    />
                  </th>
                  <th className="py-3.5 px-4">Customer</th>
                  <th className="py-3.5 px-4">Items</th>
                  <th className="py-3.5 px-4">Total Amount</th>
                  <th className="py-3.5 px-4">Last Updated</th>
                  {activeSubTab === 'abandoned' && <th className="py-3.5 px-4">Abandoned For</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {carts.length === 0 ? (
                  <tr>
                    <td colSpan={activeSubTab === 'abandoned' ? 6 : 5} className="py-12 text-center text-slate-400">
                      {isLoading ? 'Loading carts...' : 'No carts found for this filter.'}
                    </td>
                  </tr>
                ) : (
                  carts.map((cart) => {
                    const uid = cart.user?._id;
                    const isSelected = uid ? selectedUserIds.includes(uid) : false;
                    return (
                      <tr
                        key={cart._id}
                        onClick={() => setDetailCart(cart)}
                        className={`hover:bg-slate-50/80 cursor-pointer transition-colors ${
                          isSelected ? 'bg-orange-50/40' : ''
                        }`}
                      >
                        <td className="py-3.5 pl-4 pr-2" onClick={(e) => e.stopPropagation()}>
                          {uid ? (
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleSelectCart(uid)}
                              className="rounded border-slate-300 text-[#A44101] focus:ring-[#A44101] cursor-pointer w-4 h-4"
                              aria-label={`Select ${cart.user?.name || 'customer'}`}
                            />
                          ) : null}
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-bold text-navy">{cart.user?.name || 'Guest User'}</p>
                          <p className="text-[11px] text-slate-500">{cart.user?.email || cart.user?.phone || '—'}</p>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="inline-flex items-center gap-1 font-bold text-[#A44101]">
                            <Eye className="w-3.5 h-3.5" />
                            <span>{cart.itemCount ?? cart.items?.length ?? 0}</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-black text-navy">
                          {formatCurrency(cart.totalAmount)}
                        </td>
                        <td className="py-3.5 px-4 text-slate-500 text-[11px]">
                          {cart.updatedAt ? new Date(cart.updatedAt).toLocaleString() : '—'}
                        </td>
                        {activeSubTab === 'abandoned' && (
                          <td className="py-3.5 px-4">
                            <span className="px-2.5 py-1 bg-orange-50 text-[#A44101] border border-orange-200 rounded-full text-[10px] font-bold">
                              {cart.hoursSinceUpdate ?? hours} hours
                            </span>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {pagination.totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-slate-100 bg-slate-50/50 text-xs">
              <span className="font-semibold text-slate-500">
                Showing {carts.length} of {pagination.total} carts
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-bold text-navy hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Prev
                </button>
                <span className="font-bold text-slate-600">
                  Page {page} of {pagination.totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                  disabled={page >= pagination.totalPages}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-bold text-navy hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Cart Details Modal */}
      {detailCart && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setDetailCart(null)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-black text-navy">
                  {detailCart.user?.name || 'Guest User'}&apos;s Cart
                </h3>
                <p className="text-xs text-slate-500">{detailCart.user?.email || detailCart.user?.phone || '—'}</p>
              </div>
              <button
                type="button"
                onClick={() => setDetailCart(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
              {(detailCart.items || []).length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-400">No item details available.</p>
              ) : (
                (detailCart.items || []).map((item, idx) => (
                  <div key={idx} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ShoppingBag className="w-4 h-4 text-[#A44101] shrink-0" />
                      <div className="min-w-0">
                        <p className="font-bold text-navy truncate">
                          {item.productTitle || item.title || item.product?.title || item.product?.name || 'Product'}
                        </p>
                        <p className="text-[11px] text-slate-500">Qty: {item.quantity || 1}</p>
                      </div>
                    </div>
                    <span className="font-bold text-navy shrink-0">{formatCurrency(item.price || 0)}</span>
                  </div>
                ))
              )}
            </div>
            <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-sm">
              <span className="font-bold text-slate-500">Total Amount</span>
              <span className="font-black text-navy">{formatCurrency(detailCart.totalAmount)}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminAbandonedCartsView;
