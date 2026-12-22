import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Heart,
  Clock,
  Star,
  RefreshCw,
  Bell,
  MessageCircle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ListChecks,
  X,
  ShoppingBag,
  Loader2,
} from 'lucide-react';
import { adminAnalyticsApi } from '../../../api/adminIndex';
import {
  CustomerOutreachActions,
  CustomerOutreachRowActions,
  type OutreachMap,
} from './CustomerOutreachActions';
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

type WishlistSubTab = 'all' | 'stale' | 'popular';

interface WishlistRow {
  _id: string;
  user?: {
    _id?: string;
    name?: string;
    email?: string;
    phone?: string;
  };
  itemCount?: number;
  products?: Array<{
    productName?: string;
    title?: string;
    imageUrl?: string | null;
    price?: number;
  }>;
  items?: Array<{
    productName?: string;
    title?: string;
    imageUrl?: string | null;
    unitPrice?: number;
    addedAt?: string | null;
    sku?: string | null;
  }>;
  totalValue?: number;
  createdAt?: string;
  daysSinceOldestItem?: number;
  outreach?: OutreachMap | null;
}

interface PopularProductRow {
  productId: string;
  productName: string;
  price: number;
  wishlistCount: number;
}

export const AdminWishlistsView: React.FC = () => {
  const [activeSubTab, setActiveSubTab] = useState<WishlistSubTab>('all');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;
  const [days, setDays] = useState(7);

  const [wishlists, setWishlists] = useState<WishlistRow[]>([]);
  const [popularProducts, setPopularProducts] = useState<PopularProductRow[]>([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, totalPages: 1 });
  const [counts, setCounts] = useState({ all: 0, stale: 0 });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [isBulkSending, setIsBulkSending] = useState(false);
  const [detailWishlist, setDetailWishlist] = useState<WishlistRow | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const fetchWishlists = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [allRes, staleRes, popularRes] = await Promise.allSettled([
        adminAnalyticsApi.getAllWishlists({ page: activeSubTab === 'all' ? page : 1, limit: PAGE_SIZE }),
        adminAnalyticsApi.getStaleWishlists({ page: activeSubTab === 'stale' ? page : 1, limit: PAGE_SIZE, days }),
        activeSubTab === 'popular'
          ? adminAnalyticsApi.getPopularWishlists({ limit: 20 })
          : Promise.resolve(null),
      ]);

      const allVal = allRes.status === 'fulfilled' ? allRes.value : null;
      const staleVal = staleRes.status === 'fulfilled' ? staleRes.value : null;
      const popVal = popularRes.status === 'fulfilled' ? popularRes.value : null;

      setCounts({
        all: allVal?.pagination?.total ?? (Array.isArray(allVal?.data) ? allVal.data.length : 0),
        stale: staleVal?.pagination?.total ?? (Array.isArray(staleVal?.data) ? staleVal.data.length : 0),
      });

      if (activeSubTab === 'popular') {
        const list: PopularProductRow[] = Array.isArray(popVal?.data)
          ? popVal.data
          : Array.isArray(popVal)
          ? popVal
          : [];
        setPopularProducts(list);
        setPagination({ total: list.length, page: 1, totalPages: 1 });
      } else {
        const activeRes = activeSubTab === 'stale' ? staleVal : allVal;
        if (!activeRes) throw new Error('Failed to load wishlists');
        const list: WishlistRow[] = Array.isArray(activeRes?.data)
          ? activeRes.data
          : Array.isArray(activeRes)
          ? activeRes
          : [];
        setWishlists(list);
        setPagination(activeRes?.pagination || { total: list.length, page: 1, totalPages: 1 });
      }
    } catch (err: any) {
      setError(err?.message || 'Could not load wishlists');
    } finally {
      setIsLoading(false);
    }
  }, [activeSubTab, page, days]);

  useEffect(() => {
    fetchWishlists();
  }, [fetchWishlists]);

  useEffect(() => {
    setSelectedUserIds([]);
  }, [activeSubTab, page]);

  const selectableIds = wishlists.map((w) => w.user?._id).filter((id): id is string => Boolean(id));
  const allSelected =
    selectableIds.length > 0 && selectableIds.every((id) => selectedUserIds.includes(id));

  const handleSelectAll = () => {
    if (allSelected) {
      setSelectedUserIds([]);
    } else {
      setSelectedUserIds(selectableIds);
    }
  };

  const handleSelectWishlist = (userId?: string) => {
    if (!userId) return;
    setSelectedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleBulkWishlistPush = async () => {
    if (selectedUserIds.length === 0) return;
    setIsBulkSending(true);
    try {
      const res = await adminAnalyticsApi.sendBulkWishlistReminderPush(selectedUserIds);
      const sent = res?.sent ?? res?.summary?.sent ?? res?.summary?.completed ?? selectedUserIds.length;
      const skipped = res?.skipped ?? res?.summary?.skipped ?? 0;
      toast.success(`Processed wishlist reminder notifications: ${sent} sent${skipped ? `, ${skipped} skipped` : ''}`);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to send wishlist reminders');
    } finally {
      setIsBulkSending(false);
    }
  };

  const openWishlistDetail = async (wishlist: WishlistRow) => {
    setDetailWishlist(wishlist);
    setDetailError(null);
    setDetailLoading(true);
    try {
      const fresh = await adminAnalyticsApi.getWishlistById(wishlist._id);
      if (fresh) {
        setDetailWishlist({
          ...wishlist,
          ...fresh,
          user: fresh.user || wishlist.user,
          items: Array.isArray(fresh.items) ? fresh.items : wishlist.items,
          products: Array.isArray(fresh.products) ? fresh.products : wishlist.products,
          outreach: fresh.outreach || wishlist.outreach || null,
        });
      }
    } catch (err: any) {
      setDetailError(err?.message || 'Could not load wishlist details');
    } finally {
      setDetailLoading(false);
    }
  };

  const closeWishlistDetail = () => {
    setDetailWishlist(null);
    setDetailError(null);
    setDetailLoading(false);
  };

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(Math.round(amount || 0));

  const avgItems =
    wishlists.length > 0
      ? Math.round(wishlists.reduce((sum, w) => sum + (w.itemCount || 0), 0) / wishlists.length)
      : 0;

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* 1. Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="flex items-center gap-2.5">
          <span className="p-2.5 rounded-xl bg-rose-50 text-rose-600 border border-rose-200/60 shadow-2xs">
            <Heart className="w-5 h-5" />
          </span>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-navy tracking-tight">
              Customer Wishlists
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Track customer wishlists, stale saved items, and most-wishlisted products.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={fetchWishlists}
          disabled={isLoading}
          className="flex items-center gap-1.5 text-xs font-bold text-navy bg-white hover:bg-slate-50 px-3.5 py-2 rounded-xl border border-slate-200/80 shadow-2xs cursor-pointer transition-all active:scale-95 disabled:opacity-50 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#A44101] ${isLoading ? 'animate-spin' : ''}`} />
          <span>{isLoading ? 'Syncing...' : 'Refresh'}</span>
        </button>
      </div>

      {/* 2. Sub Tabs */}
      <div className="bg-white rounded-2xl shadow-2xs border border-slate-200/80 p-2 flex flex-wrap gap-2">
        {[
          { id: 'all' as WishlistSubTab, label: 'All Wishlists', icon: Heart },
          { id: 'stale' as WishlistSubTab, label: 'Stale Wishlists', icon: Clock },
          { id: 'popular' as WishlistSubTab, label: 'Popular Products', icon: Star },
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

      {/* 3. Stale Filter */}
      {activeSubTab === 'stale' && (
        <div className="bg-white rounded-2xl shadow-2xs border border-slate-200/80 p-4 flex flex-wrap items-center gap-3">
          <span className="text-xs font-bold text-slate-600">Days Since Added to Wishlist:</span>
          <Select
            value={String(days)}
            onValueChange={(v) => {
              setDays(Number(v));
              setPage(1);
            }}
          >
            <SelectTrigger className="w-[140px] h-9 bg-slate-50 text-xs font-bold text-navy">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="3">3 days</SelectItem>
              <SelectItem value="7">7 days</SelectItem>
              <SelectItem value="14">14 days</SelectItem>
              <SelectItem value="30">30 days</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}

      {/* 4. Stats Summary */}
      {activeSubTab !== 'popular' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Total Wishlists</span>
            <span className="text-2xl font-black text-rose-600 mt-1 block">{counts.all}</span>
          </div>
          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              Stale ({days}+ days)
            </span>
            <span className="text-2xl font-black text-[#A44101] mt-1 block">{counts.stale}</span>
          </div>
          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              Avg Items / Wishlist
            </span>
            <span className="text-2xl font-black text-navy mt-1 block">{avgItems}</span>
          </div>
        </div>
      )}

      {/* 5. Bulk Actions Bar */}
      {activeSubTab !== 'popular' && selectedUserIds.length > 0 && (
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
              <DropdownMenuItem onClick={handleBulkWishlistPush}>
                <Bell className="w-3.5 h-3.5 mr-2 text-rose-600" />
                Send wishlist reminder (Notification)
              </DropdownMenuItem>
              <DropdownMenuItem disabled title="WhatsApp bulk — connect WATI/Meta API later">
                <MessageCircle className="w-3.5 h-3.5 mr-2 text-slate-400" />
                WhatsApp (coming soon)
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}

      {/* 6. Content */}
      {error ? (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-8 text-center text-xs text-red-700 font-semibold">
          {error}
        </div>
      ) : activeSubTab === 'popular' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {popularProducts.length === 0 ? (
            <div className="col-span-full bg-white rounded-2xl border border-slate-200/80 p-12 text-center text-xs text-slate-400">
              {isLoading ? 'Loading popular products...' : 'No popular wishlist products found.'}
            </div>
          ) : (
            popularProducts.map((product, index) => (
              <div
                key={product.productId || index}
                className="bg-white rounded-2xl shadow-2xs border border-slate-200/80 p-4 hover:shadow-md transition-shadow"
              >
                <span className="inline-flex items-center justify-center w-7 h-7 bg-rose-50 text-rose-600 rounded-full text-xs font-black mb-2">
                  #{index + 1}
                </span>
                <h3 className="font-bold text-navy text-xs line-clamp-2 min-h-[2rem]">{product.productName}</h3>
                <p className="text-base font-black text-[#A44101] mt-2">{formatCurrency(product.price)}</p>
                <div className="mt-3 flex items-center justify-between text-[11px]">
                  <span className="text-slate-500">Wishlisted by</span>
                  <span className="font-bold text-rose-600">{product.wishlistCount} users</span>
                </div>
                <div className="mt-2 w-full bg-slate-100 rounded-full h-1.5">
                  <div
                    className="bg-rose-500 h-1.5 rounded-full"
                    style={{
                      width: `${Math.min(
                        100,
                        (product.wishlistCount / (popularProducts[0]?.wishlistCount || 1)) * 100
                      )}%`,
                    }}
                  />
                </div>
              </div>
            ))
          )}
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
                      aria-label="Select all wishlists"
                    />
                  </th>
                  <th className="py-3.5 px-4">Customer</th>
                  <th className="py-3.5 px-4">Items</th>
                  <th className="py-3.5 px-4">Products</th>
                  <th className="py-3.5 px-4">Created</th>
                  {activeSubTab === 'stale' && <th className="py-3.5 px-4">Days Stale</th>}
                  <th className="py-3.5 px-4 text-right sticky right-0 bg-slate-50">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {wishlists.length === 0 ? (
                  <tr>
                    <td colSpan={activeSubTab === 'stale' ? 7 : 6} className="py-12 text-center text-slate-400">
                      {isLoading ? 'Loading wishlists...' : 'No wishlists found for this filter.'}
                    </td>
                  </tr>
                ) : (
                  wishlists.map((wishlist) => {
                    const uid = wishlist.user?._id;
                    const isSelected = uid ? selectedUserIds.includes(uid) : false;
                    const count = wishlist.itemCount ?? wishlist.products?.length ?? 0;
                    return (
                      <tr
                        key={wishlist._id}
                        onClick={() => openWishlistDetail(wishlist)}
                        className={`hover:bg-slate-50/70 cursor-pointer transition-colors ${isSelected ? 'bg-orange-50/40' : ''}`}
                      >
                        <td className="py-3.5 pl-4 pr-2" onClick={(e) => e.stopPropagation()}>
                          {uid ? (
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleSelectWishlist(uid)}
                              className="rounded border-slate-300 text-[#A44101] focus:ring-[#A44101] cursor-pointer w-4 h-4"
                              aria-label={`Select ${wishlist.user?.name || 'customer'}`}
                            />
                          ) : null}
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-bold text-navy">{wishlist.user?.name || 'Guest User'}</p>
                          <p className="text-[11px] text-slate-500">{wishlist.user?.email || wishlist.user?.phone || '—'}</p>
                        </td>
                        <td className="py-3.5 px-4 font-bold text-rose-600">{count}</td>
                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap gap-1">
                            {(wishlist.products || []).slice(0, 2).map((p, idx) => (
                              <span
                                key={idx}
                                className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded-full text-[11px]"
                              >
                                {(p.productName || p.title || 'Item').substring(0, 20)}
                              </span>
                            ))}
                            {count > 2 && (
                              <span className="px-2 py-0.5 bg-slate-100 text-slate-500 rounded-full text-[11px]">
                                +{count - 2}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-slate-500 text-[11px]">
                          {wishlist.createdAt ? new Date(wishlist.createdAt).toLocaleDateString() : '—'}
                        </td>
                        {activeSubTab === 'stale' && (
                          <td className="py-3.5 px-4">
                            <span className="px-2.5 py-1 bg-orange-50 text-[#A44101] border border-orange-200 rounded-full text-[10px] font-bold">
                              {wishlist.daysSinceOldestItem ?? days} days
                            </span>
                          </td>
                        )}
                        <td
                          className={`py-3 px-4 sticky right-0 ${isSelected ? 'bg-orange-50' : 'bg-white'}`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <CustomerOutreachRowActions userId={uid} context="wishlist" />
                        </td>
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
                Showing {wishlists.length} of {pagination.total} wishlists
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

      {detailWishlist && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[99999] bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
          onClick={closeWishlistDetail}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full max-h-[90vh] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={`${detailWishlist.user?.name || 'Customer'} wishlist`}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div className="min-w-0">
                <h3 className="text-base font-black text-navy truncate">
                  {detailWishlist.user?.name || 'Guest User'}&apos;s Wishlist
                </h3>
                <p className="text-xs text-slate-500 truncate">
                  {detailWishlist.user?.email || detailWishlist.user?.phone || '—'}
                </p>
              </div>
              <button
                type="button"
                onClick={closeWishlistDetail}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
                aria-label="Close wishlist details"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-5 py-4 space-y-4 overflow-y-auto">
              {detailLoading ? (
                <div className="py-8 flex items-center justify-center gap-2 text-xs font-semibold text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin text-rose-600" />
                  Loading wishlist items...
                </div>
              ) : null}
              {detailError ? (
                <p className="text-xs font-semibold text-rose-600">{detailError}</p>
              ) : null}
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                {((detailWishlist.items && detailWishlist.items.length
                  ? detailWishlist.items
                  : detailWishlist.products) || []).length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-400">No item details available.</p>
                ) : (
                  ((detailWishlist.items && detailWishlist.items.length
                    ? detailWishlist.items
                    : detailWishlist.products) || []).map((item, idx) => {
                    const name = item.productName || item.title || 'Product';
                    const amount = ('unitPrice' in item ? item.unitPrice : undefined) ?? ('price' in item ? item.price : 0) ?? 0;
                    return (
                      <div key={idx} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {item.imageUrl ? (
                            <img
                              src={item.imageUrl}
                              alt={name}
                              className="w-12 h-12 rounded-lg object-cover border border-slate-200 bg-slate-50 shrink-0"
                            />
                          ) : (
                            <span className="w-12 h-12 rounded-lg bg-rose-50 border border-rose-100 flex items-center justify-center shrink-0">
                              <ShoppingBag className="w-4 h-4 text-rose-600" />
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="font-bold text-navy truncate">{name}</p>
                            <p className="text-[11px] text-slate-500">Saved item</p>
                          </div>
                        </div>
                        <span className="font-bold text-navy shrink-0">{formatCurrency(Number(amount) || 0)}</span>
                      </div>
                    );
                  })
                )}
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-sm">
                <span className="font-bold text-slate-500">Wishlist Value</span>
                <span className="font-black text-navy">{formatCurrency(detailWishlist.totalValue || 0)}</span>
              </div>
              {!detailLoading ? (
                <CustomerOutreachActions
                  userId={detailWishlist.user?._id}
                  context="wishlist"
                  outreach={detailWishlist.outreach}
                  onOutreachChange={(outreach) =>
                    setDetailWishlist((prev) => (prev ? { ...prev, outreach } : prev))
                  }
                />
              ) : null}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default AdminWishlistsView;
