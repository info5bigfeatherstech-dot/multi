import React, { useState, useMemo, useEffect } from 'react';
import {
  Search, 
  ShoppingBag, 
  RefreshCw,
  Truck,
  CheckCircle2,
  Clock,
  ChevronLeft,
  ChevronRight,
  Download,
} from 'lucide-react';
import { OrderStatus, AdminOrder, mockAdminStore } from '../mockAdminStore';
import { adminOrdersApi, apiClient } from '../../../api/adminIndex';
import { canViewOrdersRevenue } from '../roles';
import { AdminOrderDetailView } from './AdminOrderDetailView';
import { AdminOrderFulfillmentPanel } from './AdminOrderFulfillmentPanel';
import {
  canAdminBulkConfirmOrderRow,
  canAdminBulkCancelOrderRow,
  canAdminBulkShipNowOrderRow,
  canAdminBulkSchedulePickupOrderRow,
  canAdminBulkSyncShiprocketOrderRow,
  canAdminBulkDownloadLabelOrderRow,
  canAdminBulkDownloadManifestOrderRow,
  isPostConfirmOrderStatus,
  type OrderEligibilityRow,
} from '../../../utils/adminOrderFulfillmentEligibility';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../../components/ui/select';
import toast from 'react-hot-toast';

interface AdminOrdersViewProps {
  initialStatusFilter?: string;
  shippingSpeedScope?: 'standard' | 'same_day' | 'all';
  viewOnly?: boolean;
  showRevenue?: boolean;
}

const ORDER_STATUS_TABS: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Ready to Ship',
  'Processing',
  'Shipped',
  'Delivered',
  'Cancelled',
  'Returned',
  'RTO'
];

export const AdminOrdersView: React.FC<AdminOrdersViewProps> = ({
  initialStatusFilter = 'Pending',
  shippingSpeedScope = 'standard',
  viewOnly = false,
  showRevenue,
}) => {
  const canSeeRevenue =
    typeof showRevenue === 'boolean'
      ? showRevenue
      : canViewOrdersRevenue(mockAdminStore.getCurrentUser()?.role);
  const [activeTab, setActiveTab] = useState<OrderStatus>(() => {
    if (initialStatusFilter && initialStatusFilter !== 'All') {
      return initialStatusFilter as OrderStatus;
    }
    return 'Pending';
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [datePreset, setDatePreset] = useState<'all' | 'today' | 'last7' | 'last30' | 'custom'>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [isReportDownloading, setIsReportDownloading] = useState(false);
  const [summaryTotals, setSummaryTotals] = useState({
    totalOrders: 0,
    totalRevenueInr: 0,
    totalPendingOrders: 0,
    totalCompletedOrders: 0,
  });
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [orders, setOrders] = useState<AdminOrder[]>(() => {
    return [];
  });
  const PAGE_SIZE = 20;
  const [isLoading, setIsLoading] = useState(false);
  const [isLiveLoaded, setIsLiveLoaded] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalOrders, setTotalOrders] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState<string>('');
  const [isBulkRunning, setIsBulkRunning] = useState(false);
  const [bulkPickupPanelOpen, setBulkPickupPanelOpen] = useState(false);
  const [bulkPickupDate, setBulkPickupDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [bulkPickupCalendar, setBulkPickupCalendar] = useState<{
    allowedDates: string[];
    defaultDate?: string;
    hasScheduleRules?: boolean;
    scheduleRulesMessage?: string;
  } | null>(null);
  const [bulkInlineError, setBulkInlineError] = useState<string | null>(null);
  const [bulkFeedback, setBulkFeedback] = useState<{
    kind: 'confirm' | 'cancel' | 'ship' | 'sync' | 'pickup';
    summary?: { total?: number; completed?: number; skipped?: number; failed?: number; pickupIdsSaved?: number };
    results?: Array<{ orderId: string; success?: boolean; skipped?: boolean; message?: string; code?: string }>;
    extraSkipped: number;
  } | null>(null);
  const [isAutoSyncing, setIsAutoSyncing] = useState(false);
  const [statusCounts, setStatusCounts] = useState<Record<OrderStatus, number>>({
    Pending: 0,
    Confirmed: 0,
    'Ready to Ship': 0,
    Processing: 0,
    Shipped: 0,
    Delivered: 0,
    Cancelled: 0,
    Returned: 0,
    RTO: 0,
  });

  const mapSummaryToStatusCounts = (summary: any, rtoOverride?: number): Record<OrderStatus, number> => {
    const b = summary?.countsByBucket || {};
    const s = summary?.countsByStatus || {};
    return {
      Pending: s.pending ?? b.new ?? 0,
      Confirmed: s.confirmed ?? b.bill_sent ?? 0,
      'Ready to Ship': s.ready_to_ship ?? b.ready_to_ship ?? 0,
      Processing: s.processing ?? b.ready_to_pick ?? 0,
      Shipped: s.shipped ?? b.in_transit ?? 0,
      Delivered: s.delivered ?? b.completed ?? 0,
      Cancelled: s.cancelled ?? b.others ?? 0,
      Returned: s.returned ?? b.returned ?? 0,
      RTO: rtoOverride ?? s.rto ?? b.rto ?? 0,
    };
  };

  const dateQuery = (() => {
    if (datePreset === 'custom') {
      if (!customFrom || !customTo) return null;
      const from = new Date(`${customFrom}T00:00:00`);
      const to = new Date(`${customTo}T23:59:59.999`);
      if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) return null;
      return { from: from.toISOString(), to: to.toISOString() };
    }
    return { rangePreset: datePreset };
  })();

  const bucketForTab = (status: OrderStatus): string | undefined => {
    const s = status.toLowerCase();
    if (s === 'pending') return 'new';
    if (s === 'confirmed') return 'bill_sent';
    if (s === 'ready to ship') return 'ready_to_ship';
    if (s === 'processing') return 'ready_to_pick';
    if (s === 'shipped') return 'in_transit';
    if (s === 'delivered') return 'completed';
    if (s === 'cancelled') return 'others';
    if (s === 'rto') return 'rto';
    return undefined;
  };

  const fetchLiveOrders = async (opts?: { silent?: boolean }) => {
    if (!dateQuery) return;
    if (!opts?.silent) setIsLoading(true);
    try {
      const summaryPromise = adminOrdersApi.getSummary({
        shippingSpeedScope,
        ...dateQuery,
      });

      if (activeTab === 'RTO') {
        const [rtoSettled, summarySettled] = await Promise.allSettled([
          adminOrdersApi.getRtoOrders(),
          summaryPromise,
        ]);

        const rtoList =
          rtoSettled.status === 'fulfilled'
            ? rtoSettled.value?.orders || rtoSettled.value?.data || (Array.isArray(rtoSettled.value) ? rtoSettled.value : [])
            : [];

        if (summarySettled.status === 'fulfilled' && summarySettled.value) {
          setStatusCounts(
            mapSummaryToStatusCounts(
              summarySettled.value,
              Array.isArray(rtoList) ? rtoList.length : undefined
            )
          );
          const totals = summarySettled.value?.totals || {};
          setSummaryTotals({
            totalOrders: Number(totals.totalOrders) || 0,
            totalRevenueInr: Number(totals.totalRevenueInr) || 0,
            totalPendingOrders: Number(totals.totalPendingOrders) || 0,
            totalCompletedOrders: Number(totals.totalCompletedOrders) || 0,
          });
        } else if (Array.isArray(rtoList)) {
          setStatusCounts((prev) => ({ ...prev, RTO: rtoList.length }));
        }

        if (Array.isArray(rtoList)) {
          setIsLiveLoaded(true);
          if (rtoList.length === 0) {
            setOrders([]);
            setTotalOrders(0);
            setTotalPages(1);
            return;
          }
          const mapped: AdminOrder[] = rtoList.map((ord: any) => ({
            id: ord.orderId || ord._id || String(Math.random()),
            orderNumber: ord.orderIdDisplay || ord.orderId || '#RTO-LIVE',
            customerName: ord.shippingAddress?.fullName || ord.customerName || (ord.contactPhone ? `Customer (${ord.contactPhone})` : 'Shopper'),
            customerPhone: ord.contactPhone || ord.shippingAddress?.phone || (ord.shippingAddress && typeof ord.shippingAddress === 'object' ? ord.shippingAddress.phone : '') || '—',
            customerEmail: ord.customerEmail || 'customer@store.com',
            items: (ord.items || []).map((it: any, idx: number) => ({
              id: it.productId || `item-${idx}`,
              productId: it.productId || 'item-1',
              productTitle: it.productTitle || it.title || ord.orderIdDisplay || 'RTO Items',
              sku: it.sku || 'SKU-RTO',
              price: it.price || it.unitPrice || 299,
              quantity: it.quantity || 1,
              image: it.image || '/images/products/placeholder.png',
            })),
            totalAmount: Math.round(ord.amountInr || ord.totalAmount || 0),
            subtotal: Math.round(ord.subtotalInr || ord.amountInr || ord.totalAmount || 0),
            discount: Math.round(ord.discountInr || 0),
            paymentMethod: (ord.paymentMethod === 'online' ? 'UPI' : (ord.paymentMethod === 'cod' ? 'COD' : 'UPI')) as any,
            paymentStatus: ord.paymentStatus === 'paid' ? 'Paid' : 'Pending',
            status: 'RTO',
            isGiftOrder: false,
            shippingAddress: typeof ord.shippingAddress === 'string' ? ord.shippingAddress : (
              ord.shippingAddress?.addressLine1 ? `${ord.shippingAddress.addressLine1}, ${ord.shippingAddress.city || ''}` : 'India'
            ),
            courier: ord.courier || ord.shippingSnapshot?.courierName || ord.shipmentInfo?.courier || null,
            courierOpsLine1: ord.courierOpsLine1 || ord.shipmentOps?.courierOpsLine1 || null,
            courierOpsLine2: ord.courierOpsLine2 || ord.shipmentOps?.courierOpsLine2 || null,
            awbCode: ord.awbCode || ord.shipmentInfo?.awbCode || ord.shipmentInfo?.trackingNumber || ord.tracking?.awb || null,
            shippingProvider: ord.shippingProvider || ord.shippingSnapshot?.provider || null,
            providerStatus: ord.providerStatus || ord.shipmentInfo?.providerStatus || null,
            opsState: ord.opsState || ord.shipmentOps?.opsState || null,
            opsStateLabel: ord.opsStateLabel || ord.shipmentOps?.opsStateLabel || null,
            rawOrder: ord,
            createdAt: ord.createdAt || new Date().toISOString(),
            updatedAt: ord.updatedAt || ord.createdAt || new Date().toISOString(),
          }));
          setOrders(mapped);
          const rtoTotal = rtoSettled.status === 'fulfilled'
            ? (rtoSettled.value?.pagination?.total ?? rtoSettled.value?.total ?? mapped.length)
            : mapped.length;
          const rtoPages = rtoSettled.status === 'fulfilled'
            ? (rtoSettled.value?.pagination?.totalPages ?? Math.max(1, Math.ceil(rtoTotal / PAGE_SIZE)))
            : 1;
          setTotalOrders(rtoTotal);
          setTotalPages(rtoPages);
          return;
        }
      }

      const [ordersSettled, summarySettled] = await Promise.allSettled([
        adminOrdersApi.getAll({
          status: activeTab.toLowerCase(),
          search: debouncedSearch.trim() || undefined,
          shippingSpeedScope,
          page: currentPage,
          limit: PAGE_SIZE,
          ...dateQuery,
        }),
        summaryPromise,
      ]);

      if (summarySettled.status === 'fulfilled' && summarySettled.value) {
        setStatusCounts(mapSummaryToStatusCounts(summarySettled.value));
        const totals = summarySettled.value?.totals || {};
        setSummaryTotals({
          totalOrders: Number(totals.totalOrders) || 0,
          totalRevenueInr: Number(totals.totalRevenueInr) || 0,
          totalPendingOrders: Number(totals.totalPendingOrders) || 0,
          totalCompletedOrders: Number(totals.totalCompletedOrders) || 0,
        });
      }

      if (ordersSettled.status !== 'fulfilled') {
        throw ordersSettled.reason;
      }
      const res = ordersSettled.value;

      const rawOrders = res.orders || res.data?.orders || res.data || (Array.isArray(res) ? res : []);
      if (Array.isArray(rawOrders)) {
        setIsLiveLoaded(true);
        if (rawOrders.length === 0) {
          setOrders([]);
          setTotalOrders(0);
          setTotalPages(1);
        } else {
        const mapped: AdminOrder[] = rawOrders.map((ord: any) => ({
          id: ord.orderId || ord._id || String(Math.random()),
          orderNumber: ord.orderIdDisplay || ord.orderId || '#ORD-LIVE',
          customerName: ord.shippingAddress?.fullName || ord.customerName || (ord.contactPhone ? `Customer (${ord.contactPhone})` : 'Indian Shopper'),
          customerPhone: ord.contactPhone || ord.shippingAddress?.phone || (ord.shippingAddress && typeof ord.shippingAddress === 'object' ? ord.shippingAddress.phone : '') || '—',
          customerEmail: ord.customerEmail || 'customer@store.com',
          items: (ord.items || []).map((it: any, idx: number) => ({
            id: it.productId || `item-${idx}`,
            productId: it.productId || 'item-1',
            productTitle: it.productTitle || it.title || ord.orderIdDisplay || 'Order Item',
            sku: it.sku || 'SKU-LIVE',
            price: it.price || it.unitPrice || 299,
            quantity: it.quantity || 1,
            image: it.image || '/images/products/placeholder.png',
          })),
          totalAmount: Math.round(ord.amountInr || ord.totalAmount || 0),
          subtotal: Math.round(ord.subtotalInr || ord.amountInr || ord.totalAmount || 0),
          discount: Math.round(ord.discountInr || 0),
          paymentMethod: (
            ord.paymentStatus === 'partially_paid' || ord.paymentInfo?.splitMode === 'advance'
              ? 'Advance + COD'
              : ord.paymentMethod === 'cod'
              ? 'COD'
              : 'UPI'
          ) as any,
          paymentStatus: (
            ord.paymentStatus === 'paid'
              ? 'Paid'
              : ord.paymentStatus === 'partially_paid'
              ? 'Advance Paid'
              : ord.paymentStatus === 'failed'
              ? 'Failed'
              : 'Pending'
          ) as any,
          status: (
            ord.orderStatus === 'confirmed' ? 'Confirmed' :
            ord.orderStatus === 'ready_to_ship' ? 'Ready to Ship' :
            ord.orderStatus === 'processing' ? 'Processing' :
            ord.orderStatus === 'shipped' ? 'Shipped' :
            ord.orderStatus === 'delivered' ? 'Delivered' :
            ord.orderStatus === 'cancelled' ? 'Cancelled' :
            ord.orderStatus === 'rto' ? 'RTO' :
            ord.orderStatus === 'returned' ? 'Returned' : 'Pending'
          ),
          isGiftOrder: Boolean(ord.isGiftOrder || (ord.orderIntentType && ord.orderIntentType.includes('gift'))),
          giftIntent: ord.isGiftOrder ? {
            isGift: true,
            recipientName: 'Gift Recipient',
            senderName: ord.shippingAddress?.fullName || ord.customerName || 'Customer',
            recipientPhone: ord.contactPhone || '',
            deliveryAddress: 'Pan India',
            giftMessage: 'Best wishes!',
            occasion: (ord.orderIntentType || 'Festival').replace('gift_', '').toUpperCase(),
            includeCard: true,
            packagingTheme: 'Classic Saffron Gold'
          } : undefined,
          shippingAddress: typeof ord.shippingAddress === 'string' ? ord.shippingAddress : (
            ord.shippingAddress?.addressLine1 ? `${ord.shippingAddress.addressLine1}, ${ord.shippingAddress.city || ''} ${ord.shippingAddress.postalCode || ''}` : 'India'
          ),
          courier: ord.courier || ord.shippingSnapshot?.courierName || ord.shipmentInfo?.courier || null,
          courierOpsLine1: ord.courierOpsLine1 || ord.shipmentOps?.courierOpsLine1 || null,
          courierOpsLine2: ord.courierOpsLine2 || ord.shipmentOps?.courierOpsLine2 || null,
          awbCode: ord.awbCode || ord.shipmentInfo?.awbCode || ord.shipmentInfo?.trackingNumber || ord.tracking?.awb || null,
          shippingProvider: ord.shippingProvider || ord.shippingSnapshot?.provider || null,
          providerStatus: ord.providerStatus || ord.shipmentInfo?.providerStatus || null,
          opsState: ord.opsState || ord.shipmentOps?.opsState || null,
          opsStateLabel: ord.opsStateLabel || ord.shipmentOps?.opsStateLabel || null,
          rawOrder: ord,
          createdAt: ord.createdAt || new Date().toISOString(),
          updatedAt: ord.updatedAt || ord.createdAt || new Date().toISOString(),
        }));
        setOrders(mapped);
        const activeTotal = res?.pagination?.total ?? res?.total ?? mapped.length;
        const activePages = res?.pagination?.totalPages ?? Math.max(1, Math.ceil(activeTotal / PAGE_SIZE));
        setTotalOrders(activeTotal);
        setTotalPages(activePages);
        setStatusCounts((prev) => ({
          ...prev,
          [activeTab]: Math.max(prev[activeTab] ?? 0, activeTotal),
        }));
        }
      }
    } catch {
      if (!opts?.silent) {
        setOrders([]);
        setTotalOrders(0);
        setTotalPages(1);
      }
    } finally {
      if (!opts?.silent) setIsLoading(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(searchQuery.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    setCurrentPage(1);
  }, [shippingSpeedScope, datePreset, customFrom, customTo, debouncedSearch]);

  useEffect(() => {
    setSelectedOrderIds([]);
    setBulkPickupPanelOpen(false);
    setBulkInlineError(null);
    setBulkFeedback(null);
    fetchLiveOrders();
  }, [activeTab, shippingSpeedScope, currentPage, datePreset, customFrom, customTo, debouncedSearch]);

  const filteredOrders = useMemo(() => {
    return isLiveLoaded ? orders : orders.filter((o) => o.status === activeTab);
  }, [orders, activeTab, isLiveLoaded]);

  const downloadOrdersReport = async () => {
    if (!dateQuery || isReportDownloading) return;
    setIsReportDownloading(true);
    try {
      const { blob, filename, truncated } = await adminOrdersApi.downloadOrdersReport({
        ...dateQuery,
        bucket: debouncedSearch ? undefined : bucketForTab(activeTab),
        search: debouncedSearch || undefined,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(truncated ? 'Order report downloaded. Latest 5000 orders included.' : 'Order report downloaded');
    } catch (err: any) {
      toast.error(err?.message || 'Could not download order report');
    } finally {
      setIsReportDownloading(false);
    }
  };

  const orderScope = shippingSpeedScope === 'same_day' ? 'ecomm' : 'ecomm';
  const visibleIds = useMemo(() => filteredOrders.map((o) => o.orderNumber || o.id), [filteredOrders]);
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedOrderIds.includes(id));

  const toEligibilityRow = (order: AdminOrder): OrderEligibilityRow => {
    if (order.rawOrder) return order.rawOrder as OrderEligibilityRow;
    return {
      orderStatus: order.status.toLowerCase().replace(/\s+/g, '_'),
      paymentStatus: order.paymentStatus === 'Paid' ? 'paid' : order.paymentStatus === 'Advance Paid' ? 'partially_paid' : 'pending',
      amountPaidInr: order.paymentStatus === 'Paid' ? order.totalAmount : 0,
      canConfirmForFulfillment: order.status === 'Pending' && (order.paymentMethod === 'COD' || order.paymentStatus === 'Paid' || order.paymentStatus === 'Advance Paid'),
      hasAwb: Boolean(order.awbCode),
      hasShipmentId: Boolean(order.awbCode),
      providerStatus: order.providerStatus || undefined,
    };
  };

  const getApiOrderId = (order: AdminOrder) =>
    String(order.rawOrder?.orderId || order.id || order.orderNumber || '').replace(/^#/, '').trim();

  const selectedRowPairs = useMemo(
    () =>
      filteredOrders
        .filter((o) => selectedOrderIds.includes(o.orderNumber || o.id))
        .map((o) => ({ order: o, apiId: getApiOrderId(o), row: toEligibilityRow(o) })),
    [filteredOrders, selectedOrderIds]
  );

  const eligibleBulkConfirmIds = useMemo(
    () => selectedRowPairs.filter((p) => canAdminBulkConfirmOrderRow(p.row)).map((p) => p.apiId),
    [selectedRowPairs]
  );
  const eligibleBulkPendingIds = useMemo(
    () => selectedRowPairs.filter((p) => canAdminBulkCancelOrderRow(p.row)).map((p) => p.apiId),
    [selectedRowPairs]
  );
  const eligibleBulkShipIds = useMemo(
    () => selectedRowPairs.filter((p) => canAdminBulkShipNowOrderRow(p.row)).map((p) => p.apiId),
    [selectedRowPairs]
  );
  const eligibleBulkPickupIds = useMemo(
    () => selectedRowPairs.filter((p) => canAdminBulkSchedulePickupOrderRow(p.row)).map((p) => p.apiId),
    [selectedRowPairs]
  );
  const eligibleBulkSyncIds = useMemo(
    () => selectedRowPairs.filter((p) => canAdminBulkSyncShiprocketOrderRow(p.row)).map((p) => p.apiId),
    [selectedRowPairs]
  );
  const eligibleBulkInvoiceIds = useMemo(
    () => selectedRowPairs.filter((p) => isPostConfirmOrderStatus(p.row.orderStatus)).map((p) => p.apiId),
    [selectedRowPairs]
  );
  const eligibleBulkManifestIds = useMemo(
    () => selectedRowPairs.filter((p) => canAdminBulkDownloadManifestOrderRow(p.row)).map((p) => p.apiId),
    [selectedRowPairs]
  );
  const eligibleBulkLabelIds = useMemo(
    () => selectedRowPairs.filter((p) => canAdminBulkDownloadLabelOrderRow(p.row)).map((p) => p.apiId),
    [selectedRowPairs]
  );

  useEffect(() => {
    if (!bulkPickupPanelOpen) return;
    let active = true;
    adminOrdersApi
      .getPickupCalendar({ daysAhead: 45 }, orderScope)
      .then((res) => {
        if (!active) return;
        const allowedDates: string[] = Array.isArray(res?.calendar?.allowedDates)
          ? res.calendar.allowedDates
          : [];
        const defaultDate: string | undefined = res?.calendar?.defaultDate;
        setBulkPickupCalendar({
          allowedDates,
          defaultDate,
          hasScheduleRules: Boolean(res?.preferences?.hasScheduleRules),
          scheduleRulesMessage: res?.scheduleRulesMessage,
        });
        if (defaultDate && allowedDates.includes(defaultDate)) {
          setBulkPickupDate(defaultDate);
        }
      })
      .catch(() => {
        // Fallback to manual date picker
      });
    return () => {
      active = false;
    };
  }, [bulkPickupPanelOpen, orderScope]);

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedOrderIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedOrderIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedOrderIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleAutoSyncStatuses = async () => {
    setIsAutoSyncing(true);
    try {
      await apiClient.post('/admin/orders/auto-sync-statuses');
      toast.success('Courier tracking statuses synced');
      await fetchLiveOrders();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to sync courier statuses');
    } finally {
      setIsAutoSyncing(false);
    }
  };

  const triggerBlobDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleBulkSchedulePickupRun = async () => {
    setBulkInlineError(null);
    setBulkFeedback(null);
    const ymd = String(bulkPickupDate || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
      setBulkInlineError('Choose a valid pickup date (YYYY-MM-DD).');
      return;
    }
    if (!eligibleBulkPickupIds.length) {
      setBulkInlineError(
        'No eligible orders. Pickup scheduling needs an AWB and no pickup date set yet (Confirmed or Processing).'
      );
      return;
    }
    setIsBulkRunning(true);
    try {
      const data = await adminOrdersApi.bulkSchedulePickup(eligibleBulkPickupIds, ymd, undefined, orderScope);
      setBulkFeedback({
        kind: 'pickup',
        summary: data?.summary,
        results: data?.results || [],
        extraSkipped: Math.max(0, selectedOrderIds.length - eligibleBulkPickupIds.length),
      });
      setBulkPickupPanelOpen(false);
      setBulkAction('');
      await fetchLiveOrders();
    } catch (err: any) {
      setBulkInlineError(err?.message || 'Bulk schedule pickup failed');
    } finally {
      setIsBulkRunning(false);
    }
  };

  const handleApplyBulkAction = async () => {
    if (selectedOrderIds.length === 0) {
      toast.error('Please select at least one order');
      return;
    }
    if (!bulkAction) {
      toast.error('Please choose a bulk action');
      return;
    }

    setBulkInlineError(null);
    setBulkFeedback(null);

    if (bulkAction === 'export_csv') {
      const selectedRows = selectedRowPairs.map((p) => p.order);
      const headers = ['Order #', 'Customer', 'Phone', 'Total (INR)', 'Payment', 'Payment Status', 'Order Status', 'Courier', 'AWB', 'Created At'];
      const csvRows = [
        headers.join(','),
        ...selectedRows.map((o) =>
          [
            o.orderNumber,
            o.customerName,
            o.customerPhone,
            o.totalAmount,
            o.paymentMethod,
            o.paymentStatus,
            o.status,
            o.courier || '',
            o.awbCode || '',
            o.createdAt,
          ]
            .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
            .join(',')
        ),
      ];
      const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
      triggerBlobDownload(blob, `orders-${activeTab.toLowerCase().replace(/\s+/g, '-')}-${Date.now()}.csv`);
      toast.success(`Exported ${selectedRows.length} order(s) to CSV`);
      return;
    }

    if (bulkAction === 'schedule_pickup') {
      if (!eligibleBulkPickupIds.length) {
        setBulkInlineError('No eligible orders need pickup scheduling (needs AWB, no pickup booked yet).');
        return;
      }
      setBulkPickupPanelOpen(true);
      return;
    }

    setIsBulkRunning(true);
    try {
      if (bulkAction === 'confirm') {
        if (!eligibleBulkConfirmIds.length) {
          setBulkInlineError('No eligible orders. Confirm applies to Pending orders with payment ready (COD or paid online).');
          return;
        }
        const data = await adminOrdersApi.bulkConfirm(eligibleBulkConfirmIds, undefined, orderScope);
        setBulkFeedback({
          kind: 'confirm',
          summary: data?.summary,
          results: data?.results || [],
          extraSkipped: Math.max(0, selectedOrderIds.length - eligibleBulkConfirmIds.length),
        });
        await fetchLiveOrders();
      } else if (bulkAction === 'cancel') {
        if (!eligibleBulkPendingIds.length) {
          setBulkInlineError('No eligible orders. Cancel applies to Pending orders only.');
          return;
        }
        if (!window.confirm(`Cancel ${eligibleBulkPendingIds.length} pending order(s)? Stock will be restored for each.`)) {
          return;
        }
        const data = await adminOrdersApi.bulkCancel(eligibleBulkPendingIds, undefined, orderScope);
        setBulkFeedback({
          kind: 'cancel',
          summary: data?.summary,
          results: data?.results || [],
          extraSkipped: Math.max(0, selectedOrderIds.length - eligibleBulkPendingIds.length),
        });
        await fetchLiveOrders();
      } else if (bulkAction === 'ship_now') {
        if (!eligibleBulkShipIds.length) {
          setBulkInlineError('No eligible orders in the selection. Bulk ship needs Confirmed orders without an AWB yet.');
          return;
        }
        const data = await adminOrdersApi.bulkShipNow(eligibleBulkShipIds, undefined, orderScope);
        setBulkFeedback({
          kind: 'ship',
          summary: data?.summary,
          results: data?.results || [],
          extraSkipped: Math.max(0, selectedOrderIds.length - eligibleBulkShipIds.length),
        });
        await fetchLiveOrders();
      } else if (bulkAction === 'sync_shiprocket') {
        if (!eligibleBulkSyncIds.length) {
          setBulkInlineError('No eligible orders. Refresh Shiprocket needs a Shiprocket shipment on the order.');
          return;
        }
        if (!window.confirm(`Refresh Shiprocket for ${eligibleBulkSyncIds.length} order(s)? This syncs status and pickup ID (SRPID).`)) {
          return;
        }
        const data = await adminOrdersApi.bulkSyncShiprocket(eligibleBulkSyncIds, undefined, orderScope);
        setBulkFeedback({
          kind: 'sync',
          summary: data?.summary,
          results: data?.results || [],
          extraSkipped: Math.max(0, selectedOrderIds.length - eligibleBulkSyncIds.length),
        });
        await fetchLiveOrders();
      } else if (bulkAction === 'download_labels_zip') {
        if (!eligibleBulkLabelIds.length) {
          setBulkInlineError('No eligible orders for label ZIP. Each row needs an AWB and shipment ID.');
          return;
        }
        const { blob, filename } = await adminOrdersApi.bulkDownloadZip(
          'shipping-labels-zip',
          eligibleBulkLabelIds,
          { concurrency: 4, labelSource: 'custom' },
          orderScope
        );
        triggerBlobDownload(blob, filename);
        toast.success(`Downloaded labels ZIP (${eligibleBulkLabelIds.length} orders)`);
      } else if (bulkAction === 'download_manifests_zip') {
        if (!eligibleBulkManifestIds.length) {
          setBulkInlineError('No eligible orders for manifest ZIP. Each row needs AWB and shipment ID.');
          return;
        }
        const { blob, filename } = await adminOrdersApi.bulkDownloadZip(
          'manifests-zip',
          eligibleBulkManifestIds,
          { concurrency: 4 },
          orderScope
        );
        triggerBlobDownload(blob, filename);
        toast.success(`Downloaded manifests ZIP (${eligibleBulkManifestIds.length} orders)`);
      } else if (bulkAction === 'download_invoices_zip') {
        if (!eligibleBulkInvoiceIds.length) {
          setBulkInlineError('No eligible orders for bulk tax invoices. Needs Confirmed (or later) orders.');
          return;
        }
        const { blob, filename } = await adminOrdersApi.bulkDownloadZip(
          'tax-invoices-zip',
          eligibleBulkInvoiceIds,
          { concurrency: 4 },
          orderScope
        );
        triggerBlobDownload(blob, filename);
        toast.success(`Downloaded tax invoices ZIP (${eligibleBulkInvoiceIds.length} orders)`);
      }
      setBulkAction('');
    } catch (err: any) {
      setBulkInlineError(err?.message || 'Bulk action failed');
    } finally {
      setIsBulkRunning(false);
    }
  };



  if (selectedOrderId) {
    return (
      <AdminOrderDetailView
        orderId={selectedOrderId}
        viewOnly={viewOnly}
        onBack={() => {
          setSelectedOrderId(null);
          fetchLiveOrders();
        }}
      />
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6 animate-fadeIn min-w-0">
      {/* 1. Header */}
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
        <div className="flex flex-col gap-2 min-w-0">
          <div className="flex items-center justify-between gap-2 min-w-0">
            <h1 className="text-xl sm:text-2xl font-black text-navy tracking-tight min-w-0 truncate">
              {shippingSpeedScope === 'same_day' ? 'Same Day Orders' : 'Orders'}
            </h1>
            <select
              value={datePreset}
              onChange={(e) => setDatePreset(e.target.value as typeof datePreset)}
              className="min-w-0 max-w-[58%] sm:max-w-none shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 sm:px-3 py-1.5 text-xs font-bold text-navy"
              aria-label="Order date filter"
            >
              <option value="all">All dates</option>
              <option value="today">Today</option>
              <option value="last7">Last 7 days</option>
              <option value="last30">Last 30 days</option>
              <option value="custom">Custom dates</option>
            </select>
          </div>

          {datePreset === 'custom' ? (
            <div className="flex flex-wrap items-center gap-2 w-full">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-navy"
                aria-label="From date"
              />
              <span className="text-xs text-slate-400">to</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-navy"
                aria-label="To date"
              />
            </div>
          ) : null}
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-stretch sm:items-center gap-2 lg:justify-end">
          {!viewOnly && (
          <button
            type="button"
            onClick={downloadOrdersReport}
            disabled={isReportDownloading || !dateQuery}
            className="flex items-center justify-center gap-1.5 text-xs font-bold text-navy bg-white hover:bg-slate-50 px-3 py-2 sm:py-1.5 rounded-lg border border-slate-200/80 shadow-2xs cursor-pointer transition-all disabled:opacity-50"
            title="Download orders CSV for the current date filter"
          >
            <Download className="w-3.5 h-3.5 text-[#A44101] shrink-0" />
            <span className="truncate">{isReportDownloading ? 'Preparing...' : 'Order report'}</span>
          </button>
          )}
          {!viewOnly && (
          <button
            type="button"
            onClick={handleAutoSyncStatuses}
            disabled={isAutoSyncing}
            className="flex items-center justify-center gap-1.5 text-xs font-bold text-navy bg-white hover:bg-slate-50 px-3 py-2 sm:py-1.5 rounded-lg border border-slate-200/80 shadow-2xs cursor-pointer transition-all active:scale-95 disabled:opacity-50"
            title="Sync Courier Tracking Statuses"
          >
            <Truck className={`w-3.5 h-3.5 text-[#A44101] shrink-0 ${isAutoSyncing ? 'animate-pulse' : ''}`} />
            <span>{isAutoSyncing ? 'Syncing...' : <><span className="sm:hidden">Couriers</span><span className="hidden sm:inline">Sync Couriers</span></>}</span>
          </button>
          )}
          <button
            type="button"
            onClick={() => fetchLiveOrders()}
            disabled={isLoading}
            className="flex items-center justify-center gap-1.5 text-xs font-bold text-navy bg-white hover:bg-slate-50 px-3 py-2 sm:py-1.5 rounded-lg border border-slate-200/80 shadow-2xs cursor-pointer transition-all active:scale-95 disabled:opacity-50"
            title="Refresh Live Orders from Backend"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#A44101] shrink-0 ${isLoading ? 'animate-spin' : ''}`} />
            <span className="truncate">{isLoading ? 'Syncing...' : 'Live Sync'}</span>
          </button>
          <span className="flex items-center justify-center text-xs font-bold text-slate-500 bg-white px-3 py-2 sm:py-1.5 rounded-lg border border-slate-200/80 shadow-2xs">
            {totalOrders || filteredOrders.length} <span className="hidden sm:inline">Orders </span>Listed
          </span>
        </div>
      </div>

      <div className={`grid grid-cols-2 gap-3 ${canSeeRevenue ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
        {[
          { label: 'Total orders', value: String(summaryTotals.totalOrders) },
          ...(canSeeRevenue
            ? [{ label: 'Total revenue', value: `₹${summaryTotals.totalRevenueInr.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` }]
            : []),
          { label: 'Pending orders', value: String(summaryTotals.totalPendingOrders) },
          { label: 'Completed orders', value: String(summaryTotals.totalCompletedOrders) },
        ].map((card) => (
          <div key={card.label} className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs px-3 sm:px-4 py-3 min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400 leading-tight">{card.label}</p>
            <p className="text-sm sm:text-lg font-black text-navy mt-1 break-words leading-tight">{card.value}</p>
          </div>
        ))}
      </div>

      {/* 2. Controls & Search Toolbar */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs space-y-3.5">
        {/* Search Bar & Bulk Actions Selector */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search order #, name, phone..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-navy focus:bg-white focus:outline-none focus:border-[#A44101] transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-navy cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {!viewOnly && (
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full lg:w-auto lg:shrink-0">
            <span className={`text-xs font-bold px-2.5 py-1.5 rounded-lg border ${
              selectedOrderIds.length > 0
                ? 'bg-orange-50 text-[#A44101] border-orange-200'
                : 'bg-slate-50 text-slate-500 border-slate-200'
            }`}>
              {selectedOrderIds.length} selected
            </span>
            {selectedOrderIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedOrderIds([])}
                className="text-xs font-bold text-slate-500 hover:text-navy underline cursor-pointer px-1"
              >
                Clear
              </button>
            )}
            <Select value={bulkAction || undefined} onValueChange={setBulkAction}>
              <SelectTrigger className="w-full sm:w-[240px] h-10 sm:h-9 bg-slate-50 font-bold text-navy" aria-label="Bulk Order Actions">
                <SelectValue placeholder="Bulk Actions..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="confirm" disabled={eligibleBulkConfirmIds.length === 0}>
                  Confirm Order(s) ({eligibleBulkConfirmIds.length})
                </SelectItem>
                <SelectItem value="cancel" disabled={eligibleBulkPendingIds.length === 0}>
                  Cancel Order(s) ({eligibleBulkPendingIds.length})
                </SelectItem>
                <SelectItem value="ship_now" disabled={eligibleBulkShipIds.length === 0}>
                  Ship Now — Shiprocket ({eligibleBulkShipIds.length})
                </SelectItem>
                <SelectItem value="sync_shiprocket" disabled={eligibleBulkSyncIds.length === 0}>
                  Refresh Shiprocket + SRPID ({eligibleBulkSyncIds.length})
                </SelectItem>
                <SelectItem value="schedule_pickup" disabled={eligibleBulkPickupIds.length === 0}>
                  Schedule Pickup… ({eligibleBulkPickupIds.length})
                </SelectItem>
                <SelectItem value="download_invoices_zip" disabled={eligibleBulkInvoiceIds.length === 0}>
                  Bulk Tax Invoices ZIP ({eligibleBulkInvoiceIds.length})
                </SelectItem>
                <SelectItem value="download_manifests_zip" disabled={eligibleBulkManifestIds.length === 0}>
                  Bulk Shiprocket Manifests ZIP ({eligibleBulkManifestIds.length})
                </SelectItem>
                <SelectItem value="download_labels_zip" disabled={eligibleBulkLabelIds.length === 0}>
                  Bulk Shipping Labels ZIP ({eligibleBulkLabelIds.length})
                </SelectItem>
                <SelectItem value="export_csv">
                  Export Selected to CSV ({selectedOrderIds.length})
                </SelectItem>
              </SelectContent>
            </Select>
            <button
              type="button"
              onClick={handleApplyBulkAction}
              disabled={selectedOrderIds.length === 0 || !bulkAction || isBulkRunning}
              className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl bg-[#A44101] hover:bg-[#8C3701] text-white text-xs font-bold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shadow-2xs"
            >
              {isBulkRunning ? 'Applying...' : 'Apply'}
            </button>
          </div>
          )}
        </div>

        {/* Bulk Selection Summary, Inline Errors, Feedback & Pickup Scheduler (Offerwale Baba workflow) */}
        {!viewOnly && (selectedOrderIds.length > 0 || bulkInlineError || bulkFeedback || bulkPickupPanelOpen) && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2.5 text-xs">
            {selectedOrderIds.length > 0 && (
              <p className="text-[11px] text-slate-600 leading-relaxed">
                <span className="font-bold text-navy">{selectedOrderIds.length}</span> selected ·{' '}
                Confirm (ready): <span className="font-bold text-navy">{eligibleBulkConfirmIds.length}</span> ·{' '}
                Cancel (pending): <span className="font-bold text-navy">{eligibleBulkPendingIds.length}</span> ·{' '}
                Ready for ship: <span className="font-bold text-navy">{eligibleBulkShipIds.length}</span> ·{' '}
                Refresh Shiprocket: <span className="font-bold text-navy">{eligibleBulkSyncIds.length}</span> ·{' '}
                Ready for pickup: <span className="font-bold text-navy">{eligibleBulkPickupIds.length}</span> ·{' '}
                Tax invoice (ZIP): <span className="font-bold text-navy">{eligibleBulkInvoiceIds.length}</span> ·{' '}
                Manifest (ZIP): <span className="font-bold text-navy">{eligibleBulkManifestIds.length}</span> ·{' '}
                Shipping label (ZIP): <span className="font-bold text-navy">{eligibleBulkLabelIds.length}</span>
              </p>
            )}

            {bulkInlineError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 flex items-center justify-between gap-2" role="alert">
                <span>{bulkInlineError}</span>
                <button
                  type="button"
                  onClick={() => setBulkInlineError(null)}
                  className="text-[11px] font-bold underline shrink-0 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            {bulkFeedback && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {bulkFeedback.kind === 'confirm'
                      ? 'Bulk confirm'
                      : bulkFeedback.kind === 'cancel'
                      ? 'Bulk cancel'
                      : bulkFeedback.kind === 'ship'
                      ? 'Bulk ship'
                      : bulkFeedback.kind === 'sync'
                      ? 'Bulk Refresh Shiprocket'
                      : 'Bulk pickup'}{' '}
                    finished: <strong>{bulkFeedback.summary?.completed ?? 0}</strong> completed,{' '}
                    <strong>{bulkFeedback.summary?.skipped ?? 0}</strong> skipped,{' '}
                    <strong>{bulkFeedback.summary?.failed ?? 0}</strong> failed (of {bulkFeedback.summary?.total ?? 0}).
                    {bulkFeedback.kind === 'sync' && bulkFeedback.summary?.pickupIdsSaved != null && (
                      <>
                        {' '}SRPID saved: <strong>{bulkFeedback.summary.pickupIdsSaved}</strong>.
                      </>
                    )}
                    {bulkFeedback.extraSkipped > 0
                      ? ` ${bulkFeedback.extraSkipped} selected row(s) were not sent (ineligible).`
                      : ''}
                  </span>
                  <button
                    type="button"
                    className="text-[11px] font-bold text-emerald-800 underline cursor-pointer"
                    onClick={() => setBulkFeedback(null)}
                  >
                    Dismiss
                  </button>
                </div>
                {Array.isArray(bulkFeedback.results) &&
                  bulkFeedback.results.some((r) => r && !r.success && !r.skipped) && (
                    <details className="mt-1">
                      <summary className="cursor-pointer text-[11px] font-bold text-emerald-900">
                        View failed rows
                      </summary>
                      <ul className="mt-1.5 max-h-40 overflow-y-auto space-y-1 text-[11px] text-slate-700 list-disc pl-4">
                        {bulkFeedback.results
                          .filter((r) => r && !r.success && !r.skipped)
                          .map((r) => (
                            <li key={r.orderId}>
                              <span className="font-mono">{r.orderId}</span>: {r.message || r.code || 'Error'}
                            </li>
                          ))}
                      </ul>
                    </details>
                  )}
              </div>
            )}

            {bulkPickupPanelOpen && (
              <div className="flex flex-wrap items-end gap-3 rounded-lg border border-orange-200 bg-white p-3">
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold uppercase text-slate-500">Pickup date</label>
                  {bulkPickupCalendar?.hasScheduleRules ? (
                    <p className="text-[10px] text-slate-500 max-w-xs">
                      Dates follow your Shiprocket panel schedule.
                    </p>
                  ) : bulkPickupCalendar?.scheduleRulesMessage ? (
                    <p className="text-[10px] text-amber-800 max-w-xs">
                      {bulkPickupCalendar.scheduleRulesMessage}
                    </p>
                  ) : null}
                  {bulkPickupCalendar?.hasScheduleRules && bulkPickupCalendar.allowedDates.length > 0 ? (
                    <Select
                      value={
                        bulkPickupCalendar.allowedDates.includes(bulkPickupDate)
                          ? bulkPickupDate
                          : bulkPickupCalendar.allowedDates[0]
                      }
                      onValueChange={setBulkPickupDate}
                    >
                      <SelectTrigger className="w-[180px] h-8 bg-white text-xs font-semibold">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {bulkPickupCalendar.allowedDates.map((d) => (
                          <SelectItem key={d} value={d}>
                            {d}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <input
                      type="date"
                      min={new Date().toISOString().slice(0, 10)}
                      value={bulkPickupDate}
                      onChange={(e) => setBulkPickupDate(e.target.value)}
                      className="bg-white border border-slate-200 text-xs px-2.5 py-1.5 rounded-lg"
                    />
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleBulkSchedulePickupRun}
                  disabled={isBulkRunning || !eligibleBulkPickupIds.length || !bulkPickupDate}
                  className="px-3.5 py-1.5 text-xs font-bold text-white bg-navy rounded-lg hover:bg-navy/90 disabled:opacity-50 cursor-pointer"
                >
                  {isBulkRunning ? 'Scheduling...' : `Schedule pickup (${eligibleBulkPickupIds.length})`}
                </button>
                <button
                  type="button"
                  onClick={() => setBulkPickupPanelOpen(false)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:underline cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        )}

        {/* Status Filter Tabs (Scrollable on Mobile) */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1 pb-1 -mx-1 px-1 border-t border-slate-100">
          {ORDER_STATUS_TABS.map((status) => {
            const count = statusCounts[status] ?? 0;
            const isActive = activeTab === status;

            return (
              <button
                key={status}
                type="button"
                onClick={() => {
                  setActiveTab(status);
                  setCurrentPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                  isActive
                    ? 'bg-navy text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <span>{status}</span>
                {status !== 'Cancelled' && (
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${
                    isActive ? 'bg-white/20 text-white' : 'bg-white text-slate-600'
                  }`}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {totalOrders > 0 ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <p className="font-bold text-slate-600">
            Page {currentPage} of {Math.max(1, totalPages)} · {totalOrders} orders
          </p>
          <div className="grid grid-cols-2 sm:flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1 || isLoading}
              className="px-3 py-2 sm:py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-bold disabled:opacity-50"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages || isLoading}
              className="px-3 py-2 sm:py-1.5 rounded-lg bg-navy text-white font-bold disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      ) : null}

      {/* 3. Orders List Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        {filteredOrders.length === 0 ? (
          <div className="p-12 text-center text-slate-400 space-y-3">
            <ShoppingBag className="w-10 h-10 mx-auto text-slate-300" />
            <h3 className="text-base font-bold text-navy">No orders found</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              There are no orders matching your selected status filter or search query.
            </p>
          </div>
        ) : (
          <>
          <div className="md:hidden">
            {!viewOnly && (
              <label className="flex items-center gap-2 px-4 py-3 border-b border-slate-100 text-xs font-bold text-slate-600">
                <input
                  type="checkbox"
                  checked={allVisibleSelected}
                  onChange={toggleSelectAll}
                  className="rounded border-slate-300 text-[#A44101] focus:ring-[#A44101] cursor-pointer"
                  aria-label="Select all orders on this page"
                />
                Select all on this page
              </label>
            )}
            <div className="divide-y divide-slate-100">
              {filteredOrders.map((order) => {
                const rowKey = order.orderNumber || order.id;
                const isSelected = selectedOrderIds.includes(rowKey);
                const phone = order.customerPhone || order.rawOrder?.contactPhone || order.rawOrder?.shippingAddress?.phone || '—';
                const courier =
                  order.courier ||
                  order.rawOrder?.courier ||
                  order.rawOrder?.shipmentInfo?.courier ||
                  order.rawOrder?.shippingSnapshot?.courierName ||
                  null;
                const awb =
                  order.awbCode ||
                  order.rawOrder?.awbCode ||
                  order.rawOrder?.shipmentInfo?.awbCode ||
                  order.rawOrder?.shipmentInfo?.trackingNumber ||
                  null;
                const courierLabel =
                  order.status === 'Cancelled'
                    ? 'Cancelled'
                    : awb || courier || (order.status === 'Delivered' ? 'Delivered' : 'Unassigned');
                return (
                  <div
                    key={`mobile-${order.id}`}
                    onClick={() => setSelectedOrderId(rowKey)}
                    className={`p-4 cursor-pointer ${isSelected ? 'bg-orange-50/40' : ''}`}
                  >
                    <div className="flex items-start gap-3">
                      {!viewOnly && (
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectOne(rowKey)}
                          onClick={(e) => e.stopPropagation()}
                          className="mt-1 rounded border-slate-300 text-[#A44101] focus:ring-[#A44101] cursor-pointer"
                          aria-label={`Select order ${order.orderNumber}`}
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-mono font-bold text-[#A44101] text-sm break-all">{order.orderNumber}</p>
                            <p className="text-[10px] text-slate-400 mt-0.5">
                              {new Date(order.createdAt).toLocaleDateString('en-IN', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </p>
                          </div>
                          <p className="font-black text-navy text-sm shrink-0">₹{order.totalAmount}</p>
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <p className="font-mono text-[11px] font-bold text-navy truncate">{phone}</p>
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider border shrink-0 ${
                              order.status === 'Pending' ? 'bg-amber-50 text-amber-800 border-amber-300' :
                              order.status === 'Confirmed' ? 'bg-blue-50 text-blue-800 border-blue-300' :
                              order.status === 'Processing' ? 'bg-purple-50 text-purple-800 border-purple-300' :
                              order.status === 'Shipped' ? 'bg-indigo-50 text-indigo-800 border-indigo-300' :
                              order.status === 'Delivered' ? 'bg-emerald-50 text-emerald-800 border-emerald-300' :
                              order.status === 'Cancelled' ? 'bg-rose-50 text-rose-800 border-rose-300' :
                              order.status === 'Returned' ? 'bg-slate-100 text-slate-700 border-slate-300' :
                              'bg-amber-100 text-amber-900 border-amber-400'
                            }`}
                          >
                            {order.status}
                          </span>
                        </div>
                        <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                          <span className="min-w-0 truncate">
                            <span className="font-bold text-slate-700">{order.paymentMethod}</span>
                            <span className={`ml-1 font-bold ${
                              order.paymentStatus === 'Paid' ? 'text-emerald-600' : order.paymentStatus === 'Advance Paid' ? 'text-sky-700' : order.paymentStatus === 'Failed' ? 'text-rose-600' : 'text-amber-600'
                            }`}>
                              {order.paymentStatus}
                            </span>
                          </span>
                          <span className="text-slate-500 truncate max-w-[48%] text-right">{courierLabel}</span>
                        </div>
                      </div>
                    </div>
                    {!viewOnly &&
                    shippingSpeedScope !== 'same_day' &&
                    String(order.rawOrder?.fulfillmentMode || '').toLowerCase() !== 'same_day' ? (
                      <div className="mt-3 pl-7" onClick={(e) => e.stopPropagation()}>
                        <AdminOrderFulfillmentPanel
                          order={order.rawOrder || order}
                          orderId={getApiOrderId(order)}
                          storefront="ecomm"
                          variant="row"
                          onChanged={() => fetchLiveOrders({ silent: true })}
                        />
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 text-slate-500 font-extrabold uppercase text-[10px] tracking-wider border-b border-slate-200/80">
                <tr>
                  {!viewOnly && (
                  <th className="py-3.5 pl-4 pr-2 w-10">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAll}
                      className="rounded border-slate-300 text-[#A44101] focus:ring-[#A44101] cursor-pointer"
                      aria-label="Select all orders on this page"
                    />
                  </th>
                  )}
                  <th className="py-3.5 px-4">Order #</th>
                  <th className="py-3.5 px-4">Number</th>
                  <th className="py-3.5 px-4">Total</th>
                  <th className="py-3.5 px-4">Payment</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Courier &amp; Ops</th>
                  {!viewOnly && <th className="py-3.5 px-4 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOrders.map((order) => {
                  const rowKey = order.orderNumber || order.id;
                  const isSelected = selectedOrderIds.includes(rowKey);
                  return (
                  <tr 
                    key={order.id} 
                    onClick={() => setSelectedOrderId(rowKey)}
                    className={`hover:bg-amber-50/30 cursor-pointer transition-colors group ${isSelected ? 'bg-orange-50/40' : ''}`}
                    title="Click to view order details"
                  >
                    {!viewOnly && (
                    <td
                      className="py-3.5 pl-4 pr-2 w-10"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectOne(rowKey)}
                        className="rounded border-slate-300 text-[#A44101] focus:ring-[#A44101] cursor-pointer"
                        aria-label={`Select order ${order.orderNumber}`}
                      />
                    </td>
                    )}

                    {/* Order Number & Timestamp */}
                    <td className="py-3.5 px-4 font-mono font-bold text-navy">
                      <span className="text-[#A44101] group-hover:underline font-bold text-left block">
                        {order.orderNumber}
                      </span>
                      <div className="text-[10px] text-slate-400 font-sans mt-0.5">
                        {new Date(order.createdAt).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </div>
                    </td>

                    {/* Phone Number */}
                    <td className="py-3.5 px-4 font-mono font-bold text-navy text-xs">
                      {order.customerPhone || order.rawOrder?.contactPhone || order.rawOrder?.shippingAddress?.phone || '—'}
                    </td>

                    {/* Total Amount */}
                    <td className="py-3.5 px-4 font-black text-navy font-roboto text-sm">
                      ₹{order.totalAmount}
                    </td>

                    {/* Payment Method & Status */}
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-700">{order.paymentMethod}</div>
                      <span className={`text-[10px] font-bold ${
                        order.paymentStatus === 'Paid' ? 'text-emerald-600' : order.paymentStatus === 'Advance Paid' ? 'text-sky-700' : order.paymentStatus === 'Failed' ? 'text-rose-600' : 'text-amber-600'
                      }`}>
                        {order.paymentStatus}
                      </span>
                    </td>

                    {/* Status Badge */}
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-black uppercase tracking-wider border shadow-2xs ${
                          order.status === 'Pending' ? 'bg-amber-50 text-amber-800 border-amber-300' :
                          order.status === 'Confirmed' ? 'bg-blue-50 text-blue-800 border-blue-300' :
                          order.status === 'Processing' ? 'bg-purple-50 text-purple-800 border-purple-300' :
                          order.status === 'Shipped' ? 'bg-indigo-50 text-indigo-800 border-indigo-300' :
                          order.status === 'Delivered' ? 'bg-emerald-50 text-emerald-800 border-emerald-300' :
                          order.status === 'Cancelled' ? 'bg-rose-50 text-rose-800 border-rose-300' :
                          order.status === 'Returned' ? 'bg-slate-100 text-slate-700 border-slate-300' :
                          'bg-amber-100 text-amber-900 border-amber-400'
                        }`}
                      >
                        {order.status}
                      </span>
                    </td>

                    {/* Courier & Ops */}
                    <td className="py-3.5 px-4">
                      {(() => {
                        const courier =
                          order.courier ||
                          order.rawOrder?.courier ||
                          order.rawOrder?.shipmentInfo?.courier ||
                          order.rawOrder?.shippingSnapshot?.courierName ||
                          null;
                        const awb =
                          order.awbCode ||
                          order.rawOrder?.awbCode ||
                          order.rawOrder?.shipmentInfo?.awbCode ||
                          order.rawOrder?.shipmentInfo?.trackingNumber ||
                          null;
                        const providerStatus =
                          order.providerStatus ||
                          order.rawOrder?.providerStatus ||
                          order.rawOrder?.shipmentInfo?.providerStatus ||
                          null;
                        const opsLine1 =
                          order.courierOpsLine1 ||
                          order.rawOrder?.courierOpsLine1 ||
                          order.rawOrder?.shipmentOps?.courierOpsLine1 ||
                          null;
                        const opsLine2 =
                          order.courierOpsLine2 ||
                          order.rawOrder?.courierOpsLine2 ||
                          order.rawOrder?.shipmentOps?.courierOpsLine2 ||
                          null;

                        // Case 1: Cancelled Order
                        if (order.status === 'Cancelled') {
                          return <span className="text-[11px] text-slate-400 font-medium">Order Cancelled</span>;
                        }

                        // Case 2: Live AWB assigned by API
                        if (awb) {
                          return (
                            <div>
                              <div className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                                <Truck className="w-3 h-3 shrink-0" />
                                <span>{awb}</span>
                              </div>
                              {(courier || providerStatus) && (
                                <div className="text-[10px] text-slate-500 font-medium mt-0.5 flex items-center gap-1">
                                  {courier && <span>{courier}</span>}
                                  {courier && providerStatus && <span>·</span>}
                                  {providerStatus && <span className="text-slate-400">{providerStatus}</span>}
                                </div>
                              )}
                            </div>
                          );
                        }

                        // Case 3: Courier assigned by API (without AWB yet)
                        if (courier) {
                          return (
                            <div>
                              <div className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-800">
                                <Truck className="w-3.5 h-3.5 text-[#A44101] shrink-0" />
                                <span>{courier}</span>
                              </div>
                              {(providerStatus || opsLine1) && (
                                <div className="text-[10px] text-slate-500 mt-0.5">
                                  {providerStatus || opsLine1}
                                </div>
                              )}
                            </div>
                          );
                        }

                        // Case 4: Real Provider Status or Ops Status from API
                        if (providerStatus || (opsLine1 && opsLine1 !== '—')) {
                          const displayStatus = providerStatus || opsLine1;
                          const isDelivered = /delivered/i.test(displayStatus);
                          const isInTransit = /transit|shipped|dispatched|out for/i.test(displayStatus);
                          const isPickup = /pickup|scheduled/i.test(displayStatus);
                          const isRtoOrIssue = /rto|exception|failed|issue/i.test(displayStatus);

                          return (
                            <div>
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                  isDelivered
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : isInTransit
                                    ? 'bg-blue-50 text-blue-800 border-blue-200'
                                    : isPickup
                                    ? 'bg-purple-50 text-purple-800 border-purple-200'
                                    : isRtoOrIssue
                                    ? 'bg-rose-50 text-rose-800 border-rose-200'
                                    : 'bg-slate-50 text-slate-700 border-slate-200'
                                }`}
                              >
                                {isDelivered ? (
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                ) : (
                                  <Clock className="w-3 h-3 text-slate-500" />
                                )}
                                <span>{displayStatus}</span>
                              </span>
                              {opsLine2 && (
                                <div className="text-[10px] text-slate-400 mt-0.5 truncate max-w-[150px]">
                                  {opsLine2}
                                </div>
                              )}
                            </div>
                          );
                        }

                        // Case 5: Delivered status according to order
                        if (order.status === 'Delivered') {
                          return (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              <span>Delivered</span>
                            </span>
                          );
                        }

                        // Case 6: No courier or ops assigned from API
                        return (
                          <span className="text-[11px] text-slate-400 font-medium">
                            Unassigned
                          </span>
                        );
                      })()}
                    </td>

                    {!viewOnly && (
                    <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-2">
                        {shippingSpeedScope !== 'same_day' &&
                        String(order.rawOrder?.fulfillmentMode || '').toLowerCase() !== 'same_day' ? (
                          <AdminOrderFulfillmentPanel
                            order={order.rawOrder || order}
                            orderId={getApiOrderId(order)}
                            storefront="ecomm"
                            variant="row"
                            onChanged={() => fetchLiveOrders({ silent: true })}
                          />
                        ) : null}
                      </div>
                    </td>
                    )}
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}

        {/* Pagination Footer */}
        {totalOrders > 0 && (
          <div className="px-4 sm:px-6 py-3.5 bg-slate-50/70 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <div className="text-slate-500 text-center sm:text-left">
              Showing <strong className="text-navy">{(currentPage - 1) * PAGE_SIZE + 1}</strong> to{' '}
              <strong className="text-navy">{Math.min(currentPage * PAGE_SIZE, totalOrders)}</strong> of{' '}
              <strong className="text-navy">{totalOrders}</strong> orders
            </div>

            <div className="flex items-center justify-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage <= 1 || isLoading}
                className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Previous Page"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-1">
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter((page) => page === 1 || page === totalPages || Math.abs(page - currentPage) <= 1)
                  .map((page, index, array) => {
                    const prev = array[index - 1];
                    const showEllipsis = prev && page - prev > 1;

                    return (
                      <React.Fragment key={page}>
                        {showEllipsis && <span className="px-1 text-slate-400">...</span>}
                        <button
                          type="button"
                          onClick={() => setCurrentPage(page)}
                          disabled={isLoading}
                          className={`w-7 h-7 rounded-lg font-bold transition-all cursor-pointer ${
                            currentPage === page
                              ? 'bg-navy text-white shadow-xs'
                              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                          }`}
                        >
                          {page}
                        </button>
                      </React.Fragment>
                    );
                  })}
              </div>

              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages || isLoading}
                className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Next Page"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminOrdersView;
