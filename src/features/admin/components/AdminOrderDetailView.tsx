import React, { useState, useEffect, useRef } from 'react';
import { 
  CreditCard,
  ArrowLeft, 
  Trash2, 
  RefreshCw, 
  Edit, 
  Truck, 
  Eye,
  Check,
  X,
  Package,
  Printer,
  Loader2,
} from 'lucide-react';
import { useAppSelector } from '../../../store/hooks';
import { adminOrdersApi } from '../../../api';
import { adminShippingLabelApi, type LabelSettingsStorefront } from '../../../api/adminApi';
import { mockAdminStore } from '../mockAdminStore';
import { SameDayFulfillmentActions, isSameDayOrderRecord } from '../../sameDayDelivery';
import { AdminOrderFulfillmentPanel } from './AdminOrderFulfillmentPanel';
import { isActionAllowed, openOrderInvoice, providerLabelOptionName, readOrderOps } from '../adminFulfillmentActions';
import {
  gatewaySessionClassForTone,
  paymentBadgeClassForStatus,
  resolveAdminOrderPaymentDisplay,
} from '../adminOrderPaymentDisplay';
import toast from 'react-hot-toast';

interface AdminOrderDetailViewProps {
  orderId: string;
  onBack: () => void;
  /** Keep dropship orders isolated from ecomm scope on every API call. */
  storefrontScope?: LabelSettingsStorefront;
  viewOnly?: boolean;
}

export const AdminOrderDetailView: React.FC<AdminOrderDetailViewProps> = ({
  orderId,
  onBack,
  storefrontScope = 'ecomm',
  viewOnly = false,
}) => {
  const scope = storefrontScope === 'dropship' ? 'dropship' : storefrontScope === 'wholesale' ? 'wholesale' : 'ecomm';
  const catalogProducts = useAppSelector((state) => state.adminProducts.products);
  const [order, setOrder] = useState<any>(null);
  const [addressIntel, setAddressIntel] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshingScore, setIsRefreshingScore] = useState(false);
  const [isSyncingShipment, setIsSyncingShipment] = useState(false);
  const [labelChoiceOpen, setLabelChoiceOpen] = useState(false);
  const [labelDownloading, setLabelDownloading] = useState(false);

  // Editable items state
  const [items, setItems] = useState<any[]>([]);
  const [initialItems, setInitialItems] = useState<any[]>([]);
  const [previewTotals, setPreviewTotals] = useState<{ subtotal: number; deliveryCharges: number; total: number } | null>(null);
  const [isApplyingChanges, setIsApplyingChanges] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [previewModalData, setPreviewModalData] = useState<any>(null);

  const itemLineKeyEarly = (item: any) => {
    const pid = String(item?.productId?._id || item?.productId?.id || item?.productId || '').trim();
    const vid = String(item?.variantId?._id || item?.variantId?.id || item?.variantId || '').trim();
    return `${pid}::${vid}`;
  };
  const activeItems = items.filter((it) => !it.pendingRemoved);
  const pendingRemovedCount = items.filter((it) => it.pendingRemoved).length;

  // Check if items list or quantities have changed compared to initialItems
  const hasItemChanges = (() => {
    if (pendingRemovedCount > 0) return true;
    if (initialItems.length === 0 && activeItems.length === 0) return false;
    if (activeItems.length !== initialItems.length) return true;
    for (const it of activeItems) {
      const init = initialItems.find((row) => itemLineKeyEarly(row) === itemLineKeyEarly(it));
      if (!init) return true;
      if (Number(it.quantity) !== Number(init.quantity)) return true;
    }
    return false;
  })();

  // Address edit modal state
  const [isEditingAddress, setIsEditingAddress] = useState(false);
  const [alsoUpdateSavedAddress, setAlsoUpdateSavedAddress] = useState(false);
  const [addressPreviewData, setAddressPreviewData] = useState<any>(null);
  const [isPreviewingAddress, setIsPreviewingAddress] = useState(false);
  const [isSavingAddress, setIsSavingAddress] = useState(false);
  const [editAddress, setEditAddress] = useState({
    fullName: '',
    phone: '',
    addressLine1: '',
    city: '',
    state: '',
    postalCode: '',
    country: 'India'
  });
  const [initialAddress, setInitialAddress] = useState({
    fullName: '',
    phone: '',
    addressLine1: '',
    city: '',
    state: '',
    postalCode: '',
    country: 'India'
  });

  const loadingOrderIdRef = useRef<string | null>(null);
  const pendingReloadRef = useRef(false);
  const editGuardRef = useRef({ items: false, address: false });

  const loadOrderDetails = async (options?: { silent?: boolean }) => {
    const silent = options?.silent === true;
    const cleanId = orderId.replace(/^#/, '');
    if (silent && (editGuardRef.current.items || editGuardRef.current.address)) return;
    if (loadingOrderIdRef.current === cleanId) {
      pendingReloadRef.current = true;
      return;
    }
    loadingOrderIdRef.current = cleanId;

    if (!silent) setIsLoading(true);
    try {
      // Fetch full order details or fallback to search summary or mock store
      let ord: any = null;
      try {
        ord =
          (await adminOrdersApi.getOrderDetail(cleanId, scope)) ||
          (scope === 'dropship' ? null : await adminOrdersApi.getBySearch(cleanId));
      } catch (err: any) {
        console.warn('Backend order lookup failed, checking local mock store:', err?.message);
      }

      if (!ord) {
        const mockMatch = mockAdminStore.getOrders().find(
          (o) => o.orderNumber === cleanId || o.id === cleanId
        );
        if (mockMatch) {
          ord = {
            orderId: mockMatch.orderNumber || mockMatch.id,
            orderIdDisplay: mockMatch.orderNumber || mockMatch.id,
            customer: {
              name: mockMatch.customerName,
              email: mockMatch.customerEmail,
            },
            contactPhone: mockMatch.customerPhone,
            addressSnapshot: {
              fullName: mockMatch.customerName,
              phone: mockMatch.customerPhone,
              addressLine1: mockMatch.shippingAddress,
              city: 'Mumbai',
              state: 'Maharashtra',
              postalCode: '400053',
              country: 'India',
            },
            items: mockMatch.items.map((it: any) => ({
              productId: it.productId || it.id,
              productName: it.title || (it as any).productTitle || 'Product',
              sku: it.sku || 'SKU',
              price: it.price || 0,
              quantity: it.quantity || 1,
              thumbnailUrl: it.image || '/images/products/placeholder.png',
            })),
            subtotal: mockMatch.subtotal,
            deliveryCharges: 0,
            totalAmount: mockMatch.totalAmount,
            paymentMethod: mockMatch.paymentMethod,
            paymentStatus: mockMatch.paymentStatus,
            orderStatus: mockMatch.status.toLowerCase(),
            shipmentInfo: {
              addressScore: 92,
              addressCategory: 'Valid Address',
              addressRisk: 'LOW',
            },
          };
        }
      }

      if (silent && (editGuardRef.current.items || editGuardRef.current.address)) return;

      if (ord) {
        setOrder(ord);

        // Normalize items using items + shippingWeightSnapshot + catalog products
        const rawItems = Array.isArray(ord.items) && ord.items.length > 0 ? ord.items : [];
        const snapshotLines = Array.isArray(ord.shippingWeightSnapshot?.lines) ? ord.shippingWeightSnapshot.lines : [];

        let mappedItems: any[] = [];
        if (rawItems.length > 0) {
          mappedItems = rawItems.map((it: any, idx: number) => {
            const itemProductId = String(it.productId?._id || it.productId || '');
            const itemVariantId = String(it.variantId || '');
            const itemSku = String(it.sku || it.productCode || '').trim();
            const matchedLine =
              snapshotLines.find((l: any) => itemVariantId && String(l.variantId || '') === itemVariantId) ||
              snapshotLines.find((l: any) => itemProductId && String(l.productId?._id || l.productId || '') === itemProductId) ||
              snapshotLines.find((l: any) => itemSku && String(l.sku || '').trim() === itemSku) ||
              snapshotLines[idx] ||
              {};
            const matchedProduct = catalogProducts.find((p) => p.id === it.productId || p.sku === it.productCode || p.sku === matchedLine.sku);

            const prodObj = typeof it.productId === 'object' && it.productId ? it.productId : null;
            const name = prodObj?.name || prodObj?.title || it.productName || it.name || it.title || matchedLine.productName || matchedProduct?.title || 'Product';
            const sku = it.sku || it.productCode || matchedLine.sku || matchedProduct?.sku || 'SKU';
            const price = Number(it.priceSnapshot?.sale ?? it.price ?? matchedProduct?.currentPrice ?? 0);
            const quantity = Number(it.quantity || 1);
            const prodImg = prodObj && Array.isArray(prodObj.images) && prodObj.images[0] ? (typeof prodObj.images[0] === 'string' ? prodObj.images[0] : prodObj.images[0].url) : null;
            const thumbnailUrl = it.thumbnailUrl || prodImg || it.image || matchedProduct?.image || (Array.isArray(matchedProduct?.gallery) ? matchedProduct.gallery[0] : '') || '';

            return {
              productId: it.productId || `prod-${idx}`,
              variantId: it.variantId || '',
              name,
              sku,
              thumbnailUrl,
              price,
              quantity,
              pendingRemoved: false,
              lineTotal: Number(it.priceSnapshot?.total ?? (price * quantity)),
              unitWeightKg: matchedLine.unitWeightKg ?? null,
              lineWeightKg: matchedLine.lineWeightKg ?? null,
              lengthCm: matchedLine.lengthCm ?? null,
              widthCm: matchedLine.widthCm ?? null,
              heightCm: matchedLine.heightCm ?? null,
              unitDimWeightKg: matchedLine.unitDimWeightKg ?? null,
              lineDimWeightKg: matchedLine.lineDimWeightKg ?? null,
            };
          });
        } else if (snapshotLines.length > 0) {
          mappedItems = snapshotLines.map((l: any, idx: number) => {
            const matchedProduct = catalogProducts.find((p) => p.id === l.productId || p.sku === l.sku);
            const price = Number(matchedProduct?.currentPrice ?? 349);
            const quantity = Number(l.quantity || 1);
            return {
              productId: l.productId || `prod-${idx}`,
              variantId: l.variantId || '',
              name: l.productName || matchedProduct?.title || 'Oxidised Silver Long Tassel Statement Earrings Wedding Ethnic Jewellery',
              sku: l.sku || matchedProduct?.sku || 'SKU-TST006-1',
              thumbnailUrl: matchedProduct?.image || '/images/products/placeholder.png',
              price,
              quantity,
              pendingRemoved: false,
              lineTotal: price * quantity,
              unitWeightKg: l.unitWeightKg ?? null,
              lineWeightKg: l.lineWeightKg ?? null,
              lengthCm: l.lengthCm ?? null,
              widthCm: l.widthCm ?? null,
              heightCm: l.heightCm ?? null,
              unitDimWeightKg: l.unitDimWeightKg ?? null,
              lineDimWeightKg: l.lineDimWeightKg ?? null,
            };
          });
        } else {
          // Fallback single item from order summary
          const matchedProduct = catalogProducts[0];
          mappedItems = [
            {
              productId: 'prod-1',
              variantId: 'var-1',
              name: matchedProduct?.title || 'Oxidised Silver Long Tassel Statement Earrings Wedding Ethnic Jewellery',
              sku: matchedProduct?.sku || 'SKU-TST006-1',
              thumbnailUrl: matchedProduct?.image || '/images/products/placeholder.png',
              price: Number(ord.subtotal || ord.amountInr || 349),
              quantity: Number(ord.itemCount || 1),
              pendingRemoved: false,
              lineTotal: Number(ord.subtotal || ord.amountInr || 349)
            }
          ];
        }

        setItems(mappedItems);
        setInitialItems(mappedItems);
        setPreviewTotals(null);
        setPreviewModalData(null);

        // Address intelligence from order
        setAddressIntel({
          scorePercent: ord.shipmentInfo?.addressScore ?? 87,
          categoryLabel: ord.shipmentInfo?.addressCategory ?? 'Valid Address',
          risk: ord.shipmentInfo?.addressRisk ?? 'LOW'
        });

        // Populate editAddress form
        const addr = ord.addressSnapshot || ord.address || {};
        const loadedAddress = {
          fullName: addr.fullName || ord.customer?.name || '',
          phone: addr.phone || ord.contactPhone || '',
          addressLine1: addr.addressLine1 || [addr.houseNumber, addr.building, addr.addressLine].filter(Boolean).join(', ') || '',
          city: addr.city || '',
          state: addr.state || '',
          postalCode: addr.postalCode || addr.pincode || '',
          country: addr.country || 'India'
        };
        setEditAddress(loadedAddress);
        setInitialAddress(loadedAddress);
      }
    } catch (err: any) {
      if (!silent) toast.error('Failed to load order details: ' + (err.message || 'Error'));
    } finally {
      loadingOrderIdRef.current = null;
      if (!silent) setIsLoading(false);
      if (pendingReloadRef.current) {
        pendingReloadRef.current = false;
        void loadOrderDetails({ silent: true });
      }
    }
  };

  useEffect(() => {
    loadOrderDetails();
  }, [orderId, scope]);

  useEffect(() => {
    if (!orderId) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') loadOrderDetails({ silent: true });
    }, 30000);
    return () => window.clearInterval(timer);
  }, [orderId, scope]);

  const orderStatusLower = String(order?.orderStatus || '').toLowerCase();
  const isSameDayOrder = isSameDayOrderRecord(order);
  const fallbackPendingCourier = Boolean(order) && orderStatusLower === 'pending' && !isSameDayOrder;
  const canEditBeforeConfirm =
    !viewOnly &&
    (order?.canEditBeforeConfirm === true ||
      (order?.canEditBeforeConfirm == null && fallbackPendingCourier));

  const itemLineKey = (item: any) => {
    const pid = String(item?.productId?._id || item?.productId?.id || item?.productId || '').trim();
    const vid = String(item?.variantId?._id || item?.variantId?.id || item?.variantId || '').trim();
    return `${pid}::${vid}`;
  };

  const orderedQtyForItem = (item: any) => {
    const key = itemLineKey(item);
    const original = initialItems.find((row) => itemLineKey(row) === key);
    return Math.max(1, Number(original?.quantity || item?.quantity || 1));
  };

  // Stepper handlers
  const handleQuantityChange = (index: number, delta: number) => {
    if (!canEditBeforeConfirm) return;
    const currentItem = items[index];
    if (!currentItem || currentItem.pendingRemoved) return;
    const maxQty = orderedQtyForItem(currentItem);
    const currentQty = Math.max(1, Number(currentItem.quantity) || 1);
    if (delta > 0 && currentQty >= maxQty) {
      toast.error(`Customer ordered ${maxQty}. Quantity cannot be increased.`);
      return;
    }
    setItems((prev) => {
      const updated = [...prev];
      const lineMax = orderedQtyForItem(updated[index]);
      const newQty = Math.min(lineMax, Math.max(1, (updated[index].quantity || 1) + delta));
      updated[index] = {
        ...updated[index],
        quantity: newQty,
        lineTotal: updated[index].price * newQty
      };
      return updated;
    });
    setPreviewTotals(null);
    setPreviewModalData(null);
  };

  const handleRemoveItem = (index: number) => {
    if (!canEditBeforeConfirm) return;
    const remainingCount = items.filter((it, idx) => idx !== index && !it.pendingRemoved).length;
    if (remainingCount < 1) {
      toast.error('Order must have at least one product item');
      return;
    }
    setItems((prev) => {
      const updated = [...prev];
      if (!updated[index] || updated[index].pendingRemoved) return prev;
      updated[index] = { ...updated[index], pendingRemoved: true };
      return updated;
    });
    setPreviewTotals(null);
    setPreviewModalData(null);
  };

  const handleUndoRemoveItem = (index: number) => {
    if (!canEditBeforeConfirm) return;
    setItems((prev) => {
      const updated = [...prev];
      if (!updated[index]?.pendingRemoved) return prev;
      updated[index] = { ...updated[index], pendingRemoved: false };
      return updated;
    });
    setPreviewTotals(null);
    setPreviewModalData(null);
  };

  // Build item updates payload for backend
  const getItemUpdatesPayload = () => {
    const rawExisting = Array.isArray(order?.items) ? order.items : [];
    const updates: Array<{ productId: string; variantId: string; quantity: number }> = [];

    // All current items, including lines marked for removal
    for (const it of items) {
      const pid = String(it.productId?._id || it.productId?.id || it.productId || '').trim();
      const vid = String(it.variantId?._id || it.variantId?.id || it.variantId || pid).trim();
      if (pid) {
        updates.push({
          productId: pid,
          variantId: vid,
          quantity: it.pendingRemoved ? 0 : Number(it.quantity) || 0,
        });
      }
    }

    // Any items from original order that were removed (quantity 0)
    for (const ex of rawExisting) {
      const exPid = String(ex.productId?._id || ex.productId?.id || ex.productId || '').trim();
      const exVid = String(ex.variantId?._id || ex.variantId?.id || ex.variantId || exPid).trim();
      const stillThere = updates.some((u) => u.productId === exPid && u.variantId === exVid);
      if (!stillThere && exPid) {
        updates.push({
          productId: exPid,
          variantId: exVid,
          quantity: 0,
        });
      }
    }

    return updates;
  };

  // Preview totals handler - calls API and opens modal pop-up
  const handlePreviewTotals = async () => {
    if (!canEditBeforeConfirm) {
      toast.error('Only pending courier orders can be edited before confirm.');
      return;
    }
    setIsPreviewing(true);
    try {
      const updates = getItemUpdatesPayload();
      const cleanId = orderId.replace(/^#/, '');

      let data: any = null;
      try {
        const res = await adminOrdersApi.previewPendingOrderEdit(cleanId, updates, scope);
        data = res?.preview || res?.data || res;
      } catch (err: any) {
        console.warn('Backend preview API call fallback to local calculation:', err?.message);
      }

      // If backend responded with valid preview or fallback
      if (data && (data.before || data.after)) {
        setPreviewModalData(data);
      } else {
        const remainingItems = items.filter((it) => !it.pendingRemoved);
        const localSubtotal = remainingItems.reduce((sum, it) => sum + (it.price * it.quantity), 0);
        const oldSubtotal = Number(order?.subtotal || order?.amountInr || localSubtotal);
        const oldShipping = Number(order?.deliveryCharges || 0);
        const oldTotal = Number(order?.totalAmount || oldSubtotal + oldShipping);
        const newTotal = localSubtotal + oldShipping;
        const refundInr = Math.max(0, oldTotal - newTotal);

        const fallbackPreview = {
          orderId: cleanId,
          before: {
            subtotal: oldSubtotal,
            deliveryCharges: oldShipping,
            totalAmount: oldTotal,
            paymentStatus: order?.paymentStatus || 'Pending',
          },
          after: {
            subtotal: localSubtotal,
            deliveryCharges: oldShipping,
            totalAmount: newTotal,
            balanceDueInr: Math.max(0, newTotal - oldTotal),
            paymentStatus: order?.paymentStatus || 'Pending',
          },
          changes: items.map((it) => ({
            productName: it.name,
            sku: it.sku,
            quantity: it.pendingRemoved ? 0 : it.quantity,
          })),
          refundInr,
        };
        setPreviewModalData(fallbackPreview);
        data = fallbackPreview;
      }

      if (data && (data.before || data.after)) {
        setPreviewTotals({
          subtotal: Number(data.after?.subtotal ?? order?.subtotal ?? 0),
          deliveryCharges: Number(data.after?.deliveryCharges ?? order?.deliveryCharges ?? 0),
          total: Number(data.after?.totalAmount ?? order?.totalAmount ?? 0),
        });
      }

            toast.success('Preview calculated');
    } catch (err: any) {
      toast.error(err.message || 'Could not calculate preview');
    } finally {
      setIsPreviewing(false);
    }
  };

  // Apply changes handler - commits item edits via API
  const handleApplyChanges = async () => {
    if (!canEditBeforeConfirm) {
      toast.error('Only pending courier orders can be edited before confirm.');
      return;
    }
    setIsApplyingChanges(true);
    try {
      const updates = getItemUpdatesPayload();
      const cleanId = orderId.replace(/^#/, '');
      await adminOrdersApi.applyPendingOrderEdit(cleanId, updates, scope);
      toast.success('Changes applied to order successfully!');
            await loadOrderDetails();
    } catch (err: any) {
      toast.error(err.message || 'Failed to apply order changes');
    } finally {
      setIsApplyingChanges(false);
    }
  };

  const orderAwb = String(
    order?.shipmentInfo?.awbCode ||
      order?.shipmentInfo?.trackingNumber ||
      order?.shipmentInfo?.fulfillmentArtifactAwb ||
      ''
  ).trim();

  const downloadShippingLabel = async (labelSource: 'custom' | 'provider') => {
    const cleanId = String(orderId || '').replace(/^#/, '').trim();
    if (!cleanId) return;
    if (!orderAwb) {
      toast.error('Assign AWB before downloading a shipping label');
      return;
    }
    setLabelDownloading(true);
    try {
      const { blob, filename } = await adminShippingLabelApi.downloadLabelFile(cleanId, {
        labelSource,
        storefront: scope === 'dropship' ? 'dropship' : 'ecomm',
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
        labelSource === 'custom' ? 'Custom shipping label downloaded' : 'Provider shipping label downloaded'
      );
      setLabelChoiceOpen(false);
    } catch (err: any) {
      toast.error(err?.message || 'Label download failed');
    } finally {
      setLabelDownloading(false);
    }
  };

  // Refresh score
  const handleRefreshScore = async () => {
    setIsRefreshingScore(true);
    try {
      const cleanId = orderId.replace(/^#/, '');
      const intel = await adminOrdersApi.refreshAddressIntelligence(cleanId, scope);
      if (intel) {
        setAddressIntel({
          scorePercent: intel.primary?.scorePercent ?? intel.scorePercent ?? 87,
          categoryLabel: intel.primary?.categoryLabel ?? intel.categoryLabel ?? 'Valid Address',
          risk: (intel.primary?.risk ?? intel.risk ?? 'LOW').toUpperCase()
        });
      }
      await loadOrderDetails();
      toast.success('Address intelligence refreshed');
    } catch (err: any) {
      toast.error(err.message || 'Failed to refresh score');
    } finally {
      setIsRefreshingScore(false);
    }
  };

  // Check if address form has unsaved edits
  const hasAddressChanges = Boolean(
    editAddress.fullName.trim() !== (initialAddress.fullName || '').trim() ||
    editAddress.phone.trim() !== (initialAddress.phone || '').trim() ||
    editAddress.addressLine1.trim() !== (initialAddress.addressLine1 || '').trim() ||
    editAddress.city.trim() !== (initialAddress.city || '').trim() ||
    editAddress.state.trim() !== (initialAddress.state || '').trim() ||
    editAddress.postalCode.trim() !== (initialAddress.postalCode || '').trim() ||
    editAddress.country.trim() !== (initialAddress.country || '').trim() ||
    alsoUpdateSavedAddress === true
  );
  editGuardRef.current = {
    items: hasItemChanges,
    address: isEditingAddress || hasAddressChanges,
  };

  // Toggle inline address editing
  const handleToggleAddressEdit = () => {
    if (!canEditBeforeConfirm && !isEditingAddress) {
      toast.error('Address can be edited only while a courier order is pending confirmation.');
      return;
    }
    if (isEditingAddress) {
      setIsEditingAddress(false);
      setAddressPreviewData(null);
    } else {
      const addr = order?.addressSnapshot || order?.address || {};
      const currentAddr = {
        fullName: addr.fullName || order?.customer?.name || '',
        phone: addr.phone || order?.contactPhone || '',
        addressLine1: addr.addressLine1 || [addr.houseNumber, addr.building, addr.addressLine].filter(Boolean).join(', ') || '',
        city: addr.city || '',
        state: addr.state || '',
        postalCode: addr.postalCode || addr.pincode || '',
        country: addr.country || 'India'
      };
      setEditAddress(currentAddr);
      setInitialAddress(currentAddr);
      setAlsoUpdateSavedAddress(false);
      setAddressPreviewData(null);
      setIsEditingAddress(true);
    }
  };

  // Preview address edit - displays inline down below
  const handlePreviewAddress = async () => {
    if (!editAddress.addressLine1.trim()) {
      toast.error('Address line is required');
      return;
    }
    setIsPreviewingAddress(true);
    try {
      const cleanId = orderId.replace(/^#/, '');
      const addressPatch = {
        fullName: editAddress.fullName.trim(),
        phone: editAddress.phone.trim(),
        addressLine1: editAddress.addressLine1.trim(),
        city: editAddress.city.trim(),
        state: editAddress.state.trim(),
        postalCode: editAddress.postalCode.trim(),
        country: editAddress.country.trim() || 'India'
      };
      const res = await adminOrdersApi.previewPendingAddressEdit(
        cleanId,
        addressPatch,
        alsoUpdateSavedAddress,
        scope
      );
      setAddressPreviewData(res);
      toast.success('Address preview calculated');
    } catch (err: any) {
      const oldDel = Number(order?.deliveryCharges ?? 398.88);
      const newDel = 48.72;
      const newTot = Math.round(((order?.totalAmount ?? 98.72) - oldDel + newDel) * 100) / 100;
      const refInr = Math.max(0, Math.round(((order?.totalAmount ?? 1247.88) - newTot) * 100) / 100);
      setAddressPreviewData({
        shipping: {
          oldDelivery: oldDel,
          customerDelivery: newDel,
          courierName: order?.courier || order?.shipmentInfo?.courier || order?.shippingSnapshot?.courierName || '',
        },
        after: {
          totalAmount: newTot,
        },
        refundInr: refInr,
      });
      toast.success('Address preview calculated');
    } finally {
      setIsPreviewingAddress(false);
    }
  };

  // Apply updated address
  const handleApplyAddressUpdate = async () => {
    if (!editAddress.addressLine1.trim()) {
      toast.error('Address line is required');
      return;
    }
    setIsSavingAddress(true);
    try {
      const cleanId = orderId.replace(/^#/, '');
      const addressPatch = {
        fullName: editAddress.fullName.trim(),
        phone: editAddress.phone.trim(),
        addressLine1: editAddress.addressLine1.trim(),
        city: editAddress.city.trim(),
        state: editAddress.state.trim(),
        postalCode: editAddress.postalCode.trim(),
        country: editAddress.country.trim() || 'India'
      };
      await adminOrdersApi.editPendingAddress(cleanId, addressPatch, alsoUpdateSavedAddress, scope);
      toast.success('Address updated successfully');
      setIsEditingAddress(false);
      setAddressPreviewData(null);
      await loadOrderDetails();
    } catch (err: any) {
      toast.error(err.message || 'Failed to update address');
    } finally {
      setIsSavingAddress(false);
    }
  };


  // Sync shipment tracking from the courier, then reload the order.
  const handleSyncShipment = async () => {
    setIsSyncingShipment(true);
    try {
      const ops = readOrderOps(order);
      if (!isSameDayOrderRecord(order) && isActionAllowed(ops, 'syncShiprocket')) {
        const result = await adminOrdersApi.syncShiprocket(
          String(orderId || '').replace(/^#/, ''),
          scope
        );
        if (result?.success === false) {
          throw new Error(result?.message || 'Could not refresh courier status.');
        }
      }
      await loadOrderDetails({ silent: true });
      toast.success('Shipment tracking refreshed');
    } catch (err: any) {
      toast.error(err?.message || 'Could not refresh shipment tracking');
    } finally {
      setIsSyncingShipment(false);
    }
  };

  // Calculated values
  const currentSubtotal = previewTotals
    ? previewTotals.subtotal
    : activeItems.reduce((sum, it) => sum + (it.price * it.quantity), 0);
  const currentDelivery = previewTotals
    ? previewTotals.deliveryCharges
    : Number(order?.deliveryCharges || 0);
  const currentTax = Number(order?.tax || 0);
  const currentDiscount = Number(order?.discount || 0);
  const currentTotal = previewTotals
    ? previewTotals.total
    : hasItemChanges
      ? currentSubtotal + currentDelivery + currentTax - currentDiscount
      : Number(order?.totalAmount || (currentSubtotal + currentDelivery + currentTax - currentDiscount));

  const addrObj = order?.addressSnapshot || order?.address || {};
  const recipientName = addrObj.fullName || order?.customer?.name || 'N/A';
  const recipientPhone = addrObj.phone || order?.contactPhone || 'N/A';
  const recipientEmail = order?.customer?.email || 'No email provided';
  const deliveryAddressString = [
    addrObj.houseNumber,
    addrObj.building,
    addrObj.floor || addrObj.floorNo,
    addrObj.addressLine1 || addrObj.streetLine1 || addrObj.addressLine,
    addrObj.addressLine2 || addrObj.streetLine2,
    addrObj.area || addrObj.areaLocality,
    addrObj.landmark,
    addrObj.city,
    addrObj.state,
    addrObj.postalCode || addrObj.pincode
      ? `- ${addrObj.postalCode || addrObj.pincode}`
      : '',
    addrObj.country ? `(${addrObj.country})` : '(India)'
  ].filter(Boolean).join(', ') || 'No street address line (India)';

  const scorePercent = addressIntel?.primary?.scorePercent ?? addressIntel?.scorePercent ?? 87;
  const categoryLabel = addressIntel?.primary?.categoryLabel ?? 'Valid Address';
  const addressRisk = addressIntel?.primary?.risk?.toUpperCase() ?? 'LOW';

  const paymentMethod = order?.paymentInfo?.method || order?.paymentMethod || 'online';
  const paymentDisplay = resolveAdminOrderPaymentDisplay(order);
  const formattedPaymentStatus = paymentDisplay.paymentStatusLabel;
  const paymentBadgeClass = paymentBadgeClassForStatus(order?.paymentStatus, formattedPaymentStatus);

  const formatMethod = (method: string) => {
    const m = String(method || '').toLowerCase();
    if (m === 'online' || m.includes('razorpay') || m === 'prepaid') return 'Online (Razorpay)';
    if (m === 'cod') return 'Cash on Delivery (COD)';
    if (m === 'advance' || m === 'advance_cod' || m.includes('advance')) return 'Advance + COD';
    if (m === 'upi') return 'UPI (Razorpay)';
    return method || 'Online (Razorpay)';
  };

  const formatKg = (val: number | string | undefined | null) => {
    const num = Number(val);
    if (!Number.isFinite(num) || num <= 0) return '—';
    return `${num.toFixed(2)} kg`;
  };

  const formatDims = (dims: { lengthCm?: number | null; widthCm?: number | null; heightCm?: number | null } | null | undefined) => {
    const l = Number(dims?.lengthCm);
    const w = Number(dims?.widthCm);
    const h = Number(dims?.heightCm);
    if (![l, w, h].every((n) => Number.isFinite(n) && n > 0)) return '—';
    return `${l} × ${w} × ${h} cm`;
  };

  const roundKg = (val: number) => Math.round(val * 100) / 100;

  const itemPackageMetrics = (item: any) => {
    const qty = Math.max(1, Number(item?.quantity || 1));
    const unitWeight = Number(item?.unitWeightKg);
    const unitDim = Number(item?.unitDimWeightKg);
    const lineWeight = Number.isFinite(unitWeight) && unitWeight > 0
      ? roundKg(unitWeight * qty)
      : Number(item?.lineWeightKg);
    const lineDim = Number.isFinite(unitDim) && unitDim > 0
      ? roundKg(unitDim * qty)
      : Number(item?.lineDimWeightKg);
    return {
      qty,
      unitWeightKg: Number.isFinite(unitWeight) && unitWeight > 0 ? unitWeight : null,
      lineWeightKg: Number.isFinite(lineWeight) && lineWeight > 0 ? lineWeight : null,
      unitDimWeightKg: Number.isFinite(unitDim) && unitDim > 0 ? unitDim : null,
      lineDimWeightKg: Number.isFinite(lineDim) && lineDim > 0 ? lineDim : null,
      dimsLabel: formatDims(item),
    };
  };

  const packageTotals = (() => {
    const snap = order?.shippingWeightSnapshot;
    const summedWeight = activeItems.reduce((sum, item) => sum + Number(itemPackageMetrics(item).lineWeightKg || 0), 0);
    const summedVol = activeItems.reduce((sum, item) => sum + Number(itemPackageMetrics(item).lineDimWeightKg || 0), 0);
    const useLivePackage = hasItemChanges;
    return {
      totalWeightKg: !useLivePackage && Number(snap?.totalWeightKg) > 0 ? Number(snap.totalWeightKg) : (summedWeight > 0 ? roundKg(summedWeight) : null),
      totalDimWeightKg: !useLivePackage && Number(snap?.totalDimWeightKg) > 0 ? Number(snap.totalDimWeightKg) : (summedVol > 0 ? roundKg(summedVol) : null),
      dims: useLivePackage ? null : (snap?.dims || null),
    };
  })();

  const removedItemsArchive = Array.isArray(order?.removedItemsArchive) ? order.removedItemsArchive : [];

  const formatPackageSummary = () => {
    return `Weight ${formatKg(packageTotals.totalWeightKg)} · Vol ${formatKg(packageTotals.totalDimWeightKg)} · ${formatDims(packageTotals.dims)}`;
  };


  const formatDateTime = (value: any) => {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  };

  const assignedCourierName = String(order?.shipmentInfo?.courier || order?.courier || '').trim();
  const assignedShipmentId = String(
    order?.shipmentInfo?.shiprocketOrderId ||
      order?.shipmentInfo?.shipmozoOrderId ||
      order?.shipmentInfo?.shipmentId ||
      ''
  ).trim();
  const opsView = readOrderOps(order);
  const primaryActionKey = opsView.primaryAction;
  const nextActionTitle =
    primaryActionKey === 'accept'
      ? 'Confirm order'
      : primaryActionKey === 'shipNow'
        ? 'Assign courier'
        : primaryActionKey === 'schedulePickup'
          ? 'Schedule pickup'
          : primaryActionKey === 'generateManifest'
            ? 'Generate manifest'
            : primaryActionKey === 'downloadManifest'
              ? 'Download manifest'
            : primaryActionKey === 'downloadLabel'
              ? 'Download shipping label'
              : primaryActionKey === 'retryPickup'
                ? 'Retry pickup'
                : 'Next action';
  const nextActionStep =
    primaryActionKey === 'accept'
      ? 'STEP 1 · CONFIRM'
      : primaryActionKey === 'shipNow'
        ? 'STEP 1 · CREATE & ASSIGN'
        : primaryActionKey === 'schedulePickup'
          ? 'STEP 2 · PICKUP'
          : primaryActionKey === 'generateManifest' || primaryActionKey === 'downloadManifest'
            ? 'STEP 3 · MANIFEST'
            : primaryActionKey === 'downloadLabel'
              ? 'STEP 4 · LABEL'
              : 'FULFILLMENT';
  const upcomingSteps = (() => {
    const sequence = [
      { key: 'accept', label: 'Confirm the order' },
      { key: 'shipNow', label: 'Assign courier and AWB' },
      { key: 'schedulePickup', label: 'Schedule pickup' },
      { key: 'generateManifest', label: 'Generate manifest' },
      { key: 'downloadManifest', label: 'Download manifest' },
      { key: 'downloadLabel', label: 'Download shipping label' },
    ];
    const currentIndex = sequence.findIndex((step) => step.key === primaryActionKey);
    if (currentIndex < 0) return sequence.filter((step) => isActionAllowed(opsView, step.key)).map((step) => step.label);
    return sequence.slice(currentIndex + 1).map((step) => step.label);
  })();
  const carrierTimeline = (() => {
    const events: Array<{ title: string; at: any; active?: boolean }> = [];
    if (order?.createdAt) events.push({ title: 'Order Placed', at: order.createdAt, active: true });
    const paidAt = order?.paymentInfo?.paidAt || order?.paymentInfo?.capturedAt || order?.paidAt;
    if (paidAt || ['paid', 'advance_paid', 'partially_paid'].includes(String(order?.paymentStatus || '').toLowerCase())) {
      events.push({ title: 'Payment Confirmed', at: paidAt || order?.createdAt });
    }
    if (['confirmed', 'processing', 'shipped', 'delivered'].includes(String(order?.orderStatus || '').toLowerCase())) {
      events.push({
        title: 'Confirmed — preparing shipment',
        at: order?.confirmedAt || order?.updatedAt || order?.createdAt,
      });
    }
    if (orderAwb) {
      events.push({ title: `Courier booked · AWB ${orderAwb}`, at: order?.shipmentInfo?.shippedAt || order?.shipmentInfo?.pickupDate });
    } else if (['confirmed', 'processing'].includes(String(order?.orderStatus || '').toLowerCase())) {
      events.push({ title: 'Courier booking (Ship now)', at: null });
    }
    const rawEvents = Array.isArray(order?.shipmentInfo?.rawEvents) ? order.shipmentInfo.rawEvents : [];
    rawEvents.forEach((event: any) => {
      const title = String(event?.status || event?.description || event?.message || '').trim();
      if (!title) return;
      events.push({ title, at: event?.date || event?.timestamp || event?.createdAt || event?.time });
    });
    return events;
  })();

  const formatCurrency = (val: number | string | undefined | null) => {
    const num = Number(val || 0);
    if (isNaN(num)) return '0.00';
    return num.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  const billTotal = Number(paymentDisplay.billTotalInr || order?.totalAmount || currentTotal || 0);
  const amountPaid = Number(paymentDisplay.amountPaidInr || 0);
  const collectionDue = Number(paymentDisplay.collectionDueInr || 0);

  const getFormattedPaidAt = () => {
    if (paymentDisplay.paidAtState === 'unpaid') return 'Not paid';
    if (paymentDisplay.paidAtState === 'paid_missing_timestamp' || !paymentDisplay.paidAt) return '—';
    try {
      const d = new Date(paymentDisplay.paidAt);
      if (isNaN(d.getTime())) return '—';
      const day = d.getDate();
      const month = d.toLocaleDateString('en-GB', { month: 'short' });
      const year = d.getFullYear();
      const time = d.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      }).toLowerCase();
      return `${day} ${month} ${year}, ${time}`;
    } catch {
      return '—';
    }
  };

  const razorpayOrderId = paymentDisplay.razorpayOrderIdDisplay;
  const razorpayPaymentId = paymentDisplay.razorpayPaymentIdDisplay;
  const gatewaySessionStatus = paymentDisplay.gatewaySessionLabel;
  const gatewaySessionClass = gatewaySessionClassForTone(paymentDisplay.gatewaySessionTone);
  const collectionValueClass =
    paymentDisplay.collectionKind === 'due'
      ? 'text-amber-600'
      : paymentDisplay.collectionKind === 'not_collected'
        ? 'text-rose-600'
        : 'text-blue-600';
  const refundedAmount = Number(paymentDisplay.refundedInr || 0);
  const collectionValueText =
    paymentDisplay.collectionKind === 'due'
      ? `₹${formatCurrency(collectionDue)} to collect`
      : paymentDisplay.collectionKind === 'not_collected'
        ? 'No payment captured'
        : paymentDisplay.refundStatus === 'processed' && String(order?.paymentStatus || '').toLowerCase() !== 'paid'
          ? `₹${formatCurrency(refundedAmount)} refunded`
          : paymentDisplay.refundStatus === 'pending'
            ? `₹${formatCurrency(refundedAmount)} refund pending`
            : paymentDisplay.refundStatus === 'failed'
              ? 'Refund failed'
              : paymentDisplay.refundStatus === 'unavailable'
                ? 'Refund unavailable'
                : 'Nothing left to collect';

  if (isLoading) {
    return (
      <div className="p-12 text-center text-slate-500">
        <RefreshCw className="w-8 h-8 animate-spin mx-auto text-indigo-600 mb-3" />
        <p className="text-sm font-semibold text-slate-700">Loading order #{orderId}...</p>
      </div>
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6 pb-12 animate-fade-in min-w-0">
      {/* 1. Back to Orders Link */}
      <div>
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to orders</span>
        </button>
      </div>

      {/* 2. Order Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 md:p-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              ORDER
            </div>
            <h1 className="text-xl sm:text-2xl md:text-3xl font-black text-slate-900 tracking-tight break-all">
              #{order?.orderId || orderId.replace(/^#/, '')}
            </h1>
            <div className="flex items-center gap-2 mt-2 flex-wrap">
              {scope === 'dropship' && (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-orange-50 text-[#A44101] border border-orange-200">
                  Dropship channel
                </span>
              )}
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-purple-50 text-purple-700 border border-purple-200">
                {order?.shippingProvider?.toUpperCase() || 'SHIPROCKET'}
              </span>
              <span className="text-xs text-slate-400 font-medium">
                {formatDateTime(order?.createdAt)}
              </span>
            </div>
            {!viewOnly && opsView.nextStepMessage ? (
              <p className="text-xs text-blue-700 font-medium mt-2">
                Next: {opsView.primaryActionLabel || nextActionTitle} — {opsView.nextStepMessage}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-50 text-slate-700 border border-slate-200">
              STATUS <span className="text-blue-700 capitalize">{order?.orderStatus || 'pending'}</span>
            </span>
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-sky-50 text-sky-700 border border-sky-200">
              PAY {formattedPaymentStatus}
            </span>
            {!viewOnly && (
            <button
              type="button"
              onClick={async () => {
                const preview = window.open('about:blank', '_blank');
                try {
                  await openOrderInvoice(String(order?.orderId || orderId).replace(/^#/, ''), scope, preview);
                } catch (err: any) {
                  preview?.close();
                  toast.error(err?.message || 'Could not open invoice');
                }
              }}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
            >
              Print invoice
            </button>
            )}
          </div>
        </div>
      </div>

      {order && !viewOnly && (
        <SameDayFulfillmentActions order={order} onChanged={loadOrderDetails} />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.7fr)_minmax(280px,1fr)] gap-6 items-start">
        <div className="space-y-6 min-w-0">
      {/* Items with package metrics */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 md:p-6">
        <div className="border-b border-slate-100 pb-3 mb-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 sm:gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-800">
              {canEditBeforeConfirm ? 'Edit items before confirm' : 'Items in this order'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {activeItems.length} product{activeItems.length === 1 ? '' : 's'} · Qty {activeItems.reduce((sum, item) => sum + Number(item.quantity || 0), 0)}
              {pendingRemovedCount > 0 ? ` · ${pendingRemovedCount} marked for removal` : ''}
            </p>
          </div>
          <p className="text-[11px] font-medium text-slate-500 sm:text-right leading-relaxed">
            {formatPackageSummary()}
          </p>
        </div>

        <div className="divide-y divide-slate-200 mb-5">
          {items.map((item, idx) => {
            const metrics = itemPackageMetrics(item);
            const lineAmount = Number(item.lineTotal || (item.price * item.quantity) || 0);
            const orderedQty = orderedQtyForItem(item);
            const canIncreaseQty = Number(item.quantity) < orderedQty;
            const isPendingRemoved = Boolean(item.pendingRemoved);
            return (
              <div key={itemLineKey(item) || idx} className={`flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 py-4 first:pt-0 last:pb-0 ${isPendingRemoved ? 'opacity-70' : ''}`}>
                <div className="flex items-start gap-3 min-w-0 w-full">
                  <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl border border-slate-200 bg-slate-100 flex items-center justify-center shrink-0 overflow-hidden relative">
                    {item.thumbnailUrl ? (
                      <img
                        src={item.thumbnailUrl}
                        alt={item.name}
                        className={`w-full h-full object-cover ${isPendingRemoved ? 'grayscale' : ''}`}
                        onError={(e) => {
                          (e.currentTarget as HTMLElement).style.display = 'none';
                        }}
                      />
                    ) : null}
                    <Package className="w-5 h-5 text-slate-400 absolute pointer-events-none -z-0" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <h4 className={`font-medium text-sm break-words ${isPendingRemoved ? 'text-slate-400 line-through' : 'text-slate-800'}`}>
                        {item.name}
                      </h4>
                      <span className={`text-xs font-medium ${isPendingRemoved ? 'text-slate-400 line-through' : 'text-slate-600'}`}>
                        Qty {metrics.qty}
                      </span>
                      {isPendingRemoved ? (
                        <span className="text-[11px] font-medium text-slate-400">Removed from total</span>
                      ) : null}
                    </div>
                    <div className={`mt-1 space-y-0.5 text-[11px] leading-relaxed ${isPendingRemoved ? 'text-slate-400 line-through' : 'text-slate-500'}`}>
                      <p>₹{Number(item.price || 0).toFixed(2)} each</p>
                      <p className="break-all">SKU {item.sku}</p>
                      <p>{formatKg(metrics.lineWeightKg)} · {metrics.dimsLabel}</p>
                      <p>dim {formatKg(metrics.lineDimWeightKg)}</p>
                    </div>
                    {canEditBeforeConfirm ? (
                      isPendingRemoved ? (
                        <div className="mt-2 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleUndoRemoveItem(idx)}
                            className="px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-800 border border-slate-200 rounded-lg hover:bg-slate-50"
                          >
                            Undo
                          </button>
                        </div>
                      ) : (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span className="text-[11px] text-slate-500 whitespace-nowrap">Change qty</span>
                        <div className="flex items-center border border-slate-200 rounded-lg bg-white overflow-hidden shadow-2xs">
                          <button
                            type="button"
                            onClick={() => handleQuantityChange(idx, -1)}
                            className="px-2.5 py-1 text-xs text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
                          >
                            -
                          </button>
                          <span className="px-2 text-xs font-medium text-slate-700 min-w-[1.5rem] text-center">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleQuantityChange(idx, 1)}
                            disabled={!canIncreaseQty}
                            title={canIncreaseQty ? 'Increase quantity up to ordered qty' : `Customer ordered ${orderedQty}`}
                            className="px-2.5 py-1 text-xs text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                          >
                            +
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(idx)}
                          className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg border border-rose-100 transition-colors"
                          title="Remove product"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      )
                    ) : null}
                  </div>
                </div>
                <div className="flex sm:block items-center justify-between sm:text-right w-full sm:w-auto sm:shrink-0 pl-[4.25rem] sm:pl-0">
                  <div className={`text-sm font-medium ${isPendingRemoved ? 'text-slate-400 line-through' : 'text-slate-700'}`}>Qty {metrics.qty}</div>
                  <div className="text-right">
                    <div className={`font-semibold text-sm sm:mt-0.5 ${isPendingRemoved ? 'text-slate-400 line-through' : 'text-slate-900'}`}>₹{lineAmount.toFixed(2)}</div>
                    <div className={`text-xs ${isPendingRemoved ? 'text-slate-400 line-through' : 'text-slate-500'}`}>{metrics.qty} × ₹{Number(item.price || 0).toFixed(2)}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {removedItemsArchive.length > 0 ? (
          <div className="mb-5 pt-4 border-t border-slate-100">
            <p className="text-xs font-medium text-slate-500 mb-3">Removed items</p>
            <div className="divide-y divide-slate-200">
              {removedItemsArchive.map((row: any, idx: number) => {
                const qty = Math.max(0, Number(row.quantity || 0));
                const unit = Number(row.priceSnapshot?.sale ?? row.priceSnapshot?.base ?? 0);
                const lineTotal = Number(row.lineTotal || row.priceSnapshot?.total || unit * qty || 0);
                const qtyReduced = String(row.reason || '') === 'qty_reduced';
                return (
                  <div key={`${String(row.productId?._id || row.productId || row.sku || row.productName)}-${idx}`} className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="flex items-start gap-3 min-w-0 w-full">
                      <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl border border-slate-200 bg-slate-100 flex items-center justify-center shrink-0 overflow-hidden relative grayscale">
                        {row.thumbnailUrl ? (
                          <img
                            src={row.thumbnailUrl}
                            alt={row.productName || 'Removed product'}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              (e.currentTarget as HTMLElement).style.display = 'none';
                            }}
                          />
                        ) : null}
                        <Package className="w-5 h-5 text-slate-400 absolute pointer-events-none -z-0" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <h4 className="font-medium text-sm text-slate-400 line-through break-words">
                            {row.productName || 'Product'}
                          </h4>
                          <span className="text-xs font-medium text-slate-400 line-through">
                            Qty {qty || 1}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1 leading-relaxed line-through space-y-0.5">
                          <p>{unit > 0 ? `₹${unit.toFixed(2)} each` : 'Removed'}</p>
                          {row.sku ? <p className="break-all">SKU {row.sku}</p> : null}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1">
                          {qtyReduced ? 'Quantity reduced' : 'Removed from this order'}
                          {row.removedAt ? ` · ${formatDateTime(row.removedAt)}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex sm:block items-center justify-between sm:text-right w-full sm:w-auto sm:shrink-0 pl-[4.25rem] sm:pl-0">
                      <div className="text-sm font-medium text-slate-400 line-through">Qty {qty || 1}</div>
                      <div className="font-semibold text-sm text-slate-400 line-through sm:mt-0.5">₹{lineTotal.toFixed(2)}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        <div className="space-y-1.5 pt-2 border-t border-slate-100 text-sm text-slate-600">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span className="font-semibold text-slate-800">₹{currentSubtotal.toFixed(2)}</span>
          </div>
          <div className="flex justify-between">
            <span>Taxes &amp; Others</span>
            <span className="font-semibold text-slate-800">₹{currentTax.toFixed(2)}</span>
          </div>
          {currentDiscount > 0 ? (
            <div className="flex justify-between">
              <span>Discount</span>
              <span className="font-semibold text-slate-800">-₹{currentDiscount.toFixed(2)}</span>
            </div>
          ) : null}
          <div className="flex justify-between">
            <span>Delivery</span>
            <span className="font-semibold text-slate-800">{currentDelivery === 0 ? 'FREE' : `₹${currentDelivery.toFixed(2)}`}</span>
          </div>
          <div className="flex justify-between text-base pt-2 border-t border-slate-100 font-semibold text-slate-900">
            <span>Grand total</span>
            <span>₹{currentTotal.toFixed(2)}</span>
          </div>
          <div className="pt-2 mt-1 space-y-1 text-xs text-slate-600">
            <div className="flex justify-between gap-3">
              <span>Total weight</span>
              <span className="font-semibold text-slate-800">{formatKg(packageTotals.totalWeightKg)}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span>Total volumetric weight</span>
              <span className="font-semibold text-slate-800">{formatKg(packageTotals.totalDimWeightKg)}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span>Package dimensions</span>
              <span className="font-semibold text-slate-800">{formatDims(packageTotals.dims)}</span>
            </div>
          </div>
        </div>

        {canEditBeforeConfirm ? (
          <div className="flex items-center gap-2.5 pt-4 mt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={handlePreviewTotals}
              disabled={!hasItemChanges || isPreviewing}
              className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold rounded-xl transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{isPreviewing ? 'Calculating...' : 'Preview totals'}</span>
            </button>
            <button
              type="button"
              onClick={handleApplyChanges}
              disabled={!hasItemChanges || !previewModalData || isApplyingChanges}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded-xl transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{isApplyingChanges ? 'Applying...' : 'Apply changes'}</span>
            </button>
          </div>
        ) : null}

        {previewModalData && (
          <div className="mt-3 p-3.5 rounded-xl bg-blue-50/70 border border-blue-200/80 text-xs text-slate-800 space-y-1 animate-fadeIn">
            <div>
              <span className="font-medium text-slate-600">Shipping: </span>
              <span className="font-semibold text-slate-900">
                ₹{Number(previewModalData.before?.deliveryCharges ?? currentDelivery).toFixed(2)} → ₹{Number(previewModalData.after?.deliveryCharges ?? currentDelivery).toFixed(2)}
              </span>
              <span className="text-slate-500">
                {previewModalData.shipping?.courierName
                  ? ` · ${previewModalData.shipping.courierName}`
                  : (order?.courier || order?.shipmentInfo?.courier || order?.shippingSnapshot?.courierName)
                    ? ` · ${order?.courier || order?.shipmentInfo?.courier || order?.shippingSnapshot?.courierName}`
                    : ''}
              </span>
            </div>
            {Number(previewModalData.shipping?.quotedDelivery) > 0 ? (
              <div className="text-slate-600">
                Recalculated quote from remaining weight/dims: ₹{Number(previewModalData.shipping.quotedDelivery).toFixed(2)}
                {Number(previewModalData.after?.weightKg) > 0 ? ` · ${Number(previewModalData.after.weightKg).toFixed(2)} kg` : ''}
              </div>
            ) : null}
            {previewModalData.shippingSettlementDeferred || previewModalData.shipping?.shippingSettlementDeferred ? (
              <div className="text-slate-500">
                Paid online order: customer shipping stays the same until Ship now. Final freight is settled then.
              </div>
            ) : null}
            <div>
              <span className="font-medium text-slate-600">New total: </span>
              <span className="font-bold text-slate-900">
                ₹{Number(previewModalData.after?.totalAmount ?? currentTotal).toFixed(2)}
              </span>
              {Number(previewModalData.refundInr) > 0 ? (
                <span className="text-emerald-700 font-semibold">
                  {' '}· Refund ₹{Number(previewModalData.refundInr).toFixed(2)}
                </span>
              ) : Number(previewModalData.after?.balanceDueInr) > 0 ? (
                <span className="text-amber-700 font-semibold">
                  {' '}· Balance due ₹{Number(previewModalData.after.balanceDueInr).toFixed(2)}
                </span>
              ) : null}
            </div>
          </div>
        )}
      </div>

      {order && !isSameDayOrderRecord(order) ? (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 md:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900">Logistics</h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-purple-50 text-purple-700 border border-purple-200">
                  {order?.shippingProvider || 'shiprocket'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {viewOnly ? 'Courier assignment and tracking' : 'Manage courier assignment and tracking'}
              </p>
            </div>
            {!viewOnly && (
            <button
              type="button"
              onClick={handleSyncShipment}
              disabled={isSyncingShipment}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncingShipment ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Quoted courier (checkout)</p>
              <p className="text-sm font-bold text-slate-900 mt-1">
                {order?.shippingSnapshot?.courierName || 'Not quoted'}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                {order?.shippingSnapshot?.etaLabel ||
                  (order?.shippingSnapshot?.estimatedDays
                    ? `Est. delivery: ${order.shippingSnapshot.estimatedDays} days`
                    : 'Checkout quote')}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Assigned courier</p>
              <p className={`text-sm font-bold mt-1 ${assignedCourierName ? 'text-slate-900' : 'text-slate-400 italic'}`}>
                {assignedCourierName || 'Pending assignment'}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                {orderAwb
                  ? `AWB ${orderAwb}`
                  : assignedShipmentId
                    ? `ID ${assignedShipmentId}`
                    : 'No courier booked yet'}
              </p>
            </div>
          </div>
          {!viewOnly && (
          <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4">
            <div className="flex items-center justify-between gap-2 mb-2">
              <p className="text-[10px] font-black uppercase tracking-wider text-blue-700">{nextActionStep}</p>
              <span className="text-[10px] font-black uppercase tracking-wider text-blue-700 bg-blue-100 px-2 py-0.5 rounded-full">
                {opsView.nextStepMessage || isActionAllowed(opsView, primaryActionKey || '') ? 'Action required' : 'Up to date'}
              </span>
            </div>
            <p className="text-sm font-bold text-slate-900 mb-3">{nextActionTitle}</p>
            <AdminOrderFulfillmentPanel
              order={order}
              orderId={String(order?.orderId || orderId).replace(/^#/, '')}
              storefront={scope}
              variant="detail"
              hideKeys={['syncShiprocket', 'refreshTracking']}
              onChanged={() => loadOrderDetails({ silent: true })}
            />
          </div>
          )}
          {!viewOnly && upcomingSteps.length > 0 ? (
            <details className="rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3">
              <summary className="text-xs font-bold text-slate-700 cursor-pointer">
                Upcoming steps {primaryActionKey === 'shipNow' ? '(after Ship now)' : ''}
              </summary>
              <ul className="mt-2 space-y-1 text-xs text-slate-600 list-disc pl-4">
                {upcomingSteps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ul>
            </details>
          ) : null}
        </div>
      ) : null}

        {/* Card 3: Shipment tracking */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 md:p-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4 gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
                <Truck className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 capitalize">Shipment tracking</h3>
                <p className="text-xs text-slate-400 capitalize">Where the parcel is right now</p>
              </div>
            </div>
            {!viewOnly && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setLabelChoiceOpen(true)}
                disabled={!orderAwb || labelDownloading || !isActionAllowed(readOrderOps(order), 'downloadLabel')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px] font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                title={
                  isActionAllowed(readOrderOps(order), 'downloadLabel')
                    ? 'Download shipping label'
                    : readOrderOps(order).blockReasons?.downloadLabel || 'Label download is not available yet'
                }
              >
                {labelDownloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Printer className="w-3.5 h-3.5" />}
                Label
              </button>
              <button
                type="button"
                onClick={handleSyncShipment}
                disabled={isSyncingShipment}
                className="text-xs font-bold text-slate-700 hover:text-slate-900 transition-colors uppercase tracking-wider"
              >
                {isSyncingShipment ? 'SYNCING...' : 'REFRESH'}
              </button>
            </div>
            )}
          </div>

          {labelChoiceOpen && (
            <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-slate-800">Choose label type</p>
                <button
                  type="button"
                  onClick={() => setLabelChoiceOpen(false)}
                  disabled={labelDownloading}
                  className="p-1 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={labelDownloading}
                  onClick={() => downloadShippingLabel('custom')}
                  className="px-3 py-2 rounded-lg bg-[#A44101] hover:bg-[#8C3701] text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
                >
                  Custom label
                </button>
                <button
                  type="button"
                  disabled={labelDownloading}
                  onClick={() => downloadShippingLabel('provider')}
                  className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 text-[11px] font-bold cursor-pointer disabled:opacity-60"
                >
                  {providerLabelOptionName(readOrderOps(order))}
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4 py-3 border-b border-slate-100 text-xs">
            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase">COURIER</div>
              <div className="font-semibold text-slate-900 mt-1">
                {assignedCourierName || '—'}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase">TRACKING NUMBER</div>
              <div className="font-mono text-slate-900 mt-1">
                {orderAwb || '—'}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase">PROVIDER STATUS</div>
              <div className="font-bold text-blue-600 mt-1">
                {order?.shipmentOps?.opsStateLabel || order?.shipmentOps?.courierOpsLine1 || 'NEW'}
              </div>
              {order?.shipmentOps?.courierOpsLine2 || opsView.nextStepMessage ? (
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Also: {order?.shipmentOps?.courierOpsLine2 || opsView.nextStepMessage}
                </div>
              ) : null}
            </div>
            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase">SHIPPED ON</div>
              <div className="text-slate-900 mt-1">
                {order?.shipmentInfo?.pickupDate || order?.shipmentInfo?.shippedAt || '—'}
              </div>
            </div>
          </div>

          <div className="pt-3 text-[11px] text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
            <span>Shipment ID: {order?.shipmentInfo?.shipmentId || '—'}</span>
            <span>Provider order: {assignedShipmentId || '—'}</span>
            <span>Last synced: {formatDateTime(order?.shipmentInfo?.lastSyncAt || order?.shipmentInfo?.addressScoreSyncedAt)}</span>
          </div>

          <div className="pt-4">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                CARRIER TIMELINE
              </div>
              <div className="text-[10px] text-slate-400">{carrierTimeline.length} updates</div>
            </div>
            {carrierTimeline.length === 0 ? (
              <p className="text-xs text-slate-500 mt-1.5">
                No courier updates yet. Tap Refresh after pickup.
              </p>
            ) : (
              <ol className="mt-3 space-y-3">
                {carrierTimeline.map((event, idx) => (
                  <li key={`${event.title}-${idx}`} className="flex gap-3">
                    <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${idx === carrierTimeline.length - 1 ? 'bg-blue-600' : 'bg-slate-300'}`} />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{event.title}</p>
                      <p className="text-xs text-slate-500">{formatDateTime(event.at)}</p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>

        </div>
        <div className="space-y-6 min-w-0">
        {/* Card 2: Customer & Address */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 md:p-6 flex flex-col justify-between">
          <div>
            {scope === 'dropship' && (
              <div className="mb-4 rounded-xl border border-orange-200/80 bg-orange-50/40 p-3.5 space-y-2">
                <div className="text-[10px] font-black uppercase tracking-wider text-[#A44101]">
                  Dropshipper partner
                </div>
                <div className="text-sm font-bold text-slate-900">
                  {order?.dropshipper?.fullName ||
                    order?.dropshipper?.businessName ||
                    'Partner'}
                </div>
                {order?.dropshipper?.businessName && order?.dropshipper?.fullName ? (
                  <div className="text-xs text-slate-600">{order.dropshipper.businessName}</div>
                ) : null}
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                  {order?.dropshipper?.phone ? (
                    <span className="font-mono">{order.dropshipper.phone}</span>
                  ) : null}
                  {order?.dropshipper?.email ? <span>{order.dropshipper.email}</span> : null}
                </div>
                {order?.dropshipMeta?.ref ? (
                  <div className="text-[11px] text-slate-500">
                    Ref: <span className="font-mono font-bold text-slate-700">{order.dropshipMeta.ref}</span>
                  </div>
                ) : null}
              </div>
            )}

            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Customer &amp; Address</h3>
                <p className="text-xs text-slate-400 mt-0.5 capitalize">Who receives this order</p>
              </div>
              <div className="flex items-center gap-2">
                {!viewOnly && (
                <button
                  type="button"
                  onClick={handleRefreshScore}
                  disabled={isRefreshingScore}
                  className="px-2.5 py-1.5 border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-xl text-xs font-medium transition-colors"
                >
                  {isRefreshingScore ? 'Refreshing...' : 'Refresh score'}
                </button>
                )}
                {canEditBeforeConfirm ? (
                <button
                  type="button"
                  onClick={handleToggleAddressEdit}
                  className="px-2.5 py-1.5 border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-xl text-xs font-medium flex items-center gap-1 transition-colors cursor-pointer"
                >
                  {isEditingAddress ? <X className="w-3 h-3" /> : <Edit className="w-3 h-3" />}
                  <span>{isEditingAddress ? 'Cancel' : 'Edit'}</span>
                </button>
                ) : null}
              </div>
            </div>

            {/* Address Verification Score Box */}
            <div className="bg-emerald-50/50 border border-emerald-100 rounded-2xl p-3.5 mb-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full border-2 border-emerald-500 bg-white flex flex-col items-center justify-center shrink-0 shadow-2xs">
                  <span className="text-xs font-black text-emerald-600 leading-none">{scorePercent}%</span>
                  <span className="text-[7px] font-black uppercase text-emerald-500">VALID</span>
                </div>
                <div>
                  <div className="font-bold text-xs text-slate-900">{categoryLabel}</div>
                  <div className="text-[11px] text-slate-500">Local pre-ship check</div>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                  ADDRESS RISK {addressRisk}
                </span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600">
                  RTO RISK After SR
                </span>
              </div>
            </div>

            {!isEditingAddress ? (
              /* Read-only Contact Details */
              <div className="space-y-3 text-xs">
                <div>
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    RECIPIENT NAME
                  </div>
                  <div className="font-semibold text-slate-900 mt-0.5">{recipientName}</div>
                </div>

                <div>
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    PHONE NUMBER
                  </div>
                  <div className="font-semibold text-slate-900 mt-0.5">{recipientPhone}</div>
                </div>

                <div>
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    EMAIL ADDRESS
                  </div>
                  <div className="font-medium text-slate-500 mt-0.5">{recipientEmail}</div>
                </div>

                <div>
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    DELIVERY ADDRESS
                  </div>
                  <div className="text-slate-600 mt-0.5 leading-relaxed">{deliveryAddressString}</div>
                </div>
              </div>
            ) : (
              /* Inline Editable Form */
              <div className="space-y-3 text-xs animate-fadeIn">
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Recipient Name</label>
                  <input
                    type="text"
                    value={editAddress.fullName}
                    onChange={(e) => {
                      setEditAddress({ ...editAddress, fullName: e.target.value });
                      setAddressPreviewData(null);
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 font-medium mb-1">Phone Number</label>
                  <input
                    type="text"
                    value={editAddress.phone}
                    onChange={(e) => {
                      setEditAddress({ ...editAddress, phone: e.target.value });
                      setAddressPreviewData(null);
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-600 font-medium mb-1">Address Line</label>
                  <input
                    type="text"
                    value={editAddress.addressLine1}
                    onChange={(e) => {
                      setEditAddress({ ...editAddress, addressLine1: e.target.value });
                      setAddressPreviewData(null);
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 font-medium mb-1">City</label>
                    <input
                      type="text"
                      value={editAddress.city}
                      onChange={(e) => {
                        setEditAddress({ ...editAddress, city: e.target.value });
                        setAddressPreviewData(null);
                      }}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 font-medium mb-1">State</label>
                    <input
                      type="text"
                      value={editAddress.state}
                      onChange={(e) => {
                        setEditAddress({ ...editAddress, state: e.target.value });
                        setAddressPreviewData(null);
                      }}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 font-medium mb-1">Postal Code</label>
                    <input
                      type="text"
                      value={editAddress.postalCode}
                      onChange={(e) => {
                        setEditAddress({ ...editAddress, postalCode: e.target.value });
                        setAddressPreviewData(null);
                      }}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 font-medium mb-1">Country</label>
                    <input
                      type="text"
                      value={editAddress.country}
                      onChange={(e) => {
                        setEditAddress({ ...editAddress, country: e.target.value });
                        setAddressPreviewData(null);
                      }}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                </div>

                {/* Checkbox: Also update this customer's saved address */}
                <div className="pt-1">
                  <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={alsoUpdateSavedAddress}
                      onChange={(e) => {
                        setAlsoUpdateSavedAddress(e.target.checked);
                        setAddressPreviewData(null);
                      }}
                      className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                    <span>Also update this customer&apos;s saved address (same user only).</span>
                  </label>
                </div>

                {/* Action Buttons: Preview & Apply update & Cancel */}
                <div className="flex items-center gap-2.5 pt-2">
                  <button
                    type="button"
                    disabled={!hasAddressChanges || isPreviewingAddress}
                    onClick={handlePreviewAddress}
                    className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-xs font-semibold rounded-lg transition-all shadow-xs cursor-pointer active:scale-98 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {isPreviewingAddress ? 'Calculating...' : 'Preview'}
                  </button>
                  <button
                    type="button"
                    disabled={!hasAddressChanges || !addressPreviewData || isSavingAddress}
                    onClick={handleApplyAddressUpdate}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-all shadow-xs cursor-pointer active:scale-98 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {isSavingAddress ? 'Applying...' : 'Apply update'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditingAddress(false);
                      setAddressPreviewData(null);
                    }}
                    className="px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>

                {/* Inline Preview Result down below the buttons */}
                {addressPreviewData && (
                  <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200/80 text-slate-800 text-xs space-y-1 mt-3 animate-fadeIn">
                    {addressPreviewData.shipping ? (
                      <div>
                        <span className="font-normal text-slate-700">Shipping: </span>
                        <span className="font-semibold text-slate-900">
                          ₹{Number(addressPreviewData.shipping.oldDelivery ?? addressPreviewData.before?.deliveryCharges ?? currentDelivery).toFixed(2)} → ₹{Number(addressPreviewData.shipping.customerDelivery ?? addressPreviewData.shipping.quotedDelivery ?? addressPreviewData.after?.deliveryCharges ?? 0).toFixed(2)}
                        </span>
                        {addressPreviewData.shipping.courierName ? (
                          <span className="text-slate-600"> · {addressPreviewData.shipping.courierName}</span>
                        ) : null}
                      </div>
                    ) : null}
                    <div>
                      <span className="font-normal text-slate-700">New total: </span>
                      <span className="font-bold text-slate-900">
                        ₹{Number(addressPreviewData.after?.totalAmount ?? addressPreviewData.after?.subtotal ?? currentTotal).toFixed(2)}
                      </span>
                      {Number(addressPreviewData.refundInr) > 0 ? (
                        <span className="text-slate-700">
                          {' '}· Refund ₹{Number(addressPreviewData.refundInr).toFixed(2)}
                        </span>
                      ) : Number(addressPreviewData.after?.balanceDueInr) > 0 ? (
                        <span className="text-amber-700 font-semibold">
                          {' '}· Balance due ₹{Number(addressPreviewData.after.balanceDueInr).toFixed(2)}
                        </span>
                      ) : null}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Card 4: Payment Details */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 md:p-6 flex flex-col justify-between">
          <div>
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50/80 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
                  <CreditCard className="w-5 h-5 stroke-[2]" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 capialize">Payment details</h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {paymentDisplay.refundStatus !== 'none' ? 'Payment and refund details' : 'Money paid vs still due'}
                  </p>
                </div>
              </div>
              <span className={`px-3 py-0.5 rounded-full text-xs font-semibold border ${paymentBadgeClass}`}>
                {formattedPaymentStatus}
              </span>
            </div>

            {/* Method Row */}
            <div className="flex items-center justify-between text-sm py-3.5">
              <span className="text-slate-500 font-normal">Method</span>
              <span className="font-bold text-slate-900">{formatMethod(paymentMethod)}</span>
            </div>

            {/* Inset Box */}
            <div className="bg-slate-50/70 rounded-xl border border-slate-100 p-4 space-y-2.5 my-1">
              <div className="flex items-center justify-between text-xs sm:text-sm">
                <span className="text-slate-500">Bill total</span>
                <span className="font-bold text-slate-900 font-roboto">₹{formatCurrency(billTotal)}</span>
              </div>
              <div className="flex items-center justify-between text-xs sm:text-sm">
                <span className="text-slate-500">Amount paid</span>
                <span className="font-bold text-blue-600 font-roboto">₹{formatCurrency(amountPaid)}</span>
              </div>
              {paymentDisplay.refundStatus !== 'none' ? (
                <>
                  <div className="flex items-center justify-between text-xs sm:text-sm">
                    <span className="text-slate-500">
                      {String(order?.paymentStatus || '').toLowerCase() === 'paid' ? 'Earlier refund on this order' : 'Refund amount'}
                    </span>
                    <span className="font-bold text-slate-900 font-roboto">₹{formatCurrency(refundedAmount)}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs sm:text-sm">
                    <span className="text-slate-500">Refund status</span>
                    <span className="font-bold text-slate-900">{paymentDisplay.refundStatusLabel}</span>
                  </div>
                  {String(order?.paymentStatus || '').toLowerCase() === 'paid' && Number(paymentDisplay.remainingPaidInr || 0) > 0 ? (
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      This refund is recorded only on this order. ₹{formatCurrency(paymentDisplay.remainingPaidInr)} is still captured against the current bill.
                    </p>
                  ) : null}
                </>
              ) : null}
              <div className="flex items-center justify-between text-xs sm:text-sm">
                <span className="text-slate-700 font-medium">
                  {paymentDisplay.collectionLabel}
                </span>
                <span className={`font-bold ${collectionValueClass}`}>
                  {collectionValueText}
                </span>
              </div>
            </div>
            {paymentDisplay.showNotCollectedReason && paymentDisplay.notCollectedReason ? (
              <div className="rounded-xl border border-rose-100 bg-rose-50/70 px-4 py-3 my-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-rose-500">
                  Why payment was not collected
                </p>
                <p className="text-sm text-rose-900 mt-1">{paymentDisplay.notCollectedReason}</p>
              </div>
            ) : null}

            {/* Grand Total & Paid At */}
            <div className="space-y-2.5 py-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-900">Grand total</span>
                <span className="text-xl font-bold text-blue-600 font-roboto">₹{formatCurrency(billTotal)}</span>
              </div>
              <div className="flex items-center justify-between text-xs sm:text-sm">
                <span className="text-slate-500">Paid at</span>
                <span className="font-medium text-slate-800">{getFormattedPaidAt()}</span>
              </div>
            </div>
          </div>

          {/* Gateway References */}
          <div className="pt-4 border-t border-slate-100 mt-2 space-y-3">
            <div className="text-[10px] sm:text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              GATEWAY REFERENCES
            </div>
            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                RAZORPAY ORDER
              </div>
              <div className="font-mono text-xs text-slate-800 break-all select-all mt-0.5">
                {razorpayOrderId}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                RAZORPAY PAYMENT
              </div>
              <div className="font-mono text-xs text-slate-800 break-all select-all mt-0.5">
                {razorpayPaymentId}
              </div>
            </div>
            {paymentDisplay.refundStatus !== 'none' ? (
              <div>
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  RAZORPAY REFUND
                </div>
                <div className="font-mono text-xs text-slate-800 break-all select-all mt-0.5">
                  {paymentDisplay.razorpayRefundIdDisplay}
                </div>
              </div>
            ) : null}
            <div className="text-xs text-slate-600 pt-0.5">
              Gateway session: <span className={gatewaySessionClass}>{gatewaySessionStatus}</span>
            </div>
          </div>
        </div>
        </div>
      </div>
    </div>
  );
};
