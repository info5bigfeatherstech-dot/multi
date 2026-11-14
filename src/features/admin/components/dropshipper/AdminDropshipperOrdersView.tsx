import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  ShoppingBag,
  Search,
  Truck,
  Printer,
  Eye,
  X,
  Loader2,
  RefreshCw,
  ExternalLink,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../../../store/hooks';
import { fetchAdminDropshipperOrders } from '../../../../store/adminDropshipperSlice';
import { StatusBadge } from '../../../../components/common/StatusBadge';
import { adminShippingLabelApi } from '../../../../api/adminApi';
import { AdminOrderDetailView } from '../AdminOrderDetailView';
import toast from 'react-hot-toast';

const STATUS_TABS = [
  { id: 'all', label: 'All Orders' },
  { id: 'pending', label: 'Pending' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'ready_to_ship', label: 'Ready to Ship' },
  { id: 'processing', label: 'Processing' },
  { id: 'shipped', label: 'Shipped' },
  { id: 'in_transit', label: 'In Transit' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'cancelled', label: 'Cancelled' },
];

function partnerLabel(ord: any): { title: string; subtitle: string } {
  const ds = ord?.dropshipper || {};
  const name =
    String(ds.fullName || '').trim() ||
    String(ds.businessName || '').trim() ||
    String(ord?.dropshipperName || '').trim();
  const business =
    ds.fullName && ds.businessName && String(ds.businessName).trim() !== String(ds.fullName).trim()
      ? String(ds.businessName).trim()
      : '';
  const phone = String(ds.phone || ds.whatsappNumber || '').trim();
  const idTail = String(ds.id || ds._id || ord?.dropshipMeta?.dropshipperId || '')
    .trim()
    .slice(-6);

  if (name) {
    return {
      title: name,
      subtitle: [business, phone].filter(Boolean).join(' · ') || (idTail ? `ID …${idTail}` : 'Dropship partner'),
    };
  }
  return {
    title: idTail ? `Partner #${idTail}` : 'Partner',
    subtitle: phone || 'Dropship partner details unavailable',
  };
}

export const AdminDropshipperOrdersView: React.FC = () => {
  const dispatch = useAppDispatch();
  const { orders, ordersLoading } = useAppSelector((state) => state.adminDropshipper);

  const [activeTab, setActiveTab] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [labelChoiceOrderId, setLabelChoiceOrderId] = useState<string | null>(null);
  const [labelDownloading, setLabelDownloading] = useState(false);

  const loadOrders = () => {
    dispatch(
      fetchAdminDropshipperOrders({
        status: activeTab !== 'all' ? activeTab : undefined,
        q: searchQuery || undefined,
      })
    );
  };

  useEffect(() => {
    loadOrders();
  }, [dispatch, activeTab, searchQuery]);

  const handlePrintLabel = (orderId: string) => {
    const oid = String(orderId || '').trim();
    if (!oid) {
      toast.error('Missing order id');
      return;
    }
    setLabelChoiceOrderId(oid);
  };

  const downloadDropshipLabel = async (labelSource: 'custom' | 'provider') => {
    const oid = String(labelChoiceOrderId || '').trim();
    if (!oid) return;
    setLabelDownloading(true);
    try {
      const { blob, filename } = await adminShippingLabelApi.downloadLabelFile(oid, {
        labelSource,
        storefront: 'dropship',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(
        labelSource === 'custom'
          ? `Custom dropship label downloaded for ${oid}`
          : `Provider label downloaded for ${oid}`
      );
      setLabelChoiceOrderId(null);
    } catch (err: any) {
      toast.error(err?.message || 'Label download failed');
    } finally {
      setLabelDownloading(false);
    }
  };

  // Same detail surface as standard orders — scoped to dropship only.
  if (selectedOrderId) {
    return (
      <AdminOrderDetailView
        orderId={selectedOrderId}
        storefrontScope="dropship"
        onBack={() => {
          setSelectedOrderId(null);
          loadOrders();
        }}
      />
    );
  }

  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-black text-navy">Dropship Channel Orders</h2>
            {orders.length > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-orange-100 text-[#A44101]">
                {orders.length} {orders.length === 1 ? 'Order' : 'Orders'}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5 capitalize">
            Dedicated fulfillment dashboard for dropship orders (isolated from retail / standard).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadOrders}
            disabled={ordersLoading}
            className="px-3.5 py-2 rounded-xl border border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            title="Refresh Orders"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${ordersLoading ? 'animate-spin text-[#A44101]' : 'text-slate-400'}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-1 flex items-center gap-1 overflow-x-auto">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
              activeTab === tab.id
                ? 'bg-[#A44101] text-white shadow-sm'
                : 'text-slate-500 hover:text-navy hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search by Order ID, partner name, customer phone, or AWB..."
          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-navy focus:outline-none focus:border-[#A44101] transition-all shadow-2xs"
        />
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        {ordersLoading && orders.length === 0 ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-8 h-8 text-[#A44101] animate-spin" />
            <p className="text-xs font-bold text-slate-500">Loading dropship orders...</p>
          </div>
        ) : orders.length === 0 ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-center px-4">
            <ShoppingBag className="w-10 h-10 text-slate-300" />
            <p className="text-sm font-bold text-slate-700">No dropship orders found</p>
            <p className="text-xs text-slate-500 max-w-sm">
              Orders placed by dropship partners appear here only — never mixed with retail.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-[10px] font-black uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Order ID &amp; Ref</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Dropshipper</th>
                  <th className="py-3 px-4">Items</th>
                  <th className="py-3 px-4">Total / Pay</th>
                  <th className="py-3 px-4">Courier / AWB</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((ord: any) => {
                  const customerName =
                    ord.addressSnapshot?.fullName ||
                    ord.dropshipMeta?.customerName ||
                    ord.customer?.fullName ||
                    '—';
                  const customerPhone =
                    ord.addressSnapshot?.phone ||
                    ord.dropshipMeta?.customerPhone ||
                    ord.customer?.phone ||
                    '—';
                  const partner = partnerLabel(ord);
                  const totalQty =
                    ord.items?.reduce((sum: number, it: any) => sum + (Number(it.quantity) || 1), 0) ||
                    ord.items?.length ||
                    1;
                  const awb =
                    ord.shipmentInfo?.awbCode ||
                    ord.shipmentInfo?.trackingNumber ||
                    ord.tracking?.awb ||
                    ord.awbCode ||
                    null;
                  const courier =
                    ord.shippingSnapshot?.courierName ||
                    ord.shipmentInfo?.courier ||
                    ord.courier ||
                    null;
                  const payMethod = String(
                    ord.paymentInfo?.method || ord.paymentMethod || 'online'
                  ).toLowerCase();
                  const payStatus = String(ord.paymentStatus || 'pending').toLowerCase();

                  return (
                    <tr
                      key={ord.orderId || ord._id}
                      className="hover:bg-slate-50/70 transition-colors cursor-pointer"
                      onClick={() => setSelectedOrderId(String(ord.orderId || '').trim())}
                    >
                      <td className="py-3.5 px-4 font-mono font-bold text-navy">
                        <div>{ord.orderId}</div>
                        {(ord.dropshipMeta?.ref || ord.dropshipRef) && (
                          <span className="text-[10px] text-slate-400 block font-normal">
                            Ref: {ord.dropshipMeta?.ref || ord.dropshipRef}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900">{customerName}</div>
                        <div className="text-[11px] text-slate-500 font-mono">{customerPhone}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900">{partner.title}</div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[180px]">
                          {partner.subtitle}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">
                        <span className="font-bold text-slate-800">{totalQty}</span> item(s)
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-black text-[#A44101]">
                          ₹{Number(ord.totalAmount || ord.pricing?.totalAmount || 0).toLocaleString('en-IN')}
                        </div>
                        <div className="text-[10px] text-slate-500 font-bold uppercase mt-0.5">
                          {payMethod === 'cod' ? 'COD' : 'Online'} · {payStatus}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        {courier ? (
                          <div className="text-[11px] text-slate-700 font-medium flex items-center gap-1">
                            <Truck className="w-3.5 h-3.5 text-[#A44101] shrink-0" />
                            <span className="truncate max-w-[130px]">{courier}</span>
                          </div>
                        ) : null}
                        {awb ? (
                          <div className="font-mono text-[11px] text-indigo-700 font-bold flex items-center gap-1 mt-0.5">
                            <Truck className="w-3.5 h-3.5 shrink-0" />
                            <span>{awb}</span>
                          </div>
                        ) : !courier ? (
                          <span className="text-[11px] text-slate-400 font-medium">Unassigned</span>
                        ) : null}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={ord.orderStatus || ord.status || 'pending'} size="sm" />
                      </td>
                      <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => handlePrintLabel(ord.orderId)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-navy hover:bg-slate-100 transition-colors cursor-pointer"
                            title="Download Shipping Label"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedOrderId(String(ord.orderId || '').trim())}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-navy hover:bg-slate-100 transition-colors cursor-pointer"
                            title="Open order detail (same actions as standard)"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedOrderId(String(ord.orderId || '').trim())}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-navy hover:bg-slate-100 transition-colors cursor-pointer"
                            title="Details"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {labelChoiceOrderId &&
        createPortal(
          <div className="fixed inset-0 z-[10060] flex items-center justify-center p-4">
            <div
              className="absolute inset-0 bg-slate-900/50 backdrop-blur-[2px]"
              onClick={() => !labelDownloading && setLabelChoiceOrderId(null)}
            />
            <div className="relative w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-black text-navy">Download shipping label</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Order{' '}
                    <span className="font-mono font-bold text-slate-700">{labelChoiceOrderId}</span> —
                    Dropshipper config stays separate from Standard.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={labelDownloading}
                  onClick={() => setLabelChoiceOrderId(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  disabled={labelDownloading}
                  onClick={() => downloadDropshipLabel('custom')}
                  className="w-full px-4 py-3 rounded-xl bg-[#A44101] hover:bg-[#8C3701] text-white text-xs font-bold cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {labelDownloading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Printer className="w-4 h-4" />
                  )}
                  Custom label (Dropshipper settings)
                </button>
                <button
                  type="button"
                  disabled={labelDownloading}
                  onClick={() => downloadDropshipLabel('provider')}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 hover:border-navy bg-white text-navy text-xs font-bold cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {labelDownloading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Truck className="w-4 h-4" />
                  )}
                  Provider label (courier original)
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
